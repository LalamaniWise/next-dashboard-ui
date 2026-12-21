"use client";

import { useState, useTransition } from "react";
import { closeDataRequest } from "@/lib/privacyActions";

const RequestCloser = ({ id }: { id: number }) => {
  const [note, setNote] = useState("");
  const [pending, start] = useTransition();
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2">
      <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="What was done (e.g. account deleted, fee records kept)" className="min-w-0 flex-1 rounded-lg border border-gray-300 p-2 text-sm" />
      <button disabled={pending} onClick={() => start(() => closeDataRequest(id, "DONE", note))} className="rounded-full bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white">Mark done</button>
      <button disabled={pending} onClick={() => start(() => closeDataRequest(id, "DECLINED", note))} className="rounded-full border px-3 py-1.5 text-xs font-semibold">Decline</button>
    </div>
  );
};

export default RequestCloser;
