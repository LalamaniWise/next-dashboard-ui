import "server-only";
import { Prisma } from "@prisma/client";
import { learnerWhere } from "./materials";
import prisma from "./prisma";
import { withUnlocked, type Unlocked } from "./subscriptions";

// Each question is worth this many marks, and a test has 10 to 20 of them,
// so every test is out of 20 to 40
export const MARKS_PER_QUESTION = 2;
export const MIN_QUESTIONS = 10;
export const MAX_QUESTIONS = 20;

// Memos are the answers to a question paper, so they don't get a test
export const TESTED_MATERIAL_TYPES = ["STUDY_MATERIAL", "QUESTION_PAPER", "PICTURE"] as const;

export const parseOptions = (options: string): string[] => {
  try {
    const list = JSON.parse(options);
    return Array.isArray(list) ? list.map(String) : [];
  } catch {
    return [];
  }
};

export type QuizLearner = {
  id: string;
  name: string;
  surname: string;
  gradeId: number;
  grade: { level: number };
  subjects: { subjectId: number }[];
  fullAccess?: boolean;
  // Set once subscriptions start: only these subjects' tests are open
  unlocked?: Unlocked;
};

export const learnerSelect = {
  id: true,
  name: true,
  surname: true,
  gradeId: true,
  grade: { select: { level: true } },
  subjects: { select: { subjectId: true } },
  fullAccess: true,
} as const;

// Published tests a learner may take: those for videos published to their
// grade, for materials they can download, and their grade's term exams in
// the subjects they registered for. A full-access (demo) learner gets every
// published test.
export const learnerQuizWhere = (student: QuizLearner): Prisma.QuizWhereInput =>
  student.fullAccess
    ? { status: "PUBLISHED" }
    : {
        status: "PUBLISHED",
        OR: [
          {
            video: {
              status: "PUBLISHED",
              grades: { some: { level: student.grade.level } },
              ...(student.unlocked && { subjectName: { in: student.unlocked.names } }),
            },
          },
          { material: learnerWhere(student) },
          {
            termId: { not: null },
            gradeId: student.gradeId,
            ...(student.subjects.length > 0 && { subjectId: { in: student.subjects.map((s) => s.subjectId) } }),
            ...(student.unlocked && { AND: [{ subjectId: { in: student.unlocked.ids } }] }),
          },
        ],
      };

// A term exam is a quiz with no video or material behind it
export const isTermExam = (quiz: { videoId: number | null; materialId: number | null }) =>
  quiz.videoId === null && quiz.materialId === null;

// Tests that count towards a term: those whose video or material was put in
// it, its term exams, and, for content not given a term, tests first
// published during it
export const inTermWhere = (term: { id: number; startDate: Date; endDate: Date }): Prisma.QuizWhereInput => ({
  OR: [
    { termId: term.id },
    { video: { is: { termId: term.id } } },
    { material: { is: { termId: term.id } } },
    {
      termId: null,
      publishedAt: { gte: term.startDate, lte: term.endDate },
      OR: [{ video: { is: { termId: null } } }, { material: { is: { termId: null } } }],
    },
  ],
});

// The students whose tests the user can see: a student themself, or a
// parent's children. Staff get null, meaning every test.
export const quizLearnersFor = async (
  role: string | undefined,
  userId: string | null
): Promise<QuizLearner[] | null> => {
  if (role === "admin" || role === "teacher") return null;
  if (!userId) return [];
  if (role === "student") {
    return withUnlocked(await prisma.student.findMany({ where: { id: userId }, select: learnerSelect }));
  }
  if (role === "parent") {
    return withUnlocked(
      await prisma.student.findMany({
        where: { parentId: userId },
        select: learnerSelect,
        orderBy: { name: "asc" },
      })
    );
  }
  return [];
};

// One learner the user may see the progress of: themself, a parent's own
// child, or for staff any learner. null when it isn't allowed.
export const viewableLearner = async (
  role: string | undefined,
  userId: string | null,
  studentId: string | undefined
): Promise<QuizLearner | null> => {
  if (!userId || !studentId) return null;
  const learner = await prisma.student.findUnique({
    where: { id: studentId },
    select: { ...learnerSelect, parentId: true },
  });
  if (!learner) return null;
  const allowed =
    role === "admin" ||
    role === "teacher" ||
    (role === "student" && learner.id === userId) ||
    (role === "parent" && learner.parentId === userId);
  return allowed ? learner : null;
};

// Every term, newest first, for the term pickers
export const termOptions = () =>
  prisma.term.findMany({ orderBy: { startDate: "desc" }, select: { id: true, name: true } });

// The term running today, or the last one that has started. Before the
// first term starts (e.g. the holidays before a new school year), the next
// one, so learners can already work towards it.
export const currentTerm = async () =>
  (await prisma.term.findFirst({
    where: { startDate: { lte: new Date() }, endDate: { gte: new Date() } },
    orderBy: { startDate: "desc" },
  })) ??
  (await prisma.term.findFirst({
    where: { startDate: { lte: new Date() } },
    orderBy: { startDate: "desc" },
  })) ??
  (await prisma.term.findFirst({
    where: { startDate: { gt: new Date() } },
    orderBy: { startDate: "asc" },
  }));

// XP: every mark a learner gets on a test is worth this much. A term's
// learning XP is all the XP its tests and exams are worth.
export const XP_PER_MARK = 10;
// A subject's term exam opens once a learner has this share of the XP of
// its term's tests, so they've done most of the work first
export const EXAM_UNLOCK_PERCENT = 50;
// More than this share of a subject's learning XP for the term earns the
// certificate of completion
export const CERTIFICATE_PERCENT = 70;
// A term exam draws this many questions from the term's tests
export const EXAM_QUESTIONS = 25;
export const MIN_EXAM_QUESTIONS = 10;

