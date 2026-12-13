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
UPLOAD = "0f8fad5b-d9cb-469f-a165-70867728950e.mp4"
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
    lesson = series_video(tmp_path, monkeypatch)
    assert source_path("series:gaap-series/gaap-01-what", settings) == str(lesson)


def series_video(tmp_path, monkeypatch, caption="Written caption"):
    folder = tmp_path / "video" / "gaap-series" / "gaap-01-what"
    folder.mkdir(parents=True)
    (folder / "gaap-01-what.mp4").write_bytes(b"x")
    (folder.parent / "uploads.json").write_text(json.dumps({"gaap-01-what": {"shareCaption": caption}}))
    monkeypatch.setattr(social_worker, "VIDEO_DIR", str(tmp_path / "video"))
    return folder / "gaap-01-what.mp4"


@pytest.mark.parametrize("source", [
    None, "", "job:../../etc", "job:" + "a" * 31, "series:../secret", "series:gaap-series/..",
    "series:gaap-series/X.mp4", "series:a/b/c", "series:gaap-series/missing", "upload:whatever",
    "upload:../" + UPLOAD, "upload:" + UPLOAD, "job:" + "b" * 32,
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


# --- series videos ---------------------------------------------------------------------

def test_series_video_uses_its_written_caption(tmp_path, monkeypatch):
    series_video(tmp_path, monkeypatch, caption="GAAP caption #Accounting")
    video = task(source="series:gaap-series/gaap-01-what")["video"]
    assert social_worker.caption_for(video, make_settings(tmp_path)) == "GAAP caption #Accounting"


# --- uploaded videos --------------------------------------------------------------------

def test_upload_is_downloaded_from_blob_without_the_secret(tmp_path):
    seen = []

    def handler(request):
        seen.append((request.url.host, request.headers.get("X-Social-Secret")))
        if request.url.host == "app.test":
            assert request.url.path == "/api/social/queue/7/file"
            return httpx.Response(302, headers={"location": "https://blob.test/videos/x?sig=1"})
        return httpx.Response(200, content=b"video bytes")

    settings = make_settings(tmp_path)
    worker = Worker(settings, client=httpx.Client(transport=httpx.MockTransport(handler)))
    t = task(source=f"upload:{UPLOAD}")
    t["_fetch"] = lambda path: worker.download(APP, 7, path)
    path = source_path(t["video"]["source"], settings, t["_fetch"])
    with open(path, "rb") as fh:
        assert fh.read() == b"video bytes"
    assert seen == [("app.test", "queue-secret-0123456789"), ("blob.test", None)]
    # Downloaded once, then reused
    source_path(t["video"]["source"], settings, lambda p: pytest.fail("downloaded twice"))


def test_missing_upload_is_skipped(tmp_path):
    client = httpx.Client(transport=httpx.MockTransport(lambda r: httpx.Response(404, json={})))
    settings = make_settings(tmp_path)
    worker = Worker(settings, client=client)
    with pytest.raises(Skip):
        source_path(f"upload:{UPLOAD}", settings, lambda path: worker.download(APP, 7, path))


def test_upload_goes_on_youtube_once(tmp_path, monkeypatch):
    import youtube_upload
    settings = make_settings(tmp_path)
    os.makedirs(settings.downloads_dir)
    with open(os.path.join(settings.downloads_dir, UPLOAD), "wb") as fh:
        fh.write(b"x")
    uploads = []

    def fake_upload(path, title, description, language, settings):
        uploads.append((title, description))
        return "NEWvideo123", "unlisted"

    monkeypatch.setattr(youtube_upload, "upload", fake_upload)
    t = task("YOUTUBE", youtubeId=None, source=f"upload:{UPLOAD}", title="My <lesson>")
    assert social_worker.post_youtube(t, settings, None) == {"status": "DONE", "youtubeId": "NEWvideo123"}
    # The app didn't hear back and hands it out again: not uploaded twice
    assert social_worker.post_youtube(t, settings, None) == {"status": "DONE", "youtubeId": "NEWvideo123"}
    assert len(uploads) == 1
    title, description = uploads[0]
    assert title == "My lesson" and "Subject: Accounting" in description and "Narration" not in description


def test_video_not_on_youtube_without_a_file_is_skipped(tmp_path):
    with pytest.raises(Skip):
        social_worker.post_youtube(task("YOUTUBE", youtubeId=None, source=None), make_settings(tmp_path), None)


def test_old_downloads_are_removed(tmp_path):
    settings = make_settings(tmp_path)
    os.makedirs(settings.downloads_dir)
    old, new = (os.path.join(settings.downloads_dir, n) for n in ("old.mp4", "new.mp4"))
    for path in (old, new):
        open(path, "wb").close()
    os.utime(old, (time.time() - 3 * 86400,) * 2)
    social_worker.prune_downloads(settings)
    assert os.listdir(settings.downloads_dir) == ["new.mp4"]


# --- the daily limit ----------------------------------------------------------------

def test_daily_limit_holds_back_a_platform(tmp_path):
    settings = make_settings(tmp_path, social_daily_limit=2)
    now = time.time()
    social_worker.mark_posted("series:x-series/y", "TIKTOK", settings, now=lambda: now - 90000)
    social_worker.mark_posted("series:x-series/y", "TIKTOK", settings, now=lambda: now - 60)
    assert social_worker.full_platforms(settings) == []
    social_worker.mark_posted("series:x-series/y", "TIKTOK", settings)
    assert social_worker.full_platforms(settings) == ["TIKTOK"]

    asked = []

    def handler(request):
        asked.append(dict(request.url.params))
        return httpx.Response(200, json={"tasks": []})

    Worker(settings, client=httpx.Client(transport=httpx.MockTransport(handler)), handlers={}).round()
    assert asked == [{"limit": "3", "skip": "TIKTOK"}]


def test_series_scan_matches_youtube_links_to_mp4s(tmp_path, capsys):
    from publish_series import series_sources
    folder = tmp_path / "gaap-series"
    for lesson in ("gaap-01-what", "gaap-02-cost"):
        (folder / lesson).mkdir(parents=True)
    (folder / "gaap-01-what" / "gaap-01-what.mp4").write_bytes(b"x")
    (folder / "uploads.json").write_text(json.dumps({
        "gaap-01-what": {"url": "https://www.youtube.com/watch?v=K13V7Fd5CSI"},
        "gaap-02-cost": {"url": "https://www.youtube.com/watch?v=AAAAAAAAAAA"},
    }))
    assert series_sources(video_dir=str(tmp_path)) == {"K13V7Fd5CSI": "series:gaap-series/gaap-01-what"}
    assert "gaap-02-cost: no MP4" in capsys.readouterr().out
    assert series_sources("algebra", video_dir=str(tmp_path)) == {}


def test_playlist_without_an_app_copy_is_filled_but_not_reported(tmp_path):
    # A subject the school doesn't offer has no playlist in the app, only on YouTube
    yt = FakeYouTube()
    settings = make_settings(tmp_path)
    t = dict(task("YOUTUBE"), playlists=[{"id": None, "title": "Grade 12 EGD", "youtubePlaylistId": None}])
    assert social_worker.post_youtube(t, settings, lambda: Playlists(settings, youtube=yt)) == \
        {"status": "DONE", "playlists": {}}
    assert yt.items == {("PL1", "abcdefghijk")}
