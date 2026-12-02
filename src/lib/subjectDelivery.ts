import type { LessonFormat } from "@prisma/client";

// Kept free of server-only imports so client forms can use it too

export const LESSON_FORMATS: LessonFormat[] = [
  "ONLINE",
  "GROUP",
  "ONE_ON_ONE",
  "HOUSE_CALL",
];

export const formatLabels: Record<LessonFormat, string> = {
  ONLINE: "Online",
  GROUP: "Physical (group)",
  ONE_ON_ONE: "One-on-one",
  HOUSE_CALL: "House call",
};

export const formatStyles: Record<LessonFormat, string> = {
  ONLINE: "bg-sky-100 text-sky-800",
  GROUP: "bg-amber-100 text-amber-800",
  ONE_ON_ONE: "bg-lamaPurple text-indigo-700",
  HOUSE_CALL: "bg-green-100 text-green-800",
};

// Subject.formats is a comma separated list ("ONLINE,GROUP"); always read
// and written in LESSON_FORMATS order
export const parseFormats = (formats: string): LessonFormat[] => {
  const listed = formats.split(",");
  return LESSON_FORMATS.filter((f) => listed.includes(f));
};

export const joinFormats = (formats: LessonFormat[]) =>
  LESSON_FORMATS.filter((f) => formats.includes(f)).join(",");
