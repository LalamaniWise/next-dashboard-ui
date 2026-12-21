import { CtaBand, PageHero, Section } from "@/components/site/SiteBlocks";
import PaperList from "@/components/site/PaperList";
import { listPapers, PROVINCES, SOURCE_LABELS, type PaperFilters } from "@/lib/pastPapers";
import prisma from "@/lib/prisma";
import { getSettings } from "@/lib/schoolSettings";
import type { Metadata } from "next";
import Link from "next/link";

export const generateMetadata = async (): Promise<Metadata> => {
  const s = await getSettings();
  return { title: `Past papers · ${s.schoolName}`, description: "Free national and provincial past exam papers and memos." };
};

const select = "rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm";

// Free for everyone: past exam papers and memos from the national
// Department of Basic Education, the provincial departments, and papers
// the school uploads
const PastPapersPage = async ({ searchParams }: { searchParams: Promise<PaperFilters> }) => {
  const f = await searchParams;
  const [papers, subjects, years] = await Promise.all([
    listPapers(f),
    prisma.pastPaper.findMany({ where: { subject: { not: null } }, distinct: ["subject"], select: { subject: true }, orderBy: { subject: "asc" } }),
    prisma.pastPaper.findMany({ where: { year: { not: null } }, distinct: ["year"], select: { year: true }, orderBy: { year: "desc" } }),
  ]);
  const filtered = Object.values(f).some(Boolean);

  return (
    <>
      <PageHero
        eyebrow="Free for everyone"
        title="Past papers"
        intro="Question papers and memos from the national Department of Basic Education and the provincial education departments. No sign-in needed."
      />
      <Section>
        <form method="get" className="mb-6 flex flex-wrap items-end gap-3" aria-label="Filter past papers">
          <label className="flex flex-col gap-1 text-xs font-medium text-gray-600">Grade
            <select name="grade" defaultValue={f.grade ?? ""} className={select}>
              <option value="">All grades</option>
              {[12, 11, 10, 9, 8].map((g) => <option key={g} value={g}>Grade {g}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium text-gray-600">Subject
            <select name="subject" defaultValue={f.subject ?? ""} className={select}>
              <option value="">All subjects</option>
              {subjects.map((s) => <option key={s.subject} value={s.subject!}>{s.subject}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium text-gray-600">Year
            <select name="year" defaultValue={f.year ?? ""} className={select}>
              <option value="">All years</option>
              {years.map((y) => <option key={y.year} value={y.year!}>{y.year}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium text-gray-600">From
            <select name="source" defaultValue={f.source ?? ""} className={select}>
              <option value="">National and provincial</option>
              {Object.entries(SOURCE_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium text-gray-600">Province
            <select name="province" defaultValue={f.province ?? ""} className={select}>
              <option value="">Any province</option>
              {PROVINCES.map((p) => <option key={p}>{p}</option>)}
            </select>
          </label>
          <button className="rounded-full bg-[var(--brand)] px-5 py-2 text-sm font-semibold text-white hover:brightness-110">Show</button>
          {filtered && <Link href="/past-papers" className="py-2 text-sm text-gray-500 hover:underline">Clear</Link>}
        </form>

        {papers.length === 0 ? (
          <p className="text-gray-500">No papers match. Try fewer filters.</p>
        ) : (
          <PaperList papers={papers} />
        )}
        <p className="mt-8 text-xs text-gray-400">
          Papers linked from education.gov.za and the provincial department websites belong to those departments and
          open on their sites.
        </p>
      </Section>
      <CtaBand title="Want help with the answers?" body="Register to get lesson videos, study material and a test after every lesson." />
    </>
  );
};

export default PastPapersPage;
