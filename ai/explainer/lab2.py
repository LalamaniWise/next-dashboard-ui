"""CMS Maths Lab 2: Pythagoras in detail, made to grab attention.

Cold open: a wireframe globe rises out of the projector and he catches it,
spins it, then stretches it out into the hologram screen. He explains the
parts of a right triangle, proves the theorem, and at the proof the whole
hologram bursts out to fill the room with glowing orbs. Then worked
examples (forwards and backwards), the builders' 3-4-5 trick, two
warnings, and a question for the comments."""
import json, os
import numpy as np
from manim import *
from base import A_COL, B_COL, C_COL, glow_line, node, glow_poly
from fx import GLOW, GOLD, WHITE_HOT, glow_tex
from nerd_rig import npose, rest, v, NEON, LINE, INK, Nerd
from lab import Lab, PANEL_C, PANEL_W, PANEL_H, envelope
from holo import HoloSphere, RoomOrbs
import captime

RED = "#FF4D5E"
GREEN = "#5CFF7A"
TRI_FILL = "#2B3A55"


class Lab2(Lab):
    VO_DIR = "vo2"
    LINES = "lines2.json"     # [[spoken text, caption text], ...]

    # ------------------------------------------------------------ voice
    def say(self, i):
        self.clean_fx()
        path = os.path.join(self.VO_DIR, f"l{i:02d}.wav")
        d = self.durations()[i]
        if not hasattr(self, "lines"):
            self.lines = json.load(open(self.LINES))
        self.speech = (self.now(), envelope(path))
        self.add_sound(path)
        self.lines_said.append([round(self.now(), 3), i, d])
        self._line = (i, self.now(), captime.word_times(path, self.lines[i][0]))
        return self.now() + d

    def at(self, key, nth=0):
        """When the nth word starting with key is spoken in the current line."""
        i, t0, words = self._line
        clean = lambda w: w.lower().strip(".,!?:;'\"()")
        k = clean(key)
        hits = [a for w, a, b in words if clean(w) == k] or \
               [a for w, a, b in words if clean(w).startswith(k)]
        return t0 + hits[min(nth, len(hits) - 1)] if hits else self.now()

    def until_word(self, key, nth=0, lead=0.1):
        self.until(self.at(key, nth) - lead, pad=0)

    # ------------------------------------------------------------ show-off text
    def pop(self, text, pos, color=GOLD, size=44, run_time=0.3, left=None, max_right=None):
        """Big glowing word that pops in at pos. left: pin its left edge to this x;
        max_right: shrink it so it ends before this x (keeps it off his head)."""
        m = Text(text, font="Poppins", weight=BOLD, font_size=size, color=color)
        g = glow_tex(m, color, 12, 0.3).move_to(pos).set_z_index(12)
        if left is not None:
            if max_right is not None and g.width > max_right - left:
                g.scale_to_fit_width(max_right - left)
            g.shift(RIGHT * (left - g.get_left()[0]))
        self.sfx("pop", -6)
        self.play(FadeIn(g, scale=0.3), run_time=run_time, rate_func=rate_functions.ease_out_back)
        return g

    def mtex(self, tex, pos, scale=0.75, color=LINE):
        return MathTex(tex, color=color).scale(scale).move_to(pos).set_z_index(6)

    def swipe_clear(self, mobs, y=-0.4):
        n = self.nerd
        self.reach(v(-2.2, y), side=1, run_time=0.22)
        self.sfx("swipe", -2)

        def f(m, a):
            n.st["handR"] = v(-2.2 + 4.4 * rate_functions.ease_in_out_sine(a), y + 0.35 * np.sin(np.pi * a))
        grp = Group(*mobs)
        self.play(UpdateFromAlphaFunc(ValueTracker(0), f), grp.animate.shift(RIGHT * 5).set_opacity(0), run_time=0.4)
        self.remove(grp, *mobs)

    def step(self, tex, pos, side=1, run_time=0.9, color=LINE, scale=0.8):
        m = MathTex(*tex, color=color).scale(scale).set_z_index(6)
        m.move_to(pos, aligned_edge=LEFT)
        self.write_finger(m, side=side, run_time=run_time)
        return m

    # ------------------------------------------------------------ film
    def construct(self):
        self.setup_cam()
        self._ct["c"], self._ct["w"] = v(0, 0.5), 7.2
        self.frame.set(width=7.2).move_to(v(0, 0.5))
        self.build_room()
        n = Nerd(clock=self.now, talk=self.talk_level, x=0.0)
        self.nerd = n
        st = n.st
        self.add(*n.mobjects())
        self.setup_flash()

        # ======== COLD OPEN: the projector fires a globe of light; he catches it and spins it
        ring = self.puck[1]
        self.sfx("boom", -10)
        self.sfx("boot", -4)
        self.play(ring.animate.set_fill(NEON, opacity=0.7), self.bloom(v(0, -2.55), NEON, 2.0, 0.5),
                  npose(n, run_time=0.4, look=v(0, -2.2), brows=0.7), run_time=0.35)
        sph = HoloSphere(v(0, -2.4), r=0.15, clock=self.now)
        sp = sph.p
        self.add(sph)
        rise = {}

        def up(m, a):
            e = rate_functions.ease_out_back(a)
            sp["center"] = v(0, -2.4 + 2.6 * e)
            sp["r"] = 0.15 + 0.7 * e
        self.sfx("shimmer", -2)
        self.play(UpdateFromAlphaFunc(ValueTracker(0), up, run_time=0.7, rate_func=linear),
                  npose(n, run_time=0.5, handL=v(-0.95, 0.15), handR=v(0.95, 0.15), touchL=1.0, touchR=1.0,
                        look=v(0, 0.2), smile=0.7), self.cam(6.0, (0, 0.6), speed=2))
        end = self.say(0)
        # he spins it with a flick
        spin = {}

        def flick(m, a):
            sp["spin"] = 0.6 + 6 * np.sin(np.pi * a) ** 2
            n.st["handR"] = v(0.95 - 0.5 * np.sin(np.pi * a), 0.15 + 0.35 * np.sin(np.pi * a))
        self.sfx("whoosh", -6)
        self.play(UpdateFromAlphaFunc(ValueTracker(0), flick, run_time=0.9, rate_func=linear))
        w1 = self.pop("ONE RULE", v(-2.2, 1.9), color=GOLD, size=52)
        self.until_word("show", lead=0.2)
        w2 = self.pop("WHY?", v(2.1, 1.9), color=NEON, size=52)
        self.until(end - 0.6, pad=0)
        # stretches the globe out into a full hologram screen
        self.sfx("boot", -6)
        self.play(npose(n, run_time=0.5, handL=v(-2.3, 0.25), handR=v(2.3, 0.25), px=0.0, look=v(0, 0.2)),
                  UpdateFromAlphaFunc(ValueTracker(0), lambda m, a: sp.update(r=0.85 + 2.4 * a, squash=1 - 0.55 * a,
                                                                              alpha=1 - a), run_time=0.5),
                  FadeOut(w1), FadeOut(w2), run_time=0.5)
        self.remove(sph)
        cone = self.beam_cone()
        panel = self.build_panel()
        self.panel = panel
        self.play(FadeIn(cone), FadeIn(panel, scale=0.6), self.flash(NEON, 0.4, 0.4), self.cam(10.0, (0, 0.32), speed=3),
                  npose(n, run_time=0.35, touchL=0.0, touchR=0.0), run_time=0.35)
        self.play(rest(n, run_time=0.35, look=PANEL_C))
        tools = VGroup(self.tile("a", A_COL, v(-3.75, 1.12)), self.tile("b", B_COL, v(-3.2, 1.12)),
                       self.tile("c", C_COL, v(-2.65, 1.12)), self.tile("hypotenuse", C_COL, v(-1.55, 1.12), text=True))
        self.play(LaggedStart(*[FadeIn(t, shift=DOWN * 0.15) for t in tools], lag_ratio=0.2), run_time=0.4)

        # ======== 1. a right triangle and its right angle
        u1 = 0.45
        A1 = v(-1.3, -1.55); B1 = A1 + v(4 * u1, 0); C1 = A1 + v(0, 3 * u1)
        end = self.say(1)
        tri = self.draw_path([A1, B1, C1, A1], side=1, run_time=1.2)
        nodes = VGroup(node(A1, 0.06), node(B1, 0.06), node(C1, 0.06)).set_z_index(6)
        self.play(FadeIn(nodes, scale=2), run_time=0.2)
        self.until_word("corner", lead=0.2)
        mark = self.draw_path([A1 + v(0.24, 0), A1 + v(0.24, 0.24), A1 + v(0, 0.24)], side=-1, run_time=0.45, color=GOLD,
                              width=4)
        deg = self.mtex(r"90^\circ", A1 + v(0.62, 0.42), 0.8, GOLD)
        arc = Arc(radius=0.4, start_angle=0, angle=PI / 2, arc_center=A1, stroke_color=GOLD, stroke_width=3).set_z_index(6)
        self.sfx("drop", -6)
        self.play(Create(arc), FadeIn(deg, scale=2), self.bloom(A1, GOLD, 1.2, 0.5), run_time=0.35)
        self.until_word("That's", lead=0.1)
        w = self.pop("RIGHT ANGLE", A1 + v(1.3, 1.95), color=GOLD, size=40)
        self.play(rest(n, run_time=0.3, look=None))
        self.fill_lab(end)
        self.play(FadeOut(w), run_time=0.2)

        # ======== 2. the legs
        end = self.say(2)
        ta, tb, tc, th = tools
        self.play(tri[2].animate.set_color(A_COL), tri[0].animate.set_color(B_COL), run_time=0.3)
        w = self.pop("LEGS", A1 + v(-0.95, 1.95), color=GREEN, size=44)
        self.until_word("call", lead=0.4)
        self.drag(ta, A1 + v(-0.32, 1.5 * u1), side=-1, run_time=0.5)
        self.drag(tb, A1 + v(2 * u1, -0.3), side=1, run_time=0.5)
        self.play(rest(n, run_time=0.3))
        self.fill_lab(end)
        self.play(FadeOut(w), run_time=0.2)

        # ======== 3. the hypotenuse: the longest side, opposite the right angle
        end = self.say(3)
        opp = Arrow(A1 + v(0.15, 0.15), (B1 + C1) / 2 + v(-0.05, -0.05), buff=0.05, color=GOLD, stroke_width=4,
                    max_tip_length_to_length_ratio=0.2).set_z_index(6)
        self.sfx("zap", -8)
        self.play(GrowArrow(opp), tri[1].animate.set_color(C_COL).set_stroke(width=6), run_time=0.4)
        self.until_word("longest", lead=0.15)
        # compare: the long side is longer than each leg
        ghost = tri[1].copy().set_z_index(7)
        self.sfx("whoosh", -8)
        self.play(ghost.animate.rotate(-np.arctan2(C1[1] - B1[1], C1[0] - B1[0]) + PI).move_to(A1 + v(1.12, -0.45)),
                  run_time=0.55)
        w = self.pop("LONGEST SIDE", A1 + v(3.35, -0.05), color=C_COL, size=36)
        self.play(FadeOut(ghost), run_time=0.25)
        self.until_word("hypotenuse", lead=0.3)
        self.drag(th, (B1 + C1) / 2 + v(-0.22, -0.28), side=1, run_time=0.5)
        self.play(th.animate.rotate(np.arctan2(C1[1] - B1[1], C1[0] - B1[0]) + PI).scale(0.9), run_time=0.2)
        self.until_word("call", lead=0.3)
        self.drag(tc, (B1 + C1) / 2 + v(0.35, 0.38), side=1, run_time=0.5)
        self.play(FadeOut(opp), rest(n, run_time=0.3))
        self.fill_lab(end)
        self.play(FadeOut(w), run_time=0.2)

        # ======== 4. the theorem — but why?
        end = self.say(4)
        F = v(3.0, 0.95)
        formula = MathTex("a^2", "+", "b^2", "=", "c^2").scale(0.95).move_to(F).set_z_index(6)
        formula[0].set_color(A_COL); formula[2].set_color(B_COL); formula[4].set_color(C_COL)
        self.until_word("a", lead=0.15)
        self.write_finger(formula, side=1, run_time=1.6)
        self.play(rest(n, run_time=0.3, look=None))
        self.until_word("But", lead=0.15)
        q = Text("?", font_size=70, color=GOLD).move_to(v(1.4, 0.3)).set_z_index(6)
        self.sfx("pop", -4)
        self.play(FadeIn(q, scale=3), npose(n, run_time=0.4, handL=v(-0.65, 2.45), brows=-0.7, tilt=0.12,
                                             smile=0.0, look=None),
                  self.cam(5.0, (0, 1.5), speed=3), run_time=0.4)
        for k in range(4):
            self.play(npose(n, run_time=0.13, handL=v(-0.55 + 0.06 * (k % 2), 2.55)))
        self.until(end, pad=0.1)

        # ======== 5. squaring a side = building a square on it
        u = 0.33
        A = v(-0.6, -0.87); B = A + v(4 * u, 0); C = A + v(0, 3 * u)
        k_s = u / u1
        old = VGroup(tri, nodes, mark, arc, deg, ta, tb, tc, th)
        end = self.say(5)
        self.play(rest(n, run_time=0.35, brows=0.0, smile=0.4), FadeOut(q), self.cam(10.0, (0, 0.32), speed=3),
                  old.animate.scale(k_s, about_point=A1).shift(A - A1), FadeOut(VGroup(mark, arc, deg)), run_time=0.5)
        k_a, k_b, k_c = ValueTracker(0.001), ValueTracker(0.001), ValueTracker(0.001)
        nvec = v(3 * u, 4 * u)
        sq_a = always_redraw(lambda: glow_poly([A, C, C + v(-3 * u * k_a.get_value(), 0), A + v(-3 * u * k_a.get_value(), 0)],
                                               A_COL, fill_opacity=0.2).set_z_index(5.5))
        sq_b = always_redraw(lambda: glow_poly([A, B, B + v(0, -4 * u * k_b.get_value()), A + v(0, -4 * u * k_b.get_value())],
                                               B_COL, fill_opacity=0.2).set_z_index(5.5))
        sq_c = always_redraw(lambda: glow_poly([C, B, B + nvec * k_c.get_value(), C + nvec * k_c.get_value()],
                                               C_COL, fill_opacity=0.2).set_z_index(5.5))
        self.add(sq_a, sq_b, sq_c)
        handle = Dot(radius=0.07, color=WHITE_HOT).set_z_index(7)
        handle.move_to((A + C) / 2)
        self.add(handle)
        self.drag(handle, (A + C) / 2 + v(-3 * u, 0), side=-1, run_time=0.55,
                  follow=[(sq_a, lambda e: k_a.set_value(max(e, 0.001)))], lift=0.0)
        la = self.mtex("a^2", A + v(-1.5 * u, 1.5 * u), 0.7, A_COL)
        self.play(FadeIn(la, scale=1.8), run_time=0.2)
        self.until_word("area", lead=0.3)
        w = self.pop("AREA", A + v(-1.5 * u, 1.5 * u) + v(-0.6, 0.85), color=A_COL, size=36)
        handle.move_to((A + B) / 2)
        self.drag(handle, (A + B) / 2 + v(0, -2 * u), side=1, run_time=0.3,
                  follow=[(sq_b, lambda e: k_b.set_value(max(e * 0.5, 0.001)))], lift=0.0)
        self.sfx("swipe", -6)
        self.play(k_b.animate.set_value(1), handle.animate.move_to((A + B) / 2 + v(0, -4 * u)), run_time=0.3,
                  rate_func=rate_functions.ease_out_cubic)
        handle.move_to((B + C) / 2)
        self.drag(handle, (B + C) / 2 + nvec, side=1, run_time=0.5,
                  follow=[(sq_c, lambda e: k_c.set_value(max(e, 0.001)))], lift=0.0)
        self.remove(handle)
        areas = VGroup(la, self.mtex("b^2", A + v(2 * u, -2 * u), 0.7, B_COL),
                       self.mtex("c^2", (B + C) / 2 + nvec / 2, 0.85, C_COL))
        self.sfx("tick", -4)
        self.play(FadeIn(areas[1:], scale=1.8), FadeOut(w), rest(n, run_time=0.3), run_time=0.25)
        self.fill_lab(end)

        # ======== 6. big square with four triangles
        end = self.say(6)
        self.swipe_clear([old, areas, sq_a, sq_b, sq_c, formula])
        u2 = 0.5
        a_, b_ = 3 * u2, 4 * u2
        s = a_ + b_
        O = v(-s / 2 + 0.25, -2.15)
        P = lambda x, y: O + v(x, y)
        frame_sq = self.draw_path([P(0, 0), P(s, 0), P(s, s), P(0, s), P(0, 0)], side=1, run_time=1.0)
        side_lab = self.mtex("a+b", P(s / 2, 0) + v(0, -0.0) + v(0, 0.22), 0.6, LINE)
        brace_l = self.mtex("a+b", P(-0.45, s / 2), 0.6, LINE)
        self.play(FadeIn(brace_l, shift=RIGHT * 0.2), run_time=0.2)
        tri_tile = VGroup(RoundedRectangle(width=0.55, height=0.48, corner_radius=0.08, stroke_color=LINE, stroke_width=2,
                                           fill_color="#0D2533", fill_opacity=0.9),
                          Polygon(v(-0.16, -0.14), v(0.18, -0.14), v(-0.16, 0.12), stroke_color=LINE, stroke_width=2,
                                  fill_color=TRI_FILL, fill_opacity=1)).move_to(v(-3.6, 1.12)).set_z_index(6)
        copies = Text("×4", font_size=18, color=NEON).next_to(tri_tile, RIGHT, buff=0.1).set_z_index(6)
        self.sfx("pop", -8)
        self.play(FadeIn(tri_tile, shift=DOWN * 0.15), FadeIn(copies), run_time=0.2)
        arr1 = [[P(0, 0), P(a_, 0), P(0, b_)], [P(s, 0), P(s, a_), P(a_, 0)],
                [P(s, s), P(b_, s), P(s, a_)], [P(0, s), P(0, b_), P(b_, s)]]
        tris = VGroup()
        for k, pts in enumerate(arr1):
            t = glow_poly(pts, LINE, fill=TRI_FILL, fill_opacity=0.9, width=2.5).set_z_index(6)
            c = np.mean(pts, axis=0)
            mini = t.copy().scale(0.18).move_to(tri_tile.get_center())
            self.add(mini)
            self.drag(mini, c, side=-1 if c[0] < 0.3 else 1, run_time=0.4, lift=0.3)
            self.remove(mini)
            self.add(t)
            tris.add(t)
        self.play(FadeOut(tri_tile), FadeOut(copies), rest(n, run_time=0.3), run_time=0.3)
        self.fill_lab(end)

        # ======== 7. the gap is c squared
        end = self.say(7)
        mid = glow_poly([P(a_, 0), P(s, a_), P(b_, s), P(0, b_)], C_COL, fill_opacity=0.3).set_z_index(5.5)
        mid_lab = self.mtex("c^2", P(s / 2, s / 2), 1.15, C_COL)
        self.tap(P(s / 2, s / 2), side=1, sound="drop", extra=[FadeIn(mid), self.bloom(P(s / 2, s / 2), C_COL, 2.0, 0.5)])
        self.play(Write(mid_lab), npose(n, run_time=0.4, handR=v(1.4, 0.2), handL=v(-1.4, 0.2), smile=0.7,
                                        brows=0.5, look=None), run_time=0.45)
        gap1 = mid.copy()
        self.play(rest(n, run_time=0.3))
        self.fill_lab(end)

        # ======== 8. slide the triangles
        end = self.say(8)
        arr2 = [[P(a_, a_), P(a_, 0), P(s, a_)], [P(s, 0), P(s, a_), P(a_, 0)],
                [P(a_, a_), P(0, a_), P(a_, s)], [P(0, s), P(a_, s), P(0, a_)]]
        self.play(FadeOut(mid), FadeOut(mid_lab), run_time=0.15)
        for i, sd in ((0, -1), (2, 1), (3, -1)):
            src = np.mean(arr1[i], axis=0); dst = np.mean(arr2[i], axis=0)
            target = glow_poly(arr2[i], LINE, fill=TRI_FILL, fill_opacity=0.9, width=2.5).set_z_index(6)
            start_t = tris[i].copy()

            def morph(e, i=i, start_t=start_t, target=target):
                tris[i].become(VGroup(*[sp_.copy().interpolate(sp_, tp, e) for sp_, tp in zip(start_t, target)]))
            self.drag(tris[i], dst, side=sd, run_time=0.38, grab=src, lift=0.15, follow=[(tris[i], morph)])
            tris[i].become(target)
        self.play(rest(n, run_time=0.25))
        self.fill_lab(end)

        # ======== 9. the gap is now a squared and b squared
        end = self.say(9)
        ga = glow_poly([P(0, 0), P(a_, 0), P(a_, a_), P(0, a_)], A_COL, fill_opacity=0.3).set_z_index(5.5)
        gb = glow_poly([P(a_, a_), P(s, a_), P(s, s), P(a_, s)], B_COL, fill_opacity=0.3).set_z_index(5.5)
        la2 = self.mtex("a^2", P(a_ / 2, a_ / 2), 0.85, A_COL)
        lb2 = self.mtex("b^2", P(a_ + b_ / 2, a_ + b_ / 2), 1.05, B_COL)
        self.until_word("a", lead=0.35)
        self.tap(P(a_ / 2, a_ / 2), side=-1, sound="drop", extra=[FadeIn(ga), FadeIn(la2, scale=2)])
        self.tap(P(a_ + b_ / 2, a_ + b_ / 2), side=1, sound="drop", extra=[FadeIn(gb), FadeIn(lb2, scale=2)])
        self.play(rest(n, run_time=0.25))
        self.fill_lab(end)

        # ======== 10. same square, same triangles ... and the whole room lights up
        end = self.say(10)
        self.play(frame_sq.animate.set_color(GOLD), run_time=0.2)
        gold = self.draw_path([P(0, s), P(s, s), P(s, 0)], side=1, run_time=0.6, color=GOLD, width=5)
        self.until_word("Same", nth=1, lead=0.15)
        for i, sd in ((0, -1), (3, -1), (2, 1), (1, 1)):
            c = np.mean(arr2[i], axis=0)
            self.sfx("pop", -8)
            self.play(npose(n, run_time=0.14, **{self.hand_key(sd): c}, look=c, **{"touchR" if sd > 0 else "touchL": 1.0}),
                      tris[i][1].animate(rate_func=there_and_back, run_time=0.28).set_stroke(GOLD, width=6), run_time=0.2)
            self.play(npose(n, run_time=0.06, **{"touchR" if sd > 0 else "touchL": 0.0}))
        self.until_word("So", lead=0.1)
        self.play(rest(n, run_time=0.25))
        self.play(npose(n, run_time=0.3, handR=v(0.18, 1.8), handL=v(-0.1, 0.95), tilt=0.12, brows=-0.4, smile=0.2))
        self.sfx("riser", -4, at=self.at("a", 0) - 2.6)
        self.until_word("a", lead=0.25)
        # BOOM: arms flung wide, the hologram bursts out and fills the room
        orbs = RoomOrbs(PANEL_C, n=120, clock=self.now)
        self.add(orbs)
        big = MathTex("a^2", "+", "b^2", "=", "c^2").scale(1.9).move_to(v(0, 3.25)).set_z_index(12)
        big[0].set_color(A_COL); big[2].set_color(B_COL); big[4].set_color(C_COL)
        bigg = glow_tex(big, GOLD, 16, 0.3)
        self.sfx("boom", -2)
        self.sfx("chime", -6)
        self.burst(PANEL_C, color=NEON, n=50, speed=6, life=1.2, gravity=0.3, width=3)
        content = VGroup(tris, ga, gb, la2, lb2, frame_sq, gold, brace_l)
        self.play(orbs.spread.animate.set_value(1), orbs.alpha.animate.set_value(1),
                  npose(n, run_time=0.5, handL=v(-2.2, 2.3), handR=v(2.2, 2.3), smile=1.0, brows=0.9, look=v(0, 4),
                        tilt=0.0, rate=rate_functions.ease_out_back),
                  panel.animate.set_opacity(0.15), cone.animate.set_opacity(0.0), content.animate.set_opacity(0.12),
                  self.flash(NEON, 0.7, 0.8), self.shake(0.2, 0.6), self.cam(12.5, (0, 0.6), speed=2.5),
                  FadeIn(bigg, scale=0.4), run_time=1.3)
        self.play(npose(n, run_time=0.9, look=v(-5, 3.5), tilt=0.1, px=-0.15), self.cam(11.4, (-0.4, 0.8), speed=0.8))
        self.play(npose(n, run_time=0.9, look=v(5, 3.0), tilt=-0.1, px=0.15), self.cam(11.0, (0.4, 0.7), speed=0.8))
        self.until(end + 0.4, pad=0)
        # it all collapses back into the screen
        self.sfx("swipe", -4)
        self.play(orbs.spread.animate.set_value(0), orbs.alpha.animate.set_value(0), panel.animate.set_opacity(1),
                  FadeIn(cone), FadeOut(bigg), rest(n, run_time=0.6, smile=0.5, look=None), self.cam(10.0, (0, 0.32), speed=3),
                  run_time=0.7, rate_func=rate_functions.ease_in_cubic)
        self.remove(orbs)
        panel[1].set_fill(opacity=0.66)
        panel[0].set_fill(opacity=0)
        self.remove(content)

        # ======== 11. worked example: legs 6 and 8
        end = self.say(11)
        w = self.pop("LET'S USE IT", v(0, 1.95), color=GREEN, size=44)
        g = 0.25
        T0 = v(-3.3, -1.75); T1 = T0 + v(8 * g, 0); T2 = T0 + v(0, 6 * g)
        ex = self.draw_path([T1, T0, T2, T1], side=-1, run_time=0.8)
        ex[0].set_color(B_COL); ex[1].set_color(A_COL); ex[2].set_color(C_COL)
        self.play(FadeOut(w), run_time=0.15)
        self.until_word("six", lead=0.2)
        l6 = self.mtex("6", T0 + v(-0.25, 3 * g), 0.85, A_COL)
        self.sfx("tick", -4); self.play(FadeIn(l6, scale=2), run_time=0.15)
        self.until_word("eight", lead=0.2)
        l8 = self.mtex("8", T0 + v(4 * g, -0.28), 0.85, B_COL)
        self.sfx("tick", -4); self.play(FadeIn(l8, scale=2), run_time=0.15)
        lq = self.mtex("c", T0 + v(4 * g + 0.25, 3 * g + 0.2), 0.85, C_COL)
        self.play(FadeIn(lq, scale=2), run_time=0.15)
        X = 0.0
        self.until_word("Six", nth=1, lead=0.2)
        s1 = self.step([r"6^2", r"=", r"36"], v(X, 1.0), run_time=0.8)
        s1[0].set_color(A_COL)
        self.until_word("Eight", nth=1, lead=0.2)
        s2 = self.step([r"8^2", r"=", r"64"], v(X, 0.35), run_time=0.8)
        s2[0].set_color(B_COL)
        self.until_word("Add", lead=0.2)
        s3 = self.step([r"36 + 64", r"=", r"100"], v(X, -0.3), run_time=1.0)
        self.until_word("square", lead=0.25)
        s4 = self.step([r"\sqrt{100}", r"=", r"10"], v(X, -1.0), run_time=0.9, color=C_COL)
        self.until_word("So", lead=0.2)
        ans = self.tile("10", C_COL, s4[2].get_center() + v(0.5, 0), scale=0.85)
        self.add(ans)
        self.drag(ans, lq.get_center(), side=-1, run_time=0.5)
        self.remove(lq)
        self.sfx("correct", -4)
        w = self.pop("c = 10 ✓", v(2.6, 1.95), color=GREEN, size=42)
        self.fill_lab(end)

        # ======== 12. backwards: c = 13, a = 5, find b
        end = self.say(12)
        self.swipe_clear([ex, l6, l8, ans, s1, s2, s3, s4, w])
        w = self.pop("BACKWARDS", v(0, 1.95), color=NEON, size=44)
        g = 0.155
        T0 = v(-3.35, -1.5); T1 = T0 + v(12 * g, 0); T2 = T0 + v(0, 5 * g)
        ex = self.draw_path([T1, T0, T2, T1], side=-1, run_time=0.7)
        ex[0].set_color(B_COL); ex[1].set_color(A_COL); ex[2].set_color(C_COL)
        self.play(FadeOut(w), run_time=0.15)
        lc = self.mtex("13", (T1 + T2) / 2 + v(0.25, 0.3), 0.8, C_COL)
        la = self.mtex("5", T0 + v(-0.25, 2.5 * g), 0.8, A_COL)
        lb = self.mtex("b = ?", T0 + v(6 * g, -0.3), 0.75, B_COL)
        self.until_word("thirteen", lead=0.2)
        self.sfx("tick", -4); self.play(FadeIn(lc, scale=2), run_time=0.15)
        self.until_word("five", lead=0.2)
        self.sfx("tick", -4); self.play(FadeIn(la, scale=2), FadeIn(lb, scale=2), run_time=0.15)
        X = -0.2
        self.until_word("then", lead=0.2)
        s1 = self.step([r"b^2", r"=", r"c^2 - a^2"], v(X, 1.0), run_time=0.9)
        s1[0].set_color(B_COL)
        self.until_word("hundred", lead=0.6)
        s2 = self.step([r"b^2", r"=", r"169 - 25"], v(X, 0.35), run_time=0.9)
        s2[0].set_color(B_COL)
        self.until_word("That's", lead=0.2)
        s3 = self.step([r"b^2", r"=", r"144"], v(X, -0.3), run_time=0.7)
        s3[0].set_color(B_COL)
        self.until_word("So", lead=0.2)
        s4 = self.step([r"b", r"=", r"\sqrt{144} = 12"], v(X, -1.0), run_time=0.9, color=B_COL)
        ans = self.tile("12", B_COL, s4.get_right() + v(0.4, 0), scale=0.85)
        self.add(ans)
        self.drag(ans, lb.get_center(), side=-1, run_time=0.5)
        self.remove(lb)
        self.sfx("correct", -4)
        w = self.pop("b = 12 ✓", v(2.9, 1.95), color=GREEN, size=42)
        self.fill_lab(end)

        # ======== 13. builders: the 3-4-5 corner check
        end = self.say(13)
        self.swipe_clear([ex, lc, la, ans, s1, s2, s3, s4, w])
        w = self.pop("REAL LIFE", v(0, 1.95), color=GOLD, size=44)
        m = 0.55
        K = v(-1.9, -1.75)
        walls = VGroup(Rectangle(width=0.22, height=2.9, stroke_color=LINE, stroke_width=2, fill_color="#3B4A5E",
                                 fill_opacity=0.9).move_to(K + v(-0.11, 1.45 - 0.11)),
                       Rectangle(width=3.6, height=0.22, stroke_color=LINE, stroke_width=2, fill_color="#3B4A5E",
                                 fill_opacity=0.9).move_to(K + v(1.8 - 0.11, -0.11))).set_z_index(5.6)
        bricks = VGroup(*[Line(K + v(-0.22, y), K + v(0, y), stroke_color="#5A6B80", stroke_width=1) for y in np.arange(0.1, 2.7, 0.18)],
                        *[Line(K + v(x, -0.22), K + v(x, 0), stroke_color="#5A6B80", stroke_width=1) for x in np.arange(0.1, 3.4, 0.25)]
                        ).set_z_index(5.7)
        self.play(FadeIn(walls, shift=UP * 0.2), FadeIn(bricks), FadeOut(w), run_time=0.35)
        self.until_word("three", lead=0.25)
        t3 = self.draw_path([K + v(0.05, 0.05), K + v(0.05, 0.05 + 3 * m)], side=-1, run_time=0.6, color=GOLD, width=5)
        l3 = self.mtex(r"3\,\text{m}", K + v(0.42, 1.5 * m + 0.05), 0.7, GOLD)
        self.play(FadeIn(l3, scale=2), run_time=0.15)
        self.until_word("four", lead=0.25)
        t4 = self.draw_path([K + v(0.05, 0.05), K + v(0.05 + 4 * m, 0.05)], side=1, run_time=0.6, color=GOLD, width=5)
        l4 = self.mtex(r"4\,\text{m}", K + v(2 * m, 0.35), 0.7, GOLD)
        self.play(FadeIn(l4, scale=2), run_time=0.15)
        self.until_word("diagonal", lead=0.25)
        t5 = self.draw_path([K + v(0.05, 0.05 + 3 * m), K + v(0.05 + 4 * m, 0.05)], side=1, run_time=0.7, color=GREEN,
                            width=5)
        l5 = self.mtex(r"5\,\text{m}", K + v(2 * m + 0.35, 1.5 * m + 0.35), 0.8, GREEN)
        self.play(FadeIn(l5, scale=2), run_time=0.15)
        self.until_word("corner", lead=0.2)
        sqm = VMobject(stroke_color=GREEN, stroke_width=4).set_points_as_corners(
            [K + v(0.32, 0.05), K + v(0.32, 0.32), K + v(0.05, 0.32)]).set_z_index(6)
        self.sfx("correct", -3)
        self.play(Create(sqm), self.bloom(K + v(0.2, 0.2), GREEN, 1.6, 0.5), run_time=0.3)
        w = self.pop("PERFECT 90° ✓", v(2.5, 0.4), color=GREEN, size=40)
        self.fill_lab(end)

        # ======== 14. two warnings
        end = self.say(14)
        self.swipe_clear([walls, bricks, t3, t4, t5, l3, l4, l5, sqm, w])
        warn = VGroup(Triangle(color=RED, fill_color=RED, fill_opacity=0.25, stroke_width=4).scale(0.32),
                      Text("!", font_size=30, weight=BOLD, color=RED).shift(DOWN * 0.05))
        warn_t = Text("WARNING", font="Poppins", weight=BOLD, font_size=40, color=RED)
        wg = VGroup(warn, warn_t).arrange(RIGHT, buff=0.2).move_to(v(0, 1.95)).set_z_index(12)
        self.sfx("buzz", -6)
        self.play(FadeIn(wg, scale=0.4), self.flash(RED, 0.25, 0.4), run_time=0.3, rate_func=rate_functions.ease_out_back)
        # 1: only right triangles
        Q = v(-3.5, -1.6)
        obt = glow_poly([Q, Q + v(2.2, 0), Q + v(-0.5, 1.3)], LINE, fill=TRI_FILL, fill_opacity=0.5).set_z_index(6)
        Rt = v(0.9, -1.6)
        rt = glow_poly([Rt, Rt + v(2.2, 0), Rt + v(0, 1.65)], LINE, fill=TRI_FILL, fill_opacity=0.5).set_z_index(6)
        self.until_word("only", lead=0.3)
        self.play(FadeIn(obt, shift=UP * 0.2), FadeIn(rt, shift=UP * 0.2), run_time=0.3)
        cross = VGroup(Line(v(-0.4, -0.4), v(0.4, 0.4)), Line(v(-0.4, 0.4), v(0.4, -0.4))).set_stroke(RED, 9)\
            .move_to(Q + v(0.7, 0.45)).set_z_index(7)
        tick = VMobject(stroke_color=GREEN, stroke_width=9).set_points_as_corners(
            [v(-0.3, 0), v(-0.08, -0.25), v(0.35, 0.3)]).move_to(Rt + v(0.7, 0.55)).set_z_index(7)
        self.sfx("buzz", -8)
        self.tap(Q + v(0.7, 0.45), side=-1, sound="tick", extra=[Create(cross)])
        neq = self.mtex(r"a^2 + b^2 \neq c^2", Q + v(0.85, -0.38), 0.6, RED)
        self.play(FadeIn(neq), run_time=0.2)
        self.sfx("correct", -6)
        self.tap(Rt + v(0.7, 0.55), side=1, sound="tick", extra=[Create(tick)])
        # 2: c is the longest side, opposite the right angle
        self.until_word("c", lead=0.25)
        self.play(rt[1].animate.set_stroke(LINE), run_time=0.1)
        hyp = glow_line(Rt + v(0, 1.65), Rt + v(2.2, 0), C_COL).set_z_index(7)
        lcw = self.mtex(r"c", Rt + v(1.3, 1.1), 0.9, C_COL)
        sqr = VMobject(stroke_color=GOLD, stroke_width=3).set_points_as_corners(
            [Rt + v(0.22, 0), Rt + v(0.22, 0.22), Rt + v(0, 0.22)]).set_z_index(7)
        arr = Arrow(Rt + v(0.2, 0.2), Rt + v(0.95, 0.75), buff=0, color=GOLD, stroke_width=4,
                    max_tip_length_to_length_ratio=0.25).set_z_index(7)
        self.sfx("zap", -8)
        self.play(Create(hyp), FadeIn(lcw, scale=2), Create(sqr), GrowArrow(arr), run_time=0.5)
        note = Text("longest side,\nopposite 90°", font_size=20, color=C_COL, line_spacing=0.8).move_to(Rt + v(3.0, 1.0)).set_z_index(6)
        self.play(FadeIn(note, shift=LEFT * 0.2), run_time=0.25)
        self.play(rest(n, run_time=0.3))
        self.fill_lab(end)

        # ======== 15. your turn
        end = self.say(15)
        self.swipe_clear([wg, obt, rt, cross, tick, neq, hyp, lcw, sqr, arr, note])
        yt = Text("YOUR TURN!", font="Poppins", weight=BOLD, font_size=60, color=GOLD)
        ytg = glow_tex(yt, GOLD, 14, 0.35).move_to(v(0, 1.95)).set_z_index(12)
        self.sfx("boom", -8)
        self.play(FadeIn(ytg, scale=0.3), self.flash(GOLD, 0.25, 0.4), self.shake(0.12, 0.35),
                  npose(n, run_time=0.35, handR=v(0.45, 0.55), dip=0.3, brows=0.8, smile=0.8, look=None,
                        touchR=1.0), run_time=0.35, rate_func=rate_functions.ease_out_back)
        g = 0.13
        T0 = v(-2.6, -1.85); T1 = T0 + v(12 * g, 0); T2 = T0 + v(0, 9 * g)
        qt = VGroup(glow_line(T0, T1, B_COL), glow_line(T0, T2, A_COL), glow_line(T2, T1, C_COL)).set_z_index(6)
        n9 = self.mtex("9", T0 + v(-0.25, 4.5 * g), 0.9, A_COL)
        n12 = self.mtex("12", T0 + v(6 * g, -0.3), 0.9, B_COL)
        qm = Text("?", font="Poppins", weight=BOLD, font_size=56, color=GOLD).move_to((T1 + T2) / 2 + v(0.35, 0.35)).set_z_index(6)
        self.until_word("legs", lead=0.2)
        self.play(Create(qt), run_time=0.4)
        self.sfx("tick", -4)
        self.play(FadeIn(n9, scale=2), FadeIn(n12, scale=2), rest(n, run_time=0.3), run_time=0.3)
        self.until_word("What's", lead=0.15)
        self.sfx("pop", -4)
        self.play(FadeIn(qm, scale=3), self.bloom(qm.get_center(), GOLD, 1.5, 0.5), run_time=0.3)
        self.play(qm.animate(rate_func=there_and_back).scale(1.3), run_time=0.5)
        self.until_word("Drop", lead=0.15)
        cm = Text("COMMENT YOUR ANSWER", font="Poppins", weight=BOLD, font_size=34, color=GREEN)
        arrow = Text("↓", font_size=40, color=GREEN)
        cmg = VGroup(glow_tex(cm, GREEN, 10, 0.3), arrow).arrange(RIGHT, buff=0.2).move_to(v(1.9, -0.6)).set_z_index(12)
        self.sfx("pop", -4)
        self.play(FadeIn(cmg, scale=0.4), npose(n, run_time=0.35, handR=v(0.5, 0.6), touchR=1.0, dip=0.35, look=None),
                  run_time=0.35, rate_func=rate_functions.ease_out_back)
        for k in range(2):
            self.play(qm.animate(rate_func=there_and_back).scale(1.25), npose(n, run_time=0.4, handR=v(0.55, 0.7 - 0.12 * (k % 2))),
                      run_time=0.4)
        self.until(end + 0.3, pad=0)

        # ======== OUTRO: wave, pinch it shut, sign off
        self.play(rest(n, run_time=0.3, look=None, smile=0.9))
        self.play(npose(n, run_time=0.25, handR=v(1.1, 2.3)))
        for k in range(2):
            self.play(npose(n, run_time=0.2, handR=v(1.45, 2.4)))
            self.play(npose(n, run_time=0.2, handR=v(1.05, 2.3)))
        everything = VGroup(ytg, qt, n9, n12, qm, cmg)
        self.play(npose(n, run_time=0.3, handL=PANEL_C + v(-2.0, 0.6), handR=PANEL_C + v(2.0, 0.6), touchL=1.0,
                        touchR=1.0, look=PANEL_C, px=0.0, dip=0.0))
        self.sfx("swipe", -2)
        self.play(npose(n, run_time=0.35, handL=PANEL_C + v(-0.12, 0.6), handR=PANEL_C + v(0.12, 0.6)),
                  everything.animate.scale(0.02).move_to(PANEL_C), panel.animate.stretch_to_fit_width(0.3), run_time=0.35)
        self.sfx("drop", -4)
        self.play(panel.animate.stretch_to_fit_height(0.02), FadeOut(cone), ring.animate.set_fill(opacity=0.0),
                  self.bloom(PANEL_C, NEON, 1.2, 0.4), run_time=0.25)
        self.remove(everything, panel)
        bye = glow_tex(Text("CMS Academy", font_size=34, color=GOLD), GOLD, 8).move_to(v(0, -3.1)).set_z_index(9)
        follow = Text("Follow for more maths ✦", font_size=22, color=NEON).move_to(v(0, -3.6)).set_z_index(9)
        self.play(rest(n, run_time=0.4, smile=0.9, look=None), FadeIn(bye, shift=UP * 0.2), FadeIn(follow),
                  self.cam(11.0, (0, -0.4), speed=2), run_time=0.5)
        self.play(npose(n, run_time=0.3, tilt=0.1, brows=0.5))
        self.wait(1.4)
        json.dump(self.lines_said, open(os.path.join(self.VO_DIR, "said.json"), "w"))
