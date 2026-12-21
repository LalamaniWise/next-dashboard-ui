import "server-only";
import prisma from "./prisma";

export const MIN_REVIEW = 20;
export const MAX_REVIEW = 600;

// Approved testimonials for the website, newest first, with the average
// star rating across all of them
export const publicTestimonials = async (take = 6) => {
  const [list, stats] = await Promise.all([
    prisma.testimonial.findMany({ where: { status: "APPROVED" }, orderBy: { updatedAt: "desc" }, take }),
    prisma.testimonial.aggregate({ where: { status: "APPROVED" }, _avg: { rating: true }, _count: true }),
  ]);
  return { list, average: stats._avg.rating ?? 0, count: stats._count };
};
