"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { z } from "zod";
import { auth } from "./auth";
import prisma from "./prisma";
import { withUnlocked } from "./subscriptions";
import { missingQuizSources, QuizSource, startQuiz, writeQuiz } from "./quizGenerator";
import { canUploadFor } from "./materials";
import {
  EXAM_QUESTIONS,
  inTermWhere,
  isTermExam,
  learnerQuizWhere,
  learnerSelect,
  MIN_EXAM_QUESTIONS,
  parseOptions,
  termExamOpen,
} from "./quizzes";

type State = { success: boolean; error: boolean; message?: string };

const fail = (message: string): State => ({ success: false, error: true, message });
const done = (message?: string): State => ({ success: true, error: false, message });

const isStaff = (role: string | undefined) => role === "admin" || role === "teacher";

// A whole test is out of 20 to 40 marks, and a term exam out of up to 60
const MIN_MARKS = 20;
const MAX_MARKS = 40;
const MAX_EXAM_MARKS = 60;

// Tests in "Learning by grade" and on lesson pages, the dashboards (readiness)
// and the Tests list all change together
const refresh = () => {
  revalidatePath("/list/tests", "layout");
  revalidatePath("/list/learning");
  revalidatePath("/student");
  revalidatePath("/parent");
  revalidatePath("/list/progress");
};

const sourceSchema = z.object({
  kind: z.enum(["video", "material"]),
  id: z.coerce.number().int().min(1),
});

const toSource = ({ kind, id }: z.infer<typeof sourceSchema>): QuizSource =>
  kind === "video" ? { videoId: id } : { materialId: id };

// Has Claude write (or rewrite) the test for one video or material. It runs
// after the page answers; the page shows it as being written meanwhile.
export const writeTest = async (_state: State, formData: FormData): Promise<State> => {
  const { userId, role } = await auth();
  if (!userId || !isStaff(role)) return fail("Only admins and teachers can write tests.");
  const parsed = sourceSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fail("Unknown video or material.");
  const source = toSource(parsed.data);

  const started = await startQuiz(source);
  if ("error" in started) return fail(started.error);
  after(async () => {
    await writeQuiz(started.id, source);
    refresh();
  });
  refresh();
  return done("Claude is writing the test. It takes a minute or two.");
};

// Up to this many at a time, so one click doesn't run past the server's time limit
const MISSING_BATCH = 4;

// Writes tests for published videos and materials that don't have one yet,
// such as those added before tests existed
export const writeMissingTests = async (_state: State, _formData: FormData): Promise<State> => {
  const { userId, role } = await auth();
  if (!userId || !isStaff(role)) return fail("Only admins and teachers can write tests.");

  const sources = await missingQuizSources(MISSING_BATCH);
  if (sources.length === 0) return done("Every video and material already has a test.");
  const started: { id: number; source: QuizSource }[] = [];
  for (const source of sources) {
    const result = await startQuiz(source);
    if ("id" in result) started.push({ id: result.id, source });
  }
  after(async () => {
    for (const { id, source } of started) {
      await writeQuiz(id, source);
      refresh();
    }
  });
  refresh();
  return done(
    `Claude is writing ${started.length} test${started.length === 1 ? "" : "s"}. Click again afterwards for the rest.`
  );
};

