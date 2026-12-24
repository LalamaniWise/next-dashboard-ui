"use client";

import { useEffect, useState } from "react";

type Mode = "light" | "dark" | "system";

// Day / dark mode for the website. The choice is kept in a cookie so the
// next page loads in the same mode; until someone picks, it follows the
// phone or computer.
const ThemeToggle = ({ initial }: { initial: Mode }) => {
  const [mode, setMode] = useState<Mode>(initial);
  const [systemDark, setSystemDark] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    setSystemDark(mq.matches);
    const on = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);

  const dark = mode === "dark" || (mode === "system" && systemDark);
  const flip = () => {
    const next: Mode = dark ? "light" : "dark";
    setMode(next);
    document.cookie = `site_theme=${next}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
    document.querySelectorAll<HTMLElement>("[data-site-theme]").forEach((el) => (el.dataset.siteTheme = next));
  };

  return (
    <button
      type="button"
      onClick={flip}
      aria-label={dark ? "Switch to day mode" : "Switch to dark mode"}
      title={dark ? "Day mode" : "Dark mode"}
      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-gray-200 text-base transition hover:border-[var(--mustard)]"
    >
      <span aria-hidden>{dark ? "☀️" : "🌙"}</span>
    </button>
  );
};

export default ThemeToggle;
