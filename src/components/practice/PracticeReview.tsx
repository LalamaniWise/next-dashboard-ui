"use client";

import { useTransition } from "react";
import { makePractice, publishPractice, removePracticeQuestion } from "@/lib/practiceActions";

type Q = { id: number; question: string; options: string[]; answer: number; explanation: string | null };
const letters = ["A", "B", "C", "D"];

// Admin: check Claude's practice questions, drop bad ones, publish
const PracticeReview = ({ paperId, status, error, questions }: { paperId: number; status: string; error: string | null; questions: Q[] }) => {
  const [pending, start] = useTransition();
  return (
    <div className="mt-3 flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        {status === "GENERATING" && <p className="text-sm text-amber-700">Claude is writing the questions. Refresh in a minute or two.</p>}
        {status === "FAILED" && <p className="text-sm text-red-600">{error}</p>}
        {status === "PENDING" && (
          <button disabled={pending || !questions.length} onClick={() => start(() => publishPractice(paperId, true))}
            className="rounded-full bg-emerald-600 px-4 py-1.5 text-sm font-semibold text-white disabled:opacity-50">Publish for learners</button>
        )}
        {status === "PUBLISHED" && (
          <>
            <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-800">Live for learners</span>
            <button disabled={pending} onClick={() => start(() => publishPractice(paperId, false))}
              className="rounded-full border px-4 py-1.5 text-sm font-semibold">Unpublish</button>
          </>
        )}
        {status !== "GENERATING" && (
          <button disabled={pending} onClick={() => confirm("Write new questions? These ones will be replaced.") && start(async () => { await makePractice(paperId); })}
            className="rounded-full border px-4 py-1.5 text-sm font-semibold">Rewrite</button>
        )}
      </div>
      {questions.map((q, i) => (
        <div key={q.id} className="rounded-xl border border-gray-200 p-3 text-sm">
          <div className="flex justify-between gap-2">
            <p className="whitespace-pre-wrap font-medium"><span className="text-gray-400">{i + 1}.</span> {q.question}</p>
            <button disabled={pending} onClick={() => confirm("Remove this question?") && start(() => removePracticeQuestion(paperId, q.id))}
              className="h-fit rounded-full px-2 py-0.5 text-xs text-red-600 hover:bg-red-50">Remove</button>
          </div>
          <ul className="mt-2 flex flex-col gap-1">
            {q.options.map((o, j) => (
              <li key={j} className={j === q.answer ? "font-semibold text-emerald-700" : "text-gray-700"}>{letters[j]}. {o}{j === q.answer ? " ✓" : ""}</li>
            ))}
          </ul>
          {q.explanation && <p className="mt-2 text-xs text-gray-500">{q.explanation}</p>}
        </div>
      ))}
    </div>
  );
};

export default PracticeReview;
