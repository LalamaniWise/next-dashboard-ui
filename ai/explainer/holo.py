"""Hologram pieces: a wireframe globe he can hold and spin, and a projection
that bursts out to fill the whole room with floating glowing orbs."""
import numpy as np
from manim import *

NEON = "#5FE3FF"
DEEP = "#1B8FD1"
WHITE_HOT = "#FFF6D8"


def v(x, y):
    return np.array([x, y, 0.0])


def _rot(p, yaw, pitch):
    x, y, z = p
    x, z = x * np.cos(yaw) + z * np.sin(yaw), -x * np.sin(yaw) + z * np.cos(yaw)
    y, z = y * np.cos(pitch) - z * np.sin(pitch), y * np.sin(pitch) + z * np.cos(pitch)
    return np.array([x, y, z])


class HoloSphere(VGroup):
    """p: center, r, yaw, pitch, alpha, squash (1 = round, 0 = flat line)."""

    def __init__(self, center, r=0.8, clock=lambda: 0.0):
        super().__init__()
        self.p = dict(center=np.array(center, dtype=float), r=r, yaw=0.0, pitch=0.35, alpha=1.0, squash=1.0,
                      spin=0.6)
        self.clock = clock
        lats = np.linspace(-0.8, 0.8, 7) * PI / 2
        lons = np.linspace(0, PI, 9)[:-1]
        tt = np.linspace(0, 2 * PI, 49)
        self.curves = []
        for la in lats:
            self.curves.append(np.stack([np.cos(la) * np.cos(tt), np.full_like(tt, np.sin(la)), np.cos(la) * np.sin(tt)], 1))
        for lo in lons:
            self.curves.append(np.stack([np.cos(tt) * np.cos(lo), np.sin(tt), np.cos(tt) * np.sin(lo)], 1))
        self.nodes = np.array([[np.cos(la) * np.cos(lo2), np.sin(la), np.cos(la) * np.sin(lo2)]
                               for la in lats[1:-1:2] for lo2 in np.linspace(0, 2 * PI, 9)[:-1]])
        self.add(self.make())
        self.add_updater(self._swap)

    @staticmethod
    def _swap(m):
        for old in m.submobjects:
            for part in old.get_family():
                part.points = np.zeros((0, 3))
        m.submobjects = [m.make()]

    def make(self):
        p = self.p
        a = p["alpha"]
        g = VGroup()
        if a < 0.01 or p["r"] < 0.02:
            return g
        c, r = p["center"], p["r"]
        yaw = p["yaw"] + self.clock() * p["spin"]
        pitch = p["pitch"]
        sq = p["squash"]
        g.add(Circle(radius=r * 1.25, stroke_width=0, fill_color=DEEP, fill_opacity=0.12 * a).move_to(c))
        g.add(Circle(radius=r * 0.55, stroke_width=0, fill_color=NEON, fill_opacity=0.1 * a).move_to(c))
        for curve in self.curves:
            P = np.array([_rot(q, yaw, pitch) for q in curve])
            for k in range(0, len(P) - 1, 6):
                seg = P[k:k + 7]
                depth = seg[:, 2].mean()          # -1 back .. +1 front
                op = (0.25 + 0.55 * (depth + 1) / 2) * a
                pts = [c + v(q[0] * r, q[1] * r * sq) for q in seg]
                g.add(VMobject(stroke_color=NEON, stroke_width=2.2, stroke_opacity=op).set_points_smoothly(pts))
        for q in self.nodes:
            q2 = _rot(q, yaw, pitch)
            if q2[2] > -0.2:
                pos = c + v(q2[0] * r, q2[1] * r * sq)
                g.add(Dot(pos, radius=0.045, color=WHITE_HOT, fill_opacity=0.9 * a))
                g.add(Dot(pos, radius=0.11, color=NEON, fill_opacity=0.25 * a))
        g.add(Circle(radius=r * 1.08, stroke_color=NEON, stroke_width=1.5, stroke_opacity=0.5 * a).stretch(sq, 1).move_to(c))
        g.add(DashedVMobject(Circle(radius=r * 1.18, stroke_color=NEON, stroke_width=2, stroke_opacity=0.6 * a),
                             num_dashes=24).rotate(self.clock() * 0.8).stretch(sq, 1).move_to(c))
        return g.set_z_index(7)


