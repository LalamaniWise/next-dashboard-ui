import { recordSocialResult, socialResultSchema, workerAllowed } from "@/lib/socialQueue";

// The video service reports how posting one video went
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!workerAllowed(request)) return Response.json({ error: "Not allowed." }, { status: 401 });
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id < 1) return Response.json({ error: "Unknown post." }, { status: 404 });

  const parsed = socialResultSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: parsed.error.issues[0]?.message ?? "Bad result." }, { status: 400 });
  }
  if (!(await recordSocialResult(id, parsed.data))) {
    return Response.json({ error: "That post isn't waiting for a result." }, { status: 409 });
  }
  return Response.json({ ok: true });
}
