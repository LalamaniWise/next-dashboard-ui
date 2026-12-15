"""CMS Maths Lab: the IT nerd at his desk explains a^2 + b^2 = c^2 on a
hologram that pops out of a projector in front of him. He draws with his
finger, drags and drops labels, pulls squares out of the triangle, flicks,
taps, and rolls his chair to reach things."""
import json, os, wave
import numpy as np
from manim import *
from base import LabBase, A_COL, B_COL, C_COL, glow_line, node, glow_poly
from fx import GLOW, GOLD, WHITE_HOT, glow_tex
from nerd_rig import Nerd, npose, rest, v, NEON, LINE, INK

config.background_color = "#05080D"
PANEL_C = v(0, -0.375)
PANEL_W, PANEL_H = 8.6, 3.75
HOLO = "#0B3345"


def envelope(path, fps=60):
    with wave.open(path) as w:
        n, ch, sr = w.getnframes(), w.getnchannels(), w.getframerate()
        x = np.frombuffer(w.readframes(n), dtype=np.int16).astype(float)
    if ch > 1:
        x = x.reshape(-1, ch).mean(1)
    hop = sr // fps
    rms = np.array([np.sqrt(np.mean(x[i:i + hop] ** 2)) for i in range(0, len(x) - hop, hop)])
    rms = rms / max(np.percentile(rms, 95), 1)
    out = np.clip((rms - 0.12) * 1.4, 0, 1)
    sm = np.convolve(out, np.ones(3) / 3, mode="same")
    return sm


