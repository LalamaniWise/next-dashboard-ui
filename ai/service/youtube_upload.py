"""Upload a video to the school's YouTube channel (resumable upload), and
keep the school's playlists."""

import http.client
import random
import socket
import time

# Uploading, and (force-ssl) making playlists and adding videos to them
SCOPES = ["https://www.googleapis.com/auth/youtube.upload", "https://www.googleapis.com/auth/youtube.force-ssl"]
TOKEN_URI = "https://oauth2.googleapis.com/token"
EDUCATION = "27"
CHUNK = 8 * 1024 * 1024
MAX_RETRIES = 8
RETRY_STATUS = {500, 502, 503, 504}
RETRY_ERRORS = (http.client.IncompleteRead, http.client.ResponseNotReady, ConnectionError,
                socket.timeout, TimeoutError, OSError)


def credentials(settings):
    from google.oauth2.credentials import Credentials
    return Credentials(
        token=None,
        refresh_token=settings.youtube_refresh_token,
        token_uri=TOKEN_URI,
        client_id=settings.youtube_client_id,
        client_secret=settings.youtube_client_secret,
        # Not asked for again on refresh, so a token from before playlists
        # (upload only) keeps uploading; playlists then say to sign in again
    )


def upload_body(title, description, language, settings):
    return {
        "snippet": {
            "title": title,
            "description": description,
            "categoryId": EDUCATION,
            "defaultLanguage": language,
            "defaultAudioLanguage": language,
        },
        "status": {
            "privacyStatus": settings.youtube_privacy,
            "selfDeclaredMadeForKids": settings.made_for_kids,
            "embeddable": True,
        },
    }


def upload(path, title, description, language, settings, sleep=time.sleep):
    """Returns (video id, privacy status YouTube actually gave it)."""
    from googleapiclient.discovery import build
    from googleapiclient.errors import HttpError
    from googleapiclient.http import MediaFileUpload

    youtube = build("youtube", "v3", credentials=credentials(settings), cache_discovery=False)
    request = youtube.videos().insert(
        part="snippet,status",
        body=upload_body(title, description, language, settings),
        media_body=MediaFileUpload(path, mimetype="video/mp4", chunksize=CHUNK, resumable=True),
    )

    response, retries = None, 0
    while response is None:
        try:
            _, response = request.next_chunk()
            continue
        except HttpError as err:
            if err.resp.status not in RETRY_STATUS:
                raise
            problem = err
        except RETRY_ERRORS as err:
            problem = err
        retries += 1
        if retries > MAX_RETRIES:
            raise RuntimeError(f"YouTube upload kept failing: {problem}")
        # Back off and carry on from the last chunk YouTube received
        sleep(min(64, 2 ** retries) * random.uniform(0.5, 1))

    if "id" not in response:
        raise RuntimeError(f"YouTube upload failed: {response}")
    return response["id"], response.get("status", {}).get("privacyStatus")


def set_thumbnail(video_id, image_path, settings):
    """Uploads the cover as the video's thumbnail. YouTube answers 403
    "forbidden" until the channel is phone-verified (youtube.com/verify)."""
    from googleapiclient.discovery import build
    from googleapiclient.http import MediaFileUpload

    youtube = build("youtube", "v3", credentials=credentials(settings), cache_discovery=False)
    mimetype = "image/png" if image_path.lower().endswith(".png") else "image/jpeg"
    youtube.thumbnails().set(videoId=video_id, media_body=MediaFileUpload(image_path, mimetype=mimetype)).execute()


class NeedsNewLogin(Exception):
    """The YouTube login is too old for playlists or has expired."""


def _service(settings):
    from googleapiclient.discovery import build
    return build("youtube", "v3", credentials=credentials(settings), cache_discovery=False)


def _call(request):
    from google.auth.exceptions import RefreshError
    from googleapiclient.errors import HttpError
    try:
        return request.execute()
    except RefreshError as err:
        raise NeedsNewLogin("The YouTube login has expired. Run python ai/service/youtube_auth.py "
                            "and put the new YOUTUBE_REFRESH_TOKEN in ai/service/.env.") from err
    except HttpError as err:
        if err.resp.status == 403 and "insufficient" in str(err).lower():
            raise NeedsNewLogin("The YouTube login only allows uploading. Run python ai/service/youtube_auth.py "
                                "once more so it can make playlists too.") from err
        raise


class Playlists:
    """The channel's playlists, looked up once and found by title, so the
    same playlist is never made twice (the live site and the copy on this PC
    each ask for it)."""

    def __init__(self, settings, youtube=None):
        self.settings = settings
        self.youtube = youtube or _service(settings)
        self._by_title = None

    def _load(self):
        found, token = {}, None
        while True:
            page = _call(self.youtube.playlists().list(part="snippet", mine=True, maxResults=50, pageToken=token))
            for item in page.get("items", []):
                found.setdefault(item["snippet"]["title"], item["id"])
            token = page.get("nextPageToken")
            if not token:
                return found

    def ensure(self, title, description="", known_id=None):
        """The id of the playlist with this title, made if there isn't one."""
        if self._by_title is None:
            self._by_title = self._load()
        if known_id and known_id in self._by_title.values():
            return known_id
        if title in self._by_title:
            return self._by_title[title]
        made = _call(self.youtube.playlists().insert(part="snippet,status", body={
            "snippet": {"title": title[:150], "description": (description or "")[:5000]},
            "status": {"privacyStatus": self.settings.youtube_playlist_privacy},
        }))
        self._by_title[title] = made["id"]
        return made["id"]

    def add(self, playlist_id, video_id):
        """Adds the video unless it's already there. Returns whether it was added."""
        there = _call(self.youtube.playlistItems().list(part="id", playlistId=playlist_id, videoId=video_id,
                                                        maxResults=1))
        if there.get("items"):
            return False
        _call(self.youtube.playlistItems().insert(part="snippet", body={
            "snippet": {"playlistId": playlist_id, "resourceId": {"kind": "youtube#video", "videoId": video_id}},
        }))
        return True