// Teachers and admins publish a test once they've checked it. It counts
// towards the term in which it was first published.
export const publishTest = async (_state: State, formData: FormData): Promise<State> => {
  const { userId, role } = await auth();
  if (!userId || !isStaff(role)) return fail("Only admins and teachers can publish tests.");
  const id = Number(formData.get("id"));
  const publish = formData.get("publish") === "1";
  const quiz = Number.isInteger(id)
    ? await prisma.quiz.findUnique({
        where: { id },
        select: {
          status: true,
          publishedAt: true,
          videoId: true,
          materialId: true,
          questions: { select: { marks: true } },
        },
      })
    : null;
  if (!quiz) return fail("That test was removed.");
  const maxMarks = isTermExam(quiz) ? MAX_EXAM_MARKS : MAX_MARKS;

  if (!publish) {
    if (quiz.status !== "PUBLISHED") return fail("That test isn't published.");
    await prisma.quiz.update({ where: { id }, data: { status: "PENDING" } });
    refresh();
    return done("Unpublished. Learners can't see it until you publish it again.");
  }

  if (quiz.status !== "PENDING") return fail("Only a written test that's waiting for review can be published.");
  const total = quiz.questions.reduce((sum, q) => sum + q.marks, 0);
  if (total < MIN_MARKS || total > maxMarks) {
    return fail(`A test must be out of ${MIN_MARKS} to ${maxMarks} marks; this one is out of ${total}.`);
  }
  await prisma.quiz.update({
    where: { id },
    data: { status: "PUBLISHED", publishedAt: quiz.publishedAt ?? new Date() },
  });
  refresh();
  return done("Published. Learners can take it now.");
};

const questionSchema = z.object({
  id: z.coerce.number().int().min(1),
  question: z.string().trim().min(1, { message: "Write the question." }).max(1000),
  option0: z.string().trim().min(1, { message: "Fill in all four options." }).max(300),
  option1: z.string().trim().min(1, { message: "Fill in all four options." }).max(300),
  option2: z.string().trim().min(1, { message: "Fill in all four options." }).max(300),
  option3: z.string().trim().min(1, { message: "Fill in all four options." }).max(300),
  answer: z.coerce.number().int().min(0).max(3, { message: "Choose the correct option." }),
  explanation: z.string().trim().max(1000).optional().or(z.literal("")),
});

// Once a learner has taken a test its questions are fixed, so every
// learner's marks are for the same test
const editableQuestion = async (questionId: number) => {
  const question = await prisma.quizQuestion.findUnique({
    where: { id: questionId },
    select: { quizId: true, quiz: { select: { status: true, _count: { select: { attempts: true } } } } },
  });
  if (!question) return { error: "That question was removed." } as const;
  if (question.quiz._count.attempts) {
    return { error: "Learners have already taken this test, so it can't be changed." } as const;
  }
  return { question };
};

export const saveQuestion = async (_state: State, formData: FormData): Promise<State> => {
  const { userId, role } = await auth();
  if (!userId || !isStaff(role)) return fail("Only admins and teachers can change tests.");
  const parsed = questionSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Check the question.");
  const d = parsed.data;
  const options = [d.option0, d.option1, d.option2, d.option3];
  if (new Set(options).size < 4) return fail("The four options must all be different.");

  const found = await editableQuestion(d.id);
  if (!("question" in found) || !found.question) return fail(found.error ?? "That question was removed.");
  await prisma.quizQuestion.update({
    where: { id: d.id },
    data: {
      question: d.question,
      options: JSON.stringify(options),
      answer: d.answer,
      explanation: d.explanation || null,
    },
  });
  refresh();
  return done("Saved.");
};

export const deleteQuestion = async (_state: State, formData: FormData): Promise<State> => {
  const { userId, role } = await auth();
  if (!userId || !isStaff(role)) return fail("Only admins and teachers can change tests.");
  const id = Number(formData.get("id"));
  if (!Number.isInteger(id)) return fail("Unknown question.");
  const found = await editableQuestion(id);
  if (!("question" in found) || !found.question) return fail(found.error ?? "That question was removed.");
  const remaining = await prisma.quizQuestion.findMany({
    where: { quizId: found.question.quizId, id: { not: id } },
    select: { marks: true },
  });
  if (remaining.reduce((sum, q) => sum + q.marks, 0) < MIN_MARKS && found.question.quiz.status === "PUBLISHED") {
    return fail(`A published test needs at least ${MIN_MARKS} marks. Unpublish it first.`);
  }
  await prisma.quizQuestion.delete({ where: { id } });
  refresh();
  return done("Question removed.");
};

// Time limits teachers can set, in minutes
const MIN_TIME_LIMIT = 1;
const MAX_TIME_LIMIT = 180;
// Extra seconds allowed for a hand-in that left the browser at 0:00 but
// arrived late (a slow connection)
const LATE_GRACE_SECONDS = 60;

