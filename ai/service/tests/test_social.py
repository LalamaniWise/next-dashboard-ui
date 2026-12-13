"""Posting published videos (social_worker.py, facebook_upload.py,
tiktok_upload.py, the playlist part of youtube_upload.py). Every platform
and the app are faked with httpx.MockTransport.

    cd ai/service
    python -m pytest tests/test_social.py
"""

import json
import os
import sys
import time
from urllib.parse import parse_qs

import httpx
import pytest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))

import facebook_upload  # noqa: E402
import pipeline  # noqa: E402
import social_worker  # noqa: E402
import tiktok_upload  # noqa: E402
from config import Settings  # noqa: E402
from social_worker import Fail, Skip, Worker, source_path  # noqa: E402
from youtube_upload import Playlists  # noqa: E402

JOB = "a" * 32
APP = "http://app.test"


def make_settings(tmp_path, **overrides):
    values = dict(secret="test-secret-0123456789", work_dir=str(tmp_path / "work"),
                  jobs_file=str(tmp_path / "jobs.json"), tokens_file=str(tmp_path / "tokens.json"),
                  social_app_urls=[APP], social_queue_secret="queue-secret-0123456789",
                  facebook_page_id="111", facebook_page_token="page-token",
                  tiktok_client_key="key", tiktok_client_secret="secret")
    values.update(overrides)
    return Settings(**values)


def job_video(settings, data=b"x" * 100):
    folder = os.path.join(settings.outputs_dir, JOB)
    os.makedirs(folder, exist_ok=True)
    path = os.path.join(folder, "lesson.mp4")
    with open(path, "wb") as fh:
        fh.write(data)
    return path


def task(platform="FACEBOOK", **video):
    return {"id": 7, "platform": platform, "attempts": 0, "playlists": [], "video": {
        "id": 3, "title": "Bank reconciliations", "subject": "Accounting", "grade": 12, "grades": [12],
        "topic": "Bank reconciliations", "subtopic": None, "youtubeId": "abcdefghijk", "source": f"job:{JOB}",
        **video}}


# --- where the MP4 is ---------------------------------------------------------

def test_source_path_finds_job_and_series_videos(tmp_path, monkeypatch):
    settings = make_settings(tmp_path)
    path = job_video(settings)
    assert source_path(f"job:{JOB}", settings) == path
    series = tmp_path / "video" / "gaap-series"
    series.mkdir(parents=True)
    (series / "gaap-01.mp4").write_bytes(b"x")
    monkeypatch.setattr(social_worker, "VIDEO_DIR", str(tmp_path / "video"))
    assert source_path("series:gaap-series/gaap-01.mp4", settings) == str(series / "gaap-01.mp4")


@pytest.mark.parametrize("source", [
    None, "", "job:../../etc", "job:" + "a" * 31, "series:../secret/x.mp4", "series:gaap-series/../x.mp4",
    "series:gaap-series/x.exe", "series:a/b/c.mp4", "upload:whatever", "job:" + "b" * 32,
])
def test_source_path_skips_unknown_or_missing_files(tmp_path, source):
    with pytest.raises(Skip):
        source_path(source, make_settings(tmp_path))


# --- the worker -----------------------------------------------------------------

def fake_app(tasks, reports, status=200):
    def handler(request):
        assert request.headers["X-Social-Secret"] == "queue-secret-0123456789"
        if request.method == "GET":
            return httpx.Response(status, json={"tasks": tasks})
        reports.append((request.url.path, json.loads(request.content)))
        return httpx.Response(200, json={"ok": True})
    return httpx.Client(transport=httpx.MockTransport(handler))


def test_worker_reports_each_outcome(tmp_path):
    def boom(_):
        raise ConnectionError("down")

    def skip(_):
        raise Skip("too long")

    def fail(_):
        raise Fail("log in again")

    handlers = {"YOUTUBE": lambda t: {"status": "DONE", "playlists": {"1": "PL1"}}, "FACEBOOK": boom,
                "TIKTOK": skip}
    tasks = [dict(task("YOUTUBE"), id=1), dict(task("FACEBOOK"), id=2), dict(task("TIKTOK"), id=3)]
    reports = []
    worker = Worker(make_settings(tmp_path), client=fake_app(tasks, reports), handlers=handlers)
    assert worker.round() == 3
    assert reports == [
        ("/api/social/queue/1", {"status": "DONE", "playlists": {"1": "PL1"}}),
        ("/api/social/queue/2", {"status": "RETRY", "error": "down"}),
        ("/api/social/queue/3", {"status": "SKIPPED", "error": "too long"}),
    ]
    worker.handlers = {"FACEBOOK": fail}
    assert worker.handle(task("FACEBOOK")) == {"status": "FAILED", "error": "log in again"}
    assert worker.handle(task("MYSPACE"))["status"] == "SKIPPED"


