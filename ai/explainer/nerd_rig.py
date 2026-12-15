"""A front-facing "IT nerd" stick figure, sitting on a rolling office chair.

Original CMS design: glowing white stick limbs, round black glasses, messy
hair, a headset with a mic, and a CMS staff badge on a lanyard. His body and
his arms are two separate drawings so his hands can reach in front of a
hologram while his body stays behind it.
"""
import numpy as np
from manim import *
from rig import ik

LINE = "#F4F1E8"
NEON = "#5FE3FF"
INK = "#111111"
CHAIR = "#1B2330"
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
        # torso and neck (glowing white line)
        mid = (hip + sh) / 2 + v(0.06 * np.sin(st["roll"]), 0)
        torso = VMobject().set_points_smoothly([hip, mid, sh])
        hc = self.head_center()
        neck = Line(sh, hc + (sh - hc) * 0.55 / max(np.linalg.norm(sh - hc), 1e-6))
        for m in (torso, neck):
            g.add(m.copy().set_stroke(NEON, width=26, opacity=0.1))
            g.add(m.set_stroke(LINE, width=10))
        # lanyard and badge
        bpos = sh + v(0.02, -0.72)
        g.add(VMobject(stroke_color=BLUE, stroke_width=3).set_points_as_corners(
            [sh + v(-0.12, 0.05), bpos + v(0, 0.2), sh + v(0.12, 0.05)]))
        g.add(self._badge.copy().move_to(bpos))
        g.add(self.build_head(hc))
        return g

    def build_head(self, c):
        st = self.st
        r = self.HEAD_R
        t = self.clock()
        g = VGroup()
        yaw = st["yaw"] * 0.13
        rot = st["tilt"]
        g.add(Circle(radius=r * 1.18, stroke_width=0, fill_color=NEON, fill_opacity=0.06).move_to(c))
        g.add(Circle(radius=r, stroke_color=LINE, stroke_width=3, fill_color="#FFFFFF", fill_opacity=1).move_to(c))
        g.add(self._hair.copy().move_to(c + v(0, r * 0.62)).rotate(rot, about_point=c))
        # headset band, ear cups and mic
        band = Arc(radius=r * 1.13, start_angle=0.12 * PI, angle=0.76 * PI, stroke_color="#2A2F38", stroke_width=7)
        band.move_arc_center_to(c)
        g.add(band)
        cups = VGroup(*[RoundedRectangle(width=0.17, height=0.34, corner_radius=0.07, stroke_width=0,
                                         fill_color="#2A2F38", fill_opacity=1).move_to(c + v(s * r * 1.02, -0.02))
                        for s in (-1, 1)])
        g.add(cups)
        mouth = c + v(yaw, -0.27)
        mic_end = mouth + v(-0.17, -0.04)
        g.add(VMobject(stroke_color="#2A2F38", stroke_width=4).set_points_smoothly(
            [c + v(-r * 1.02, -0.12), c + v(-r * 0.85, -0.3), mic_end]))
        g.add(Dot(mic_end, radius=0.035, color=NEON))
        # brows, glasses, eyes
        look = st["look"]
        gaze = v(0, 0)
        if look is not None:
            d = look - c
            gaze = d / max(np.linalg.norm(d), 1e-6) * 0.045
        blink = (t % 3.7) > 3.58
        for s in (-1, 1):
            e = c + v(s * 0.19 + yaw, 0.03)
            b0 = e + v(-0.1, 0.25 + 0.06 * st["brows"] + 0.03 * s * st["brows"] * 0)
            g.add(Line(b0, b0 + v(0.2, -0.05 * s * st["brows"] * 0 + (0.04 if st["brows"] < 0 and s > 0 else 0)
                                     - (0.04 if st["brows"] < 0 and s < 0 else 0)),
                       stroke_color=INK, stroke_width=5))
            if blink:
                g.add(Line(e + v(-0.06, 0), e + v(0.06, 0), stroke_color=INK, stroke_width=4))
            else:
                g.add(Dot(e + gaze, radius=0.048, color=INK))
            g.add(Circle(radius=0.16, stroke_color=INK, stroke_width=6, fill_color=NEON, fill_opacity=0.08).move_to(e))
            g.add(Arc(radius=0.11, start_angle=0.55 * PI, angle=0.35 * PI, stroke_color="#FFFFFF",
                      stroke_width=3, stroke_opacity=0.5 + 0.5 * st["glint"]).move_arc_center_to(e))
        g.add(Line(c + v(-0.03 + yaw, 0.05), c + v(0.03 + yaw, 0.05), stroke_color=INK, stroke_width=5))
        # mouth: opens with the voice, smiles otherwise
        o = self.talk()
        if o > 0.08:
            g.add(Ellipse(width=0.2, height=0.05 + 0.13 * o, stroke_color=INK, stroke_width=3,
                          fill_color="#5A1A1A", fill_opacity=1).move_to(mouth))
        else:
            sm = st["smile"]
            g.add(Arc(radius=0.13, start_angle=PI * (1.5 - 0.3 * (0.4 + sm)), angle=PI * 0.6 * (0.4 + sm),
                      stroke_color=INK, stroke_width=3.5).move_to(mouth + v(0, 0.02 * sm)))
        if abs(rot) > 1e-3:
            for m in g:
                m.rotate(rot, about_point=c)
        return g

    def arm_points(self, side):
        st = self.st
        sh = self.shoulder() + v(side * 0.1, -0.05)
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
            limb = VMobject(joint_type=LineJointType.ROUND, cap_style=CapStyleType.ROUND)
            a, b, c = sh, el, hand
            p1, p2 = b + (a - b) * 0.16, b + (c - b) * 0.16
            limb.set_points_as_corners([a, p1])
            limb.add_quadratic_bezier_curve_to(b, p2)
            limb.add_line_to(c)
            g.add(limb.copy().set_stroke(NEON, width=26, opacity=0.1))
            g.add(limb.set_stroke(LINE, width=10))
            g.add(Dot(hand, radius=0.1, color=LINE))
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
