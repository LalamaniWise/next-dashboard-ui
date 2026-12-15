"""Shared pieces for the hologram explainers.

Colours and glowing shapes, plus `LabBase`: a MovingCameraScene with
narration (say / until), sound effects, a smooth follow camera, camera shake,
blooms of light, and the particle effects from fx.py.
"""
import json
import os
import numpy as np
from manim import *
from fx import FX, GLOW, GOLD, WHITE_HOT

HERE = os.path.dirname(os.path.abspath(__file__))
SFX_DIR = os.path.join(HERE, "sfx")

LINE = "#F4F1E8"     # chalky white for lines and limbs
A_COL = "#FF8A3D"    # side a
B_COL = "#5CFFB0"    # side b
C_COL = "#FFCD03"    # side c / the hypotenuse
U = 0.6              # one unit of length in the triangle


def v(x, y):
    return np.array([x, y, 0.0])


def glow_line(p, q, color=LINE, width=3):
    """A line with a soft halo behind it."""
    core = Line(p, q, stroke_color=color, stroke_width=width)
    halo = Line(p, q, stroke_color=color, stroke_width=width * 4, stroke_opacity=0.18)
    return VGroup(halo, core)


def node(p, r=0.07):
    return VGroup(Dot(p, radius=r * 2.2, color=GLOW, fill_opacity=0.2), Dot(p, radius=r, color=WHITE_HOT))


def glow_poly(points, color=LINE, fill=None, fill_opacity=0.0, width=3):
    core = Polygon(*points, stroke_color=color, stroke_width=width,
                   fill_color=fill or color, fill_opacity=fill_opacity)
    halo = Polygon(*points, stroke_color=color, stroke_width=width * 4, stroke_opacity=0.15, fill_opacity=0)
    return VGroup(halo, core)


class LabBase(FX, MovingCameraScene):
    VO_DIR = "vo"            # folder with l00.wav, l01.wav ... and durations.json

    def setup(self):
        super().setup()
        self.lines_said = []
        self._ct = {"c": v(0, 0), "w": 14.22, "speed": 2.5, "follow": None}
        self._shake = np.zeros(3)
        self._vo = None

    # ------------------------------------------------------------ clock and voice
    @property
    def frame(self):
        return self.camera.frame

    def now(self):
        return self.renderer.time

    def durations(self):
        if self._vo is None:
            self._vo = json.load(open(os.path.join(self.VO_DIR, "durations.json")))
        return self._vo

    def say(self, i):
        """Start narration line i; returns the time it finishes."""
        self.clean_fx()
        d = self.durations()[i]
        self.add_sound(os.path.join(self.VO_DIR, f"l{i:02d}.wav"))
        self.lines_said.append([round(self.now(), 3), i, d])
        return self.now() + d

    def until(self, t_end, pad=0.2):
        left = t_end + pad - self.now()
        if left > 0.04:
            self.wait(left)

    def sfx(self, name, gain=0):
        self.add_sound(os.path.join(SFX_DIR, f"{name}.wav"), gain=gain)

    def pin(self, m, rel, parts=None):
        """Keep m fixed on screen at rel (-1..1 of the frame) while the camera moves."""
        ratio = m.width / self.frame.width
        parts = parts or [m]
        alphas = [ValueTracker(0) for _ in parts]

        def stay(mob):
            mob.set(width=self.frame.width * ratio)
            mob.move_to(self.frame.get_center() + np.array([rel[0] * self.frame.width / 2,
                                                             rel[1] * self.frame.height / 2, 0]))
            for part, a in zip(parts, alphas):
                if isinstance(part, Rectangle):
                    part.set_stroke(opacity=a.get_value())
                else:
                    part.set_opacity(a.get_value())
        m.set_z_index(20)
        m.add_updater(stay)
        stay(m)
        self.add(m)
        return alphas

    # ------------------------------------------------------------ camera
    def setup_cam(self):
        """A driver eases the frame towards the target set by cam()."""
        drv = Mobject()

        def upd(m, dt):
            ct = self._ct
            target = np.array(ct["follow"]() if ct["follow"] else ct["c"], dtype=float)
            k = 1 - np.exp(-ct["speed"] * dt) if dt > 0 else 0
            if ct.get("cut"):
                k, ct["cut"] = 1, False
            c = self.frame.get_center() - self._shake_applied
            c = c + (target - c) * k
            w = self.frame.width + (ct["w"] - self.frame.width) * k
            self.frame.set(width=w)
            self.frame.move_to(c + self._shake)
            self._shake_applied = self._shake.copy()
        self._shake_applied = np.zeros(3)
        drv.add_updater(upd)
        self.add(drv)
        self._cam_driver = drv

    def cam(self, width, center, follow=None, speed=2.5, cut=False):
        """Ease the camera to (width, center). Use inside self.play(...)."""
        def f(m, a):
            self._ct.update(w=width, c=v(center[0], center[1]), follow=follow, speed=speed)
            if cut:
                self._ct["cut"] = True
        return UpdateFromAlphaFunc(ValueTracker(0), f, run_time=0.01)

    def shake(self, amt=0.12, t=0.4):
        rng = np.random.default_rng()

        def f(m, a):
            k = amt * (1 - a) ** 2 * self.frame.width / 10
            self._shake = v(rng.uniform(-1, 1) * k, rng.uniform(-1, 1) * k) if a < 1 else np.zeros(3)
        return UpdateFromAlphaFunc(ValueTracker(0), f, run_time=t, rate_func=linear)

    # ------------------------------------------------------------ light
    def bloom(self, pos, color=GOLD, r=1.5, t=0.5):
        """A soft flare of light that swells and fades at pos."""
        pos = np.array(pos, dtype=float)
        g = VGroup(*[Circle(radius=r * k, stroke_width=0, fill_color=color, fill_opacity=0)
                     for k in (0.25, 0.5, 0.8, 1.0)]).move_to(pos).set_z_index(13)
        base = g.copy()

        def f(m, a):
            a = float(np.clip(a, 0, 1))
            s = 0.4 + 0.6 * np.sin(np.pi * min(a * 1.6, 1) / 2)
            fade = np.clip((1 - a) ** 1.5, 0, 1)
            for i, (c, b) in enumerate(zip(m, base)):
                c.set(width=b.width * s).move_to(pos)
                c.set_fill(opacity=float(np.clip((0.32 - 0.07 * i) * fade, 0, 1)))
        return UpdateFromAlphaFunc(g, f, run_time=t, rate_func=linear, remover=True)
