# Lesson-video service

Makes the AI lesson videos for the app's **Create video** page: Claude writes
the lesson, `../video/render_lesson.py` renders it, and the MP4 is uploaded to
the school's YouTube channel. The app saves the YouTube link as a Video.

```
app (Next.js server) ──X-Video-Secret──► service (127.0.0.1:8765) ──► Claude ──► Manim ──► YouTube
```

Only the Next.js server talks to the service. It listens on 127.0.0.1 only and
every request needs the shared secret, so the browser never sees either.

## Setup

1. **Rendering tools.** Python 3.11+, `ffmpeg`, `espeak-ng` and LaTeX.
   - Windows: `winget install Gyan.FFmpeg`, `winget install --scope user MiKTeX.MiKTeX`
     and the eSpeak NG installer. Turn on MiKTeX's automatic package install
     (`initexmf --set-config-value=[MPM]AutoInstall=1`) so Manim's LaTeX
     packages download the first time they are needed.
   - Ubuntu / WSL: see `../README.md`.
2. **Python packages:**
   ```bash
   pip install -r ai/video/requirements.txt -r ai/service/requirements.txt
   ```
3. **Settings.** Copy `.env.example` to `.env` in this folder and fill it in.
   Put the same `VIDEO_SERVICE_SECRET`, plus `VIDEO_SERVICE_URL=http://127.0.0.1:8765`,
   in the app's `.env`.

## What a video job makes

On **Create video**, type what the lesson should explain, attach a PDF or a picture
(up to 10 MB) for it to teach from, or do both. Each job makes the video plus
an activity PDF and a memo PDF, typeset with LaTeX. Admins and teachers download them
from the Videos page; the service keeps the files of the last 30 jobs, the MP4 too.

### Posting to Facebook, TikTok and playlists

When an admin **publishes** a video in the app, it is:

- added to the app's own playlists for its subject and grade ("Grade 12 Accounting")
  and its topic ("Grade 12 Accounting: Bank reconciliations"), for each grade it's
  published to;
- queued to go in the same playlists on YouTube, and (if "Also post it to the
  school's Facebook Page and TikTok" is ticked) on the Facebook Page and TikTok.

The live site can't reach this PC, so this service collects the queued posts
itself: every `SOCIAL_POLL_SECONDS` it asks each app in `SOCIAL_APP_URLS`
(`/api/social/queue`, with `SOCIAL_QUEUE_SECRET`), posts the video and reports
back. The Videos page shows where each video has been posted, with **Retry** for
failures; hover a status to see why. Posts simply wait while this PC is off.
It runs inside `app.py`; `python social_worker.py --once` does one round on its own.

Facebook and TikTok get the MP4 from this PC: AI videos from the job's files (kept
until both are posted, or 30 days), series videos from `ai/video/<series>/`, and videos
teachers upload from the app. Videos added from a YouTube link have no file, so they only
go in the playlists. Neither Facebook nor TikTok lets apps make playlists, so make those in
their apps if you want them. At most `SOCIAL_DAILY_LIMIT` (default 10) videos a day go to
each of Facebook and TikTok, so a backlog goes out a few at a time.

**Videos teachers upload.** On the Videos page, **Upload video** takes an MP4 a teacher
recorded (up to 2 GB). The browser sends it straight to storage: Vercel Blob on the live
site, `storage/videos` on a server with a disk. It waits for approval like any video; admins
can watch it from the list first. Once published, this service downloads it, uploads it to
YouTube (then learners see it), and posts it like any other video. When it's on YouTube and
posted everywhere, the stored file is deleted to free the space: Vercel Blob's free plan
holds 1 GB.

**The series made before posting existed** (`ai/video/*-series`, with an `uploads.json`):
run `python publish_series.py` once. It tells the app where each series video's MP4 is
(matched by its YouTube link), puts every published video in its playlists, and queues the
series videos for Facebook and TikTok. `--series=gaap` does one series; `--playlists-only`
leaves Facebook and TikTok out. Running it again posts nothing twice.

Setup (once):

1. **Secret.** Make one (`python -c "import secrets; print(secrets.token_urlsafe(32))"`)
   and set it as `SOCIAL_QUEUE_SECRET` here, in the app's `.env`, and in the live
   site's environment variables on Vercel. Set `SOCIAL_APP_URLS` here to the live
   site's address and/or `http://localhost:3000`, comma separated.
2. **YouTube playlists.** Run `python youtube_auth.py` again and replace
   `YOUTUBE_REFRESH_TOKEN`: the old login could only upload. Playlists are
   `YOUTUBE_PLAYLIST_PRIVACY` (default public).
