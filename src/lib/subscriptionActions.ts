"use server";

import { randomBytes } from "crypto";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "./auth";
import { paystackReady, startPayment } from "./paystack";
import prisma from "./prisma";
import { getSettings } from "./schoolSettings";
import { PLAN_SIZES, planPrice, type PlanSize } from "./subscriptions";
import { applyPayment } from "./subscriptionPayments";

export type SubscribeState = { error?: string };

const siteUrl = async () => {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/+$/, "");
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
};

// A learner (or their parent) picks 3 or 6 subjects and is sent to Paystack
// to pay. The subscription opens when Paystack confirms the payment (on the
// page Paystack sends them back to, or by webhook, whichever comes first).
export const startSubscription = async (_: SubscribeState, form: FormData): Promise<SubscribeState> => {
  const { userId, role } = await auth();
  if (!userId || (role !== "student" && role !== "parent")) return { error: "Please sign in as a learner or parent." };
  if (!paystackReady()) return { error: "Online payments aren't switched on yet. Please contact the school." };

  const studentId = role === "student" ? userId : String(form.get("studentId") ?? "");
  const student = await prisma.student.findFirst({
    where: role === "student" ? { id: userId } : { id: studentId, parentId: userId },
    select: { id: true, gradeId: true, email: true, parent: { select: { email: true } } },
  });
  if (!student) return { error: "Choose your child." };

  const size = Number(form.get("plan")) as PlanSize;
  if (!PLAN_SIZES.includes(size)) return { error: "Choose a plan." };
  const subjectIds = [...new Set(form.getAll("subject").map((v) => Number(v)).filter(Number.isInteger))];
  if (subjectIds.length === 0) return { error: "Choose the subjects to unlock." };
  if (subjectIds.length > size) return { error: `This plan covers ${size} subjects. Untick some, or choose the bigger plan.` };
  const valid = await prisma.subject.count({
    where: { id: { in: subjectIds }, grades: { some: { id: student.gradeId } } },
  });
  if (valid !== subjectIds.length) return { error: "One of those subjects isn't offered for this grade." };

  const email = String(form.get("email") ?? "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "Enter an email address for the Paystack receipt." };

  const settings = await getSettings();
  const price = planPrice(settings, size);
  const promo = await findPromo(String(form.get("promo") ?? ""));
  if (promo === "invalid") return { error: "That promo code isn't valid any more." };
  const discount = promo ? Math.round((price * promo.percentOff) / 100) : 0;
  const amount = price - discount;
  const reference = `cms_${randomBytes(9).toString("hex")}`;
  await prisma.subscription.create({
    data: {
      studentId: student.id,
      subjectCount: size,
      amount,
      discount,
      promoCodeId: promo ? promo.id : null,
      autoRenew: form.get("autoRenew") === "on" && amount > 0,
      payerEmail: email,
      reference,
      createdById: userId,
      subjects: { create: subjectIds.map((subjectId) => ({ subjectId })) },
    },
  });

  // Free with a 100% promo code: open it straight away
  if (amount === 0) {
    await applyPayment({ status: "success", reference, amount: 0, currency: "ZAR", paid_at: new Date().toISOString() });
    redirect(`/list/subscribe/done?reference=${reference}`);
  }

  let payUrl: string;
  try {
    const started = await startPayment({
      email,
      amount,
      reference,
      callbackUrl: `${await siteUrl()}/list/subscribe/done`,
      metadata: { studentId: student.id, subjects: subjectIds, plan: size },
    });
    payUrl = started.authorization_url;
  } catch (err) {
    console.log(err);
    await prisma.subscription.update({ where: { reference }, data: { status: "FAILED" } });
    return { error: "Paystack couldn't start the payment. Please try again in a minute." };
  }
  revalidatePath("/list/subscribe");
  redirect(payUrl);
};

// Admins: learners who paid the registration fee keep their subjects
// without a subscription
export const setSubscriptionExempt = async (studentId: string, exempt: boolean) => {
  const { role } = await auth();
  if (role !== "admin") return { error: "Only admins can change this." };
  await prisma.student.update({ where: { id: studentId }, data: { subscriptionExempt: exempt } });
  revalidatePath("/list/subscriptions");
  return {};
};

// Admins: mark everyone with a payment on record as having paid the
// registration fee (a quick start; untick anyone it shouldn't cover)
export const exemptPayingLearners = async () => {
  const { role } = await auth();
  if (role !== "admin") return;
  await prisma.student.updateMany({ where: { payments: { some: {} } }, data: { subscriptionExempt: true } });
  revalidatePath("/list/subscriptions");
};

export type SubscriptionSettingsState = { error?: string; saved?: boolean };

export const saveSubscriptionSettings = async (
  _: SubscriptionSettingsState,
  form: FormData
): Promise<SubscriptionSettingsState> => {
  const { role } = await auth();
  if (role !== "admin") return { error: "Only admins can change this." };
  const rands = (name: string) => Math.round(Number(String(form.get(name) ?? "").replace(",", ".")) * 100);
  const p3 = rands("price3");
  const p6 = rands("price6");
  const days = Number(form.get("days"));
  if (!(p3 > 0) || !(p6 > 0)) return { error: "Enter both prices in rand." };
  if (!Number.isInteger(days) || days < 1 || days > 366) return { error: "Days must be between 1 and 366." };
  const from = String(form.get("from") ?? "");
  // The start date is midnight in South Africa
  const subscriptionsFrom = from ? new Date(`${from}T00:00:00+02:00`) : null;
  if (subscriptionsFrom && isNaN(subscriptionsFrom.getTime())) return { error: "That start date isn't valid." };
  const bonus = Number(form.get("referralDays") ?? 7);
  if (!Number.isInteger(bonus) || bonus < 0 || bonus > 90) return { error: "Referral days must be 0 to 90." };
  const data = { subscription3Price: p3, subscription6Price: p6, subscriptionDays: days, subscriptionsFrom, referralBonusDays: bonus };
  await prisma.setting.upsert({ where: { id: 1 }, create: { id: 1, ...data }, update: data });
  revalidatePath("/", "layout");
  return { saved: true };
};

// A promo code that can still be used, "invalid" when it can't, or null
// when none was entered
const findPromo = async (raw: string) => {
  const code = raw.trim().toUpperCase();
  if (!code) return null;
  const promo = await prisma.promoCode.findUnique({ where: { code } });
  const ok =
    promo &&
    promo.active &&
    (!promo.expiresAt || promo.expiresAt > new Date()) &&
    (promo.maxUses === null || promo.uses < promo.maxUses);
  return ok ? promo : ("invalid" as const);
};

// Checks a promo code as the learner types it, to show the new price
export const checkPromo = async (raw: string) => {
  const promo = await findPromo(raw);
  if (!promo) return { percentOff: 0 };
  if (promo === "invalid") return { error: "That code isn't valid." };
  return { percentOff: promo.percentOff };
};

// The payer switches auto-renew off (or back on, if there's a saved card)
export const setAutoRenew = async (subscriptionId: number, on: boolean) => {
  const { userId, role } = await auth();
  if (!userId) return;
  const sub = await prisma.subscription.findUnique({ where: { id: subscriptionId }, include: { student: { select: { parentId: true } } } });
  const mine = sub && (sub.studentId === userId || (role === "parent" && sub.student.parentId === userId) || role === "admin");
  if (!mine || (on && !sub.authorizationCode)) return;
  await prisma.subscription.update({ where: { id: subscriptionId }, data: { autoRenew: on } });
  revalidatePath("/list/subscribe");
  revalidatePath("/list/subscriptions");
};

// Each learner's invite code: their first name and four digits, e.g. LERATO4821
export const ensureReferralCode = async (studentId: string) => {
  const s = await prisma.student.findUnique({ where: { id: studentId }, select: { referralCode: true, name: true } });
  if (!s) return null;
  if (s.referralCode) return s.referralCode;
  const base = s.name.normalize("NFD").replace(/[^A-Za-z]/g, "").toUpperCase().slice(0, 8) || "CMS";
  for (let i = 0; i < 20; i++) {
    const code = `${base}${Math.floor(1000 + Math.random() * 9000)}`;
    const taken = await prisma.student.count({ where: { referralCode: code } });
    if (!taken) {
      await prisma.student.update({ where: { id: studentId }, data: { referralCode: code } });
      return code;
    }
  }
  return null;
};

export type PromoState = { error?: string; saved?: boolean };

export const createPromoCode = async (_: PromoState, form: FormData): Promise<PromoState> => {
  const { role } = await auth();
  if (role !== "admin") return { error: "Only admins can add promo codes." };
  const code = String(form.get("code") ?? "").trim().toUpperCase();
  if (!/^[A-Z0-9_-]{3,20}$/.test(code)) return { error: "Codes are 3 to 20 letters or numbers." };
  const percentOff = Number(form.get("percentOff"));
  if (!Number.isInteger(percentOff) || percentOff < 1 || percentOff > 100) return { error: "Discount must be 1 to 100%." };
  const maxUses = String(form.get("maxUses") ?? "").trim() ? Number(form.get("maxUses")) : null;
  if (maxUses !== null && (!Number.isInteger(maxUses) || maxUses < 1)) return { error: "Uses must be a whole number." };
  const until = String(form.get("expiresAt") ?? "");
  const expiresAt = until ? new Date(`${until}T23:59:59+02:00`) : null;
  if (await prisma.promoCode.count({ where: { code } })) return { error: "That code already exists." };
  await prisma.promoCode.create({ data: { code, percentOff, maxUses, expiresAt } });
  revalidatePath("/list/subscriptions");
  return { saved: true };
};

export const setPromoActive = async (id: number, active: boolean) => {
  const { role } = await auth();
  if (role !== "admin") return;
  await prisma.promoCode.update({ where: { id }, data: { active } });
  revalidatePath("/list/subscriptions");
};
