"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { checkPromo, startSubscription, type SubscribeState } from "@/lib/subscriptionActions";

type Plan = { size: 3 | 6; price: string; cents: number };

const rand = (cents: number) => `R ${(cents / 100).toFixed(2).replace(".", ",")}`;

// Pick a plan, tick up to that many subjects, then pay with Payfast
const SubscribeForm = ({
  studentId,
  subjects,
  ownSubjectIds,
  plans,
  email,
  days,
}: {
  studentId: string;
  subjects: { id: number; name: string }[];
  ownSubjectIds: number[];
  plans: Plan[];
  email: string;
  days: number;
}) => {
  const [state, action, pending] = useActionState<SubscribeState, FormData>(startSubscription, {});
  // Payfast takes the payment details as a signed form, sent as soon as
  // the server has made it
  const payForm = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.pay) payForm.current?.submit();
  }, [state.pay]);
  const [size, setSize] = useState<3 | 6>(ownSubjectIds.length > 3 ? 6 : 3);
  const [chosen, setChosen] = useState<number[]>(ownSubjectIds.slice(0, ownSubjectIds.length > 3 ? 6 : 3));

  const toggle = (id: number) =>
    setChosen((c) => (c.includes(id) ? c.filter((x) => x !== id) : c.length < size ? [...c, id] : c));
  const pickPlan = (s: 3 | 6) => {
    setSize(s);
    setChosen((c) => c.slice(0, s));
  };
  const plan = plans.find((p) => p.size === size)!;
  const [promo, setPromo] = useState("");
  const [off, setOff] = useState(0);
  const [promoMsg, setPromoMsg] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const total = plan.cents - Math.round((plan.cents * off) / 100);
  const price = off ? rand(total) : plan.price;
  const apply = async () => {
    setChecking(true);
    const r = await checkPromo(promo);
    setChecking(false);
    if ("error" in r && r.error) {
      setOff(0);
      setPromoMsg(r.error);
    } else {
      setOff(r.percentOff ?? 0);
      setPromoMsg(r.percentOff ? `${r.percentOff}% off!` : null);
    }
  };

  return (
    <>
    {state.pay && (
      <form ref={payForm} method="post" action={state.pay.url} hidden>
        {Object.entries(state.pay.fields).map(([k, v]) => (
          <input key={k} type="hidden" name={k} value={v} />
        ))}
      </form>
    )}
    <form action={action} className="flex flex-col gap-6">
      <input type="hidden" name="studentId" value={studentId} />
      <input type="hidden" name="plan" value={size} />
      <fieldset className="grid gap-3 sm:grid-cols-2">
        <legend className="mb-2 text-sm font-semibold text-gray-700">1. Choose a plan</legend>
        {plans.map((p) => (
          <button
            key={p.size}
            type="button"
            onClick={() => pickPlan(p.size)}
            aria-pressed={size === p.size}
            className={`rounded-2xl border-2 p-5 text-left transition ${
              size === p.size ? "border-indigo-500 bg-indigo-50" : "border-gray-200 hover:border-indigo-300"
            }`}
          >
            <span className="block text-2xl font-bold text-gray-900">{p.price}</span>
            <span className="block text-sm font-semibold text-gray-700">{p.size} subjects</span>
            <span className="block text-xs text-gray-500">for {days} days · videos, study material and tests</span>
          </button>
        ))}
      </fieldset>

      <fieldset>
        <legend className="mb-2 text-sm font-semibold text-gray-700">
          2. Tick up to {size} subjects ({chosen.length}/{size})
        </legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {subjects.map((s) => {
            const on = chosen.includes(s.id);
            const full = !on && chosen.length >= size;
            return (
              <label
                key={s.id}
                className={`flex items-center gap-3 rounded-xl border p-3 text-sm ${
                  on ? "border-indigo-400 bg-indigo-50" : "border-gray-200"
                } ${full ? "opacity-50" : "cursor-pointer"}`}
              >
                <input type="checkbox" name="subject" value={s.id} checked={on} disabled={full} onChange={() => toggle(s.id)} />
                <span className="font-medium">{s.name}</span>
                {ownSubjectIds.includes(s.id) && <span className="ml-auto text-xs text-gray-500">your subject</span>}
              </label>
            );
          })}
        </div>
      </fieldset>

      <label className="flex flex-col gap-1 text-sm">
        <span className="font-semibold text-gray-700">3. Email for the Payfast receipt</span>
        <input name="email" type="email" required defaultValue={email} className="rounded-lg border border-gray-300 p-2" />
      </label>

      <div className="flex flex-wrap items-end gap-2">
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-semibold text-gray-700">Promo code (optional)</span>
          <input name="promo" value={promo} onChange={(e) => { setPromo(e.target.value); setOff(0); setPromoMsg(null); }}
            className="w-44 rounded-lg border border-gray-300 p-2 uppercase" autoCapitalize="characters" />
        </label>
        <button type="button" onClick={apply} disabled={!promo || checking}
          className="rounded-full border border-gray-300 px-4 py-2 text-sm font-semibold disabled:opacity-50">
          {checking ? "Checking…" : "Apply"}
        </button>
        {promoMsg && <span className={`py-2 text-sm ${off ? "text-emerald-700" : "text-red-600"}`}>{promoMsg}</span>}
      </div>

      {total > 0 && (
        <label className="flex items-start gap-3 rounded-xl bg-gray-50 p-3 text-sm">
          <input type="checkbox" name="autoRenew" defaultChecked className="mt-0.5 h-4 w-4" />
          <span>
            <span className="font-semibold text-gray-800">Renew automatically every {days} days</span>
            <span className="block text-xs text-gray-500">
              Payfast saves your card and charges it the day before the subscription ends; you&apos;ll pay by card. Untick
              this to pay once by Instant EFT or another way. You can switch it off at any time.
            </span>
          </span>
        </label>
      )}

      {state.error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{state.error}</p>}

      <button
        type="submit"
        disabled={pending || chosen.length === 0}
        className="self-start rounded-full bg-indigo-600 px-6 py-3 font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
      >
        {pending ? (total > 0 ? "Opening Payfast…" : "Unlocking…") : total > 0 ? `Pay ${price} with Payfast` : "Unlock for free"}
      </button>
      <p className="text-xs text-gray-500">
        You&apos;ll pay on Payfast&apos;s secure page (card, Instant EFT and more), then come straight back here.
        By paying you agree to our{" "}
        <a href="/terms" target="_blank" className="underline">terms</a> and{" "}
        <a href="/refunds" target="_blank" className="underline">refund policy</a>.
      </p>
    </form>
    </>
  );
};

export default SubscribeForm;
