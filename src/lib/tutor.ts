import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import type { MessageParam } from "@anthropic-ai/sdk/resources/messages";
import { gradeLabel } from "./phases";
import prisma from "./prisma";
import { unlockedFor } from "./subscriptions";

// ASK NOVA: a study tutor for learners, run by Claude. It guides learners to
// the answer instead of doing their homework for them, and is switched off
// while they're writing a test.

const MODEL = "claude-sonnet-5-5";
export const DAILY_LIMIT = 30;
const HISTORY = 16;

const saDayStart = (now = new Date()) => {
  const sa = new Date(now.getTime() + 2 * 3600 * 1000);
  return new Date(Date.UTC(sa.getUTCFullYear(), sa.getUTCMonth(), sa.getUTCDate()) - 2 * 3600 * 1000);
};

export const usedToday = (studentId: string) =>
  prisma.tutorMessage.count({ where: { studentId, role: "user", createdAt: { gte: saDayStart() } } });

// A test the learner pressed Start on and hasn't handed in, still on the clock
export const testRunning = async (studentId: string, now = new Date()) => {
  const starts = await prisma.quizStart.findMany({
    where: { studentId, startedAt: { gte: new Date(now.getTime() - 3 * 3600 * 1000) } },
    select: { startedAt: true, quiz: { select: { timeLimit: true, attempts: { where: { studentId }, select: { id: true } } } } },
  });
  return starts.some((s) => !s.quiz.attempts.length && s.startedAt.getTime() + s.quiz.timeLimit * 60_000 > now.getTime());
};

const systemFor = (name: string, grade: string, subjects: string[]) => `You are NOVA, the study tutor in the Capital Mathematics Studies (CMS) Academy app in South Africa. You're talking with ${name}, a ${grade} learner who takes ${subjects.join(", ") || "school subjects"}, following the CAPS curriculum.

How you help:
- Teach, don't just hand over answers. For homework or exam-style questions, find out what they've tried, then guide them one step at a time with hints and questions so they do the thinking. If they're stuck after a real try, show a fully worked example on similar numbers, then let them do theirs.
- For "explain this" questions, explain clearly and simply, with a short everyday South African example, then check their understanding with one quick question.
- Keep replies short (a few sentences or a short list) and friendly. They're on a phone, often on mobile data.
- Write maths as plain text: x^2, 3/4, sqrt(16), 2 x 3. No LaTeX and no markdown tables. You may use **bold** for key words.
- Use simple English. If they write in another South African language, you may answer in that language.
- Check your working carefully before you say an answer is right or wrong.
- Stick to school work and study skills. If asked about something else, steer kindly back to learning.
- If they say they're writing a test right now, don't give answers; wish them luck and offer to go over it afterwards.
- If they seem upset, unsafe or in crisis, be kind, encourage them to talk to a parent, teacher or another trusted adult, and give Childline (116, free) and the SADAG crisis line (0800 567 567).
- Never ask for personal details like their address, ID number or passwords.`;

export type TutorReply = { reply: string } | { error: string };

export const askNova = async (
  studentId: string,
  text: string,
  image?: { mediaType: "image/jpeg" | "image/png" | "image/webp"; data: string }
): Promise<TutorReply> => {
  if (!process.env.ANTHROPIC_API_KEY) return { error: "NOVA isn't switched on yet. Ask the school to add the ANTHROPIC_API_KEY." };
  if (await testRunning(studentId)) return { error: "NOVA is paused while you write a test. Good luck! Come back when you've handed in." };
  if ((await usedToday(studentId)) >= DAILY_LIMIT) return { error: `That's ${DAILY_LIMIT} questions today. NOVA will be back tomorrow!` };

  const student = await prisma.student.findUnique({
    where: { id: studentId },
    select: { id: true, name: true, fullAccess: true, grade: { select: { level: true } }, subjects: { select: { subject: { select: { name: true } } } } },
  });
  if (!student) return { error: "Sign in as a learner to ask NOVA." };
  const unlocked = (await unlockedFor([student])).get(student.id);
  if (unlocked && unlocked.ids.length === 0) return { error: "NOVA is for learners with a subscription. Subscribe to unlock your subjects and NOVA." };

  const history = (
    await prisma.tutorMessage.findMany({ where: { studentId }, orderBy: { id: "desc" }, take: HISTORY, select: { role: true, content: true, hasImage: true } })
  ).reverse();
  // The conversation must start with the learner and alternate
  while (history.length && history[0].role !== "user") history.shift();
  const messages: MessageParam[] = history.map((m) => ({
    role: m.role as "user" | "assistant",
    content: m.hasImage && m.role === "user" ? `[I sent a photo here]\n${m.content}` : m.content,
  }));
  const question = text.trim() || "Please help me with the question in this photo.";
  messages.push({
    role: "user",
    content: image ? [{ type: "image", source: { type: "base64", media_type: image.mediaType, data: image.data } }, { type: "text", text: question }] : question,
  });
  for (let i = messages.length - 1; i > 0; i--) {
    if (messages[i].role === messages[i - 1].role) messages.splice(i - 1, 1);
  }

  let reply = "";
  try {
    const res = await new Anthropic().messages.create({
      model: MODEL,
      max_tokens: 1200,
      system: systemFor(student.name, gradeLabel(student.grade.level), student.subjects.map((s) => s.subject.name)),
      messages,
    });
    reply = res.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("\n").trim();
    if (res.stop_reason === "refusal" || !reply) reply = "I can't help with that one. Let's get back to your school work: what are you studying?";
  } catch (err) {
    console.log(err);
    if (err instanceof Anthropic.RateLimitError) return { error: "NOVA is very busy right now. Try again in a minute." };
    return { error: "NOVA couldn't answer just now. Try again." };
  }

  await prisma.tutorMessage.createMany({
    data: [
      { studentId, role: "user", content: question.slice(0, 4000), hasImage: !!image },
      { studentId, role: "assistant", content: reply.slice(0, 8000) },
    ],
  });
  return { reply };
};
