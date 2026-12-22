"""Clean comic look for the lesson cartoons.

Flat light-grey page, black ink outlines, white skin, one accent colour, and
typewriter lettering with a thin tail line instead of speech bubbles. Two
original CMS characters:

- the TEACHER: black spiky hair, all-black outfit, red marker
- the LEARNER: white spiky hair, all-white outfit, school backpack strap

Each character is redrawn every frame from a few numbers (where they look,
mouth, blink, arm gesture...), and those numbers are animated with keyframes,
so a scene is a list of "at this second, do this".
"""
import re
import numpy as np
from manim import *

PAGE = "#E4E4E2"
INK = "#1C1C1C"
SKIN = "#FFFFFF"
BLACK_CLOTH = "#121212"
SEAM = "#3A3A3A"
ACCENT = "#E0525C"      # the one colour
FONT = "Courier Prime"
FLOOR = -3.15
W = 3.2                 # outline weight


def v(x, y):
    return np.array([x, y, 0.0])


def smooth01(a):
    a = min(max(a, 0.0), 1.0)
    return a * a * (3 - 2 * a)


class Tracks:
    """Keyframed numbers: set(name, t, value, ease_time) and get(name, t)."""

    def __init__(self, **start):
        self.keys = {k: [(-1e9, val, 0.0)] for k, val in start.items()}

    def set(self, name, t, val, over=0.35):
        self.keys.setdefault(name, [(-1e9, val, 0.0)]).append((t, val, over))
        self.keys[name].sort(key=lambda k: k[0])

    def get(self, name, t):
        ks = self.keys[name]
        val = ks[0][1]
        for (t0, target, over) in ks[1:]:
            if t < t0:
                break
            a = 1.0 if over <= 0 else smooth01((t - t0) / over)
            if isinstance(val, (int, float)) and isinstance(target, (int, float)):
                val = val + (target - val) * a
            else:
                val = target if a >= 0.5 else val
        return val


def tube(points, width, fill, stroke=INK, sw=W):
    """A limb: a polyline thickened into an outlined shape with round ends."""
    pts = [np.array(p, dtype=float) for p in points]
    left, right = [], []
    for i, p in enumerate(pts):
        a = pts[max(i - 1, 0)]
        b = pts[min(i + 1, len(pts) - 1)]
        d = b - a
        d = d / (np.linalg.norm(d) + 1e-9)
        n = np.array([-d[1], d[0], 0.0]) * width / 2
        left.append(p + n)
        right.append(p - n)
    shape = VMobject(stroke_color=stroke, stroke_width=sw, fill_color=fill, fill_opacity=1)
    end = pts[-1]
    d_end = pts[-1] - pts[-2]
    ang_end = np.arctan2(d_end[1], d_end[0])
    cap_end = [end + width / 2 * np.array([np.cos(a), np.sin(a), 0]) for a in np.linspace(ang_end + PI / 2, ang_end - PI / 2, 7)]
    start = pts[0]
    d_st = pts[1] - pts[0]
    ang_st = np.arctan2(d_st[1], d_st[0]) + PI
    cap_st = [start + width / 2 * np.array([np.cos(a), np.sin(a), 0]) for a in np.linspace(ang_st + PI / 2, ang_st - PI / 2, 7)]
    outline = left + cap_end + right[::-1] + cap_st
    shape.set_points_smoothly(outline + [outline[0]])
    return shape


def ik(root, target, l1, l2, bend):
    d = target - root
    dist = min(np.linalg.norm(d), l1 + l2 - 1e-3)
    dist = max(dist, abs(l1 - l2) + 1e-3)
    ang = np.arctan2(d[1], d[0])
    cos_a = (l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist)
    a = ang + bend * np.arccos(np.clip(cos_a, -1, 1))
    return root + l1 * np.array([np.cos(a), np.sin(a), 0.0])


