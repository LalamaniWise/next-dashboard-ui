import { checkPayment, validWebhook } from "@/lib/paystack";
import { applyPayment } from "@/lib/subscriptionPayments";

// Paystack calls this when a payment goes through, even if the learner
// closes the page before coming back. Set this URL in the Paystack
// dashboard: Settings → API Keys & Webhooks → Webhook URL.
export async function POST(request: Request) {
  const raw = await request.text();
  if (!validWebhook(raw, request.headers.get("x-paystack-signature"))) {
    return new Response("Invalid signature.", { status: 401 });
  }
  let event: { event?: string; data?: { reference?: string } };
  try {
    event = JSON.parse(raw);
  } catch {
    return new Response("Bad request.", { status: 400 });
  }
  if (event.event === "charge.success" && event.data?.reference) {
    try {
      // Ask Paystack again rather than trusting the message's own figures
      await applyPayment(await checkPayment(event.data.reference));
    } catch (err) {
      console.log(err);
      return new Response("Try again later.", { status: 500 });
    }
  }
  return new Response("OK");
}
