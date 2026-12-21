import type { PastPaper } from "@prisma/client";

const SOURCE_BADGE: Record<string, string> = {
  NATIONAL: "bg-indigo-50 text-indigo-700",
  PROVINCIAL: "bg-emerald-50 text-emerald-700",
  OTHER: "bg-amber-50 text-amber-700",
};
const SOURCE_TEXT: Record<string, string> = { NATIONAL: "National (DBE)", PROVINCIAL: "Provincial", OTHER: "Department" };

const host = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
};

// Past papers as cards: paper and memo links (uploaded PDFs or the official site)
const PaperList = ({ papers }: { papers: PastPaper[] }) => (
  <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
    {papers.map((p) => {
      const paperHref = p.paperFile ? `/api/past-papers/${p.id}/paper` : p.paperUrl;
      const memoHref = p.memoFile ? `/api/past-papers/${p.id}/memo` : p.memoUrl;
      const external = !p.paperFile && p.paperUrl;
      return (
        <li key={p.id} className="flex flex-col rounded-2xl border border-gray-100 p-5 shadow-sm">
          <div className="flex flex-wrap gap-1.5 text-xs font-medium">
            <span className={`rounded-full px-2 py-0.5 ${SOURCE_BADGE[p.source]}`}>
              {p.source === "PROVINCIAL" && p.province ? p.province : SOURCE_TEXT[p.source]}
            </span>
            <span className="rounded-full bg-gray-100 px-2 py-0.5 text-gray-700">{p.grade ? `Grade ${p.grade}` : "Grades 10–12"}</span>
            {p.year && <span className="rounded-full bg-gray-100 px-2 py-0.5 text-gray-700">{p.year}{p.session ? ` · ${p.session}` : ""}</span>}
          </div>
          <h3 className="mt-3 font-semibold text-gray-900">{p.title}</h3>
          <p className="text-sm text-gray-500">{p.subject ?? "All subjects"}</p>
          <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
            {paperHref && (
              <a href={paperHref} target="_blank" rel="noopener noreferrer"
                className="rounded-full bg-[var(--brand,#4f46e5)] px-4 py-1.5 font-semibold text-white hover:brightness-110">
                {external ? "Open papers" : "Question paper"}
              </a>
            )}
            {memoHref && (
              <a href={memoHref} target="_blank" rel="noopener noreferrer"
                className="rounded-full border border-gray-300 px-4 py-1.5 font-semibold text-gray-700 hover:bg-gray-50">
                Memo
              </a>
            )}
          </div>
          {external && <p className="mt-2 text-xs text-gray-400">Opens {host(p.paperUrl!)}</p>}
        </li>
      );
    })}
  </ul>
);

export default PaperList;
