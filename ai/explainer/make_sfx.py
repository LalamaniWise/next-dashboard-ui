"""All sound effects and music beds for the explainers, synthesised (no
downloads, no licences). Writes them into sfx/ next to this file.

usage: python make_sfx.py"""
import os
import numpy as np, wave
from scipy.signal import butter, lfilter

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "sfx")
os.makedirs(OUT, exist_ok=True)

SR = 44100
rng = np.random.default_rng(11)


def save(name, x):
    name = os.path.join(OUT, os.path.basename(name))
    x = np.asarray(x, dtype=float)
    if x.ndim == 1:
        x = np.stack([x, x], 1)
    x = x / max(1.0, np.abs(x).max() / 0.95)
    with wave.open(name, "wb") as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes((x * 32767).astype(np.int16).tobytes())


def lp(x, f):
    b, a = butter(2, f / (SR / 2)); return lfilter(b, a, x)


def hp(x, f):
    b, a = butter(2, f / (SR / 2), "high"); return lfilter(b, a, x)


def tt(sec):
    return np.arange(int(sec * SR)) / SR


hz = lambda m: 440 * 2 ** ((m - 69) / 12)

# boom: deep cinematic impact with a long tail
t = tt(2.5)
sub = np.sin(2 * np.pi * np.cumsum(38 + 90 * np.exp(-t * 14)) / SR) * np.exp(-t * 2.2)
crack = lp(rng.normal(0, 1, len(t)), 2500) * np.exp(-t * 18)
rumble = lp(rng.normal(0, 1, len(t)), 180) * np.exp(-t * 1.6) * 2.5
save("sfx/boom.wav", (sub * 0.9 + crack * 0.35 + rumble * 0.35) * np.minimum(1, t / 0.003))

# hit: shorter punchy impact
t = tt(0.8)
hit = np.sin(2 * np.pi * np.cumsum(55 + 160 * np.exp(-t * 25)) / SR) * np.exp(-t * 6) \
    + lp(rng.normal(0, 1, len(t)), 4000) * np.exp(-t * 30) * 0.5
save("sfx/hit.wav", hit * 0.8)

# riser: 2.6 s of noise and a pitch climbing, cut sharp at the end
t = tt(2.6); u = t / t[-1]
noise = hp(rng.normal(0, 1, len(t)), 400)
sweep = np.sin(2 * np.pi * np.cumsum(120 + 900 * u ** 2.2) / SR)
riser = (lp(noise, 6000) * 0.25 + sweep * 0.2 + np.sin(2 * np.pi * np.cumsum(60 + 450 * u ** 2.2) / SR) * 0.15) * u ** 2
save("sfx/riser.wav", riser)

# sparkle: a scatter of tiny high pings
t = tt(1.2); sp = np.zeros(len(t))
for _ in range(22):
    s0 = int(rng.uniform(0, 0.7) * SR); f = rng.uniform(2500, 6000)
    n = int(0.25 * SR); x = np.arange(n) / SR
    seg = np.sin(2 * np.pi * f * x) * np.exp(-x * 22) * rng.uniform(0.1, 0.3)
    sp[s0:s0 + n] += seg[:len(sp) - s0]
save("sfx/sparkle.wav", sp)

# zap: a beam firing, buzzy and falling
t = tt(0.55)
f = 1400 * np.exp(-t * 5) + 180
saw = 2 * ((np.cumsum(f) / SR) % 1) - 1
save("sfx/zap.wav", lp(saw, 3500) * np.exp(-t * 4) * 0.5 + np.sin(2 * np.pi * np.cumsum(f * 0.5) / SR) * np.exp(-t * 6) * 0.3)

# shimmer: rising glassy chord for materialising and glowing
t = tt(1.8); sh = np.zeros(len(t))
for m in (81, 84, 88, 93, 96):
    sh += np.sin(2 * np.pi * hz(m) * t * (1 + 0.02 * t)) * (0.5 + 0.5 * np.sin(2 * np.pi * 7 * t + m))
save("sfx/shimmer.wav", sh * np.sin(np.pi * t / t[-1]) ** 1.5 * 0.12)