// Checks a learner may take this test now, and returns what's needed to
// start or hand it in
const takeableTest = async (userId: string, quizId: number) => {
  const found = await prisma.student.findUnique({ where: { id: userId }, select: learnerSelect });
  if (!found) return { error: "Your student account wasn't found." } as const;
  const [student] = await withUnlocked([found]);
  const quiz = await prisma.quiz.findFirst({
    where: { AND: [{ id: quizId }, learnerQuizWhere(student)] },
    select: {
      termId: true,
      subjectId: true,
      timeLimit: true,
      questions: { select: { id: true, answer: true, marks: true, options: true } },
    },
  });
  if (!quiz) return { error: "That test isn't available to you." } as const;
  if (!(await termExamOpen(student, quiz))) return { error: "This term exam isn't open to you yet." } as const;
  return { quiz } as const;
};

// A learner presses Start: the clock starts now, on the server, so
// refreshing or reopening the page doesn't give them more time
export const startTest = async (_state: State, formData: FormData): Promise<State> => {
  const { userId, role } = await auth();
  if (!userId || role !== "student") return fail("Only students can take tests.");
  const quizId = Number(formData.get("quizId"));
  if (!Number.isInteger(quizId)) return fail("Unknown test.");
  const found = await takeableTest(userId, quizId);
  if ("error" in found) return fail(found.error!);
  const handedIn = await prisma.quizAttempt.findUnique({
    where: { quizId_studentId: { quizId, studentId: userId } },
    select: { id: true },
  });
  if (handedIn) return fail("You've already handed in this test.");
  // Pressing Start twice keeps the first start time
  await prisma.quizStart.upsert({
    where: { quizId_studentId: { quizId, studentId: userId } },
    create: { quizId, studentId: userId },
    update: {},
  });
  refresh();
  return done();
};

// A learner hands in a test: it's marked here, never in the browser, and
// each learner gets one go so their readiness reflects what they knew.
// When the time is up, unanswered questions get no marks; a hand-in that
// arrives well after the time ran out is marked as if nothing was answered.
export const submitTest = async (_state: State, formData: FormData): Promise<State> => {
  const { userId, role } = await auth();
  if (!userId || role !== "student") return fail("Only students can take tests.");
  const quizId = Number(formData.get("quizId"));
  if (!Number.isInteger(quizId)) return fail("Unknown test.");

  const found = await takeableTest(userId, quizId);
  if ("error" in found) return fail(found.error!);
  const { quiz } = found;
  const start = await prisma.quizStart.findUnique({
    where: { quizId_studentId: { quizId, studentId: userId } },
    select: { startedAt: true },
  });
  if (!start) return fail("Press Start before answering the test.");

  const limit = quiz.timeLimit * 60;
  const elapsed = Math.floor((Date.now() - start.startedAt.getTime()) / 1000);
  const timeUp = elapsed >= limit - 5;
  // The test handed itself in because the learner left the screen again
  const leftScreen = formData.get("forced") === "left";
  const tooLate = elapsed > limit + LATE_GRACE_SECONDS;

  const answers: Record<number, number> = {};
  if (!tooLate) {
    for (const q of quiz.questions) {
      const chosen = formData.get(`q${q.id}`);
      if (chosen === null || chosen === "") {
        if (timeUp || leftScreen) continue;
        return fail("Answer every question before handing in.");
      }
      const index = Number(chosen);
      if (!Number.isInteger(index) || index < 0 || index >= parseOptions(q.options).length) {
        return fail("Answer every question before handing in.");
      }
      answers[q.id] = index;
    }
  }
  const score = quiz.questions.reduce((sum, q) => sum + (answers[q.id] === q.answer ? q.marks : 0), 0);
  const total = quiz.questions.reduce((sum, q) => sum + q.marks, 0);
  const count = (name: string) => Math.min(Math.max(Math.floor(Number(formData.get(name)) || 0), 0), 999);
  const away = count("awayCount");
  const phones = count("phoneCount");

  try {
    await prisma.quizAttempt.create({
      data: {
        quizId,
        studentId: userId,
        score,
        total,
        answers: JSON.stringify(answers),
        seconds: Math.min(elapsed, limit),
        awayCount: away,
        phoneCount: phones,
      },
    });
  } catch {
    // The unique index stops a second go, e.g. from a double click
    return fail("You've already handed in this test.");
  }
  refresh();
  if (tooLate) return done(`Time ran out before the test was handed in, so it was marked as not answered: ${score} out of ${total}.`);
  if (leftScreen) return done(`You left the test screen again, so it was handed in. You got ${score} out of ${total}.`);
  return done(timeUp ? `Time's up! You got ${score} out of ${total}.` : `You got ${score} out of ${total}.`);
};

