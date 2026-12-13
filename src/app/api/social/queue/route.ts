import { claimSocialTasks, SOCIAL_PLATFORMS, workerAllowed } from "@/lib/socialQueue";

// The video service on the school's PC asks here for videos to post
// (see src/lib/socialQueue.ts). Only it knows SOCIAL_QUEUE_SECRET.
export async function GET(request: Request) {
  if (!workerAllowed(request)) return Response.json({ error: "Not allowed." }, { status: 401 });
  const params = new URL(request.url).searchParams;
  const limit = Math.min(10, Math.max(1, Number(params.get("limit")) || 3));
  // Platforms the service has posted its day's limit to
  const skip = SOCIAL_PLATFORMS.filter((p) => (params.get("skip") ?? "").split(",").includes(p));
  return Response.json({ tasks: await claimSocialTasks(limit, skip) });
}
