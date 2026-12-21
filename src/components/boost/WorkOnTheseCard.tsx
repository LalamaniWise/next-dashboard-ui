import Link from "next/link";
import prisma from "@/lib/prisma";
import { weakTopics } from "@/lib/studyBoost";

// Topics from recent tests the learner found hard, and what to do next
const WorkOnTheseCard = async ({ studentId, name, forParent = false }: { studentId: string; name?: string; forParent?: boolean }) => {
  const topics = await weakTopics(studentId);
  if (topics.length === 0) return null;
  const subjects = [...new Set(topics.map((t) => t.subject).filter(Boolean))];
  const practice = forParent
    ? []
    : await prisma.pastPaper.findMany({ where: { practiceStatus: "PUBLISHED", subject: { in: subjects } }, select: { subject: true }, distinct: ["subject"] });
  const hasPractice = new Set(practice.map((p) => p.subject));

  return (
    <section className="card p-4">
      <h2 className="text-lg font-semibold">{forParent ? `${name} could work on` : "Work on these"}</h2>
      <p className="mb-3 text-xs text-gray-500">
        {forParent ? "Recent tests where they got under 60%." : "Recent tests where you got under 60%. Go back to the lesson, then practise."}
      </p>
      <ul className="flex flex-col gap-3">
        {topics.map((t) => (
          <li key={t.quizId} className="rounded-xl border border-amber-100 bg-amber-50/60 p-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-sm font-medium text-gray-900">{t.title}</p>
                <p className="text-xs text-gray-500">{t.subject}</p>
              </div>
              <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">{t.percent}%</span>
            </div>
            {!forParent && (
              <div className="mt-2 flex flex-wrap gap-2 text-xs font-semibold">
                {t.href && <Link href={t.href} className="rounded-full bg-white px-3 py-1 text-indigo-700 ring-1 ring-indigo-100">{t.hrefLabel}</Link>}
                <Link href={`/list/tutor?q=${encodeURIComponent(`Help me understand ${t.title}${t.subject ? ` (${t.subject})` : ""}. I got ${t.percent}% on the test.`)}`}
                  className="rounded-full bg-white px-3 py-1 text-indigo-700 ring-1 ring-indigo-100">Ask NOVA</Link>
                {hasPractice.has(t.subject) && <Link href="/list/practice" className="rounded-full bg-white px-3 py-1 text-indigo-700 ring-1 ring-indigo-100">Practise past papers</Link>}
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
};

export default WorkOnTheseCard;
