import { CtaBand, PageHero, Section } from "@/components/site/SiteBlocks";
import { extraSessionRateFor, rateFor, scheduleFor } from "@/lib/fees";
import { formatRand } from "@/lib/money";
import prisma from "@/lib/prisma";
import { getSettings } from "@/lib/schoolSettings";
import { gradesSummary } from "@/lib/phases";
import { formatLabels, parseFormats } from "@/lib/subjectDelivery";
import type { Metadata } from "next";
import Link from "next/link";

export const generateMetadata = async (): Promise<Metadata> => {
  const s = await getSettings();
  return { title: `Subjects · ${s.schoolName}` };
};

const SubjectsPage = async () => {
  const [settings, subjects, rates] = await Promise.all([
    getSettings(),
    prisma.subject.findMany({
      select: {
        id: true,
        name: true,
        formats: true,
        description: true,
        grades: { select: { level: true } },
      },
      orderBy: { name: "asc" },
    }),
    prisma.feeRate.findMany(),
  ]);
  const showFees = settings.showFeesPublicly && rates.some((r) => r.monthlyAmount !== null);

  return (
    <>
      <PageHero
        eyebrow="Subjects"
        title="Subjects and ways to learn"
        intro="For each subject you choose how you'd like to be taught: online, in a physical class, one-on-one or at home. Each subject lists the ways it's offered."
      />
      <Section>
        {subjects.length === 0 ? (
          <p className="text-gray-500">Subjects will be listed here soon.</p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {subjects.map((s) => (
              <article key={s.id} className="flex flex-col rounded-2xl border border-gray-100 p-6 shadow-sm">
                <h2 className="text-lg font-semibold text-gray-900">
                  <Link href={`/subjects/${s.id}`} className="hover:text-[var(--brand)]">{s.name}</Link>
                </h2>
                <p className="mt-0.5 text-xs font-medium text-indigo-600">
                  {gradesSummary(s.grades.map((g) => g.level))}
                </p>
                {s.description && <p className="mt-2 text-sm text-gray-600">{s.description}</p>}
                <ul className="mt-4 flex flex-col gap-3 text-sm">
                  {parseFormats(s.formats).map((f) => {
                    const amount = showFees ? rateFor(rates, s.id, f) : null;
                    const extra = showFees ? extraSessionRateFor(rates, s.id, f) : null;
                    const schedule = scheduleFor(rates, s.id, f);
                    return (
                      <li key={f} className="flex flex-col gap-0.5">
                        <div className="flex justify-between gap-3 text-gray-700">
                          <span>{formatLabels[f]}</span>
                          {amount !== null && (
                            <span className="font-medium text-gray-900">{formatRand(amount)}/month</span>
                          )}
                        </div>
                        {(schedule || extra !== null) && (
                          <p className="text-xs text-gray-500">
                            {[
                              schedule,
                              extra !== null && `Extra session: ${formatRand(extra)}/month`,
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </p>
                        )}
                      </li>
                    );
                  })}
                </ul>
                <Link href={`/subjects/${s.id}`} className="mt-5 text-sm font-semibold text-[var(--brand)] hover:underline">
                  Videos, study material and tests →
                </Link>
              </article>
            ))}
          </div>
        )}
        {showFees && settings.registrationFee > 0 && (
          <p className="mt-6 text-sm text-gray-500">
            A once-off registration fee of {formatRand(settings.registrationFee)} applies.
            {settings.siblingDiscountPercent > 0 &&
              ` Brothers and sisters get ${settings.siblingDiscountPercent}% off.`}
          </p>
        )}
      </Section>
      <CtaBand title="Choose your subjects" body="You'll pick subjects and lesson types when you register." />
    </>
  );
};

export default SubjectsPage;
