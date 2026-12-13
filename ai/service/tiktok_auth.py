"""One-time login to the school's TikTok account. Saves the tokens in
social_tokens.json (git-ignored), where the video service renews them.

    python tiktok_auth.py https://<live site>

1. In your TikTok developer app, add Login Kit and the Content Posting API
   (with Direct Post), and set the redirect URI to
   https://<live site>/api/social/tiktok/callback. TikTok only allows https
   redirects, so it has to be the live site.
2. Put TIKTOK_CLIENT_KEY and TIKTOK_CLIENT_SECRET in ai/service/.env.
3. Run this. Open the link it prints, sign in with the school's TikTok
   account and allow access. The page you land on shows a code: paste it here.

The login lasts a year; the service renews it as it posts.
"""

import secrets
import sys
import urllib.parse

import httpx

from config import load_settings
from tiktok_upload import save_tokens, token_request

AUTHORIZE = "https://www.tiktok.com/v2/auth/authorize/"
SCOPES = "user.info.basic,video.publish"


def main():
    settings = load_settings()
    if not (settings.tiktok_client_key and settings.tiktok_client_secret):
        raise SystemExit("Put TIKTOK_CLIENT_KEY and TIKTOK_CLIENT_SECRET in ai/service/.env first.")
    site = (sys.argv[1] if len(sys.argv) > 1 else input("Live site address (https://...): ")).strip().rstrip("/")
    if not site.startswith("https://"):
        raise SystemExit("TikTok needs the https address of the live site.")
    redirect = f"{site}/api/social/tiktok/callback"
    state = secrets.token_urlsafe(16)
    link = AUTHORIZE + "?" + urllib.parse.urlencode({
        "client_key": settings.tiktok_client_key, "scope": SCOPES, "response_type": "code",
        "redirect_uri": redirect, "state": state,
    })
    print(f"\nOpen this link, sign in with the school's TikTok account and allow access:\n\n{link}\n")
    answer = input("Paste the code (or the whole address of the page you landed on): ").strip()
    if answer.startswith("http"):
        query = urllib.parse.parse_qs(urllib.parse.urlparse(answer).query)
        if query.get("state", [state])[0] != state:
            raise SystemExit("That page was for a different login. Run this again.")
        answer = query.get("code", [""])[0]
    code = urllib.parse.unquote(answer)
    if not code:
        raise SystemExit("No code given.")

    with httpx.Client(timeout=30) as client:
        data = token_request(client, settings, grant_type="authorization_code", code=code, redirect_uri=redirect)
    save_tokens(settings, data)
    print(f"\nTikTok is connected. The tokens are in {settings.tokens_file} (keep that file private).")


if __name__ == "__main__":
    main()
