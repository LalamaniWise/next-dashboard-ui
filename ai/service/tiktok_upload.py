"""Post a video to the school's TikTok account (Content Posting API, direct
post with the file uploaded in chunks). tiktok_auth.py logs in once; the
tokens are kept in social_tokens.json and renewed here.

Until TikTok audits the app, it only allows private (SELF_ONLY) posts, and the
TikTok account itself must be private while posting.
"""

import json
import os
import subprocess
import threading
import time

import httpx

API = "https://open.tiktokapis.com/v2"
TIMEOUT = httpx.Timeout(30, read=300, write=300)
CHUNK = 10 * 1024 * 1024
# TikTok's limit for a caption
MAX_CAPTION = 2200
STATUS_WAIT = 300
_tokens_lock = threading.Lock()


class TikTokError(Exception):
    def __init__(self, message, permanent=False, skip=False):
        super().__init__(message)
        # Trying again won't help (not logged in, refused by TikTok)
        self.permanent = permanent
        # Nothing to post, e.g. the video is longer than TikTok allows
        self.skip = skip


# --- tokens ---------------------------------------------------------------

def load_tokens(settings):
    try:
        with open(settings.tokens_file, encoding="utf-8") as fh:
            return json.load(fh).get("tiktok")
    except (OSError, ValueError):
        return None


def save_tokens(settings, data, now=time.time):
    """Saves the answer of TikTok's token endpoint."""
    tokens = {
        "access_token": data["access_token"],
        "refresh_token": data["refresh_token"],
        "open_id": data.get("open_id"),
        "expires_at": now() + int(data.get("expires_in", 86400)),
        "refresh_expires_at": now() + int(data.get("refresh_expires_in", 365 * 86400)),
    }
    with _tokens_lock:
        try:
            with open(settings.tokens_file, encoding="utf-8") as fh:
                saved = json.load(fh)
        except (OSError, ValueError):
            saved = {}
        saved["tiktok"] = tokens
        tmp = settings.tokens_file + ".tmp"
        with open(tmp, "w", encoding="utf-8") as fh:
            json.dump(saved, fh, indent=1)
        os.replace(tmp, settings.tokens_file)
    return tokens


def token_request(client, settings, **fields):
    res = client.post(f"{API}/oauth/token/", data={
        "client_key": settings.tiktok_client_key, "client_secret": settings.tiktok_client_secret, **fields,
    }, headers={"Content-Type": "application/x-www-form-urlencoded"})
    data = res.json() if res.content else {}
    if res.status_code >= 400 or "access_token" not in data:
        raise TikTokError(data.get("error_description") or data.get("error") or f"TikTok login failed ({res.status_code})",
                          permanent=True)
    return data


def access_token(client, settings, now=time.time):
    tokens = load_tokens(settings)
    if not tokens or not (settings.tiktok_client_key and settings.tiktok_client_secret):
        raise TikTokError("TikTok isn't connected: set TIKTOK_CLIENT_KEY and TIKTOK_CLIENT_SECRET and run "
                          "python ai/service/tiktok_auth.py (see ai/service/README.md).", permanent=True)
    if tokens["expires_at"] - 300 > now():
        return tokens["access_token"]
    if tokens["refresh_expires_at"] <= now():
        raise TikTokError("The TikTok login has expired. Run python ai/service/tiktok_auth.py again.", permanent=True)
    data = token_request(client, settings, grant_type="refresh_token", refresh_token=tokens["refresh_token"])
    return save_tokens(settings, data, now)["access_token"]


# --- posting ----------------------------------------------------------------

