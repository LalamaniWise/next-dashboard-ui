"use client";

import { useEffect } from "react";

// Keeps a friend's invite code from /register?ref=CODE for 30 days, so it's
// still there when the learner finishes registering
const RefCapture = () => {
  useEffect(() => {
    const ref = new URLSearchParams(window.location.search).get("ref");
    if (ref && /^[A-Za-z0-9]{3,20}$/.test(ref)) {
      document.cookie = `cms_ref=${ref.toUpperCase()}; path=/; max-age=${60 * 60 * 24 * 30}; samesite=lax`;
    }
  }, []);
  return null;
};

export default RefCapture;
