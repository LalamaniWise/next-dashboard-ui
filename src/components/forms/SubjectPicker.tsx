"use client";

import type { LessonFormat } from "@prisma/client";
import { formatRand } from "@/lib/money";
import { formatLabels, MAX_EXTRA_SESSIONS, parseFormats } from "@/lib/subjectDelivery";

export type SubjectOption = {
  id: number;
  name: string;
  formats: string;
  // Monthly fee per lesson type, when the picker should show prices
  prices?: Partial<Record<LessonFormat, number>>;
  // Price per additional session a month, per lesson type
  extras?: Partial<Record<LessonFormat, number>>;
  // How each lesson type runs
  schedules?: Partial<Record<LessonFormat, string>>;
  // Grades it's offered for; empty means every grade
  gradeIds?: number[];
};
export type SubjectChoice = { subjectId: number; format?: LessonFormat; extraSessions?: number };

// Tick subjects, then pick how each one is taught. Only the lesson types
// the school offers the subject as can be picked.
const SubjectPicker = ({
  subjects,
  value,
  onChange,
  showErrors,
}: {
  subjects: SubjectOption[];
  value: SubjectChoice[];
  onChange: (value: SubjectChoice[]) => void;
  showErrors: boolean;
}) => {
  const chosen = new Map(value.map((c) => [c.subjectId, c]));

  const toggle = (s: SubjectOption) => {
    if (chosen.has(s.id)) {
      onChange(value.filter((c) => c.subjectId !== s.id));
      return;
    }
    const formats = parseFormats(s.formats);
    // A subject with only one possible lesson type needs no second click
    onChange([
      ...value,
      { subjectId: s.id, format: formats.length === 1 ? formats[0] : undefined },
    ]);
  };

  // Extra sessions are priced per lesson type, so a new type starts at none
  const setFormat = (subjectId: number, format: LessonFormat) =>
    onChange(
      value.map((c) => (c.subjectId === subjectId ? { ...c, format, extraSessions: 0 } : c))
    );

  const setExtraSessions = (subjectId: number, extraSessions: number) =>
    onChange(value.map((c) => (c.subjectId === subjectId ? { ...c, extraSessions } : c)));

  const extraPriceOf = (subjectId: number, format?: LessonFormat) =>
    format ? subjects.find((s) => s.id === subjectId)?.extras?.[format] : undefined;

  const priceOf = (subjectId: number, format?: LessonFormat) =>
    format ? subjects.find((s) => s.id === subjectId)?.prices?.[format] : undefined;
  const showPrices = subjects.some((s) => s.prices);
  const monthly = value.reduce(
    (sum, c) =>
      sum +
      (priceOf(c.subjectId, c.format) ?? 0) +
      (extraPriceOf(c.subjectId, c.format) ?? 0) * (c.extraSessions ?? 0),
    0
  );
  const unpriced = value.some((c) => c.format && priceOf(c.subjectId, c.format) === undefined);

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {subjects.map((s) => {
          const choice = chosen.get(s.id);
          const missingFormat = showErrors && choice && !choice.format;

          return (
            <div
              key={s.id}
              className={`rounded-lg p-3 flex flex-col gap-2 transition ${
                choice ? "ring-2 ring-indigo-400 bg-indigo-50/60" : "ring-1 ring-gray-200"
              }`}
            >
              <label className="flex items-start gap-2 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  className="mt-0.5 accent-indigo-500"
                  checked={!!choice}
                  onChange={() => toggle(s)}
                />
                <span className="flex-1 font-medium text-gray-800">{s.name}</span>
                <span className="text-[11px] text-gray-500 text-right">
                  {parseFormats(s.formats)
                    .map((f) => formatLabels[f])
                    .join(" · ")}
                </span>
              </label>

              {choice && (
                <div
                  role="radiogroup"
                  aria-label={`Lesson type for ${s.name}`}
                  className="flex flex-wrap gap-1.5 pl-6"
                >
                  {parseFormats(s.formats).map((f) => (
                    <button
                      type="button"
                      role="radio"
                      aria-checked={choice.format === f}
                      key={f}
                      onClick={() => setFormat(s.id, f)}
                      className={`rounded-full px-3 py-1 text-xs transition ${
                        choice.format === f
                          ? "bg-indigo-500 text-white"
                          : "bg-white ring-1 ring-gray-300 text-gray-600 hover:ring-indigo-300"
                      }`}
                    >
                      {formatLabels[f]}
                      {s.prices?.[f] !== undefined && (
                        <span className="opacity-75"> · {formatRand(s.prices[f]!)}/month</span>
                      )}
                    </button>
                  ))}
                </div>
              )}
              {choice?.format && s.schedules?.[choice.format] && (
                <p className="pl-6 text-xs text-gray-500">{s.schedules[choice.format]}</p>
              )}
              {choice?.format && s.extras?.[choice.format] !== undefined && (
                <div className="pl-6 flex flex-wrap items-center gap-2 text-xs text-gray-600">
                  <span>Extra sessions a month</span>
                  <div className="flex items-center rounded-full ring-1 ring-gray-300 bg-white">
                    <button
                      type="button"
                      aria-label={`Fewer extra sessions for ${s.name}`}
                      disabled={!choice.extraSessions}
                      onClick={() => setExtraSessions(s.id, (choice.extraSessions ?? 0) - 1)}
                      className="w-7 h-7 rounded-full hover:bg-gray-100 disabled:opacity-30"
                    >
                      −
                    </button>
                    <span aria-live="polite" className="w-5 text-center font-medium">
                      {choice.extraSessions ?? 0}
                    </span>
                    <button
                      type="button"
                      aria-label={`More extra sessions for ${s.name}`}
                      disabled={(choice.extraSessions ?? 0) >= MAX_EXTRA_SESSIONS}
                      onClick={() => setExtraSessions(s.id, (choice.extraSessions ?? 0) + 1)}
                      className="w-7 h-7 rounded-full hover:bg-gray-100 disabled:opacity-30"
                    >
                      +
                    </button>
                  </div>
                  <span className="text-gray-500">{formatRand(s.extras[choice.format]!)} each</span>
                </div>
              )}
              {missingFormat && <p className="pl-6 text-xs text-red-500">Choose a lesson type.</p>}
            </div>
          );
        })}
      </div>
      {showPrices && value.length > 0 && (
        <p className="text-sm text-gray-700 bg-gray-50 rounded-lg px-4 py-3">
          Monthly fees for your choices: <strong>{formatRand(monthly)}</strong>
          {unpriced && " (some lesson types have no set fee yet; the school will confirm them)"}
        </p>
      )}
    </div>
  );
};

export default SubjectPicker;