class Person:
    """state keys: look (-1..1), blink (0..1), mouth (0..1), gesture (0..1, front
    arm out palm-up), point (0..1, front arm points at `aim`), knee (0..1, back
    foot kicks up), lean, wide (0..1, surprised eyes), bob."""

    def __init__(self, scene, x, facing=1, outfit="white", hair="white", accent_marker=False, strap=False):
        self.scene = scene
        self.x = x
        self.f = facing
        self.outfit = outfit
        self.hair = hair
        self.marker = accent_marker
        self.strap = strap
        self.t = Tracks(look=0.0, blink=0.0, mouth=0.0, gesture=0.0, point=0.0, knee=0.0,
                        lean=0.0, wide=0.0, bob=0.0, brow=0.0, x=x, aimx=0.0, aimy=0.5)
        self.talk_spans = []          # (start, end) times the mouth flaps
        self.mob = always_redraw(self.draw)

    # ---- animation helpers ------------------------------------------------
    def at(self, t, over=0.35, **vals):
        for k, val in vals.items():
            self.t.set(k, t, val, over)

    def talk(self, t0, t1):
        self.talk_spans.append((t0, t1))

    def blinks(self, every=3.3, until=120.0, phase=0.7):
        t = phase
        while t < until:
            self.t.set("blink", t, 1.0, 0.06)
            self.t.set("blink", t + 0.09, 0.0, 0.08)
            t += every + 0.9 * np.sin(t * 1.7)

    # ---- drawing ------------------------------------------------------------
    def g(self, k):
        return self.t.get(k, self.scene.time)

    def draw(self):
        t = self.scene.time
        f = self.f
        X = self.g("x")
        bob = 0.012 * np.sin(t * 2.1 + X) + self.g("bob")
        lean = self.g("lean")
        mouth = self.g("mouth")
        for (a, b) in self.talk_spans:
            if a <= t <= b:
                mouth = max(mouth, 0.25 + 0.75 * abs(np.sin((t - a) * 11.0)) * (0.6 + 0.4 * np.sin(t * 3.1)))
        cloth = SKIN if self.outfit == "white" else BLACK_CLOTH
        hip_y = FLOOR + 2.3 + bob
        sh_y = FLOOR + 3.85 + bob
        cx = X + lean * 0.25
        g = VGroup()

        # back arm (hand in pocket)
        shB = v(cx - 0.24 * f, sh_y - 0.12)
        handB = v(X - 0.2 * f, hip_y - 0.05)
        elB = ik(shB, handB, 0.85, 0.8, -0.35 * f)
        g.add(tube([shB, elB, handB], 0.3, cloth))

        # legs: front leg straight, back leg can kick up behind (knee)
        knee = self.g("knee")
        for side, kick in ((-1, knee), (1, 0.0)):
            hip = v(X + side * 0.15, hip_y)
            foot = v(X + side * 0.17 - f * 0.05, FLOOR + 0.1)
            kneep = (hip + foot) / 2
            if kick > 0.01:
                stand_knee = (hip + foot) / 2
                up_knee = hip + v(f * 0.18, -1.0)
                up_foot = up_knee + v(-f * 0.85, 0.32)
                kneep = stand_knee + (up_knee - stand_knee) * kick
                foot = foot + (up_foot - foot) * kick
            g.add(tube([hip, kneep, foot], 0.33, cloth))
            ang = 0.0 if kick < 0.01 else 0.35 * kick * f
            shoe = Ellipse(width=0.62, height=0.22, stroke_color=INK, stroke_width=W,
                           fill_color=INK if self.outfit != "white" else SKIN, fill_opacity=1)
            shoe.rotate(ang).move_to(foot + v(f * 0.16 * np.cos(ang), 0.0 + 0.16 * np.sin(ang) * f))
            g.add(shoe)
            if self.outfit == "white":
                g.add(Line(shoe.get_center() + v(-0.25, -0.03), shoe.get_center() + v(0.25, -0.03),
                           stroke_color=INK, stroke_width=W * 0.6).rotate(ang, about_point=shoe.get_center()))

        # torso (long-sleeve top over trousers)
        tw, bw = 0.42, 0.36
        tp = [v(cx - tw, sh_y - 0.08), v(cx - tw * 0.6, sh_y + 0.04), v(cx + tw * 0.6, sh_y + 0.04),
              v(cx + tw, sh_y - 0.08), v(X + bw, hip_y - 0.12), v(X - bw, hip_y - 0.12)]
        torso = Polygon(*tp, stroke_color=INK, stroke_width=W, fill_color=cloth, fill_opacity=1).round_corners(0.12)
        g.add(torso)
        seam = SEAM if self.outfit != "white" else INK
        g.add(Line(v(X - bw + 0.04, hip_y + 0.05), v(X + bw - 0.04, hip_y + 0.05), stroke_color=seam, stroke_width=W * 0.5))
        if self.strap:
            g.add(Line(v(cx - tw * 0.55 * f, sh_y + 0.02), v(cx - tw * 0.15 * f, hip_y + 0.55), stroke_color=INK, stroke_width=W * 1.6))

        # neck and head
        hc = v(cx + 0.06 * f + lean * 0.15, sh_y + 0.72)
        g.add(tube([v(cx + 0.03 * f, sh_y - 0.05), v(hc[0] - 0.02 * f, hc[1] - 0.35)], 0.2, SKIN))
        head = Ellipse(width=0.86, height=1.02, stroke_color=INK, stroke_width=W, fill_color=SKIN, fill_opacity=1).move_to(hc)
        g.add(head)
        ear = Arc(radius=0.1, start_angle=PI / 2 if f > 0 else -PI / 2, angle=PI, stroke_color=INK, stroke_width=W,
                  fill_color=SKIN, fill_opacity=1).move_to(hc + v(-0.4 * f, -0.04))
        g.add(ear)
        g.add(Arc(radius=0.04, start_angle=PI / 2 if f > 0 else -PI / 2, angle=PI, stroke_color=INK,
                  stroke_width=W * 0.6).move_to(hc + v(-0.4 * f, -0.04)))
        g.add(self.draw_hair(hc))
        g.add(self.draw_face(hc, mouth))

        # front arm: rest at side / palm-up gesture / pointing
        gest = self.g("gesture")
        pnt = self.g("point")
        shF = v(cx + 0.28 * f, sh_y - 0.12)
        rest = v(X + 0.36 * f, hip_y - 0.15)
        out = v(cx + 1.15 * f, sh_y - 1.0)
        aim = v(self.g("aimx"), self.g("aimy"))
        dirv = aim - shF
        dirv = dirv / (np.linalg.norm(dirv) + 1e-9)
        pointp = shF + dirv * 1.55
        hand = rest + (out - rest) * gest
        hand = hand + (pointp - hand) * pnt
        bend = (0.5 - 0.8 * gest) * f
        elF = ik(shF, hand, 0.85, 0.8, bend)
        g.add(tube([shF, elF, hand], 0.3, cloth))
        g.add(self.draw_hand(hand, elF, gest, pnt))
        return g

    def draw_hand(self, hand, elbow, gest, pnt):
        d = hand - elbow
        ang = np.arctan2(d[1], d[0])
        h = VGroup()
        if pnt > 0.5:
            finger = tube([v(0.06, 0.02), v(0.26, 0.02)], 0.07, SKIN, sw=W * 0.8)
            palm = Ellipse(width=0.22, height=0.17, stroke_color=INK, stroke_width=W, fill_color=SKIN, fill_opacity=1)
            h.add(finger, palm)
            h.rotate(ang).move_to(hand + v(np.cos(ang), np.sin(ang), 0) * 0.08)
            return h
        if gest > 0.5:
            # open hand, palm up, fingers pointing away from the body
            palm = VMobject(stroke_color=INK, stroke_width=W * 0.9, fill_color=SKIN, fill_opacity=1)
            pp = [v(-0.12, 0.02), v(-0.04, -0.06), v(0.2, -0.05), v(0.31, 0.0), v(0.3, 0.04), v(0.12, 0.05),
                  v(0.14, 0.11), v(0.08, 0.13), v(-0.02, 0.07), v(-0.12, 0.06)]
            palm.set_points_smoothly(pp + [pp[0]])
            h.add(palm)
            for y in (0.0, -0.025):
                h.add(Line(v(0.12, y), v(0.27, y + 0.005), stroke_color=INK, stroke_width=W * 0.5))
            if self.f < 0:
                h.flip(UP)
            h.rotate(0.12 * self.f).move_to(hand + v(0.1 * self.f, 0.02))
            return h
        palm = Ellipse(width=0.22, height=0.18, stroke_color=INK, stroke_width=W, fill_color=SKIN, fill_opacity=1)
        h.add(palm)
        if self.marker:
            h.add(RoundedRectangle(width=0.36, height=0.08, corner_radius=0.03, stroke_color=INK, stroke_width=W * 0.7,
                                   fill_color=ACCENT, fill_opacity=1).move_to(v(0.1, 0)))
        h.rotate(ang).move_to(hand)
        return h

    def draw_hair(self, hc):
        """Messy swept-back spikes: a few big ones at the back and top, a short
        fringe at the front."""
        f = self.f
        r = 0.47
        # (angle in degrees from the face direction, length) for each spike tip
        tips = [(200, 1.28), (172, 1.5), (147, 1.45), (122, 1.55), (98, 1.5), (74, 1.42), (52, 1.3), (32, 1.12)]
        pts = [hc + v(np.cos(212 * DEGREES) * r * 0.98 * f, np.sin(212 * DEGREES) * r * 0.98)]
        for i, (a, k) in enumerate(tips):
            a0 = (a + 13) * DEGREES
            pts.append(hc + v(np.cos(a0) * r * 1.0 * f, np.sin(a0) * r * 1.0 + 0.04))
            ta = (a - 6 - 8 * (i < 5)) * DEGREES
            pts.append(hc + v(np.cos(ta) * r * k * f, np.sin(ta) * r * k + 0.04))
        pts.append(hc + v(np.cos(18 * DEGREES) * r * 1.0 * f, np.sin(18 * DEGREES) * r * 0.95))
        inner = [hc + v(np.cos(a) * r * 0.86 * f, np.sin(a) * r * 0.62 + 0.16) for a in np.linspace(22, 205, 10) * DEGREES]
        hair = VMobject(stroke_color=INK, stroke_width=W, fill_color=INK if self.hair == "black" else SKIN, fill_opacity=1)
        hair.set_points_as_corners(pts + inner + [pts[0]])
        hair.joint_type = LineJointType.ROUND
        return hair

    def draw_face(self, hc, mouth):
        f = self.f
        look = self.g("look")
        blink = self.g("blink")
        wide = self.g("wide")
        face = VGroup()
        for k, (dx, r) in enumerate(((0.0, 0.115), (0.24, 0.1))):
            c = hc + v(f * dx, 0.03)
            rr = r * (1 + 0.12 * wide)
            if blink > 0.5:
                face.add(Line(c + v(-rr, 0), c + v(rr, 0), stroke_color=INK, stroke_width=W))
                continue
            face.add(Circle(radius=rr, stroke_color=INK, stroke_width=W * 0.9, fill_color=SKIN, fill_opacity=1).move_to(c))
            face.add(Dot(c + v(f * (0.035 + 0.035 * look) * (1 - 0.6 * wide), 0.0), radius=0.045 * (1 - 0.25 * wide), color=INK))
        brow = self.g("brow")
        if abs(brow) > 0.05:
            for dx in (0.05, 0.3):
                c = hc + v(f * dx, 0.2 + 0.04 * brow)
                face.add(Line(c + v(-0.08, -0.02 * brow * f), c + v(0.08, 0.02 * brow * f), stroke_color=INK, stroke_width=W * 0.8))
        nose = Arc(radius=0.07, start_angle=-PI / 2 if f > 0 else PI / 2, angle=PI if f > 0 else -PI,
                   stroke_color=INK, stroke_width=W * 0.8).move_to(hc + v(f * 0.43, -0.12))
        face.add(nose)
        mc = hc + v(f * 0.2, -0.28)
        if mouth > 0.08:
            face.add(Ellipse(width=0.1 + 0.03 * mouth, height=0.03 + 0.08 * mouth, stroke_color=INK, stroke_width=W * 0.8,
                             fill_color=INK, fill_opacity=1).move_to(mc))
        else:
            face.add(Arc(radius=0.06, start_angle=-PI * 0.8, angle=PI * 0.6, stroke_color=INK, stroke_width=W * 0.8).move_to(mc))
        return face


