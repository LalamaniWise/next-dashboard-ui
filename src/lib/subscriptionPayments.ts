import "server-only";
import { notify } from "./notify";
import type { PaystackTransaction } from "./paystack";
import prisma from "./prisma";
import { getSettings } from "./schoolSettings";

const DAY = 24 * 60 * 60 * 1000;
const shortDate = (d: Date) =>
  d.toLocaleDateString("en-ZA", { day: "numeric", month: "short", timeZone: "Africa/Johannesburg" });

// Opens a subscription once it's paid (or free with a 100% promo code).
// Safe to call more than once: the return page and the webhook both do.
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
  const [settings, student] = await Promise.all([
    getSettings(),
    prisma.student.findUnique({ where: { id: sub.studentId }, select: { bonusDays: true, referredById: true } }),
  ]);
  // Renewing early: the new period starts when a current subscription for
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
  const bonus = student?.bonusDays ?? 0;
  const expiresAt = new Date(startsAt.getTime() + (settings.subscriptionDays + bonus) * DAY);

  // A reusable card can be charged again next month
  // (A renewal charged on the saved card keeps the card it already has.)
  const auth = tx.authorization;
  const card = auth?.reusable && auth.authorization_code
    ? {
        authorizationCode: auth.authorization_code,
        cardLabel: `${(auth.brand || auth.card_type || "Card").trim().replace(/^\w/, (c) => c.toUpperCase())} •••• ${auth.last4 ?? ""}`.trim(),
        payerEmail: tx.customer?.email ?? sub.payerEmail,
      }
    : sub.authorizationCode
      ? {}
      : { autoRenew: false };

  // Only one caller wins if the return page and the webhook arrive together
  const updated = await prisma.subscription.updateMany({
    where: { id: sub.id, status: { not: "ACTIVE" } },
    data: { status: "ACTIVE", paidAt: tx.paid_at ? new Date(tx.paid_at) : now, startsAt, expiresAt, ...card },
  });
  if (updated.count) {
    if (bonus) await prisma.student.update({ where: { id: sub.studentId }, data: { bonusDays: 0 } });
    if (sub.promoCodeId) await prisma.promoCode.update({ where: { id: sub.promoCodeId }, data: { uses: { increment: 1 } } });
    await rewardReferral(sub.studentId, student?.referredById ?? null, sub.amount);
  }
  const fresh = await prisma.subscription.findUnique({ where: { id: sub.id } });
  return { ok: true as const, sub: fresh! };
};

// The first paid subscription of an invited learner gives both of them free
// days (once). The inviter's current subscription is extended, or the days
// wait for their next one.
const rewardReferral = async (studentId: string, referrerId: string | null, amount: number) => {
  if (!referrerId || amount <= 0) return;
  const key = `referral:${studentId}`;
  if (await prisma.notificationLog.findUnique({ where: { key } })) return;
  const { referralBonusDays: days } = await getSettings();
  if (days <= 0) return;
  await prisma.notificationLog.create({ data: { key, userId: referrerId, kind: "referral-reward", channels: "none" } });

  const now = new Date();
  const extend = async (id: string) => {
    const latest = await prisma.subscription.findFirst({
      where: { studentId: id, status: "ACTIVE", expiresAt: { gt: now } },
      orderBy: { expiresAt: "desc" },
    });
    if (latest?.expiresAt) {
      await prisma.subscription.update({ where: { id: latest.id }, data: { expiresAt: new Date(latest.expiresAt.getTime() + days * DAY) } });
    } else {
      await prisma.student.update({ where: { id }, data: { bonusDays: { increment: days } } });
    }
  };
  await extend(studentId);
  const referrer = await prisma.student.findUnique({ where: { id: referrerId }, select: { id: true } });
  if (!referrer) return;
  await extend(referrerId);
  const friend = await prisma.student.findUnique({ where: { id: studentId }, select: { name: true } });
  await notify(referrerId, {
    kind: "referral-reward",
    title: `${days} free days for you!`,
    body: `${friend?.name ?? "Your friend"} joined with your invite, so you both get ${days} free days. Thank you!`,
    url: "/list/subscribe",
  });
};

