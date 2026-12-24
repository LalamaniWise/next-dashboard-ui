"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

export type LockedItem = { key: string; title: string; sub?: string; kind: "video" | "material"; test?: boolean };
export type PromptInfo = { signedIn: boolean; p3: string; p6: string; days: number; freeUntil?: string | null };

// Locked lessons stay visible; tapping one explains how to unlock it
export const SubscribePrompt = ({ item, info, onClose }: { item: LockedItem; info: PromptInfo; onClose: () => void }) => {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center" onClick={onClose} role="dialog" aria-modal="true">
      <div className="w-full max-w-sm rounded-2xl bg-white p-6 text-center shadow-xl" onClick={(e) => e.stopPropagation()}>
        <p className="text-4xl" aria-hidden>🔒</p>
        <h2 className="mt-2 text-lg font-semibold text-gray-900">
          {info.signedIn ? "Subscribe to open this" : "Register to open this"}
        </h2>
        <p className="mt-1 text-sm font-medium text-gray-700">{item.title}</p>
        <p className="mt-3 text-sm text-gray-600">
          {info.signedIn
            ? `Unlock this subject's videos, study material and tests: ${info.p3} for 3 subjects or ${info.p6} for 6, for ${info.days} days.`
            : `Register as a student, then subscribe: ${info.p3} for 3 subjects or ${info.p6} for 6, for ${info.days} days.`}
          {!info.signedIn && info.freeUntil ? ` Registered learners get everything free until ${info.freeUntil}.` : ""}
        </p>
        <div className="mt-5 flex flex-col gap-2">
          {info.signedIn ? (
            <Link href="/list/subscribe" className="rounded-full bg-[var(--brand,#4f46e5)] px-5 py-2.5 text-sm font-semibold text-white hover:brightness-110">
              Subscribe now
            </Link>
          ) : (
            <>
              <Link href="/register" className="rounded-full bg-[var(--brand,#4f46e5)] px-5 py-2.5 text-sm font-semibold text-white hover:brightness-110">
                Register as a student
              </Link>
              <Link href="/list/subscribe" className="rounded-full border border-gray-200 px-5 py-2.5 text-sm font-semibold text-gray-700">
                Already registered? Sign in &amp; subscribe
              </Link>
            </>
          )}
          <button onClick={onClose} className="mt-1 text-sm text-gray-500 hover:text-gray-700">Not now</button>
        </div>
      </div>
    </div>
  );
};

// A list of locked lessons: each row is visible and opens the prompt
const LockedItems = ({ items, info, className = "" }: { items: LockedItem[]; info: PromptInfo; className?: string }) => {
  const [open, setOpen] = useState<LockedItem | null>(null);
  return (
    <>
      <ul className={`flex flex-col divide-y divide-gray-100 rounded-2xl border border-gray-100 ${className}`}>
        {items.map((it) => (
          <li key={it.key}>
            <button onClick={() => setOpen(it)} className="flex w-full items-center gap-3 p-3 text-left text-sm hover:bg-gray-50">
              <span aria-label="Locked" className="text-gray-400">🔒</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium text-gray-900">{it.title}</span>
                {it.sub && <span className="block text-xs text-gray-500">{it.sub}</span>}
              </span>
              {it.test && <span className="shrink-0 rounded-full bg-indigo-50 px-2 py-0.5 text-xs text-indigo-700">+ test</span>}
              <span className="shrink-0 text-gray-300" aria-hidden>›</span>
            </button>
          </li>
        ))}
      </ul>
      {open && <SubscribePrompt item={open} info={info} onClose={() => setOpen(null)} />}
    </>
  );
};

export default LockedItems;
