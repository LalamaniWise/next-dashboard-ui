"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { auth } from "./auth";
import { notify, pushReady } from "./notify";
import prisma from "./prisma";

export const saveNotificationPrefs = async (prefs: { email: boolean; whatsapp: boolean; push: boolean }) => {
  const { userId } = await auth();
  if (!userId) return { error: "Please sign in." };
  const data = { email: !!prefs.email, whatsapp: !!prefs.whatsapp, push: !!prefs.push };
  await prisma.notificationPref.upsert({ where: { userId }, create: { userId, ...data }, update: data });
  revalidatePath("/settings");
  return {};
};

// A device that allowed notifications
export const savePushSubscription = async (sub: { endpoint: string; keys: { p256dh: string; auth: string } }) => {
  const { userId } = await auth();
  if (!userId || !sub?.endpoint?.startsWith("https://")) return { error: "Couldn't turn on notifications." };
  await prisma.pushSubscription.upsert({
    where: { endpoint: sub.endpoint },
    create: { userId, endpoint: sub.endpoint, p256dh: sub.keys.p256dh, auth: sub.keys.auth },
    update: { userId, p256dh: sub.keys.p256dh, auth: sub.keys.auth },
  });
  return {};
};

export const removePushSubscription = async (endpoint: string) => {
  const { userId } = await auth();
  if (!userId) return;
  await prisma.pushSubscription.deleteMany({ where: { endpoint, userId } });
};

export const sendTestNotification = async () => {
  const { userId } = await auth();
  if (!userId) return { error: "Please sign in." };
  if (!pushReady()) return { error: "Phone notifications aren't set up on the server yet." };
  const channels = await notify(userId, { kind: "test", title: "It works!", body: "Notifications from CMS will show like this.", url: "/settings" });
  return channels.includes("push") ? {} : { error: "No device received it. Turn notifications on again." };
};

// Save-data mode: videos load only when tapped, and lists skip cover pictures
export const setLowData = async (on: boolean) => {
  (await cookies()).set("lowdata", on ? "1" : "0", { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
  revalidatePath("/", "layout");
};
