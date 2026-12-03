"use client";
// Sound on/off button (WICH-16.4). Shown in the pop-up and on the notifications page.
// The setting is per browser (lib/notify/sound.ts); all buttons on the page stay in sync via the "wich-sound" event.
import { useEffect, useState } from "react";
import { Volume2, VolumeX } from "lucide-react";
import { setSoundEnabled, soundEnabled } from "@/lib/notify/sound";

export function SoundToggle({ onLabel, offLabel, withText = false }: { onLabel: string; offLabel: string; withText?: boolean }) {
  const [on, setOn] = useState(true);
  useEffect(() => {
    setOn(soundEnabled()); // read after mount: localStorage only exists in the browser
    const sync = (e: Event) => setOn((e as CustomEvent<boolean>).detail);
    window.addEventListener("wich-sound", sync);
    return () => window.removeEventListener("wich-sound", sync);
  }, []);
  // label says what a click does
  const label = on ? offLabel : onLabel;
  return (
    <button
      type="button"
      onClick={() => setSoundEnabled(!on)}
      aria-pressed={on}
      aria-label={label}
      title={label}
      className={
        withText
          ? "btn btn-secondary inline-flex items-center gap-2 py-1.5 text-sm"
          : "shrink-0 rounded p-1.5 text-neutral-400 hover:text-neutral-700"
      }
    >
      {on ? <Volume2 className="h-5 w-5" aria-hidden /> : <VolumeX className="h-5 w-5" aria-hidden />}
      {withText && <span>{label}</span>}
    </button>
  );
}
