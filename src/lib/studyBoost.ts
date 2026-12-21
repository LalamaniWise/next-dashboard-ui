import "server-only";
import prisma from "./prisma";
import { XP_PER_MARK } from "./quizzes";

// STREAKS, THE WEEKLY LEADERBOARD AND "WORK ON THESE"
// A learning day is a South African day on which the learner handed in a
// test or a practice round. XP is the same as on tests (10 per mark); a
// practice round earns 5 XP per right answer, counting only the best round
// per paper each week, so nobody climbs by repeating one paper.

export const PRACTICE_XP = 5;
const DAY = 864e5;
const SA = 2 * 3600 * 1000;
const dayKey = (d: Date) => new Date(d.getTime() + SA).toISOString().slice(0, 10);

export const streakOf = async (studentId: string, now = new Date()) => {
  const since = new Date(now.getTime() - 400 * DAY);
  const [tests, practice] = await Promise.all([
    prisma.quizAttempt.findMany({ where: { studentId, createdAt: { gte: since } }, select: { createdAt: true } }),
    prisma.practiceAttempt.findMany({ where: { studentId, createdAt: { gte: since } }, select: { createdAt: true } }),
  ]);
  const days = new Set([...tests, ...practice].map((a) => dayKey(a.createdAt)));
  const today = dayKey(now);
  const doneToday = days.has(today);
  // A streak is still alive until the end of the day after the last learning day
  let streak = 0;
  for (let d = new Date(now.getTime() - (doneToday ? 0 : DAY)); days.has(dayKey(d)); d = new Date(d.getTime() - DAY)) streak++;
  return { streak, doneToday };
};

// Monday 00:00 in South Africa
export const weekStart = (now = new Date()) => {
  const sa = new Date(now.getTime() + SA);
  const monday = Date.UTC(sa.getUTCFullYear(), sa.getUTCMonth(), sa.getUTCDate()) - ((sa.getUTCDay() + 6) % 7) * DAY;
  return new Date(monday - SA);
};

export const initialName = (name: string, surname: string) => `${name.trim()} ${surname.trim().charAt(0).toUpperCase()}.`;

export type BoardRow = { id: string; label: string; xp: number; rank: number; you: boolean };

// This week's XP for every learner in a grade, highest first
export const weeklyBoard = async (gradeId: number, viewerId: string | null, now = new Date()) => {
  const from = weekStart(now);
  const learners = await prisma.student.findMany({
    where: { gradeId },
    select: {
      id: true, name: true, surname: true, hideFromLeaderboard: true,
      quizAttempts: { where: { createdAt: { gte: from } }, select: { score: true } },
      practiceAttempts: { where: { createdAt: { gte: from } }, select: { paperId: true, score: true } },
    },
  });
  const rows = learners
    .map((l) => {
      const best = new Map<number, number>();
      for (const p of l.practiceAttempts) best.set(p.paperId, Math.max(best.get(p.paperId) ?? 0, p.score));
      const xp =
        l.quizAttempts.reduce((a, q) => a + q.score * XP_PER_MARK, 0) +
        [...best.values()].reduce((a, s) => a + s * PRACTICE_XP, 0);
      return { ...l, xp };
    })
    .filter((l) => l.xp > 0)
    .sort((a, b) => b.xp - a.xp);
  let rank = 0;
  let last = -1;
  const ranked: BoardRow[] = rows.map((l, i) => {
    if (l.xp !== last) rank = i + 1;
    last = l.xp;
    return {
      id: l.id,
      label: l.id === viewerId ? "You" : l.hideFromLeaderboard ? "A learner" : initialName(l.name, l.surname),
      xp: l.xp,
      rank,
      you: l.id === viewerId,
    };
  });
  return { rows: ranked, learners: learners.length };
};

export type WeakTopic = { quizId: number; title: string; subject: string; percent: number; href: string | null; hrefLabel: string };

// Tests from the last four months where the learner got under 60%, lowest
// first, with where to go back to
export const weakTopics = async (studentId: string, take = 4, now = new Date()) => {
  const attempts = await prisma.quizAttempt.findMany({
    where: { studentId, createdAt: { gte: new Date(now.getTime() - 120 * DAY) } },
    select: {
      score: true,
      total: true,
      quiz: {
        select: {
          id: true, title: true, videoId: true, materialId: true,
          video: { select: { title: true, subjectName: true } },
          material: { select: { title: true, subject: { select: { name: true } } } },
          subject: { select: { name: true } },
        },
      },
    },
  });
  return attempts
    .filter((a) => a.total > 0 && a.score / a.total < 0.6)
    .map((a): WeakTopic => {
      const q = a.quiz;
      return {
        quizId: q.id,
        title: q.video?.title ?? q.material?.title ?? q.title,
        subject: q.subject?.name ?? q.video?.subjectName ?? q.material?.subject.name ?? "",
        percent: Math.round((a.score / a.total) * 100),
        href: q.videoId ? `/list/videos/${q.videoId}` : q.materialId ? "/list/learning" : null,
        hrefLabel: q.videoId ? "Rewatch the lesson" : q.materialId ? "Reread the material" : "",
      };
    })
    .sort((a, b) => a.percent - b.percent)
    .slice(0, take);
};
