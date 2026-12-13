"""Post a video to the school's Facebook Page (chunked upload through the
Graph API). FACEBOOK_PAGE_ID and FACEBOOK_PAGE_TOKEN come from
facebook_auth.py."""

import os

import httpx

GRAPH_VERSION = "v23.0"
GRAPH = f"https://graph.facebook.com/{GRAPH_VERSION}"
GRAPH_VIDEO = f"https://graph-video.facebook.com/{GRAPH_VERSION}"
TIMEOUT = httpx.Timeout(30, read=300, write=300)
# Facebook won't take a longer title
MAX_TITLE = 255


class FacebookError(Exception):
    def __init__(self, message, permanent=False):
        super().__init__(message)
        # A problem trying again won't fix (a bad or expired token, a refused video)
        self.permanent = permanent


def _check(res):
    try:
        data = res.json()
    except ValueError:
        data = {}
    if res.status_code < 400 and "error" not in data:
        return data
    err = data.get("error") or {}
    message = err.get("error_user_msg") or err.get("message") or f"Facebook answered with error {res.status_code}"
    # 190: the token is no good; 10 and 200-299: a missing permission
    code = err.get("code")
    permanent = code == 190 or code == 10 or (isinstance(code, int) and 200 <= code < 300)
    if code == 190:
        message += " Run python ai/service/facebook_auth.py and put the new FACEBOOK_PAGE_TOKEN in ai/service/.env."
    raise FacebookError(message, permanent=permanent)


def post_video(path, title, description, settings, client=None):
    """Uploads the MP4 to the Page as a published video. Returns (video id, link)."""
    if not (settings.facebook_page_id and settings.facebook_page_token):
        raise FacebookError("Facebook isn't connected: set FACEBOOK_PAGE_ID and FACEBOOK_PAGE_TOKEN "
                            "(see ai/service/README.md).", permanent=True)
    own = client is None
    client = client or httpx.Client(timeout=TIMEOUT)
    url = f"{GRAPH_VIDEO}/{settings.facebook_page_id}/videos"
    token = {"access_token": settings.facebook_page_token}
    try:
        size = os.path.getsize(path)
        start = _check(client.post(url, data={**token, "upload_phase": "start", "file_size": str(size)}))
        session = start["upload_session_id"]
        begin, end = int(start["start_offset"]), int(start["end_offset"])
        with open(path, "rb") as fh:
            # Facebook says which bytes it wants next until it has them all
            while begin < end:
                fh.seek(begin)
                chunk = fh.read(end - begin)
                step = _check(client.post(
                    url,
                    data={**token, "upload_phase": "transfer", "upload_session_id": session,
                          "start_offset": str(begin)},
                    files={"video_file_chunk": ("chunk.mp4", chunk, "application/octet-stream")},
                ))
                begin, end = int(step["start_offset"]), int(step["end_offset"])
        _check(client.post(url, data={
            **token, "upload_phase": "finish", "upload_session_id": session,
            "title": title[:MAX_TITLE], "description": description, "published": "true",
        }))
    except httpx.HTTPError as err:
        raise FacebookError(f"Couldn't reach Facebook: {err}") from err
    finally:
        if own:
            client.close()
    video_id = str(start["video_id"])
    return video_id, f"https://www.facebook.com/{settings.facebook_page_id}/videos/{video_id}"
