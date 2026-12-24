import ExemptToggle from "@/components/subscriptions/ExemptToggle";
import SubscriptionSettingsForm from "@/components/subscriptions/SubscriptionSettingsForm";
import PromoCodes from "@/components/subscriptions/PromoCodes";
import AutoRenewToggle from "@/components/subscriptions/AutoRenewToggle";
import Link from "next/link";
import { formatRand } from "@/lib/money";
import { payfastReady } from "@/lib/payfast";
import prisma from "@/lib/prisma";
import { getSettings } from "@/lib/schoolSettings";
import { exemptPayingLearners } from "@/lib/subscriptionActions";
import { subscriptionsActive } from "@/lib/subscriptions";

const day = (d: Date | null) =>
  d ? d.toLocaleDateString("en-ZA", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Johannesburg" }) : "—";
const dateInput = (d: Date | null) =>
  d ? new Date(d.getTime() + 2 * 3600 * 1000).toISOString().slice(0, 10) : "";

const STATUS_STYLE: Record<string, string> = {
  ACTIVE: "bg-emerald-100 text-emerald-800",
  PENDING: "bg-amber-100 text-amber-800",
  FAILED: "bg-gray-100 text-gray-600",
};

// Admins only (see routeAccessMap): prices, the start date, who paid the
// registration fee, and every Payfast subscription payment
const SubscriptionsAdminPage = async () => {
  const now = new Date();
  const [settings, subs, students, promos] = await Promise.all([
    getSettings(),
    prisma.subscription.findMany({
      orderBy: { createdAt: "desc" },
      take: 100,
      include: {
        student: { select: { name: true, surname: true, studentNumber: true } },
        subjects: { include: { subject: { select: { name: true } } } },
      },
    }),
    prisma.student.findMany({
      select: {
        id: true, name: true, surname: true, studentNumber: true, fullAccess: true, subscriptionExempt: true,
        grade: { select: { level: true } },
        subscriptions: { where: { status: "ACTIVE", expiresAt: { gt: now } }, select: { expiresAt: true }, orderBy: { expiresAt: "desc" }, take: 1 },
      },
      orderBy: [{ name: "asc" }, { surname: "asc" }],
    }),
    prisma.promoCode.findMany({ orderBy: { createdAt: "desc" } }),
  ]);
  const renewed = new Set(subs.map((s) => s.renewedFromId).filter(Boolean));
  const income = subs.filter((s) => s.status === "ACTIVE").reduce((a, s) => a + s.amount, 0);
  const on = subscriptionsActive(settings, now);

  return (
    <div className="flex flex-col gap-4 m-4 mt-0">
      <div className="card p-4">
        <h1 className="text-lg font-semibold">Subscriptions</h1>
        <p className="mb-4 text-xs text-gray-500">
          {on ? "Subscriptions are on: " : settings.subscriptionsFrom ? `Subscriptions start on ${day(settings.subscriptionsFrom)}: ` : "Subscriptions are off. "}
          learners who aren&apos;t ticked below as having paid the registration fee need a subscription for videos, study
          material and tests. {payfastReady() ? `Payfast is connected${process.env.PAYFAST_SANDBOX === "true" ? " (sandbox: test payments only)" : ""}.` : "⚠ Payfast isn't connected yet: set PAYFAST_MERCHANT_ID, PAYFAST_MERCHANT_KEY and PAYFAST_PASSPHRASE."}
        </p>
        <SubscriptionSettingsForm
          from={dateInput(settings.subscriptionsFrom)}
          price3={(settings.subscription3Price / 100).toFixed(2)}
          price6={(settings.subscription6Price / 100).toFixed(2)}
          days={settings.subscriptionDays}
          referralDays={settings.referralBonusDays}
        />
      </div>

      <div className="card p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold">Learners</h2>
            <p className="text-xs text-gray-500">Tick learners who paid the registration fee: they keep their subjects without a subscription.</p>
          </div>
          <form action={exemptPayingLearners}>
            <button className="rounded-full border border-gray-300 px-4 py-1.5 text-xs font-semibold hover:bg-gray-50">
              Tick everyone with a payment on record
            </button>
          </form>
        </div>
        <div className="max-h-96 overflow-y-auto">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-white">
              <tr className="text-left text-xs text-gray-500">
                <th className="p-2">Learner</th><th className="p-2">Grade</th><th className="p-2">Paid registration</th><th className="p-2">Access</th>
              </tr>
            </thead>
            <tbody>
              {students.map((s) => (
                <tr key={s.id} className="border-t border-gray-100 even:bg-slate-50">
                  <td className="p-2">{s.name} {s.surname} <span className="text-xs text-gray-400">{s.studentNumber}</span></td>
                  <td className="p-2">{s.grade.level}</td>
                  <td className="p-2">{s.fullAccess ? <span className="text-xs text-gray-500">full access</span> : <ExemptToggle studentId={s.id} exempt={s.subscriptionExempt} />}</td>
                  <td className="p-2 text-xs">
                    {s.fullAccess || s.subscriptionExempt
                      ? <span className="text-emerald-700">All their subjects</span>
                      : s.subscriptions[0]
                        ? <span className="text-emerald-700">Subscribed until {day(s.subscriptions[0].expiresAt)}</span>
                        : <span className="text-amber-700">{on ? "Locked" : "Open until the start date"}</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card p-4">
        <h2 className="font-semibold">Promo codes</h2>
        <p className="mb-3 text-xs text-gray-500">Learners type these on the Subscribe page. 100% makes it free (no Payfast).</p>
        <PromoCodes promos={promos.map((p) => ({ ...p, expiresAt: p.expiresAt ? day(p.expiresAt) : null, createdAt: undefined }))} />
      </div>

      <div className="card p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">Payments</h2>
          <Link href="/list/income" className="text-sm text-indigo-700 hover:underline">Income dashboard →</Link>
        </div>
        <p className="mb-3 text-xs text-gray-500">Paid through Payfast: {formatRand(income)} in the last {subs.length} attempts shown.</p>
        {subs.length === 0 ? (
          <p className="text-sm text-gray-500">No subscriptions yet.</p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-gray-500">
                <th className="p-2">Learner</th><th className="p-2">Plan</th><th className="p-2 hidden md:table-cell">Subjects</th>
                <th className="p-2">Status</th><th className="p-2">Until</th><th className="p-2 hidden md:table-cell">Reference</th>
              </tr>
            </thead>
            <tbody>
              {subs.map((s) => (
                <tr key={s.id} className="border-t border-gray-100 even:bg-slate-50 align-top">
                  <td className="p-2">{s.student.name} {s.student.surname}</td>
                  <td className="p-2">
                    {s.subjectCount} · {formatRand(s.amount)}
                    {s.discount > 0 && <span className="block text-xs text-emerald-700">−{formatRand(s.discount)} promo</span>}
                    {s.renewedFromId && <span className="block text-xs text-gray-500">auto-renewal</span>}
                    {s.status === "ACTIVE" && s.expiresAt && s.expiresAt > now && !renewed.has(s.id) && (
                      <span className="block"><AutoRenewToggle id={s.id} on={s.autoRenew} card={s.cardLabel} /></span>
                    )}
                  </td>
                  <td className="p-2 hidden md:table-cell text-xs">{s.subjects.map((x) => x.subject.name).join(", ")}</td>
                  <td className="p-2"><span className={`rounded-full px-2 py-0.5 text-xs ${STATUS_STYLE[s.status]}`}>{s.status.toLowerCase()}</span></td>
                  <td className="p-2 text-xs">{day(s.expiresAt)}</td>
                  <td className="p-2 hidden md:table-cell text-xs text-gray-500">{s.reference}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};

export default SubscriptionsAdminPage;
