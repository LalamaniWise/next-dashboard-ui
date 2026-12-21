"""TikTok-style captions (2-3 big words at a time, the spoken word lights up
yellow, key words green) + music ducked under the voice. One final encode.

usage: finish.py src.mp4 out.mp4 lines.json said.json vo_dir music.wav music_vol
"""
import json, re, subprocess, sys, os
from captime import word_times

src, out, lines_p, said_p, vo_dir, music, mvol = sys.argv[1:8]
lines = json.load(open(lines_p))
said = json.load(open(said_p))
dur = float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", src],
                           capture_output=True, text=True).stdout)

def ts(t):
    t = max(t, 0)
    return f"{int(t // 3600)}:{int(t % 3600 // 60):02d}:{t % 60:05.2f}"


YEL, GRN, WHT = "&H0000D4FF&", "&H007AFF5C&", "&H00FFFFFF&"
events = []
for start, i, d in said:
    cap = lines[i][1]
    words = cap.split()
    times = [(start + a, start + b) for w, a, b in word_times(os.path.join(vo_dir, f"l{i:02d}.wav"), cap)]
    # chunks of up to 3 words, breaking after punctuation
    chunks, cur = [], []
    for k, w in enumerate(words):
        cur.append(k)
        if len(cur) == 3 or re.search(r"[.!?,:]$", w):
            chunks.append(cur); cur = []
    if cur:
        chunks.append(cur)
    for ch in chunks:
        for j, k in enumerate(ch):
            a = times[k][0]
            b = times[ch[j + 1]][0] if j + 1 < len(ch) else times[k][1] + 0.12
            parts = []
            for kk in ch:
                w = words[kk]
                emph = (w.strip(".,!?:'").isupper() and len(w.strip(".,!?:'")) > 1) or re.search(r"[²³=+√−°π≈×\d]", w)
                txt = w.upper() if not re.search(r"[²³√π]", w) else w
                if kk == k:
                    parts.append(r"{\c" + YEL + r"\fscx112\fscy112}" + txt + r"{\c" + WHT + r"\fscx100\fscy100}")
                elif emph:
                    parts.append(r"{\c" + GRN + "}" + txt + r"{\c" + WHT + "}")
                else:
                    parts.append(txt)
            events.append((a, b, " ".join(parts)))

events.sort(key=lambda e: e[0])
for k in range(len(events) - 1):          # never two captions on screen at once
    a, b, text = events[k]
    events[k] = (a, min(b, events[k + 1][0]), text)
ass = ["[Script Info]", "ScriptType: v4.00+", "PlayResX: 1920", "PlayResY: 1080", "WrapStyle: 2", "",
       "[V4+ Styles]",
       "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
       "Style: Cap,Poppins,74,&H00FFFFFF,&H00FFFFFF,&H00000000,&H90000000,-1,0,0,0,100,100,1,0,1,7,3,2,80,80,58,1", "",
       "[Events]", "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text"]
for a, b, text in events:
    ass.append(f"Dialogue: 0,{ts(a)},{ts(b)},Cap,,0,0,0,,{text}")
open(out + ".ass", "w").write("\n".join(ass) + "\n")

flt = (f"[1:a]volume={mvol},atrim=0:{dur:.3f},afade=t=out:st={dur - 2.5:.3f}:d=2.5[m];"
       "[0:a]asplit=2[v][k];"
       "[m][k]sidechaincompress=threshold=0.02:ratio=8:attack=15:release=400[md];"
       "[v][md]amix=inputs=2:normalize=0:duration=first,loudnorm=I=-14:TP=-1.5:LRA=11[a]")
subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-y", "-i", src, "-i", music,
                "-filter_complex", flt, "-map", "0:v", "-map", "[a]",
                "-vf", "ass=" + out + ".ass", "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-pix_fmt", "yuv420p",
                "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", out + ".tmp.mp4"], check=True)
os.replace(out + ".tmp.mp4", out)
os.remove(out + ".ass")
print(len(events), "caption frames;", round(dur, 1), "s")
