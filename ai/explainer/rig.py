"""A posable CMS character for explainer videos.

He's a skeleton (pelvis, a bendy spine, head, two arms and two legs) whose
hands and feet are placed in the world; elbows and knees are worked out
with two-bone inverse kinematics, and every limb is drawn as a smooth,
thick curve so he moves fluidly. Motions (walk, jump, crouch, kneel, push,
pull, point, shrug, cheer) are Manim animations that move his joints.
"""
import numpy as np
from manim import *

LINE = "#F4F1E8"          # limbs (chalky white)
FAR = "#AEB4BE"           # limbs on the far side, a little darker for depth
BLUE, YELLOW, KHAKI = "#007AC7", "#FFCD03", "#C9A86A"
INK = "#111111"


def v(x, y):
    return np.array([x, y, 0.0])


def ease(t):
    return t * t * (3 - 2 * t)


def ik(root, target, l1, l2, bend):
    """Middle joint of a two-bone limb from root reaching for target.
    bend: +1 or -1, which side of the root-target line the joint goes."""
    d = target - root
    dist = np.linalg.norm(d[:2])
    if dist < 1e-6:
        return root + v(0, -l1), root
    reach = min(dist, l1 + l2 - 1e-4)
    end = root + d / dist * reach
    a = (l1 ** 2 - l2 ** 2 + reach ** 2) / (2 * reach)
    h = np.sqrt(max(l1 ** 2 - a ** 2, 0))
    u = d / dist
    perp = v(-u[1], u[0]) * bend
    return root + u * a + perp * h, end


