import Link from "next/link";
import AutoRefresh from "@/components/AutoRefresh";
import { auth } from "@/lib/auth";
import prisma from "@/lib/prisma";

const day = (d: Date) =>
  d.toLocaleDateString("en-ZA", { day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Johannesburg" });

// Payfast sends the payer back here with ?reference=... (and &cancelled=1
// when they cancelled). The subscription opens when Payfast's notification
// arrives, usually within seconds, so the page checks again until it does.
const SubscribeDonePage = async ({ searchParams }: { searchParams: Promise<{ reference?: string; cancelled?: string }> }) => {
  const [{ userId, role }, q] = await Promise.all([auth(), searchParams]);
  if (!userId || !q.reference) return null;

  const sub = await prisma.subscription.findUnique({
    where: { reference: q.reference },
    include: { student: { select: { parentId: true } }, subjects: { include: { subject: { select: { name: true } } } } },
  });
  const mine = sub && (sub.studentId === userId || (role === "parent" && sub.student.parentId === userId));
  const back = (
    <Link href="/list/subscribe" className="mt-4 inline-block text-sm font-semibold text-indigo-700 hover:underline">
      Back to Subscribe
    </Link>
  );

  if (!mine) {
    return (
      <div className="card p-6 m-4 mt-0 max-w-2xl">
        <h1 className="text-xl font-semibold">Payment not found</h1>
        <p className="mt-2 text-sm text-gray-700">We couldn&apos;t find this payment.</p>
        {back}
      </div>
    );
  }

  if (sub.status === "ACTIVE") {
    return (
      <div className="card p-6 m-4 mt-0 max-w-2xl">
        <p className="text-4xl" aria-hidden>🎉</p>
        <h1 className="mt-2 text-xl font-semibold">{sub.amount === 0 ? "Unlocked" : "Payment received"}</h1>
        <p className="mt-2 text-sm text-gray-700">
          Unlocked until {day(sub.expiresAt!)}: {sub.subjects.map((s) => s.subject.name).join(", ")}.
        </p>
        <Link href="/list/learning" className="mt-4 inline-block rounded-full bg-indigo-600 px-5 py-2.5 font-semibold text-white">
          Start learning
        </Link>
      </div>
    );
  }

  const [title, text] =
    sub.status === "FAILED"
      ? ["Payment didn't go through", "Payfast couldn't take this payment, so nothing was charged. You can try again."]
      : q.cancelled
        ? ["Payment cancelled", "Nothing was charged. You can try again whenever you're ready."]
        : [
            "Waiting for Payfast…",
            "Payfast is confirming your payment. This page updates by itself, usually within a minute. If it takes longer, check back later: you don't need to pay again.",
          ];
  return (
    <div className="card p-6 m-4 mt-0 max-w-2xl">
      {sub.status === "PENDING" && !q.cancelled && <AutoRefresh seconds={5} />}
      <h1 className="text-xl font-semibold">{title}</h1>
      <p className="mt-2 text-sm text-gray-700">{text}</p>
      {back}
    </div>
  );
};

export default SubscribeDonePage;
