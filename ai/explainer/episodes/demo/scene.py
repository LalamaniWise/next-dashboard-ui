"""Demo episode: Mathematics Grade 10, the exponent laws.

A complete, short example of the series template - copy this folder to
start a new episode. Render with:  python render.py episodes/demo
"""
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", ".."))

from manim import *                                       # noqa: E402
from series import Episode, PURPLE, ORANGE                # noqa: E402
from lab2 import GREEN                                    # noqa: E402
from base import A_COL, B_COL, v                          # noqa: E402
from fx import GOLD                                       # noqa: E402
from nerd_rig import NEON, LINE                           # noqa: E402

LEFT_X = -3.9      # left edge of the working on the hologram


def written(steps):
    """A diagram that writes MathTex steps down the left of the hologram:
    steps = [(word, [tex parts], colour)]."""
    def dia(s, shown):
        out = []
        for k, (word, tex, col) in enumerate(steps):
            def act(k=k, tex=tex, col=col):
                m = s.step(tex, v(LEFT_X, 0.55 - 0.8 * k), side=-1, run_time=0.9, color=col, scale=0.95)
                shown.append(m)
            out.append((word, act))
        return out
    return dia


class Demo(Episode):
    EP_DIR = HERE
    EP_NO = 1
    SUBJECT = "MATHEMATICS"
    GRADE_TERM = "GRADE 10 · TERM 1"
    TITLE = "The exponent laws"
    PANEL_TITLE = "CMS · MATHS LAB"

    def construct(self):
        self.open_episode([("faster", "FASTER WAY", GOLD, v(-2.3, 2.2)),
                           ("second", "1 SECOND", NEON, v(2.3, 2.2))])
        self.title_card(1)

        self.beat(2, "BASE & EXPONENT", NEON,
                  cards=[("base", "Base = 2", A_COL), ("exponent", "Exponent = 3", B_COL), ("eight", "2³ = 8", GOLD)],
                  dia=written([("In", ["2^3"], LINE), ("cubed", [r"2 \times 2 \times 2"], LINE),
                               ("eight", ["= 8"], GOLD)]))
        self.beat(3, "LAW 1 · MULTIPLY → ADD", GREEN,
                  cards=[("multiply", "Same base", NEON), ("add", "ADD the exponents", GREEN)],
                  dia=written([("Two", [r"2^3 \times 2^4"], LINE), ("seventh", ["= 2^{3+4}", "= 2^7"], GOLD)]))
        self.beat(4, "LAW 2 · DIVIDE → SUBTRACT", ORANGE,
                  cards=[("divide", "Same base", NEON), ("subtract", "SUBTRACT the exponents", ORANGE)],
                  dia=written([("Five", [r"5^6 \div 5^2"], LINE), ("fourth", ["= 5^{6-2}", "= 5^4"], GOLD)]))
        self.beat(5, "LAW 3 · POWER OF A POWER", PURPLE,
                  cards=[("Multiply", "MULTIPLY the exponents", PURPLE)],
                  dia=written([("Three", [r"(3^2)^4"], LINE), ("eighth", [r"= 3^{2 \times 4}", "= 3^8"], GOLD)]))

        self.quiz(6, [("x⁵ × x³ = ?", GOLD)], key_q="What")
        self.promo(7)
        self.outro(8, next_ep="Next: negative and zero exponents")
