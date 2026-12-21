"use client";

import { useTransition } from "react";
import { deleteTestimonial, moderateTestimonial } from "@/lib/testimonialActions";

// Approve / hide / delete buttons for one testimonial (admins)
const ReviewModeration = ({ id, status }: { id: number; status: string }) => {
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-wrap gap-2">
      {status !== "APPROVED" && (
        <button disabled={pending} onClick={() => start(() => moderateTestimonial(id, "APPROVED"))}
          className="rounded-full bg-emerald-600 px-3 py-1 text-xs font-semibold text-white disabled:opacity-50">
          Approve
        </button>
      )}
      {status !== "HIDDEN" && (
        <button disabled={pending} onClick={() => start(() => moderateTestimonial(id, "HIDDEN"))}
          className="rounded-full bg-gray-200 px-3 py-1 text-xs font-semibold text-gray-700 disabled:opacity-50">
          Hide
        </button>
      )}
      <button disabled={pending}
        onClick={() => confirm("Delete this review?") && start(() => deleteTestimonial(id))}
        className="rounded-full px-3 py-1 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50">
        Delete
      </button>
    </div>
  );
};

export default ReviewModeration;
