import { backfillSchema, backfillSocialPosts, workerAllowed } from "@/lib/socialQueue";

// ai/service/publish_series.py: links the series videos to their MP4s on the
// school's PC and queues the posts of videos published before posting existed
export const maxDuration = 300;

export async function POST(request: Request) {
  if (!workerAllowed(request)) return Response.json({ error: "Not allowed." }, { status: 401 });
  const parsed = backfillSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: parsed.error.issues[0]?.message ?? "Bad request." }, { status: 400 });
  }
  return Response.json(await backfillSocialPosts(parsed.data.sources, parsed.data.share));
}
