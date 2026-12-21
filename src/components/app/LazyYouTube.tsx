"use client";

import { useState } from "react";

// A YouTube player. In save-data mode it shows a plain tile until it's
// tapped, so the player (about 1 MB) only loads when the learner wants it.
const LazyYouTube = ({ src, title, lowData, className = "absolute inset-0 h-full w-full" }: {
  src: string; title: string; lowData: boolean; className?: string;
}) => {
  const [play, setPlay] = useState(!lowData);
  if (!play) {
    return (
      <button type="button" onClick={() => setPlay(true)} className={`${className} flex flex-col items-center justify-center gap-2 bg-gray-900 text-white`}>
        <span className="flex h-14 w-14 items-center justify-center rounded-full bg-red-600 text-2xl" aria-hidden>▶</span>
        <span className="px-4 text-center text-sm font-medium">{title}</span>
        <span className="text-xs text-gray-400">Save-data mode: tap to load the video</span>
      </button>
    );
  }
  return (
    <iframe
      src={lowData ? `${src}${src.includes("?") ? "&" : "?"}autoplay=1` : src}
      title={title}
      className={className}
      allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture; fullscreen"
      allowFullScreen
      referrerPolicy="strict-origin-when-cross-origin"
    />
  );
};

export default LazyYouTube;
