"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

// Re-fetches the page's server data every so often, so dashboards show new
// registrations, payments, attendance and so on without a reload.
// router.refresh() keeps client state such as open menus and typed text.
const AutoRefresh = ({ seconds = 30 }: { seconds?: number }) => {
  const router = useRouter();

  useEffect(() => {
    // Waits while someone is typing or has a dialog open, so nothing moves
    // under them; the next tick catches up
    const busy = () => {
      const el = document.activeElement;
      return (
        !!document.querySelector('[role="dialog"]') ||
        (el instanceof HTMLElement &&
          (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName)))
      );
    };
    const refresh = () => {
      if (document.visibilityState === "visible" && !busy()) router.refresh();
    };

    const timer = setInterval(refresh, seconds * 1000);
    // Coming back to the tab shows the latest straight away
    const onVisible = () => document.visibilityState === "visible" && refresh();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [router, seconds]);

  return null;
};

export default AutoRefresh;
