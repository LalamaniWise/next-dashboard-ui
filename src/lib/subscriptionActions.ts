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
  const amount = planPrice(settings, size);
  const reference = `cms_${randomBytes(9).toString("hex")}`;
  await prisma.subscription.create({
    data: {
      studentId: student.id,
      subjectCount: size,
      amount,
      reference,
      createdById: userId,
      subjects: { create: subjectIds.map((subjectId) => ({ subjectId })) },
    },
  });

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
  const data = { subscription3Price: p3, subscription6Price: p6, subscriptionDays: days, subscriptionsFrom };
  await prisma.setting.upsert({ where: { id: 1 }, create: { id: 1, ...data }, update: data });
  revalidatePath("/", "layout");
  return { saved: true };
};
