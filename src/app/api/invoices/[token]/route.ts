import { registrationInvoicePdf } from "@/lib/registrationInvoice";

// The invoice sent with a registration, as PDF. No sign-in: the learner
// can't sign in until they're approved, so the long random token in the
// link is what grants access.
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ token: string }> }
) {
  const token = (await params).token;
  const file = /^[\w-]{20,}$/.test(token) ? await registrationInvoicePdf(token) : null;
  if (!file) return new Response("Not found.", { status: 404 });

  return new Response(Buffer.from(file.pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${file.number}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
