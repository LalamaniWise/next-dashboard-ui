"use server";

import { revalidatePath } from "next/cache";
import { auth } from "./auth";
import { deleteFile } from "./fileStore";
import prisma from "./prisma";

export const deletePastPaper = async (id: number) => {
  const { role } = await auth();
  if (role !== "admin") return;
  const paper = await prisma.pastPaper.delete({ where: { id } }).catch(() => null);
  if (paper?.paperFile) await deleteFile("materials", paper.paperFile);
  if (paper?.memoFile) await deleteFile("materials", paper.memoFile);
  revalidatePath("/past-papers");
  revalidatePath("/list/past-papers");
};