def test_worker_carries_on_when_an_app_is_down(tmp_path):
    reports = []
    worker = Worker(make_settings(tmp_path), client=fake_app([], reports, status=503), handlers={})
    assert worker.round() == 0


def test_worker_only_starts_when_configured(tmp_path):
    assert not Worker(make_settings(tmp_path, social_app_urls=[])).start()
    assert not Worker(make_settings(tmp_path, social_queue_secret="")).start()


def test_dry_run_posts_nothing(tmp_path):
    settings = make_settings(tmp_path, social_dry_run=True)
    job_video(settings)
    worker = Worker(settings)
    assert worker.handle(task("FACEBOOK"))["status"] == "DONE"
    youtube = dict(task("YOUTUBE"), playlists=[{"id": 4, "title": "Grade 12 Accounting"}])
    assert worker.handle(youtube) == {"status": "DONE", "playlists": {"4": "dry-run-4"}}


def test_caption_credits_the_voice_of_an_ai_video(tmp_path):
    settings = make_settings(tmp_path)
    with open(settings.jobs_file, "w", encoding="utf-8") as fh:
        json.dump([{"id": JOB, "voice": "piper-cori"}], fh)
    caption = social_worker.caption_for(task()["video"], settings)
    assert caption.startswith("Bank reconciliations\nAccounting · Grade 12")
    assert "Cori Samuel" in caption and "#BankReconciliations" in caption


# --- YouTube playlists ------------------------------------------------------------

class FakeYouTube:
    """Just enough of googleapiclient's YouTube object."""

    def __init__(self, playlists=None):
        self.lists = dict(playlists or {})
        self.items = set()
        self.inserted = []

    def playlists(self):
        outer = self

        class Res:
            def list(self, **kw):
                return Call(lambda: {"items": [{"id": i, "snippet": {"title": t}} for t, i in outer.lists.items()]})

            def insert(self, part, body):
                def go():
                    new_id = f"PL{len(outer.lists) + 1}"
                    outer.lists[body["snippet"]["title"]] = new_id
                    outer.inserted.append(body)
                    return {"id": new_id}
                return Call(go)
        return Res()

    def playlistItems(self):
        outer = self

        class Res:
            def list(self, playlistId, videoId, **kw):
                return Call(lambda: {"items": [1] if (playlistId, videoId) in outer.items else []})

            def insert(self, part, body):
                s = body["snippet"]
                return Call(lambda: outer.items.add((s["playlistId"], s["resourceId"]["videoId"])))
        return Res()


class Call:
    def __init__(self, fn):
        self.fn = fn

    def execute(self):
        return self.fn()


def test_playlists_are_found_by_title_and_never_made_twice(tmp_path):
    yt = FakeYouTube({"Grade 12 Accounting": "PLold"})
    playlists = Playlists(make_settings(tmp_path), youtube=yt)
    assert playlists.ensure("Grade 12 Accounting") == "PLold"
    made = playlists.ensure("Grade 12 Accounting: Bank reconciliations", "desc")
    assert playlists.ensure("Grade 12 Accounting: Bank reconciliations") == made
    assert len(yt.inserted) == 1 and yt.inserted[0]["status"]["privacyStatus"] == "public"
    # A known id that still exists wins over the title (it may have been renamed)
    assert playlists.ensure("Renamed", known_id="PLold") == "PLold"
    assert playlists.add("PLold", "vid") is True
    assert playlists.add("PLold", "vid") is False


