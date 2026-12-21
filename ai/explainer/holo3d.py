"""3D holograms that rise out of the desk projector, like the Iron Man lab.

A Holo3D is a glowing see-through 3D model (a box, prism, cylinder, cone,
pyramid, sphere, molecule or DNA helix). It turns slowly in the air, faces
and edges can light up, labels stick to points on it as it turns, and its
sizes can be animated (say, a prism growing up out of its base).

Use it in an episode through the Holo3DLessons methods, mixed into Episode:

    h = self.holo_in(box, w=2, d=1.2, h=1)        # rises out of the projector
    self.holo_face(h, "base", GOLD)               # light up the base
    self.holo_label(h, (1, -0.5, 0), "4 cm")      # label that follows a 3D point
    self.holo_set(h, h=2.5)                       # animate a size (here the height h)
    self.holo_spin(h, turns=0.5)                  # he grabs it and spins it
    self.holo_out(h)                              # back into the projector

Everything is drawn by projecting the model's corners with perspective, and
sorting faces and lines back to front each frame. Models are small, so
this stays quick.
"""
import numpy as np
from manim import *
from fx import GOLD, WHITE_HOT
from nerd_rig import npose, rest, v, NEON
from lab import PANEL_C, PANEL_H

DEEP = "#1B8FD1"
EMIT_Y = PANEL_C[1] - PANEL_H / 2 + 0.06      # the light comes up from the panel's bottom edge


# ---------------------------------------------------------------- models
class Mesh:
    """Corners (x, y up, z towards you), edges, faces and optional atoms.
    faces / edges can be named, e.g. faces={"base": 0}. Smooth edges are
    only drawn where they form the outline (cylinder and cone sides)."""

    def __init__(self, verts, edges=(), faces=(), face_names=None, edge_names=None, smooth=(), atoms=(),
                 bonds=(), outline_faces=None):
        self.verts = np.array(verts, dtype=float).reshape(-1, 3)
        self.edges = list(edges)
        self.faces = [list(f) for f in faces]
        self.face_names = face_names or {}
        self.edge_names = edge_names or {}
        self.smooth = set(smooth)          # edge indices drawn only on the outline
        self.atoms = list(atoms)           # (xyz, radius, colour)
        self.bonds = list(bonds)           # (atom i, atom j, colour)
        self.outline_faces = outline_faces or {}   # smooth edge -> (face a, face b)


def box(w=2.0, d=1.2, h=1.0):
    """Cuboid standing on its base. Named faces: base, top, front, back, left, right.
    Named edges: width, depth, height (one of each)."""
    x, z, y0, y1 = w / 2, d / 2, -h / 2, h / 2
    V = [(-x, y0, -z), (x, y0, -z), (x, y0, z), (-x, y0, z), (-x, y1, -z), (x, y1, -z), (x, y1, z), (-x, y1, z)]
    E = [(0, 1), (1, 2), (2, 3), (3, 0), (4, 5), (5, 6), (6, 7), (7, 4), (0, 4), (1, 5), (2, 6), (3, 7)]
    F = [[0, 1, 2, 3], [4, 5, 6, 7], [3, 2, 6, 7], [0, 1, 5, 4], [0, 3, 7, 4], [1, 2, 6, 5]]
    return Mesh(V, E, F, dict(base=0, top=1, front=2, back=3, left=4, right=5),
                dict(width=2, depth=1, height=10))


def cube(s=1.4):
    return box(s, s, s)


def prism(base=((-1, -0.6), (1, -0.6), (-1, 0.7)), h=1.2):
    """Right prism: the polygon `base` (x, z points) slid straight up by h.
    Named faces: base, top. Named edges: height (the first upright edge)."""
    n = len(base)
    V = [(x, -h / 2, z) for x, z in base] + [(x, h / 2, z) for x, z in base]
    E = [(i, (i + 1) % n) for i in range(n)] + [(n + i, n + (i + 1) % n) for i in range(n)] + [(i, n + i) for i in range(n)]
    F = [list(range(n)), list(range(n, 2 * n))] + [[i, (i + 1) % n, n + (i + 1) % n, n + i] for i in range(n)]
    return Mesh(V, E, F, dict(base=0, top=1), dict(height=2 * n))


