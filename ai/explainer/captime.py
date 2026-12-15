"""Estimate when each word is spoken in a narration line.

The voice is synthesised, so there is no forced alignment: the spoken part of
the WAV (between the first and last loud frame) is shared out between the
words by how many letters each has when read aloud, with extra room after
commas and full stops. Good enough to time visuals to a word (until_word)
and to light up karaoke captions (finish.py) - both use this same estimate.
"""
import re
import wave
import numpy as np

ONES = ("zero one two three four five six seven eight nine ten eleven twelve thirteen "
        "fourteen fifteen sixteen seventeen eighteen nineteen").split()
TENS = "_ _ twenty thirty forty fifty sixty seventy eighty ninety".split()


def num_words(n):
    n = int(n)
    if n < 20:
        return ONES[n]
    if n < 100:
        return TENS[n // 10] + ("" if n % 10 == 0 else " " + ONES[n % 10])
    if n < 1000:
        return ONES[n // 100] + " hundred" + ("" if n % 100 == 0 else " and " + num_words(n % 100))
    return num_words(n // 1000) + " thousand" + ("" if n % 1000 == 0 else " " + num_words(n % 1000))


def spoken_len(word):
    """(weight while speaking, pause after) for one written word."""
    w = word.replace("²", " squared").replace("√", "square root of ").replace("°", " degrees")
    w = re.sub(r"\d+", lambda m: num_words(m.group()), w)
    w = w.replace("+", "plus").replace("=", "equals").replace("−", "minus").replace("%", "percent")
    letters = len(re.sub(r"[^A-Za-z]", "", w))
    pause = 6 if re.search(r"[.!?]$", word) else (3 if re.search(r"[,:;]$", word) else 0)
    return max(letters, 1) + 1.5, pause


def speech_bounds(path):
    """Seconds where speech starts and ends in a WAV."""
    with wave.open(path) as wv:
        n, ch, sr = wv.getnframes(), wv.getnchannels(), wv.getframerate()
        x = np.frombuffer(wv.readframes(n), dtype=np.int16).astype(float)
    if ch > 1:
        x = x.reshape(-1, ch).mean(1)
    hop = sr // 100
    rms = np.array([np.sqrt(np.mean(x[i:i + hop] ** 2)) for i in range(0, len(x) - hop, hop)])
    on = np.where(rms > rms.max() * 0.06)[0]
    if len(on) == 0:
        return 0.0, len(x) / sr
    return on[0] / 100, (on[-1] + 1) / 100


def word_times(path, text):
    """[(word, start, end)] in seconds from the start of the WAV."""
    words = text.split()
    if not words:
        return []
    s0, s1 = speech_bounds(path)
    weights = [spoken_len(w) for w in words]
    total = sum(a + b for a, b in weights)
    span = s1 - s0
    t, out = s0, []
    for w, (a, b) in zip(words, weights):
        wt = span * a / total
        out.append((w, t, t + wt))
        t += wt + span * b / total
    return out
