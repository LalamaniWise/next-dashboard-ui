// Where TikTok sends the school's admin after they allow the app to post
// (ai/service/tiktok_auth.py). It only shows the code to paste back into
// that script: the code is useless without the app's secret, which only the
// video service on the school's PC has.

const escape = (text: string) =>
  text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const code = params.get("code") ?? "";
  const problem = params.get("error_description") || params.get("error");
  const body = code
    ? `<p>Copy this code and paste it into tiktok_auth.py:</p><pre>${escape(code)}</pre>`
    : `<p>TikTok didn't send a code${problem ? `: ${escape(problem)}` : ""}. Run tiktok_auth.py again.</p>`;
  return new Response(
    `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width">` +
      `<title>TikTok login</title><style>body{font-family:system-ui;max-width:40rem;margin:2rem auto;padding:0 1rem}` +
      `pre{white-space:pre-wrap;word-break:break-all;background:#f3f4f6;padding:1rem;border-radius:.5rem}</style>` +
      body,
    {
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
        "Referrer-Policy": "no-referrer",
      },
    }
  );
}
