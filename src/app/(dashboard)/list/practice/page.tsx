import Link from "next/link";
import { auth } from "@/lib/auth";
import { practiceFor } from "@/lib/practice";
import prisma from "@/lib/prisma";

// Learners: practise past papers as multiple-choice rounds, as often as they
// like. Admins: what's ready, and where to make more.
const PracticePage = async () => {
  const { userId, role } = await auth();

  if (role === "admin") {
    const papers = await prisma.pastPaper.findMany({
      where: { practiceStatus: { not: null } },
      select: { id: true, title: true, subject: true, grade: true, practiceStatus: true, _count: { select: { practiceQuestions: true, practiceAttempts: true } } },
      orderBy: { practiceUpdatedAt: "desc" },
    });
    return (
      <div className="card p-4 m-4 mt-0">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-lg font-semibold">Past-paper practice</h1>
          <Link href="/list/past-papers" className="text-sm text-indigo-700 hover:underline">Make practice from a paper →</Link>
        </div>
        <p className="mb-3 text-xs text-gray-500">Claude turns an uploaded paper (and its memo) into multiple-choice questions. Check them, then publish.</p>
        {papers.length === 0 ? (
          <p className="text-sm text-gray-500">None yet. On Past papers, press “Make practice” next to an uploaded paper.</p>
        ) : (
          <ul className="divide-y divide-gray-100 text-sm">
            {papers.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <Link href={`/list/practice/${p.id}`} className="font-medium hover:underline">{p.title}</Link>
                <span className="text-xs text-gray-500">
                  {p.subject ?? "All subjects"}{p.grade ? ` · Grade ${p.grade}` : ""} · {p._count.practiceQuestions} questions · practised {p._count.practiceAttempts}×
                </span>
                <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${p.practiceStatus === "PUBLISHED" ? "bg-emerald-100 text-emerald-800" : p.practiceStatus === "FAILED" ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-800"}`}>
                  {p.practiceStatus === "PUBLISHED" ? "Live" : p.practiceStatus === "PENDING" ? "Check & publish" : p.practiceStatus === "GENERATING" ? "Being written…" : "Failed"}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  }

  const { papers, locked } = await practiceFor(userId!);
  const bySubject = new Map<string, typeof papers>();
  for (const p of papers) {
    const k = p.subject ?? "General";
    bySubject.set(k, [...(bySubject.get(k) ?? []), p]);
  }
  return (
    <div className="flex flex-col gap-4 m-4 mt-0">
      <div className="card p-4">
        <h1 className="text-lg font-semibold">Past-paper practice</h1>
        <p className="text-sm text-gray-600">
          Exam-style questions from real past papers. Practise as often as you like: you see the right answers straight away, and it never counts as a mark.
        </p>
        {locked.length > 0 && (
          <p className="mt-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
            More practice for {locked.join(", ")} opens when you <Link href="/list/subscribe" className="font-semibold underline">subscribe</Link>.
          </p>
        )}
      </div>
      {papers.length === 0 && locked.length === 0 && (
        <div className="card p-4 text-sm text-gray-500">No practice papers for your subjects yet. Check again soon.</div>
      )}
      {[...bySubject].map(([subject, list]) => (
        <div key={subject} className="card p-4">
          <h2 className="mb-2 font-semibold">{subject}</h2>
          <ul className="divide-y divide-gray-100">
            {list.map((p) => {
              const best = p.practiceAttempts.reduce((m, a) => Math.max(m, Math.round((a.score / a.total) * 100)), -1);
              return (
                <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <div>
                    <p className="text-sm font-medium">{p.title}</p>
                    <p className="text-xs text-gray-500">
                      {p._count.practiceQuestions} questions
                      {best >= 0 ? ` · best ${best}% · ${p.practiceAttempts.length} ${p.practiceAttempts.length === 1 ? "try" : "tries"}` : ""}
                    </p>
                  </div>
                  <Link href={`/list/practice/${p.id}`} className="rounded-full bg-indigo-600 px-4 py-1.5 text-sm font-semibold text-white">
                    {best >= 0 ? "Practise again" : "Practise"}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
};

export default PracticePage;