def test_youtube_task_fills_playlists(tmp_path):
    yt = FakeYouTube()
    settings = make_settings(tmp_path)
    t = dict(task("YOUTUBE"), playlists=[{"id": 1, "title": "Grade 12 Accounting", "youtubePlaylistId": None},
                                         {"id": 2, "title": "Grade 12 Accounting: Bank reconciliations"}])
    result = social_worker.post_youtube(t, settings, lambda: Playlists(settings, youtube=yt))
    assert result == {"status": "DONE", "playlists": {"1": "PL1", "2": "PL2"}}
    assert yt.items == {("PL1", "abcdefghijk"), ("PL2", "abcdefghijk")}
    with pytest.raises(Skip):
        social_worker.post_youtube(task("YOUTUBE", youtubeId=None), settings, lambda: None)


# --- Facebook ----------------------------------------------------------------------

def test_facebook_uploads_in_the_chunks_it_asks_for(tmp_path):
    settings = make_settings(tmp_path)
    path = job_video(settings, b"0123456789")
    seen = []

    def handler(request):
        assert request.url.path == "/v23.0/111/videos"
        body = request.content
        phase = "finish" if b"finish" in body else "transfer" if b"transfer" in body else "start"
        seen.append(phase)
        if phase == "start":
            assert b"file_size" in body
            return httpx.Response(200, json={"video_id": 99, "upload_session_id": "s", "start_offset": "0",
                                             "end_offset": "6"})
        if phase == "transfer":
            if b"012345" in body:
                return httpx.Response(200, json={"start_offset": "6", "end_offset": "10"})
            assert b"6789" in body
            return httpx.Response(200, json={"start_offset": "10", "end_offset": "10"})
        assert b"Lesson" in body
        return httpx.Response(200, json={"success": True})

    client = httpx.Client(transport=httpx.MockTransport(handler))
    video_id, url = facebook_upload.post_video(path, "Lesson", "caption", settings, client=client)
    assert (video_id, url) == ("99", "https://www.facebook.com/111/videos/99")
    assert seen == ["start", "transfer", "transfer", "finish"]


def test_facebook_bad_token_is_permanent(tmp_path):
    settings = make_settings(tmp_path)
    path = job_video(settings)
    client = httpx.Client(transport=httpx.MockTransport(
        lambda r: httpx.Response(400, json={"error": {"code": 190, "message": "Session expired"}})))
    with pytest.raises(facebook_upload.FacebookError) as err:
        facebook_upload.post_video(path, "t", "d", settings, client=client)
    assert err.value.permanent and "facebook_auth.py" in str(err.value)
    with pytest.raises(facebook_upload.FacebookError):
        facebook_upload.post_video(path, "t", "d", make_settings(tmp_path, facebook_page_token=""))


# --- TikTok ------------------------------------------------------------------------

def save_tiktok_login(settings, expires_in=86400):
    tiktok_upload.save_tokens(settings, {"access_token": "at", "refresh_token": "rt", "expires_in": expires_in})


def tiktok_api(options=("PUBLIC_TO_EVERYONE", "SELF_ONLY"), max_seconds=600, final="PUBLISH_COMPLETE"):
    calls = []

    def handler(request):
        path = request.url.path
        calls.append((request.method, path, request.content))
        if path.endswith("/oauth/token/"):
            form = parse_qs(request.content.decode())
            assert form["refresh_token"] == ["rt"]
            return httpx.Response(200, json={"access_token": "at2", "refresh_token": "rt2", "expires_in": 86400})
        if path.endswith("/creator_info/query/"):
            return httpx.Response(200, json={"error": {"code": "ok"}, "data": {
                "creator_username": "school", "privacy_level_options": list(options),
                "max_video_post_duration_sec": max_seconds}})
        if path.endswith("/video/init/"):
            return httpx.Response(200, json={"error": {"code": "ok"}, "data": {
                "publish_id": "p1", "upload_url": "https://upload.test/put"}})
        if request.method == "PUT":
            return httpx.Response(201)
        if path.endswith("/status/fetch/"):
            return httpx.Response(200, json={"error": {"code": "ok"}, "data": {
                "status": final, "publicaly_available_post_id": [42], "fail_reason": "frame_rate_check_failed"}})
        raise AssertionError(path)

    return httpx.Client(transport=httpx.MockTransport(handler)), calls


