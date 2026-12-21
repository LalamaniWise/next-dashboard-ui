"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { clearNova, sendToNova } from "@/lib/tutorActions";

type Msg = { id: number | string; role: string; content: string; hasImage?: boolean; photo?: string };

// **bold** and line breaks; everything else is plain text
const Rich = ({ text }: { text: string }) => (
  <>
    {text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
      part.startsWith("**") && part.endsWith("**") ? <strong key={i}>{part.slice(2, -2)}</strong> : <span key={i}>{part}</span>
    )}
  </>
);

// Phone photos are shrunk before sending, to save data
const shrink = (file: File): Promise<Blob> =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, 1600 / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * scale);
      c.height = Math.round(img.height * scale);
      c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
      c.toBlob((b) => (b ? resolve(b) : reject(new Error("photo"))), "image/jpeg", 0.85);
      URL.revokeObjectURL(img.src);
    };
    img.onerror = reject;
    img.src = URL.createObjectURL(file);
  });

const STARTERS = [
  "Explain how to factorise x^2 + 5x + 6",
  "What's the difference between mitosis and meiosis?",
  "Help me make a study plan for my exams",
  "Give me 3 practice questions on Newton's laws",
];

const NovaChat = ({ name, initial, left: startLeft, limit, draft = "" }: { name: string; initial: Msg[]; left: number; limit: number; draft?: string }) => {
  const [msgs, setMsgs] = useState<Msg[]>(initial);
  const [text, setText] = useState(draft);
  const [photo, setPhoto] = useState<{ blob: Blob; url: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [left, setLeft] = useState(startLeft);
  const [pending, start] = useTransition();
  const end = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  // Braces matter: newer browsers return a promise from scrollIntoView, and
  // React would try to call it as the effect's cleanup
  useEffect(() => {
    end.current?.scrollIntoView({ behavior: "smooth" });
  }, [msgs, pending]);

  const send = (question: string) => {
    if (pending || (!question.trim() && !photo)) return;
    const form = new FormData();
    form.set("text", question);
    if (photo) form.set("photo", new File([photo.blob], "photo.jpg", { type: "image/jpeg" }));
    const sent = photo;
    setMsgs((m) => [...m, { id: `u${Date.now()}`, role: "user", content: question, photo: photo?.url }]);
    setText("");
    setPhoto(null);
    setError(null);
    start(async () => {
      const res = await sendToNova(form);
      if ("error" in res) {
        setError(res.error);
        setMsgs((m) => m.slice(0, -1));
        setText(question);
        setPhoto(sent);
      } else {
        setMsgs((m) => [...m, { id: `a${Date.now()}`, role: "assistant", content: res.reply }]);
        setLeft((n) => Math.max(0, n - 1));
      }
    });
  };

  const pick = async (f: File | undefined) => {
    if (!f) return;
    try {
      const blob = await shrink(f);
      setPhoto({ blob, url: URL.createObjectURL(blob) });
    } catch {
      setError("That photo couldn't be opened. Try another one.");
    }
  };

  return (
    <div className="card flex h-[calc(100dvh-7rem)] flex-col overflow-hidden">
      <div className="flex items-center justify-between gap-2 border-b border-gray-100 p-3">
        <div>
          <h1 className="font-semibold">Ask NOVA</h1>
          <p className="text-xs text-gray-500">Your study tutor · {left} of {limit} questions left today</p>
        </div>
        {msgs.length > 0 && (
          <button onClick={() => confirm("Clear this chat?") && start(async () => { await clearNova(); setMsgs([]); })}
            className="rounded-full border px-3 py-1 text-xs font-semibold text-gray-600">New chat</button>
        )}
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto p-3">
        {msgs.length === 0 && (
          <div className="mx-auto max-w-md py-6 text-center">
            <p className="text-3xl" aria-hidden>✨</p>
            <p className="mt-2 font-semibold">Hi {name}! I&apos;m NOVA.</p>
            <p className="mt-1 text-sm text-gray-600">Ask me about anything you&apos;re studying, or send a photo of a question. I&apos;ll help you work it out step by step.</p>
            <div className="mt-4 flex flex-col gap-2">
              {STARTERS.map((s) => (
                <button key={s} onClick={() => send(s)} className="rounded-xl border border-indigo-100 bg-indigo-50 p-2.5 text-left text-sm text-indigo-900 hover:bg-indigo-100">{s}</button>
              ))}
            </div>
          </div>
        )}
        {msgs.map((m) => (
          <div key={m.id} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
            <div className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-3.5 py-2.5 text-sm ${m.role === "user" ? "rounded-br-sm bg-indigo-600 text-white" : "rounded-bl-sm bg-slate-100 text-gray-900"}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {m.photo && <img src={m.photo} alt="Your photo" className="mb-2 max-h-48 rounded-lg" />}
              {m.hasImage && !m.photo && <p className="mb-1 text-xs opacity-75">📷 photo</p>}
              {m.role === "assistant" ? <Rich text={m.content} /> : m.content}
            </div>
          </div>
        ))}
        {pending && <div className="w-fit rounded-2xl rounded-bl-sm bg-slate-100 px-3.5 py-2.5 text-sm text-gray-500">NOVA is thinking…</div>}
        <div ref={end} />
      </div>

      {error && <p className="mx-3 mb-2 rounded-lg bg-amber-50 p-2 text-sm text-amber-900">{error}</p>}
      {photo && (
        <div className="mx-3 mb-2 flex items-center gap-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={photo.url} alt="Photo to send" className="h-14 rounded-lg" />
          <button onClick={() => setPhoto(null)} className="text-xs text-red-600">Remove</button>
        </div>
      )}
      <form onSubmit={(e) => { e.preventDefault(); send(text); }} className="flex items-end gap-2 border-t border-gray-100 p-2">
        <input ref={fileRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ""; }} />
        <button type="button" onClick={() => fileRef.current?.click()} aria-label="Add a photo of a question"
          className="rounded-full border border-gray-200 p-2.5 text-lg leading-none">📷</button>
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={1} placeholder="Ask NOVA…" maxLength={2000}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(text); } }}
          className="max-h-32 flex-1 resize-none rounded-2xl border border-gray-300 px-3 py-2.5 text-sm" />
        <button disabled={pending || left === 0 || (!text.trim() && !photo)} className="rounded-full bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">Send</button>
      </form>
    </div>
  );
};

export default NovaChat;
