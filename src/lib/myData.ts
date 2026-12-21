import "server-only";
import prisma from "./prisma";

// POPIA right of access: everything the app holds about a learner, as a
// download. Secrets (password hashes, tokens, card authorisations) are left out.
const learnerData = async (id: string) => {
  const s = await prisma.student.findUnique({
    where: { id },
    select: {
      id: true, username: true, name: true, surname: true, email: true, phone: true, address: true, bloodType: true,
      sex: true, birthday: true, createdAt: true, studentNumber: true, referralCode: true, hideFromLeaderboard: true,
      grade: { select: { level: true } },
      class: { select: { name: true } },
      subjects: { select: { format: true, extraSessions: true, subject: { select: { name: true } } } },
      registration: { omit: { password: true } },
      attendances: { select: { date: true, present: true } },
      results: { select: { score: true, exam: { select: { title: true } }, assignment: { select: { title: true } } } },
      quizAttempts: { select: { score: true, total: true, seconds: true, createdAt: true, quiz: { select: { title: true } } } },
      practiceAttempts: { select: { score: true, total: true, createdAt: true, paper: { select: { title: true } } } },
      tutorMessages: { select: { role: true, content: true, hasImage: true, createdAt: true }, orderBy: { id: "asc" } },
      invoices: { select: { number: true, kind: true, period: true, issueDate: true, dueDate: true, total: true } },
      payments: { select: { amount: true, paidOn: true, method: true, reference: true } },
      subscriptions: {
        select: { status: true, amount: true, discount: true, paidAt: true, expiresAt: true, autoRenew: true, cardLabel: true, subjects: { select: { subject: { select: { name: true } } } } },
      },
    },
  });
  return s;
};


export const exportFor = async (userId: string, role: string) => {
  const exportedAt = new Date().toISOString();
  if (role === "student") return { exportedAt, learner: await learnerData(userId) };
  const parent = await prisma.parent.findUnique({
    where: { id: userId },
    select: { id: true, username: true, name: true, surname: true, email: true, phone: true, address: true, phase: true, createdAt: true, students: { select: { id: true } } },
  });
  if (!parent) return null;
  const { students, ...me } = parent;
  return { exportedAt, parent: me, children: await Promise.all(students.map((s) => learnerData(s.id))) };
};
