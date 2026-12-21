import { openFile } from "@/lib/fileStore";
import prisma from "@/lib/prisma";

// Uploaded past papers and memos are free for everyone (no sign-in)
export async function GET(_: Request, { params }: { params: Promise<{ id: string; kind: string }> }) {
  const { id, kind } = await params;
  const paper = await prisma.pastPaper.findUnique({ where: { id: parseInt(id) || -1 } });
  const stored = kind === "memo" ? paper?.memoFile : kind === "paper" ? paper?.paperFile : null;
  if (!paper || !stored) return new Response("Not found.", { status: 404 });
  const file = await openFile("materials", stored);
  if (!file) return new Response("The file is missing on the server.", { status: 410 });
  const name = `${paper.title}${kind === "memo" ? " (memo)" : ""}.pdf`;
  const ascii = name.replace(/[^\x20-\x7e]|["\\]/g, "_");
  return new Response(file.stream, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Length": String(file.size),
      "Content-Disposition": `inline; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
