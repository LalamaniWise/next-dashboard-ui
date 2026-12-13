import { openFile, signedFileUrl } from "@/lib/fileStore";
import { UPLOAD_FILE, UPLOAD_PREFIX } from "@/lib/lessonVideoOptions";
import prisma from "@/lib/prisma";
import { workerAllowed } from "@/lib/socialQueue";

// The video service downloads an uploaded video here, for a post it has
// been handed
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!workerAllowed(request)) return Response.json({ error: "Not allowed." }, { status: 401 });
  const id = Number((await params).id);
  const post = Number.isInteger(id)
    ? await prisma.socialPost.findUnique({ where: { id }, select: { status: true, video: { select: { source: true } } } })
    : null;
  const name = post?.video.source?.startsWith(UPLOAD_PREFIX) ? post.video.source.slice(UPLOAD_PREFIX.length) : "";
  if (!post || post.status !== "POSTING" || !UPLOAD_FILE.test(name)) {
    return Response.json({ error: "No file for that post." }, { status: 404 });
  }
  // With Blob the service downloads it straight from there
  const signed = await signedFileUrl("videos", name);
  if (signed) return Response.redirect(signed, 302);
  const file = await openFile("videos", name);
  if (!file) return Response.json({ error: "The file is gone." }, { status: 404 });
  return new Response(file.stream, {
    headers: { "Content-Type": "video/mp4", "Content-Length": String(file.size), "Cache-Control": "no-store" },
  });
}
