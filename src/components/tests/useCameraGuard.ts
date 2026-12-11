"use client";

import { useCallback, useEffect, useRef, useState } from "react";

// The front camera watches for a second phone while a learner takes a test.
// Everything runs on the learner's own device: frames are checked by an
// object detector (CenterNet, trained on the COCO objects, which include
// "cell phone") and never recorded or sent anywhere.
//
//   off      the camera hasn't been asked for yet
//   starting asking for the camera and loading the detector
//   on       watching, nothing seen
//   phone    a phone is in view: the test screen is switched off
//   covered  the picture is (nearly) black: the lens is covered
//   lost     the camera stopped (turned off, unplugged, or the page reloaded)
//   denied   the learner (or the browser) didn't allow the camera
export type CameraState = "off" | "starting" | "on" | "phone" | "covered" | "lost" | "denied";

// How often a frame is checked, and how sure the detector must be
const CHECK_EVERY_MS = 900;
const PHONE_SCORE = 0.42;
// A phone must be seen this many checks in a row to switch the screen off
// (one odd frame shouldn't), and gone this many to switch it back on
const SEEN_TO_HIDE = 2;
const GONE_TO_SHOW = 3;
// Average brightness (0 to 255) below which the lens counts as covered
const DARK = 14;
const DARK_TO_HIDE = 3;

// Loaded once per page, only when a test starts
type Detector = { detect: (input: HTMLVideoElement) => Promise<{ object: { label: string; score: number }[] }> };
let detector: Promise<Detector> | null = null;
const loadDetector = () => {
  detector ??= (async () => {
    // next.config points this at the browser build (see turbopack.resolveAlias)
    const { Human } = await import("@vladmandic/human");
    const human = new Human({
      modelBasePath: "/models/",
      backend: "webgl",
      debug: false,
      warmup: "none",
      cacheSensitivity: 0,
      filter: { enabled: false },
      face: { enabled: false },
      body: { enabled: false },
      hand: { enabled: false },
      gesture: { enabled: false },
      segmentation: { enabled: false },
      object: { enabled: true, modelPath: "centernet.json", minConfidence: 0.3, maxDetected: 10 },
    });
    await human.load();
    return human as unknown as Detector;
  })();
  detector.catch(() => {
    detector = null;
  });
  return detector;
};

export const useCameraGuard = ({ onPhone }: { onPhone: () => void }) => {
  // The page may swap its <video> element (the start screen turning into
  // the test), so the camera feed is attached to whichever one is showing
  const videoEl = useRef<HTMLVideoElement | null>(null);
  const [state, setState] = useState<CameraState>("off");
  const stream = useRef<MediaStream | null>(null);
  const running = useRef(false);
  const onPhoneRef = useRef(onPhone);
  useEffect(() => {
    onPhoneRef.current = onPhone;
  }, [onPhone]);

  const videoRef = useCallback((el: HTMLVideoElement | null) => {
    videoEl.current = el;
    if (el && stream.current && el.srcObject !== stream.current) {
      el.srcObject = stream.current;
      el.play().catch(() => {});
    }
  }, []);

  const stop = useCallback(() => {
    running.current = false;
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
  }, []);

  // The checking loop: one frame at a time, waiting for each check to finish
  const watch = useCallback(async () => {
    const human = await loadDetector();
    const canvas = document.createElement("canvas");
    canvas.width = 32;
    canvas.height = 24;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    let seen = 0;
    let gone = 0;
    let dark = 0;
    let showingPhone = false;
    let noPicture = 0;
    running.current = true;

    while (running.current) {
      const video = videoEl.current;
      const track = stream.current?.getVideoTracks()[0];
      if (!track || track.readyState === "ended") {
        setState("lost");
        break;
      }
      // No picture arriving (the camera froze or was taken by another app)
      // counts as the camera being off
      if (!video || video.readyState < 2) {
        noPicture += 1;
        if (noPicture >= 3) setState("lost");
        video?.play().catch(() => {});
      } else {
        noPicture = 0;
        // A covered lens: the picture is almost black
        if (ctx) {
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const px = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
          let sum = 0;
          for (let i = 0; i < px.length; i += 4) sum += px[i] * 0.3 + px[i + 1] * 0.59 + px[i + 2] * 0.11;
          dark = sum / (px.length / 4) < DARK ? dark + 1 : 0;
        }
        let phone = false;
        try {
          const result = await human.detect(video);
          phone = result.object.some((o) => o.label === "cell phone" && o.score >= PHONE_SCORE);
        } catch {}
        if (phone) {
          seen += 1;
          gone = 0;
        } else {
          gone += 1;
          seen = 0;
        }
        if (!showingPhone && seen >= SEEN_TO_HIDE) {
          showingPhone = true;
          onPhoneRef.current();
        } else if (showingPhone && gone >= GONE_TO_SHOW) {
          showingPhone = false;
        }
        setState(showingPhone ? "phone" : dark >= DARK_TO_HIDE ? "covered" : "on");
      }
      await new Promise((r) => setTimeout(r, CHECK_EVERY_MS));
    }
  }, []);

  // Asks for the front camera and starts watching. Returns false if the
  // camera isn't allowed or there isn't one.
  const start = useCallback(async () => {
    if (running.current && stream.current) return true;
    setState("starting");
    try {
      const [media] = await Promise.all([
        navigator.mediaDevices.getUserMedia({
          video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } },
          audio: false,
        }),
        loadDetector(),
      ]);
      stream.current = media;
      const video = videoEl.current;
      if (!video) throw new Error("no video element");
      video.srcObject = media;
      await video.play();
      media.getVideoTracks()[0].addEventListener("ended", () => {
        running.current = false;
        setState("lost");
      });
      setState("on");
      void watch();
      return true;
    } catch {
      stop();
      setState("denied");
      return false;
    }
  }, [stop, watch]);

  useEffect(() => stop, [stop]);

  return { videoRef, state, start, stop };
};
