import "server-only";
import { Prisma } from "@prisma/client";
import prisma from "./prisma";

export const MAX_PAPER_MB = 25;

export const SOURCE_LABELS = {
  NATIONAL: "National (DBE)",
  PROVINCIAL: "Provincial",
  OTHER: "Other departments",
} as const;
export type PaperSourceKey = keyof typeof SOURCE_LABELS;
export const isSource = (s: string): s is PaperSourceKey => s in SOURCE_LABELS;

export const PROVINCES = [
  "Eastern Cape", "Free State", "Gauteng", "KwaZulu-Natal", "Limpopo",
  "Mpumalanga", "North West", "Northern Cape", "Western Cape",
];

export const SESSIONS = ["November", "May/June", "Feb/March", "Preparatory", "Common test", "Exemplar"];

export type PaperFilters = { grade?: string; subject?: string; year?: string; source?: string; province?: string };

// Filters from the page's address. A paper with no subject (or grade) covers
// all of them, so it still shows when one is chosen.
export const paperWhere = (f: PaperFilters): Prisma.PastPaperWhereInput => {
  const and: Prisma.PastPaperWhereInput[] = [];
  const grade = parseInt(f.grade ?? "");
  if (grade >= 8 && grade <= 12) and.push({ OR: [{ grade }, { grade: null }] });
  if (f.subject) and.push({ OR: [{ subject: f.subject }, { subject: null }] });
  const year = parseInt(f.year ?? "");
  if (year > 1990) and.push({ year });
  if (f.source && isSource(f.source)) and.push({ source: f.source });
  if (f.province && PROVINCES.includes(f.province)) and.push({ province: f.province });
  return and.length ? { AND: and } : {};
};

export const listPapers = (f: PaperFilters) =>
  prisma.pastPaper.findMany({
    where: paperWhere(f),
    orderBy: [{ year: { sort: "desc", nulls: "last" } }, { grade: { sort: "desc", nulls: "last" } }, { source: "asc" }, { title: "asc" }],
  });

// Uploaded PDFs are checked to really be PDFs
export const looksLikePdf = (bytes: Uint8Array) =>
  bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46;

// Only web links to http(s) addresses are kept
export const cleanUrl = (raw: FormDataEntryValue | null) => {
  const s = String(raw ?? "").trim();
  if (!s) return null;
  try {
    const u = new URL(s);
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : undefined;
  } catch {
    return undefined;
  }
};
