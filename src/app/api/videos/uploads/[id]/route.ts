import { auth } from "@/lib/auth";
import { openFile, signedFileUrl, storedFileSize } from "@/lib/fileStore";
import { isUploadedFile, UPLOAD_PREFIX } from "@/lib/lessonVideoOptions";
import prisma from "@/lib/prisma";

// Lets admins and teachers watch an uploaded video before it's on YouTube
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { userId, role } = await auth();
  if (!userId || (role !== "admin" && role !== "teacher")) return new Response("Not found", { status: 404 });
  const id = Number((await params).id);
  const video = Number.isInteger(id)
    ? await prisma.video.findUnique({ where: { id }, select: { youtubeUrl: true } })
    : null;
  if (!video || !isUploadedFile(video.youtubeUrl)) return new Response("Not found", { status: 404 });
  const name = video.youtubeUrl.slice(UPLOAD_PREFIX.length);
  // With Blob the browser plays it straight from there (and can seek)
  if (await storedFileSize("videos", name) === null) return new Response("Not found", { status: 404 });
  const signed = await signedFileUrl("videos", name);
  if (signed) return Response.redirect(signed, 302);
  const file = await openFile("videos", name);
  if (!file) return new Response("Not found", { status: 404 });
  return new Response(file.stream, {
    headers: {
      "Content-Type": "video/mp4",
      "Content-Length": String(file.size),
      "Cache-Control": "private, no-store",
    },
  });
}
