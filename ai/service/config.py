"""Settings for the lesson-video service, read from environment variables.

Values in ai/service/.env are loaded first (that file is git-ignored), so you
don't have to set them in every terminal. Real environment variables win.
"""

import os
import shutil
from dataclasses import dataclass, field

HERE = os.path.dirname(os.path.abspath(__file__))
VIDEO_DIR = os.path.normpath(os.path.join(HERE, "..", "video"))
SAMPLE_LESSON = os.path.join(VIDEO_DIR, "lessons", "gr12-maths-stationary-points.json")
VOICE_DIR = os.path.normpath(os.path.join(HERE, "..", "voice", "voices"))

# Ready-made English voices, fetched by ai/voice/get_voices.py. Their licences
# require credit, so the credit goes in each video's YouTube description.
PIPER_LIBRARY = {
    "piper-cori": {
        "path": "en/en_GB/cori/medium",
        "file": "en_GB-cori-medium.onnx",
        "credit": "Narration: Piper voice \"cori\", the voice of Cori Samuel, from the Hi-Fi "
                  "Multi-Speaker English TTS Dataset by NVIDIA (CC BY 4.0).",
    },
    "piper-northern-male": {
        "path": "en/en_GB/northern_english_male/medium",
        "file": "en_GB-northern_english_male-medium.onnx",
        "credit": "Narration: Piper voice \"northern_english_male\", from OpenSLR dataset 83 "
                  "(CC BY-SA 4.0).",
    },
}

# Same list as the Create video form in the app
SUBJECTS = (
    "Mathematics", "Mathematical Literacy", "Technical Mathematics", "Life Sciences",
    "Physical Sciences", "Geography", "EGD", "Accounting", "Economics",
    "Business Studies", "English", "Afrikaans",
)
GRADES = (8, 9, 10, 11, 12)
LANGUAGES = ("en", "af")
VOICES = ("espeak", "piper", *PIPER_LIBRARY)
PRIVACY = ("private", "unlisted", "public")
MAX_TOPIC = 1000
MAX_SOURCE_MB = 10
# What a finished job can hand back: name -> (file, content type)
JOB_FILES = {
    "video": ("lesson.mp4", "video/mp4"),
    "activity": ("activity.pdf", "application/pdf"),
    "memo": ("memo.pdf", "application/pdf"),
    "cover": ("cover.jpg", "image/jpeg"),
}
# Finished jobs whose files are kept
KEEP_OUTPUTS = 30
# ...and older ones whose video hasn't been posted to Facebook and TikTok yet,
# for up to this many days
KEEP_UNPOSTED_DAYS = 30
TIKTOK_PRIVACY = ("PUBLIC_TO_EVERYONE", "MUTUAL_FOLLOW_FRIENDS", "FOLLOWER_OF_CREATOR", "SELF_ONLY")


def library_model(voice: str) -> str:
    return os.path.join(VOICE_DIR, PIPER_LIBRARY[voice]["file"])


def load_env_file(path=os.path.join(HERE, ".env")):
    if not os.path.exists(path):
        return
    with open(path, encoding="utf-8") as fh:
        for line in fh:
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, value = line.split("=", 1)
            os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))


def _flag(name, default=False):
    value = os.environ.get(name, "").strip().lower()
    if not value:
        return default
    return value in ("1", "true", "yes", "on")