class Rig(VGroup):
    """state (world coordinates, all numpy vectors or floats):
      pelvis, facing (+1 right, -1 left), lean (radians, + leans forward),
      bend (spine curve), tilt (head), footN, footF (near and far feet),
      handN, handF, look (a point the eyes follow, or None), talk (0 or 1)
    """

    def __init__(self, x=0.0, ground=0.0, height=1.6, facing=1, clock=lambda: 0.0):
        super().__init__()
        self.s = height / 1.6
        s = self.s
        self.L = dict(thigh=0.39 * s, shin=0.38 * s, upper=0.27 * s, fore=0.26 * s,
                      spine=0.46 * s, neck=0.07 * s, head=0.205 * s)
        self.stand = self.L["thigh"] + self.L["shin"] - 0.03 * s
        self.clock = clock
        f = facing
        p = v(x, ground + self.stand)
        self.state = dict(pelvis=p, facing=f, lean=0.04, bend=0.0, tilt=0.0,
                          footN=v(x + 0.07 * s * f, ground), footF=v(x - 0.07 * s * f, ground),
                          handN=None, handF=None, look=None, talk=0.0, cheer=0.0)
        self.rest_arms()
        self.add(self.build())
        self.add_updater(lambda m: m.become(m.build()))

    # where things are, from the current pelvis, spine and lean
    def chest(self, st=None):
        st = st or self.state
        f = st["facing"]
        return st["pelvis"] + v(np.sin(st["lean"]) * f, np.cos(st["lean"])) * self.L["spine"]

    def shoulder(self, near, st=None):
        st = st or self.state
        c = self.chest(st)
        return c + v(-0.015 * self.s * st["facing"] * (1 if near else -1), -0.04 * self.s)

    def rest_arms(self, st=None):
        st = st or self.state
        f = st["facing"]
        for near, k in ((True, "handN"), (False, "handF")):
            sh = self.shoulder(near, st)
            st[k] = sh + v(f * (0.06 if near else -0.02) * self.s, -0.47 * self.s)
        return st

    def hip(self, near):
        st = self.state
        return st["pelvis"] + v(0.025 * self.s * st["facing"] * (1 if near else -1), 0)

    def build(self):
        st, s, L = self.state, self.s, self.L
        f = st["facing"]
        p = st["pelvis"]
        c = self.chest()
        spine_mid = (p + c) / 2 + v(f, 0) * st["bend"] * 0.12 * s
        head_dir = c - spine_mid
        head_dir = head_dir / max(np.linalg.norm(head_dir), 1e-6)
        rot = st["tilt"] * f
        head_dir = v(head_dir[0] * np.cos(rot) - head_dir[1] * np.sin(rot),
                     head_dir[0] * np.sin(rot) + head_dir[1] * np.cos(rot))
        neck_top = c + head_dir * L["neck"]
        head = neck_top + head_dir * L["head"] * 0.95

        W = 7.5 * s

        def limb(points, color, width=W):
            m = VMobject(stroke_color=color, stroke_width=width).set_points_smoothly(points)
            m.joint_type = LineJointType.ROUND
            return m

        def leg(near):
            hip = self.hip(near)
            foot = st["footN" if near else "footF"]
            knee, foot = ik(hip, foot, L["thigh"], L["shin"], bend=-f)  # knees bend forward
            # knees point the way he faces: pick the solution in front
            k2, _ = ik(hip, foot, L["thigh"], L["shin"], bend=f)
            if (k2 - hip)[0] * f > (knee - hip)[0] * f:
                knee = k2
            return hip, knee, foot

        def arm(near):
            sh = self.shoulder(near)
            hand = st["handN" if near else "handF"]
            e1, hand = ik(sh, hand, L["upper"], L["fore"], bend=1)
            e2, _ = ik(sh, hand, L["upper"], L["fore"], bend=-1)
            # elbows bend backwards and down, like a real arm
            score = lambda e: -(e - sh)[0] * f - 0.3 * (e - sh)[1]
            el = e1 if score(e1) > score(e2) else e2
            return sh, el, hand

        g = VGroup()
        # far leg and far arm behind the body
        hf, kf, ff = leg(False)
        g.add(limb([hf, kf, ff], FAR))
        g.add(limb([hf, hf + (kf - hf) * 0.5], KHAKI, W * 2.3))       # shorts leg
        g.add(self.shoe(ff, f, FAR))
        sf, ef, hd = arm(False)
        g.add(limb([sf, ef, hd], FAR))
        g.add(Dot(hd, radius=0.042 * s, color=FAR))
        # body: shorts, vest following the bent spine
        hn, kn, fn = leg(True)
        g.add(limb([p + v(-0.03 * s * f, 0.02 * s), p + v(0.03 * s * f, 0.02 * s)], KHAKI, W * 2.6))
        g.add(limb([p + (spine_mid - p) * 0.15, spine_mid, c + (spine_mid - c) * 0.12], BLUE, W * 3.1))
        g.add(Arc(radius=0.05 * s, start_angle=PI + 0.3, angle=PI - 0.6, color=YELLOW, stroke_width=4 * s)
              .move_to(c + v(0.02 * s * f, -0.025 * s)))
        # near leg
        g.add(limb([hn, kn, fn], LINE))
        g.add(limb([hn, hn + (kn - hn) * 0.5], KHAKI, W * 2.3))
        g.add(self.shoe(fn, f, LINE))
        # neck and head
        g.add(limb([c, neck_top], LINE))
        g.add(self.head(head, f, st))
        # near arm in front of everything
        sn, en, hn2 = arm(True)
        g.add(limb([sn, en, hn2], LINE))
        g.add(Dot(hn2, radius=0.045 * s, color=LINE))
        return g

    def shoe(self, foot, f, color):
        s = self.s
        return Ellipse(width=0.15 * s, height=0.065 * s, color=color, fill_color=color, fill_opacity=1)\
            .move_to(foot + v(0.035 * s * f, 0.02 * s))

    def head(self, c, f, st):
        s, R = self.s, self.L["head"]
        g = VGroup()
        curls = [c + (R + 0.005) * v(np.cos(a), np.sin(a)) for a in np.linspace(0.05 * PI, 0.95 * PI, 9)]
        g.add(*[Circle(radius=0.07 * s, color=LINE, fill_color=LINE, fill_opacity=1, stroke_width=0).move_to(q)
                for q in curls])
        g.add(*[Circle(radius=0.058 * s, color=INK, fill_color=INK, fill_opacity=1, stroke_width=0).move_to(q)
                for q in curls])
        g.add(Circle(radius=R, color=LINE, stroke_width=3 * s, fill_color="#FFFFFF", fill_opacity=1).move_to(c))
        g.add(AnnularSector(inner_radius=R - 0.05 * s, outer_radius=R + 0.005, angle=0.85 * PI,
                            start_angle=0.075 * PI, color=INK, fill_opacity=1).move_arc_center_to(c))
        face = c + v(0.075 * s * f, -0.01 * s)
        t = self.clock()
        blink = (t % 3.3) > 3.18
        look = st["look"]
        gaze = v(0.35 * f, -0.05)
        if look is not None:
            d = look - face
            gaze = d / max(np.linalg.norm(d), 1e-6)
        for dx in (-0.055, 0.055):
            e = face + v(dx * s, 0.03 * s)
            if blink:
                g.add(Line(e + v(-0.03 * s, 0), e + v(0.03 * s, 0), color=INK, stroke_width=3 * s))
            else:
                g.add(Ellipse(width=0.07 * s, height=0.095 * s, color=INK, stroke_width=2 * s,
                              fill_color="#FFFFFF", fill_opacity=1).move_to(e))
                g.add(Dot(e + gaze * 0.018 * s, radius=0.02 * s, color=INK))
        mouth = face + v(-0.005 * s * f, -0.085 * s)
        if st["talk"] > 0.5:
            o = 0.02 * s + 0.035 * s * abs(np.sin(t * 10.5))
            g.add(Ellipse(width=0.075 * s, height=o, color=INK, stroke_width=2 * s,
                          fill_color="#5A1A1A", fill_opacity=1).move_to(mouth))
        else:
            g.add(Arc(radius=0.045 * s, start_angle=PI * 1.2, angle=PI * 0.6, color=INK, stroke_width=2.5 * s)
                  .move_to(mouth))
        return g