class RoomOrbs(VGroup):
    """Glowing orbs that burst out from a point to fill the room and drift.
    spread (0..1) and alpha are ValueTrackers to animate."""

    def __init__(self, origin, n=110, bounds=(-8, 8, -4, 4.6), seed=5, clock=lambda: 0.0):
        super().__init__()
        rng = np.random.default_rng(seed)
        self.origin = np.array(origin, dtype=float)
        self.spread = ValueTracker(0)
        self.alpha = ValueTracker(0)
        self.clock = clock
        x0, x1, y0, y1 = bounds
        self.items = []
        for i in range(n):
            depth = rng.uniform(0.25, 1.0)
            size = 0.06 + 0.42 * depth ** 2
            tgt = v(rng.uniform(x0, x1), rng.uniform(y0, y1))
            drift = v(rng.uniform(-0.15, 0.15), rng.uniform(-0.06, 0.12)) * depth
            big = i % 11 == 0
            if big:
                size *= 2.2
                orb = VGroup(Circle(radius=size, stroke_width=0, fill_color=NEON, fill_opacity=0.08),
                             DashedVMobject(Circle(radius=size * 0.95, stroke_color=NEON, stroke_width=2.5), num_dashes=30),
                             Circle(radius=size * 0.6, stroke_color=NEON, stroke_width=1.5),
                             *[Line(v(np.cos(a) * size * 0.62, np.sin(a) * size * 0.62),
                                    v(np.cos(a) * size * 0.8, np.sin(a) * size * 0.8), stroke_color=NEON, stroke_width=2)
                               for a in np.linspace(0, 2 * PI, 13)[:-1]],
                             Dot(radius=size * 0.18, color=WHITE_HOT, fill_opacity=0.8))
            else:
                orb = VGroup(Circle(radius=size * 1.6, stroke_width=0, fill_color=NEON, fill_opacity=0.10),
                             Circle(radius=size, stroke_width=0, fill_color=DEEP, fill_opacity=0.35),
                             Circle(radius=size, stroke_color=NEON, stroke_width=1.5 + 2 * depth),
                             Dot(radius=size * 0.3, color=WHITE_HOT, fill_opacity=0.9))
            base_ops = [(m.get_fill_opacity(), m.get_stroke_opacity()) for m in orb.family_members_with_points()]
            self.items.append(dict(mob=orb, tgt=tgt, drift=drift, depth=depth, ops=base_ops,
                                   spin=rng.uniform(-0.6, 0.6) if big else 0, delay=rng.uniform(0, 0.25)))
            self.add(orb)
        self.set_z_index(9)
        self.add_updater(self._upd)
        self._upd(self)

    def _upd(self, m):
        t = self.clock()
        sp = self.spread.get_value()
        al = self.alpha.get_value()
        for it in self.items:
            e = np.clip((sp - it["delay"]) / (1 - it["delay"]), 0, 1)
            e = 1 - (1 - e) ** 3
            pos = self.origin + (it["tgt"] - self.origin) * e + it["drift"] * t * e \
                + v(0.05 * np.sin(t * 1.3 + it["depth"] * 9), 0.05 * np.cos(t * 1.1 + it["depth"] * 7)) * e
            mob = it["mob"]
            sc = max(0.05 + 0.95 * e, 0.05)
            cur = mob.get_center()
            mob.shift(pos - cur)
            target_w = it.get("w0")
            if target_w is None:
                it["w0"] = mob.width
            mob.set(width=it["w0"] * sc)
            if it["spin"]:
                mob.rotate(it["spin"] * 0.03)
            k = al * (0.45 + 0.55 * it["depth"])
            for part, (fo, so) in zip(mob.family_members_with_points(), it["ops"]):
                part.set_fill(opacity=fo * k)
                part.set_stroke(opacity=so * k)