def lettering(text, size=30, color=INK, weight=NORMAL):
    """Centred typewriter lettering, one line per \\n; supports <sup>..</sup>
    and <span fgcolor="..">..</span> markup."""
    lines = [MarkupText(t or " ", font=FONT, font_size=size, color=color, weight=weight) for t in text.split("\n")]
    return VGroup(*lines).arrange(DOWN, buff=0.14 * size / 30)


def speech(text, anchor, toward, size=26):
    """Comic speech: centred lettering above a speaker with a thin tail line."""
    txt = lettering(text, size).move_to(anchor)
    a = txt.get_bottom() + v(0, -0.12)
    b = a + (toward - a) * 0.82          # stop short of the head, like the comic
    mid = (a + b) / 2 + v(-0.08 * np.sign(b[0] - a[0] + 1e-6), 0.05)
    tail = VMobject(stroke_color=INK, stroke_width=W * 0.8)
    tail.set_points_smoothly([a + (b - a) * 0.0, mid, b])
    return VGroup(txt, tail)


def formula(src, size=48, accent=()):
    """Typewriter maths with tight powers: "2^3 × 2^4 = 2^{3+4}". Pieces listed
    in `accent` (by their text) are drawn in the accent colour."""
    out = VGroup()
    for tok in src.split(" "):
        m = re.fullmatch(r"(.+?)\^\{?([^}]+)\}?", tok)
        if m:
            base, exp = m.groups()
            b = MarkupText(base, font=FONT, font_size=size, color=ACCENT if base in accent else INK)
            e = MarkupText(exp, font=FONT, font_size=size * 0.6, color=ACCENT if exp in accent or tok in accent else INK)
            e.next_to(b, RIGHT, buff=0.04)
            e.set_y(b.get_top()[1] + e.height * 0.1)
            out.add(VGroup(b, e))
        else:
            out.add(MarkupText(tok, font=FONT, font_size=size, color=ACCENT if tok in accent else INK))
    out.arrange(RIGHT, buff=0.22 * size / 48, aligned_edge=DOWN)
    return out
