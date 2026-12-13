"""Posts published lesson videos to YouTube playlists, Facebook and TikTok.

Publishing a video in the app queues it (src/lib/socialQueue.ts). This asks
each app in SOCIAL_APP_URLS for queued posts every SOCIAL_POLL_SECONDS, posts
them one at a time and reports back. It runs inside app.py; to run it on its
own:

    python social_worker.py          # keeps checking
    python social_worker.py --once   # one round, then stops
"""

import json
import logging
import os
import re
import sys
import threading
import time

import httpx

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)

from config import JOB_FILES, KEEP_UNPOSTED_DAYS, VIDEO_DIR, load_settings  # noqa: E402

log = logging.getLogger("social-worker")

JOB_ID = re.compile(r"^[a-f0-9]{32}$")
SERIES_FOLDER = re.compile(r"^[a-z0-9-]+-series$")
VIDEO_FILE = re.compile(r"^[\w.-]+\.mp4$")
# What a job needs posted before its MP4 can be pruned
POSTED_EVERYWHERE = {"FACEBOOK", "TIKTOK"}


class Skip(Exception):
    """Nothing to post (marked SKIPPED, with the reason)."""


class Fail(Exception):
    """Trying again won't help until something is fixed (marked FAILED)."""


# --- where the MP4 is -----------------------------------------------------------

def source_path(source, settings):
    """The local MP4 for a video's source, or Skip if there isn't one."""
    kind, _, rest = (source or "").partition(":")
    if kind == "job" and JOB_ID.match(rest):
        path = os.path.join(settings.outputs_dir, rest, JOB_FILES["video"][0])
    elif kind == "series" and rest.count("/") == 1:
        folder, name = rest.split("/")
        if not (SERIES_FOLDER.match(folder) and VIDEO_FILE.match(name)):
            raise Skip(f"Unknown video file {source!r}.")
        path = os.path.join(VIDEO_DIR, folder, name)
    elif not source:
        raise Skip("No video file to post: it was added from a YouTube link.")
    else:
        raise Skip(f"Unknown video file {source!r}.")
    if not os.path.exists(path):
        raise Skip("The video file is no longer on the school's PC (the video service keeps only recent ones).")
    return path


def job_record(source, settings):
    """The service's own record of an AI video, for its voice credit."""
    kind, _, job_id = (source or "").partition(":")
    if kind != "job":
        return {}
    try:
        with open(settings.jobs_file, encoding="utf-8") as fh:
            return next((j for j in json.load(fh) if j.get("id") == job_id), {})
    except (OSError, ValueError):
        return {}


def caption_for(video, settings):
    from pipeline import share_caption
    job = job_record(video.get("source"), settings)
    details = {"topic": video.get("topic") or video["title"], "subtopic": video.get("subtopic")}
    return share_caption(video["title"], details,
                         {"subject": video["subject"], "grade": video["grade"], "voice": job.get("voice", "espeak")},
                         settings.social_handle)


# --- which AI videos have been posted, so their MP4 can be pruned ---------------

_posted_lock = threading.Lock()


def load_posted(settings):
    try:
        with open(settings.posted_file, encoding="utf-8") as fh:
            return json.load(fh)
    except (OSError, ValueError):
        return {}


def mark_posted(source, platform, settings):
    kind, _, job_id = (source or "").partition(":")
    if kind != "job":
        return
    with _posted_lock:
        posted = load_posted(settings)
        posted[job_id] = sorted(set(posted.get(job_id, [])) | {platform})
        os.makedirs(os.path.dirname(settings.posted_file), exist_ok=True)
        tmp = settings.posted_file + ".tmp"
        with open(tmp, "w", encoding="utf-8") as fh:
            json.dump(posted, fh)
        os.replace(tmp, settings.posted_file)


def keep_unposted(job_id, age_days, settings):
    """A job's files stay while its video may still be posted."""
    done = set(load_posted(settings).get(job_id, []))
    return not POSTED_EVERYWHERE <= done and age_days < KEEP_UNPOSTED_DAYS


# --- posting ----------------------------------------------------------------------

def post_youtube(task, settings, playlists_for):
    """Puts the video in its playlists. Returns the result for the app."""
    video_id = task["video"].get("youtubeId")
    if not video_id:
        raise Skip("The video isn't on YouTube.")
    if settings.social_dry_run:
        return {"status": "DONE", "playlists": {str(p["id"]): f"dry-run-{p['id']}" for p in task["playlists"]}}
    from youtube_upload import NeedsNewLogin
    try:
        playlists = playlists_for()
        ids = {}
        for p in task["playlists"]:
            ids[str(p["id"])] = playlist_id = playlists.ensure(p["title"], p.get("description") or "",
                                                               p.get("youtubePlaylistId"))
            playlists.add(playlist_id, video_id)
    except NeedsNewLogin as err:
        raise Fail(str(err))
    return {"status": "DONE", "playlists": ids}


