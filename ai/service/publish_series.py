"""Post the lesson video series made before posting existed (ai/video/*-series)
to Facebook and TikTok, and put every published video in its playlists.

    python publish_series.py                    # every series
    python publish_series.py --series=gaap      # only ai/video/gaap-series
    python publish_series.py --playlists-only   # playlists only, no Facebook or TikTok

It tells each app in SOCIAL_APP_URLS where each series video's MP4 is on this
PC (matched by its YouTube link in <series>/uploads.json). Videos the app has
published are then queued; this service posts them SOCIAL_DAILY_LIMIT a day
per platform. Safe to run again: nothing is posted twice.
"""

import glob
import json
import os
import re
import sys

import httpx

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)

from config import VIDEO_DIR, load_settings  # noqa: E402

YOUTUBE_ID = re.compile(r"(?:v=|youtu\.be/|/shorts/)([A-Za-z0-9_-]{11})")


def series_sources(only=None, video_dir=VIDEO_DIR):
    """{YouTube id: "series:<folder>/<lesson>"} for the series videos whose MP4 is here."""
    found = {}
    for uploads in sorted(glob.glob(os.path.join(video_dir, "*-series", "uploads.json"))):
        folder = os.path.basename(os.path.dirname(uploads))
        if only and folder != f"{only}-series":
            continue
        with open(uploads, encoding="utf-8") as fh:
            entries = json.load(fh)
        for lesson, entry in entries.items():
            match = YOUTUBE_ID.search(entry.get("url", ""))
            mp4 = os.path.join(os.path.dirname(uploads), lesson, lesson + ".mp4")
            if not match:
                print(f"  {folder}/{lesson}: no YouTube link in uploads.json")
            elif not os.path.exists(mp4):
                print(f"  {folder}/{lesson}: no MP4 at {mp4}")
            else:
                found[match.group(1)] = f"series:{folder}/{lesson}"
    return found


def main():
    settings = load_settings()
    if not (settings.social_app_urls and settings.social_queue_secret):
        raise SystemExit("Set SOCIAL_APP_URLS and SOCIAL_QUEUE_SECRET in ai/service/.env (see README.md).")
    only = next((a.split("=", 1)[1] for a in sys.argv[1:] if a.startswith("--series=")), None)
    share = "--playlists-only" not in sys.argv

    sources = series_sources(only)
    if not sources and only:
        raise SystemExit(f"No videos found in ai/video/{only}-series.")
    print(f"{len(sources)} series videos found on this PC.")

    for base in settings.social_app_urls:
        try:
            res = httpx.post(f"{base}/api/social/backfill", json={"sources": sources, "share": share},
                             headers={"X-Social-Secret": settings.social_queue_secret}, timeout=300)
        except httpx.HTTPError as err:
            print(f"\n{base}: couldn't reach it ({err})")
            continue
        if res.status_code >= 400:
            print(f"\n{base}: {res.json().get('error', res.status_code) if res.content else res.status_code}")
            continue
        r = res.json()
        print(f"\n{base}:")
        print(f"  {r['linked']} series videos linked to their MP4"
              + (f"; {len(r['notInApp'])} aren't in this app" if r["notInApp"] else ""))
        print(f"  {r['published']} published videos checked; {r['playlistsAdded']} added to new playlists")
    print(f"\nThe video service now posts them, {settings.social_daily_limit} a day each to Facebook and TikTok"
          if share else "\nThe video service now puts them in their YouTube playlists.")


if __name__ == "__main__":
    main()