def test_tiktok_posts_in_chunks_and_links_the_post(tmp_path, monkeypatch):
    monkeypatch.setattr(tiktok_upload, "CHUNK", 4)
    settings = make_settings(tmp_path)
    save_tiktok_login(settings)
    path = job_video(settings, b"0123456789")
    client, calls = tiktok_api()
    publish_id, url, privacy = tiktok_upload.post_video(path, "caption", settings, client=client,
                                                        sleep=lambda s: None, seconds=lambda p: 60)
    assert (publish_id, url, privacy) == ("p1", "https://www.tiktok.com/@school/video/42", "PUBLIC_TO_EVERYONE")
    init = json.loads(next(c for c in calls if c[1].endswith("/video/init/"))[2])
    # 10 bytes in chunks of 4: two chunks, the last one taking the rest
    assert init["source_info"] == {"source": "FILE_UPLOAD", "video_size": 10, "chunk_size": 4, "total_chunk_count": 2}
    assert [c[2] for c in calls if c[0] == "PUT"] == [b"0123", b"456789"]


def test_tiktok_falls_back_to_private_before_the_audit(tmp_path):
    assert tiktok_upload.choose_privacy("PUBLIC_TO_EVERYONE", ["SELF_ONLY"]) == "SELF_ONLY"
    assert tiktok_upload.choose_privacy("SELF_ONLY", ["PUBLIC_TO_EVERYONE", "SELF_ONLY"]) == "SELF_ONLY"
    assert tiktok_upload.chunks(3) == (3, 1)


def test_tiktok_skips_videos_that_are_too_long(tmp_path):
    settings = make_settings(tmp_path)
    save_tiktok_login(settings)
    client, calls = tiktok_api(max_seconds=180)
    with pytest.raises(tiktok_upload.TikTokError) as err:
        tiktok_upload.post_video(job_video(settings), "c", settings, client=client, seconds=lambda p: 600)
    assert err.value.skip
    assert not any(c[1].endswith("/video/init/") for c in calls)


def test_tiktok_failed_publish_is_permanent(tmp_path):
    settings = make_settings(tmp_path)
    save_tiktok_login(settings)
    client, _ = tiktok_api(final="FAILED")
    with pytest.raises(tiktok_upload.TikTokError) as err:
        tiktok_upload.post_video(job_video(settings), "c", settings, client=client, sleep=lambda s: None,
                                 seconds=lambda p: 60)
    assert err.value.permanent and "frame_rate_check_failed" in str(err.value)


def test_tiktok_renews_an_expired_token_and_keeps_the_new_one(tmp_path):
    settings = make_settings(tmp_path)
    save_tiktok_login(settings, expires_in=0)
    client, _ = tiktok_api()
    assert tiktok_upload.access_token(client, settings) == "at2"
    assert tiktok_upload.load_tokens(settings)["refresh_token"] == "rt2"


def test_tiktok_without_login_is_permanent(tmp_path):
    with pytest.raises(tiktok_upload.TikTokError) as err:
        tiktok_upload.access_token(None, make_settings(tmp_path))
    assert err.value.permanent


def test_private_tiktok_post_is_noted(tmp_path, monkeypatch):
    settings = make_settings(tmp_path)
    job_video(settings)
    monkeypatch.setattr(tiktok_upload, "post_video", lambda *a, **k: ("p1", None, "SELF_ONLY"))
    result = social_worker.post_tiktok(task("TIKTOK"), settings)
    assert result["status"] == "DONE" and "private" in result["error"]
    assert social_worker.load_posted(settings) == {JOB: ["TIKTOK"]}


# --- keeping MP4s until they're posted ------------------------------------------------

def test_prune_keeps_videos_waiting_to_be_posted(tmp_path, monkeypatch):
    monkeypatch.setattr(pipeline, "KEEP_OUTPUTS", 0)
    settings = make_settings(tmp_path)
    ids = {"posted": "1" * 32, "waiting": "2" * 32, "old": "3" * 32}
    for name, job_id in ids.items():
        os.makedirs(os.path.join(settings.outputs_dir, job_id))
    for platform in ("FACEBOOK", "TIKTOK"):
        social_worker.mark_posted(f"job:{ids['posted']}", platform, settings)
    old = time.time() - 40 * 86400
    os.utime(os.path.join(settings.outputs_dir, ids["old"]), (old, old))
    pipeline.prune_outputs(settings)
    assert sorted(os.listdir(settings.outputs_dir)) == [ids["waiting"]]
