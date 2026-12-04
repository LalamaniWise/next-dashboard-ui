"""Make the recording sessions the phone recorder offers (public/voice/sessions.json).

    python make_sessions.py

Session 1 is sentences_en.txt (a wide mix of sounds). The rest are
sentences from every lesson in ../video/lessons, mixed so each session
covers many topics, about 100 sentences (7-8 minutes) each. Run it again
after adding lessons: sessions that exist keep their sentences, so
recordings already made still match, and new sentences go into new
sessions.
"""

import argparse
import glob
import json
import os
import random

from make_sentences import sentences_from

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "..", "public", "voice", "sessions.json")
PER_SESSION = 100
# About how fast people read aloud, for the minutes shown per session
WORDS_PER_MINUTE = 140


def read_lines(path):
    with open(path, encoding="utf-8") as fh:
        return [l.strip() for l in fh if l.strip() and not l.startswith("#")]


def session(number, title, lines):
    words = sum(len(l.split()) for l in lines)
    return {
        "id": f"session{number:02d}",
        "title": f"Session {number}: {title}",
        "minutes": max(1, round(words / WORDS_PER_MINUTE)),
        "lines": lines,
    }


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--out", default=OUT)
    a = ap.parse_args()

    sessions = []
    if os.path.exists(a.out):
        with open(a.out, encoding="utf-8") as fh:
            sessions = json.load(fh)["sessions"]
    if not sessions:
        sessions.append(session(1, "everyday speech", read_lines(os.path.join(HERE, "sentences_en.txt"))))

    seen = {l.lower() for s in sessions for l in s["lines"]}
    new = []
    for path in sorted(glob.glob(os.path.join(HERE, "..", "video", "lessons", "*.json"))):
        for s in sentences_from(path):
            # 4-30 words train best
            if 4 <= len(s.split()) <= 30 and s.lower() not in seen:
                seen.add(s.lower())
                new.append(s.replace("|", " "))
    # The same mix every run, so a rerun doesn't reshuffle
    random.Random(len(new)).shuffle(new)
    for i in range(0, len(new), PER_SESSION):
        chunk = new[i:i + PER_SESSION]
        if len(chunk) < 20 and sessions[-1]["id"] != "session01":
            # Too few for a session of their own
            sessions[-1] = session(len(sessions), "lessons", sessions[-1]["lines"] + chunk)
        else:
            sessions.append(session(len(sessions) + 1, "lessons", chunk))

    os.makedirs(os.path.dirname(a.out), exist_ok=True)
    with open(a.out, "w", encoding="utf-8") as fh:
        json.dump({"sessions": sessions}, fh, ensure_ascii=False, indent=1)
    total = sum(s["minutes"] for s in sessions)
    print(f"{len(sessions)} sessions, about {total} minutes -> {os.path.normpath(a.out)}")


if __name__ == "__main__":
    main()
