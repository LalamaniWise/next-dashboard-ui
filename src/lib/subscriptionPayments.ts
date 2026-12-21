import "server-only";
import type { PaystackTransaction } from "./paystack";
import prisma from "./prisma";
import { getSettings } from "./schoolSettings";

// Opens a subscription once Paystack says it's paid. Safe to call more than
// once (the return page and the webhook both do).
export const applyPayment = async (tx: PaystackTransaction) => {
  const sub = await prisma.subscription.findUnique({
    where: { reference: tx.reference },
    include: { subjects: { select: { subjectId: true } } },
  });
  if (!sub) return { ok: false as const, reason: "unknown" };
  if (sub.status === "ACTIVE") return { ok: true as const, sub };

  const paid = tx.status === "success" && tx.currency === "ZAR" && tx.amount >= sub.amount;
  if (!paid) {
    if (tx.status === "failed" || tx.status === "abandoned") {
      await prisma.subscription.update({ where: { id: sub.id }, data: { status: "FAILED" } });
    }
    return { ok: false as const, reason: tx.status };
  }

  const now = new Date();
  const settings = await getSettings();
  // Renewing early: the new month starts when a current subscription for
  // the same subjects ends, so no paid days are lost
  const current = await prisma.subscription.findFirst({
    where: {
      studentId: sub.studentId,
      status: "ACTIVE",
      expiresAt: { gt: now },
      AND: sub.subjects.map((s) => ({ subjects: { some: { subjectId: s.subjectId } } })),
    },
    orderBy: { expiresAt: "desc" },
  });
  const startsAt = current?.expiresAt && current.expiresAt > now ? current.expiresAt : now;
  const expiresAt = new Date(startsAt.getTime() + settings.subscriptionDays * 24 * 60 * 60 * 1000);

  // Only one caller wins if the return page and the webhook arrive together
  const updated = await prisma.subscription.updateMany({
    where: { id: sub.id, status: { not: "ACTIVE" } },
    data: { status: "ACTIVE", paidAt: tx.paid_at ? new Date(tx.paid_at) : now, startsAt, expiresAt },
  });
  // (No revalidatePath here: this also runs while the return page renders,
  // where Next.js doesn't allow it. The dashboard pages are dynamic anyway.)
  void updated;
  const fresh = await prisma.subscription.findUnique({ where: { id: sub.id } });
  return { ok: true as const, sub: fresh! };
};
