"""Mathematics Grade 10: volume of prisms and cylinders, with 3D holograms.

Shows the 3D moves: shapes rise out of the projector, faces light up, a
prism grows out of its base, labels stick to edges while he spins the model.
Render with:  python render.py episodes/volume-3d
"""
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", ".."))

from manim import *                                         # noqa: E402
from series import Episode                                  # noqa: E402
from lab2 import GREEN                                      # noqa: E402
from fx import GOLD                                         # noqa: E402
from nerd_rig import NEON, v                                # noqa: E402
from holo3d import box, prism, cylinder, cube               # noqa: E402

TRI = ((-0.9, -0.55), (0.9, -0.55), (-0.5, 0.65))          # the prism's triangle base (x, z)


def act(word, fn):
    return (word, fn)


class Volume3D(Episode):
    EP_DIR = HERE
    EP_NO = 1
    SUBJECT = "MATHEMATICS"
    GRADE_TERM = "GRADE 10 · MEASUREMENT"
    TITLE = "Volume of prisms and cylinders"
    PANEL_TITLE = "CMS · MATHS LAB"

    def construct(self):
        self.open_episode([("drink", "330 ml?", GOLD, v(-2.3, 2.2)), ("3D", "3D", NEON, v(2.3, 2.2))])
        self.title_card(1)

        # --- what a right prism is: the base slides up and the prism grows
        def prism_dia(s, shown):
            st = {}

            def rise():
                st["h"] = s.holo_in(prism, base=TRI, h=0.04, size=1.05, pitch=0.5, spin=0.25)
                shown.append(st["h"])
            return [act("prism", rise),
                    act("bases", lambda: s.holo_face(st["h"], "base", GOLD)),
                    act("slide", lambda: s.holo_set(st["h"], h=1.3, run_time=1.6)),
                    act("appears", lambda: s.holo_face(st["h"], "top", GOLD))]
        self.beat(2, "WHAT IS A RIGHT PRISM?", NEON,
                  cards=[("identical", "2 identical bases", GOLD), ("rectangles", "Sides are rectangles", NEON)],
                  dia=prism_dia)

        # --- volume = base x height, stacking layers
        def stack_dia(s, shown):
            st = {}

            def rise():
                st["h"] = s.holo_in(box, w=1.8, d=1.2, h=0.25, size=1.0, pitch=0.5, spin=0.2)
                s.holo_face(st["h"], "base", GOLD)
                shown.append(st["h"])

            def stack():
                for hh in (0.6, 0.95, 1.3):
                    s.sfx("pop", -8)
                    s.holo_set(st["h"], h=hh, run_time=0.45, sound=None)
            return [act("volume", rise), act("stacking", stack)]
        self.beat(3, "VOLUME = BASE × HEIGHT", GOLD,
                  cards=[("area", "V = area of base × h", GOLD)], dia=stack_dia)

        # --- worked example: a 4 x 3 x 5 box
        def box_dia(s, shown):
            st = {}

            def rise():
                st["h"] = s.holo_in(box, w=4, d=3, h=5, size=0.36, pitch=0.42, yaw=0.55, spin=0.0, pos=v(-2.4, -0.3))
                shown.append(st["h"])
            return [act("box", rise),
                    act("four", lambda: s.holo_label(st["h"], (0, -2.5, 1.5), "4 cm", offset=(0, -0.26))),
                    act("three", lambda: s.holo_label(st["h"], (2, -2.5, 0), "3 cm", offset=(0.5, -0.1))),
                    act("five", lambda: s.holo_label(st["h"], (-2, 0, 1.5), "5 cm", offset=(-0.5, 0))),
                    act("twelve", lambda: s.holo_face(st["h"], "base", GOLD)),
                    act("height", lambda: s.holo_spin(st["h"], turns=1.0, run_time=1.3, keep=0.0))]
        self.beat(4, "EXAMPLE: A BOX", NEON,
                  cards=[("twelve", "Base: 4 × 3 = 12 cm²", NEON), ("sixty", "V = 12 × 5 = 60 cm³", GOLD)],
                  dia=box_dia)

        # --- the cylinder
        def cyl_dia(s, shown):
            st = {}

            def rise():
                st["h"] = s.holo_in(cylinder, r=0.75, h=1.4, size=1.0, pitch=0.45, spin=0.3)
                shown.append(st["h"])
            return [act("cylinder", rise),
                    act("circle", lambda: s.holo_face(st["h"], "base", GOLD)),
                    act("pi", lambda: (s.holo_line(st["h"], (0, -0.7, 0), (0.75, -0.7, 0)),
                                       s.holo_label(st["h"], (0.38, -0.7, 0), "r", tex=True, offset=(0, 0.2))))]
        self.beat(5, "THE CYLINDER", NEON,
                  cards=[("circle", "Base is a circle", NEON), ("pi", "V = πr² × h", GOLD)], dia=cyl_dia)

        # --- the cool drink can
        def can_dia(s, shown):
            st = {}

            def rise():
                st["h"] = s.holo_in(cylinder, r=0.62, h=2.0, size=0.72, pitch=0.38, yaw=0.3, spin=0.0, pos=v(-2.4, -0.42))
                shown.append(st["h"])
            return [act("can", rise),
                    act("radius", lambda: (s.holo_line(st["h"], (0, 1.0, 0), (0.62, 1.0, 0)),
                                           s.holo_label(st["h"], (0.31, 1.0, 0), "3.2 cm", offset=(0, 0.25)))),
                    act("height", lambda: s.holo_label(st["h"], (0.62, 0, 0), "10.4 cm", offset=(0.75, 0))),
                    act("Room", lambda: s.holo_spin(st["h"], turns=1.0, side=-1, run_time=1.3, keep=0.0))]
        self.beat(6, "HOW MUCH FITS IN A CAN?", GOLD,
                  cards=[("Pi", "π × 3.2² × 10.4", NEON), ("thirty-five", "≈ 335 cm³", GOLD),
                         ("millilitres", "1 cm³ = 1 ml ✓", GREEN)], dia=can_dia)

        self.quiz(7, [("Cube: sides of 2 cm", GOLD), ("Volume = ?", NEON)], key_q="What",
                  holo=(cube, dict(s=1.2, size=0.85, spin=0.6)))
        self.promo(8)
        self.outro(9, next_ep="Next: surface area in 3D")
