"use server";

import { revalidatePath } from "next/cache";
import { auth } from "./auth";
import { appUrl, emailConfigured, sendEmail } from "./email";
import prisma from "./prisma";

// A learner or parent asks the school to delete their personal information
export type DeletionState = { ok?: boolean; error?: string };

export const requestDeletion = async (_: DeletionState, form: FormData): Promise<DeletionState> => {
  const { userId, role } = await auth();
  if (!userId || (role !== "student" && role !== "parent")) return { error: "Sign in first." };
  if (await prisma.dataRequest.findFirst({ where: { userId, status: "OPEN" } })) return { error: "Your request is already with the school." };
  const person =
    role === "student"
      ? await prisma.student.findUnique({ where: { id: userId }, select: { name: true, surname: true } })
      : await prisma.parent.findUnique({ where: { id: userId }, select: { name: true, surname: true } });
  const name = person ? `${person.name} ${person.surname}` : userId;
  const reason = String(form.get("reason") ?? "").trim().slice(0, 1000) || null;
  await prisma.dataRequest.create({ data: { userId, role, name, reason } });
  if (process.env.ADMIN_EMAIL && emailConfigured()) {
    await sendEmail({
      to: process.env.ADMIN_EMAIL,
      subject: `Privacy: ${name} asked to delete their information`,
      text: `${name} (${role}) asked the school to delete their personal information.${reason ? `\n\nReason: ${reason}` : ""}\n\nPOPIA expects a reply within a reasonable time. Handle it here: ${await appUrl()}/list/privacy-requests`,
    }).catch((e) => console.log(e));
  }
  revalidatePath("/settings");
  revalidatePath("/list/privacy-requests");
  return { ok: true };
};

// Admin: record what was done
export const closeDataRequest = async (id: number, status: "DONE" | "DECLINED", note: string) => {
  const { role } = await auth();
  if (role !== "admin") return;
  await prisma.dataRequest.update({ where: { id }, data: { status, note: note.trim().slice(0, 1000) || null, handledAt: new Date() } });
  revalidatePath("/list/privacy-requests");
};
