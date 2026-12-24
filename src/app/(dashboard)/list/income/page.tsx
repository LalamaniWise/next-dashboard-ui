import IncomeChart from "@/components/subscriptions/IncomeChart";
import { getBalances } from "@/lib/fees";
import { formatRand } from "@/lib/money";
import prisma from "@/lib/prisma";
import { getSettings } from "@/lib/schoolSettings";
import { subscriptionsActive } from "@/lib/subscriptions";

const SA = (d: Date) => new Date(d.getTime() + 2 * 3600 * 1000);
const monthKey = (d: Date) => SA(d).toISOString().slice(0, 7);
const monthLabel = (key: string) =>
  new Date(`${key}-15T12:00:00Z`).toLocaleDateString("en-ZA", { month: "short", year: "2-digit" });
const day = (d: Date) => d.toLocaleDateString("en-ZA", { day: "numeric", month: "short", timeZone: "Africa/Johannesburg" });

// Admins only: money in per month, who's subscribed, and who's about to lapse
const IncomePage = async () => {
  const now = new Date();
  const start = new Date(Date.UTC(SA(now).getUTCFullYear(), SA(now).getUTCMonth() - 11, 1) - 2 * 3600 * 1000);
  const [settings, payments, subs, active, students, balances] = await Promise.all([
    getSettings(),
    prisma.payment.findMany({ where: { paidOn: { gte: start } }, select: { amount: true, paidOn: true } }),
    prisma.subscription.findMany({ where: { status: "ACTIVE", paidAt: { gte: start } }, select: { amount: true, paidAt: true } }),
    prisma.subscription.findMany({
      where: { status: "ACTIVE", expiresAt: { gt: now } },
      include: { student: { select: { id: true, name: true, surname: true } }, subjects: { include: { subject: { select: { name: true } } } } },
      orderBy: { expiresAt: "asc" },
    }),
    prisma.student.findMany({ select: { id: true, fullAccess: true, subscriptionExempt: true } }),
    getBalances(),
  ]);

  const months: string[] = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date(Date.UTC(SA(now).getUTCFullYear(), SA(now).getUTCMonth() - i, 15));
    months.push(d.toISOString().slice(0, 7));
  }
  const data = months.map((m) => ({
    month: monthLabel(m),
    fees: payments.filter((p) => monthKey(p.paidOn) === m).reduce((a, p) => a + p.amount, 0) / 100,
    subscriptions: subs.filter((s) => s.paidAt && monthKey(s.paidAt) === m).reduce((a, s) => a + s.amount, 0) / 100,
  }));
  const thisMonth = data[data.length - 1];
  const lastMonth = data[data.length - 2];
  const total = (x: { fees: number; subscriptions: number }) => x.fees + x.subscriptions;

  const subscribed = new Set(active.map((s) => s.studentId));
  const exempt = students.filter((s) => s.fullAccess || s.subscriptionExempt).length;
  const locked = subscriptionsActive(settings) ? students.filter((s) => !s.fullAccess && !s.subscriptionExempt && !subscribed.has(s.id)).length : 0;
  const owed = [...balances.values()].reduce((a, b) => a + Math.max(0, b.balance), 0);
  const overdue = [...balances.values()].reduce((a, b) => a + Math.max(0, b.overdue), 0);
  // Each learner's latest subscription is the one that renews
  const latest = new Map<string, (typeof active)[number]>();
  for (const s of active) latest.set(s.studentId, s); // ordered by expiresAt, so the last one wins
  const renewing = [...latest.values()].filter((s) => s.autoRenew).reduce((a, s) => a + s.amount, 0);
  const lapsing = active.filter(
    (s) => !s.autoRenew && s.expiresAt! <= new Date(now.getTime() + 7 * 24 * 3600 * 1000) &&
      !active.some((o) => o.studentId === s.studentId && o.id !== s.id && o.expiresAt! > s.expiresAt!)
  );

  const Stat = ({ label, value, hint }: { label: string; value: string; hint?: string }) => (
    <div className="card p-4">
      <p className="text-xs font-medium text-gray-500">{label}</p>
      <p className="mt-1 text-2xl font-bold text-gray-900">{value}</p>
      {hint && <p className="text-xs text-gray-500">{hint}</p>}
    </div>
  );

  return (
    <div className="flex flex-col gap-4 m-4 mt-0">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Money in this month" value={formatRand(Math.round(total(thisMonth) * 100))}
          hint={`Last month ${formatRand(Math.round(total(lastMonth) * 100))}`} />
        <Stat label="Subscribed learners" value={String(subscribed.size)}
          hint={`${formatRand(renewing)} renews automatically · ${exempt} paid registration`} />
        <Stat label="Fees owed" value={formatRand(owed)} hint={`${formatRand(overdue)} overdue`} />
        <Stat label="Locked learners" value={String(locked)} hint={locked ? "No subscription yet: worth a call" : "Everyone has access"} />
      </div>

      <div className="card p-4">
        <h1 className="text-lg font-semibold">Income, last 12 months</h1>
        <p className="mb-2 text-xs text-gray-500">Fee payments recorded, plus Paystack subscriptions, by month paid.</p>
        <IncomeChart data={data} />
      </div>

      <div className="card p-4">
        <h2 className="font-semibold">About to lapse</h2>
        <p className="mb-3 text-xs text-gray-500">Ending within 7 days, not renewing automatically. They also get a reminder 3 days before.</p>
        {lapsing.length === 0 ? (
          <p className="text-sm text-gray-500">Nobody right now.</p>
        ) : (
          <ul className="divide-y divide-gray-100 text-sm">
            {lapsing.map((s) => (
              <li key={s.id} className="flex flex-wrap justify-between gap-2 py-2">
                <span className="font-medium">{s.student.name} {s.student.surname}</span>
                <span className="text-gray-600">{s.subjects.map((x) => x.subject.name).join(", ")}</span>
                <span className="text-amber-700">ends {day(s.expiresAt!)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
};

export default IncomePage;
