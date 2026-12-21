"use client";

import { useEffect, useState } from "react";

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
const KEY = "cms-install-dismissed";

// "Install the CMS app" for learners and parents on their phone. Android
// and desktop Chrome get a button; iPhones get the Share > Add to Home
// Screen steps, since Safari has no button.
const InstallPrompt = () => {
  const [event, setEvent] = useState<InstallEvent | null>(null);
  const [ios, setIos] = useState(false);
  const [hidden, setHidden] = useState(true);

  useEffect(() => {
    const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone;
    let dismissed = false;
    try {
      dismissed = localStorage.getItem(KEY) === "1";
    } catch {}
    if (standalone || dismissed) return;
    const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);
    setIos(isIos);
    if (isIos) setHidden(false);
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setEvent(e as InstallEvent);
      setHidden(false);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);

  const dismiss = () => {
    setHidden(true);
    try {
      localStorage.setItem(KEY, "1");
    } catch {}
  };

  if (hidden) return null;
  return (
    <div className="mx-4 mb-4 flex flex-wrap items-center gap-3 rounded-xl bg-indigo-600 p-3 text-sm text-white">
      <img src="/icons/icon-192.png" alt="" className="h-10 w-10 rounded-lg bg-white" />
      <div className="min-w-0 flex-1">
        <p className="font-semibold">Install the CMS app</p>
        <p className="text-indigo-100">
          {ios ? "Tap Share, then “Add to Home Screen”." : "Open it from your home screen, with notifications."}
        </p>
      </div>
      {event && (
        <button
          onClick={async () => {
            await event.prompt();
            await event.userChoice;
            setHidden(true);
          }}
          className="rounded-full bg-white px-4 py-1.5 font-semibold text-indigo-700"
        >
          Install
        </button>
      )}
      <button onClick={dismiss} aria-label="Not now" className="px-2 text-indigo-100 hover:text-white">
        ✕
      </button>
    </div>
  );
};

export default InstallPrompt;
