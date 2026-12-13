import Link from "next/link";
import ShareAchievement from "@/components/ShareAchievement";
import { shareName, shareText, shareToken } from "@/lib/achievementShare";
import { auth } from "@/lib/auth";
import { gradeLabel } from "@/lib/phases";
import prisma from "@/lib/prisma";
import {
  CERTIFICATE_PERCENT,
  currentTerm,
  EXAM_UNLOCK_PERCENT,
  MILESTONES,
  milestoneReached,
  QuizLearner,
  quizLearnersFor,
  SubjectProgress,
  termReadiness,
  viewableLearner,
  XP_PER_MARK,
  xpOf,
} from "@/lib/quizzes";
import { getSettings } from "@/lib/schoolSettings";

// Share links for the milestones a learner has reached, by "subject:percent"
type Shares = Map<string, { path: string; text: string }>;

const kindText = { video: "Lesson video", material: "Study material", exam: "Term exam" } as const;

// The marks still needed to pass a share of the total; strictly more than it when moreThan
const marksToReach = (percent: number, earned: number, total: number, moreThan = false) =>
  Math.max(0, (moreThan ? Math.floor((percent * total) / 100) + 1 : Math.ceil((percent * total) / 100)) - earned);

const SubjectCard = ({
  s,
  student,
  termId,
  viewer,
  shares,
}: {
  s: SubjectProgress;
  student: QuizLearner;
  termId: number;
  viewer: string | undefined;
  shares: Shares;
}) => {
  const certificateShare = shares.get(`${s.name}:${CERTIFICATE_PERCENT}`);
  const exam = s.items.find((i) => i.kind === "exam");
  const testLink = (quizId: number) => `/list/tests/${quizId}${viewer === "student" ? "" : `?student=${student.id}`}`;
  const toCertificate = marksToReach(CERTIFICATE_PERCENT, s.earned, s.total, true);
  const toExam = marksToReach(EXAM_UNLOCK_PERCENT, s.testEarned, s.testTotal);

  return (
    <section className="card p-4 flex flex-col gap-4">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h3 className="text-base font-semibold text-gray-900">{s.name}</h3>
          <p className="text-xs text-gray-500">
            {xpOf(s.earned)} of {xpOf(s.total)} XP · {s.percent}%
          </p>
        </div>
        {s.certified && s.subjectId !== null ? (
          <div className="flex items-center gap-2">
            <Link
              href={`/certificate?student=${student.id}&term=${termId}&subject=${s.subjectId}`}
              className="rounded-full bg-green-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-green-700"
            >
              🎓 View certificate
            </Link>
            {certificateShare && <ShareAchievement path={certificateShare.path} text={certificateShare.text} />}
          </div>
        ) : (
          <span className="rounded-full bg-gray-100 px-3 py-1 text-xs text-gray-600">
            {xpOf(toCertificate)} XP to the certificate
          </span>
        )}
      </div>

      {/* XP bar with a tick at each milestone */}
      <div className="relative pt-1 pb-5">
        <div
          className="h-3 rounded-full bg-gray-100"
          role="progressbar"
          aria-label={`${s.name} XP`}
          aria-valuenow={s.percent}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div className={`h-3 rounded-full ${s.certified ? "bg-green-500" : "bg-indigo-500"}`} style={{ width: `${s.percent}%` }} />
        </div>
        {MILESTONES.filter((m) => m.percent < 100).map((m) => (
          <span key={m.percent} className="absolute top-0 h-5 border-l-2 border-white" style={{ left: `${m.percent}%` }} aria-hidden>
            <span className="absolute top-5 -translate-x-1/2 text-[10px] text-gray-400">{m.percent}%</span>
          </span>
        ))}
      </div>

      <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {MILESTONES.map((m) => {
          const reached = milestoneReached(m, s.earned, s.total);
          const share = reached ? shares.get(`${s.name}:${m.percent}`) : undefined;
          return (
            <li
              key={m.percent}
              className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm ${reached ? "bg-green-50 text-green-800" : "bg-gray-50 text-gray-500"}`}
            >
              <span aria-hidden>{reached ? "✓" : "○"}</span>
              <span>
                {m.label}{" "}
                <span className="text-xs">
                  ({"moreThan" in m ? "more than " : ""}
                  {m.percent}%)
                </span>
              </span>
              <span className="sr-only">{reached ? "reached" : "not reached yet"}</span>
              {share && (
                <span className="ml-auto">
                  <ShareAchievement path={share.path} text={share.text} />
                </span>
              )}
            </li>
          );
        })}
      </ul>

      <div className="rounded-lg bg-lamaSkyLight px-3 py-2 text-sm text-gray-700">
        {!exam ? (
          "The term exam hasn't been published yet."
        ) : exam.score !== null ? (
          <>
            Term exam: <span className="font-medium">{exam.score}/{exam.marks}</span> ({xpOf(exam.score)} XP).{" "}
            <Link href={testLink(exam.quizId)} className="text-indigo-600 hover:underline">
              See answers
            </Link>
          </>
        ) : s.examUnlocked ? (
          <>
            The term exam is open: {exam.marks} marks, {xpOf(exam.marks)} XP.{" "}
            {viewer === "student" ? (
              <Link href={testLink(exam.quizId)} className="font-medium text-indigo-600 hover:underline">
                Write the exam
              </Link>
            ) : (
              "Not written yet."
            )}
          </>
        ) : (
          `The term exam opens at ${EXAM_UNLOCK_PERCENT}% of the tests' XP: ${xpOf(toExam)} XP to go.`
        )}
      </div>

      <ul className="flex flex-col divide-y divide-gray-100">
        {s.items
          .filter((i) => i.kind !== "exam")
          .map((i) => (
            <li key={i.quizId} className="flex items-center justify-between gap-4 py-2 text-sm">
              <div>
                <p className="text-gray-900">{i.title}</p>
                <p className="text-xs text-gray-500">{kindText[i.kind]}</p>
              </div>
              {i.score !== null ? (
                <Link href={testLink(i.quizId)} className="shrink-0 text-xs font-medium text-gray-700 hover:underline">
                  {xpOf(i.score)} / {xpOf(i.marks)} XP
                </Link>
              ) : viewer === "student" ? (
                <Link href={testLink(i.quizId)} className="shrink-0 text-xs font-medium text-indigo-600 hover:underline">
                  Earn {xpOf(i.marks)} XP
                </Link>
              ) : (
                <span className="shrink-0 text-xs text-gray-500">Not taken · {xpOf(i.marks)} XP</span>
              )}
            </li>
          ))}
      </ul>
    </section>
  );
};

// A learner's XP, milestones, term exams and certificates, term by term
const ProgressPage = async ({ searchParams }: { searchParams: Promise<{ [key: string]: string | undefined }> }) => {
  const { userId, role } = await auth();
  const query = await searchParams;

  let learners = await quizLearnersFor(role, userId);
  if (query.student) {
    const one = await viewableLearner(role, userId, query.student);
    learners = one ? [one] : [];
  }
  if (learners === null) {
    return (
      <div className="flex-1 m-4 mt-0 card p-4 text-sm text-gray-600">
        Open a learner from <Link href="/list/tests#readiness" className="text-indigo-600 hover:underline">Tests → Learner readiness</Link> to see their progress.
      </div>
    );
  }
  if (learners.length === 0) {
    return (
      <div className="flex-1 m-4 mt-0 card p-4 text-sm text-gray-500">
        {role === "parent" ? "Link your child on your dashboard to see their progress." : "Progress shows here once your account is set up."}
      </div>
    );
  }

  const terms = await prisma.term.findMany({ where: { startDate: { lte: new Date() } }, orderBy: { startDate: "desc" } });
  const term = terms.find((t) => String(t.id) === query.term) ?? (await currentTerm());
  if (!term) {
    return <div className="flex-1 m-4 mt-0 card p-4 text-sm text-gray-500">Progress shows once the school has set this year&apos;s term dates.</div>;
  }
  const progress = await Promise.all(learners.map(async (s) => ({ s, r: await termReadiness(s, term) })));
  const keep = query.student ? `&student=${query.student}` : "";

  // Learners and their parents can share each milestone reached
  const { schoolName } = await getSettings();
  const shares: Shares[] = await Promise.all(
    progress.map(async ({ s, r }) =>
      role !== "student" && role !== "parent"
        ? new Map()
        : new Map(
            await Promise.all(
              r.subjects.flatMap((sub) =>
                MILESTONES.filter((m) => milestoneReached(m, sub.earned, sub.total)).map(async (m) => {
                  const a = {
                    name: shareName(s.name, s.surname),
                    grade: s.grade.level,
                    subject: sub.name,
                    term: term.name,
                    milestone: m.percent,
                    xp: xpOf(sub.earned),
                    totalXp: xpOf(sub.total),
                  };
                  return [`${sub.name}:${m.percent}`, { path: `/share/${await shareToken(a)}`, text: shareText(a, schoolName) }] as const;
                })
              )
            )
          )
    )
  );

  return (
    <div className="flex-1 m-4 mt-0 flex flex-col gap-4">
      <section className="card p-4 flex flex-col gap-3">
        <div>
          <h1 className="text-lg font-semibold">Progress</h1>
          <p className="text-xs text-gray-500 max-w-2xl">
            Every mark on a test earns {XP_PER_MARK} XP. Each term, every subject has milestones: the term exam opens at{" "}
            {EXAM_UNLOCK_PERCENT}% of the XP from its tests, and more than {CERTIFICATE_PERCENT}% of the term&apos;s XP,
            exam included, earns a certificate of completion.
          </p>
        </div>
        {terms.length > 1 && (
          <nav className="flex flex-wrap gap-2" aria-label="Terms">
            {terms.map((t) => (
              <Link
                key={t.id}
                href={`/list/progress?term=${t.id}${keep}`}
                aria-current={t.id === term.id ? "page" : undefined}
                className={`rounded-full px-3 py-1 text-sm ${t.id === term.id ? "bg-indigo-500 text-white" : "bg-gray-100 text-gray-700 hover:bg-gray-200"}`}
              >
                {t.name}
              </Link>
            ))}
          </nav>
        )}
      </section>

      {progress.map(({ s, r }, n) => (
        <div key={s.id} className="flex flex-col gap-4">
          <section className="card p-4 flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="text-lg font-semibold">
                {role === "student" ? "Your XP" : `${s.name} ${s.surname}`}{" "}
                <span className="text-sm font-normal text-gray-500">· {gradeLabel(s.grade.level)} · {term.name}</span>
              </h2>
              <p className="text-xs text-gray-500">
                {r.taken} of {r.tests} test{r.tests === 1 ? "" : "s"} done ·{" "}
                {r.subjects.filter((sub) => sub.certified).length} certificate
                {r.subjects.filter((sub) => sub.certified).length === 1 ? "" : "s"}
              </p>
            </div>
            <p className="text-3xl font-semibold text-gray-900">
              {xpOf(r.earned)} <span className="text-base font-normal text-gray-500">/ {xpOf(r.total)} XP</span>
            </p>
          </section>
          {r.subjects.length === 0 ? (
            <p className="card p-4 text-sm text-gray-500">No tests have been published for {term.name} yet.</p>
          ) : (
            r.subjects.map((sub) => (
              <SubjectCard key={sub.name} s={sub} student={s} termId={term.id} viewer={role} shares={shares[n]} />
            ))
          )}
        </div>
      ))}
    </div>
  );
};

export default ProgressPage;
