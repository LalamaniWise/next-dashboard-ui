import { sendDailyUpdates, sendFeeReminders } from "@/lib/alerts";
import { renewSubscriptions, sendExpiryReminders } from "@/lib/subscriptionPayments";

// Vercel runs this every morning (see vercel.json) with
// "Authorization: Bearer <CRON_SECRET>". Each job is separate, so one
// failing doesn't stop the others.
export const maxDuration = 60;

const JOBS: Record<string, () => Promise<unknown>> = {
  dailyUpdates: () => sendDailyUpdates(),
  feeReminders: () => sendFeeReminders(),
  // Renewals first, so a renewed subscription isn't also reminded about
  renewals: () => renewSubscriptions(),
  expiryReminders: () => sendExpiryReminders(),
};

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("Unauthorized.", { status: 401 });
  }
  const results: Record<string, unknown> = {};
  for (const [name, job] of Object.entries(JOBS)) {
    try {
      results[name] = await job();
    } catch (err) {
      console.log(name, err);
      results[name] = `failed: ${err instanceof Error ? err.message : String(err)}`;
    }
  }
  return Response.json(results);
}
