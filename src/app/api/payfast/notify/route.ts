import { readNotification } from "@/lib/payfast";
import { applyPayment } from "@/lib/subscriptionPayments";

// Payfast calls this (its ITN) when a payment goes through or fails, even if
// the payer closes the page before coming back. The URL is sent with each
// payment, so there's nothing to set in the Payfast dashboard.
export async function POST(request: Request) {
  const raw = await request.text();
  let payment;
  try {
    payment = await readNotification(raw);
  } catch (err) {
    console.log(err);
    return new Response("Try again later.", { status: 500 });
  }
  if (!payment) return new Response("Invalid notification.", { status: 400 });
  if (payment.status !== "pending" && payment.reference) {
    try {
      await applyPayment(payment);
    } catch (err) {
      console.log(err);
      return new Response("Try again later.", { status: 500 });
    }
  }
  return new Response("OK");
}
