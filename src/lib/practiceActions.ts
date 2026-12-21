"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { auth } from "./auth";
import { mayPractise } from "./practice";
import prisma from "./prisma";
import { canPractise, startPractice, writePractice } from "./quizGenerator";

const admin = async () => (await auth()).role === "admin";
const refresh = (id: number) => {
  revalidatePath("/list/past-papers");
  revalidatePath("/list/practice");
  revalidatePath(`/list/practice/${id}`);
};

// Admin: have Claude write (or rewrite) practice questions for a paper
export const makePractice = async (paperId: number): Promise<{ error?: string }> => {
  if (!(await admin())) return { error: "Only admins can do that." };
  const paper = await prisma.pastPaper.findUnique({ where: { id: paperId }, select: { paperFile: true, paperUrl: true } });
  if (!paper) return { error: "That paper was removed." };
  if (!canPractise(paper)) return { error: "Upload the PDF (or link straight to a .pdf) to make practice from it." };
  const started = await startPractice(paperId);
  if ("error" in started) return started;
  after(async () => {
    await writePractice(paperId);
    refresh(paperId);
  });
  refresh(paperId);
  return {};
};

export const publishPractice = async (paperId: number, on: boolean) => {
  if (!(await admin())) return;
  const count = await prisma.practiceQuestion.count({ where: { paperId } });
  if (on && count === 0) return;
  await prisma.pastPaper.update({ where: { id: paperId }, data: { practiceStatus: on ? "PUBLISHED" : "PENDING" } });
  refresh(paperId);
};

export const removePracticeQuestion = async (paperId: number, questionId: number) => {
  if (!(await admin())) return;
  await prisma.practiceQuestion.deleteMany({ where: { id: questionId, paperId } });
  refresh(paperId);
};

export type PracticeResult = {
  score: number;
  total: number;
  results: { id: number; chosen: number | null; answer: number; explanation: string | null }[];
};

// Learner: hand in a practice round. It's marked straight away and never
// counts as a test mark; they can go again as often as they like.
export const submitPractice = async (paperId: number, answers: Record<number, number>): Promise<PracticeResult | { error: string }> => {
  const { userId, role } = await auth();
  if (!userId || role !== "student") return { error: "Sign in as a learner to practise." };
  if (!(await mayPractise(userId, paperId))) return { error: "This practice isn't open for you. Check your subscription." };
  const questions = await prisma.practiceQuestion.findMany({ where: { paperId }, orderBy: { position: "asc" } });
  if (questions.length === 0) return { error: "This practice has no questions yet." };
  const results = questions.map((q) => {
    const chosen = Number.isInteger(answers[q.id]) ? answers[q.id] : null;
    return { id: q.id, chosen, answer: q.answer, explanation: q.explanation };
  });
  const score = results.filter((r) => r.chosen === r.answer).length;
  await prisma.practiceAttempt.create({ data: { paperId, studentId: userId, score, total: questions.length } });
  revalidatePath("/list/practice");
  revalidatePath("/student");
  return { score, total: questions.length, results };
};