# ---------------------------------------------------------------- motions
# Each returns an animation that drives the rig's state from a stand-in
# (animating the rig itself would pause its redrawing).

def _driver(fn, run_time, rate=linear):
    started = {}

    def update(m, a):
        if "go" not in started:
            started["go"] = True
            fn(None)
        fn(a)
    return UpdateFromAlphaFunc(ValueTracker(0), update, run_time=run_time, rate_func=rate)


def pose(rig, run_time=0.5, rate=smooth, pelvis=None, lean=None, bend=None, tilt=None,
         footN=None, footF=None, handN=None, handF=None, look="keep", rel=True):
    """Blend to a pose. Hands and feet are given relative to the target
    pelvis (x measured in the facing direction) unless rel=False; hands may
    also be callables returning a world point each frame (to hold things)."""
    st = rig.state
    start = {}

    def fn(a):
        if a is None:
            for k in ("pelvis", "lean", "bend", "tilt", "footN", "footF", "handN", "handF"):
                start[k] = st[k].copy() if isinstance(st[k], np.ndarray) else st[k]
            P = pelvis if pelvis is not None else st["pelvis"]
            f = st["facing"]
            conv = lambda q: (P + v(q[0] * f * rig.s, q[1] * rig.s)) if rel else np.array(q, dtype=float)
            start["to"] = dict(
                pelvis=P, lean=lean if lean is not None else st["lean"], bend=bend if bend is not None else st["bend"],
                tilt=tilt if tilt is not None else st["tilt"],
                footN=conv(footN) if footN is not None else st["footN"],
                footF=conv(footF) if footF is not None else st["footF"],
                handN=handN if callable(handN) else (conv(handN) if handN is not None else None),
                handF=handF if callable(handF) else (conv(handF) if handF is not None else None))
            if look != "keep":
                st["look"] = look
            return
        e = rate(a)
        to = start["to"]
        for k in ("pelvis", "lean", "bend", "tilt", "footN", "footF"):
            st[k] = start[k] + (to[k] - start[k]) * e
        for k in ("handN", "handF"):
            tgt = to[k]
            if tgt is None:
                continue
            tgt = tgt() if callable(tgt) else tgt
            st[k] = start[k] + (tgt - start[k]) * e
    return _driver(fn, run_time)


