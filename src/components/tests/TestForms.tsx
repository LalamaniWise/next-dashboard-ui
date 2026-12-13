"use client";

import { useRouter } from "next/navigation";
import { useActionState, useCallback, useEffect, useRef, useState } from "react";
import { toast } from "react-toastify";
import {
  addTerm,
  deleteQuestion,
  deleteTerm,
  makeTermExam,
  publishTest,
  saveQuestion,
  setTestTerm,
  setTimeLimit,
  startTest,
  submitTest,
  writeMissingTests,
  writeTest,
} from "@/lib/quizActions";
import { useCameraGuard, type CameraState } from "./useCameraGuard";

type State = { success: boolean; error: boolean; message?: string };
const initial: State = { success: false, error: false };

const LETTERS = ["A", "B", "C", "D"];

// Toasts the result and reloads the page's data after a successful action
const useResult = (state: State, { quiet = false } = {}) => {
  const router = useRouter();
  useEffect(() => {
    if (state.success) {
      if (state.message && !quiet) toast(state.message);
      router.refresh();
    }
    if (state.error) toast.error(state.message ?? "Something went wrong.");
  }, [state, router, quiet]);
};

const smallButton =
  "rounded-full px-3 py-1 text-xs font-medium transition disabled:cursor-not-allowed disabled:opacity-60";

export const WriteTestButton = ({
  kind,
  id,
  rewrite = false,
}: {
  kind: "video" | "material";
  id: number;
  rewrite?: boolean;
}) => {
  const [state, action, pending] = useActionState(writeTest, initial);
  const [confirming, setConfirming] = useState(false);
  useResult(state);

  if (rewrite && !confirming) {
    return (
      <button type="button" onClick={() => setConfirming(true)} className={`${smallButton} bg-gray-100 text-gray-700 hover:bg-gray-200`}>
        Rewrite
      </button>
    );
  }
  return (
    <form action={action} className="flex items-center gap-2">
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="id" value={id} />
      <button className={`${smallButton} bg-indigo-500 text-white hover:bg-indigo-600`} disabled={pending}>
        {pending ? "Starting..." : rewrite ? "Replace the questions" : "Write test"}
      </button>
      {rewrite && (
        <button type="button" className="text-xs text-gray-500" onClick={() => setConfirming(false)}>
          Cancel
        </button>
      )}
    </form>
  );
};

export const WriteMissingTests = ({ missing }: { missing: number }) => {
  const [state, action, pending] = useActionState(writeMissingTests, initial);
  useResult(state);
  if (missing === 0) return null;
  return (
    <form action={action}>
      <button className="btn-primary" disabled={pending}>
        {pending ? "Starting..." : `Write missing tests (${missing})`}
      </button>
    </form>
  );
};

export const PublishTestButton = ({ id, published }: { id: number; published: boolean }) => {
  const [state, action, pending] = useActionState(publishTest, initial);
  useResult(state);
  return (
    <form action={action}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="publish" value={published ? "0" : "1"} />
      <button
        className={`${smallButton} ${published ? "bg-gray-100 text-gray-700 hover:bg-gray-200" : "bg-green-600 text-white hover:bg-green-700"}`}
        disabled={pending}
      >
        {pending ? "Saving..." : published ? "Unpublish" : "Publish"}
      </button>
    </form>
  );
};

type Option = { id: number; name: string };