def _api(client, token, path, body):
    res = client.post(f"{API}{path}", json=body, headers={
        "Authorization": f"Bearer {token}", "Content-Type": "application/json; charset=UTF-8",
    })
    try:
        data = res.json()
    except ValueError:
        data = {}
    err = data.get("error") or {}
    code = err.get("code", "ok" if res.status_code < 400 else "http_error")
    if code == "ok":
        return data.get("data") or {}
    message = err.get("message") or f"TikTok answered with error {res.status_code}"
    if code == "unaudited_client_can_only_post_to_private_accounts":
        message = ("TikTok only lets this app post while the TikTok account is private, until TikTok "
                   "has audited the app. Make the account private, or wait for the audit, then Retry.")
    permanent = code in ("access_token_invalid", "scope_not_authorized", "privacy_level_option_mismatch",
                         "unaudited_client_can_only_post_to_private_accounts", "spam_risk_user_banned_from_posting")
    raise TikTokError(f"{message} ({code})", permanent=permanent)


def video_seconds(path):
    try:
        out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", path],
                             capture_output=True, text=True, timeout=60)
        return float(out.stdout.strip())
    except (OSError, ValueError, subprocess.SubprocessError):
        return None


def choose_privacy(wanted, options):
    if wanted in options:
        return wanted
    if "SELF_ONLY" in options:
        return "SELF_ONLY"
    if not options:
        raise TikTokError("TikTok didn't say who posts may be shown to.")
    return options[0]


def chunks(size):
    """TikTok's chunk rules: 5-64 MB chunks, the rest joined onto the last
    one; a file smaller than one chunk goes in one piece."""
    if size <= CHUNK:
        return size, 1
    return CHUNK, size // CHUNK


def post_video(path, caption, settings, client=None, sleep=time.sleep, seconds=video_seconds):
    """Returns (publish id, link or None, privacy used)."""
    own = client is None
    client = client or httpx.Client(timeout=TIMEOUT)
    try:
        token = access_token(client, settings)
        creator = _api(client, token, "/post/publish/creator_info/query/", {})
        limit = creator.get("max_video_post_duration_sec")
        length = seconds(path)
        if limit and length and length > limit:
            raise TikTokError(f"The video is {round(length / 60)} minutes; TikTok allows this account "
                              f"{limit // 60} minutes.", skip=True)
        privacy = choose_privacy(settings.tiktok_privacy, creator.get("privacy_level_options") or [])

        size = os.path.getsize(path)
        chunk_size, count = chunks(size)
        init = _api(client, token, "/post/publish/video/init/", {
            "post_info": {
                "title": caption[:MAX_CAPTION],
                "privacy_level": privacy,
                "disable_comment": bool(creator.get("comment_disabled")),
                "disable_duet": bool(creator.get("duet_disabled")),
                "disable_stitch": bool(creator.get("stitch_disabled")),
            },
            "source_info": {"source": "FILE_UPLOAD", "video_size": size, "chunk_size": chunk_size,
                            "total_chunk_count": count},
        })
        publish_id = init["publish_id"]

        with open(path, "rb") as fh:
            for i in range(count):
                start = i * chunk_size
                # The last chunk takes whatever is left
                end = size if i == count - 1 else start + chunk_size
                fh.seek(start)
                res = client.put(init["upload_url"], content=fh.read(end - start), headers={
                    "Content-Type": "video/mp4", "Content-Range": f"bytes {start}-{end - 1}/{size}",
                })
                if res.status_code >= 400:
                    raise TikTokError(f"TikTok refused part {i + 1} of the upload ({res.status_code}).")

        # TikTok processes it; a post still processing after the wait is left
        # to finish (trying again would post it twice)
        waited = 0
        while waited < STATUS_WAIT:
            status = _api(client, token, "/post/publish/status/fetch/", {"publish_id": publish_id})
            if status.get("status") == "FAILED":
                raise TikTokError(f"TikTok couldn't publish it: {status.get('fail_reason', 'unknown reason')}.",
                                  permanent=True)
            if status.get("status") == "PUBLISH_COMPLETE":
                ids = status.get("publicaly_available_post_id") or []
                user = creator.get("creator_username")
                url = f"https://www.tiktok.com/@{user}/video/{ids[0]}" if ids and user else None
                return publish_id, url, privacy
            sleep(5)
            waited += 5
        return publish_id, None, privacy
    except httpx.HTTPError as err:
        raise TikTokError(f"Couldn't reach TikTok: {err}") from err
    finally:
        if own:
            client.close()