def stand_pose(rig, ground_y=None, x=None, **kw):
    st = rig.state
    gy = ground_y if ground_y is not None else st["footN"][1]
    px = x if x is not None else st["pelvis"][0]
    tmp = dict(st, pelvis=v(px, gy + rig.stand), lean=0.04)
    hands = rig.rest_arms(dict(tmp))
    rel = lambda q: ((q - tmp["pelvis"])[0] * st["facing"] / rig.s, (q - tmp["pelvis"])[1] / rig.s)
    return pose(rig, pelvis=v(px, gy + rig.stand), lean=0.04, bend=0.0, tilt=0.0,
                footN=(0.07, -rig.stand / rig.s), footF=(-0.07, -rig.stand / rig.s),
                handN=rel(hands["handN"]), handF=rel(hands["handF"]), **kw)


def walk(rig, to_x, ground=None, run_time=None, backwards=False, lean=None, hands=None, step=0.36, speed=1.5):
    """Walk to to_x with planted feet. ground(x) gives the floor height
    (a slope works too). hands: None (swing), or a callable(st) setting
    handN/handF (to push or pull something while walking)."""
    st = rig.state
    s = rig.s
    if ground is None:
        gy = st["footN"][1]
        ground = lambda x: gy
    start = {}

    def fn(a):
        if a is None:
            x0 = st["pelvis"][0]
            dist = abs(to_x - x0)
            n = max(2, int(round(dist / (step * s))))
            start.update(x0=x0, n=n, near=st["footN"].copy(), far=st["footF"].copy(),
                         lean0=st["lean"], dirn=np.sign(to_x - x0) or 1)
            if not backwards:
                st["facing"] = int(start["dirn"])
            return
        x0, n, dirn = start["x0"], start["n"], start["dirn"]
        x = x0 + (to_x - x0) * a
        k = min(int(a * n), n - 1)
        u = a * n - k
        # foot plants: each step puts the moving foot half a step ahead
        def plant(i):
            px = x0 + (to_x - x0) * min((i + 1) / n, 1.0) + dirn * 0.5 * step * s * (0.0 if i == n - 1 else 1)
            if i == n - 1:
                px = to_x + (0.07 if i % 2 == 0 else -0.07) * s * st["facing"]
            return v(px, ground(px))
        moving_near = (k % 2 == 0)
        prev_m = (start["near"] if moving_near else start["far"]) if k < 2 else plant(k - 2)
        prev_o = (start["far"] if moving_near else start["near"]) if k < 1 else plant(k - 1)
        tgt = plant(k)
        eu = ease(u)
        swing = prev_m + (tgt - prev_m) * eu + v(0, 0.11 * s * np.sin(np.pi * u))
        st["footN" if moving_near else "footF"] = swing
        st["footF" if moving_near else "footN"] = prev_o
        bob = 0.045 * s * (1 - np.sin(np.pi * u))
        slope = (ground(x + 0.05) - ground(x - 0.05)) / 0.1
        st["pelvis"] = v(x, ground(x) + rig.stand - bob - 0.02 * s)
        up = np.arctan(slope) * dirn * (1 if not backwards else -1)
        base_lean = lean if lean is not None else 0.1 + 0.25 * max(up, 0)
        st["lean"] = start["lean0"] + (base_lean - start["lean0"]) * min(1, a * 4)
        st["bend"] = 0.15
        if hands is None:
            ph = np.pi * (k + u)
            for near, key in ((True, "handN"), (False, "handF")):
                sw = 0.42 * np.sin(ph) * (1 if near else -1) * (1 if not moving_near else 1)
                sh = rig.shoulder(near)
                ang = sw
                el = sh + v(np.sin(ang) * st["facing"], -np.cos(ang)) * rig.L["upper"]
                fa = ang + 0.5
                st[key] = el + v(np.sin(fa) * st["facing"], -np.cos(fa)) * rig.L["fore"]
        else:
            hands(st)
    if run_time is None:
        run_time = max(0.5, abs(to_x - st["pelvis"][0]) / speed)
    return _driver(fn, run_time)