// Daily: tell learners and parents 3 days before a subscription ends,
// unless it renews automatically
export const sendExpiryReminders = async (now = new Date()) => {
  const soon = new Date(now.getTime() + 3 * DAY);
  const ending = await prisma.subscription.findMany({
    where: { status: "ACTIVE", autoRenew: false, expiresAt: { gt: now, lte: soon } },
    include: {
      student: { select: { id: true, name: true, parentId: true, parent: { select: { name: true } } } },
      subjects: { include: { subject: { select: { id: true, name: true } } } },
    },
  });
  let sent = 0;
  for (const sub of ending) {
    // Already renewed: a later subscription covers the same subjects
    const later = await prisma.subscription.count({
      where: {
        studentId: sub.studentId,
        status: "ACTIVE",
        expiresAt: { gt: sub.expiresAt! },
        AND: sub.subjects.map((s) => ({ subjects: { some: { subjectId: s.subjectId } } })),
      },
    });
    if (later) continue;
    const names = sub.subjects.map((s) => s.subject.name).join(", ");
    const when = shortDate(sub.expiresAt!);
    for (const to of [sub.student.id, sub.student.parentId].filter(Boolean) as string[]) {
      const isParent = to === sub.student.parentId;
      const channels = await notify(to, {
        kind: "subscription-ending",
        key: `subend:${sub.id}:${to}`,
        title: `${isParent ? `${sub.student.name}'s subscription` : "Your subscription"} ends ${when}`,
        body: `${names} lock again on ${when}. Renew under Subscribe in the app to keep the videos, study material and tests open.`,
        url: "/list/subscribe",
        whatsapp: {
          template: "cms_subscription_ending",
          params: [isParent ? sub.student.parent?.name ?? "" : sub.student.name, sub.student.name, names, when],
        },
      });
      if (channels.length) sent++;
    }
  }
  return sent;
};

// Daily: charge saved cards for subscriptions ending within a day. A
// successful charge opens the next period from the day this one ends.
export const renewSubscriptions = async (now = new Date()) => {
  const { chargeSavedCard } = await import("./paystack");
  const { planPrice } = await import("./subscriptions");
  const settings = await getSettings();
  const due = await prisma.subscription.findMany({
    where: {
      status: "ACTIVE",
      autoRenew: true,
      authorizationCode: { not: null },
      expiresAt: { gt: now, lte: new Date(now.getTime() + DAY) },
    },
    include: {
      subjects: { select: { subjectId: true } },
      student: { select: { id: true, name: true, parentId: true, parent: { select: { name: true } } } },
    },
  });
  let renewed = 0;
  for (const old of due) {
    if (await prisma.subscription.count({ where: { renewedFromId: old.id } })) continue;
    // Already renewed some other way (by hand, or a late Paystack webhook
    // for an earlier attempt): a later subscription covers the same subjects
    const later = await prisma.subscription.count({
      where: {
        studentId: old.studentId,
        status: "ACTIVE",
        expiresAt: { gt: old.expiresAt! },
        AND: old.subjects.map((s) => ({ subjects: { some: { subjectId: s.subjectId } } })),
      },
    });
    if (later) continue;
    const size = old.subjectCount === 6 ? 6 : 3;
    const amount = planPrice(settings, size);
    const reference = `cms_renew_${old.id}_${now.getTime().toString(36)}`;
    const next = await prisma.subscription.create({
      data: {
        studentId: old.studentId,
        subjectCount: old.subjectCount,
        amount,
        reference,
        createdById: old.createdById,
        renewedFromId: old.id,
        autoRenew: true,
        authorizationCode: old.authorizationCode,
        cardLabel: old.cardLabel,
        payerEmail: old.payerEmail,
        subjects: { create: old.subjects.map((s) => ({ subjectId: s.subjectId })) },
      },
    });
    let ok = false;
    try {
      const tx = await chargeSavedCard({
        authorizationCode: old.authorizationCode!,
        email: old.payerEmail || "noreply@example.com",
        amount,
        reference,
      });
      ok = (await applyPayment(tx)).ok;
    } catch (err) {
      console.log("renewal failed", old.id, err);
    }
    const payer = old.createdById;
    if (ok) {
      renewed++;
      const fresh = await prisma.subscription.findUnique({ where: { id: next.id } });
      const until = shortDate(fresh!.expiresAt!);
      await notify(payer, {
        kind: "subscription-renewed",
        key: `renewed:${next.id}`,
        title: "Subscription renewed",
        body: `${old.student.name}'s subscription was renewed on ${old.cardLabel ?? "the saved card"}. Open until ${until}.`,
        url: "/list/subscribe",
        whatsapp: {
          template: "cms_subscription_renewed",
          params: [old.student.parentId === payer ? old.student.parent?.name ?? "" : old.student.name, old.student.name, `R ${(amount / 100).toFixed(2).replace(".", ",")}`, until],
        },
      });
    } else {
      // Let tomorrow's run try again (until the subscription has ended). The
      // attempt is kept, not deleted, so if Paystack did take the money and
      // its webhook comes late, the payment still opens the subscription.
      await prisma.subscription
        .update({ where: { id: next.id }, data: { status: "FAILED", renewedFromId: null } })
        .catch(() => null);
      await notify(payer, {
        kind: "renewal-failed",
        key: `renewfail:${old.id}`,
        title: "We couldn't renew the subscription",
        body: `The saved card (${old.cardLabel ?? "card"}) was declined. Renew under Subscribe in the app before ${shortDate(old.expiresAt!)} to keep the lessons open.`,
        url: "/list/subscribe",
      });
    }
  }
  return renewed;
};
