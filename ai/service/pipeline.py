"""One lesson video: write the lesson, its activity and memo, render it, and
upload it to YouTube."""

import json
import os
import re
import secrets
import shutil
import sys
import time

from config import JOB_FILES, KEEP_OUTPUTS, PIPER_LIBRARY, SAMPLE_LESSON, VIDEO_DIR, library_model
from sources import load_source, remove_source

if VIDEO_DIR not in sys.path:
    sys.path.insert(0, VIDEO_DIR)

LANGUAGE_NAMES = {"en": "English", "af": "Afrikaans"}


def write_step(job, settings, source=None) -> dict:
    if settings.writer == "sample":
        with open(SAMPLE_LESSON, encoding="utf-8") as fh:
            return json.load(fh)
    from script_writer import write_lesson
    return write_lesson(job["subject"], job["grade"], job["topic"], job["language"], source=source,
                        cover_topic=job.get("coverTopic"), subtopic=job.get("subtopic"))


def documents_step(job, lesson, source, out_dir, settings):
    """Writes activity.pdf and memo.pdf. A worksheet that won't typeset goes back
    to the writer to fix."""
    from worksheet import SAMPLE_ACTIVITY, make_pdfs, validate_activity
    from cover import DEFAULT_LOGO
    details = {k: job[k] for k in ("subject", "grade", "language")}
    details["logo"] = settings.logo_path or DEFAULT_LOGO
    if settings.writer == "sample":
        make_pdfs(validate_activity(SAMPLE_ACTIVITY), details, out_dir)
        return
    from script_writer import write_activity
    write_activity(job["subject"], job["grade"], job["topic"], job["language"], lesson, source=source,
                   check=lambda activity: make_pdfs(activity, details, out_dir))


def render_step(lesson_path, out_path, job, settings) -> str:
    from render_lesson import render
    backend = job["voice"]
    voice_model = settings.piper_voices.get(job["language"]) if backend == "piper" else None
    if backend in PIPER_LIBRARY:
        backend, voice_model = "piper", library_model(backend)
    # Jobs saved before boards were added have no board: use the whiteboard
    return render(lesson_path, out_path, tts_backend=backend, quality=settings.quality,
                  voice_model=voice_model, board=job.get("board", "white"))


def cover_details(lesson, job):
    """What the cover shows. The teacher's own topic and subtopic win; then
    the AI's; a long request is cut down as a last resort."""
    topic = job.get("coverTopic") or lesson.get("topic") or " ".join(job["topic"].split()[:8])
    subtopic = job.get("subtopic") or lesson.get("subtopic") or None
    return {"subject": job["subject"], "grades": [job["grade"]], "topic": topic[:80],
            "subtopic": subtopic[:120] if subtopic else None, "language": job["language"]}


def cover_step(mp4_path, lesson, job, outputs, settings):
    """Draws the cover (kept for download and the YouTube thumbnail) and puts it
    at the start of the video. Returns (video path, cover path, details)."""
    from cover import make_cover, prepend_cover
    details = cover_details(lesson, job)
    cover = make_cover(details, os.path.join(outputs, JOB_FILES["cover"][0]),
                       logo_path=settings.logo_path or None, school=settings.school_name,
                       handle=settings.social_handle)
    with_cover = os.path.splitext(mp4_path)[0] + "-cover.mp4"
    prepend_cover(mp4_path, cover, with_cover)
    return with_cover, cover, details


def thumbnail_step(video_id, cover, settings):
    """Custom thumbnails need a phone-verified YouTube channel. Without one
    YouTube refuses, and the video simply keeps YouTube's own thumbnail."""
    if settings.dry_run:
        return "dry-run"
    from youtube_upload import set_thumbnail
    try:
        set_thumbnail(video_id, cover, settings)
        return "set"
    except Exception as err:  # never lose a finished video over its thumbnail
        print(f"thumbnail not set: {err}", file=sys.stderr)
        return "not-allowed" if "forbidden" in str(err).lower() or "403" in str(err) else "failed"


def youtube_text(text, limit):
    # YouTube rejects < and > in titles and descriptions
    text = " ".join(str(text).replace("<", "").replace(">", "").split())
    return text[:limit].rstrip()


def follow_line(handle):
    return f"Follow {handle} on YouTube, TikTok and Facebook for more lessons." if handle else ""


