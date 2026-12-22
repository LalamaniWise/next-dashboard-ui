# Hologram explainer videos

The CMS presenter (drawn in a clean comic style: black spiky hair, round eyes, black outfit) sits at his desk, a hologram pops out of the
projector in front of him, and he teaches on it: he draws with his finger,
drags and drops labels, taps answers in, and swipes the board clean. Each
episode ends with the CMS extra classes promo, a quick-check question, and the
like / follow / SHARE outro that closes on the CMS logo.

Everything is made in code (Manim), so a new episode is a script and a short
Python file, not hours of editing.

## Setup (Ubuntu / WSL)

```bash
sudo apt install ffmpeg libpango1.0-dev texlive-latex-extra dvisvgm espeak-ng
pip install -r ai/explainer/requirements.txt
```

## Make the demo episode

```bash
cd ai/explainer
python render.py episodes/demo --draft    # quick 480p check, a few minutes
python render.py episodes/demo --phone    # full HD + a 720p copy for phones
```

`render.py` does every step:

1. `make_sfx.py` synthesises the sound effects and music into `sfx/` (first run only).
2. `voice.py` reads `lines.json` aloud with a Piper neural voice into `vo/`
   (first run only; the voice model downloads into `voices/`).
3. Manim renders the scene.
4. `finish.py` adds TikTok-style captions (the spoken word lights up) and
   music that ducks under the voice.

The video lands in `episodes/demo/out/`.

## Make a new episode

1. Copy `episodes/demo` to `episodes/<name>`.
2. Write `lines.json`: one `[spoken text, caption text]` pair per line.
   Write numbers and symbols in the spoken text the way they should be said
   ("two to the power of three"). Use symbols in the caption text ("2³").
3. Edit `scene.py`: subject, grade, title, and one `beat()` per teaching line.
   A beat shows a heading. Cards and diagram steps appear on the hologram at
   the moment a chosen word is spoken:

   ```python
   self.beat(3, "LAW 1 · MULTIPLY → ADD", GREEN,
             cards=[("multiply", "Same base", NEON), ("add", "ADD the exponents", GREEN)],
             dia=written([("Two", [r"2^3 \times 2^4"], LINE), ("seventh", ["= 2^7"], GOLD)]))
   ```

4. Run `python voice.py episodes/<name>` after changing lines, then `python render.py episodes/<name>`.
   Add `--preview` for a quicker 720p version to share for feedback.

## 3D holograms

When a topic is 3D, the model rises out of the desk projector like the Iron
Man lab: a glowing see-through model that turns in the air. Faces and edges
light up, labels stick to the model as it turns, sizes can grow, and he
grabs it and spins it. It folds back into the projector when the beat ends.
See `episodes/volume-3d` for a whole lesson built this way.

Models in `holo3d.py`:

- **Maths:** `box`, `cube`, `prism` (any polygon base), `cylinder`, `cone`, `pyramid`, `sphere`
- **Science:** `water` (H₂O), `molecule` (your own atoms and bonds), `dna` (double helix)

The moves, used inside a beat's `dia` the same way as the 2D steps:

```python
h = self.holo_in(prism, base=TRI, h=0.04, size=1.05)   # rises out of the projector
self.holo_face(h, "base", GOLD)                         # light up a face
self.holo_set(h, h=1.3)                                 # the prism grows up out of its base
self.holo_label(h, (0, -2.5, 1.5), "4 cm")              # label pinned to a 3D point
self.holo_line(h, (0, -0.7, 0), (0.75, -0.7, 0))        # a radius, a diagonal...
self.holo_spin(h, turns=0.5)                            # he grabs it and spins it
```

`beat()` folds any 3D model it shows back into the projector when the
beat ends. `quiz(..., holo=(cube, dict(s=1.2)))` puts a model next to the
question.

Useful voice options:

- `--only 4` remakes a single line.
- `--model my-voice.onnx` uses a Piper voice trained on your own recordings (see `ai/voice`).
- `--engine espeak` gives a robotic test voice that needs no download.

## The files

| File | What it is |
|---|---|
| `nerd_rig.py` | The stickman: glasses, headset, CMS IT badge, chair; arms reach with IK |
| `rig.py` | The original standing stickman rig (its `ik` solver is shared) |
| `lab.py` | The room, desk, projector and hologram panel; reach, tap, draw, drag, write with a finger |
| `lab2.py` | Voice-synced timing (`until_word`), pop-up words, swipe-clear, written steps |
| `series.py` | The episode template: cold open, title card, `beat()`, quiz, promo, outro |
| `base.py` | Camera that eases and follows, shake, blooms of light, sound effects, narration |
| `fx.py` | Sparks, rings, screen flash, beams, floating formulas |
| `holo.py` | The spinning wireframe globe he catches in the cold open |
| `holo3d.py` | 3D holograms: models, perspective, lit faces, labels that follow, and his 3D moves |
| `captime.py` | Estimates when each word is spoken (for visuals and captions) |
| `voice.py`, `finish.py`, `make_sfx.py`, `render.py` | Narration, captions + music, sounds, the whole pipeline |

`lab.py` and `lab2.py` still contain the two original Pythagoras "Maths Lab"
films as their `construct()`. Their narration scripts were not saved, so to
re-render those two films, write `lines.json` / `lines2.json` with the same
key words the code waits for. New episodes should use `series.Episode`, as
the demo does.

The generated sounds, voices and videos are not committed (see `.gitignore`).
