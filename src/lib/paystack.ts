import "server-only";
import { createHmac, timingSafeEqual } from "crypto";

// Paystack (https://paystack.com) takes the subscription payments by card,
// Instant EFT and the other ways Paystack offers in South Africa.
// Set PAYSTACK_SECRET_KEY (sk_test_... while testing, sk_live_... for real
// payments) in the server's environment, and in the Paystack dashboard set
// the webhook URL to https://<your site>/api/paystack/webhook.

// PAYSTACK_API_URL is only for testing against a stand-in server
const API = process.env.PAYSTACK_API_URL || "https://api.paystack.co";

export const paystackReady = () => !!process.env.PAYSTACK_SECRET_KEY;

const call = async <T>(path: string, init?: RequestInit): Promise<T> => {
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}`,
      "Content-Type": "application/json",
      ...init?.headers,
    },
    cache: "no-store",
  });
  const body = await res.json().catch(() => null);
  if (!res.ok || !body?.status) {
    throw new Error(body?.message ?? `Paystack answered ${res.status}`);
  }
  return body.data as T;
};

// Starts a payment; the learner is sent to the returned page to pay
export const startPayment = (p: {
  email: string;
  amount: number; // cents
  reference: string;
  callbackUrl: string;
  metadata?: Record<string, unknown>;
}) =>
  call<{ authorization_url: string; reference: string }>("/transaction/initialize", {
    method: "POST",
    body: JSON.stringify({
      email: p.email,
      amount: p.amount,
      currency: "ZAR",
      reference: p.reference,
      callback_url: p.callbackUrl,
      metadata: p.metadata,
    }),
  });

export type PaystackTransaction = {
  status: string; // "success", "failed", "abandoned"...
  reference: string;
  amount: number;
  currency: string;
  paid_at?: string | null;
  // The card, when the payer used one; reusable cards can be charged again
  authorization?: {
    authorization_code?: string;
    reusable?: boolean;
    last4?: string;
    card_type?: string;
    brand?: string;
    channel?: string;
  } | null;
  customer?: { email?: string } | null;
};

// Asks Paystack how a payment went (never trust the browser's word for it)
export const checkPayment = (reference: string) =>
  call<PaystackTransaction>(`/transaction/verify/${encodeURIComponent(reference)}`);

// Charges a saved card again (auto-renew). Paystack answers with the
// transaction; "success" means the money came off.
export const chargeSavedCard = (p: { authorizationCode: string; email: string; amount: number; reference: string }) =>
  call<PaystackTransaction>("/transaction/charge_authorization", {
    method: "POST",
    body: JSON.stringify({
      authorization_code: p.authorizationCode,
      email: p.email,
      amount: p.amount,
      currency: "ZAR",
      reference: p.reference,
    }),
  });

// Webhooks are signed with the secret key, so a forged one is ignored
export const validWebhook = (rawBody: string, signature: string | null) => {
  const secret = process.env.PAYSTACK_SECRET_KEY;
  if (!secret || !signature) return false;
  const expected = createHmac("sha512", secret).update(rawBody).digest("hex");
  const a = Buffer.from(expected);
  const b = Buffer.from(signature);
  return a.length === b.length && timingSafeEqual(a, b);
};
