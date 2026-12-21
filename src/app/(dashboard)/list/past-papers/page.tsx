import Link from "next/link";
import PastPaperManager from "@/components/pastPapers/PastPaperManager";
import { PROVINCES, SESSIONS } from "@/lib/pastPapers";
import prisma from "@/lib/prisma";

// Admins only (see routeAccessMap): the past papers on the public website
export const maxDuration = 300;

const PastPapersAdminPage = async () => {
  const [papers, subjects] = await Promise.all([
    prisma.pastPaper.findMany({ orderBy: [{ createdAt: "desc" }], include: { _count: { select: { practiceQuestions: true } } } }),
    prisma.subject.findMany({ select: { name: true }, orderBy: { name: "asc" } }),
  ]);
  return (
    <div className="card p-4 flex-1 m-4 mt-0">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-semibold">Past papers</h1>
          <p className="text-xs text-gray-500">
            Free on the website for everyone. Link to the official national and provincial papers, or upload PDFs.
          </p>
        </div>
        <Link href="/past-papers" className="text-sm text-indigo-700 hover:underline">View on the website →</Link>
      </div>
      <PastPaperManager
        papers={papers.map(({ _count, ...p }) => ({ ...p, paperFile: !!p.paperFile, memoFile: !!p.memoFile, practiceQuestions: _count.practiceQuestions }))}
        subjects={subjects.map((s) => s.name)}
        provinces={PROVINCES}
        sessions={SESSIONS}
      />
    </div>
  );
};

export default PastPapersAdminPage;