def cylinder(r=0.8, h=1.6, n=32):
    """Named faces: base, top. Named edges: height (an outline edge on the right), radius is a line you
    add with holo_line."""
    t = np.linspace(0, 2 * np.pi, n, endpoint=False)
    V = [(r * np.cos(a), -h / 2, r * np.sin(a)) for a in t] + [(r * np.cos(a), h / 2, r * np.sin(a)) for a in t]
    E = [(i, (i + 1) % n) for i in range(n)] + [(n + i, n + (i + 1) % n) for i in range(n)] + [(i, n + i) for i in range(n)]
    F = [list(range(n)), list(range(n, 2 * n))] + [[i, (i + 1) % n, n + (i + 1) % n, n + i] for i in range(n)]
    smooth = set(range(2 * n, 3 * n))
    outline = {2 * n + i: (2 + (i - 1) % n, 2 + i) for i in range(n)}
    return Mesh(V, E, F, dict(base=0, top=1), dict(height=2 * n), smooth=smooth, outline_faces=outline)


def cone(r=0.8, h=1.6, n=32):
    t = np.linspace(0, 2 * np.pi, n, endpoint=False)
    V = [(r * np.cos(a), -h / 2, r * np.sin(a)) for a in t] + [(0, h / 2, 0)]
    E = [(i, (i + 1) % n) for i in range(n)] + [(i, n) for i in range(n)]
    F = [list(range(n))] + [[i, (i + 1) % n, n] for i in range(n)]
    smooth = set(range(n, 2 * n))
    outline = {n + i: (1 + (i - 1) % n, 1 + i) for i in range(n)}
    return Mesh(V, E, F, dict(base=0), smooth=smooth, outline_faces=outline)


def pyramid(w=1.6, h=1.5):
    x = w / 2
    V = [(-x, -h / 2, -x), (x, -h / 2, -x), (x, -h / 2, x), (-x, -h / 2, x), (0, h / 2, 0)]
    E = [(0, 1), (1, 2), (2, 3), (3, 0), (0, 4), (1, 4), (2, 4), (3, 4)]
    F = [[0, 1, 2, 3], [0, 1, 4], [1, 2, 4], [2, 3, 4], [3, 0, 4]]
    return Mesh(V, E, F, dict(base=0), dict(height=None))


def sphere(r=1.0, lat=7, lon=12):
    """Wireframe globe (lines of latitude and longitude)."""
    V, E = [], []
    rings = np.linspace(-np.pi / 2, np.pi / 2, lat + 2)[1:-1]
    t = np.linspace(0, 2 * np.pi, lon * 2, endpoint=False)
    for la in rings:
        s = len(V)
        V += [(r * np.cos(la) * np.cos(a), r * np.sin(la), r * np.cos(la) * np.sin(a)) for a in t]
        E += [(s + i, s + (i + 1) % len(t)) for i in range(len(t))]
    for lo in np.linspace(0, np.pi, lon, endpoint=False):
        s = len(V)
        u = np.linspace(0, 2 * np.pi, 2 * (lat + 2), endpoint=False)
        V += [(r * np.cos(b) * np.cos(lo), r * np.sin(b), r * np.cos(b) * np.sin(lo)) for b in u]
        E += [(s + i, s + (i + 1) % len(u)) for i in range(len(u))]
    return Mesh(V, E)


def molecule(atoms, bonds):
    """atoms: [(xyz, radius, colour)], bonds: [(i, j)]. See water() for an example."""
    return Mesh(np.zeros((0, 3)), atoms=[(np.array(p, float), r, c) for p, r, c in atoms],
                bonds=[(i, j, None) for i, j in bonds])


def water():
    """H2O: oxygen in the middle, two hydrogens at 104.5 degrees."""
    a = np.radians(104.5 / 2)
    return molecule([((0, 0.15, 0), 0.42, "#FF5C5C"),
                     ((-0.85 * np.sin(a), 0.15 - 0.85 * np.cos(a), 0.0), 0.26, "#F4F1E8"),
                     ((0.85 * np.sin(a), 0.15 - 0.85 * np.cos(a), 0.0), 0.26, "#F4F1E8")], [(0, 1), (0, 2)])