3. **Facebook Page.** At developers.facebook.com make an app (type Business) and
   make sure you're an admin of it and of the Page. Put its ID and secret in `.env`
   as `FACEBOOK_APP_ID` / `FACEBOOK_APP_SECRET`, then run `python facebook_auth.py`
   and follow it. It prints `FACEBOOK_PAGE_ID` and a `FACEBOOK_PAGE_TOKEN` that doesn't
   expire. While the Meta app is in development mode, its admins can post to their own
   Pages without Meta reviewing it.
4. **TikTok.** At developers.tiktok.com make an app with **Login Kit** and the
   **Content Posting API** (turn on Direct Post), with the redirect URI
   `https://<live site>/api/social/tiktok/callback`. Put `TIKTOK_CLIENT_KEY` and
   `TIKTOK_CLIENT_SECRET` in `.env` and run `python tiktok_auth.py https://<live site>`.
   **Then submit the app for TikTok's audit.** Until it passes, TikTok only allows
   private posts (only you can see them) and the TikTok account must be private while
   posting. Posts longer than TikTok allows the account are skipped.

To try it without posting anything, set `SOCIAL_DRY_RUN=1` and point
`SOCIAL_APP_URLS` at a local copy of the app.

The caption for Facebook and TikTok is the same as the one under **Share on TikTok or
Facebook** on the Videos page: title, subject, grade, a line asking viewers to follow
`SOCIAL_HANDLE` (default "Lalamani Ramaru"), the voice credit when one is needed, and
hashtags. You can still download a video and post it by hand. Leave `SOCIAL_HANDLE`
empty to leave the follow line off.

### Covers

Every video starts with a 3-second **cover**: the school logo, subject, grade, topic
and subtopic. Teachers can type the topic and subtopic on the Create video form; empty
ones are filled in by the AI. The same picture (`cover.jpg`, also downloadable) is
uploaded as the video's **YouTube thumbnail**. Custom thumbnails only work once the
school's YouTube channel is phone-verified (youtube.com/verify); until then YouTube
refuses, the video keeps YouTube's own thumbnail, and nothing else is affected.
The logo and name come from `SCHOOL_LOGO` and `SCHOOL_NAME` (see `.env.example`).
Draw a cover by hand with `python ai/video/cover.py --help`.

The app draws the same cover for its video lists (`src/lib/coverImage.tsx`), so videos
added from a YouTube link and playlist videos get covers too. Keep the two designs in step.

## Voices

- **Computer voice:** espeak, nothing to set up.
- **Cori and Northern English man:** ready-made English Piper voices. Run
  `python ai/voice/get_voices.py` once to download them (about 63 MB each). Their
  licences require credit, so it is added to each video's YouTube description.
- **Your trained voice:** set `PIPER_VOICE_EN` or `PIPER_VOICE_AF` (see `../voice/README.md`).

## Test it without Claude or YouTube

In `ai/service/.env`:

```
WRITER=sample      # always renders the sample lesson, no API key needed
DRY_RUN=1          # skips YouTube and returns a fake link
RENDER_QUALITY=l   # fastest render
```

Then run `python ai/service/app.py`, start the app, and use **Create video**.
The video is rendered for real, but the saved YouTube link points nowhere.

## Going live

1. **Claude:** set `ANTHROPIC_API_KEY` and `WRITER=anthropic`.
2. **YouTube:**
   1. In Google Cloud, create a project, enable the *YouTube Data API v3*, and
      create an OAuth client ID of type *Desktop app*.
   2. Put its ID and secret in `YOUTUBE_CLIENT_ID` and `YOUTUBE_CLIENT_SECRET`.
   3. Run `python ai/service/youtube_auth.py` and sign in with the account that
      owns the school's channel. Add the `YOUTUBE_REFRESH_TOKEN` line it prints.
   4. Until the Google Cloud project passes YouTube's API audit, YouTube makes
      every uploaded video private, whatever `YOUTUBE_PRIVACY` says.
3. Set `DRY_RUN=0` and restart the service.

The service checks the settings when a video is requested, so a missing key is
reported straight away on the Create video page rather than after rendering.

## How jobs run

- One video renders at a time; up to 20 more wait in the queue.
- Job status is saved in `jobs.json`, so a restart keeps the history. A job
  that was mid-render when the service stopped is marked failed.
- Each job's files are in `work/<job id>/` while it runs. They are deleted
  after a successful upload and kept after a failure so you can check them.

## Tests

```bash
cd ai/service
python -m pytest -q
```
