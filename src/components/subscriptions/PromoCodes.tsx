"use client";

import { useActionState, useTransition } from "react";
import { createPromoCode, setPromoActive, type PromoState } from "@/lib/subscriptionActions";

type Promo = { id: number; code: string; percentOff: number; maxUses: number | null; uses: number; expiresAt: string | null; active: boolean };
const field = "rounded-lg border border-gray-300 p-2 text-sm";

const PromoCodes = ({ promos }: { promos: Promo[] }) => {
  const [state, action, pending] = useActionState<PromoState, FormData>(createPromoCode, {});
  const [busy, start] = useTransition();
  return (
    <div className="flex flex-col gap-4">
      <form action={action} className="grid items-end gap-3 sm:grid-cols-5">
        <label className="flex flex-col gap-1 text-xs font-medium text-gray-600">Code
          <input name="code" required placeholder="SCHOOL20" className={`${field} uppercase`} />
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-gray-600">% off
          <input name="percentOff" type="number" min={1} max={100} required defaultValue={20} className={field} />
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-gray-600">Max uses
          <input name="maxUses" type="number" min={1} placeholder="No limit" className={field} />
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-gray-600">Valid until
          <input name="expiresAt" type="date" className={field} />
        </label>
        <button disabled={pending} className="rounded-full bg-indigo-600 px-5 py-2 text-sm font-semibold text-white disabled:opacity-50">
          {pending ? "Adding…" : "Add code"}
        </button>
        {state.error && <p className="text-sm text-red-600 sm:col-span-5">{state.error}</p>}
      </form>
      {promos.length > 0 && (
        <table className="w-full text-sm">
          <thead><tr className="text-left text-xs text-gray-500"><th className="p-2">Code</th><th className="p-2">Off</th><th className="p-2">Used</th><th className="p-2">Until</th><th /></tr></thead>
          <tbody>
            {promos.map((p) => (
              <tr key={p.id} className={`border-t border-gray-100 ${p.active ? "" : "text-gray-400"}`}>
                <td className="p-2 font-mono font-semibold">{p.code}</td>
                <td className="p-2">{p.percentOff}%</td>
                <td className="p-2">{p.uses}{p.maxUses ? ` / ${p.maxUses}` : ""}</td>
                <td className="p-2 text-xs">{p.expiresAt ?? "—"}</td>
                <td className="p-2 text-right">
                  <button disabled={busy} onClick={() => start(() => setPromoActive(p.id, !p.active))}
                    className="rounded-full border px-3 py-1 text-xs font-semibold">{p.active ? "Switch off" : "Switch on"}</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
};

export default PromoCodes;
