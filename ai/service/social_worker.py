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
LESSON = re.compile(r"^[a-z0-9-]+$")
# Same as UPLOAD_FILE in src/lib/lessonVideoOptions.ts
UPLOAD_FILE = re.compile(r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.mp4$")
# What a job needs posted before its MP4 can be pruned
POSTED_EVERYWHERE = {"FACEBOOK", "TIKTOK"}
# Downloaded copies of uploaded videos are deleted after this long
KEEP_DOWNLOADS_DAYS = 2
# Platforms with a daily limit (SOCIAL_DAILY_LIMIT)
LIMITED = ("FACEBOOK", "TIKTOK")


class Skip(Exception):
    """Nothing to post (marked SKIPPED, with the reason)."""


class Fail(Exception):
    """Trying again won't help until something is fixed (marked FAILED)."""


# --- where the MP4 is -----------------------------------------------------------

def source_path(source, settings, fetch=None):
    """The local MP4 for a video's source, or Skip if there isn't one.
    Uploaded videos are downloaded with `fetch(path)` the first time."""
    kind, _, rest = (source or "").partition(":")
    if kind == "job" and JOB_ID.match(rest):
        path = os.path.join(settings.outputs_dir, rest, JOB_FILES["video"][0])
    elif kind == "series" and rest.count("/") == 1:
        # ai/video/<series>/<lesson>/<lesson>.mp4, as the series are built
        folder, lesson = rest.split("/")
        if not (SERIES_FOLDER.match(folder) and LESSON.match(lesson)):
            raise Skip(f"Unknown video file {source!r}.")
        path = os.path.join(VIDEO_DIR, folder, lesson, lesson + ".mp4")
    elif kind == "upload" and UPLOAD_FILE.match(rest):
        path = os.path.join(settings.downloads_dir, rest)
        if not os.path.exists(path) and fetch:
            os.makedirs(settings.downloads_dir, exist_ok=True)
            fetch(path)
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


def series_record(source):
    """A series video's entry in its uploads.json (title, shareCaption...)."""
    kind, _, rest = (source or "").partition(":")
    if kind != "series" or rest.count("/") != 1:
        return {}
    folder, lesson = rest.split("/")
    if not (SERIES_FOLDER.match(folder) and LESSON.match(lesson)):
        return {}
    try:
        with open(os.path.join(VIDEO_DIR, folder, "uploads.json"), encoding="utf-8") as fh:
            return json.load(fh).get(lesson, {})
    except (OSError, ValueError):
        return {}


def caption_for(video, settings):
    # A series video already has its caption, with the right voice credit
    written = series_record(video.get("source")).get("shareCaption")
    if written:
        return written
    from pipeline import share_caption
    job = job_record(video.get("source"), settings)
    details = {"topic": video.get("topic") or video["title"], "subtopic": video.get("subtopic")}
    return share_caption(video["title"], details,
                         {"subject": video["subject"], "grade": video["grade"], "voice": job.get("voice", "espeak")},
                         settings.social_handle)


# --- small JSON files in work/ ---------------------------------------------------

_state_lock = threading.Lock()


def read_state(path, default):
    try:
        with open(path, encoding="utf-8") as fh:
            return json.load(fh)
    except (OSError, ValueError):
        return default


def update_state(path, default, change):
    with _state_lock:
        data = change(read_state(path, default))
        os.makedirs(os.path.dirname(path), exist_ok=True)
        tmp = path + ".tmp"
        with open(tmp, "w", encoding="utf-8") as fh:
            json.dump(data, fh)
        os.replace(tmp, path)


# Which AI videos have been posted where, so their MP4 can be pruned

def load_posted(settings):
    return read_state(settings.posted_file, {})


def mark_posted(source, platform, settings, now=time.time):
    kind, _, job_id = (source or "").partition(":")
    if kind == "job":
        update_state(settings.posted_file, {},
                     lambda posted: {**posted, job_id: sorted(set(posted.get(job_id, [])) | {platform})})
    # Every post counts towards the platform's daily limit
    day_ago = now() - 86400
    update_state(settings.post_log_file, [],
                 lambda log: [e for e in log if e[1] > day_ago] + [[platform, now()]])


def full_platforms(settings, now=time.time):
    """Platforms posted to SOCIAL_DAILY_LIMIT times in the last 24 hours."""
    day_ago = now() - 86400
    recent = [p for p, at in read_state(settings.post_log_file, []) if at > day_ago]
    return [p for p in LIMITED if recent.count(p) >= settings.social_daily_limit]


def prune_downloads(settings, now=time.time):
    if not os.path.isdir(settings.downloads_dir):
        return
    for entry in os.scandir(settings.downloads_dir):
        if entry.is_file() and now() - entry.stat().st_mtime > KEEP_DOWNLOADS_DAYS * 86400:
            os.remove(entry.path)


def keep_unposted(job_id, age_days, settings):
    """A job's files stay while its video may still be posted."""
    done = set(load_posted(settings).get(job_id, []))
    return not POSTED_EVERYWHERE <= done and age_days < KEEP_UNPOSTED_DAYS


# --- posting ----------------------------------------------------------------------

def upload_to_youtube(task, settings):
    """An uploaded video goes on YouTube first. Its id is remembered here, so
    a report the app never got doesn't upload it twice."""
    video = task["video"]
    source = video.get("source") or ""
    done = read_state(settings.uploaded_file, {}).get(source)
    if done:
        return {"status": "DONE", "youtubeId": done}
    if not source.startswith("upload:"):
        raise Skip("The video isn't on YouTube.")
    path = source_path(source, settings, task.get("_fetch"))
    if settings.social_dry_run:
        return {"status": "DONE", "youtubeId": "dryrun" + str(video["id"]).zfill(5)[-5:]}
    from pipeline import video_details
    from youtube_upload import upload
    title, description = video_details(
        {"title": video["title"]},
        {"topic": video.get("topic") or video["title"], "subject": video["subject"], "grade": video["grade"],
         "voice": "own", "language": "en"},
        settings.social_handle)
    try:
        youtube_id, _privacy = upload(path, title, description, "en", settings)
    except Exception as err:
        if "invalid_grant" in str(err):
            raise Fail("The YouTube login has expired. Run python ai/service/youtube_auth.py and put the new "
                       "YOUTUBE_REFRESH_TOKEN in ai/service/.env.")
        raise
    update_state(settings.uploaded_file, {}, lambda d: {**d, source: youtube_id})
    return {"status": "DONE", "youtubeId": youtube_id}


def post_youtube(task, settings, playlists_for):
    """Puts the video in its playlists (an uploaded one goes on YouTube
    first). Returns the result for the app."""
    video_id = task["video"].get("youtubeId")
    if not video_id:
        return upload_to_youtube(task, settings)
    if settings.social_dry_run:
        return {"status": "DONE", "playlists": {str(p["id"]): f"dry-run-{p['id']}" for p in task["playlists"]
                                                if p.get("id")}}
    from youtube_upload import NeedsNewLogin
    try:
        playlists = playlists_for()
        ids = {}
        for p in task["playlists"]:
            playlist_id = playlists.ensure(p["title"], p.get("description") or "", p.get("youtubePlaylistId"))
            playlists.add(playlist_id, video_id)
            # Only playlists the app has its own copy of are reported back
            if p.get("id"):
                ids[str(p["id"])] = playlist_id
    except NeedsNewLogin as err:
        raise Fail(str(err))
    return {"status": "DONE", "playlists": ids}


def post_facebook(task, settings):
    from facebook_upload import FacebookError, post_video
    video = task["video"]
    path = source_path(video.get("source"), settings, task.get("_fetch"))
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
    path = source_path(video.get("source"), settings, task.get("_fetch"))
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

    def download(self, base, task_id, path):
        """Downloads an uploaded video from the app. With Vercel Blob the app
        answers with a signed link, which is fetched without the secret."""
        url, headers = f"{base}/api/social/queue/{task_id}/file", self._headers()
        for _ in range(3):
            with self.client.stream("GET", url, headers=headers, follow_redirects=False) as res:
                if res.is_redirect:
                    url, headers = str(res.url.join(res.headers["location"])), {}
                    continue
                if res.status_code == 404:
                    raise Skip("The uploaded video file is gone.")
                res.raise_for_status()
                part = path + ".part"
                with open(part, "wb") as fh:
                    for chunk in res.iter_bytes(1024 * 1024):
                        fh.write(chunk)
                os.replace(part, path)
                return
        raise RuntimeError("Too many redirects downloading the video.")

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
        prune_downloads(self.settings)
        for base in self.settings.social_app_urls:
            params = {"limit": 3}
            full = full_platforms(self.settings)
            if full:
                params["skip"] = ",".join(full)
            try:
                res = self.client.get(f"{base}/api/social/queue", params=params, headers=self._headers())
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
                task["_fetch"] = lambda path, base=base, task_id=task["id"]: self.download(base, task_id, path)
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
