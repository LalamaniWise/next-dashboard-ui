"use client";

import { useEffect } from "react";

// Starts the service worker (public/sw.js): install-to-home-screen, the
// offline page and phone notifications
const PwaRegister = () => {
  useEffect(() => {
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
  }, []);
  return null;
};

export default PwaRegister;
