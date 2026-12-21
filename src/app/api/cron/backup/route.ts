import { backupDatabase } from "@/lib/backup";
import { emailConfigured, sendEmail } from "@/lib/email";

// Vercel runs this at midnight (see vercel.json) with
// "Authorization: Bearer <CRON_SECRET>". A failed backup is emailed to ADMIN_EMAIL.
export const maxDuration = 300;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("Unauthorized.", { status: 401 });
  }
  try {
    return Response.json(await backupDatabase());
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.log("backup", err);
    if (process.env.ADMIN_EMAIL && emailConfigured()) {
      await sendEmail({
        to: process.env.ADMIN_EMAIL,
        subject: "Tonight's database backup failed",
        text: `The nightly backup didn't save:\n\n${message}\n\nEarlier backups are still kept. Check BACKUP_BLOB_TOKEN in Vercel.`,
      }).catch(() => {});
    }
    return Response.json({ failed: message }, { status: 500 });
  }
}
