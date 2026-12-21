import Link from "next/link";
import SubscribeForm from "@/components/subscriptions/SubscribeForm";
import AutoRenewToggle from "@/components/subscriptions/AutoRenewToggle";
import InviteFriends from "@/components/subscriptions/InviteFriends";
import { ensureReferralCode } from "@/lib/subscriptionActions";
import { auth } from "@/lib/auth";
import { formatRand } from "@/lib/money";
import { paystackReady } from "@/lib/paystack";
import prisma from "@/lib/prisma";
import { planPrice, subscriptionSummary } from "@/lib/subscriptions";

const day = (d: Date) =>
  d.toLocaleDateString("en-ZA", { day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Johannesburg" });

// Learners (and parents, for each child) unlock subjects: R50 for 3 or
// R100 for 6, paid with Paystack
const SubscribePage = async ({ searchParams }: { searchParams: Promise<{ child?: string }> }) => {
  const [{ userId, role }, { child }] = await Promise.all([auth(), searchParams]);
  if (!userId) return null;

  const children =
    role === "parent"
      ? await prisma.student.findMany({
          where: { parentId: userId },
          select: { id: true, name: true, surname: true },
          orderBy: { name: "asc" },
        })
      : [];
  const studentId = role === "student" ? userId : (children.find((c) => c.id === child) ?? children[0])?.id;

  if (!studentId) {
    return (
      <div className="card p-6 m-4 mt-0">
        <h1 className="text-lg font-semibold">Subscribe</h1>
        <p className="mt-2 text-sm text-gray-600">Link your child to your account first, using their student number.</p>
      </div>
    );
  }

  const { settings, student, active: all, on } = await subscriptionSummary(studentId);
  // Once renewed, only the new subscription is shown
  const renewedIds = new Set(all.map((s) => s.renewedFromId).filter(Boolean));
  const active = all.filter((s) => !renewedIds.has(s.id));
  if (!student) return null;
  const [subjects, contact] = await Promise.all([
    prisma.subject.findMany({
      where: { grades: { some: { id: student.gradeId } } },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    prisma.student.findUnique({ where: { id: studentId }, select: { email: true, parent: { select: { email: true } } } }),
  ]);
  const ownIds = student.subjects.map((s) => s.subject.id).filter((id) => subjects.some((s) => s.id === id));
  const email = (role === "parent" ? contact?.parent?.email : contact?.email) ?? contact?.email ?? contact?.parent?.email ?? "";
  const plans = [3, 6].map((size) => ({
    size: size as 3 | 6,
    price: formatRand(planPrice(settings, size as 3 | 6)),
    cents: planPrice(settings, size as 3 | 6),
  }));
  const [code, extra] = await Promise.all([
    ensureReferralCode(student.id),
    prisma.student.findUnique({ where: { id: student.id }, select: { bonusDays: true } }),
  ]);
  const site = process.env.APP_URL?.replace(/\/+$/, "") ?? "";
  const free = student.fullAccess || student.subscriptionExempt;

  return (
    <div className="flex flex-col gap-4 m-4 mt-0">
      <div className="card p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-xl font-semibold">Unlock lessons</h1>
            <p className="mt-1 max-w-2xl text-sm text-gray-600">
              Lesson videos, study material and tests for every subject you unlock. {plans[0].price} for 3 subjects or{" "}
              {plans[1].price} for 6, for {settings.subscriptionDays} days.
            </p>
          </div>
          {children.length > 1 && (
            <nav className="flex flex-wrap gap-2" aria-label="Children">
              {children.map((c) => (
                <Link
                  key={c.id}
                  href={`/list/subscribe?child=${c.id}`}
                  className={`rounded-full px-3 py-1 text-sm ${c.id === studentId ? "bg-indigo-600 text-white" : "bg-gray-100"}`}
                >
                  {c.name} {c.surname}
                </Link>
              ))}
            </nav>
          )}
        </div>

        {!on && settings.subscriptionsFrom && (
          <p className="mt-4 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">
            Everything is open until {day(settings.subscriptionsFrom)}. From then, a subscription is needed unless the
            registration fee was paid.
          </p>
        )}
        {free && (
          <p className="mt-4 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">
            {student.fullAccess
              ? "This account has full access to everything."
              : `${student.name} paid the registration fee, so all their subjects stay open. No subscription needed.`}
          </p>
        )}
        {active.length > 0 && (
          <ul className="mt-4 flex flex-col gap-2">
            {active.map((s) => (
              <li key={s.id} className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">
                <span className="font-semibold">Unlocked until {day(s.expiresAt!)}:</span>{" "}
                {s.subjects.map((x) => x.subject.name).join(", ")}
                <div className="mt-1">
                  <AutoRenewToggle id={s.id} on={s.autoRenew} card={s.cardLabel} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {!student.fullAccess && (
        <div className="card p-6">
          <h2 className="mb-4 text-lg font-semibold">{active.length ? "Renew or add subjects" : "Subscribe"}</h2>
          {paystackReady() ? (
            <SubscribeForm
              studentId={student.id}
              subjects={subjects}
              ownSubjectIds={ownIds}
              plans={plans}
              email={email}
              days={settings.subscriptionDays}
            />
          ) : (
            <p className="text-sm text-gray-600">
              Online payments aren&apos;t switched on yet. Please contact the school to subscribe.
            </p>
          )}
        </div>
      )}
      {code && settings.referralBonusDays > 0 && (
        <InviteFriends code={code} link={`${site}/register?ref=${code}`} days={settings.referralBonusDays} bonusDays={extra?.bonusDays ?? 0} />
      )}
    </div>
  );
};

export default SubscribePage;