def jump(rig, to, height=0.7, run_time=0.75):
    """A jump with anticipation, tucked legs in the air, and a squat landing.
    Returns a list of animations to play one after another."""
    st, s = rig.state, rig.s
    to = np.array(to, dtype=float)
    seq = []
    f0 = 1 if to[0] >= st["pelvis"][0] else -1
    st["facing"] = f0
    seq.append(pose(rig, run_time=0.22, pelvis=st["pelvis"] + v(0, -0.2 * s), lean=0.45, bend=0.4,
                    handN=(-0.25, 0.05), handF=(-0.32, 0.08)))
    start = {}

    def fn(a):
        if a is None:
            start.update(p0=st["pelvis"].copy(), fN=st["footN"].copy(), fF=st["footF"].copy())
            return
        p0 = start["p0"]
        land = v(to[0], to[1] + rig.stand - 0.22 * s)
        p = p0 + (land - p0) * a + v(0, 4 * height * a * (1 - a))
        st["pelvis"] = p
        tuck = np.sin(np.pi * a)
        f = st["facing"]
        st["footN"] = p + v((0.12 - 0.05 * tuck) * f * s, -(rig.stand - 0.3 * tuck) * s / s)
        st["footF"] = p + v((-0.1 - 0.05 * tuck) * f * s, -(rig.stand - 0.38 * tuck) * s / s)
        st["lean"] = 0.45 - 0.5 * a
        st["bend"] = 0.4 * (1 - a)
        for near, key in ((True, "handN"), (False, "handF")):
            sh = rig.shoulder(near)
            st[key] = sh + v((0.15 if near else 0.05) * f * s, (0.42 * tuck - 0.2) * s)
    seq.append(_driver(fn, run_time))
    # landing squat, then stand up
    seq.append(pose(rig, run_time=0.12, pelvis=v(to[0], to[1] + rig.stand - 0.3 * s), lean=0.35, bend=0.3,
                    footN=(0.1, -(rig.stand / s - 0.3)), footF=(-0.12, -(rig.stand / s - 0.3)),
                    handN=(0.28, 0.05), handF=(0.2, 0.02), rate=rate_functions.ease_out_quad))
    return seq


def crouch(rig, depth=0.35, run_time=0.35, **kw):
    st, s = rig.state, rig.s
    gy = st["footN"][1]
    p = v(st["pelvis"][0], gy + rig.stand - depth * s)
    return pose(rig, run_time=run_time, pelvis=p, lean=0.5, bend=0.45,
                footN=(0.12, -(rig.stand / s - depth)), footF=(-0.12, -(rig.stand / s - depth)),
                handN=(0.3, -0.05), handF=(0.25, -0.1), **kw)


def kneel(rig, run_time=0.45, look=None):
    """Down on one knee, leaning in to look at something."""
    st, s = rig.state, rig.s
    gy = st["footN"][1]
    p = v(st["pelvis"][0], gy + 0.42 * s)
    return pose(rig, run_time=run_time, pelvis=p, lean=0.55, bend=0.5, tilt=0.15,
                footN=(0.3, -0.42), footF=(-0.32, -0.42),
                handN=(0.34, -0.05), handF=(0.22, -0.12), look=look)


def point_at(rig, target, run_time=0.35):
    sh = rig.shoulder(True)
    d = np.array(target, dtype=float) - sh
    d = d / max(np.linalg.norm(d), 1e-6)
    hand = sh + d * (rig.L["upper"] + rig.L["fore"]) * 0.97
    return pose(rig, run_time=run_time, handN=hand, rel=False, look=np.array(target, dtype=float))


def shrug(rig, run_time=0.35):
    return pose(rig, run_time=run_time, tilt=0.18, lean=0.0,
                handN=(0.3, 0.68), handF=(-0.28, 0.66), look=None)


def cheer(rig, run_time=0.3):
    return pose(rig, run_time=run_time, lean=-0.05, tilt=-0.1, handN=(0.22, 1.28), handF=(-0.2, 1.26))