def dna(turns=1.5, height=2.6, radius=0.55, steps=16):
    """DNA double helix: two backbones and base-pair rungs (A-T gold, C-G green)."""
    atoms, bonds = [], []
    pair_cols = ["#FFCD03", "#5CFFB0"]
    for k in range(steps):
        a = 2 * np.pi * turns * k / (steps - 1)
        y = -height / 2 + height * k / (steps - 1)
        p1 = (radius * np.cos(a), y, radius * np.sin(a))
        p2 = (radius * np.cos(a + np.pi), y, radius * np.sin(a + np.pi))
        i = len(atoms)
        atoms += [(np.array(p1), 0.1, NEON), (np.array(p2), 0.1, "#C08BFF")]
        bonds.append((i, i + 1, pair_cols[k % 2]))
        if k:
            bonds += [(i - 2, i, NEON), (i - 1, i + 1, "#C08BFF")]
    return Mesh(np.zeros((0, 3)), atoms=atoms, bonds=bonds)


# ---------------------------------------------------------------- the hologram
def _rot(P, yaw, pitch):
    P = np.atleast_2d(P)
    c, s = np.cos(yaw), np.sin(yaw)
    x = P[:, 0] * c + P[:, 2] * s
    z = -P[:, 0] * s + P[:, 2] * c
    cp, sp = np.cos(pitch), np.sin(pitch)
    y = P[:, 1] * cp - z * sp
    z2 = P[:, 1] * sp + z * cp
    return np.stack([x, y, z2], 1)


