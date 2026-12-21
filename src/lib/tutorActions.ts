"use server";

import { auth } from "./auth";
import { askNova, type TutorReply } from "./tutor";
import prisma from "./prisma";

const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
const MAX_IMAGE = 3.5 * 1024 * 1024;

export const sendToNova = async (form: FormData): Promise<TutorReply> => {
  const { userId, role } = await auth();
  if (!userId || role !== "student") return { error: "Sign in as a learner to ask NOVA." };
  const text = String(form.get("text") ?? "").slice(0, 2000);
  const file = form.get("photo");
  let image: Parameters<typeof askNova>[2];
  if (file instanceof File && file.size > 0) {
    const type = IMAGE_TYPES.find((t) => t === file.type);
    if (!type) return { error: "Send the photo as a JPG or PNG." };
    if (file.size > MAX_IMAGE) return { error: "That photo is too big. Try a smaller one." };
    image = { mediaType: type, data: Buffer.from(await file.arrayBuffer()).toString("base64") };
  }
  if (!text.trim() && !image) return { error: "Type a question or add a photo." };
  return askNova(userId, text, image);
};

export const clearNova = async () => {
  const { userId, role } = await auth();
  if (!userId || role !== "student") return;
  await prisma.tutorMessage.deleteMany({ where: { studentId: userId } });
};
