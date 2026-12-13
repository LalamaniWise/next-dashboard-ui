import "server-only";
import { jwtVerify, SignJWT } from "jose";
import { MILESTONES } from "./quizzes";

// A milestone a learner shares on social media. The share link carries it,
// signed, so the public page needs no lookup and nobody can make one up.
// It holds only what the public page shows: first name and surname
// initial, never the learner's id or anything else about them.
export type Achievement = {
  name: string;
  grade: number;
  subject: string;
  term: string;
  // One of the MILESTONES percents
  milestone: number;
  xp: number;
  totalXp: number;
};

const key = () => {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET is not set in .env");
  // Its own key, so a share link can never pass as a session
  return new TextEncoder().encode(`${secret}:achievement-share`);
};

// Short keys keep the link short
export const shareToken = (a: Achievement) =>
  new SignJWT({ n: a.name, g: a.grade, s: a.subject, t: a.term, m: a.milestone, x: a.xp, tx: a.totalXp })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .sign(key());

export const readShareToken = async (token: string): Promise<Achievement | null> => {
  try {
    const { payload: p } = await jwtVerify(decodeURIComponent(token), key(), { algorithms: ["HS256"] });
    if (
      typeof p.n !== "string" || typeof p.s !== "string" || typeof p.t !== "string" ||
      typeof p.g !== "number" || typeof p.m !== "number" || typeof p.x !== "number" || typeof p.tx !== "number" ||
      !MILESTONES.some((m) => m.percent === p.m)
    ) {
      return null;
    }
    return { name: p.n, grade: p.g, subject: p.s, term: p.t, milestone: p.m, xp: p.x, totalXp: p.tx };
  } catch {
    return null;
  }
};

// "Thandi M.": enough to celebrate, without the full name of a minor
export const shareName = (name: string, surname: string) => `${name.trim()} ${surname.trim().charAt(0)}.`;

const HEADLINES: Record<number, string> = {
  25: "got started on",
  50: "unlocked the term exam in",
  70: "earned a Certificate of Completion in",
  100: "scored full marks in",
};

export const achievementHeadline = (a: Achievement) => `${a.name} ${HEADLINES[a.milestone] ?? "reached a milestone in"}`;

export const achievementCourse = (a: Achievement) =>
  `${a.grade === 0 ? "Grade R" : `Grade ${a.grade}`} ${a.subject} · ${a.term}`;

// The text that goes with the link on WhatsApp, X and so on
export const shareText = (a: Achievement, school: string) =>
  `${achievementHeadline(a)} ${a.grade === 0 ? "Grade R" : `Grade ${a.grade}`} ${a.subject} (${a.term}) with ${school}! ${a.xp} XP earned.`;