# Music: dark and tense in A minor. Low drone, heartbeat pulse, a string
# pad that leans on E major (the "something's coming" chord), a ticking
# clock motif, and a lift in the last 20 seconds.
dur = 80.0
T = tt(dur); N = len(T)
bpm = 84; beat = 60 / bpm
drone = (np.sin(2 * np.pi * hz(33) * T) * 0.5 + np.sin(2 * np.pi * hz(40) * T) * 0.25) \
    * (0.7 + 0.3 * np.sin(2 * np.pi * T / 9))
drone = lp(drone + lp(rng.normal(0, 1, N), 120) * 0.15, 300) * 0.22

pulse = np.zeros(N)
k = 0
while k * beat < dur:
    for off, amp in ((0, 1.0), (0.28, 0.6)):          # lub-dub
        s0 = int((k * beat + off) * SR)
        x = np.arange(int(0.4 * SR)) / SR
        seg = np.sin(2 * np.pi * np.cumsum(48 + 60 * np.exp(-x * 30)) / SR) * np.exp(-x * 11) * amp
        pulse[s0:s0 + len(x)] += seg[:max(0, N - s0)]
    k += 2
pulse *= 0.32

chords = [[57, 60, 64], [53, 57, 60], [50, 53, 57], [52, 56, 59]]   # Am F Dm E
bar = beat * 4
pad = np.zeros(N)
i = 0
while i * bar < dur:
    c = chords[i % 4]
    s0 = int(i * bar * SR); s1 = min(N, int(((i + 1) * bar + 0.8) * SR))
    x = np.arange(s1 - s0) / SR
    fade = np.minimum(1, x / 1.2) * np.clip((x[-1] - x) / 0.8, 0, 1)
    for m in c + [c[0] - 12]:
        for det in (-0.12, 0.0, 0.12):
            fr = hz(m) * (1 + det / 100)
            saw = 2 * ((fr * x + rng.uniform()) % 1) - 1
            pad[s0:s1] += saw * fade * 0.018
    i += 1
pad = lp(pad, 1400)

tick = np.zeros(N)
k = 0
while k * beat / 2 < dur:
    s0 = int(k * beat / 2 * SR); x = np.arange(int(0.05 * SR)) / SR
    seg = np.sin(2 * np.pi * (3200 if k % 2 else 2400) * x) * np.exp(-x * 90) * 0.05
    tick[s0:s0 + len(x)] += seg[:max(0, N - s0)]
    k += 1

lift = np.clip((T - 55) / 3, 0, 1)                    # bigger in the finale
intro = np.clip(T / 4, 0, 1)
music = drone * intro + pulse * np.clip((T - 3) / 2, 0, 1) + pad * (0.6 + 0.6 * lift) * intro + tick * np.clip((T - 8) / 4, 0, 1)
music *= np.clip((dur - T) / 3, 0, 1)
L = music + np.roll(pad, 300) * 0.15 * intro
R = music + np.roll(pad, -300) * 0.15 * intro
save("sfx/music_dark.wav", np.stack([L, R], 1) * 0.9)


# ---------------------------------------------------------------- interface sounds
def tone(f, sec, decay):
    t = tt(sec)
    return np.sin(2 * np.pi * f * t) * np.exp(-t * decay), t


# whoosh: filtered noise swelling past
t = tt(0.5); u = t / t[-1]
save("sfx/whoosh.wav", lp(hp(rng.normal(0, 1, len(t)), 300), 2500) * np.sin(np.pi * u) ** 2 * 0.6)

# swipe: a quicker, brighter whoosh
t = tt(0.32); u = t / t[-1]
save("sfx/swipe.wav", hp(lp(rng.normal(0, 1, len(t)), 6000), 900) * np.sin(np.pi * u) ** 1.5 * 0.55)

# tick: a tiny click
x, t = tone(2600, 0.06, 90)
save("sfx/tick.wav", x * 0.5)

# pop: a bubbly upward blip
t = tt(0.16)
save("sfx/pop.wav", np.sin(2 * np.pi * np.cumsum(400 + 900 * t / t[-1]) / SR) * np.exp(-t * 28) * 0.6)

# grab: a soft low pluck
x, t = tone(330, 0.18, 30)
save("sfx/grab.wav", (x + 0.4 * np.sin(2 * np.pi * 660 * t) * np.exp(-t * 40)) * 0.45)

