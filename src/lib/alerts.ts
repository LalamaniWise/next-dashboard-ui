import "server-only";
import { formatRand } from "./money";
import { notify } from "./notify";
import prisma from "./prisma";
import { allocatePayments } from "./fees";

// The DAILY ALERTS, sent by /api/cron/daily each morning. Each one has a key
// so it's only ever sent once.

const DAY = 24 * 60 * 60 * 1000;
// Today's date in South Africa, e.g. "2027-01-05"
export const saDay = (d: Date) => new Date(d.getTime() + 2 * 3600 * 1000).toISOString().slice(0, 10);
const shortDate = (d: Date) =>
  d.toLocaleDateString("en-ZA", { day: "numeric", month: "short", timeZone: "Africa/Johannesburg" });

// Parents: yesterday's test marks and missed lessons, one message per child
export const sendDailyUpdates = async (now = new Date()) => {
  const since = new Date(now.getTime() - DAY);
  const [attempts, absences] = await Promise.all([
    prisma.quizAttempt.findMany({
      where: { createdAt: { gte: since, lt: now }, student: { parentId: { not: null } } },
      select: { score: true, total: true, studentId: true, quiz: { select: { title: true } } },
    }),
    prisma.attendance.findMany({
      where: { date: { gte: since, lt: now }, present: false, student: { parentId: { not: null } } },
      select: { studentId: true, date: true, lesson: { select: { name: true } } },
    }),
  ]);
  const ids = [...new Set([...attempts.map((a) => a.studentId), ...absences.map((a) => a.studentId)])];
  if (ids.length === 0) return 0;
  const students = await prisma.student.findMany({
    where: { id: { in: ids } },
    select: { id: true, name: true, parentId: true, parent: { select: { name: true } } },
  });
  let sent = 0;
  for (const s of students) {
    if (!s.parentId) continue;
    const marks = attempts
      .filter((a) => a.studentId === s.id)
      .map((a) => `${a.quiz.title.replace(/^Test:\s*/i, "")}: ${a.score}/${a.total} (${Math.round((100 * a.score) / a.total)}%)`);
    const missed = absences.filter((a) => a.studentId === s.id).map((a) => `${a.lesson.name} on ${shortDate(a.date)}`);
    const parts = [
      marks.length ? `Test marks: ${marks.join("; ")}.` : "",
      missed.length ? `Missed: ${missed.join("; ")}.` : "",
    ].filter(Boolean);
    const summary = parts.join(" ");
    const channels = await notify(s.parentId, {
      kind: "daily-update",
      key: `daily:${s.id}:${saDay(now)}`,
      title: `${s.name}'s update`,
      body: summary,
      url: "/list/progress",
      whatsapp: { template: "cms_daily_update", params: [s.parent?.name ?? "", s.name, summary] },
    });
    if (channels.length) sent++;
  }
  return sent;
};

// Fees: a reminder 3 days before an invoice is due, and one when it's overdue
export const sendFeeReminders = async (now = new Date()) => {
  const soon = new Date(now.getTime() + 3 * DAY);
  const students = await prisma.student.findMany({
    where: { invoices: { some: { dueDate: { lte: soon } } } },
    select: {
      id: true,
      name: true,
      parentId: true,
      parent: { select: { name: true } },
      invoices: { select: { id: true, number: true, total: true, issueDate: true, dueDate: true }, orderBy: { issueDate: "asc" } },
      payments: { select: { amount: true } },
    },
  });
  let sent = 0;
  for (const s of students) {
    const paid = s.payments.reduce((a, p) => a + p.amount, 0);
    const allocation = allocatePayments(s.invoices, paid);
    for (const inv of s.invoices) {
      const a = allocation.get(inv.id);
      if (!a || a.outstanding <= 0) continue;
      const overdue = inv.dueDate < now;
      const dueSoon = !overdue && inv.dueDate <= soon;
      if (!overdue && !dueSoon) continue;
      const to = s.parentId ?? s.id;
      const amount = formatRand(a.outstanding);
      const channels = await notify(to, {
        kind: overdue ? "fee-overdue" : "fee-due",
        key: `fee:${inv.id}:${overdue ? "overdue" : "due"}`,
        title: overdue ? `Fees overdue: ${amount}` : `Fees due ${shortDate(inv.dueDate)}: ${amount}`,
        body: `${amount} for ${s.name} (invoice ${inv.number}) ${overdue ? "was due on" : "is due on"} ${shortDate(inv.dueDate)}. Statements and banking details are under Fees in the app.`,
        url: "/list/fees",
        whatsapp: {
          template: "cms_fee_due",
          params: [s.parent?.name ?? s.name, amount, s.name, shortDate(inv.dueDate)],
        },
      });
      if (channels.length) sent++;
    }
  }
  return sent;
};
