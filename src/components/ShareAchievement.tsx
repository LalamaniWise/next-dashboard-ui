"use client";

import { useState } from "react";
import { toast } from "react-toastify";

// Share buttons for one achievement. Links go to the public page at path,
// whose preview card (title and picture) the platforms show. Instagram and
// TikTok don't take links, so the picture can also be downloaded and posted.
const ShareAchievement = ({ path, text, label = "Share" }: { path: string; text: string; label?: string }) => {
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState("");
  const [canShare, setCanShare] = useState(false);

  // The full link needs the browser's address, so it's made on opening
  const toggle = () => {
    setUrl(`${window.location.origin}${path}`);
    setCanShare(typeof navigator.share === "function");
    setOpen((o) => !o);
  };

  const enc = encodeURIComponent;
  const targets = [
    { name: "WhatsApp", href: `https://wa.me/?text=${enc(`${text} ${url}`)}` },
    { name: "Facebook", href: `https://www.facebook.com/sharer/sharer.php?u=${enc(url)}` },
    { name: "X", href: `https://twitter.com/intent/tweet?text=${enc(text)}&url=${enc(url)}` },
    { name: "LinkedIn", href: `https://www.linkedin.com/sharing/share-offsite/?url=${enc(url)}` },
    { name: "Telegram", href: `https://t.me/share/url?url=${enc(url)}&text=${enc(text)}` },
  ];

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`${text} ${url}`);
      toast("Copied. Paste it anywhere you like.");
    } catch {
      toast.error("Couldn't copy. Select the link and copy it yourself.");
    }
  };

  const nativeShare = async () => {
    try {
      await navigator.share({ title: text, text, url });
    } catch {
      // Closing the share sheet is not an error
    }
  };

  const item = "rounded-md px-3 py-1.5 text-xs font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 text-center";

  return (
    <div className="relative inline-block print:hidden">
      <button
        type="button"
        aria-expanded={open}
        onClick={toggle}
        className="rounded-full bg-indigo-500 px-3 py-1 text-xs font-medium text-white hover:bg-indigo-600"
      >
        {label}
      </button>
      {open && url && (
        <div role="dialog" aria-label="Share" className="absolute right-0 z-20 mt-2 w-64 rounded-xl border border-gray-200 bg-white p-3 shadow-lg flex flex-col gap-2">
          {canShare && (
            <button type="button" onClick={nativeShare} className="btn-primary text-xs">
              Share to an app…
            </button>
          )}
          <div className="grid grid-cols-2 gap-2">
            {targets.map((t) => (
              <a key={t.name} href={t.href} target="_blank" rel="noopener noreferrer" className={item}>
                {t.name}
              </a>
            ))}
            <button type="button" onClick={copy} className={item}>
              Copy link
            </button>
          </div>
          <a href={`${path}/opengraph-image`} download="achievement.png" className={item}>
            Download picture (Instagram, TikTok)
          </a>
          <p className="text-[11px] text-gray-500">
            The page shows your first name, surname initial, subject, term and XP. Nothing else.
          </p>
        </div>
      )}
    </div>
  );
};

export default ShareAchievement;
