import "server-only";
import webpush from "web-push";
import { emailConfigured, sendEmail } from "./email";
import prisma from "./prisma";
import { getSettings } from "./schoolSettings";

// ONE PLACE TO SEND ALERTS to a learner, parent or staff member, by every
// channel they have switched on:
//  - WhatsApp, through Meta's WhatsApp Cloud API. Meta only lets a business
//    start a chat with an approved template, so each alert names one (see
//    docs/whatsapp-templates.md). Needs WHATSAPP_TOKEN and WHATSAPP_PHONE_ID.
//  - Phone notifications (Web Push), once they've allowed them on a device.
//    Needs VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY (npx web-push generate-vapid-keys).
//  - Email, over the SMTP settings the app already uses.

export type Alert = {
  kind: string;
  // Sent once only: a second alert with the same key is skipped
  key?: string;
  title: string;
  body: string;
  // Opened when the notification or the email's button is tapped
  url?: string;
  whatsapp?: { template: string; params: string[] };
};

export const whatsappReady = () => !!(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_ID);
export const pushReady = () => !!(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);

// South African numbers as WhatsApp wants them: 0821234567 -> 27821234567
export const waNumber = (phone: string | null | undefined) => {
  const digits = (phone ?? "").replace(/\D/g, "");
  if (/^0\d{9}$/.test(digits)) return `27${digits.slice(1)}`;
  if (/^27\d{9}$/.test(digits)) return digits;
  if (/^\d{10,15}$/.test(digits)) return digits;
  return null;
};

type Contact = { name: string; email: string | null; phone: string | null };

export const contactOf = async (userId: string): Promise<Contact | null> => {
  const select = { name: true, email: true, phone: true } as const;
  const found =
    (await prisma.parent.findUnique({ where: { id: userId }, select })) ??
    (await prisma.student.findUnique({ where: { id: userId }, select })) ??
    (await prisma.teacher.findUnique({ where: { id: userId }, select }));
  if (found) return found;
  const admin = await prisma.admin.findUnique({ where: { id: userId }, select: { username: true } });
  return admin ? { name: admin.username, email: process.env.ADMIN_EMAIL ?? null, phone: null } : null;
};

export const prefsOf = async (userId: string) =>
  (await prisma.notificationPref.findUnique({ where: { userId } })) ?? { userId, email: true, whatsapp: false, push: true };

const sendWhatsApp = async (to: string, template: string, params: string[]) => {
  // WHATSAPP_API_URL is only for testing against a stand-in server
  const api = process.env.WHATSAPP_API_URL || "https://graph.facebook.com/v21.0";
  const res = await fetch(`${api}/${process.env.WHATSAPP_PHONE_ID}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to,
      type: "template",
      template: {
        name: template,
        language: { code: process.env.WHATSAPP_LANG || "en" },
        components: [{ type: "body", parameters: params.map((text) => ({ type: "text", text: text.replace(/\s+/g, " ").slice(0, 900) })) }],
      },
    }),
  });
  if (!res.ok) throw new Error(`WhatsApp: ${res.status} ${await res.text().catch(() => "")}`);
};

let vapidSet = false;
const sendPush = async (userId: string, alert: Alert) => {
  if (!vapidSet) {
    webpush.setVapidDetails(
      process.env.VAPID_SUBJECT || `mailto:${process.env.MAIL_FROM?.match(/[^<\s]+@[^>\s]+/)?.[0] ?? "admin@example.com"}`,
      process.env.VAPID_PUBLIC_KEY!,
      process.env.VAPID_PRIVATE_KEY!
    );
    vapidSet = true;
  }
  const subs = await prisma.pushSubscription.findMany({ where: { userId } });
  let sent = 0;
  for (const s of subs) {
    try {
      await webpush.sendNotification(
        { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        JSON.stringify({ title: alert.title, body: alert.body, url: alert.url ?? "/" }),
        { TTL: 24 * 3600 }
      );
      sent++;
    } catch (err) {
      const code = (err as { statusCode?: number }).statusCode;
      // The device unsubscribed or the browser was reset
      if (code === 404 || code === 410) await prisma.pushSubscription.delete({ where: { id: s.id } }).catch(() => null);
      else console.log("push failed", code);
    }
  }
  return sent > 0;
};

const escapeHtml = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

// Sends the alert; returns the channels it went out on (empty when it was
// skipped as already sent or nobody could be reached)
export const notify = async (userId: string, alert: Alert): Promise<string[]> => {
  if (alert.key && (await prisma.notificationLog.findUnique({ where: { key: alert.key } }))) return [];
  const [contact, prefs] = await Promise.all([contactOf(userId), prefsOf(userId)]);
  if (!contact) return [];
  const site = process.env.APP_URL?.replace(/\/+$/, "") ?? "";
  const link = alert.url ? `${site}${alert.url}` : site;
  const channels: string[] = [];

  const phone = waNumber(contact.phone);
  if (prefs.whatsapp && phone && alert.whatsapp && whatsappReady()) {
    try {
      await sendWhatsApp(phone, alert.whatsapp.template, alert.whatsapp.params);
      channels.push("whatsapp");
    } catch (err) {
      console.log(err);
    }
  }
  if (prefs.push && pushReady()) {
    try {
      if (await sendPush(userId, alert)) channels.push("push");
    } catch (err) {
      console.log(err);
    }
  }
  // Email always goes when it's on, unless WhatsApp already reached them
  if (prefs.email && contact.email && emailConfigured() && !channels.includes("whatsapp")) {
    try {
      const { schoolName } = await getSettings();
      await sendEmail({
        to: contact.email,
        subject: alert.title,
        text: `Hi ${contact.name},\n\n${alert.body}\n\n${link}\n\n${schoolName}`,
        html: `<p>Hi ${escapeHtml(contact.name)},</p><p>${escapeHtml(alert.body).replace(/\n/g, "<br>")}</p>${
          link ? `<p><a href="${escapeHtml(link)}" style="background:#4f46e5;color:#fff;padding:10px 18px;border-radius:999px;text-decoration:none">Open the app</a></p>` : ""
        }<p style="color:#888">${escapeHtml(schoolName)} · change what you get under Settings in the app</p>`,
      });
      channels.push("email");
    } catch (err) {
      console.log(err);
    }
  }
  if (alert.key) {
    await prisma.notificationLog
      .create({ data: { key: alert.key, userId, kind: alert.kind, channels: channels.join(",") || "none" } })
      .catch(() => null);
  }
  return channels;
};
