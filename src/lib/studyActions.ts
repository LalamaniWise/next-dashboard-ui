"use server";

import { revalidatePath } from "next/cache";
import { auth } from "./auth";
import prisma from "./prisma";

// A learner can keep their name off the weekly leaderboard
export const setLeaderboardHidden = async (hidden: boolean) => {
  const { userId, role } = await auth();
  if (!userId || role !== "student") return;
  await prisma.student.update({ where: { id: userId }, data: { hideFromLeaderboard: hidden } });
  revalidatePath("/student");
};
