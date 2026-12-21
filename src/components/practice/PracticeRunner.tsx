"use client";

import { useState, useTransition } from "react";
import { submitPractice, type PracticeResult } from "@/lib/practiceActions";

type Q = { id: number; question: string; options: string[] };
const letters = ["A", "B", "C", "D"];

// One practice round: pick answers, hand in, see what was right and why
const PracticeRunner = ({ paperId, questions }: { paperId: number; questions: Q[] }) => {
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [result, setResult] = useState<PracticeResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const done = Object.keys(answers).length;
  const byId = new Map(result?.results.map((r) => [r.id, r]));

  const handIn = () =>
    start(async () => {
      setError(null);
      const res = await submitPractice(paperId, answers);
      if ("error" in res) setError(res.error);
      else {
        setResult(res);
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    });
  const again = () => {
    setAnswers({});
    setResult(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const pct = result ? Math.round((result.score / result.total) * 100) : 0;
  return (
    <div className="flex flex-col gap-3">
      {result && (
        <div className={`card p-4 ${pct >= 50 ? "bg-emerald-50" : "bg-amber-50"}`}>
          <p className="text-2xl font-bold">{result.score} / {result.total} · {pct}%</p>
          <p className="text-sm text-gray-700">
            {pct >= 80 ? "Excellent! You're ready for questions like these." : pct >= 50 ? "Good work. Read the explanations for the ones you missed, then go again." : "Keep going: read each explanation below, then try again. Practice is how it sticks."}
          </p>
          <button onClick={again} className="mt-3 rounded-full bg-indigo-600 px-5 py-2 text-sm font-semibold text-white">Practise again</button>
        </div>
      )}
      {questions.map((q, i) => {
        const r = byId.get(q.id);
        return (
          <div key={q.id} className="card p-4">
            <p className="mb-3 whitespace-pre-wrap text-sm font-medium"><span className="text-gray-400">{i + 1}.</span> {q.question}</p>
            <div className="flex flex-col gap-2">
              {q.options.map((o, j) => {
                const picked = answers[q.id] === j;
                const tone = r
                  ? j === r.answer ? "border-emerald-500 bg-emerald-50" : picked ? "border-red-400 bg-red-50" : "border-gray-200"
                  : picked ? "border-indigo-500 bg-indigo-50" : "border-gray-200 hover:border-indigo-300";
                return (
                  <button key={j} disabled={!!r} onClick={() => setAnswers((a) => ({ ...a, [q.id]: j }))}
                    className={`flex gap-2 rounded-xl border p-2.5 text-left text-sm ${tone}`}>
                    <span className="font-semibold text-gray-500">{letters[j]}</span><span className="whitespace-pre-wrap">{o}</span>
                    {r && j === r.answer && <span className="ml-auto text-emerald-700">✓</span>}
                    {r && picked && j !== r.answer && <span className="ml-auto text-red-600">✗</span>}
                  </button>
                );
              })}
            </div>
            {r?.explanation && <p className="mt-3 rounded-lg bg-slate-50 p-2.5 text-sm text-gray-700">{r.explanation}</p>}
          </div>
        );
      })}
      {!result && (
        <div className="sticky bottom-2 card flex items-center justify-between gap-3 p-3 shadow-lg">
          <span className="text-sm text-gray-600">{done} of {questions.length} answered</span>
          {error && <span className="text-sm text-red-600">{error}</span>}
          <button disabled={pending || done === 0} onClick={handIn} className="rounded-full bg-indigo-600 px-5 py-2 text-sm font-semibold text-white disabled:opacity-50">
            {pending ? "Marking…" : "Hand in"}
          </button>
        </div>
      )}
    </div>
  );
};

export default PracticeRunner;
