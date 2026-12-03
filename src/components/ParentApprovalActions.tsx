"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState } from "react";
import { toast } from "react-toastify";
import { approveParent, rejectParent } from "@/lib/registrationActions";

const initial = { success: false, error: false } as { success: boolean; error: boolean; message?: string };

// Approve or reject one parent who signed up themselves
const ParentApprovalActions = ({ id, name }: { id: string; name: string }) => {
  const router = useRouter();
  const [approveState, approve, approving] = useActionState(approveParent, initial);
  const [rejectState, reject, rejecting] = useActionState(rejectParent, initial);
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    if (approveState.success) {
      toast(`${name} can now sign in.`);
      router.refresh();
    }
    if (approveState.error) toast.error(approveState.message);
  }, [approveState, name, router]);
  useEffect(() => {
    if (rejectState.success) {
      toast(`${name}'s registration was rejected.`);
      router.refresh();
    }
    if (rejectState.error) toast.error(rejectState.message);
  }, [rejectState, name, router]);

  if (confirming) {
    return (
      <form action={reject} className="flex flex-wrap items-center gap-2">
        <input type="hidden" name="id" value={id} />
        <span className="text-xs text-gray-600">Remove this account?</span>
        <button disabled={rejecting} className="rounded-full bg-red-500 px-2.5 py-0.5 text-xs font-medium text-white">
          {rejecting ? "..." : "Reject"}
        </button>
        <button type="button" className="text-xs text-gray-500" onClick={() => setConfirming(false)}>
          Cancel
        </button>
      </form>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <form action={approve}>
        <input type="hidden" name="id" value={id} />
        <button disabled={approving} className="rounded-full bg-green-600 px-3 py-1 text-xs font-medium text-white hover:bg-green-700">
          {approving ? "Approving..." : "Approve"}
        </button>
      </form>
      <button type="button" onClick={() => setConfirming(true)} className="text-xs text-red-600 hover:underline">
        Reject
      </button>
    </div>
  );
};

export default ParentApprovalActions;
