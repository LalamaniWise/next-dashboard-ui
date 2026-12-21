"use client";

import { useState } from "react";

// A learner's invite link and code, with a WhatsApp share button
const InviteFriends = ({ code, link, days, bonusDays }: { code: string; link: string; days: number; bonusDays: number }) => {
  const [copied, setCopied] = useState(false);
  const text = `Join me at Capital Mathematics Studies: lesson videos, study material and tests on your phone. Register with my link and we both get ${days} free days: ${link}`;
  return (
    <div className="card p-6">
      <h2 className="text-lg font-semibold">Invite friends, get {days} free days</h2>
      <p className="mt-1 text-sm text-gray-600">
        When a friend registers with your link and subscribes, you both get {days} free days.
        {bonusDays > 0 && ` You have ${bonusDays} free days waiting for your next subscription.`}
      </p>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <code className="rounded-lg bg-gray-100 px-3 py-2 text-sm font-bold tracking-wider">{code}</code>
        <button type="button" onClick={async () => { await navigator.clipboard.writeText(link).catch(() => {}); setCopied(true); }}
          className="rounded-full border border-gray-300 px-4 py-2 text-sm font-semibold">
          {copied ? "Link copied" : "Copy link"}
        </button>
        <a href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer"
          className="rounded-full bg-[#25D366] px-4 py-2 text-sm font-semibold text-white">
          Share on WhatsApp
        </a>
      </div>
    </div>
  );
};

export default InviteFriends;
