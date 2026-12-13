"""One-time login to the school's Facebook Page. Prints a Page token that
doesn't expire.

    python facebook_auth.py

1. In your Meta developer app, open Tools > Graph API Explorer, pick the app,
   add the permissions pages_show_list, pages_read_engagement,
   pages_manage_posts and publish_video, and press Generate Access Token
   (sign in as an admin of the Page).
2. Run this and paste that token. It also needs the app's ID and secret (App
   settings > Basic); put them in ai/service/.env as FACEBOOK_APP_ID and
   FACEBOOK_APP_SECRET, or type them when asked.
3. Add the two printed lines to ai/service/.env.

The Page token keeps working until you change your Facebook password, remove
the app, or lose your role on the Page.
"""

import os

import httpx

from config import load_env_file
from facebook_upload import GRAPH


def get(path, **params):
    res = httpx.get(f"{GRAPH}{path}", params=params, timeout=30)
    data = res.json()
    if "error" in data:
        raise SystemExit(f"Facebook said: {data['error'].get('message')}")
    return data


def main():
    load_env_file()
    app_id = os.environ.get("FACEBOOK_APP_ID") or input("App ID: ").strip()
    app_secret = os.environ.get("FACEBOOK_APP_SECRET") or input("App secret: ").strip()
    short = input("Token from the Graph API Explorer: ").strip()

    # A user token that lasts 60 days; Page tokens made from it never expire
    user = get("/oauth/access_token", grant_type="fb_exchange_token", client_id=app_id,
               client_secret=app_secret, fb_exchange_token=short)["access_token"]
    pages = get("/me/accounts", access_token=user, fields="id,name,access_token,tasks").get("data", [])
    pages = [p for p in pages if "CREATE_CONTENT" in p.get("tasks", [])] or pages
    if not pages:
        raise SystemExit("That login doesn't manage any Pages. Sign in as an admin of the school's Page.")

    for i, page in enumerate(pages, 1):
        print(f"{i}. {page['name']}")
    choice = int(input("Which Page? ") or "1") if len(pages) > 1 else 1
    page = pages[choice - 1]
    print("\nAdd these lines to ai/service/.env (keep the token secret):\n")
    print(f"FACEBOOK_PAGE_ID={page['id']}")
    print(f"FACEBOOK_PAGE_TOKEN={page['access_token']}\n")


if __name__ == "__main__":
    main()
