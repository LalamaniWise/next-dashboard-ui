"use client";

import { useTransition } from "react";
import { setAutoRenew } from "@/lib/subscriptionActions";

const AutoRenewToggle = ({ id, on, card }: { id: number; on: boolean; card: string | null }) => {
  const [pending, start] = useTransition();
  if (!card) return <span className="text-xs text-gray-500">Renews by hand (not paid by card)</span>;
  return (
    <span className="flex flex-wrap items-center gap-2 text-xs">
      {on ? `Renews automatically on ${card}` : "Auto-renew is off"}
      <button disabled={pending} onClick={() => start(() => setAutoRenew(id, !on))}
        className="rounded-full border border-current px-2 py-0.5 font-semibold disabled:opacity-50">
        {on ? "Turn off" : "Turn on"}
      </button>
    </span>
  );
};

export default AutoRenewToggle;
