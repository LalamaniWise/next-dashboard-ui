import { CtaBand, PageHero, Section } from "@/components/site/SiteBlocks";
import PaperList from "@/components/site/PaperList";
import { auth } from "@/lib/auth";
import { materialTypeLabels } from "@/lib/materialTypes";
import { formatRand } from "@/lib/money";
import { gradesSummary } from "@/lib/phases";
import prisma from "@/lib/prisma";
import { getSettings } from "@/lib/schoolSettings";
import { planPrice, subscriptionsActive, viewerUnlocked } from "@/lib/subscriptions";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ grade?: string }> };

export const generateMetadata = async ({ params }: Props): Promise<Metadata> => {
  const [s, { id }] = await Promise.all([getSettings(), params]);
  const subject = await prisma.subject.findUnique({ where: { id: parseInt(id) || -1 }, select: { name: true } });
  return { title: `${subject?.name ?? "Subject"} · ${s.schoolName}` };
};

const Lock = () => (
  <span aria-label="Locked" title="Register and subscribe to open" className="text-gray-400">🔒</span>
);

// One subject on the public website: what's inside (lesson videos, study
// material, tests) and how to unlock it. Titles are public; opening them
// needs a learner account and, once subscriptions start, a subscription.
const SubjectPage = async ({ params, searchParams }: Props) => {
  const [{ id }, { grade }, settings, { userId, role }] = await Promise.all([params, searchParams, getSettings(), auth()]);
  const subject = await prisma.subject.findUnique({
    where: { id: parseInt(id) || -1 },
    select: { id: true, name: true, description: true, grades: { select: { level: true }, orderBy: { level: "asc" } } },
  });
  if (!subject) notFound();

  const levels = subject.grades.map((g) => g.level);
  const level = parseInt(grade ?? "") || null;
  const chosen = level && levels.includes(level) ? level : null;

  const [videos, materials, papers, unlocked] = await Promise.all([
    prisma.video.findMany({
      where: {
        status: "PUBLISHED",
        youtubeUrl: { startsWith: "https://" },
        subjectName: subject.name,
        ...(chosen && { grades: { some: { level: chosen } } }),
      },
      select: { id: true, title: true, topic: true, grades: { select: { level: true } }, quiz: { select: { status: true } } },
      orderBy: { createdAt: "asc" },
      take: 40,
    }),
    prisma.material.findMany({
      where: { subjectId: subject.id, ...(chosen && { OR: [{ grade: { level: chosen } }, { gradeId: null }] }) },
      select: { id: true, title: true, type: true, grade: { select: { level: true } }, quiz: { select: { status: true } } },
      orderBy: { createdAt: "desc" },
      take: 40,
    }),
    prisma.pastPaper.findMany({
      where: { subject: subject.name, ...(chosen && { OR: [{ grade: chosen }, { grade: null }] }) },
      orderBy: [{ year: { sort: "desc", nulls: "last" } }],
      take: 6,
    }),
    viewerUnlocked(role, userId),
  ]);
  const tests = [...videos, ...materials].filter((x) => x.quiz?.status === "PUBLISHED").length;

  const p3 = formatRand(planPrice(settings, 3));
  const p6 = formatRand(planPrice(settings, 6));
  const learner = role === "student" || role === "parent";
  const open = !!userId && (!learner || !unlocked || unlocked.ids.includes(subject.id));

  const access = !userId ? (
    <div className="flex flex-wrap items-center gap-3">
      <Link href="/register" className="rounded-full bg-[var(--brand)] px-5 py-2.5 text-sm font-semibold text-white hover:brightness-110">
        Register as a student
      </Link>
      <Link href="/sign-in" className="text-sm font-medium text-gray-700 hover:text-[var(--brand)]">Already registered? Sign in</Link>
    </div>
  ) : open ? (
    <Link href={role === "student" || role === "parent" ? "/list/learning" : "/list/videos"}
      className="rounded-full bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700">
      Open in my dashboard
    </Link>
  ) : (
    <Link href="/list/subscribe" className="rounded-full bg-amber-500 px-5 py-2.5 text-sm font-semibold text-white hover:bg-amber-600">
      Subscribe to unlock
    </Link>
  );

  return (
    <>
      <PageHero eyebrow={gradesSummary(levels)} title={subject.name} intro={subject.description ?? "Lesson videos, study material and a test after every lesson."} />
      <Section>
        <div className="flex flex-col gap-4 rounded-2xl border border-gray-100 bg-gray-50 p-5 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="font-semibold text-gray-900">
              {videos.length} lesson video{videos.length === 1 ? "" : "s"} · {materials.length} study material
              {materials.length === 1 ? "" : "s"} · {tests} test{tests === 1 ? "" : "s"}
            </p>
            <p className="mt-1 text-sm text-gray-600">
              {open
                ? "You have access to this subject."
                : `Register as a student, then subscribe: ${p3} for 3 subjects or ${p6} for 6, for ${settings.subscriptionDays} days.`}
              {!subscriptionsActive(settings) && settings.subscriptionsFrom && !userId &&
                ` Registered learners get everything free until ${settings.subscriptionsFrom.toLocaleDateString("en-ZA", { day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Johannesburg" })}.`}
            </p>
          </div>
          {access}
        </div>

        {levels.length > 1 && (
          <nav className="mt-6 flex flex-wrap gap-2" aria-label="Grades">
            <Link href={`/subjects/${subject.id}`} className={`rounded-full px-3 py-1 text-sm ${!chosen ? "bg-[var(--brand)] text-white" : "bg-gray-100"}`}>All grades</Link>
            {levels.map((l) => (
              <Link key={l} href={`/subjects/${subject.id}?grade=${l}`}
                className={`rounded-full px-3 py-1 text-sm ${chosen === l ? "bg-[var(--brand)] text-white" : "bg-gray-100"}`}>
                Grade {l}
              </Link>
            ))}
          </nav>
        )}

        <div className="mt-6 grid gap-6 lg:grid-cols-2">
          <section>
            <h2 className="text-lg font-semibold text-gray-900">🎬 Tutorial videos</h2>
            {videos.length === 0 ? (
              <p className="mt-2 text-sm text-gray-500">Videos for this subject are coming soon.</p>
            ) : (
              <ul className="mt-3 flex flex-col divide-y divide-gray-100 rounded-2xl border border-gray-100">
                {videos.map((v) => (
                  <li key={v.id} className="flex items-center gap-3 p-3 text-sm">
                    {!open && <Lock />}
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium text-gray-900">{v.title}</p>
                      <p className="text-xs text-gray-500">
                        {gradesSummary(v.grades.map((g) => g.level))}
                        {v.topic ? ` · ${v.topic}` : ""}
                      </p>
                    </div>
                    {v.quiz?.status === "PUBLISHED" && <span className="shrink-0 rounded-full bg-indigo-50 px-2 py-0.5 text-xs text-indigo-700">+ test</span>}
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section>
            <h2 className="text-lg font-semibold text-gray-900">📚 Study material</h2>
            {materials.length === 0 ? (
              <p className="mt-2 text-sm text-gray-500">Study material for this subject is coming soon.</p>
            ) : (
              <ul className="mt-3 flex flex-col divide-y divide-gray-100 rounded-2xl border border-gray-100">
                {materials.map((m) => (
                  <li key={m.id} className="flex items-center gap-3 p-3 text-sm">
                    {!open && <Lock />}
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium text-gray-900">{m.title}</p>
                      <p className="text-xs text-gray-500">
                        {materialTypeLabels[m.type]}
                        {m.grade ? ` · Grade ${m.grade.level}` : ""}
                      </p>
                    </div>
                    {m.quiz?.status === "PUBLISHED" && <span className="shrink-0 rounded-full bg-indigo-50 px-2 py-0.5 text-xs text-indigo-700">+ test</span>}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        {papers.length > 0 && (
          <section className="mt-10">
            <div className="mb-3 flex items-end justify-between gap-4">
              <h2 className="text-lg font-semibold text-gray-900">📝 Past papers (free)</h2>
              <Link href={`/past-papers?subject=${encodeURIComponent(subject.name)}`} className="text-sm font-semibold text-[var(--brand)] hover:underline">
                All {subject.name} papers →
              </Link>
            </div>
            <PaperList papers={papers} />
          </section>
        )}
      </Section>
      <CtaBand title={`Learn ${subject.name} with us`} body="Lesson videos, study material and a test after every lesson, on your phone." />
    </>
  );
};

export default SubjectPage;