// Makes a subject's term exam from the questions in that term's tests
export const MakeTermExam = ({ terms, grades, subjects, termId }: { terms: Option[]; grades: Option[]; subjects: Option[]; termId: number | null }) => {
  const [state, action, pending] = useActionState(makeTermExam, initial);
  useResult(state);
  const select = "form-control w-auto";
  return (
    <form action={action} className="mt-3 flex flex-wrap items-end gap-2">
      <label className="flex flex-col gap-1 text-xs font-medium text-gray-600">
        Term
        <select name="termId" required defaultValue={termId ?? ""} className={select}>
          <option value="" disabled>Choose</option>
          {terms.map((t) => (
            <option key={t.id} value={t.id}>{t.name}</option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-xs font-medium text-gray-600">
        Grade
        <select name="gradeId" required defaultValue="" className={select}>
          <option value="" disabled>Choose</option>
          {grades.map((g) => (
            <option key={g.id} value={g.id}>{g.name}</option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-xs font-medium text-gray-600">
        Subject
        <select name="subjectId" required defaultValue="" className={select}>
          <option value="" disabled>Choose</option>
          {subjects.map((s) => (
            <option key={s.id} value={s.id}>{s.name}</option>
          ))}
        </select>
      </label>
      <button className="btn-primary" disabled={pending || terms.length === 0}>
        {pending ? "Drawing questions..." : "Make term exam"}
      </button>
    </form>
  );
};

// Redraws an exam nobody has written yet
export const RedrawTermExam = ({ termId, gradeId, subjectId }: { termId: number; gradeId: number; subjectId: number }) => {
  const [state, action, pending] = useActionState(makeTermExam, initial);
  useResult(state);
  return (
    <form action={action}>
      <input type="hidden" name="termId" value={termId} />
      <input type="hidden" name="gradeId" value={gradeId} />
      <input type="hidden" name="subjectId" value={subjectId} />
      <button className={`${smallButton} bg-gray-100 text-gray-700 hover:bg-gray-200`} disabled={pending}>
        {pending ? "Drawing..." : "Redraw"}
      </button>
    </form>
  );
};

// The term a video's or material's test counts towards, saved as soon as it changes
export const TestTermSelect = ({
  kind,
  id,
  terms,
  termId,
}: {
  kind: "video" | "material";
  id: number;
  terms: Option[];
  termId: number | null;
}) => {
  const [state, action, pending] = useActionState(setTestTerm, initial);
  useResult(state, { quiet: true });
  const formRef = useRef<HTMLFormElement>(null);
  return (
    <form action={action} ref={formRef}>
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="id" value={id} />
      <select
        name="termId"
        aria-label="Term"
        defaultValue={termId ?? ""}
        disabled={pending}
        onChange={() => formRef.current?.requestSubmit()}
        className="rounded-md border border-gray-200 bg-white px-2 py-1 text-xs text-gray-700"
      >
        <option value="">When published</option>
        {terms.map((t) => (
          <option key={t.id} value={t.id}>{t.name}</option>
        ))}
      </select>
    </form>
  );
};

// While Claude writes a test, the page reloads itself to show when it's done
export const RefreshWhileWriting = ({ active }: { active: boolean }) => {
  const router = useRouter();
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => router.refresh(), 10000);
    return () => clearInterval(timer);
  }, [active, router]);
  return null;
};

export type EditableQuestion = {
  id: number;
  question: string;
  options: string[];
  answer: number;
  marks: number;
  explanation: string | null;
};

export const QuestionEditor = ({
  number,
  question,
  locked,
}: {
  number: number;
  question: EditableQuestion;
  locked: boolean;
}) => {
  const [editing, setEditing] = useState(false);
  // Closes the editor once the question is saved
  const [saveState, save, saving] = useActionState(async (state: State, formData: FormData) => {
    const result = await saveQuestion(state, formData);
    if (result.success) setEditing(false);
    return result;
  }, initial);
  const [delState, remove, removing] = useActionState(deleteQuestion, initial);
  useResult(saveState, { quiet: true });
  useResult(delState);

  if (!editing) {
    return (
      <li className="rounded-lg border border-gray-200 p-4 flex flex-col gap-2">
        <div className="flex items-start justify-between gap-4">
          <p className="text-sm font-medium text-gray-900 whitespace-pre-line">
            {number}. {question.question}
          </p>
          <span className="shrink-0 text-xs text-gray-500">{question.marks} marks</span>
        </div>
        <ol className="flex flex-col gap-1 text-sm">
          {question.options.map((option, i) => (
            <li
              key={i}
              className={`rounded-md px-2 py-1 ${i === question.answer ? "bg-green-50 text-green-800 font-medium" : "text-gray-700"}`}
            >
              {LETTERS[i]}. {option}
              {i === question.answer && <span className="sr-only"> (correct answer)</span>}
            </li>
          ))}
        </ol>
        {question.explanation && <p className="text-xs text-gray-500">Why: {question.explanation}</p>}
        {!locked && (
          <div className="flex items-center gap-3">
            <button type="button" className="text-xs text-indigo-600 hover:underline" onClick={() => setEditing(true)}>
              Edit
            </button>
            <form action={remove}>
              <input type="hidden" name="id" value={question.id} />
              <button className="text-xs text-red-600 hover:underline disabled:opacity-60" disabled={removing}>
                {removing ? "Removing..." : "Remove"}
              </button>
            </form>
          </div>
        )}
      </li>
    );
  }

  return (
    <li className="rounded-lg border border-indigo-200 p-4">
      <form action={save} className="flex flex-col gap-3">
        <input type="hidden" name="id" value={question.id} />
        <label className="flex flex-col gap-1 text-xs font-medium text-gray-600">
          Question {number}
          <textarea name="question" defaultValue={question.question} required rows={2} className="form-control" />
        </label>
        <fieldset className="flex flex-col gap-2">
          <legend className="text-xs font-medium text-gray-600 mb-1">Options (choose the correct one)</legend>
          {question.options.map((option, i) => (
            <div key={i} className="flex items-center gap-2">
              <input
                type="radio"
                name="answer"
                value={i}
                defaultChecked={i === question.answer}
                aria-label={`Option ${LETTERS[i]} is correct`}
                className="accent-green-600"
              />
              <span className="w-4 text-sm text-gray-500">{LETTERS[i]}</span>
              <input name={`option${i}`} defaultValue={option} required className="form-control" />
            </div>
          ))}
        </fieldset>
        <label className="flex flex-col gap-1 text-xs font-medium text-gray-600">
          Explanation shown after handing in (optional)
          <textarea name="explanation" defaultValue={question.explanation ?? ""} rows={2} className="form-control" />
        </label>
        <div className="flex items-center gap-3">
          <button className="btn-primary" disabled={saving}>
            {saving ? "Saving..." : "Save"}
          </button>
          <button type="button" className="text-sm text-gray-500" onClick={() => setEditing(false)}>
            Cancel
          </button>
        </div>
      </form>
    </li>
  );
};

// Leaving the test screen (another app or tab, or out of full screen) is
// allowed this many times with a warning; the next time hands the test in
const LEAVE_WARNINGS = 1;

const enterFullScreen = () => {
  const el = document.documentElement;
  if (!document.fullscreenElement && el.requestFullscreen) el.requestFullscreen().catch(() => {});
};

const clock = (seconds: number) => {
  const s = Math.max(0, Math.ceil(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
};

// Before the questions show: what the test is, and a Start button. The
// camera must be on first; then the clock starts on the server.
const StartTest = ({
  quizId,
  count,
  timeLimit,
  camera,
  startCamera,
}: {
  quizId: number;
  count: number;
  timeLimit: number;
  camera: CameraState;
  startCamera: () => Promise<boolean>;
}) => {
  const [state, action, pending] = useActionState(startTest, initial);
  useResult(state, { quiet: true });
  const formRef = useRef<HTMLFormElement>(null);
  const [quiet, setQuiet] = useState(false);
  const begin = async () => {
    // Full screen has to be asked for straight from the tap
    enterFullScreen();
    if (await startCamera()) formRef.current?.requestSubmit();
  };
  const busy = pending || camera === "starting";
  return (
    <form ref={formRef} action={action} className="rounded-lg border border-gray-200 p-4 flex flex-col gap-3 max-w-xl">
      <input type="hidden" name="quizId" value={quizId} />
      <p className="text-sm font-medium text-gray-900">
        {count} questions · {timeLimit} minute{timeLimit === 1 ? "" : "s"}
      </p>
      <ul className="list-disc pl-5 text-sm text-gray-600 flex flex-col gap-1">
        <li>The clock starts when you press Start and keeps running if you leave or refresh the page.</li>
        <li>When the time runs out, the test is handed in with the answers you have. Unanswered questions get no marks.</li>
        <li>
          Your front camera stays on during the test to check that no other phone is used. If it sees a phone, the
          screen switches off. Nothing is recorded or sent: the check happens on your device.
        </li>
        <li>
          Once you start, stay on the test until you hand it in. If you leave it (another app or tab, or out of full
          screen) you get one warning; the next time, your test is handed in with the answers you have.
        </li>
        <li>Screenshots, copying and printing aren&apos;t allowed during a test.</li>
      </ul>
      {/* A website can't silence calls or notifications, so the learner
          does it, and confirms before starting */}
      <div className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900 flex flex-col gap-2">
        <p className="font-medium">First, turn on Do Not Disturb</p>
        <p>
          A call or notification takes you out of the test, and that counts as leaving it. Silence them before you
          start:
        </p>
        <ul className="list-disc pl-5 flex flex-col gap-0.5">
          <li>
            <span className="font-medium">Android:</span> swipe down from the top of the screen and tap{" "}
            <span className="font-medium">Do Not Disturb</span>.
          </li>
          <li>
            <span className="font-medium">iPhone:</span> swipe down from the top-right corner, tap{" "}
            <span className="font-medium">Focus</span>, then <span className="font-medium">Do Not Disturb</span>.
          </li>
          <li>
            <span className="font-medium">Computer:</span> turn on Do Not Disturb (Windows: Notifications; Mac:
            Control Centre, Focus) and close other apps.
          </li>
        </ul>
        <label className="flex items-start gap-2 font-medium">
          <input
            type="checkbox"
            className="mt-0.5 accent-indigo-500"
            checked={quiet}
            onChange={(e) => setQuiet(e.target.checked)}
          />
          I&apos;ve turned on Do Not Disturb and closed other apps
        </label>
      </div>
      {camera === "denied" && (
        <p className="text-sm text-red-600">
          The camera isn&apos;t allowed. Allow it in your browser&apos;s settings for this site, then try again. You
          need a front camera to take tests.
        </p>
      )}
      <button type="button" className="btn-primary self-start" disabled={busy || !quiet} onClick={begin}>
        {camera === "starting" ? "Turning on the camera..." : pending ? "Starting..." : "Turn on camera and start"}
      </button>
    </form>
  );
};

export const TakeTestForm = ({
  quizId,
  questions,
  timeLimit,
  startedAt,
  serverNow,
  watermark,
  title,
}: {
  quizId: number;
  // Shown at the top, since the test covers the page's own heading
  title: string;
  questions: { id: number; question: string; options: string[]; marks: number }[];
  timeLimit: number;
  // When the learner pressed Start; null until they do
  startedAt: string | null;
  // The server's clock when the page was made, so a wrong phone clock
  // doesn't change the time left
  serverNow: string;
  // Name and student number, written faintly across the questions
  watermark: string;
}) => {
  const [state, action, pending] = useActionState(submitTest, initial);
  useResult(state);
  const formRef = useRef<HTMLFormElement>(null);
  const storeKey = `test-${quizId}`;
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [away, setAway] = useState(0);
  const [hidden, setHidden] = useState(false);
  const [left, setLeft] = useState<number | null>(null);
  const [timeUp, setTimeUp] = useState(false);
  // Why the test handed itself in early, if it did
  const [forced, setForced] = useState<"" | "left">("");
  const awayRef = useRef(0);
  const sent = useRef(false);
  const hiddenRef = useRef(false);
  const [phones, setPhones] = useState(0);
  const show = () => {
    hiddenRef.current = false;
    setHidden(false);
    if (!sent.current) enterFullScreen();
  };

  // Answers and the away count survive a refresh: they're saved as they
  // change, and read back after the first render (the server can't see
  // this browser's storage)
  const save = useCallback(
    (next: { answers?: Record<number, number>; away?: number; phones?: number }) => {
      try {
        const saved = JSON.parse(sessionStorage.getItem(storeKey) ?? "{}");
        sessionStorage.setItem(storeKey, JSON.stringify({ ...saved, ...next }));
      } catch {}
    },
    [storeKey],
  );
  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(storeKey) ?? "{}");
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (saved.answers) setAnswers(saved.answers);
      if (saved.away) {
        setAway(saved.away);
        awayRef.current = saved.away;
      }
      if (saved.phones) setPhones(saved.phones);
    } catch {}
  }, [storeKey]);

  // The front camera, watching for a second phone
  const {
    videoRef,
    state: cameraState,
    start: startCamera,
    stop: stopCamera,
  } = useCameraGuard({
    onPhone: useCallback(() => {
      setPhones((n) => {
        save({ phones: n + 1 });
        return n + 1;
      });
    }, [save]),
  });
  useEffect(() => {
    if (state.success) stopCamera();
  }, [state, stopCamera]);
  const choose = (questionId: number, option: number) => {
    if (sent.current) return;
    setAnswers((a) => {
      const next = { ...a, [questionId]: option };
      save({ answers: next });
      return next;
    });
  };

  // The countdown, measured against the server's clock
  useEffect(() => {
    if (!startedAt) return;
    const offset = new Date(serverNow).getTime() - Date.now();
    const deadline = new Date(startedAt).getTime() + timeLimit * 60_000;
    const tick = () => setLeft((deadline - (Date.now() + offset)) / 1000);
    tick();
    const timer = setInterval(tick, 250);
    return () => clearInterval(timer);
  }, [startedAt, serverNow, timeLimit]);

  // At 0:00 the test hands itself in, once
  useEffect(() => {
    if (left === null || left > 0 || sent.current) return;
    sent.current = true;
    setTimeUp(true);
    show();
    setTimeout(() => formRef.current?.requestSubmit(), 50);
  }, [left]);

  // Hide the questions whenever the learner leaves the test screen, or
  // presses a screenshot key, and count it
  useEffect(() => {
    if (!startedAt) return;
    const leave = () => {
      if (sent.current || hiddenRef.current) return;
      hiddenRef.current = true;
      setHidden(true);
      awayRef.current += 1;
      setAway(awayRef.current);
      save({ away: awayRef.current });
      if (awayRef.current > LEAVE_WARNINGS) {
        // Left again after the warning: the test is handed in now
        sent.current = true;
        setForced("left");
        setTimeout(() => formRef.current?.requestSubmit(), 50);
      }
    };
    const onFullScreen = () => {
      if (!document.fullscreenElement) leave();
    };
    const onVisibility = () => document.hidden && leave();
    const onKey = (e: KeyboardEvent) => {
      const shot =
        e.key === "PrintScreen" ||
        ((e.metaKey || e.ctrlKey) && e.shiftKey && ["3", "4", "5", "s", "S"].includes(e.key));
      if (!shot) return;
      leave();
      toast.error("Screenshots aren't allowed during a test.");
      navigator.clipboard?.writeText("").catch(() => {});
    };
    document.addEventListener("visibilitychange", onVisibility);
    document.addEventListener("fullscreenchange", onFullScreen);
    window.addEventListener("blur", leave);
    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", onKey);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      document.removeEventListener("fullscreenchange", onFullScreen);
      window.removeEventListener("blur", leave);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", onKey);
    };
  }, [startedAt, save]);

  // Came back (a refresh or reopened page) after already using the warning
  // and leaving again: hand in straight away
  useEffect(() => {
    if (!startedAt || sent.current) return;
    try {
      const saved = JSON.parse(sessionStorage.getItem(storeKey) ?? "{}");
      if ((saved.away ?? 0) > LEAVE_WARNINGS) {
        sent.current = true;
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setForced("left");
        setTimeout(() => formRef.current?.requestSubmit(), 300);
      }
    } catch {}
  }, [startedAt, storeKey]);

  // While the test is open there's no way out but handing in: refreshing or
  // closing asks first, and the Back button stays on the test
  useEffect(() => {
    if (!startedAt) return;
    const onUnload = (e: BeforeUnloadEvent) => {
      if (sent.current) return;
      e.preventDefault();
      e.returnValue = "";
    };
    const onBack = () => {
      if (sent.current) return;
      history.pushState(null, "", location.href);
      toast.error("Hand in the test before you leave it.");
    };
    history.pushState(null, "", location.href);
    window.addEventListener("beforeunload", onUnload);
    window.addEventListener("popstate", onBack);
    return () => {
      window.removeEventListener("beforeunload", onUnload);
      window.removeEventListener("popstate", onBack);
    };
  }, [startedAt]);

  // Out of full screen once handed in (the results replace the test)
  useEffect(() => {
    if (!startedAt) return;
    return () => {
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    };
  }, [startedAt]);

  // A hand-in that failed (e.g. no connection) can be tried again
  useEffect(() => {
    if (state.error) sent.current = false;
  }, [state]);

  // One video element for the whole page, so the camera keeps running
  // when the start screen turns into the test
  const preview = (
    <video
      ref={videoRef}
      muted
      playsInline
      aria-label="Your front camera"
      className={
        startedAt
          ? "h-10 w-12 rounded object-cover -scale-x-100 bg-black"
          : `w-40 rounded-lg object-cover -scale-x-100 bg-black ${cameraState === "off" || cameraState === "denied" ? "hidden" : ""}`
      }
    />
  );

  if (!startedAt) {
    return (
      <div className="flex flex-col gap-3">
        <StartTest
          quizId={quizId}
          count={questions.length}
          timeLimit={timeLimit}
          camera={cameraState}
          startCamera={startCamera}
        />
        {preview}
      </div>
    );
  }
  const cameraOk = cameraState === "on" || timeUp;

  const answered = questions.filter((q) => answers[q.id] !== undefined).length;
  const toGo = questions.length - answered;
  const urgent = left !== null && left <= 60;
  const soon = left !== null && left <= 300;
  const block = (e: React.SyntheticEvent) => e.preventDefault();

  return (
    <form
      ref={formRef}
      action={action}
      // Covers the whole screen (no menu or links to leave by), and no
      // selecting or copying, including the long-press menu on phones
      className="fixed inset-0 z-50 overflow-y-auto bg-white p-4 sm:p-6 flex flex-col gap-4 select-none [-webkit-touch-callout:none] [-webkit-user-select:none]"
      onCopy={block}
      onCut={block}
      onContextMenu={block}
      onDragStart={block}
      onSelect={block}
      // Handing in isn't leaving
      onSubmit={() => {
        sent.current = true;
      }}
    >
      <input type="hidden" name="quizId" value={quizId} />
      <input type="hidden" name="awayCount" value={away} />
      <input type="hidden" name="phoneCount" value={phones} />
      <input type="hidden" name="forced" value={forced} />
      <p className="text-sm font-semibold text-gray-900">{title}</p>

      {/* The clock stays in view while scrolling */}
      <div
        className={`sticky top-0 z-20 flex items-center justify-between gap-3 rounded-lg px-4 py-2 shadow-sm ${
          urgent ? "bg-red-600 text-white" : soon ? "bg-amber-100 text-amber-900" : "bg-lamaSkyLight text-gray-900"
        }`}
        role="timer"
        aria-live={urgent ? "assertive" : "off"}
      >
        <span className="flex items-center gap-2 text-xs font-medium">
          {preview}
          {answered} of {questions.length} answered
        </span>
        <span className="font-mono text-xl font-semibold tabular-nums" aria-label="Time left">
          {timeUp ? "0:00" : left === null ? "…" : clock(left)}
        </span>
      </div>

      <p className="hidden print:block text-sm">Tests can&apos;t be printed.</p>
      <div className="relative print:hidden">
        <ol
          className={`flex flex-col gap-4 transition ${hidden || !cameraOk ? "blur-xl" : ""}`}
          aria-hidden={hidden || !cameraOk}
        >
          {questions.map((q, n) => (
            <li key={q.id} className="rounded-lg border border-gray-200 p-4 bg-white/90">
              {/* Not "disabled" when time is up: disabled answers aren't sent */}
              <fieldset className={`flex flex-col gap-2 ${timeUp ? "pointer-events-none opacity-70" : ""}`}>
                <legend className="flex w-full items-start justify-between gap-4 text-sm font-medium text-gray-900">
                  <span className="whitespace-pre-line">
                    {n + 1}. {q.question}
                  </span>
                  <span className="shrink-0 text-xs font-normal text-gray-500">{q.marks} marks</span>
                </legend>
                {q.options.map((option, i) => (
                  <label
                    key={i}
                    className="flex cursor-pointer items-start gap-2 rounded-md px-2 py-1.5 text-sm text-gray-700 hover:bg-gray-50 has-[:checked]:bg-lamaSkyLight"
                  >
                    <input
                      type="radio"
                      name={`q${q.id}`}
                      value={i}
                      checked={answers[q.id] === i}
                      className="mt-0.5 accent-indigo-500"
                      onChange={() => choose(q.id, i)}
                    />
                    <span>
                      {LETTERS[i]}. {option}
                    </span>
                  </label>
                ))}
              </fieldset>
            </li>
          ))}
        </ol>

        {/* The learner's name across the questions: a screenshot or photo
            that gets shared shows whose test it was */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
          <div className="absolute -inset-1/2 flex flex-wrap content-start gap-x-16 gap-y-20 rotate-[-24deg] opacity-[0.07]">
            {Array.from({ length: 80 }, (_, i) => (
              <span key={i} className="text-sm font-semibold text-gray-900 whitespace-nowrap">
                {watermark}
              </span>
            ))}
          </div>
        </div>

        {!cameraOk && cameraState !== "phone" && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-start pt-24 text-center">
            <div className="rounded-lg bg-white px-4 py-3 shadow-md text-sm text-gray-800 flex flex-col items-center gap-2 max-w-xs">
              <span className="font-semibold">
                {cameraState === "covered" ? "Your camera is covered" : "Your camera is off"}
              </span>
              <span className="text-gray-600">
                {cameraState === "covered"
                  ? "Uncover the front camera to see the questions. The clock is still running."
                  : cameraState === "denied"
                  ? "Allow the camera in your browser's settings for this site, then tap below. The clock is still running."
                  : "The camera must be on while you take the test. The clock is still running."}
              </span>
              {cameraState !== "covered" && (
                <button type="button" className="btn-primary" onClick={() => void startCamera()} disabled={cameraState === "starting"}>
                  {cameraState === "starting" ? "Turning on..." : "Turn on camera"}
                </button>
              )}
            </div>
          </div>
        )}

        {hidden && (
          <button
            type="button"
            className="absolute inset-0 z-10 flex flex-col items-center justify-start gap-2 pt-24 text-center"
            onClick={show}
          >
            <span className="rounded-lg bg-white px-4 py-3 shadow-md text-sm text-gray-800">
              <span className="block font-semibold">The questions are hidden</span>
              <span className="block text-gray-600">
                {forced
                  ? "You left the test screen again, so your test is being handed in."
                  : "You left the test screen. The clock kept running. If you leave again, your test will be handed in. Tap here to carry on."}
              </span>
            </span>
          </button>
        )}
      </div>

      {cameraState === "phone" && !timeUp && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black p-6 text-center" role="alert">
          <p className="text-sm text-gray-500 max-w-xs">
            Another phone was seen. The test screen is off until it&apos;s out of view. Your teacher will see this
            with your mark.
          </p>
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <p className="text-sm text-gray-500">
          {forced
            ? "You left the test screen again. Handing in your answers..."
            : timeUp
            ? "Time's up. Handing in your answers..."
            : toGo > 0
            ? `${toGo} question${toGo === 1 ? "" : "s"} still to answer. You get one go, so check your answers first.`
            : "All answered. You get one go, so check your answers before you hand in."}
        </p>
        <button className="btn-primary" disabled={pending || timeUp || !!forced || toGo > 0}>
          {pending ? "Marking..." : "Hand in"}
        </button>
      </div>
    </form>
  );
};

// A teacher sets how many minutes learners get for a test
export const TimeLimitForm = ({ id, minutes }: { id: number; minutes: number }) => {
  const [state, action, pending] = useActionState(setTimeLimit, initial);
  useResult(state);
  return (
    <form action={action} className="flex items-end gap-2">
      <input type="hidden" name="id" value={id} />
      <label className="flex flex-col gap-1 text-xs text-gray-500">
        Time limit (minutes)
        <input
          type="number"
          name="timeLimit"
          min={1}
          max={180}
          defaultValue={minutes}
          required
          className="w-24 rounded-md p-2 text-sm ring-[1.5px] ring-gray-300"
        />
      </label>
      <button className={`${smallButton} bg-indigo-500 text-white hover:bg-indigo-600 mb-1.5`} disabled={pending}>
        {pending ? "Saving..." : "Save"}
      </button>
    </form>
  );
};

export const TermsManager = ({
  terms,
}: {
  terms: { id: number; name: string; dates: string; current: boolean }[];
}) => {
  const [addState, add, adding] = useActionState(addTerm, initial);
  const [delState, remove] = useActionState(deleteTerm, initial);
  const formRef = useRef<HTMLFormElement>(null);
  useResult(addState, { quiet: true });
  useResult(delState, { quiet: true });

  useEffect(() => {
    if (addState.success) formRef.current?.reset();
  }, [addState]);

  return (
    <div className="flex flex-col gap-4">
      {terms.length === 0 ? (
        <p className="text-sm text-gray-500">No terms yet. Add this year&apos;s terms so learners can see their readiness.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-gray-100">
          {terms.map((t) => (
            <li key={t.id} className="flex items-center justify-between gap-4 py-2 text-sm">
              <span>
                <span className="font-medium text-gray-900">{t.name}</span>{" "}
                <span className="text-gray-500">· {t.dates}</span>
                {t.current && (
                  <span className="ml-2 rounded-full bg-green-100 px-2 py-0.5 text-xs text-green-800">Current</span>
                )}
              </span>
              <form action={remove}>
                <input type="hidden" name="id" value={t.id} />
                <button className="text-xs text-red-600 hover:underline">Remove</button>
              </form>
            </li>
          ))}
        </ul>
      )}
      <form ref={formRef} action={add} className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
        <label className="flex flex-col gap-1 text-xs font-medium text-gray-600">
          Name
          <input name="name" required placeholder="Term 1 2027" className="form-control" />
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-gray-600">
          First day
          <input name="startDate" type="date" required className="form-control" />
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-gray-600">
          Last day
          <input name="endDate" type="date" required className="form-control" />
        </label>
        <button className="btn-primary" disabled={adding}>
          {adding ? "Adding..." : "Add term"}
        </button>
      </form>
    </div>
  );
};
