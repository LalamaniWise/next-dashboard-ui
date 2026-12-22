"""The CMS presenter, front-facing, sitting on a rolling office chair.

Drawn in the clean comic style: white face with black ink outlines, big round
eyes, black spiky hair, and an all-black long-sleeve outfit with a thin light
rim so it reads against the dark lab. His body and his arms are two separate
drawings so his hands can reach in front of a hologram while his body stays
behind it.
"""
import numpy as np
from manim import *
from rig import ik
from comic_rig import tube

LINE = "#F4F1E8"
NEON = "#5FE3FF"
INK = "#111111"
CHAIR = "#1B2330"
CLOTH = "#111111"
RIM = "#9FB0C2"      # light edge on the black outfit
SKIN = "#FFFFFF"
YELLOW = "#FFCD03"
BLUE = "#007AC7"


def v(x, y):
    return np.array([x, y, 0.0])


class Nerd:
    UPPER, FORE = 1.33, 1.3
    HEAD_R = 0.5

    def __init__(self, clock, talk=lambda: 0.0, x=0.0):
        self.clock = clock
        self.talk = talk                      # 0..1 mouth opening, from the voice
        self.st = dict(px=x, dip=0.0, tilt=0.0, yaw=0.0, brows=0.0, smile=0.35,
                       look=None, touchL=0.0, touchR=0.0, glint=0.0, roll=0.0)
        self.st["handL"] = self.rest_hand(-1)
        self.st["handR"] = self.rest_hand(1)
        self.body = VGroup().set_z_index(2)
        self.arms = VGroup().set_z_index(8)
        badge = VGroup(RoundedRectangle(width=0.34, height=0.44, corner_radius=0.05, stroke_width=1.5,
                                        stroke_color=INK, fill_color=YELLOW, fill_opacity=1),
                       Text("CMS", font_size=11, weight=BOLD, color=INK).shift(UP * 0.08),
                       Text("IT", font_size=13, weight=BOLD, color=BLUE).shift(DOWN * 0.09))
        self._badge = badge
        hair = VMobject(stroke_width=0, fill_color=INK, fill_opacity=1)
        r = self.HEAD_R
        pts = []
        for i, a in enumerate(np.linspace(0.08 * PI, 0.92 * PI, 15)):
            k = r * (1.02 if i % 2 else 1.2 + 0.06 * np.sin(i * 2.3))
            pts.append(v(np.cos(a) * k, np.sin(a) * k))
        pts += [v(np.cos(a) * r * 0.86, np.sin(a) * r * 0.86) for a in np.linspace(0.9 * PI, 0.1 * PI, 8)]
        hair.set_points_as_corners(pts + [pts[0]])
        self._hair = hair
        for grp, fn in ((self.body, self.build_body), (self.arms, self.build_arms)):
            grp.add(fn())
            grp.add_updater(self._swap(fn))

    @staticmethod
    def _swap(fn):
        def upd(m):
            for old in m.submobjects:
                for part in old.get_family():
                    part.points = np.zeros((0, 3))
            m.submobjects = [fn()]
        return upd

    def mobjects(self):
        return [self.body, self.arms]

    # ------------------------------------------------------------ geometry
    def shoulder(self):
        st = self.st
        breathe = 0.012 * np.sin(self.clock() * 2.4)
        return v(st["px"] + 0.25 * st["dip"] * 0, 1.25 - 0.5 * st["dip"] + breathe)

    def head_center(self):
        st = self.st
        sh = self.shoulder()
        nod = 0.03 * self.talk()
        a = st["tilt"] + nod * 0.4
        return sh + v(np.sin(a) * 0.86, np.cos(a) * 0.86) + v(0, 0.12 * st["dip"])

    def rest_hand(self, side):
        st = self.st
        return v(st["px"] + side * 0.95, -0.95)

    # ------------------------------------------------------------ drawing
    def build_body(self):
        st = self.st
        g = VGroup()
        sh = self.shoulder()
        hip = v(st["px"] * 0.85, -1.75)
        # rolling office chair behind him
        cx = hip[0]
        back = RoundedRectangle(width=2.3, height=2.5, corner_radius=0.45, stroke_color="#3B4A5E", stroke_width=3,
                                fill_color=CHAIR, fill_opacity=1).move_to(v(cx, -0.25))
        stitch = RoundedRectangle(width=1.8, height=2.0, corner_radius=0.35, stroke_color="#2C3747", stroke_width=2,
                                  fill_opacity=0).move_to(v(cx, -0.25))
        rests = VGroup(*[RoundedRectangle(width=0.32, height=0.16, corner_radius=0.07, stroke_width=0,
                                          fill_color="#2C3747", fill_opacity=1).move_to(v(cx + s * 1.25, -1.15))
                         for s in (-1, 1)])
        g.add(back, stitch, rests)
        # torso: black long-sleeve top, white neck
        hc = self.head_center()
        roll = 0.06 * np.sin(st["roll"])
        top = [sh + v(-0.74, -0.2), sh + v(-0.5, 0.05), sh + v(0.5, 0.05), sh + v(0.74, -0.2),
               (sh + hip) / 2 + v(0.68 + roll, 0.0), hip + v(0.62 + roll, 0.0), hip + v(-0.62 + roll, 0.0),
               (sh + hip) / 2 + v(-0.68 + roll, 0.0)]
        g.add(Polygon(*top, stroke_color=NEON, stroke_width=14, stroke_opacity=0.08, fill_opacity=0))
        neck_top = hc + (sh - hc) * 0.4
        g.add(tube([sh + v(0, -0.05), neck_top], 0.2, SKIN, stroke=INK, sw=3))
        g.add(Polygon(*top, stroke_color=RIM, stroke_width=2.2, fill_color=CLOTH, fill_opacity=1).round_corners(0.14))
        g.add(Line(hip + v(-0.56 + roll, 0.2), hip + v(0.56 + roll, 0.2), stroke_color="#3A3A3A", stroke_width=2))
        g.add(ArcBetweenPoints(sh + v(-0.13, 0.03), sh + v(0.13, 0.03), angle=-PI * 0.6, stroke_color="#3A3A3A", stroke_width=2))
        g.add(self.build_head(hc))
        return g

    def build_head(self, c):
        st = self.st
        t = self.clock()
        g = VGroup()
        yaw = st["yaw"] * 0.13
        rot = st["tilt"]
        rx, ry = 0.44, 0.52
        g.add(Ellipse(width=rx * 2.7, height=ry * 2.5, stroke_width=0, fill_color=NEON, fill_opacity=0.05).move_to(c))
        # ears, face
        for sd in (-1, 1):
            g.add(Ellipse(width=0.16, height=0.24, stroke_color=INK, stroke_width=3, fill_color=SKIN, fill_opacity=1)
                  .move_to(c + v(sd * (rx - 0.01), -0.05)))
        g.add(Ellipse(width=rx * 2, height=ry * 2, stroke_color=INK, stroke_width=3.2, fill_color=SKIN, fill_opacity=1).move_to(c))
        g.add(self.build_hair(c, rx, ry))
        # big round comic eyes, looking where he looks
        look = st["look"]
        gaze = v(0, 0)
        if look is not None:
            d = look - c
            gaze = d / max(np.linalg.norm(d), 1e-6) * 0.045
        blink = (t % 3.7) > 3.58
        for sd in (-1, 1):
            e = c + v(sd * 0.15 + yaw, 0.02)
            if blink:
                g.add(Line(e + v(-0.1, 0), e + v(0.1, 0), stroke_color=INK, stroke_width=3.5))
            else:
                g.add(Circle(radius=0.12, stroke_color=INK, stroke_width=3, fill_color=SKIN, fill_opacity=1).move_to(e))
                g.add(Dot(e + gaze, radius=0.045, color=INK))
                g.add(Dot(e + gaze + v(0.015, 0.018), radius=0.012, color=SKIN))
            if abs(st["brows"]) > 0.05:
                b0 = e + v(0, 0.2 + 0.04 * st["brows"])
                tiltb = -0.05 * sd * np.sign(st["brows"]) * (st["brows"] < 0)
                g.add(Line(b0 + v(-0.08, -tiltb), b0 + v(0.08, tiltb), stroke_color=INK, stroke_width=3))
        # small nose
        g.add(Arc(radius=0.045, start_angle=PI * 1.1, angle=PI * 0.8, stroke_color=INK, stroke_width=2.5)
              .move_to(c + v(yaw, -0.12)))
        # mouth: opens with the voice, small smile otherwise
        mouth = c + v(yaw, -0.3)
        o = self.talk()
        if o > 0.08:
            g.add(Ellipse(width=0.1 + 0.05 * o, height=0.03 + 0.1 * o, stroke_color=INK, stroke_width=2.5,
                          fill_color=INK, fill_opacity=1).move_to(mouth))
        else:
            sm = st["smile"]
            g.add(Arc(radius=0.08, start_angle=PI * (1.5 - 0.3 * (0.4 + sm)), angle=PI * 0.6 * (0.4 + sm),
                      stroke_color=INK, stroke_width=2.6).move_to(mouth + v(0, 0.015 * sm)))
        if abs(rot) > 1e-3:
            for m in g:
                m.rotate(rot, about_point=c)
        return g

    def build_hair(self, c, rx, ry):
        """Messy black spikes sticking up and out, with a short fringe."""
        tips = [(196, 1.3), (176, 1.48), (156, 1.55), (134, 1.62), (112, 1.58), (90, 1.66), (68, 1.6),
                (46, 1.55), (24, 1.45), (4, 1.3), (-14, 1.12)]
        pts = [c + v(np.cos(206 * DEGREES) * rx * 1.02, np.sin(206 * DEGREES) * ry * 0.95)]
        for i, (a, k) in enumerate(tips):
            a0 = (a + 10) * DEGREES
            pts.append(c + v(np.cos(a0) * rx * 1.02, np.sin(a0) * ry * 1.0 + 0.02))
            ta = (a + 3 * np.sin(i * 1.9)) * DEGREES
            pts.append(c + v(np.cos(ta) * rx * k, np.sin(ta) * ry * k * 0.92 + 0.04))
        pts.append(c + v(np.cos(-26 * DEGREES) * rx * 1.02, np.sin(-26 * DEGREES) * ry * 0.95))
        # fringe: a jagged edge across the forehead
        fringe = []
        for i, x in enumerate(np.linspace(0.92, -0.92, 9)):
            y = 0.34 + 0.12 * (1 - x * x) - (0.1 if i % 2 else 0.0)
            fringe.append(c + v(x * rx, y * ry * 1.25))
        hair = VMobject(stroke_color=RIM, stroke_width=1.6, fill_color=INK, fill_opacity=1)
        hair.set_points_as_corners(pts + fringe + [pts[0]])
        return hair

    def arm_points(self, side):
        st = self.st
        sh = self.shoulder() + v(side * 0.6, -0.2)
        hand = st["handR" if side > 0 else "handL"]
        e1, end = ik(sh, hand, self.UPPER, self.FORE, bend=1)
        e2, _ = ik(sh, hand, self.UPPER, self.FORE, bend=-1)
        score = lambda e: (e - sh)[0] * side - 0.6 * (e - sh)[1]
        el = e1 if score(e1) > score(e2) else e2
        return sh, el, end

    def build_arms(self):
        st = self.st
        g = VGroup()
        for side in (-1, 1):
            sh, el, hand = self.arm_points(side)
            g.add(VMobject().set_points_smoothly([sh, el, hand]).set_stroke(NEON, width=24, opacity=0.08))
            wrist = hand + (el - hand) * 0.12 / max(np.linalg.norm(el - hand), 1e-6)
            g.add(tube([sh, el, wrist], 0.36, CLOTH, stroke=RIM, sw=2.2))
            d = hand - el
            g.add(Ellipse(width=0.3, height=0.24, stroke_color=INK, stroke_width=3, fill_color=SKIN, fill_opacity=1)
                  .rotate(np.arctan2(d[1], d[0])).move_to(hand))
            touch = st["touchR" if side > 0 else "touchL"]
            if touch > 0.02:
                g.add(Dot(hand, radius=0.22 * touch, color=NEON, fill_opacity=0.25 * touch))
                g.add(Dot(hand, radius=0.06, color="#FFFFFF", fill_opacity=touch))
        return g


# ---------------------------------------------------------------- motion
def npose(n, run_time=0.4, rate=smooth, look="keep", **targets):
    """Blend the nerd towards targets. Floats: px, dip, tilt, yaw, brows,
    smile, touchL, touchR, glint, roll. Hands: handL / handR as world points
    or callables (read each frame, to follow something)."""
    st = n.st
    start = {}

    def f(m, a):
        if not start:
            for k in targets:
                start[k] = st[k].copy() if isinstance(st[k], np.ndarray) else st[k]
            if not (isinstance(look, str) and look == "keep"):
                st["look"] = look
        e = rate(a)
        for k, tgt in targets.items():
            if callable(tgt):
                tgt = tgt()
            tgt = np.array(tgt, dtype=float) if k.startswith("hand") else tgt
            st[k] = start[k] + (tgt - start[k]) * e
    return UpdateFromAlphaFunc(ValueTracker(0), f, run_time=run_time, rate_func=linear)


def rest(n, run_time=0.4, **kw):
    px = kw.pop("px", n.st["px"])
    return npose(n, run_time=run_time, px=px, dip=0.0, tilt=0.0, touchL=0.0, touchR=0.0,
                 handL=v(px - 0.95, -0.95), handR=v(px + 0.95, -0.95), **kw)
