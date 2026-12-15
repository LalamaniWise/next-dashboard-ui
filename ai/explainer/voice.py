"""Narration for an episode: one WAV per line, plus durations.json.

    python voice.py episodes/demo            # writes episodes/demo/vo/l00.wav ...
    python voice.py episodes/demo --only 3   # redo one line

Reads <episode>/lines.json: [[spoken text, caption text], ...]. The spoken
text is what the voice reads (write numbers and symbols out the way they
should be said); the caption text is what appears on screen.

Uses a Piper neural voice (offline, free). The model is downloaded once
into voices/ the first time. Pass --model to use another .onnx voice, for
example one trained on your own recordings (see ai/voice).
--engine espeak uses espeak-ng instead: robotic, but needs no download,
handy for testing timings.
"""
import argparse
import json
import os
import subprocess
import sys
import urllib.request
import wave

HERE = os.path.dirname(os.path.abspath(__file__))
VOICE = "en_US-lessac-medium"
VOICE_URL = ("https://huggingface.co/rhasspy/piper-voices/resolve/main/en/en_US/lessac/medium/"
             f"{VOICE}.onnx")


def default_model():
    d = os.path.join(HERE, "voices")
    os.makedirs(d, exist_ok=True)
    model = os.path.join(d, VOICE + ".onnx")
    for url, path in ((VOICE_URL, model), (VOICE_URL + ".json", model + ".json")):
        if not os.path.exists(path):
            print("downloading", os.path.basename(path))
            urllib.request.urlretrieve(url, path + ".part")
            os.replace(path + ".part", path)
    return model


def wav_seconds(path):
    with wave.open(path) as w:
        return w.getnframes() / w.getframerate()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("episode", help="folder with lines.json")
    ap.add_argument("--model", help="Piper .onnx voice (default: downloads en_US lessac)")
    ap.add_argument("--speed", type=float, default=0.98, help="length scale: lower is faster")
    ap.add_argument("--only", type=int, help="only (re)make this line number")
    ap.add_argument("--engine", choices=("piper", "espeak"), default="piper")
    a = ap.parse_args()

    lines = json.load(open(os.path.join(a.episode, "lines.json")))
    vo = os.path.join(a.episode, "vo")
    os.makedirs(vo, exist_ok=True)
    model = (a.model or default_model()) if a.engine == "piper" else None
    for i, (spoken, _caption) in enumerate(lines):
        if a.only is not None and i != a.only:
            continue
        out = os.path.join(vo, f"l{i:02d}.wav")
        if model:
            subprocess.run([sys.executable, "-m", "piper", "-m", model, "-f", out, "--length-scale", str(a.speed),
                            "--sentence-silence", "0.22"], input=spoken.encode(), check=True,
                           stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        else:
            subprocess.run(["espeak-ng", "-v", "en-gb", "-s", str(int(160 / a.speed)), "-w", out, spoken], check=True)
        print(f"l{i:02d}  {wav_seconds(out):5.1f}s  {spoken[:60]}")
    durs = [round(wav_seconds(os.path.join(vo, f"l{i:02d}.wav")), 3) for i in range(len(lines))]
    json.dump(durs, open(os.path.join(vo, "durations.json"), "w"))
    print(f"{len(lines)} lines, {sum(durs):.0f}s of narration")


if __name__ == "__main__":
    main()
