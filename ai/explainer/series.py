"""Reusable template for CMS lesson series in the hologram lab.

An Episode subclass sets EP_DIR (with lines.json and vo/) and writes
lesson(); the template provides the opening (globe catch -> hologram), the
title card, the CMS extra classes promo, the quiz, and the like / follow /
SHARE outro that ends on the CMS logo."""
import json, os
import numpy as np
from manim import *
from base import glow_line, node, glow_poly
from fx import GLOW, GOLD, WHITE_HOT, glow_tex
from nerd_rig import npose, rest, v, NEON, LINE, INK, Nerd
from lab import PANEL_C, PANEL_W, PANEL_H, envelope
from lab2 import Lab2, RED, GREEN
from holo import HoloSphere
from holo3d import Holo3D, Holo3DLessons
import captime

LOGO = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "public", "logo.png")
PURPLE = "#C08BFF"
ORANGE = "#FF8A3D"


class Episode(Holo3DLessons, Lab2):
    EP_DIR = None
    EP_NO = 1
    TITLE = ""
    SUBJECT = "LIFE SCIENCES"
    GRADE_TERM = "GRADE 10 · TERM 1"
    PANEL_TITLE = "CMS · LIFE SCIENCES LAB"

    # ------------------------------------------------------------ voice
    def setup(self):
        super().setup()
        self.VO_DIR = os.path.join(self.EP_DIR, "vo")
        self.lines = json.load(open(os.path.join(self.EP_DIR, "lines.json")))
        self.durs = json.load(open(os.path.join(self.VO_DIR, "durations.json")))

    def say(self, i):
        self.clean_fx()
        path = f"{self.EP_DIR}/vo/l{i:02d}.wav"
        self.speech = (self.now(), envelope(path))
        self.add_sound(path)
        self.lines_said.append([round(self.now(), 3), i, self.durs[i]])
        self._line = (i, self.now(), captime.word_times(path, self.lines[i][0]))
        return self.now() + self.durs[i]

    # ------------------------------------------------------------ building blocks
    def card(self, text, color=NEON, pos=ORIGIN, font=18, w=None, h=0.5, fill="#0D2533"):
        t = Text(text, font="Poppins", weight=BOLD, font_size=font, color=color)
        box = RoundedRectangle(width=w or t.width + 0.35, height=max(h, t.height + 0.2), corner_radius=0.09,
                               stroke_color=color, stroke_width=2.5, fill_color=fill, fill_opacity=0.92)
        return VGroup(box, t).move_to(pos).set_z_index(6)

    def text(self, s, pos=ORIGIN, color=LINE, font=20, bold=False):
        return Text(s, font="Poppins", weight=BOLD if bold else NORMAL, font_size=font, color=color).move_to(pos).set_z_index(6)

    def tap_pop(self, mob, side=1, sound="drop", extra=()):
        """He taps the spot and mob pops in there."""
        self.tap(mob.get_center(), side=side, sound=sound, extra=[FadeIn(mob, scale=1.6),
                                                                  self.bloom(mob.get_center(), NEON, 1.0, 0.4), *extra])

    def arrow(self, a, b, color=LINE):
        return Arrow(a, b, buff=0.08, color=color, stroke_width=3, max_tip_length_to_length_ratio=0.25,
                     max_stroke_width_to_length_ratio=8).set_z_index(6)

    def ding(self, pos, text=None, color=GREEN):
        self.sfx("correct", -4)
        self.burst(pos, color=color, n=18, speed=2.2, life=0.5)
        if text:
            return self.pop(text, pos, color=color, size=36)

    # ------------------------------------------------------------ one teaching beat
    def beat(self, line, heading, hcolor=GOLD, cards=(), dia=None, keep=False, carry=()):
        """Narration line `line` with a heading and key-point cards.

        cards: [(word, text, colour)] - each card pops in when `word` is spoken.
        dia:   optional fn(scene, shown) -> [(word, action)] for a diagram; each
               action runs when its word is spoken and appends what it draws
               to `shown`.
        carry: mobjects left from the previous beat, swiped away first.
        keep:  leave this beat on the hologram (returns what is shown)."""
        if carry:
            self.clear_shown(list(carry))
        end = self.say(line)
        shown = [self.pop(heading, v(-2.95, 1.2), color=hcolor, size=19, left=-4.1, max_right=-0.3)]
        events = []
        for k, (word, txt, col) in enumerate(cards):
            def show(k=k, txt=txt, col=col):
                c = self.card(txt, col, v(2.3, 0.82 - 0.62 * k), font=20, w=3.7, h=0.5)
                self.tap_pop(c, side=1)
                shown.append(c)
            events.append((word, show))
        if dia:
            events += list(dia(self, shown))
        events.sort(key=lambda e: self.at(e[0]))
        for word, action in events:
            self.until_word(word, lead=0.2)
            action()
        self.play(rest(self.nerd, run_time=0.3))
        self.fill_lab(end)
        if keep:
            return shown
        self.clear_shown(shown)
        return []

    def clear_shown(self, mobs):
        """3D holograms fold back into the projector; everything else is swiped away."""
        flat = [m for m in mobs if not isinstance(m, Holo3D)]
        for h in [m for m in mobs if isinstance(m, Holo3D)]:
            self.holo_out(h)
        if flat:
            self.swipe_clear(flat)

    # ------------------------------------------------------------ opening
    def open_episode(self, hook_pops):
        """Cold open on the projector, a globe of light rises and he catches it.
        hook_pops: [(word, text, color, pos)] shown as the hook line is spoken.
        Then he stretches the globe into the hologram screen."""
        self.setup_cam()
        self._ct["c"], self._ct["w"] = v(0, -1.7), 6.0
        self.frame.set(width=6.0).move_to(v(0, -1.7))
        self.build_room()
        n = Nerd(clock=self.now, talk=self.talk_level, x=0.0)
        self.nerd = n
        self.add(*n.mobjects())
        self.setup_flash()
        ring = self.puck[1]
        self.ring_puck = ring
        self.sfx("boom", -10)
        self.sfx("boot", -4)
        self.play(ring.animate.set_fill(NEON, opacity=0.7), self.bloom(v(0, -2.55), NEON, 2.0, 0.5),
                  npose(n, run_time=0.4, look=v(0, -2.2), brows=0.7), run_time=0.35)
        sph = HoloSphere(v(0, -2.4), r=0.15, clock=self.now)
        sp = sph.p
        self.add(sph)

        def up(m, a):
            e = rate_functions.ease_out_back(a)
            sp["center"] = v(0, -2.4 + 2.6 * e)
            sp["r"] = 0.15 + 0.7 * e
        self.sfx("shimmer", -2)
        self.play(UpdateFromAlphaFunc(ValueTracker(0), up, run_time=0.7, rate_func=linear),
                  npose(n, run_time=0.5, handL=v(-0.95, 0.15), handR=v(0.95, 0.15), touchL=1.0, touchR=1.0,
                        look=v(0, 0.2), smile=0.7), self.cam(7.8, (0, 0.85), speed=2.2))
        end = self.say(0)

        def flick(m, a):
            sp["spin"] = 0.6 + 6 * np.sin(np.pi * a) ** 2
            n.st["handR"] = v(0.95 - 0.5 * np.sin(np.pi * a), 0.15 + 0.35 * np.sin(np.pi * a))
        self.sfx("whoosh", -6)
        self.play(UpdateFromAlphaFunc(ValueTracker(0), flick, run_time=0.9, rate_func=linear))
        shown = []
        for word, txt, col, pos in hook_pops:
            self.until_word(word, lead=0.2)
            shown.append(self.pop(txt, pos, color=col, size=36))
        self.until(end - 0.6, pad=0)
        self.sfx("boot", -6)
        self.play(npose(n, run_time=0.5, handL=v(-2.3, 0.25), handR=v(2.3, 0.25), px=0.0, look=v(0, 0.2)),
                  UpdateFromAlphaFunc(ValueTracker(0), lambda m, a: sp.update(r=0.85 + 2.4 * a, squash=1 - 0.55 * a,
                                                                              alpha=1 - a), run_time=0.5),
                  *[FadeOut(x) for x in shown], run_time=0.5)
        self.remove(sph)
        self.cone = self.beam_cone()
        self.panel = self.build_panel()
        self.play(FadeIn(self.cone), FadeIn(self.panel, scale=0.6), self.flash(NEON, 0.4, 0.4),
                  self.cam(10.0, (0, 0.32), speed=3), npose(n, run_time=0.35, touchL=0.0, touchR=0.0), run_time=0.35)
        self.play(rest(n, run_time=0.3, look=PANEL_C))

    def title_card(self, line):
        """The series title on the hologram: subject, grade and term, episode number and title."""
        end = self.say(line)
        subj = glow_tex(Text(self.SUBJECT, font="Poppins", weight=BOLD, font_size=54, color=GREEN), GREEN, 12, 0.3)\
            .move_to(PANEL_C + v(0, 1.0)).set_z_index(6)
        gt = self.text(self.GRADE_TERM, PANEL_C + v(0, 0.35), NEON, 28, True)
        badge = self.card(f"EPISODE {self.EP_NO}", GOLD, PANEL_C + v(0, -0.35), font=24, fill="#2A2108")
        title = self.text(self.TITLE, PANEL_C + v(0, -1.05), LINE, 30, True)
        self.sfx("hit", -6)
        self.play(FadeIn(subj, scale=0.4), self.bloom(subj.get_center(), GREEN, 2.5, 0.6), run_time=0.4,
                  rate_func=rate_functions.ease_out_back)
        self.play(FadeIn(gt, shift=UP * 0.2), run_time=0.3)
        self.until_word("episode", lead=0.15)
        self.sfx("pop", -4)
        self.play(FadeIn(badge, scale=2), run_time=0.3, rate_func=rate_functions.ease_out_back)
        self.play(Write(title), npose(self.nerd, run_time=0.5, handR=v(1.4, 0.2), handL=v(-1.4, 0.2), smile=0.8,
                                      brows=0.5, look=None), run_time=0.8)
        self.play(rest(self.nerd, run_time=0.3))
        self.fill_lab(end)
        self.swipe_clear([subj, gt, badge, title])

    # ------------------------------------------------------------ CMS extra classes
    def promo(self, line, bullets=("Live lessons", "Past papers & memos", "Step-by-step help"),
              keys=("Live", "past", "step"), cta="Register in the CMS app", cta_key="Register"):
        end = self.say(line)
        logo = ImageMobject(LOGO).set(height=2.6).move_to(PANEL_C + v(-2.55, -0.15)).set_z_index(6)
        frame = RoundedRectangle(width=2.8, height=2.8, corner_radius=0.12, stroke_color=GOLD, stroke_width=4,
                                 fill_opacity=0).move_to(logo.get_center()).set_z_index(6)
        head = glow_tex(Text("CMS EXTRA CLASSES", font="Poppins", weight=BOLD, font_size=34, color=GOLD), GOLD, 10, 0.3)\
            .move_to(v(1.3, 1.95)).set_z_index(12)
        self.sfx("boom", -10)
        self.play(FadeIn(logo, scale=0.4), Create(frame), self.bloom(logo.get_center(), GOLD, 2.5, 0.6),
                  FadeIn(head, scale=0.4), run_time=0.45, rate_func=rate_functions.ease_out_back)
        items = []
        for k, (b, key) in enumerate(zip(bullets, keys)):
            c = self.card("✓  " + b, GREEN, PANEL_C + v(1.6, 1.15 - 0.62 * k), font=22, w=4.2, h=0.52)
            self.until_word(key, lead=0.2)
            self.tap_pop(c, side=1)
            items.append(c)
        c = self.card(cta, GOLD, PANEL_C + v(1.6, 1.15 - 0.62 * 3 - 0.1), font=24, w=4.2, h=0.6, fill="#2A2108")
        self.until_word(cta_key, lead=0.2)
        self.sfx("chime", -6)
        self.tap_pop(c, side=1, extra=[self.flash(GOLD, 0.25, 0.4)])
        self.play(c.animate(rate_func=there_and_back).scale(1.08), run_time=0.5)
        self.play(rest(self.nerd, run_time=0.3, smile=0.8))
        self.fill_lab(end)
        self.swipe_clear([logo, frame, head, *items, c])

    # ------------------------------------------------------------ quiz
    def quiz(self, line, lines_of_text, key_q="What's", key_c="Comment", holo=None):
        """holo: optional (model, params) - a 3D model rises next to the question."""
        end = self.say(line)
        qc = glow_tex(Text("QUICK CHECK", font="Poppins", weight=BOLD, font_size=46, color=GOLD), GOLD, 12, 0.3)\
            .move_to(v(2.4, 1.95)).set_z_index(12)
        self.sfx("boom", -10)
        self.play(FadeIn(qc, scale=0.3), self.shake(0.1, 0.3), run_time=0.35, rate_func=rate_functions.ease_out_back)
        shown = []
        for k, (s, col) in enumerate(lines_of_text):
            t = self.text(s, PANEL_C + v(-1.4, 0.9 - 0.6 * k), col, 28, True)
            self.play(Write(t), run_time=0.5)
            shown.append(t)
        h3 = None
        if holo:
            build, params = holo
            h3 = self.holo_in(build, pos=PANEL_C + v(1.45, -0.25), **params)
        self.until_word(key_q, lead=0.2)
        qm = Text("?", font="Poppins", weight=BOLD, font_size=90, color=GOLD).move_to(PANEL_C + v(2.6, -0.2)).set_z_index(6)
        self.sfx("pop", -4)
        self.play(FadeIn(qm, scale=3), self.bloom(qm.get_center(), GOLD, 1.6, 0.5),
                  npose(self.nerd, run_time=0.35, handR=v(0.45, 0.55), dip=0.3, touchR=1.0, look=None, brows=0.8), run_time=0.35)
        self.until_word(key_c, lead=0.2)
        cm = VGroup(glow_tex(Text("COMMENT YOUR ANSWER", font="Poppins", weight=BOLD, font_size=28, color=GREEN), GREEN, 10, 0.3),
                    Text("↓", font_size=40, color=GREEN)).arrange(RIGHT, buff=0.2).move_to(PANEL_C + v(-2.0, -0.85)).set_z_index(12)
        self.sfx("pop", -4)
        self.play(FadeIn(cm, scale=0.4), qm.animate(rate_func=there_and_back).scale(1.3), run_time=0.45)
        self.play(qm.animate(rate_func=there_and_back).scale(1.25), rest(self.nerd, run_time=0.4), run_time=0.45)
        self.fill_lab(end)
        self.clear_shown([qc, *shown, qm, cm] + ([h3] if h3 else []))

    # ------------------------------------------------------------ outro
    def outro(self, line, next_ep=None):
        n = self.nerd
        end = self.say(line)
        badges = [self.card("LIKE", "#FF5C8A", PANEL_C + v(-2.6, 0.75), font=34, w=2.1, h=0.8, fill="#2A0E18"),
                  self.card("FOLLOW", NEON, PANEL_C + v(0, 0.75), font=34, w=2.3, h=0.8),
                  self.card("SHARE", GOLD, PANEL_C + v(2.6, 0.75), font=34, w=2.1, h=0.8, fill="#2A2108")]
        for b, key, sd in zip(badges, ("like", "follow", "share"), (-1, 1, 1)):
            self.until_word(key, lead=0.2)
            self.tap_pop(b, side=sd, sound="pop")
        self.play(badges[2].animate(rate_func=there_and_back).scale(1.25), self.bloom(badges[2].get_center(), GOLD, 1.8, 0.5),
                  run_time=0.4)
        self.until_word("Lalamani", lead=0.25)
        name = glow_tex(Text("Lalamani Ramaru", font="Poppins", weight=BOLD, font_size=44, color=LINE), NEON, 10, 0.3)\
            .move_to(PANEL_C + v(0, -0.25)).set_z_index(6)
        self.sfx("hit", -8)
        self.play(FadeIn(name, scale=0.5), run_time=0.35, rate_func=rate_functions.ease_out_back)
        pills = []
        for k, (p, col, key) in enumerate((("Facebook", "#4A8BFF", "Facebook"), ("YouTube", "#FF4D4D", "YouTube"),
                                          ("TikTok", "#5CFFE4", "TikTok"))):
            c = self.card(p, col, PANEL_C + v(-2.4 + 2.4 * k, -1.15), font=26, w=2.1, h=0.6)
            self.until_word(key, lead=0.15)
            self.sfx("tick", -4)
            self.play(FadeIn(c, scale=1.8), run_time=0.2)
            pills.append(c)
        self.play(npose(n, run_time=0.25, handR=v(1.1, 2.3), look=None, smile=0.9))
        for k in range(2):
            self.play(npose(n, run_time=0.2, handR=v(1.45, 2.4)))
            self.play(npose(n, run_time=0.2, handR=v(1.05, 2.3)))
        self.until(end - 0.3, pad=0)
        # pinch the hologram shut
        everything = Group(*badges, name, *pills)
        self.play(npose(n, run_time=0.3, handL=PANEL_C + v(-2.0, 0.6), handR=PANEL_C + v(2.0, 0.6), touchL=1.0,
                        touchR=1.0, look=PANEL_C, px=0.0, dip=0.0))
        self.sfx("swipe", -2)
        self.play(npose(n, run_time=0.35, handL=PANEL_C + v(-0.12, 0.6), handR=PANEL_C + v(0.12, 0.6)),
                  everything.animate.scale(0.02).move_to(PANEL_C), self.panel.animate.stretch_to_fit_width(0.3), run_time=0.35)
        self.sfx("drop", -4)
        self.play(self.panel.animate.stretch_to_fit_height(0.02), FadeOut(self.cone),
                  self.ring_puck.animate.set_fill(opacity=0.0), self.bloom(PANEL_C, NEON, 1.2, 0.4), run_time=0.25)
        self.remove(everything, self.panel)
        # the CMS logo pops up
        logo = ImageMobject(LOGO).set(height=3.3).move_to(v(0, 0.35)).set_z_index(14)
        plate = RoundedRectangle(width=3.6, height=3.6, corner_radius=0.18, stroke_color=GOLD, stroke_width=5,
                                 fill_color="#FFFFFF", fill_opacity=1).move_to(logo.get_center()).set_z_index(13)
        self.sfx("boom", -4)
        self.sfx("chime", -6)
        self.burst(logo.get_center(), color=GOLD, n=40, speed=4, life=1.0, gravity=1.5, width=3)
        self.play(FadeIn(plate, scale=0.2), FadeIn(logo, scale=0.2), self.ring(logo.get_center(), GOLD, 3.5, 0.7),
                  self.bloom(logo.get_center(), GOLD, 4.0, 0.8), rest(n, run_time=0.4, smile=1.0, look=v(0, 0.35)),
                  self.cam(9.0, (0, 0.4), speed=2.5), run_time=0.5, rate_func=rate_functions.ease_out_back)
        if next_ep:
            nxt = glow_tex(Text(next_ep, font="Poppins", weight=BOLD, font_size=30, color=NEON), NEON, 8, 0.3)\
                .move_to(v(0, -1.75)).set_z_index(14)
            self.play(FadeIn(nxt, shift=UP * 0.2), run_time=0.4)
        self.play(logo.animate(rate_func=there_and_back).scale(1.05), plate.animate(rate_func=there_and_back).scale(1.05),
                  run_time=0.8)
        self.wait(1.4)
        json.dump(self.lines_said, open(os.path.join(self.VO_DIR, "said.json"), "w"))