def post_facebook(task, settings):
    from facebook_upload import FacebookError, post_video
    video = task["video"]
    path = source_path(video.get("source"), settings)
    if settings.social_dry_run:
        return {"status": "DONE", "externalId": "dry-run"}
    try:
        post_id, url = post_video(path, video["title"], caption_for(video, settings), settings)
    except FacebookError as err:
        raise (Fail if err.permanent else RuntimeError)(str(err))
    mark_posted(video.get("source"), "FACEBOOK", settings)
    return {"status": "DONE", "externalId": post_id, "url": url}


def post_tiktok(task, settings):
    from tiktok_upload import TikTokError, post_video
    video = task["video"]
    path = source_path(video.get("source"), settings)
    if settings.social_dry_run:
        return {"status": "DONE", "externalId": "dry-run"}
    try:
        publish_id, url, privacy = post_video(path, caption_for(video, settings), settings)
    except TikTokError as err:
        if err.skip:
            raise Skip(str(err))
        raise (Fail if err.permanent else RuntimeError)(str(err))
    mark_posted(video.get("source"), "TIKTOK", settings)
    result = {"status": "DONE", "externalId": publish_id}
    if url:
        result["url"] = url
    if privacy == "SELF_ONLY":
        # Shown when hovering the post's status in the app
        result["error"] = "Posted as private (only you): TikTok hasn't audited the app yet."
    return result


class Worker:
    def __init__(self, settings, client=None, handlers=None):
        self.settings = settings
        self.client = client or httpx.Client(timeout=httpx.Timeout(30, read=120))
        self._playlists = None
        self.handlers = handlers or {
            "YOUTUBE": lambda task: post_youtube(task, settings, self.playlists),
            "FACEBOOK": lambda task: post_facebook(task, settings),
            "TIKTOK": lambda task: post_tiktok(task, settings),
        }
        self.stop_event = threading.Event()
        self.thread = None

    def playlists(self):
        from youtube_upload import Playlists
        if self._playlists is None:
            self._playlists = Playlists(self.settings)
        return self._playlists

    def _headers(self):
        return {"X-Social-Secret": self.settings.social_queue_secret}

    def handle(self, task):
        """Posts one task. Returns what to tell the app."""
        handler = self.handlers.get(task["platform"])
        if not handler:
            return {"status": "SKIPPED", "error": f"This service can't post to {task['platform']}."}
        try:
            return handler(task)
        except Skip as err:
            return {"status": "SKIPPED", "error": str(err)[:1000]}
        except Fail as err:
            return {"status": "FAILED", "error": str(err)[:1000]}
        except Exception as err:  # the platform was down, a timeout...: try again later
            log.exception("posting %s for video %s failed", task["platform"], task["video"]["id"])
            return {"status": "RETRY", "error": (str(err) or err.__class__.__name__)[:1000]}

    def round(self):
        """Asks each app once for posts and works through them. Returns how many it did."""
        done = 0
        # The playlists are looked up again each round, in case they were changed on YouTube
        self._playlists = None
        for base in self.settings.social_app_urls:
            try:
                res = self.client.get(f"{base}/api/social/queue", params={"limit": 3}, headers=self._headers())
                if res.status_code == 401:
                    log.warning("%s refused the SOCIAL_QUEUE_SECRET", base)
                    continue
                res.raise_for_status()
                tasks = res.json().get("tasks", [])
            except (httpx.HTTPError, ValueError) as err:
                log.info("couldn't check %s for videos to post: %s", base, err)
                continue
            for task in tasks:
                if self.stop_event.is_set():
                    return done
                log.info("posting video %s to %s", task["video"]["id"], task["platform"])
                result = self.handle(task)
                try:
                    self.client.post(f"{base}/api/social/queue/{task['id']}", json=result,
                                     headers=self._headers()).raise_for_status()
                except httpx.HTTPError as err:
                    # The app hands it out again later
                    log.warning("couldn't report post %s to %s: %s", task["id"], base, err)
                done += 1
        return done

    def run(self):
        while not self.stop_event.is_set():
            try:
                busy = self.round()
            except Exception:  # never let the thread die
                log.exception("posting round failed")
                busy = 0
            # Straight on while there's work; otherwise wait
            self.stop_event.wait(1 if busy else self.settings.social_poll_seconds)

    def start(self):
        if not (self.settings.social_app_urls and self.settings.social_queue_secret):
            return False
        self.thread = threading.Thread(target=self.run, name="social-worker", daemon=True)
        self.thread.start()
        return True

    def stop(self):
        self.stop_event.set()
        if self.thread:
            self.thread.join(timeout=5)


def main():
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    settings = load_settings()
    if not (settings.social_app_urls and settings.social_queue_secret):
        raise SystemExit("Set SOCIAL_APP_URLS and SOCIAL_QUEUE_SECRET in ai/service/.env (see README.md).")
    worker = Worker(settings)
    if "--once" in sys.argv:
        print(f"posted {worker.round()}")
        return
    try:
        worker.run()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
