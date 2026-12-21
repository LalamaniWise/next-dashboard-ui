import "server-only";
import prisma from "./prisma";
import { getSettings } from "./schoolSettings";

// SUBSCRIPTIONS
// From Setting.subscriptionsFrom, a learner sees lesson videos, study
// material and tests only for subjects they've unlocked: with a paid
// subscription (R50 for 3 subjects, R100 for 6), or all their own subjects
// when they paid the registration fee (Student.subscriptionExempt).
// Full-access (demo) learners, and everyone before that date, see what
// they always saw.

export const PLAN_SIZES = [3, 6] as const;
export type PlanSize = (typeof PLAN_SIZES)[number];

export const planPrice = (settings: { subscription3Price: number; subscription6Price: number }, size: PlanSize) =>
  size === 3 ? settings.subscription3Price : settings.subscription6Price;

// The subjects a learner has unlocked. Missing means nothing is locked.
export type Unlocked = { ids: number[]; names: string[] };

export const subscriptionsActive = (settings: { subscriptionsFrom: Date | null }, now = new Date()) =>
  !!settings.subscriptionsFrom && settings.subscriptionsFrom <= now;

// Unlocked subjects for each learner, by id. Learners missing from the map
// (or every learner, before subscriptions start) have nothing locked.
export const unlockedFor = async (
  students: { id: string; fullAccess?: boolean }[],
  now = new Date()
): Promise<Map<string, Unlocked>> => {
  const result = new Map<string, Unlocked>();
  if (students.length === 0) return result;
  const settings = await getSettings();
  if (!subscriptionsActive(settings, now)) return result;

  const ids = students.filter((s) => !s.fullAccess).map((s) => s.id);
  if (ids.length === 0) return result;
  const [exempt, subs] = await Promise.all([
    prisma.student.findMany({ where: { id: { in: ids }, subscriptionExempt: true }, select: { id: true } }),
    prisma.subscription.findMany({
      where: { studentId: { in: ids }, status: "ACTIVE", startsAt: { lte: now }, expiresAt: { gt: now } },
      select: { studentId: true, subjects: { select: { subject: { select: { id: true, name: true } } } } },
    }),
  ]);
  const free = new Set(exempt.map((s) => s.id));
  for (const id of ids) {
    if (free.has(id)) continue;
    const subjects = new Map<number, string>();
    for (const sub of subs.filter((s) => s.studentId === id)) {
      for (const { subject } of sub.subjects) subjects.set(subject.id, subject.name);
    }
    result.set(id, { ids: [...subjects.keys()], names: [...subjects.values()] });
  }
  return result;
};

// Adds `unlocked` to each learner, for learnerWhere and learnerQuizWhere
export const withUnlocked = async <T extends { id: string; fullAccess?: boolean }>(
  students: T[]
): Promise<(T & { unlocked?: Unlocked })[]> => {
  const map = await unlockedFor(students);
  return students.map((s) => (map.has(s.id) ? { ...s, unlocked: map.get(s.id) } : s));
};

// What a learner's subscription page shows
export const subscriptionSummary = async (studentId: string, now = new Date()) => {
  const [settings, student, active] = await Promise.all([
    getSettings(),
    prisma.student.findUnique({
      where: { id: studentId },
      select: {
        id: true,
        name: true,
        surname: true,
        fullAccess: true,
        subscriptionExempt: true,
        gradeId: true,
        subjects: { select: { subject: { select: { id: true, name: true } } } },
      },
    }),
    prisma.subscription.findMany({
      where: { studentId, status: "ACTIVE", expiresAt: { gt: now } },
      include: { subjects: { include: { subject: { select: { id: true, name: true } } } } },
      orderBy: { expiresAt: "desc" },
    }),
  ]);
  return { settings, student, active, on: subscriptionsActive(settings, now) };
};

// For pages showing lesson videos: the subjects the signed-in learner (or a
// parent's children together) unlocked. null means nothing is locked.
export const viewerUnlocked = async (role: string | undefined, userId: string | null): Promise<Unlocked | null> => {
  if (!userId || (role !== "student" && role !== "parent")) return null;
  const learners = await prisma.student.findMany({
    where: role === "student" ? { id: userId } : { parentId: userId },
    select: { id: true, fullAccess: true },
  });
  if (learners.length === 0) return null;
  const map = await unlockedFor(learners);
  if (learners.some((l) => !map.has(l.id))) return null;
  const ids = new Map<number, string>();
  for (const u of map.values()) u.ids.forEach((id, i) => ids.set(id, u.names[i]));
  return { ids: [...ids.keys()], names: [...ids.values()] };
};
