import { randomUUID } from "crypto";
import { revalidatePath } from "next/cache";
import { auth } from "@/lib/auth";
import { deleteFile, saveFile } from "@/lib/fileStore";
import { cleanUrl, isSource, looksLikePdf, MAX_PAPER_MB, PROVINCES } from "@/lib/pastPapers";
import prisma from "@/lib/prisma";

// Admins add a past paper: a link to the official paper and memo, an
// uploaded PDF of each, or both. A route handler, because server actions
// cap request bodies at 1 MB.
export async function POST(request: Request) {
  const fail = (error: string, status = 400) => Response.json({ error }, { status });
  const { userId, role } = await auth();
  if (!userId || role !== "admin") return fail("Only admins can add past papers.", 403);

  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > (2 * MAX_PAPER_MB + 1) * 1024 * 1024) return fail(`Each PDF can be at most ${MAX_PAPER_MB} MB.`, 413);
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return fail("The upload was incomplete. Please try again.");
  }

  const title = String(form.get("title") ?? "").trim().replace(/\s+/g, " ");
  if (title.length < 3 || title.length > 160) return fail("Give the paper a title.");
  const source = String(form.get("source") ?? "");
  if (!isSource(source)) return fail("Choose where the paper is from.");
  const province = String(form.get("province") ?? "");
  if (source === "PROVINCIAL" && !PROVINCES.includes(province)) return fail("Choose the province.");
  const grade = parseInt(String(form.get("grade") ?? ""));
  const year = parseInt(String(form.get("year") ?? ""));
  const subject = String(form.get("subject") ?? "").trim() || null;
  const session = String(form.get("session") ?? "").trim() || null;
  const paperUrl = cleanUrl(form.get("paperUrl"));
  const memoUrl = cleanUrl(form.get("memoUrl"));
  if (paperUrl === undefined || memoUrl === undefined) return fail("Links must start with https://");

  const saved: string[] = [];
  const keep = async (field: string) => {
    const file = form.get(field);
    if (!(file instanceof File) || file.size === 0) return null;
    if (file.size > MAX_PAPER_MB * 1024 * 1024) throw new Error(`Each PDF can be at most ${MAX_PAPER_MB} MB.`);
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (!looksLikePdf(bytes)) throw new Error("Upload the paper and memo as PDF files.");
    const name = `pastpaper-${randomUUID()}.pdf`;
    await saveFile("materials", name, bytes, "application/pdf");
    saved.push(name);
    return name;
  };

  try {
    const paperFile = await keep("paperFile");
    const memoFile = await keep("memoFile");
    if (!paperUrl && !paperFile) throw new Error("Add a link to the paper or upload it.");
    const paper = await prisma.pastPaper.create({
      data: {
        title,
        source,
        province: source === "PROVINCIAL" ? province : null,
        grade: grade >= 8 && grade <= 12 ? grade : null,
        year: year > 1990 && year < 2100 ? year : null,
        subject,
        session,
        paperUrl,
        memoUrl,
        paperFile,
        memoFile,
        addedById: userId,
      },
    });
    revalidatePath("/past-papers");
    revalidatePath("/list/past-papers");
    return Response.json({ id: paper.id }, { status: 201 });
  } catch (err) {
    await Promise.all(saved.map((n) => deleteFile("materials", n)));
    const message = err instanceof Error && !/prisma/i.test(err.message) ? err.message : "Something went wrong saving the paper.";
    return fail(message);
  }
}
