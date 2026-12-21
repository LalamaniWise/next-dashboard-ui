"use client";

import { useEffect, useState, useTransition } from "react";
import {
  removePushSubscription,
  saveNotificationPrefs,
  savePushSubscription,
  sendTestNotification,
  setLowData,
} from "@/lib/notifyActions";

const urlBase64ToUint8Array = (base64: string) => {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
};

const Toggle = ({ on, onChange, label, hint, disabled }: {
  on: boolean; onChange: (v: boolean) => void; label: string; hint?: string; disabled?: boolean;
}) => (
  <label className={`flex items-start justify-between gap-4 py-3 ${disabled ? "opacity-50" : "cursor-pointer"}`}>
    <span>
      <span className="block text-sm font-medium text-gray-900">{label}</span>
      {hint && <span className="block text-xs text-gray-500">{hint}</span>}
    </span>
    <input type="checkbox" role="switch" checked={on} disabled={disabled} onChange={(e) => onChange(e.target.checked)}
      className="mt-1 h-5 w-9 shrink-0 cursor-pointer appearance-none rounded-full bg-gray-300 transition checked:bg-indigo-600 relative before:absolute before:left-0.5 before:top-0.5 before:h-4 before:w-4 before:rounded-full before:bg-white before:transition checked:before:translate-x-4" />
  </label>
);

// Settings: how this person hears from the school, and save-data mode
const NotificationSettings = ({ prefs, phone, whatsappReady, vapidKey, lowData }: {
  prefs: { email: boolean; whatsapp: boolean; push: boolean };
  phone: string | null;
  whatsappReady: boolean;
  vapidKey: string | null;
  lowData: boolean;
}) => {
  const [p, setP] = useState(prefs);
  const [low, setLow] = useState(lowData);
  const [device, setDevice] = useState<"unknown" | "on" | "off" | "blocked" | "unsupported">("unknown");
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();

  useEffect(() => {
    if (!("serviceWorker" in navigator) || !("PushManager" in window)) return setDevice("unsupported");
    if (Notification.permission === "denied") return setDevice("blocked");
    navigator.serviceWorker.ready.then(async (reg) => setDevice((await reg.pushManager.getSubscription()) ? "on" : "off"));
  }, []);

  const save = (next: typeof p) => {
    setP(next);
    start(async () => {
      const r = await saveNotificationPrefs(next);
      setMsg(r.error ?? "Saved.");
    });
  };

  const enableDevice = async () => {
    setMsg(null);
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") return setDevice(perm === "denied" ? "blocked" : "off");
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(vapidKey!) });
      const r = await savePushSubscription(JSON.parse(JSON.stringify(sub)));
      if (r.error) return setMsg(r.error);
      setDevice("on");
      if (!p.push) save({ ...p, push: true });
      setMsg("Notifications are on for this device.");
    } catch {
      setMsg("This browser couldn't turn on notifications. On iPhone, install the app to your home screen first.");
    }
  };
  const disableDevice = async () => {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    if (sub) {
      await removePushSubscription(sub.endpoint);
      await sub.unsubscribe();
    }
    setDevice("off");
  };

  return (
    <section className="card p-4">
      <h2 className="text-lg font-semibold">Notifications</h2>
      <p className="text-xs text-gray-500">Test marks, missed lessons, fees due and subscription reminders.</p>
      <div className="mt-2 divide-y divide-gray-100">
        <Toggle label="WhatsApp" on={p.whatsapp} disabled={!phone || !whatsappReady || pending}
          hint={!whatsappReady ? "Coming soon: the school is setting up WhatsApp." : phone ? `To ${phone}. You can switch this off at any time.` : "Add your cellphone number to your profile first."}
          onChange={(v) => save({ ...p, whatsapp: v })} />
        <Toggle label="Email" on={p.email} disabled={pending} hint="Sent to the email address on your profile."
          onChange={(v) => save({ ...p, email: v })} />
        <div className="py-3">
          <Toggle label="Phone notifications" on={p.push} disabled={pending || !vapidKey}
            hint={!vapidKey ? "Coming soon." : "Pop-up alerts on devices where you allow them."}
            onChange={(v) => save({ ...p, push: v })} />
          {vapidKey && p.push && (
            <div className="flex flex-wrap items-center gap-2 text-sm">
              {device === "on" && (
                <>
                  <span className="text-emerald-700">✓ On for this device</span>
                  <button type="button" className="rounded-full border px-3 py-1 text-xs" onClick={() => start(async () => setMsg((await sendTestNotification()).error ?? "Sent! Check your notifications."))}>Send a test</button>
                  <button type="button" className="rounded-full px-3 py-1 text-xs text-gray-500" onClick={disableDevice}>Turn off here</button>
                </>
              )}
              {device === "off" && (
                <button type="button" onClick={enableDevice} className="rounded-full bg-indigo-600 px-4 py-1.5 text-xs font-semibold text-white">
                  Turn on for this device
                </button>
              )}
              {device === "blocked" && <span className="text-xs text-amber-700">Notifications are blocked in this browser&apos;s settings.</span>}
              {device === "unsupported" && <span className="text-xs text-gray-500">This browser can&apos;t show notifications. On iPhone, install the app first.</span>}
            </div>
          )}
        </div>
        <Toggle label="Save data" on={low} disabled={pending}
          hint="Videos only load when you tap them, and lists skip pictures. For this device."
          onChange={(v) => { setLow(v); start(async () => { await setLowData(v); setMsg("Saved."); }); }} />
      </div>
      {msg && <p className="mt-2 text-xs text-gray-600" role="status">{msg}</p>}
    </section>
  );
};

export default NotificationSettings;
