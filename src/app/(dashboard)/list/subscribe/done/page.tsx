import Link from "next/link";
import { auth } from "@/lib/auth";
import { checkPayment } from "@/lib/paystack";
import prisma from "@/lib/prisma";
import { applyPayment } from "@/lib/subscriptionPayments";

const day = (d: Date) =>
  d.toLocaleDateString("en-ZA", { day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Johannesburg" });

// Paystack sends the payer back here with ?reference=...; we ask Paystack
// how the payment went before opening anything
const SubscribeDonePage = async ({ searchParams }: { searchParams: Promise<{ reference?: string; trxref?: string }> }) => {
  const [{ userId, role }, q] = await Promise.all([auth(), searchParams]);
  const reference = q.reference ?? q.trxref;
  if (!userId || !reference) return null;

  const sub = await prisma.subscription.findUnique({
    where: { reference },
    include: { student: { select: { parentId: true } }, subjects: { include: { subject: { select: { name: true } } } } },
  });
  const mine = sub && (sub.studentId === userId || (role === "parent" && sub.student.parentId === userId));

  let result: Awaited<ReturnType<typeof applyPayment>> | null = null;
  if (mine && sub.status === "ACTIVE" && sub.amount === 0) {
    // Fully covered by a promo code: nothing to ask Paystack about
    result = { ok: true, sub } as Awaited<ReturnType<typeof applyPayment>>;
  } else if (mine) {
    try {
      result = await applyPayment(await checkPayment(reference));
    } catch (err) {
      console.log(err);
    }
  }

  return (
    <div className="card p-6 m-4 mt-0 max-w-2xl">
      {result?.ok ? (
        <>
          <p className="text-4xl" aria-hidden>🎉</p>
          <h1 className="mt-2 text-xl font-semibold">{sub!.amount === 0 ? "Unlocked" : "Payment received"}</h1>
          <p className="mt-2 text-sm text-gray-700">
            Unlocked until {day(result.sub.expiresAt!)}: {sub!.subjects.map((s) => s.subject.name).join(", ")}.
          </p>
          <Link href="/list/learning" className="mt-4 inline-block rounded-full bg-indigo-600 px-5 py-2.5 font-semibold text-white">
            Start learning
          </Link>
        </>
      ) : (
        <>
          <h1 className="text-xl font-semibold">Payment not confirmed yet</h1>
          <p className="mt-2 text-sm text-gray-700">
            {mine
              ? "Paystack hasn't confirmed this payment. If money left your account, it can take a minute: refresh this page. If the payment was cancelled, you can try again."
              : "We couldn't find this payment."}
          </p>
          <Link href="/list/subscribe" className="mt-4 inline-block text-sm font-semibold text-indigo-700 hover:underline">
            Back to Subscribe
          </Link>
        </>
      )}
    </div>
  );
};

export default SubscribeDonePage;