// The milestones in every subject, every term
export const MILESTONES = [
  { percent: 25, label: "Getting started" },
  { percent: EXAM_UNLOCK_PERCENT, label: "Term exam unlocked" },
  { percent: CERTIFICATE_PERCENT, label: "Certificate of completion", moreThan: true },
  { percent: 100, label: "Full marks" },
] as const;

export const milestoneReached = (m: (typeof MILESTONES)[number], earned: number, total: number) =>
  total > 0 && ("moreThan" in m ? earned * 100 > m.percent * total : earned * 100 >= m.percent * total);

export type ProgressItem = {
  quizId: number;
  title: string;
  kind: "video" | "material" | "exam";
  marks: number;
  // null until taken
  score: number | null;
};

export type SubjectProgress = {
  name: string;
  // null for a video subject with no matching subject in the school's list
  subjectId: number | null;
  earned: number;
  total: number;
  percent: number;
  // The tests alone, without the term exam, which decide when it opens
  testEarned: number;
  testTotal: number;
  examUnlocked: boolean;
  certified: boolean;
  items: ProgressItem[];
};

export type Readiness = {
  earned: number;
  total: number;
  // null when no tests were published in the term
  percent: number | null;
  taken: number;
  tests: number;
  subjects: SubjectProgress[];
};

// Rounded down, so "70%" never shows for someone just short of it
const percentOf = (earned: number, total: number) => (total ? Math.floor((earned / total) * 100) : 0);

export const xpOf = (marks: number) => marks * XP_PER_MARK;

// How ready a learner is for the term's tests and exams: the marks they got
// out of the marks for every test published to them that term. Tests they
// haven't taken count as zero, so the figure only reaches 100% when they've
// done all the work.
export const termReadiness = async (
  student: QuizLearner,
  term: { id: number; startDate: Date; endDate: Date }
): Promise<Readiness> => {
  const quizzes = await prisma.quiz.findMany({
    where: { AND: [learnerQuizWhere(student), inTermWhere(term)] },
    select: {
      id: true,
      title: true,
      videoId: true,
      materialId: true,
      video: { select: { subjectName: true } },
      material: { select: { subject: { select: { id: true, name: true } } } },
      subject: { select: { id: true, name: true } },
      questions: { select: { marks: true } },
      attempts: { where: { studentId: student.id }, select: { score: true } },
    },
    orderBy: { publishedAt: "asc" },
  });
  // Videos only carry their subject's name
  const subjectIds = new Map(
    (await prisma.subject.findMany({ select: { id: true, name: true } })).map((s) => [s.name, s.id])
  );

  const bySubject = new Map<string, SubjectProgress>();
  let taken = 0;
  let tests = 0;
  for (const q of quizzes) {
    const marks = q.questions.reduce((sum, question) => sum + question.marks, 0);
    if (marks === 0) continue;
    tests++;
    const score = q.attempts[0]?.score ?? null;
    if (score !== null) taken++;
    const name = q.subject?.name ?? q.video?.subjectName ?? q.material?.subject.name ?? "Other";
    const subject =
      bySubject.get(name) ??
      ({
        name,
        subjectId: subjectIds.get(name) ?? null,
        earned: 0,
        total: 0,
        percent: 0,
        testEarned: 0,
        testTotal: 0,
        examUnlocked: false,
        certified: false,
        items: [],
      } satisfies SubjectProgress);
    const exam = isTermExam(q);
    subject.earned += score ?? 0;
    subject.total += marks;
    if (!exam) {
      subject.testEarned += score ?? 0;
      subject.testTotal += marks;
    }
    subject.items.push({ quizId: q.id, title: q.title, kind: exam ? "exam" : q.video ? "video" : "material", marks, score });
    bySubject.set(name, subject);
  }

  const subjects = [...bySubject.values()]
    .map((s) => ({
      ...s,
      percent: percentOf(s.earned, s.total),
      examUnlocked: s.testEarned * 100 >= EXAM_UNLOCK_PERCENT * s.testTotal && s.testTotal > 0,
      certified: s.earned * 100 > CERTIFICATE_PERCENT * s.total,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
  const earned = subjects.reduce((sum, s) => sum + s.earned, 0);
  const total = subjects.reduce((sum, s) => sum + s.total, 0);

  return { earned, total, percent: total ? percentOf(earned, total) : null, taken, tests, subjects };
};

// Whether a learner may sit a term exam yet: it opens once they have
// enough XP from that term's tests in the subject
export const termExamOpen = async (
  student: QuizLearner,
  exam: { termId: number | null; subjectId: number | null }
) => {
  if (exam.termId === null || exam.subjectId === null) return true;
  const term = await prisma.term.findUnique({ where: { id: exam.termId } });
  if (!term) return false;
  const progress = await termReadiness(student, term);
  return progress.subjects.some((s) => s.subjectId === exam.subjectId && s.examUnlocked);
};

// Words for a readiness figure, so learners and parents know what it means
export const readinessBand = (percent: number) =>
  percent >= 80
    ? { label: "Ready", style: "bg-green-100 text-green-800" }
    : percent >= 60
    ? { label: "Nearly ready", style: "bg-lamaSkyLight text-sky-800" }
    : percent >= 40
    ? { label: "Needs more work", style: "bg-lamaYellowLight text-amber-800" }
    : { label: "Not ready yet", style: "bg-red-100 text-red-700" };