@dataclass
class Settings:
    secret: str
    port: int = 8765
    work_dir: str = os.path.join(HERE, "work")
    jobs_file: str = os.path.join(HERE, "jobs.json")
    dry_run: bool = False
    # "anthropic" writes each lesson with Claude; "sample" always uses the
    # sample lesson (for testing the pipeline without an API key)
    writer: str = "anthropic"
    quality: str = "m"
    piper_voices: dict = field(default_factory=dict)
    youtube_client_id: str = ""
    youtube_client_secret: str = ""
    youtube_refresh_token: str = ""
    youtube_privacy: str = "unlisted"
    made_for_kids: bool = False
    max_queued: int = 20
    # On the video cover and worksheets. Defaults: the app's built-in logo
    # (public/logo.png) and the school's name
    logo_path: str = ""
    school_name: str = "Capital Mathematics Studies"
    # On the cover, the YouTube description and the share caption; empty leaves it off
    social_handle: str = "Lalamani Ramaru"
    # POSTING published videos (social_worker.py): the apps to collect them
    # from (the live site, and the copy on this PC) and their shared secret
    social_app_urls: list = field(default_factory=list)
    social_queue_secret: str = ""
    social_poll_seconds: int = 60
    # Most posts a day to Facebook and to TikTok, so a backlog (the series
    # videos) goes out a few at a time instead of all at once
    social_daily_limit: int = 10
    # Pretend to post, for testing against a local copy of the app
    social_dry_run: bool = False
    # The school's YouTube playlists: private, unlisted or public
    youtube_playlist_privacy: str = "public"
    facebook_page_id: str = ""
    facebook_page_token: str = ""
    tiktok_client_key: str = ""
    tiktok_client_secret: str = ""
    # What TikTok posts should be; until TikTok audits the app it only allows SELF_ONLY
    tiktok_privacy: str = "PUBLIC_TO_EVERYONE"
    # TikTok's tokens change every time they're renewed, so they're kept here
    # (git-ignored) rather than in .env
    tokens_file: str = os.path.join(HERE, "social_tokens.json")

    @property
    def uploads_dir(self) -> str:
        return os.path.join(self.work_dir, "uploads")

    @property
    def outputs_dir(self) -> str:
        return os.path.join(self.work_dir, "outputs")

    @property
    def posted_file(self) -> str:
        # Which AI videos have been posted where, so their MP4 can go
        return os.path.join(self.work_dir, "posted.json")

    @property
    def post_log_file(self) -> str:
        # When each Facebook and TikTok post went out, for SOCIAL_DAILY_LIMIT
        return os.path.join(self.work_dir, "post_log.json")

    @property
    def uploaded_file(self) -> str:
        # Uploaded videos this service has put on YouTube, and their ids
        return os.path.join(self.work_dir, "uploaded.json")

    @property
    def downloads_dir(self) -> str:
        # Copies of uploaded videos, while they're being posted
        return os.path.join(self.work_dir, "downloads")

    def problems(self, language: str, voice: str) -> list:
        """Reasons a job with these options can't run, so the app can say so
        straight away instead of after minutes of rendering."""
        found = []
        if self.writer == "anthropic" and not os.environ.get("ANTHROPIC_API_KEY"):
            found.append("ANTHROPIC_API_KEY is not set for the video service.")
        if voice == "piper" and not self.piper_voices.get(language):
            name = "PIPER_VOICE_" + language.upper()
            found.append(f"The piper voice needs {name} (a .onnx voice file) set for the video service.")
        if voice in PIPER_LIBRARY:
            model = library_model(voice)
            if language != "en":
                found.append("That voice only speaks English.")
            elif not (os.path.exists(model) and os.path.exists(model + ".json")):
                found.append("That voice isn't downloaded yet: run python ai/voice/get_voices.py.")
        if not self.dry_run and not (
            self.youtube_client_id and self.youtube_client_secret and self.youtube_refresh_token
        ):
            found.append("YouTube isn't connected: set YOUTUBE_CLIENT_ID, YOUTUBE_CLIENT_SECRET and "
                         "YOUTUBE_REFRESH_TOKEN (see ai/service/README.md), or DRY_RUN=1 to test.")
        return found


