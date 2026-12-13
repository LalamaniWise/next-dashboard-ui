import { claimSocialTasks, workerAllowed } from "@/lib/socialQueue";

// The video service on the school's PC asks here for videos to post
// (see src/lib/socialQueue.ts). Only it knows SOCIAL_QUEUE_SECRET.
export async function GET(request: Request) {
  if (!workerAllowed(request)) return Response.json({ error: "Not allowed." }, { status: 401 });
  const limit = Math.min(10, Math.max(1, Number(new URL(request.url).searchParams.get("limit")) || 3));
  return Response.json({ tasks: await claimSocialTasks(limit) });
}
