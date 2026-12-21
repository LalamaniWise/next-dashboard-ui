"use client";

import { useActionState, useState } from "react";
import { saveTestimonial, type ReviewState } from "@/lib/testimonialActions";

// Learners and parents rate the school and write a few words about it
const ReviewForm = ({ rating, text, status }: { rating?: number; text?: string; status?: string }) => {
  const [state, action, pending] = useActionState<ReviewState, FormData>(saveTestimonial, {});
  const [stars, setStars] = useState(rating ?? 0);

  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="rating" value={stars} />
      <div>
        <p className="text-sm font-semibold text-gray-700">Your rating</p>
        <div className="mt-1 flex gap-1" role="radiogroup" aria-label="Rating">
          {[1, 2, 3, 4, 5].map((i) => (
            <button
              key={i}
              type="button"
              role="radio"
              aria-checked={stars === i}
              aria-label={`${i} star${i > 1 ? "s" : ""}`}
              onClick={() => setStars(i)}
              className={`text-4xl leading-none transition hover:scale-110 ${i <= stars ? "text-amber-400" : "text-gray-300"}`}
            >
              ★
            </button>
          ))}
        </div>
      </div>
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-semibold text-gray-700">What would you tell other learners and parents?</span>
        <textarea name="text" rows={5} maxLength={600} required defaultValue={text}
          className="rounded-lg border border-gray-300 p-3" placeholder="How have the classes, videos or tests helped?" />
      </label>
      {state.error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{state.error}</p>}
      {(state.saved || status === "PENDING") && (
        <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">Thank you! It will show on the website once the school approves it.</p>
      )}
      {!state.saved && status === "APPROVED" && (
        <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">Your review is on the website. Editing it sends it back for approval.</p>
      )}
      <button type="submit" disabled={pending || stars === 0}
        className="self-start rounded-full bg-indigo-600 px-5 py-2.5 font-semibold text-white hover:bg-indigo-700 disabled:opacity-50">
        {pending ? "Saving…" : rating ? "Update my review" : "Send my review"}
      </button>
    </form>
  );
};

export default ReviewForm;
