import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { auth } from "@/lib/auth";
import { saveStreamToDisk, usesBlob } from "@/lib/fileStore";
import { MAX_VIDEO_UPLOAD_MB, UPLOAD_FILE } from "@/lib/lessonVideoOptions";
import { blockedFor, recordAttempt } from "@/lib/rateLimit";

// Videos teachers upload go straight from the browser into storage, never
// through a server action (which caps bodies at 1 MB). Afterwards the form
// calls saveUploadedVideo with the file's name.
const UPLOAD_LIMIT = 10;
const UPLOAD_WINDOW_MINUTES = 60;
const MAX_BYTES = MAX_VIDEO_UPLOAD_MB * 1024 * 1024;

const fail = (error: string, status = 400) => Response.json({ error }, { status });

const staff = async () => {
  const { userId, role } = await auth();
  return userId && (role === "admin" || role === "teacher") ? userId : null;
};

// With Vercel Blob: hands the browser a token to upload one MP4 itself
export async function POST(request: Request) {
  if (!usesBlob()) return fail("Uploads go to this server: use PUT.");
  const body = (await request.json().catch(() => null)) as HandleUploadBody | null;
  if (!body) return fail("Bad request.");
  try {
    const result = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async (pathname) => {
        const userId = await staff();
        if (!userId) throw new Error("Only admins and teachers can upload videos.");
        // The same place fileStore keeps the "videos" area
        if (!pathname.startsWith("videos/") || !UPLOAD_FILE.test(pathname.slice("videos/".length))) {
          throw new Error("Bad file name.");
        }
        const key = `video:upload:${userId}`;
        if (blockedFor(key, UPLOAD_LIMIT)) throw new Error(`You've uploaded ${UPLOAD_LIMIT} videos this hour.`);
        recordAttempt(key, UPLOAD_WINDOW_MINUTES);
        return {
          allowedContentTypes: ["video/mp4"],
          maximumSizeInBytes: MAX_BYTES,
          addRandomSuffix: false,
          allowOverwrite: false,
        };
      },
    });
    return Response.json(result);
  } catch (err) {
    return fail(err instanceof Error ? err.message : "The upload couldn't start.");
  }
}

// Without Blob (a server with a disk, e.g. the copy on the school's PC): the
// file is the request body
export async function PUT(request: Request) {
  if (usesBlob()) return fail("Uploads go to Vercel Blob: use POST.");
  const userId = await staff();
  if (!userId) return fail("Only admins and teachers can upload videos.", 403);
  const name = new URL(request.url).searchParams.get("file") ?? "";
  if (!UPLOAD_FILE.test(name)) return fail("Bad file name.");
  if (request.headers.get("content-type") !== "video/mp4") return fail("Upload an MP4 video.");
  const size = Number(request.headers.get("content-length") ?? 0);
  if (!size) return fail("The file is empty.");
  if (size > MAX_BYTES) return fail(`Videos can be at most ${MAX_VIDEO_UPLOAD_MB / 1024} GB.`, 413);
  const key = `video:upload:${userId}`;
  const wait = blockedFor(key, UPLOAD_LIMIT);
  if (wait) return fail(`You've uploaded ${UPLOAD_LIMIT} videos this hour. Try again in ${wait} minutes.`, 429);
  if (!request.body) return fail("The file is empty.");
  try {
    await saveStreamToDisk("videos", name, request.body);
  } catch {
    return fail("The upload was incomplete. Please try again.");
  }
  recordAttempt(key, UPLOAD_WINDOW_MINUTES);
  return Response.json({ file: name });
}
