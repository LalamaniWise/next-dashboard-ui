import "server-only";
import { createHash } from "crypto";

// Payfast (https://payfast.io) takes the subscription payments by card,
// Instant EFT and the other ways Payfast offers in South Africa.
// Set PAYFAST_MERCHANT_ID, PAYFAST_MERCHANT_KEY and PAYFAST_PASSPHRASE (from
// Payfast: Settings → Developer Settings) in the server's environment, and
// PAYFAST_SANDBOX=true while testing with a sandbox account. Payfast tells
// the site about each payment at /api/payfast/notify (sent with every
// payment, so there's nothing to set in the Payfast dashboard), and it
// can't reach localhost: test on a Vercel preview.

const sandbox = () => process.env.PAYFAST_SANDBOX === "true";
const host = () => (sandbox() ? "https://sandbox.payfast.co.za" : "https://www.payfast.co.za");

export const payfastReady = () =>
  !!(process.env.PAYFAST_MERCHANT_ID && process.env.PAYFAST_MERCHANT_KEY && process.env.PAYFAST_PASSPHRASE);

// Payfast signs with PHP's urlencode: spaces as "+", and !'()*~ encoded too
const enc = (v: string) =>
  encodeURIComponent(v).replace(/%20/g, "+").replace(/[!'()*~]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);

const md5 = (s: string) => createHash("md5").update(s).digest("hex");

const withPassphrase = (s: string) => `${s}&passphrase=${enc(process.env.PAYFAST_PASSPHRASE!.trim())}`;

// Rand as Payfast writes it ("50.00") and back to cents
const rands = (cents: number) => (cents / 100).toFixed(2);
const toCents = (r: string | null) => Math.round(Number(r ?? "") * 100);

// The fields for the form that sends the payer to Payfast. Order matters:
// Payfast checks the signature over them in this order. With `saveCard`,
// Payfast keeps the card (tokenization) so later months can be charged
// without the payer; that limits the payment to cards.
export const paymentForm = (p: {
  reference: string;
  amount: number; // cents
  itemName: string;
  email: string;
  returnUrl: string;
  cancelUrl: string;
  notifyUrl: string;
  saveCard: boolean;
}) => {
  const fields: [string, string][] = [
    ["merchant_id", process.env.PAYFAST_MERCHANT_ID!],
    ["merchant_key", process.env.PAYFAST_MERCHANT_KEY!],
    ["return_url", p.returnUrl],
    ["cancel_url", p.cancelUrl],
    ["notify_url", p.notifyUrl],
    ["email_address", p.email],
    ["m_payment_id", p.reference],
    ["amount", rands(p.amount)],
    ["item_name", p.itemName.slice(0, 100)],
  ];
  if (p.saveCard) fields.push(["subscription_type", "2"]);
  const signed = fields.map(([k, v]) => [k, v.trim()] as [string, string]).filter(([, v]) => v !== "");
  const signature = md5(withPassphrase(signed.map(([k, v]) => `${k}=${enc(v)}`).join("&")));
  return { url: `${host()}/eng/process`, fields: Object.fromEntries([...signed, ["signature", signature]]) as Record<string, string> };
};

// A payment, as the rest of the app sees it
export type PaymentResult = {
  status: "success" | "failed" | "pending";
  reference: string;
  amount: number; // cents
  paidAt?: Date;
  // Payfast's token for the saved card, when the payer let us keep it
  token?: string | null;
};

// Payfast's notification (ITN) about a payment. Only believed when the
// signature matches and Payfast's own server confirms it sent it; null
// otherwise.
export const readNotification = async (rawBody: string): Promise<PaymentResult | null> => {
  const params = new URLSearchParams(rawBody);
  const signature = params.get("signature");
  // Signed over every field as sent, in the order sent
  const body = [...params].filter(([k]) => k !== "signature").map(([k, v]) => `${k}=${enc(v)}`).join("&");
  if (!signature || md5(withPassphrase(body)) !== signature) return null;
  if (params.get("merchant_id") !== process.env.PAYFAST_MERCHANT_ID) return null;

  const check = await fetch(`${host()}/eng/query/validate`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
    cache: "no-store",
  });
  if ((await check.text()).trim() !== "VALID") return null;

  const state = params.get("payment_status");
  return {
    status: state === "COMPLETE" ? "success" : state === "FAILED" ? "failed" : "pending",
    reference: params.get("m_payment_id") ?? "",
    amount: toCents(params.get("amount_gross")),
    paidAt: new Date(),
    token: params.get("token") || null,
  };
};

// Charges a saved card again (auto-renew). Payfast also sends a
// notification for it, with the same reference.
export const chargeSavedCard = async (p: { token: string; amount: number; reference: string; itemName: string }) => {
  const body = { amount: String(p.amount), item_name: p.itemName.slice(0, 100), m_payment_id: p.reference };
  const head = {
    "merchant-id": process.env.PAYFAST_MERCHANT_ID!,
    version: "v1",
    timestamp: new Date().toISOString().replace(/\.\d{3}Z$/, ""),
  };
  // The API is signed over the headers, body and passphrase, sorted by name
  const all: Record<string, string> = { ...head, ...body, passphrase: process.env.PAYFAST_PASSPHRASE!.trim() };
  const signature = md5(Object.keys(all).sort().map((k) => `${k}=${enc(all[k])}`).join("&"));

  const res = await fetch(
    `https://api.payfast.co.za/subscriptions/${encodeURIComponent(p.token)}/adhoc${sandbox() ? "?testing=true" : ""}`,
    {
      method: "POST",
      headers: { ...head, signature, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
    }
  );
  const answer = await res.json().catch(() => null);
  const ok = res.ok && answer?.status === "success" && answer?.data?.response !== false;
  if (!ok) throw new Error(answer?.data?.message ?? answer?.message ?? `Payfast answered ${res.status}`);
  return { status: "success", reference: p.reference, amount: p.amount, paidAt: new Date() } satisfies PaymentResult;
};
