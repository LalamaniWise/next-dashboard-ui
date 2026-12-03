import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import PrintButton from "@/components/PrintButton";
import ShareAchievement from "@/components/ShareAchievement";
import { shareName, shareText, shareToken } from "@/lib/achievementShare";
import { auth } from "@/lib/auth";
import { gradeLabel } from "@/lib/phases";
import prisma from "@/lib/prisma";
import { CERTIFICATE_PERCENT, termReadiness, viewableLearner, xpOf } from "@/lib/quizzes";
import { getSettings, siteContent } from "@/lib/schoolSettings";

export const metadata: Metadata = { title: "Certificate of completion" };

// A learner's certificate for one subject and term: shown only once they
// have more than CERTIFICATE_PERCENT of that subject's XP for the term.
// Printed on its own, outside the dashboard, so it fills the page.
const CertificatePage = async ({ searchParams }: { searchParams: Promise<{ [key: string]: string | undefined }> }) => {
  const { userId, role } = await auth();
  if (!userId) redirect("/sign-in");
  const query = await searchParams;

  const learner = await viewableLearner(role, userId, query.student);
  const term = await prisma.term.findUnique({ where: { id: Number(query.term) || -1 } });
  if (!learner || !term) notFound();
  const progress = await termReadiness(learner, term);
  const subject = progress.subjects.find((s) => String(s.subjectId) === query.subject);
  if (!subject) notFound();

  const back = `/list/progress?term=${term.id}${role === "student" ? "" : `&student=${learner.id}`}`;
  if (!subject.certified) {
    return (
      <main className="min-h-screen flex items-center justify-center p-4 bg-gray-50">
        <div className="card p-6 max-w-md text-sm text-gray-600 flex flex-col gap-3">
          <p>
            The {subject.name} certificate for {term.name} needs more than {CERTIFICATE_PERCENT}% of the term&apos;s XP.
            So far: {xpOf(subject.earned)} of {xpOf(subject.total)} XP ({subject.percent}%).
          </p>
          <Link href={back} className="text-indigo-600 hover:underline">← Back to progress</Link>
        </div>
      </main>
    );
  }

  const settings = await getSettings();
  const { logoUrl } = siteContent(settings);
  // Learners and parents can share it; the public page shows only the first name and initial
  const achievement = {
    name: shareName(learner.name, learner.surname),
    grade: learner.grade.level,
    subject: subject.name,
    term: term.name,
    milestone: CERTIFICATE_PERCENT,
    xp: xpOf(subject.earned),
    totalXp: xpOf(subject.total),
  };
  const share =
    role === "student" || role === "parent"
      ? { path: `/share/${await shareToken(achievement)}`, text: shareText(achievement, settings.schoolName) }
      : null;
  const issued = new Date().toLocaleDateString("en-ZA", { day: "numeric", month: "long", year: "numeric" });

  return (
    <main className="min-h-screen bg-gray-100 p-4 sm:p-8 flex flex-col items-center gap-4 print:bg-white print:p-0">
      <style>{"@page { size: A4 landscape; margin: 0; }"}</style>
      <div className="flex w-full max-w-4xl items-center justify-between gap-4 print:hidden">
        <Link href={back} className="text-sm text-gray-600 hover:text-gray-900">← Back to progress</Link>
        <div className="flex items-center gap-2">
          {share && <ShareAchievement path={share.path} text={share.text} label="Share certificate" />}
          <PrintButton />
        </div>
      </div>

      <article className="w-full max-w-4xl aspect-[297/210] bg-white shadow-lg print:shadow-none print:max-w-none print:w-[297mm] print:h-[210mm] p-3 sm:p-5">
        <div className="h-full border-[6px] border-double border-indigo-700 p-4 sm:p-10 flex flex-col items-center justify-between text-center">
          <div className="flex flex-col items-center gap-2">
            <Image src={logoUrl} alt="" width={80} height={80} unoptimized className="h-12 w-12 sm:h-20 sm:w-20 object-contain" />
            <p className="text-xs sm:text-sm font-semibold uppercase tracking-[0.3em] text-indigo-700">{settings.schoolName}</p>
          </div>

          <div className="flex flex-col items-center gap-2 sm:gap-4">
            <h1 className="font-serif text-2xl sm:text-5xl text-gray-900">Certificate of Completion</h1>
            <p className="text-xs sm:text-base text-gray-600">This certifies that</p>
            <p className="font-serif text-xl sm:text-4xl font-semibold text-gray-900 border-b border-gray-300 px-6 pb-1">
              {learner.name} {learner.surname}
            </p>
            <p className="text-xs sm:text-base text-gray-700 max-w-xl">
              has completed the {term.name} work in{" "}
              <span className="font-semibold">
                {gradeLabel(learner.grade.level)} {subject.name}
              </span>
              , earning {xpOf(subject.earned)} of {xpOf(subject.total)} XP ({subject.percent}%) on the lesson tests and
              term exam.
            </p>
          </div>

          <div className="flex w-full items-end justify-between text-[10px] sm:text-xs text-gray-500">
            <span>Issued {issued}</span>
            <span className="text-2xl sm:text-4xl" aria-hidden>🎓</span>
            <span>More than {CERTIFICATE_PERCENT}% of the term&apos;s learning XP</span>
          </div>
        </div>
      </article>
    </main>
  );
};

export default CertificatePage;
