import "server-only";
import { createHash } from "node:crypto";
import { emailConfigured, sendEmail } from "./email";
import prisma from "./prisma";

// Server errors are emailed to ADMIN_EMAIL: the same error at most once an
// hour, and at most 20 emails a day, so a bad night can't flood the inbox
const DAILY_CAP = 20;

type Ctx = { routerKind?: string; routePath?: string; routeType?: string };
type Req = { path?: string; method?: string };

export const reportError = async (err: unknown, request: Req, context: Ctx) => {
  const to = process.env.ADMIN_EMAIL;
  if (!to || !emailConfigured()) return;
  const e = err instanceof Error ? err : new Error(String(err));
  const digest = (err as { digest?: string })?.digest;
  const where = context.routePath ?? request.path ?? "?";
  const hour = new Date().toISOString().slice(0, 13);
  const id = createHash("sha1").update(`${where}|${e.message}`).digest("hex").slice(0, 12);
  try {
    const today = await prisma.notificationLog.count({
      where: { kind: "error-email", createdAt: { gte: new Date(Date.now() - 864e5) } },
    });
    if (today >= DAILY_CAP) return;
    // The unique key makes a second report of the same error this hour fail here
    await prisma.notificationLog.create({ data: { key: `error:${id}:${hour}`, userId: "system", kind: "error-email", channels: "email" } });
  } catch {
    return;
  }
  const site = process.env.APP_URL ?? "";
  await sendEmail({
    to,
    subject: `App error on ${where}: ${e.message.slice(0, 80)}`,
    text: [
      `Something went wrong for someone using the app.`,
      ``,
      `Page:    ${request.method ?? ""} ${site}${request.path ?? where}`,
      `Route:   ${where} (${context.routeType ?? context.routerKind ?? "?"})`,
      `Error:   ${e.name}: ${e.message}`,
      digest ? `Digest:  ${digest} (search for it in the Vercel logs)` : "",
      ``,
      (e.stack ?? "").split("\n").slice(0, 12).join("\n"),
      ``,
      `You'll get this error at most once an hour.`,
    ].filter((l) => l !== null).join("\n"),
  }).catch((x) => console.log("error email failed", x));
};