class Holo3D(VGroup):
    """A projected 3D model. self.p holds what can be animated:
    center (screen point), size, yaw, pitch, spin (radians per second),
    rise (0 = folded into the projector, 1 = fully out), and any model
    parameters (e.g. h for a prism's height) that `build` takes."""

    def __init__(self, build, center, size=1.0, yaw=0.6, pitch=0.42, spin=0.3, **params):
        super().__init__()
        self.build = build
        self.p = dict(center=np.array(center, dtype=float), size=size, yaw=yaw, pitch=pitch, spin=spin, rise=0.0)
        self.params = params
        self.face_hi = {}          # face index -> [colour, strength 0..1]
        self.edge_hi = {}          # edge index -> [colour, strength 0..1]
        self.extra_lines = []      # [(p3d, q3d, colour, strength list)]
        self.labels = []           # [(mob, p3d, offset)]
        self.t = 0.0
        self.mesh = build(**params)
        self.add(self.make())
        self.add_updater(self._tick)

    # -------------------------------------------------------- projection
    def project(self, P):
        """3D model points -> screen points (and depth)."""
        p = self.p
        R = _rot(np.array(P, dtype=float) * p["size"], p["yaw"], p["pitch"])
        k = 6.0 / (6.0 - R[:, 2])                     # gentle perspective
        rise = p["rise"]
        emit = np.array([p["center"][0], EMIT_Y, 0])
        base = emit + (p["center"] - emit) * rise
        xy = np.stack([R[:, 0] * k * rise, R[:, 1] * k * rise, np.zeros(len(R))], 1)
        return base + xy, R[:, 2]

    @staticmethod
    def _tick(m, dt):
        m.t += dt
        m.p["yaw"] += m.p["spin"] * dt
        for old in m.submobjects:
            for part in old.get_family():
                part.points = np.zeros((0, 3))
        m.submobjects = [m.make()]
        for mob, p3, off in m.labels:
            xy, _ = m.project([p3])
            mob.move_to(xy[0] + off)

    def set_params(self, **kw):
        self.params.update(kw)
        self.mesh = self.build(**self.params)

    # -------------------------------------------------------- drawing
    def make(self):
        p, M = self.p, self.mesh
        a = float(np.clip(p["rise"], 0, 1))
        g = VGroup()
        if a < 0.02:
            return g
        flick = 0.93 + 0.07 * np.sin(self.t * 37.0)
        items = []                                       # (depth, mobject)
        lows = []                                        # projected y of every point, for the pad
        light = np.array([-0.4, 0.7, 0.6]) / np.linalg.norm([-0.4, 0.7, 0.6])

        if len(M.verts):
            S, Z = self.project(M.verts)
            lows.append(S[:, 1].min())
            R = _rot(M.verts * p["size"], p["yaw"], p["pitch"])
            facing = []
            for fi, f in enumerate(M.faces):
                pts = R[f]
                nrm = np.cross(pts[1] - pts[0], pts[2] - pts[0])
                ln = np.linalg.norm(nrm)
                nrm = nrm / ln if ln > 1e-9 else nrm
                cen = pts.mean(0)
                if np.dot(nrm, cen) < 0:                 # point the normal outwards
                    nrm = -nrm
                facing.append(nrm[2] > 0)
                shade = 0.55 + 0.45 * abs(np.dot(nrm, light))
                col, hi = self.face_hi.get(fi, (NEON, 0.0))
                op = (0.08 + 0.1 * shade + 0.4 * hi) * a * flick
                if op > 0.01:
                    poly = Polygon(*S[f], stroke_width=0, fill_color=interpolate_color(ManimColor(DEEP), ManimColor(col), 0.4 + 0.6 * hi)
                                   if hi > 0 else DEEP, fill_opacity=op)
                    items.append((Z[f].mean() - 0.01, poly))
            for ei, (i, j) in enumerate(M.edges):
                if ei in M.smooth:
                    fa, fb = M.outline_faces.get(ei, (None, None))
                    if fa is None or facing[fa] == facing[fb]:
                        continue
                depth = (Z[i] + Z[j]) / 2
                front = np.clip((depth / (p["size"] * 1.2) + 1) / 2, 0, 1)
                col, hi = self.edge_hi.get(ei, (NEON, 0.0))
                op = (0.35 + 0.65 * front) * a * flick
                w = 2.6 + 1.6 * front + 2.5 * hi
                c = interpolate_color(ManimColor(NEON), ManimColor(col), hi) if hi > 0 else NEON
                core = interpolate_color(ManimColor(c), ManimColor(WHITE_HOT), 0.55 * front)
                items.append((depth, VGroup(Line(S[i], S[j], stroke_color=c, stroke_width=w * 5, stroke_opacity=op * 0.12),
                                            Line(S[i], S[j], stroke_color=c, stroke_width=w * 2.2, stroke_opacity=op * 0.3),
                                            Line(S[i], S[j], stroke_color=core, stroke_width=w * 0.8, stroke_opacity=min(1, op * 1.1)))))
            # corner sparks on the front corners of flat-sided models
            if not M.smooth and len(M.verts) <= 12:
                for k in range(len(M.verts)):
                    if Z[k] > -0.1:
                        items.append((Z[k] + 0.01, VGroup(Dot(S[k], radius=0.09, color=NEON, fill_opacity=0.22 * a),
                                                          Dot(S[k], radius=0.04, color=WHITE_HOT, fill_opacity=0.95 * a))))

        for p3, q3, col, st in self.extra_lines:
            if st[0] < 0.01:
                continue
            (s1, s2), (z1, z2) = self.project([p3, q3])
            items.append(((z1 + z2) / 2 + 0.02, VGroup(
                Line(s1, s2, stroke_color=col, stroke_width=11, stroke_opacity=0.2 * st[0] * a),
                Line(s1, s2, stroke_color=col, stroke_width=4, stroke_opacity=st[0] * a))))

        if M.atoms:
            P = np.array([q for q, r, c in M.atoms])
            S, Z = self.project(P)
            lows.append(S[:, 1].min() - 0.15 * p["size"])
            k = (6.0 / (6.0 - Z)) * p["size"] * a
            for i, j, col in M.bonds:
                ci = col or "#BFD9E6"
                items.append(((Z[i] + Z[j]) / 2 - 0.05, Line(S[i], S[j], stroke_color=ci, stroke_width=5 * p["size"],
                                                               stroke_opacity=(0.45 + 0.25 * np.tanh((Z[i] + Z[j]) / 2)) * a)))
            for n, (q, r, col) in enumerate(M.atoms):
                rr = r * k[n]
                front = 0.6 + 0.4 * np.tanh(Z[n])
                ball = VGroup(Circle(radius=rr * 1.7, stroke_width=0, fill_color=col, fill_opacity=0.10 * a),
                              Circle(radius=rr, stroke_color=col, stroke_width=2, fill_color=col, fill_opacity=0.55 * front * a),
                              Circle(radius=rr * 0.35, stroke_width=0, fill_color=WHITE_HOT, fill_opacity=0.6 * a)
                              .shift(v(-rr * 0.3, rr * 0.3))).move_to(S[n])
                ball[2].move_to(S[n] + v(-rr * 0.3, rr * 0.3))
                items.append((Z[n], ball))

        # light rising from the projector to the model, and a glowing pad under it
        bottom = (min(lows) if lows else p["center"][1]) - 0.08
        emit = v(p["center"][0], EMIT_Y)
        wpad = 0.95 * p["size"] * a
        beam = Polygon(emit + v(-0.12, 0), emit + v(0.12, 0), v(p["center"][0] + wpad, bottom), v(p["center"][0] - wpad, bottom),
                       stroke_width=0, fill_color=NEON, fill_opacity=0.07 * a)
        pad = VGroup(Ellipse(width=2 * wpad, height=0.3 * p["size"] * a + 0.01, stroke_color=NEON, stroke_width=2,
                             stroke_opacity=0.55 * a, fill_color=NEON, fill_opacity=0.12 * a),
                     DashedVMobject(Ellipse(width=2.3 * wpad + 0.01, height=0.38 * p["size"] * a + 0.02, stroke_color=NEON,
                                            stroke_width=1.6, stroke_opacity=0.5 * a), num_dashes=22)
                     .rotate(self.t * 0.6)).move_to(v(p["center"][0], bottom))
        g.add(beam, pad)
        # sparks drifting up the beam
        rng = np.random.default_rng(7)
        for k in range(9):
            ph = (self.t * (0.35 + 0.25 * rng.random()) + rng.random()) % 1.0
            x = p["center"][0] + (rng.random() - 0.5) * 1.4 * wpad
            y = EMIT_Y + (bottom - EMIT_Y + 0.6 * p["size"]) * ph
            g.add(Dot(v(x, y), radius=0.018 + 0.02 * rng.random(), color=WHITE_HOT,
                      fill_opacity=0.7 * a * np.sin(np.pi * ph)))
        for _, m in sorted(items, key=lambda it: it[0]):
            g.add(m)
        # a scan line sweeping up through the model every couple of seconds
        if items:
            ys = [m.get_bottom()[1] for _, m in items] + [m.get_top()[1] for _, m in items]
            xs = [m.get_left()[0] for _, m in items] + [m.get_right()[0] for _, m in items]
            y0, y1, x0, x1 = min(ys), max(ys), min(xs), max(xs)
            ph = (self.t / 2.2) % 1.0
            if ph < 0.6:
                yy = y0 + (y1 - y0) * ph / 0.6
                g.add(Line(v(x0 - 0.1, yy), v(x1 + 0.1, yy), stroke_color=WHITE_HOT, stroke_width=2,
                           stroke_opacity=0.5 * a * np.sin(np.pi * ph / 0.6)),
                      Line(v(x0 - 0.1, yy), v(x1 + 0.1, yy), stroke_color=NEON, stroke_width=10,
                           stroke_opacity=0.12 * a * np.sin(np.pi * ph / 0.6)))
        return g.set_z_index(7)


