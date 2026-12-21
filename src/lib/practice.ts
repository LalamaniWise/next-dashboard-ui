import "server-only";
import prisma from "./prisma";
import { unlockedFor } from "./subscriptions";

// The published practice papers a learner may use: their grade (or papers
// for several grades), their subjects, and only subjects they've unlocked
export const practiceFor = async (studentId: string) => {
  const student = await prisma.student.findUnique({
    where: { id: studentId },
    select: { id: true, fullAccess: true, grade: { select: { level: true } }, subjects: { select: { subject: { select: { name: true } } } } },
  });
  if (!student) return { papers: [], locked: [] as string[] };
  const unlocked = (await unlockedFor([student])).get(student.id);
  const own = student.subjects.map((s) => s.subject.name);
  const papers = await prisma.pastPaper.findMany({
    where: {
      practiceStatus: "PUBLISHED",
      OR: [{ grade: student.grade.level }, { grade: null }],
      ...(student.fullAccess ? {} : { subject: { in: own } }),
    },
    select: {
      id: true, title: true, subject: true, year: true, session: true, grade: true,
      _count: { select: { practiceQuestions: true } },
      practiceAttempts: { where: { studentId }, select: { score: true, total: true }, orderBy: { createdAt: "desc" } },
    },
    orderBy: [{ subject: "asc" }, { year: { sort: "desc", nulls: "last" } }, { title: "asc" }],
  });
  const open = (subject: string | null) => !unlocked || !subject || unlocked.names.includes(subject);
  return {
    papers: papers.filter((p) => open(p.subject)),
    locked: [...new Set(papers.filter((p) => !open(p.subject)).map((p) => p.subject!))],
  };
};

export const mayPractise = async (studentId: string, paperId: number) =>
  (await practiceFor(studentId)).papers.some((p) => p.id === paperId);
