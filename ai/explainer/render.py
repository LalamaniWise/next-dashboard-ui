"""Render one episode end to end: narration (if missing) -> Manim -> captions
and music. The finished video is written to <episode>/out/<name>.mp4.

    python render.py episodes/demo                 # full HD, 60 fps
    python render.py episodes/demo --draft         # 480p 15 fps, quick check
    python render.py episodes/demo --preview       # 720p 30 fps, to share for feedback
    python render.py episodes/demo --phone         # also a 720p copy for phones
"""
import argparse
import glob
import json
import os
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("episode")
    ap.add_argument("--scene", help="scene class (default: the first class in scene.py)")
    ap.add_argument("--draft", action="store_true")
    ap.add_argument("--preview", action="store_true")
    ap.add_argument("--phone", action="store_true")
    ap.add_argument("--music", default=os.path.join(HERE, "sfx", "music_tech.wav"))
    ap.add_argument("--music-vol", default="0.12")
    a = ap.parse_args()

    ep = os.path.abspath(a.episode)
    name = os.path.basename(ep.rstrip("/"))
    if not os.path.exists(os.path.join(HERE, "sfx", "boom.wav")):
        subprocess.run([sys.executable, os.path.join(HERE, "make_sfx.py")], check=True)
    if not os.path.exists(os.path.join(ep, "vo", "durations.json")):
        subprocess.run([sys.executable, os.path.join(HERE, "voice.py"), ep], check=True)

    scene = a.scene
    if not scene:
        for line in open(os.path.join(ep, "scene.py")):
            if line.startswith("class "):
                scene = line.split()[1].split("(")[0]
                break
    media = os.path.join(ep, "media")
    q = ["-ql", "--fps", "15"] if a.draft else ["-qm", "--fps", "30"] if a.preview else ["-qh", "--fps", "60"]
    subprocess.run(["manim", *q, "--disable_caching", "--media_dir", media, "-o", "raw.mp4",
                    os.path.join(ep, "scene.py"), scene], check=True, cwd=HERE)
    raw = glob.glob(os.path.join(media, "videos", "scene", "*", "raw.mp4"))
    raw = max(raw, key=os.path.getmtime)

    out_dir = os.path.join(ep, "out")
    os.makedirs(out_dir, exist_ok=True)
    out = os.path.join(out_dir, f"{name}{'-draft' if a.draft else '-preview' if a.preview else ''}.mp4")
    subprocess.run([sys.executable, os.path.join(HERE, "finish.py"), raw, out, os.path.join(ep, "lines.json"),
                    os.path.join(ep, "vo", "said.json"), os.path.join(ep, "vo"), a.music, a.music_vol],
                   check=True, cwd=out_dir)
    print("done:", out)
    if a.phone:
        phone = out.replace(".mp4", "-phone.mp4")
        subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-y", "-i", out, "-vf", "scale=-2:720,fps=30",
                        "-c:v", "libx264", "-crf", "25", "-preset", "medium", "-c:a", "copy",
                        "-movflags", "+faststart", phone], check=True)
        print("phone copy:", phone)


if __name__ == "__main__":
    main()
