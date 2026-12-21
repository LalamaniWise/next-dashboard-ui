"use client";

import { useActionState, useState } from "react";
import { requestDeletion, type DeletionState } from "@/lib/privacyActions";

// Settings → Your information: download it, or ask for it to be deleted
const PrivacyPanel = ({ openRequest }: { openRequest: string | null }) => {
  const [state, action, pending] = useActionState<DeletionState, FormData>(requestDeletion, {});
  const [asking, setAsking] = useState(false);
  const sent = state.ok || openRequest;
  return (
    <div className="card p-6">
      <h2 className="text-lg font-semibold">Your information</h2>
      <p className="mt-1 text-sm text-gray-500">
        What the school keeps about you, and your rights, are in the <a href="/privacy" target="_blank" className="text-indigo-600 underline">privacy notice</a>.
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        <a href="/api/my-data" className="rounded-full bg-indigo-600 px-4 py-2 text-sm font-semibold text-white">Download my information</a>
        {!sent && !asking && (
          <button onClick={() => setAsking(true)} className="rounded-full border border-red-200 px-4 py-2 text-sm font-semibold text-red-600">
            Ask to delete my information
          </button>
        )}
      </div>
      {sent && (
        <p className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
          Your request to delete your information is with the school{openRequest ? ` (sent ${openRequest})` : ""}. They&apos;ll contact you.
        </p>
      )}
      {asking && !sent && (
        <form action={action} className="mt-3 flex flex-col gap-2">
          <p className="text-sm text-gray-700">
            The school will delete your account and learning records, except what the law makes them keep (like payment records). This can&apos;t be undone.
          </p>
          <textarea name="reason" rows={2} placeholder="Reason (optional)" className="rounded-lg border border-gray-300 p-2 text-sm" />
          <div className="flex gap-2">
            <button disabled={pending} className="rounded-full bg-red-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{pending ? "Sending…" : "Send request"}</button>
            <button type="button" onClick={() => setAsking(false)} className="rounded-full border px-4 py-2 text-sm">Cancel</button>
          </div>
          {state.error && <p className="text-sm text-red-600">{state.error}</p>}
        </form>
      )}
    </div>
  );
};

export default PrivacyPanel;