def video_details(lesson, job, handle=""):
    title = youtube_text(lesson.get("title") or job["topic"], 100)
    description = (
        f"Title: {title}\n"
        f"Subject: {job['subject']}\n"
        f"Grade: {job['grade']}\n"
        f"Topic: {youtube_text(job['topic'], 500)}\n"
        f"Language: {LANGUAGE_NAMES.get(job['language'], job['language'])}"
    )
    if handle:
        description += "\n\n" + youtube_text(follow_line(handle), 200)
    if job["voice"] in PIPER_LIBRARY:
        description += "\n\n" + PIPER_LIBRARY[job["voice"]]["credit"]
    return title, description


def hashtag(text):
    return "#" + "".join(w[:1].upper() + w[1:] for w in re.findall(r"[A-Za-z0-9]+", text))


def share_caption(title, details, job, handle=""):
    """Text to paste with the video on TikTok or Facebook: title, subject,
    grade, the handle and hashtags. A voice that needs credit is credited."""
    lines = [title, f"{job['subject']} · Grade {job['grade']}"]
    if details.get("subtopic"):
        lines[1] += f" · {details['subtopic']}"
    if handle:
        lines += ["", follow_line(handle)]
    if job["voice"] in PIPER_LIBRARY:
        lines += ["", PIPER_LIBRARY[job["voice"]]["credit"]]
    tags = [hashtag(job["subject"]), f"#Grade{job['grade']}", hashtag(details["topic"]), "#LearnOnTikTok", "#StudyTok"]
    lines += ["", " ".join(dict.fromkeys(t for t in tags if 1 < len(t) <= 40))]
    return "\n".join(lines)


def upload_step(mp4_path, lesson, job, settings):
    """Returns (video id, youtube url, privacy status)."""
    title, description = video_details(lesson, job, settings.social_handle)
    if settings.dry_run:
        fake_id = secrets.token_urlsafe(9)[:11]
        return fake_id, f"https://www.youtube.com/watch?v={fake_id}", "dry-run"
    from youtube_upload import upload
    video_id, privacy = upload(mp4_path, title, description, job["language"], settings)
    return video_id, f"https://www.youtube.com/watch?v={video_id}", privacy


def prune_outputs(settings, now=time.time):
    """Keeps the newest jobs' files, and older ones whose video may still be
    posted to Facebook and TikTok."""
    from social_worker import keep_unposted
    folders = [e for e in os.scandir(settings.outputs_dir) if e.is_dir()]
    folders.sort(key=lambda e: e.stat().st_mtime, reverse=True)
    for old in folders[KEEP_OUTPUTS:]:
        if not keep_unposted(old.name, (now() - old.stat().st_mtime) / 86400, settings):
            shutil.rmtree(old.path, ignore_errors=True)


def make_runner(settings):
    def run(job, progress):
        work = os.path.join(settings.work_dir, job["id"])
        outputs = os.path.join(settings.outputs_dir, job["id"])
        os.makedirs(work, exist_ok=True)
        os.makedirs(outputs, exist_ok=True)

        try:
            source = load_source(job.get("source"))
            lesson = write_step(job, settings, source)
            title, _ = video_details(lesson, job)
            lesson_path = os.path.join(work, "lesson.json")
            with open(lesson_path, "w", encoding="utf-8") as fh:
                json.dump(lesson, fh, indent=2, ensure_ascii=False)

            # Before rendering, so a problem shows up in seconds, not minutes
            progress("documents", title=title)
            documents_step(job, lesson, source, outputs, settings)

            progress("rendering")
            mp4 = render_step(lesson_path, os.path.join(work, "lesson.mp4"), job, settings)
            mp4, cover, details = cover_step(mp4, lesson, job, outputs, settings)

            progress("uploading")
            video_id, url, privacy = upload_step(mp4, lesson, job, settings)
            thumbnail = thumbnail_step(video_id, cover, settings)
        finally:
            remove_source(job.get("source"))

        # The video is kept with the worksheets, to download and share on
        # TikTok or Facebook. After a failure the files stay in work/ so the
        # video can be checked or uploaded by hand.
        shutil.move(mp4, os.path.join(outputs, JOB_FILES["video"][0]))
        shutil.rmtree(work, ignore_errors=True)
        prune_outputs(settings)
        return {"title": title, "youtubeUrl": url, "privacy": privacy,
                "files": ["video", "activity", "memo", "cover"],
                "lessonTopic": details["topic"], "subtopic": details["subtopic"], "thumbnail": thumbnail,
                "shareCaption": share_caption(title, details, job, settings.social_handle)}

    return run
