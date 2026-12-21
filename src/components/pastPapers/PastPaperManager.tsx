"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { deletePastPaper } from "@/lib/pastPaperActions";
import { makePractice } from "@/lib/practiceActions";

type Paper = {
  id: number; title: string; source: string; province: string | null; grade: number | null;
  subject: string | null; year: number | null; session: string | null;
  paperUrl: string | null; memoUrl: string | null; paperFile: boolean; memoFile: boolean;
  practiceStatus: string | null; practiceQuestions: number;
};

const field = "rounded-lg border border-gray-300 p-2 text-sm";

// Admins add past papers (a link, an uploaded PDF, or both) and remove them
const PastPaperManager = ({ papers, subjects, provinces, sessions }: {
  papers: Paper[]; subjects: string[]; provinces: string[]; sessions: string[];
}) => {
  const router = useRouter();
  const [source, setSource] = useState("NATIONAL");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [pending, start] = useTransition();

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    const form = e.currentTarget;
    const res = await fetch("/api/past-papers", { method: "POST", body: new FormData(form) }).catch(() => null);
    setBusy(false);
    if (!res?.ok) {
      setError((await res?.json().catch(() => null))?.error ?? "Couldn't save the paper. Check your connection.");
      return;
    }
    form.reset();
    setSource("NATIONAL");
    router.refresh();
  };

  return (
    <div className="flex flex-col gap-6">
      <form onSubmit={submit} className="grid gap-3 rounded-xl border border-gray-200 p-4 md:grid-cols-3">
        <h2 className="md:col-span-3 font-semibold">Add a past paper</h2>
        <label className="flex flex-col gap-1 text-xs font-medium text-gray-600 md:col-span-3">Title
          <input name="title" required maxLength={160} placeholder="e.g. Mathematics P1 November 2025" className={field} />
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-gray-600">From
          <select name="source" value={source} onChange={(e) => setSource(e.target.value)} className={field}>
            <option value="NATIONAL">National (DBE)</option>
            <option value="PROVINCIAL">Provincial department</option>
            <option value="OTHER">Other department</option>
          </select>
        </label>
        {source === "PROVINCIAL" ? (
          <label className="flex flex-col gap-1 text-xs font-medium text-gray-600">Province
            <select name="province" required className={field}>
              <option value="">Choose…</option>
              {provinces.map((p) => <option key={p}>{p}</option>)}
            </select>
          </label>
        ) : <span className="hidden md:block" />}
        <label className="flex flex-col gap-1 text-xs font-medium text-gray-600">Grade
          <select name="grade" className={field}>
            <option value="">Several grades</option>
            {[12, 11, 10, 9, 8].map((g) => <option key={g} value={g}>Grade {g}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-gray-600">Subject
          <input name="subject" list="pp-subjects" placeholder="Empty = all subjects" className={field} />
          <datalist id="pp-subjects">{subjects.map((s) => <option key={s} value={s} />)}</datalist>
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-gray-600">Year
          <input name="year" type="number" min={1995} max={2099} placeholder="2025" className={field} />
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-gray-600">Exam
          <input name="session" list="pp-sessions" placeholder="November" className={field} />
          <datalist id="pp-sessions">{sessions.map((s) => <option key={s} value={s} />)}</datalist>
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-gray-600">Link to the paper
          <input name="paperUrl" type="url" placeholder="https://www.education.gov.za/…" className={field} />
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-gray-600">Link to the memo
          <input name="memoUrl" type="url" placeholder="https://…" className={field} />
        </label>
        <span className="hidden md:block" />
        <label className="flex flex-col gap-1 text-xs font-medium text-gray-600">…or upload the paper (PDF)
          <input name="paperFile" type="file" accept="application/pdf,.pdf" className="text-sm" />
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-gray-600">…and the memo (PDF)
          <input name="memoFile" type="file" accept="application/pdf,.pdf" className="text-sm" />
        </label>
        <div className="md:col-span-3 flex items-center gap-3">
          <button disabled={busy} className="rounded-full bg-indigo-600 px-5 py-2 text-sm font-semibold text-white disabled:opacity-50">
            {busy ? "Saving…" : "Add paper"}
          </button>
          {error && <p className="text-sm text-red-600">{error}</p>}
        </div>
      </form>

      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-xs text-gray-500">
            <th className="p-2">Paper</th><th className="p-2 hidden md:table-cell">From</th>
            <th className="p-2 hidden md:table-cell">Grade · year</th><th className="p-2">Files</th><th className="p-2">Practice</th><th />
          </tr>
        </thead>
        <tbody>
          {papers.map((p) => (
            <tr key={p.id} className="border-t border-gray-100 even:bg-slate-50 align-top">
              <td className="p-2"><p className="font-medium">{p.title}</p><p className="text-xs text-gray-500">{p.subject ?? "All subjects"}</p></td>
              <td className="p-2 hidden md:table-cell">{p.source === "PROVINCIAL" ? p.province : p.source === "NATIONAL" ? "National (DBE)" : "Other"}</td>
              <td className="p-2 hidden md:table-cell">{p.grade ? `Grade ${p.grade}` : "Several"}{p.year ? ` · ${p.year}` : ""}{p.session ? ` ${p.session}` : ""}</td>
              <td className="p-2 text-xs">
                {p.paperFile ? <a className="text-indigo-700 hover:underline" href={`/api/past-papers/${p.id}/paper`} target="_blank">PDF</a>
                  : p.paperUrl ? <a className="text-indigo-700 hover:underline" href={p.paperUrl} target="_blank" rel="noopener noreferrer">Link</a> : null}
                {(p.memoFile || p.memoUrl) && " · "}
                {p.memoFile ? <a className="text-indigo-700 hover:underline" href={`/api/past-papers/${p.id}/memo`} target="_blank">Memo PDF</a>
                  : p.memoUrl ? <a className="text-indigo-700 hover:underline" href={p.memoUrl} target="_blank" rel="noopener noreferrer">Memo link</a> : null}
              </td>
              <td className="p-2 text-xs">
                {p.practiceStatus ? (
                  <a href={`/list/practice/${p.id}`} className="font-semibold text-indigo-700 hover:underline">
                    {p.practiceStatus === "PUBLISHED" ? `Live · ${p.practiceQuestions} Qs` : p.practiceStatus === "PENDING" ? "Check & publish" : p.practiceStatus === "GENERATING" ? "Being written…" : "Failed: see why"}
                  </a>
                ) : (p.paperFile || /\.pdf$/i.test(p.paperUrl ?? "")) ? (
                  <button disabled={pending} onClick={() => start(async () => {
                    const r = await makePractice(p.id);
                    if (r.error) setError(r.error); else router.refresh();
                  })} className="rounded-full border border-indigo-200 px-3 py-1 font-semibold text-indigo-700 hover:bg-indigo-50">Make practice</button>
                ) : <span className="text-gray-400">Upload the PDF</span>}
              </td>
              <td className="p-2 text-right">
                <button disabled={pending} onClick={() => confirm(`Remove "${p.title}"?`) && start(() => deletePastPaper(p.id))}
                  className="rounded-full px-3 py-1 text-xs font-semibold text-red-600 hover:bg-red-50">Remove</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

export default PastPaperManager;
