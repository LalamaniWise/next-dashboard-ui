"use server";

import { revalidatePath } from "next/cache";
import { auth } from "./auth";
import prisma from "./prisma";
import { MAX_REVIEW, MIN_REVIEW } from "./testimonials";

export type ReviewState = { error?: string; saved?: boolean };

// A learner or parent writes (or edits) their testimonial and star rating.
// It shows on the website once an admin approves it.
export const saveTestimonial = async (_: ReviewState, form: FormData): Promise<ReviewState> => {
  const { userId, role } = await auth();
  if (!userId || (role !== "student" && role !== "parent")) return { error: "Please sign in as a learner or parent." };
  const rating = Number(form.get("rating"));
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return { error: "Choose 1 to 5 stars." };
  const text = String(form.get("text") ?? "").trim().replace(/\s+/g, " ");
  if (text.length < MIN_REVIEW) return { error: `Please write at least ${MIN_REVIEW} characters.` };
  if (text.length > MAX_REVIEW) return { error: `Please keep it under ${MAX_REVIEW} characters.` };

  let displayName: string;
  if (role === "student") {
    const s = await prisma.student.findUnique({ where: { id: userId }, select: { name: true, surname: true, grade: { select: { level: true } } } });
    if (!s) return { error: "Your account wasn't found." };
    displayName = `${s.name} ${s.surname.charAt(0)}. · Grade ${s.grade.level} learner`;
  } else {
    const p = await prisma.parent.findUnique({ where: { id: userId }, select: { name: true, surname: true } });
    if (!p) return { error: "Your account wasn't found." };
    displayName = `${p.name} ${p.surname.charAt(0)}. · Parent`;
  }

  await prisma.testimonial.upsert({
    where: { userId },
    create: { userId, role, displayName, rating, text },
    update: { displayName, rating, text, status: "PENDING" },
  });
  revalidatePath("/list/reviews");
  revalidatePath("/");
  return { saved: true };
};

// Admins approve a testimonial for the website, or hide it
export const moderateTestimonial = async (id: number, status: "APPROVED" | "HIDDEN") => {
  const { role } = await auth();
  if (role !== "admin") return;
  await prisma.testimonial.update({ where: { id }, data: { status } });
  revalidatePath("/list/reviews");
  revalidatePath("/");
};

export const deleteTestimonial = async (id: number) => {
  const { role } = await auth();
  if (role !== "admin") return;
  await prisma.testimonial.delete({ where: { id } }).catch(() => null);
  revalidatePath("/list/reviews");
  revalidatePath("/");
};
