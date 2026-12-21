"use client";

import { useActionState } from "react";
import { saveSubscriptionSettings, type SubscriptionSettingsState } from "@/lib/subscriptionActions";

const field = "rounded-lg border border-gray-300 p-2 text-sm";

const SubscriptionSettingsForm = ({ from, price3, price6, days, referralDays }: { from: string; price3: string; price6: string; days: number; referralDays: number }) => {
  const [state, action, pending] = useActionState<SubscriptionSettingsState, FormData>(saveSubscriptionSettings, {});
  return (
    <form action={action} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6 items-end">
      <label className="flex flex-col gap-1 text-xs font-medium text-gray-600">Subscriptions start
        <input name="from" type="date" defaultValue={from} className={field} />
      </label>
      <label className="flex flex-col gap-1 text-xs font-medium text-gray-600">3 subjects (R)
        <input name="price3" inputMode="decimal" defaultValue={price3} className={field} />
      </label>
      <label className="flex flex-col gap-1 text-xs font-medium text-gray-600">6 subjects (R)
        <input name="price6" inputMode="decimal" defaultValue={price6} className={field} />
      </label>
      <label className="flex flex-col gap-1 text-xs font-medium text-gray-600">Days per payment
        <input name="days" type="number" min={1} max={366} defaultValue={days} className={field} />
      </label>
      <label className="flex flex-col gap-1 text-xs font-medium text-gray-600">Referral free days
        <input name="referralDays" type="number" min={0} max={90} defaultValue={referralDays} className={field} />
      </label>
      <button disabled={pending} className="rounded-full bg-indigo-600 px-5 py-2 text-sm font-semibold text-white disabled:opacity-50">
        {pending ? "Saving…" : "Save"}
      </button>
      {state.error && <p className="text-sm text-red-600 lg:col-span-6">{state.error}</p>}
      {state.saved && <p className="text-sm text-emerald-700 lg:col-span-6">Saved.</p>}
      <p className="text-xs text-gray-500 lg:col-span-6">Leave the start date empty to switch subscriptions off (everything stays open).</p>
    </form>
  );
};

export default SubscriptionSettingsForm;
