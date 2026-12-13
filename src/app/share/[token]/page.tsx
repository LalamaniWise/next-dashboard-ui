import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { achievementCourse, achievementHeadline, readShareToken } from "@/lib/achievementShare";
import { getSettings, siteContent } from "@/lib/schoolSettings";

type Props = { params: Promise<{ token: string }> };

// The public page a shared achievement links to. Social media show its
// title, description and picture (opengraph-image.tsx) as the preview.
export const generateMetadata = async ({ params }: Props): Promise<Metadata> => {
  const a = await readShareToken((await params).token);
  if (!a) return { title: "Achievement" };
  const { schoolName } = await getSettings();
  const title = `${achievementHeadline(a)} ${achievementCourse(a).split(" · ")[0]}`;
  const description = `${a.term} with ${schoolName}: ${a.xp} of ${a.totalXp} XP earned on lesson tests.`;
  return {
    title,
    description,
    openGraph: { title, description, type: "website", siteName: schoolName },
    twitter: { card: "summary_large_image", title, description },
  };
};

const SharePage = async ({ params }: Props) => {
  const a = await readShareToken((await params).token);
  if (!a) notFound();
  const settings = await getSettings();
  const { logoUrl } = siteContent(settings);
  const percent = a.totalXp ? Math.floor((a.xp / a.totalXp) * 100) : 0;

  return (
    <main className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
      <article className="w-full max-w-lg rounded-2xl bg-white shadow-lg overflow-hidden">
        <div className="h-2" style={{ backgroundColor: settings.brandColor }} />
        <div className="p-6 sm:p-8 flex flex-col items-center gap-4 text-center">
          <Image src={logoUrl} alt="" width={64} height={64} unoptimized className="h-16 w-16 object-contain" />
          <p className="text-xs font-semibold uppercase tracking-widest text-gray-500">{settings.schoolName}</p>
          <span className="text-5xl" aria-hidden>
            {a.milestone >= 70 ? "🎓" : "⭐"}
          </span>
          <h1 className="text-2xl font-semibold text-gray-900">{achievementHeadline(a)}</h1>
          <p className="text-gray-700">{achievementCourse(a)}</p>
          <div className="w-full">
            <div className="flex justify-between text-xs text-gray-500">
              <span>{a.xp} XP</span>
              <span>{percent}% of the term&apos;s learning XP</span>
            </div>
            <div className="mt-1 h-3 rounded-full bg-gray-100">
              <div className="h-3 rounded-full" style={{ width: `${percent}%`, backgroundColor: settings.brandColor }} />
            </div>
          </div>
          <p className="text-sm text-gray-500">
            Learners at {settings.schoolName} earn XP for every mark on their lesson tests, unlock term exams and earn
            certificates.
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            <Link href="/" className="btn-primary">Visit {settings.schoolName}</Link>
            <Link href="/register/student" className="rounded-md border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50">
              Register a learner
            </Link>
          </div>
        </div>
      </article>
    </main>
  );
};

export default SharePage;