# drop: a glassy landing
x1, t = tone(880, 0.4, 12)
x2, _ = tone(1320, 0.4, 18)
save("sfx/drop.wav", (x1 + 0.5 * x2) * 0.4)

# key: a finger snap / keyboard tap
t = tt(0.12)
save("sfx/key.wav", hp(rng.normal(0, 1, len(t)), 1500) * np.exp(-t * 55) * 0.7)

# boot: a rising power-up sweep with a soft chord on top
t = tt(0.9); u = t / t[-1]
sweep = np.sin(2 * np.pi * np.cumsum(180 + 700 * u ** 1.5) / SR) * np.sin(np.pi * u) * 0.35
chord = sum(np.sin(2 * np.pi * hz(m) * t) for m in (72, 76, 79)) * np.clip((u - 0.5) * 2, 0, 1) * np.exp(-t * 2) * 0.12
save("sfx/boot.wav", sweep + chord)

# chime: bright bell, two notes
t = tt(1.2); ch = np.zeros(len(t))
for k, m in enumerate((84, 91)):
    s0 = int(k * 0.09 * SR); x = np.arange(len(t) - s0) / SR
    ch[s0:] += (np.sin(2 * np.pi * hz(m) * x) + 0.3 * np.sin(2 * np.pi * hz(m) * 2.76 * x)) * np.exp(-x * 4)
save("sfx/chime.wav", ch * 0.3)

# correct: happy up-arpeggio
t = tt(0.6); co = np.zeros(len(t))
for k, m in enumerate((72, 76, 79, 84)):
    s0 = int(k * 0.07 * SR); x = np.arange(len(t) - s0) / SR
    co[s0:] += np.sin(2 * np.pi * hz(m) * x) * np.exp(-x * 9)
save("sfx/correct.wav", co * 0.35)

# buzz: wrong-answer buzzer
t = tt(0.45)
saw = 2 * ((110 * t) % 1) - 1
save("sfx/buzz.wav", lp(saw, 1800) * np.minimum(1, (t[-1] - t) / 0.05) * 0.45)

# ---------------------------------------------------------------- music_tech
# Upbeat, techy bed for the lab series: 110 BPM, plucky arps over a warm pad
dur = 200.0
T = tt(dur); N = len(T)
beat = 60 / 110
chords = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]]   # Am F C G
bar = beat * 4
pad = np.zeros(N); arp = np.zeros(N); kick = np.zeros(N); hat = np.zeros(N)
i = 0
while i * bar < dur:
    c = chords[i % 4]
    s0 = int(i * bar * SR); s1 = min(N, int((i + 1) * bar * SR))
    x = np.arange(s1 - s0) / SR
    fade = np.minimum(1, x / 0.3) * np.clip((x[-1] - x) / 0.3, 0, 1)
    for m in c:
        pad[s0:s1] += np.sin(2 * np.pi * hz(m) * x) * fade * 0.05
    for k in range(8):
        a0 = s0 + int(k * beat / 2 * SR)
        n = int(0.22 * SR); y = np.arange(n) / SR
        m = c[[0, 1, 2, 1][k % 4]] + 12
        seg = np.sin(2 * np.pi * hz(m) * y) * np.exp(-y * 14) * 0.06
        arp[a0:a0 + n] += seg[:max(0, N - a0)]
    i += 1
k = 0
while k * beat < dur:
    s0 = int(k * beat * SR); n = int(0.3 * SR); y = np.arange(n) / SR
    seg = np.sin(2 * np.pi * np.cumsum(50 + 90 * np.exp(-y * 30)) / SR) * np.exp(-y * 9) * 0.22
    kick[s0:s0 + n] += seg[:max(0, N - s0)]
    h0 = s0 + int(beat / 2 * SR); n = int(0.05 * SR)
    seg = rng.normal(0, 1, n) * np.exp(-np.arange(n) / SR * 70) * 0.03
    hat[h0:h0 + n] += seg[:max(0, N - h0)]
    k += 1
music = lp(pad, 1800) + arp + kick + hp(hat, 5000)
music *= np.clip(T / 2, 0, 1) * np.clip((dur - T) / 3, 0, 1)
save("sfx/music_tech.wav", np.stack([music + np.roll(arp, 400) * 0.3, music + np.roll(arp, -400) * 0.3], 1))
print("wrote", len(os.listdir(OUT)), "files to", OUT)