// A teacher sets how many minutes learners get for a test
export const setTimeLimit = async (_state: State, formData: FormData): Promise<State> => {
  const { userId, role } = await auth();
  if (!userId || !isStaff(role)) return fail("Only admins and teachers can change a test's time limit.");
  const id = Number(formData.get("id"));
  const minutes = Number(formData.get("timeLimit"));
  if (!Number.isInteger(id)) return fail("Unknown test.");
  if (!Number.isInteger(minutes) || minutes < MIN_TIME_LIMIT || minutes > MAX_TIME_LIMIT) {
    return fail(`The time limit must be ${MIN_TIME_LIMIT} to ${MAX_TIME_LIMIT} minutes.`);
  }
  const quiz = await prisma.quiz.findUnique({ where: { id }, select: { id: true } });
  if (!quiz) return fail("That test was removed.");
  await prisma.quiz.update({ where: { id }, data: { timeLimit: minutes } });
  refresh();
  return done(`Learners now get ${minutes} minute${minutes === 1 ? "" : "s"} for this test.`);
};

const examSchema = z.object({
  termId: z.coerce.number().int().min(1, { message: "Choose a term." }),
  gradeId: z.coerce.number().int().min(1, { message: "Choose a grade." }),
  subjectId: z.coerce.number().int().min(1, { message: "Choose a subject." }),
});

// Random order, so each exam draws a different mix
const shuffle = <T,>(list: T[]) => {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
};

// Makes (or redraws) the term exam for one subject and grade: a random mix
// of the questions in that term's published tests, with the options in a
// new order. It waits for a teacher to check and publish it like any test.
export const makeTermExam = async (_state: State, formData: FormData): Promise<State> => {
  const { userId, role } = await auth();
  if (!userId || !isStaff(role)) return fail("Only admins and teachers can make term exams.");
  const parsed = examSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Check the form.");
  const { termId, gradeId, subjectId } = parsed.data;
  if (!(await canUploadFor(role, userId, subjectId))) return fail("You can only make exams for subjects you teach.");

  const [term, grade, subject] = await Promise.all([
    prisma.term.findUnique({ where: { id: termId } }),
    prisma.grade.findUnique({ where: { id: gradeId }, select: { level: true } }),
    prisma.subject.findUnique({ where: { id: subjectId }, select: { name: true } }),
  ]);
  if (!term || !grade || !subject) return fail("That term, grade or subject was removed.");

  const existing = await prisma.quiz.findUnique({
    where: { termId_subjectId_gradeId: { termId, subjectId, gradeId } },
    select: { id: true, _count: { select: { attempts: true } } },
  });
  if (existing?._count.attempts) return fail("Learners have already written this exam, so it can't be redrawn.");

  const sources = await prisma.quiz.findMany({
    where: {
      AND: [
        { status: "PUBLISHED" },
        inTermWhere(term),
        {
          OR: [
            { video: { is: { status: "PUBLISHED", subjectName: subject.name, grades: { some: { id: gradeId } } } } },
            { material: { is: { subjectId, OR: [{ gradeId }, { gradeId: null }] } } },
          ],
        },
      ],
    },
    select: { questions: true },
  });
  const pool = sources.flatMap((q) => q.questions);
  if (pool.length < MIN_EXAM_QUESTIONS) {
    return fail(
      `${term.name} has only ${pool.length} published test question${pool.length === 1 ? "" : "s"} for Grade ${grade.level} ${subject.name}. An exam needs at least ${MIN_EXAM_QUESTIONS}.`
    );
  }

  const questions = shuffle(pool)
    .slice(0, EXAM_QUESTIONS)
    .map((q, position) => {
      const options = parseOptions(q.options);
      const order = shuffle(options.map((_, i) => i));
      return {
        position,
        question: q.question,
        options: JSON.stringify(order.map((i) => options[i])),
        answer: order.indexOf(q.answer),
        marks: q.marks,
        explanation: q.explanation,
      };
    });

  const fields = {
    title: `${subject.name} ${term.name} exam`,
    status: "PENDING" as const,
    error: null,
    publishedAt: null,
    // Two minutes a question, at least 20 minutes
    timeLimit: Math.max(20, questions.length * 2),
  };
  if (existing) {
    await prisma.quiz.update({
      where: { id: existing.id },
      data: { ...fields, questions: { deleteMany: {}, create: questions } },
    });
  } else {
    await prisma.quiz.create({ data: { ...fields, termId, gradeId, subjectId, questions: { create: questions } } });
  }
  refresh();
  return done(`The exam has ${questions.length} questions. Check it, then publish it.`);
};

