"use client";
// "Meldungen aufs Handy" (WICH-26.1): registers this phone/browser for Web Push.
// iPhone: only works in the app added to the home screen (iOS 16.4+), and the first tap must come from the person.
import { useEffect, useState } from "react";
import { Bell, BellOff, Loader2, Send, Smartphone } from "lucide-react";
import { pushPublicKey, removePushDevice, savePushDevice, sendTestPush } from "@/lib/questions/actions";

type T = {
  title: string; on: string; off: string; enable: string; disable: string; test: string; testSent: string; testFailed: string;
  noDevice: string; iphoneHint: string; unsupported: string; denied: string; noKeys: string; failed: string;
};
type State = "checking" | "unsupported" | "iphone" | "denied" | "off" | "on" | "busy" | "nokeys";

function keyBytes(b64: string) {
  const s = atob(b64.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((b64.length + 3) % 4));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
}
function deviceLabel() {
  const ua = navigator.userAgent;
  if (/iPhone/.test(ua)) return "iPhone";
  if (/iPad|Macintosh/.test(ua) && navigator.maxTouchPoints > 1) return "iPad";
  if (/Android/.test(ua)) return "Android";
  if (/Windows/.test(ua)) return "Windows";
  if (/Mac/.test(ua)) return "Mac";
  return "Browser";
}
async function save(sub: PushSubscription) {
  const j = sub.toJSON();
  return savePushDevice({ endpoint: sub.endpoint, p256dh: j.keys?.p256dh ?? "", auth: j.keys?.auth ?? "", label: deviceLabel() });
}

// quiet: only shown while this device does not get the messages yet (Niclas E-Mail 7: no box on "Bei mir")
export function PushToggle({ t, quiet = false }: { t: T; quiet?: boolean }) {
  const [state, setState] = useState<State>("checking");
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const ios = /iPhone|iPad/.test(navigator.userAgent);
      const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
        setState(ios && !standalone ? "iphone" : "unsupported");
        return;
      }
      if (Notification.permission === "denied") return setState("denied");
      try {
        const reg = await navigator.serviceWorker.register("/sw.js");
        const sub = await reg.pushManager.getSubscription();
        if (sub && Notification.permission === "granted") {
          await save(sub); // keep the server in sync (e.g. after a new login)
          setState("on");
        } else setState("off");
      } catch {
        setState("unsupported");
      }
    })();
  }, []);

  async function enable() {
    setMsg(null);
    setState("busy");
    try {
      const key = await pushPublicKey();
      if (!key) return setState("nokeys");
      const perm = await Notification.requestPermission();
      if (perm !== "granted") return setState(perm === "denied" ? "denied" : "off");
      const reg = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;
      const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key) }));
      const r = await save(sub);
      setState(r.ok ? "on" : "off");
      if (!r.ok) setMsg(t.failed);
    } catch {
      setState("off");
      setMsg(t.failed);
    }
  }

  async function disable() {
    setMsg(null);
    setState("busy");
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = await reg?.pushManager.getSubscription();
    if (sub) {
      await removePushDevice(sub.endpoint);
      await sub.unsubscribe();
    }
    setState("off");
  }

  async function test() {
    setMsg(null);
    const r = await sendTestPush();
    setMsg(r.ok ? t.testSent : r.reason === "noDevice" ? t.noDevice : t.testFailed);
  }

  if (quiet && (state === "on" || state === "checking" || state === "unsupported")) return null;
  return (
    <div className="card flex flex-wrap items-center justify-between gap-3 p-4">
      <div className="flex min-w-0 items-start gap-3">
        <Smartphone className="mt-0.5 h-5 w-5 shrink-0 text-brand" aria-hidden />
        <div className="min-w-0">
          <p className="font-semibold">{t.title}</p>
          <p className="text-sm text-neutral-600">
            {state === "on" ? t.on : state === "iphone" ? t.iphoneHint : state === "unsupported" ? t.unsupported : state === "denied" ? t.denied : state === "nokeys" ? t.noKeys : t.off}
          </p>
          {msg && <p className="mt-1 text-sm font-medium text-neutral-800" role="status">{msg}</p>}
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {state === "checking" || state === "busy" ? (
          <Loader2 className="h-5 w-5 animate-spin text-neutral-400" aria-hidden />
        ) : state === "on" ? (
          <>
            <button type="button" onClick={test} className="btn btn-secondary px-3 py-2 text-sm">
              <Send className="h-4 w-4" aria-hidden /> {t.test}
            </button>
            <button type="button" onClick={disable} className="btn btn-secondary px-3 py-2 text-sm">
              <BellOff className="h-4 w-4" aria-hidden /> {t.disable}
            </button>
          </>
        ) : state === "off" ? (
          <button type="button" onClick={enable} className="btn btn-primary px-4 py-2.5">
            <Bell className="h-5 w-5" aria-hidden /> {t.enable}
          </button>
        ) : null}
      </div>
    </div>
  );
}