class Lab(LabBase):
    PANEL_TITLE = "CMS · MATHS LAB"

    def setup(self):
        super().setup()
        self.speech = None

    def say(self, i):
        self.speech = (self.now(), envelope(os.path.join(self.VO_DIR, f"l{i:02d}.wav")))
        return super().say(i)

    def talk_level(self):
        if not self.speech:
            return 0.0
        t0, env = self.speech
        k = int((self.now() - t0) * 60)
        return float(env[k]) if 0 <= k < len(env) else 0.0

    # ------------------------------------------------------------ set
    def build_room(self):
        wall = VGroup(*[Rectangle(width=1.6, height=9, stroke_width=1, stroke_color="#0E1621",
                                  fill_color="#070B12", fill_opacity=1).move_to(v(-8 + 1.6 * i, 0.5)) for i in range(11)])
        wall.set_z_index(-5)
        shelf = VGroup(Line(v(-6.4, 2.25), v(-3.6, 2.25), stroke_color="#25303F", stroke_width=6))
        rng = np.random.default_rng(3)
        x = -6.3
        for k in range(9):
            w = rng.uniform(0.12, 0.22); h = rng.uniform(0.45, 0.75)
            col = ["#1F4E79", "#7A3B2E", "#2E6B4F", "#6B5B2E", "#3D3366"][k % 5]
            shelf.add(Rectangle(width=w, height=h, stroke_width=0, fill_color=col, fill_opacity=0.8)
                      .move_to(v(x + w / 2, 2.25 + h / 2)))
            x += w + 0.04
        shelf.add(Text("a²+b²=c²", font_size=16, color="#3A4A5E").move_to(v(4.9, 2.6)))
        shelf.add(RoundedRectangle(width=1.6, height=1.0, corner_radius=0.06, stroke_color="#25303F",
                                   stroke_width=3, fill_opacity=0).move_to(v(4.9, 2.6)))
        shelf.set_z_index(-4)
        # desk
        top = Polygon(v(-6.4, -2.35), v(6.4, -2.35), v(7.6, -3.05), v(-7.6, -3.05), stroke_width=0,
                      fill_color="#202A36", fill_opacity=1)
        edge = Line(v(-7.6, -3.05), v(7.6, -3.05), stroke_color=NEON, stroke_width=2.5, stroke_opacity=0.6)
        front = Rectangle(width=16, height=1.4, stroke_width=0, fill_color="#121922", fill_opacity=1).move_to(v(0, -3.75))
        desk = VGroup(top, front, edge).set_z_index(4)
        # projector puck
        puck = VGroup(Ellipse(width=1.1, height=0.3, stroke_width=0, fill_color="#2B3644", fill_opacity=1),
                      Ellipse(width=0.7, height=0.17, stroke_color=NEON, stroke_width=2.5, fill_color="#0D1A24",
                              fill_opacity=1).shift(UP * 0.04)).move_to(v(0, -2.6)).set_z_index(4.5)
        # mug and lamp
        mug = VGroup(RoundedRectangle(width=0.5, height=0.6, corner_radius=0.08, stroke_width=0, fill_color="#E9E4D8",
                                      fill_opacity=1),
                     Arc(radius=0.15, start_angle=-PI / 2, angle=PI, stroke_color="#E9E4D8", stroke_width=6).shift(RIGHT * 0.27),
                     Text("CMS", font_size=12, weight=BOLD, color="#007AC7")).move_to(v(4.7, -2.25)).set_z_index(4.6)
        lamp = VGroup(Line(v(-5.6, -2.5), v(-5.9, -1.2), stroke_color="#3A4656", stroke_width=6),
                      Line(v(-5.9, -1.2), v(-5.1, -0.55), stroke_color="#3A4656", stroke_width=6),
                      Polygon(v(-5.35, -0.45), v(-4.75, -0.75), v(-4.85, -0.95), v(-5.45, -0.65), stroke_width=0,
                              fill_color="#3A4656", fill_opacity=1),
                      Ellipse(width=0.6, height=0.16, stroke_width=0, fill_color="#3A4656", fill_opacity=1).move_to(v(-5.6, -2.55)))
        light = Polygon(v(-5.05, -0.85), v(-4.8, -0.95), v(-3.6, -2.7), v(-5.6, -2.7), stroke_width=0,
                        fill_color="#FFD58A", fill_opacity=0.06)
        lamp.add(light).set_z_index(4.6)
        self.add(wall, shelf, desk, puck, mug, lamp)
        self.puck = puck
        self.mug = mug

        def steam_upd(m):
            t = self.now()
            for i, c in enumerate(m):
                ys = np.linspace(0, 0.6, 12)
                c.set_points_smoothly([v(4.62 + 0.12 * i + 0.05 * np.sin(y * 9 - t * 3 + i), -1.85 + y) for y in ys])
                c.set_stroke(opacity=0.18)
        steam = VGroup(*[VMobject(stroke_color="#FFFFFF", stroke_width=2) for _ in range(2)]).set_z_index(4.6)
        steam.add_updater(steam_upd)
        steam_upd(steam)
        self.add(steam)

    def build_panel(self):
        W, H = PANEL_W, PANEL_H
        body = RoundedRectangle(width=W, height=H, corner_radius=0.12, stroke_color=NEON, stroke_width=2.5,
                                fill_color=HOLO, fill_opacity=0.42)
        halo = body.copy().set_fill(opacity=0).set_stroke(NEON, width=12, opacity=0.12)
        scan = VGroup(*[Line(v(-W / 2 + 0.1, y), v(W / 2 - 0.1, y), stroke_color=NEON, stroke_width=1, stroke_opacity=0.05)
                        for y in np.arange(-H / 2 + 0.1, H / 2 - 0.05, 0.11)])
        dots = VGroup(*[Dot(v(x, y), radius=0.012, color=NEON, fill_opacity=0.25)
                        for x in np.arange(-W / 2 + 0.3, W / 2 - 0.2, 0.33) for y in np.arange(-H / 2 + 0.25, H / 2 - 0.15, 0.33)])
        corners = VGroup()
        for sx in (-1, 1):
            for sy in (-1, 1):
                c = v(sx * (W / 2 + 0.08), sy * (H / 2 + 0.08))
                corners.add(VMobject(stroke_color=NEON, stroke_width=4).set_points_as_corners(
                    [c + v(-sx * 0.35, 0), c, c + v(0, -sy * 0.35)]))
        title = Text(self.PANEL_TITLE, font_size=14, color=NEON)
        title.move_to(v(W / 2 - 0.25 - title.width / 2, H / 2 - 0.2))
        rec = VGroup(Dot(radius=0.04, color="#FF4D4D"), Text("LIVE", font_size=11, color="#FF8080")).arrange(RIGHT, buff=0.06)
        rec.next_to(title, LEFT, buff=0.3)
        p = VGroup(halo, body, dots, scan, corners, title, rec).move_to(PANEL_C).set_z_index(5)
        return p

    def beam_cone(self):
        top_l, top_r = PANEL_C + v(-PANEL_W / 2 + 0.3, -PANEL_H / 2), PANEL_C + v(PANEL_W / 2 - 0.3, -PANEL_H / 2)
        src = v(0, -2.55)
        return VGroup(Polygon(src + v(-0.25, 0), top_l, top_r, src + v(0.25, 0), stroke_width=0,
                              fill_color=NEON, fill_opacity=0.07),
                      Line(src, top_l, stroke_color=NEON, stroke_width=1.5, stroke_opacity=0.35),
                      Line(src, top_r, stroke_color=NEON, stroke_width=1.5, stroke_opacity=0.35)).set_z_index(4.4)

    # ------------------------------------------------------------ interaction
    def lean_for(self, target, side):
        n = self.nerd
        px = float(np.clip(target[0] * 0.62 - side * 0.15, -1.6, 1.6))
        dx = abs(target[0] - (px + side * 0.1))
        reach = np.sqrt(max(2.45 ** 2 - dx ** 2, 0.4))
        dip = float(np.clip((1.25 - target[1] - reach) / 0.8, 0, 1))
        if target[1] > 0.6:
            dip = 0.0
        return px, dip

    def hand_key(self, side):
        return "handR" if side > 0 else "handL"

    def reach(self, target, side=1, run_time=0.35, extra=(), look=True, **kw):
        n = self.nerd
        target = np.array(target, dtype=float)
        px, dip = self.lean_for(target, side)
        moved = abs(px - n.st["px"]) > 0.4
        if moved:
            self.sfx("whoosh", -16)
        self.play(npose(n, run_time=run_time, rate=rate_functions.ease_in_out_cubic, px=px, dip=dip,
                        look=target if look else "keep", **{self.hand_key(side): target}, **kw), *extra)

    def touch(self, side, on=True, t=0.12):
        return npose(self.nerd, run_time=t, **{"touchR" if side > 0 else "touchL": 1.0 if on else 0.0})

    def tap(self, point, side=1, sound="tick", extra=()):
        point = np.array(point, dtype=float)
        self.reach(point + v(0, 0.08), side, run_time=0.25)
        self.sfx(sound, -6)
        self.play(self.touch(side, True, 0.08), npose(self.nerd, run_time=0.08, **{self.hand_key(side): point}),
                  self.ring(point, NEON, 0.45, 0.35), *extra)
        self.play(self.touch(side, False, 0.12))

    def draw_path(self, pts, side=1, run_time=1.0, color=LINE, width=3.5):
        """He draws a polyline on the hologram with a glowing fingertip."""
        pts = [np.array(p, dtype=float) for p in pts]
        seg = np.array([np.linalg.norm(pts[i + 1] - pts[i]) for i in range(len(pts) - 1)])
        cum = np.concatenate([[0], np.cumsum(seg)])
        total = cum[-1]
        prog = ValueTracker(0)

        def at(d):
            i = min(np.searchsorted(cum, d, side="right") - 1, len(seg) - 1)
            u = (d - cum[i]) / max(seg[i], 1e-6)
            return pts[i] + (pts[i + 1] - pts[i]) * u

        def make():
            d = prog.get_value() * total
            k = np.searchsorted(cum, d, side="right")
            p = list(pts[:k]) + [at(d)]
            if len(p) < 2:
                p = [pts[0], pts[0] + v(1e-3, 0)]
            m = VMobject(stroke_color=color, stroke_width=width, joint_type=LineJointType.ROUND).set_points_as_corners(p)
            return VGroup(m.copy().set_stroke(GLOW, width=width * 4, opacity=0.15), m).set_z_index(6)
        ink = always_redraw(make)
        self.add(ink)
        key = self.hand_key(side)
        self.reach(pts[0], side, run_time=0.3)
        self.play(self.touch(side, True, 0.1))
        self.sfx("sparkle", -12)
        n = self.nerd

        def f(m, a):
            prog.set_value(a)
            target = at(a * total)
            n.st[key] = target
            px, dip = self.lean_for(target, side)
            n.st["px"] += (px - n.st["px"]) * 0.08
            n.st["dip"] += (dip - n.st["dip"]) * 0.12
            n.st["look"] = target
        self.play(UpdateFromAlphaFunc(ValueTracker(0), f, run_time=run_time, rate_func=rate_functions.ease_in_out_sine))
        self.play(self.touch(side, False, 0.12))
        self.remove(ink)
        out = VGroup(*[glow_line(pts[i], pts[i + 1], color) for i in range(len(pts) - 1)]).set_z_index(6)
        self.add(out)
        return out

    def drag(self, mob, to, side=1, run_time=0.6, grab=None, follow=(), flick=None, lift=0.25):
        """Pinch mob, carry it to `to`, drop it. follow: (mob, fn(alpha)) pairs
        updated while dragging. grab: where on mob he pinches (default centre)."""
        n = self.nerd
        key = self.hand_key(side)
        g0 = np.array(grab if grab is not None else mob.get_center(), dtype=float)
        to = np.array(to, dtype=float)
        off = mob.get_center() - g0
        self.reach(g0, side, run_time=0.3)
        self.sfx("grab", -8)
        z0 = mob.z_index
        mob.set_z_index(7)
        self.play(self.touch(side, True, 0.1), mob.animate(run_time=0.1).scale(1.12))
        self.sfx("whoosh", -14)

        def f(m, a):
            e = rate_functions.ease_in_out_cubic(a)
            p = g0 + (to - g0) * e + v(0, lift * np.sin(np.pi * a))
            n.st[key] = p
            px, dip = self.lean_for(p, side)
            n.st["px"] += (px - n.st["px"]) * 0.12
            n.st["dip"] += (dip - n.st["dip"]) * 0.15
            n.st["look"] = p
            mob.move_to(p + off)
            for fm, fn in follow:
                fn(e)
        self.play(UpdateFromAlphaFunc(ValueTracker(0), f, run_time=run_time, rate_func=linear))
        self.sfx("drop", -6)
        self.burst(to, color=NEON, n=10, speed=1.3, life=0.35, gravity=0.3, width=2)
        self.play(self.touch(side, False, 0.12), mob.animate(run_time=0.15).scale(1 / 1.12),
                  self.ring(to, NEON, 0.5, 0.3))
        mob.set_z_index(z0 if z0 else 6)

    def tile(self, tex, color, pos, scale=0.75, text=False):
        lab = (Text(tex, font_size=16, color=color) if text else MathTex(tex, color=color).scale(scale))
        box = RoundedRectangle(width=max(lab.width + 0.25, 0.48), height=0.42, corner_radius=0.08,
                               stroke_color=color, stroke_width=2, fill_color="#0D2533", fill_opacity=0.9)
        return VGroup(box, lab).move_to(pos).set_z_index(6)

    # ------------------------------------------------------------ the film
    def construct(self):
        self.setup_cam()
        self._ct["c"], self._ct["w"] = v(0, 0.15), 12.5
        self.frame.set(width=12.5).move_to(v(0, 0.15))
        self.build_room()
        n = Nerd(clock=self.now, talk=self.talk_level, x=0.0)
        self.nerd = n
        st = n.st
        self.add(*n.mobjects())
        self.setup_flash()
        logo = Text("CMS Academy", font_size=20, color=LINE)
        self.pin(logo, (0.86, -0.9))[0].set_value(0.5)

        # ===== INTRO: he looks up at you, pushes up his glasses, snaps — the hologram boots up
        self.play(npose(n, run_time=0.6, look=v(0, 0.5, ), brows=0.6, smile=0.6), self.cam(11.0, (0, 0.6), speed=1.0))
        self.play(npose(n, run_time=0.3, handR=v(0.25, 2.05), tilt=0.06))
        self.sfx("sparkle", -6)
        self.play(npose(n, run_time=0.2, handR=v(0.22, 2.22), glint=1.0))
        self.play(npose(n, run_time=0.3, glint=0.0, brows=0.2), npose(n, run_time=0.3, handR=v(0.8, 1.6)))
        self.play(npose(n, run_time=0.25, handR=v(1.05, 2.05), tilt=-0.05))
        self.sfx("key", 0)
        self.sfx("drop", -8)
        self.burst(v(1.05, 2.1), color=NEON, n=10, speed=1.5, life=0.35, gravity=0.5, width=2)
        self.play(self.touch(1, True, 0.06), self.ring(v(1.05, 2.1), NEON, 0.5, 0.3))
        self.play(self.touch(1, False, 0.1), rest(n, run_time=0.4, smile=0.5, look=v(0, -2.5)))
        # projector wakes up
        self.sfx("boot", -2)
        ring = self.puck[1]
        self.play(ring.animate.set_fill(NEON, opacity=0.6), self.bloom(v(0, -2.55), NEON, 1.5, 0.5), run_time=0.35)
        cone = self.beam_cone()
        panel = self.build_panel()
        panel.stretch_to_fit_height(0.02).stretch_to_fit_width(0.4).move_to(PANEL_C + v(0, -1.6))
        self.play(FadeIn(cone), FadeIn(panel), run_time=0.25)
        self.play(panel.animate.stretch_to_fit_width(PANEL_W + 0.16).move_to(PANEL_C), run_time=0.3,
                  rate_func=rate_functions.ease_out_cubic)
        self.play(panel.animate.stretch_to_fit_height(PANEL_H + 0.16), self.cam(10.0, (0, 0.1), speed=2.5),
                  npose(n, run_time=0.4, look=PANEL_C + v(0, 0.5), brows=0.7), run_time=0.35,
                  rate_func=rate_functions.ease_out_back)
        for k in (0.25, 1.0, 0.5, 1.0):
            panel[1].set_fill(opacity=0.42 * k)
            self.wait(1 / 15)
        tools = VGroup(self.tile("a", A_COL, v(-3.75, 1.12)), self.tile("b", B_COL, v(-3.2, 1.12)),
                       self.tile("c", C_COL, v(-2.65, 1.12)),
                       self.tile("hypotenuse", C_COL, v(-1.55, 1.12), text=True))
        self.sfx("pop", -8)
        self.play(LaggedStart(*[FadeIn(t, shift=DOWN * 0.15) for t in tools], lag_ratio=0.2), run_time=0.5)

        # ===== 0. "Meet a right triangle." He draws it with his finger
        u = 0.33
        A = v(-0.6, -0.87); B = A + v(4 * u, 0); C = A + v(0, 3 * u)
        end = self.say(0)
        tri = self.draw_path([A, B, C, A], side=1, run_time=1.2)
        nodes = VGroup(node(A, 0.055), node(B, 0.055), node(C, 0.055)).set_z_index(6)
        right_mark = VMobject(stroke_color=LINE, stroke_width=2).set_points_as_corners(
            [A + v(0.17, 0), A + v(0.17, 0.17), A + v(0, 0.17)]).set_z_index(6)
        self.sfx("pop", -6)
        self.play(FadeIn(nodes, scale=2), Create(right_mark), rest(n, run_time=0.3, look=v(0, 0.3)), run_time=0.3)
        self.fill_lab(end)

        # ===== 1. drag the labels a, b, c and "hypotenuse" onto the sides
        end = self.say(1)
        ta, tb, tc, th = tools
        self.drag(ta, A + v(-0.3, 1.5 * u), side=-1, run_time=0.55)
        self.play(tri[2][2].animate.set_color(A_COL), run_time=0.15) if False else None
        tri[2].set_color(A_COL)
        self.drag(tb, A + v(2 * u, -0.3), side=1, run_time=0.55)
        tri[0].set_color(B_COL)
        self.wait(0.3)
        self.drag(tc, (B + C) / 2 + v(0.28, 0.3), side=1, run_time=0.55)
        tri[1].set_color(C_COL)
        ang = np.arctan2(C[1] - B[1], C[0] - B[0]) + PI
        self.drag(th, (B + C) / 2 + v(-0.17, -0.22), side=1, run_time=0.6)
        self.play(th.animate.rotate(ang).scale(0.85), run_time=0.25)
        self.play(rest(n, run_time=0.35, look=v(0, 0.3)))
        self.fill_lab(end)

        # ===== 2. writes the formula — and then: but why?
        end = self.say(2)
        F = v(2.75, 0.6)
        formula = MathTex("a^2", "+", "b^2", "=", "c^2").scale(0.95).move_to(F).set_z_index(6)
        formula[0].set_color(A_COL); formula[2].set_color(B_COL); formula[4].set_color(C_COL)
        self.write_finger(formula, side=1, run_time=1.6)
        self.play(rest(n, run_time=0.3, look=v(0, 0.5)))
        self.until(end - 1.6, pad=0)
        q = Text("?", font_size=60, color=GOLD).move_to(v(1.2, 0.3)).set_z_index(6)
        self.sfx("pop", -4)
        self.play(FadeIn(q, scale=3), npose(n, run_time=0.4, handL=v(-0.65, 2.45), brows=-0.7, tilt=0.12,
                                             smile=0.0, look=v(0, 0.3)),
                  self.cam(5.4, (0, 1.4), speed=3), run_time=0.4)
        for k in range(3):   # scratches his head
            self.play(npose(n, run_time=0.13, handL=v(-0.55 + 0.06 * (k % 2), 2.55)))
        self.play(rest(n, run_time=0.35, brows=0.0, smile=0.35), FadeOut(q), self.cam(10.0, (0, 0.1), speed=2.5))

        # ===== 3. pulls the squares out of the sides: drag a, flick b down, push c out
        end = self.say(3)
        k_a, k_b, k_c = ValueTracker(0.001), ValueTracker(0.001), ValueTracker(0.001)
        nvec = v(3 * u, 4 * u)
        sq_a = always_redraw(lambda: glow_poly([A, C, C + v(-3 * u * k_a.get_value(), 0), A + v(-3 * u * k_a.get_value(), 0)],
                                               A_COL, fill_opacity=0.18).set_z_index(5.5))
        sq_b = always_redraw(lambda: glow_poly([A, B, B + v(0, -4 * u * k_b.get_value()), A + v(0, -4 * u * k_b.get_value())],
                                               B_COL, fill_opacity=0.18).set_z_index(5.5))
        sq_c = always_redraw(lambda: glow_poly([C, B, B + nvec * k_c.get_value(), C + nvec * k_c.get_value()],
                                               C_COL, fill_opacity=0.18).set_z_index(5.5))
        self.add(sq_a, sq_b, sq_c)
        handle = Dot(radius=0.07, color=WHITE_HOT).set_z_index(7)
        # a: grab the left side and drag it out
        handle.move_to((A + C) / 2)
        self.add(handle)
        self.drag(handle, (A + C) / 2 + v(-3 * u, 0), side=-1, run_time=0.6,
                  follow=[(sq_a, lambda e: k_a.set_value(max(e, 0.001)))], lift=0.0)
        # b: grab the bottom and flick it down — it keeps sliding
        handle.move_to((A + B) / 2)
        self.drag(handle, (A + B) / 2 + v(0, -2 * u), side=1, run_time=0.35,
                  follow=[(sq_b, lambda e: k_b.set_value(max(e * 0.5, 0.001)))], lift=0.0)
        self.sfx("swipe", -6)
        self.play(k_b.animate.set_value(1), handle.animate.move_to((A + B) / 2 + v(0, -4 * u)), run_time=0.35,
                  rate_func=rate_functions.ease_out_cubic)
        # c: push the long side outwards
        handle.move_to((B + C) / 2)
        self.drag(handle, (B + C) / 2 + nvec, side=1, run_time=0.6,
                  follow=[(sq_c, lambda e: k_c.set_value(max(e, 0.001)))], lift=0.0)
        self.remove(handle)
        areas = VGroup(MathTex("a^2", color=A_COL).scale(0.7).move_to(A + v(-1.5 * u, 1.5 * u)),
                       MathTex("b^2", color=B_COL).scale(0.7).move_to(A + v(2 * u, -2 * u)),
                       MathTex("c^2", color=C_COL).scale(0.85).move_to((B + C) / 2 + nvec / 2)).set_z_index(6)
        for x in areas:
            self.sfx("tick", -4)
            self.play(FadeIn(x, scale=1.8), run_time=0.2)
        self.play(rest(n, run_time=0.3, look=v(0, 0.3)))
        self.fill_lab(end)

        # ===== 4. swipes the board clean, draws the big square, drags in four triangles
        end = self.say(4)
        board = VGroup(tri, nodes, right_mark, ta, tb, tc, th, areas, sq_a, sq_b, sq_c)
        self.reach(v(-1.7, -0.2), side=1, run_time=0.25)
        self.sfx("swipe", -2)
        sweep = {}

        def swipe(m, a):
            n.st["handR"] = v(-1.7 + 4.2 * rate_functions.ease_in_out_sine(a), -0.2 + 0.3 * np.sin(np.pi * a))
        self.play(UpdateFromAlphaFunc(ValueTracker(0), swipe, run_time=0.4),
                  board.animate.shift(RIGHT * 5).set_opacity(0), formula.animate.shift(RIGHT * 0.3).set_opacity(0),
                  run_time=0.45)
        self.remove(board, formula, sq_a, sq_b, sq_c)
        u2 = 0.5
        a_, b_ = 3 * u2, 4 * u2
        s = a_ + b_
        O = v(-s / 2 + 0.25, -2.15)
        P = lambda x, y: O + v(x, y)
        frame_sq = self.draw_path([P(0, 0), P(s, 0), P(s, s), P(0, s), P(0, 0)], side=1, run_time=1.1)
        tri_tile = VGroup(RoundedRectangle(width=0.55, height=0.48, corner_radius=0.08, stroke_color=LINE, stroke_width=2,
                                           fill_color="#0D2533", fill_opacity=0.9),
                          Polygon(v(-0.16, -0.14), v(0.18, -0.14), v(-0.16, 0.12), stroke_color=LINE, stroke_width=2,
                                  fill_color="#2B3A55", fill_opacity=1)).move_to(v(-3.6, 1.12)).set_z_index(6)
        copies = Text("×4", font_size=16, color=NEON).next_to(tri_tile, RIGHT, buff=0.1).set_z_index(6)
        self.sfx("pop", -8)
        self.play(FadeIn(tri_tile, shift=DOWN * 0.15), FadeIn(copies), run_time=0.25)
        arr1 = [[P(0, 0), P(a_, 0), P(0, b_)], [P(s, 0), P(s, a_), P(a_, 0)],
                [P(s, s), P(b_, s), P(s, a_)], [P(0, s), P(0, b_), P(b_, s)]]
        tris = VGroup()
        for k, pts in enumerate(arr1):
            t = glow_poly(pts, LINE, fill="#2B3A55", fill_opacity=0.9, width=2.5).set_z_index(6)
            c = np.mean(pts, axis=0)
            mini = t.copy().scale(0.18).move_to(tri_tile.get_center())
            self.add(mini)
            side = -1 if c[0] < 0.3 else 1
            self.drag(mini, c, side=side, run_time=0.45, lift=0.3)
            self.remove(mini)
            self.add(t)
            tris.add(t)
        self.play(FadeOut(tri_tile), FadeOut(copies), rest(n, run_time=0.3, look=v(0, 0)), run_time=0.3)
        self.fill_lab(end)

        # ===== 5. taps the hole in the middle: a square of side c
        end = self.say(5)
        mid = glow_poly([P(a_, 0), P(s, a_), P(b_, s), P(0, b_)], C_COL, fill_opacity=0.28).set_z_index(5.5)
        mid_lab = MathTex("c^2", color=C_COL).scale(1.1).move_to(P(s / 2, s / 2)).set_z_index(6)
        self.tap(P(s / 2, s / 2), side=1, sound="drop", extra=[FadeIn(mid), self.bloom(P(s / 2, s / 2), C_COL, 2.0, 0.5)])
        self.play(Write(mid_lab), npose(n, run_time=0.4, handR=v(1.4, 0.2), handL=v(-1.4, 0.2), smile=0.7,
                                        brows=0.5, look=v(0, 0.3)), run_time=0.5)   # "ta-da" palms
        self.play(rest(n, run_time=0.35))
        self.fill_lab(end)

        # ===== 6. drags the triangles into new places, two at a time
        end = self.say(6)
        arr2 = [[P(a_, a_), P(a_, 0), P(s, a_)], [P(s, 0), P(s, a_), P(a_, 0)],
                [P(a_, a_), P(0, a_), P(a_, s)], [P(0, s), P(a_, s), P(0, a_)]]
        self.play(FadeOut(mid), FadeOut(mid_lab), run_time=0.2)
        for i, side in ((0, -1), (2, 1), (3, -1)):
            src = np.mean(arr1[i], axis=0); dst = np.mean(arr2[i], axis=0)
            target = glow_poly(arr2[i], LINE, fill="#2B3A55", fill_opacity=0.9, width=2.5).set_z_index(6)
            start_t = tris[i].copy()

            def morph(e, i=i, start_t=start_t, target=target):
                tris[i].become(start_t.copy().interpolate(start_t, target, e) if False else
                               VGroup(*[sp.copy().interpolate(sp, tp, e) for sp, tp in zip(start_t, target)]))
            self.drag(tris[i], dst, side=side, run_time=0.45, grab=src, lift=0.15,
                      follow=[(tris[i], morph)])
            tris[i].become(target)
        self.play(rest(n, run_time=0.3))
        self.fill_lab(end)

        # ===== 7. taps the two empty spaces: a squared, b squared
        end = self.say(7)
        ga = glow_poly([P(0, 0), P(a_, 0), P(a_, a_), P(0, a_)], A_COL, fill_opacity=0.3).set_z_index(5.5)
        gb = glow_poly([P(a_, a_), P(s, a_), P(s, s), P(a_, s)], B_COL, fill_opacity=0.3).set_z_index(5.5)
        la2 = MathTex("a^2", color=A_COL).scale(0.85).move_to(P(a_ / 2, a_ / 2)).set_z_index(6)
        lb2 = MathTex("b^2", color=B_COL).scale(1.05).move_to(P(a_ + b_ / 2, a_ + b_ / 2)).set_z_index(6)
        self.tap(P(a_ / 2, a_ / 2), side=-1, sound="drop", extra=[FadeIn(ga), FadeIn(la2, scale=2)])
        self.tap(P(a_ + b_ / 2, a_ + b_ / 2), side=1, sound="drop", extra=[FadeIn(gb), FadeIn(lb2, scale=2)])
        self.play(rest(n, run_time=0.3))
        self.fill_lab(end)

        # ===== 8. traces the square, taps the triangles, thinks ... and throws up the answer
        end = self.say(8)
        t8 = self.now()
        reveal = t8 + 4.55
        self.play(frame_sq.animate.set_color(GOLD), run_time=0.2)
        self.draw_path([P(0, s), P(s, s), P(s, 0)], side=1, run_time=0.7, color=GOLD, width=5)
        self.until(t8 + 1.45, pad=0)
        for i, side in ((0, -1), (3, -1), (2, 1), (1, 1)):
            c = np.mean(arr2[i], axis=0)
            self.sfx("pop", -8)
            self.play(npose(n, run_time=0.14, **{self.hand_key(side): c}, look=c,
                            **{"touchR" if side > 0 else "touchL": 1.0}),
                      tris[i][1].animate(rate_func=there_and_back, run_time=0.28).set_stroke(GOLD, width=6), run_time=0.2)
            self.play(npose(n, run_time=0.08, **{"touchR" if side > 0 else "touchL": 0.0}))
        self.play(rest(n, run_time=0.3, look=v(0, 0.5)))
        self.play(npose(n, run_time=0.35, handR=v(0.18, 1.8), handL=v(-0.1, 0.95), tilt=0.12, brows=-0.4, smile=0.2))
        self.until(reveal - 0.3, pad=0)
        self.play(npose(n, run_time=0.3, handR=v(1.0, 1.1), handL=v(-1.0, 1.1), brows=0.8, tilt=0.0))
        big = MathTex("a^2", "+", "b^2", "=", "c^2").scale(1.25).move_to(v(2.95, 0.65)).set_z_index(6)
        big[0].set_color(A_COL); big[2].set_color(B_COL); big[4].set_color(C_COL)
        box = SurroundingRectangle(big, color=GOLD, buff=0.15, stroke_width=3).set_z_index(6)
        self.sfx("boom", -4)
        self.sfx("chime", -4)
        self.burst(v(2.95, 0.65), color=GOLD, n=30, speed=3.5, life=0.8, gravity=1.2)
        self.play(npose(n, run_time=0.35, handR=v(1.55, 2.6), handL=v(-1.55, 2.6), smile=1.0, brows=0.9,
                        rate=rate_functions.ease_out_back),
                  FadeIn(big, scale=2.5), Create(box), self.bloom(v(2.95, 0.65), GOLD, 3.0, 0.7),
                  self.flash(GOLD, 0.45, 0.6), self.shake(0.12, 0.4), run_time=0.45)
        self.wait(0.35)
        self.play(rest(n, run_time=0.35))
        self.sfx("sparkle", -6)
        self.play(npose(n, run_time=0.25, handR=v(0.22, 2.22), glint=1.0))
        self.play(npose(n, run_time=0.3, glint=0.0), rest(n, run_time=0.3))
        self.fill_lab(end)

        # ===== 9. 3-4-5: draws it on the grid, then drags 9 into 16 to make 25
        end = self.say(9)
        old = VGroup(tris, frame_sq, ga, gb, la2, lb2)
        self.reach(v(-2.0, -0.6), side=1, run_time=0.2)
        self.sfx("swipe", -3)

        def swipe2(m, a):
            n.st["handR"] = v(-2.0 + 3.6 * rate_functions.ease_in_out_sine(a), -0.6 + 0.3 * np.sin(np.pi * a))
        self.play(UpdateFromAlphaFunc(ValueTracker(0), swipe2), old.animate.shift(RIGHT * 4).set_opacity(0),
                  run_time=0.4)
        self.remove(old)
        g = 0.4
        T0 = v(-1.7, -1.75)
        grid = VGroup(*[Line(T0 + v(i * g, -0.05), T0 + v(i * g, 3 * g + 0.05), stroke_color=NEON, stroke_width=1,
                             stroke_opacity=0.25) for i in range(5)],
                      *[Line(T0 + v(-0.05, j * g), T0 + v(4 * g + 0.05, j * g), stroke_color=NEON, stroke_width=1,
                             stroke_opacity=0.25) for j in range(4)]).set_z_index(5.5)
        self.play(FadeIn(grid), big.animate.scale(0.8).move_to(v(3.0, 1.0)), box.animate.scale(0.8).move_to(v(3.0, 1.0)),
                  run_time=0.25)
        t345 = self.draw_path([T0 + v(4 * g, 0), T0, T0 + v(0, 3 * g), T0 + v(4 * g, 0)], side=-1, run_time=1.0)
        t345[0].set_color(B_COL); t345[1].set_color(A_COL); t345[2].set_color(C_COL)
        nums = VGroup(MathTex("3", color=A_COL).scale(0.8).next_to(T0 + v(0, 1.5 * g), LEFT, buff=0.12),
                      MathTex("4", color=B_COL).scale(0.8).next_to(T0 + v(2 * g, 0), DOWN, buff=0.12),
                      MathTex("5", color=C_COL).scale(0.8).move_to(T0 + v(2 * g + 0.22, 1.5 * g + 0.22))).set_z_index(6)
        self.sfx("pop", -6)
        self.play(LaggedStart(*[FadeIn(x, scale=2) for x in nums], lag_ratio=0.3), run_time=0.45)
        t9 = self.tile("9", A_COL, v(0.6, -0.2), scale=0.8)
        t16 = self.tile("16", B_COL, v(1.7, -0.2), scale=0.8)
        plus = MathTex("+", color=LINE).scale(0.7).move_to(v(1.15, -0.2)).set_z_index(6)
        self.sfx("tick", -4)
        self.play(FadeIn(t9, scale=1.6), FadeIn(plus), FadeIn(t16, scale=1.6), run_time=0.3)
        self.drag(t9, v(1.7, -0.2), side=1, run_time=0.5)
        t25 = self.tile("25", C_COL, v(1.7, -0.2), scale=0.85)
        eq = MathTex("=", "5^2", color=C_COL).scale(0.85).next_to(t25, RIGHT, buff=0.15).set_z_index(6)
        self.sfx("chime", -6)
        self.burst(v(1.7, -0.2), color=GOLD, n=20, speed=2.5, life=0.6)
        self.play(FadeOut(t9), FadeOut(t16), FadeOut(plus), FadeIn(t25, scale=1.8), self.bloom(v(1.7, -0.2), GOLD, 1.6, 0.5),
                  run_time=0.3)
        self.play(Write(eq), npose(n, run_time=0.4, handR=v(1.3, 2.4), smile=1.0, brows=0.7), run_time=0.45)
        self.play(rest(n, run_time=0.35))
        self.fill_lab(end)

        # ===== OUTRO: waves, then pinches the hologram shut
        self.play(npose(n, run_time=0.3, look=v(0, 0.6, ), smile=0.8, handR=v(1.1, 2.3)))
        for k in range(2):
            self.play(npose(n, run_time=0.22, handR=v(1.45, 2.4)))
            self.play(npose(n, run_time=0.22, handR=v(1.05, 2.3)))
        everything = VGroup(grid, t345, nums, t25, eq, big, box)
        self.play(npose(n, run_time=0.3, handL=PANEL_C + v(-2.0, 0.6), handR=PANEL_C + v(2.0, 0.6), touchL=1.0,
                        touchR=1.0, look=PANEL_C, px=0.0, dip=0.0))
        self.sfx("swipe", -2)
        self.play(npose(n, run_time=0.35, handL=PANEL_C + v(-0.12, 0.6), handR=PANEL_C + v(0.12, 0.6)),
                  everything.animate.scale(0.02).move_to(PANEL_C), panel.animate.stretch_to_fit_width(0.3),
                  run_time=0.35)
        self.sfx("drop", -4)
        self.play(panel.animate.stretch_to_fit_height(0.02), FadeOut(cone), ring.animate.set_fill(opacity=0.0),
                  self.bloom(PANEL_C, NEON, 1.2, 0.4), run_time=0.25)
        self.remove(everything, panel)
        bye = glow_tex(Text("CMS Academy", font_size=30, color=GOLD), GOLD, 8).move_to(v(0, -3.55)).set_z_index(9)
        self.play(rest(n, run_time=0.4, smile=0.9, look=v(0, 0.6)), FadeIn(bye, shift=UP * 0.2),
                  self.cam(11.0, (0, -0.4), speed=2), run_time=0.5)
        self.play(npose(n, run_time=0.3, tilt=0.1, brows=0.5))
        self.wait(1.3)
        json.dump(self.lines_said, open(os.path.join(self.VO_DIR, "said.json"), "w"))

    # ------------------------------------------------------------ helpers
    def write_finger(self, mob, side=1, run_time=1.2):
        n = self.nerd
        key = self.hand_key(side)
        pts = []
        for sm in mob.family_members_with_points():
            for a in np.linspace(0, 1, 10):
                pts.append(sm.point_from_proportion(a))
        pts = np.array(pts)
        self.reach(pts[0], side, run_time=0.3)
        self.play(self.touch(side, True, 0.1))

        def f(m, a):
            x = a * (len(pts) - 1)
            i = min(int(x), len(pts) - 2)
            p = pts[i] * (1 - (x - i)) + pts[i + 1] * (x - i)
            n.st[key] = p
            px, dip = self.lean_for(p, side)
            n.st["px"] += (px - n.st["px"]) * 0.08
            n.st["dip"] += (dip - n.st["dip"]) * 0.1
            n.st["look"] = p
        self.sfx("sparkle", -12)
        self.play(Write(mob, rate_func=linear), UpdateFromAlphaFunc(ValueTracker(0), f, rate_func=linear), run_time=run_time)
        self.play(self.touch(side, False, 0.12))

    def fill_lab(self, t_end):
        """Small gestures while the narration finishes: nods, glances, a hand on the chin."""
        n = self.nerd
        moves = [
            lambda: npose(n, run_time=0.35, tilt=0.08, look=v(0, 0.6), brows=0.3),
            lambda: npose(n, run_time=0.4, handR=v(0.2, 1.75), tilt=0.12, look=PANEL_C),
            lambda: npose(n, run_time=0.35, tilt=-0.06, look=PANEL_C + v(1.5, 0.5), brows=0.0),
            lambda: rest(n, run_time=0.35, look=v(0, 0.6)),
        ]
        i = getattr(self, "_fill_i", 0)
        while t_end - self.now() > 0.7:
            self.play(moves[i % len(moves)]())
            hold = min(0.3, t_end - self.now() - 0.35)
            if hold > 0.05:
                self.wait(hold)
            i += 1
        self._fill_i = i
        if t_end - self.now() > 0.3:
            self.play(rest(n, run_time=0.25))
        self.until(t_end, pad=0)