def load_settings() -> Settings:
    load_env_file()
    privacy = os.environ.get("YOUTUBE_PRIVACY", "unlisted").strip().lower()
    if privacy not in PRIVACY:
        raise SystemExit(f"YOUTUBE_PRIVACY must be one of {', '.join(PRIVACY)}")
    writer = os.environ.get("WRITER", "anthropic").strip().lower()
    if writer not in ("anthropic", "sample"):
        raise SystemExit("WRITER must be anthropic or sample")
    return Settings(
        secret=os.environ.get("VIDEO_SERVICE_SECRET", ""),
        port=int(os.environ.get("VIDEO_SERVICE_PORT", "8765")),
        work_dir=os.environ.get("VIDEO_WORK_DIR") or os.path.join(HERE, "work"),
        dry_run=_flag("DRY_RUN"),
        writer=writer,
        quality=os.environ.get("RENDER_QUALITY", "m"),
        piper_voices={lang: os.environ.get("PIPER_VOICE_" + lang.upper(), "") for lang in LANGUAGES},
        youtube_client_id=os.environ.get("YOUTUBE_CLIENT_ID", ""),
        youtube_client_secret=os.environ.get("YOUTUBE_CLIENT_SECRET", ""),
        youtube_refresh_token=os.environ.get("YOUTUBE_REFRESH_TOKEN", ""),
        youtube_privacy=privacy,
        # The learners are high-school age, so videos are not "made for kids"
        made_for_kids=_flag("YOUTUBE_MADE_FOR_KIDS"),
        logo_path=os.environ.get("SCHOOL_LOGO", "").strip(),
        school_name=os.environ.get("SCHOOL_NAME", "").strip() or "Capital Mathematics Studies",
        social_handle=os.environ.get("SOCIAL_HANDLE", "Lalamani Ramaru").strip(),
        social_app_urls=[u.strip().rstrip("/") for u in os.environ.get("SOCIAL_APP_URLS", "").split(",")
                         if u.strip()],
        social_queue_secret=os.environ.get("SOCIAL_QUEUE_SECRET", "").strip(),
        social_poll_seconds=max(15, int(os.environ.get("SOCIAL_POLL_SECONDS", "60"))),
        social_daily_limit=max(1, int(os.environ.get("SOCIAL_DAILY_LIMIT", "10"))),
        social_dry_run=_flag("SOCIAL_DRY_RUN"),
        youtube_playlist_privacy=_choice("YOUTUBE_PLAYLIST_PRIVACY", "public", PRIVACY),
        facebook_page_id=os.environ.get("FACEBOOK_PAGE_ID", "").strip(),
        facebook_page_token=os.environ.get("FACEBOOK_PAGE_TOKEN", "").strip(),
        tiktok_client_key=os.environ.get("TIKTOK_CLIENT_KEY", "").strip(),
        tiktok_client_secret=os.environ.get("TIKTOK_CLIENT_SECRET", "").strip(),
        tiktok_privacy=_choice("TIKTOK_PRIVACY", "PUBLIC_TO_EVERYONE", TIKTOK_PRIVACY, upper=True),
    )


def _choice(name, default, allowed, upper=False):
    value = os.environ.get(name, "").strip() or default
    value = value.upper() if upper else value.lower()
    if value not in allowed:
        raise SystemExit(f"{name} must be one of {', '.join(allowed)}")
    return value


def add_tools_to_path():
    """On Windows the espeak-ng and MiKTeX installers don't always put their
    programs on PATH for terminals that were already open."""
    if os.name != "nt":
        return
    extra = []
    if not shutil.which("espeak-ng"):
        extra.append(os.path.join(os.environ.get("ProgramFiles", r"C:\Program Files"), "eSpeak NG"))
    if not shutil.which("latex"):
        extra += [
            os.path.join(os.environ.get("LOCALAPPDATA", ""), "Programs", "MiKTeX", "miktex", "bin", "x64"),
            os.path.join(os.environ.get("ProgramFiles", r"C:\Program Files"), "MiKTeX", "miktex", "bin", "x64"),
        ]
    found = [d for d in extra if os.path.isdir(d)]
    if found:
        os.environ["PATH"] = os.pathsep.join(found + [os.environ.get("PATH", "")])
