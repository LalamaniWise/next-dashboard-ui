"""Cinematic effects for the explainers: sparks, gathering light, shockwaves,
screen flashes, camera shake, light beams, energy waves and a floating
cloud of formulas. Used as a mixin on a MovingCameraScene."""
import numpy as np
from manim import *

GLOW = "#9FD4FF"
GOLD = "#FFCD03"
WHITE_HOT = "#FFF6D8"
rng = np.random.default_rng(21)


def v(x, y):
    return np.array([x, y, 0.0])


class FX:
    # ------------------------------------------------------------ particles
    def _particles(self, n, upd, width, color, z=15):
        g = VGroup(*[Line(ORIGIN, RIGHT * 1e-3, stroke_width=width, color=color) for _ in range(n)])
        g.set_z_index(z)
        g.done = False

        def wrap(m, dt):
            if not m.done:
                upd(m, dt)
        g.add_updater(wrap)
        self.add(g)
        self._fx_items = getattr(self, "_fx_items", []) + [g]
        return g

    def clean_fx(self):
        keep = []
        for g in getattr(self, "_fx_items", []):
            if g.done:
                g.clear_updaters(); self.remove(g)
            else:
                keep.append(g)
        self._fx_items = keep

    def burst(self, pos, color=GOLD, n=26, speed=3.2, life=0.75, gravity=3.0, width=3, up=0.0):
        """Sparks flying out from pos."""
        pos = np.array(pos, dtype=float)
        ang = rng.uniform(0, 2 * np.pi, n)
        sp = speed * rng.uniform(0.25, 1.0, n)
        P = np.tile(pos, (n, 1))
        V = np.stack([np.cos(ang) * sp, np.sin(ang) * sp + up, np.zeros(n)], 1)
        age = [0.0]

        def upd(m, dt):
            age[0] += dt
            a = age[0] / life
            if a >= 1:
                m.set_stroke(opacity=0); m.done = True; return
            V[:, 1] -= gravity * dt
            P[:] += V * dt
            V[:] *= 0.95
            for i, l in enumerate(m):
                l.set_points_as_corners([P[i], P[i] - V[i] * 0.045 + 1e-4])
                l.set_stroke(opacity=(1 - a) ** 1.3)
        return self._particles(n, upd, width, color)

    def gather(self, pos_fn, color=GLOW, n=34, radius=1.4, life=0.9, width=2.5):
        """Specks of light drawn in towards a point (pos_fn() is read each frame)."""
        ang = rng.uniform(0, 2 * np.pi, n)
        r0 = radius * rng.uniform(0.6, 1.0, n)
        delay = rng.uniform(0, 0.35, n)
        age = [0.0]

        def upd(m, dt):
            age[0] += dt
            if age[0] >= life + 0.35:
                m.set_stroke(opacity=0); m.done = True; return
            c = pos_fn()
            for i, l in enumerate(m):
                a = np.clip((age[0] - delay[i]) / life, 0, 1)
                e = a ** 2
                r = r0[i] * (1 - e)
                p = c + v(np.cos(ang[i] + e * 1.5) * r, np.sin(ang[i] + e * 1.5) * r)
                tail = c + v(np.cos(ang[i] + e * 1.5) * (r + 0.12), np.sin(ang[i] + e * 1.5) * (r + 0.12))
                l.set_points_as_corners([tail, p + 1e-4])
                l.set_stroke(opacity=(np.sin(np.pi * a)) * 0.9 if a > 0 else 0)
        return self._particles(n, upd, width, color)

    def ring(self, pos, color=GLOW, r=1.6, t=0.55, width=7):
        pos = np.array(pos, dtype=float)
        c = Circle(radius=0.05, color=color, stroke_width=width).move_to(pos).set_z_index(14)

        def f(m, a):
            e = rate_functions.ease_out_cubic(a)
            m.become(Circle(radius=0.05 + r * e, color=color, stroke_width=max(width * (1 - a), 0.5),
                            stroke_opacity=(1 - a) ** 1.2).move_to(pos).set_z_index(14))
        return UpdateFromAlphaFunc(c, f, run_time=t, remover=True, rate_func=linear)

    # ------------------------------------------------------------ screen
    def setup_flash(self):
        fw, fh = self.camera.frame.width, self.camera.frame.height
        poly = Polygon(v(-1, -1), v(1, -1), v(1, 1), v(-1, 1), stroke_width=0, fill_color=WHITE, fill_opacity=1)
        poly.stretch_to_fit_width(fw * 1.3).stretch_to_fit_height(fh * 1.3)
        self._flash_poly = poly
        self._flash_a, = self.pin(poly, (0, 0))
        poly.set_z_index(25)

    def flash(self, color=WHITE_HOT, peak=0.85, t=0.6):
        self._flash_poly.set_fill(color)
        tr = self._flash_a

        def f(m, a):
            tr.set_value(peak * (a / 0.08 if a < 0.08 else (1 - (a - 0.08) / 0.92) ** 2))
        return UpdateFromAlphaFunc(ValueTracker(0), f, run_time=t, rate_func=linear)

    def shake(self, amt=0.12, t=0.4):
        prev = [np.zeros(3)]
        fr = self.camera.frame

        def f(m, a):
            k = amt * (1 - a) ** 2 * fr.width / 10
            off = v(rng.uniform(-1, 1) * k, rng.uniform(-1, 1) * k) if a < 1 else np.zeros(3)
            fr.shift(off - prev[0]); prev[0] = off
        return UpdateFromAlphaFunc(ValueTracker(0), f, run_time=t, rate_func=linear)

    # ------------------------------------------------------------ light
    def beam(self, src_fn, tgt_fn, color=GOLD, spread=0.45):
        """A cone of light from a hand to a target; fade it with the returned tracker."""
        op = ValueTracker(0)

        def make():
            s, t = src_fn(), tgt_fn()
            d = t - s
            L = max(np.linalg.norm(d), 1e-3)
            n = v(-d[1], d[0]) / L
            o = op.get_value()
            return VGroup(
                Polygon(s, t + n * spread / 2, t - n * spread / 2, stroke_width=0,
                        fill_color=color, fill_opacity=0.16 * o),
                Line(s, t, color=color, stroke_width=18, stroke_opacity=0.12 * o),
                Line(s, t, color=WHITE_HOT, stroke_width=3.5, stroke_opacity=0.85 * o),
                Dot(s, radius=0.07, color=WHITE_HOT, fill_opacity=o),
                Dot(s, radius=0.17, color=color, fill_opacity=0.3 * o),
            ).set_z_index(9)
        m = always_redraw(make)
        self.add(m)
        return m, op

    def orb_throw(self, src, dst, color=GOLD, t=0.45, height=0.8):
        """A glowing ball flying in an arc from src to dst."""
        src, dst = np.array(src, dtype=float), np.array(dst, dtype=float)
        orb = VGroup(Dot(radius=0.2, color=color, fill_opacity=0.25), Dot(radius=0.09, color=WHITE_HOT))
        orb.move_to(src).set_z_index(13)

        def f(m, a):
            m.move_to(src + (dst - src) * a + v(0, 4 * height * a * (1 - a)))
        return UpdateFromAlphaFunc(orb, f, run_time=t, rate_func=rate_functions.ease_in_sine, remover=True)

    # ------------------------------------------------------------ backdrops
    def aurora(self, y0, x0, x1, color="#2E7BFF", n=7):
        g = VGroup(*[VMobject(stroke_color=color, stroke_width=2.2) for _ in range(n)])
        strength = ValueTracker(0)
        xs = np.linspace(x0, x1, 70)
        mid, half = (x0 + x1) / 2, (x1 - x0) / 2
        envl = np.clip(1 - ((xs - mid) / half) ** 2, 0, 1) ** 0.7

        def upd(m):
            t = self.renderer.time
            k = strength.get_value()
            for i, c in enumerate(m):
                amp = 0.25 + 0.32 * i
                ys = y0 + envl * amp * (0.6 + 0.4 * np.sin(xs * (1.1 + 0.15 * i) - t * (1.3 + 0.2 * i) + i)) \
                    + 0.06 * np.sin(xs * 4 + t * 3 + i)
                c.set_points_smoothly([v(x, y) for x, y in zip(xs, ys)])
                c.set_stroke(opacity=k * (0.55 - 0.06 * i))
        g.add_updater(upd)
        upd(g)
        self.add(g)
        return g, strength

    def math_cloud(self, center, w, h, n=24):
        texts = [r"A=\tfrac12 bh", r"x^2", r"\sin\theta", r"c^2=a^2+b^2-2ab\cos C", r"\sqrt{a^2+b^2}",
                 r"\pi r^2", r"y=mx+c", r"x=\frac{-b\pm\sqrt{b^2-4ac}}{2a}", r"\tan\theta=\frac{o}{a}",
                 r"3^2+4^2", r"90^\circ", r"(a+b)^2", r"2ab", r"\cos^2\theta+\sin^2\theta=1",
                 r"\tfrac12 ab", r"a^2", r"b^2", r"c^2", r"?", r"?", r"\Delta ABC", r"a:b", r"\sqrt{2}", r"5^2"]
        center = np.array(center, dtype=float)
        mobs, base, vel = [], [], []
        for i in range(n):
            m = MathTex(texts[i % len(texts)], color="#DDE6F0").scale(rng.uniform(0.35, 0.75))
            m.move_to(center + v(rng.uniform(-w / 2, w / 2), rng.uniform(-h / 2, h / 2)))
            m.rotate(rng.uniform(-0.25, 0.25))
            mobs.append(m); base.append(rng.uniform(0.18, 0.5)); vel.append(v(rng.uniform(-0.12, 0.12), rng.uniform(-0.05, 0.1)))
        g = VGroup(*mobs).set_z_index(1)
        op = ValueTracker(0)

        def upd(m, dt):
            for k, x in enumerate(m):
                x.shift(vel[k] * dt)
                x.set_opacity(op.get_value() * base[k])
        g.add_updater(upd)
        upd(g, 0)
        self.add(g)
        return g, op


def glow_tex(m, color=GOLD, width=10, opacity=0.28):
    halo = m.copy().set_stroke(color, width=width, opacity=opacity).set_fill(opacity=0)
    return VGroup(halo, m)