const testTermSchema = z.object({
  kind: z.enum(["video", "material"]),
  id: z.coerce.number().int().min(1),
  termId: z.union([z.literal(""), z.coerce.number().int().min(1)]),
});

// Puts a video or material, and so its test, in a term. Empty means the
// term its test was published in.
export const setTestTerm = async (_state: State, formData: FormData): Promise<State> => {
  const { userId, role } = await auth();
  if (!userId || !isStaff(role)) return fail("Only admins and teachers can change terms.");
  const parsed = testTermSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fail("Unknown video, material or term.");
  const { kind, id } = parsed.data;
  const termId = parsed.data.termId === "" ? null : parsed.data.termId;
  if (termId !== null && !(await prisma.term.findUnique({ where: { id: termId }, select: { id: true } }))) {
    return fail("That term was removed.");
  }
  const { count } =
    kind === "video"
      ? await prisma.video.updateMany({ where: { id }, data: { termId } })
      : await prisma.material.updateMany({ where: { id }, data: { termId } });
  if (count === 0) return fail(`That ${kind} was removed.`);
  refresh();
  return done("Term saved.");
};

const termSchema = z
  .object({
    name: z.string().trim().min(1, { message: "Name the term, e.g. Term 1 2027." }).max(60),
    startDate: z.coerce.date({ message: "Choose the first day of the term." }),
    endDate: z.coerce.date({ message: "Choose the last day of the term." }),
  })
  .refine((d) => d.endDate > d.startDate, {
    message: "The term must end after it starts.",
    path: ["endDate"],
  });

export const addTerm = async (_state: State, formData: FormData): Promise<State> => {
  const { userId, role } = await auth();
  if (!userId || role !== "admin") return fail("Only admins can set terms.");
  const parsed = termSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Check the term.");
  const { name, startDate } = parsed.data;
  // Include the whole last day
  const endDate = new Date(parsed.data.endDate.getTime() + 24 * 60 * 60 * 1000 - 1);

  const overlap = await prisma.term.findFirst({
    where: { startDate: { lte: endDate }, endDate: { gte: startDate } },
    select: { name: true },
  });
  if (overlap) return fail(`That overlaps ${overlap.name}.`);
  await prisma.term.create({ data: { name, startDate, endDate } });
  revalidatePath("/settings");
  refresh();
  return done("Term added.");
};

export const deleteTerm = async (_state: State, formData: FormData): Promise<State> => {
  const { userId, role } = await auth();
  if (!userId || role !== "admin") return fail("Only admins can set terms.");
  const id = Number(formData.get("id"));
  const { count } = await prisma.term.deleteMany({ where: { id: Number.isInteger(id) ? id : -1 } });
  if (count === 0) return fail("That term was already removed.");
  revalidatePath("/settings");
  refresh();
  return done("Term removed.");
};