# ---------------------------------------------------------------- lesson moves
class Holo3DLessons:
    """Mixed into Episode: the moves he makes with 3D holograms."""

    HOLO_POS = v(-2.35, -0.15)            # left side of the hologram; cards sit on the right

    def holo_in(self, build, pos=None, size=1.0, yaw=0.6, pitch=0.42, spin=0.3, run_time=0.9, **params):
        """The model rises out of the projector, unfolding as it comes."""
        pos = self.HOLO_POS if pos is None else np.array(pos, dtype=float)
        holo = Holo3D(build, pos, size=size, yaw=yaw, pitch=pitch, spin=spin, **params)
        self.add(holo)
        n = self.nerd
        self.sfx("riser", -14)
        self.sfx("shimmer", -6)
        rise = ValueTracker(0)

        def f(m, a):
            holo.p["rise"] = rate_functions.ease_out_back(a)
        self.play(UpdateFromAlphaFunc(rise, f), self.bloom(v(pos[0], EMIT_Y + 0.1), NEON, 1.0, 0.6),
                  npose(n, run_time=run_time * 0.8, handL=pos + v(-0.55, -0.75), handR=pos + v(0.55, -0.75),
                        touchL=1.0, touchR=1.0, look=pos, brows=0.7, px=float(np.clip(pos[0] * 0.5, -1.4, 1.4))),
                  run_time=run_time)
        self.burst(pos, color=NEON, n=14, speed=1.6, life=0.45, gravity=0.0, width=2)
        self.play(rest(n, run_time=0.35, look=pos), run_time=0.35)
        holo.p["rise"] = 1.0
        return holo

    def holo_spin(self, holo, turns=0.5, side=1, run_time=1.0, keep=None):
        """He grabs the model by its side and swipes it round."""
        n = self.nerd
        c = holo.p["center"]
        start, end = c + v(side * 0.8 * holo.p["size"], 0.05), c + v(-side * 0.8 * holo.p["size"], -0.05)
        self.reach(start, side, run_time=0.3)
        self.sfx("grab", -8)
        self.play(self.touch(side, True, 0.1))
        self.sfx("whoosh", -10)
        y0, sp = holo.p["yaw"], holo.p["spin"]
        key = self.hand_key(side)

        def f(m, a):
            e = rate_functions.ease_in_out_cubic(a)
            holo.p["spin"] = 0.0
            holo.p["yaw"] = y0 - side * turns * 2 * np.pi * e
            n.st[key] = start + (end - start) * e + v(0, 0.15 * np.sin(np.pi * a))
        self.play(UpdateFromAlphaFunc(ValueTracker(0), f, run_time=run_time, rate_func=linear))
        holo.p["spin"] = sp if keep is None else keep
        self.play(self.touch(side, False, 0.12), rest(n, run_time=0.35, look=c))

    def holo_face(self, holo, name, color=GOLD, on=True, run_time=0.4):
        """Light up (or dim) a named face, e.g. "base"."""
        idx = holo.mesh.face_names.get(name, name)
        cur = holo.face_hi.setdefault(idx, [color, 0.0])
        cur[0] = color
        s0, s1 = cur[1], 1.0 if on else 0.0
        if on:
            self.sfx("sparkle", -10)
        self.play(UpdateFromAlphaFunc(ValueTracker(0), lambda m, a: cur.__setitem__(1, s0 + (s1 - s0) * a)),
                  run_time=run_time)

    def holo_edge(self, holo, name, color=GOLD, on=True, run_time=0.3):
        idx = holo.mesh.edge_names.get(name, name)
        cur = holo.edge_hi.setdefault(idx, [color, 0.0])
        cur[0] = color
        s0, s1 = cur[1], 1.0 if on else 0.0
        self.play(UpdateFromAlphaFunc(ValueTracker(0), lambda m, a: cur.__setitem__(1, s0 + (s1 - s0) * a)),
                  run_time=run_time)

    def holo_line(self, holo, p3, q3, color=GOLD, run_time=0.4):
        """A highlighted line through the model (a radius, a diagonal...)."""
        st = [0.0]
        holo.extra_lines.append((np.array(p3, float), np.array(q3, float), color, st))
        self.sfx("zap", -14)
        self.play(UpdateFromAlphaFunc(ValueTracker(0), lambda m, a: st.__setitem__(0, a)), run_time=run_time)

    def holo_label(self, holo, p3, text, color=GOLD, offset=(0, 0.22), tex=False, size=24):
        """A label pinned to a 3D point on the model; it follows as the model turns."""
        lab = (MathTex(text, color=color).scale(size / 34) if tex else
               Text(text, font="Poppins", weight=BOLD, font_size=size, color=color))
        bg = BackgroundRectangle(lab, color="#06121C", fill_opacity=0.75, buff=0.06, corner_radius=0.06)
        mob = VGroup(bg, lab).set_z_index(12)
        off = v(*offset)
        holo.labels.append((mob, np.array(p3, float), off))
        xy, _ = holo.project([p3])
        mob.move_to(xy[0] + off)
        self.sfx("pop", -10)
        self.play(FadeIn(mob, scale=0.5), run_time=0.3)
        return mob

    def holo_set(self, holo, run_time=1.2, rate=smooth, sound="riser", **targets):
        """Animate model sizes (e.g. h=2.5) or view values (size, pitch, center)."""
        start = {}
        view = {k: targets.pop(k) for k in list(targets) if k in ("size", "pitch", "yaw", "center")}
        if sound:
            self.sfx(sound, -16)

        def f(m, a):
            if not start:
                start.update({k: holo.params[k] for k in targets})
                start.update({k: np.array(holo.p[k], dtype=float) for k in view})
            e = rate(a)
            if targets:
                holo.set_params(**{k: start[k] + (val - start[k]) * e for k, val in targets.items()})
            for k, val in view.items():
                holo.p[k] = start[k] + (np.array(val, dtype=float) - start[k]) * e
        self.play(UpdateFromAlphaFunc(ValueTracker(0), f, run_time=run_time, rate_func=linear))

    def holo_out(self, holo, run_time=0.5):
        """Fold the model back down into the projector."""
        labels = [m for m, _, _ in holo.labels]
        self.sfx("whoosh", -12)

        def f(m, a):
            holo.p["rise"] = 1 - rate_functions.ease_in_cubic(a)
        self.play(UpdateFromAlphaFunc(ValueTracker(0), f), *[FadeOut(m) for m in labels], run_time=run_time)
        holo.labels.clear()
        self.remove(holo, *labels)
