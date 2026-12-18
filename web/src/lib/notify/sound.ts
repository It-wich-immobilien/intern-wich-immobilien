// Notification sound (WICH-16.4, Caleb 03.12.2026): a short two-note chime when a new notification arrives.
// The tone is generated in the browser (Web Audio API), so there is no sound file to ship or license.
// On/off is stored per browser (localStorage "wich-sound"); default is on. Changing it fires the
// "wich-sound" window event, so every toggle on the page shows the same state.
// Browsers only allow sound after the person has clicked or typed on the page once – before that the chime
// is silently skipped (the pop-up still appears).
"use client";

const KEY = "wich-sound";
let ctx: AudioContext | null = null;

export function soundEnabled(): boolean {
  try {
    return localStorage.getItem(KEY) !== "off";
  } catch {
    return true; // storage blocked (private mode): keep the default
  }
}

export function setSoundEnabled(on: boolean) {
  try {
    localStorage.setItem(KEY, on ? "on" : "off");
  } catch {
    /* storage blocked – the setting only lasts for this page */
  }
  window.dispatchEvent(new CustomEvent("wich-sound", { detail: on }));
  if (on) playChime(); // short preview, so you hear what you switched on
}

// Create the audio context on the first click/key press (browser rule), then keep it.
export function unlockAudio() {
  const unlock = () => {
    try {
      ctx ??= new AudioContext();
      if (ctx.state === "suspended") void ctx.resume();
    } catch {
      /* no Web Audio – stay silent */
    }
  };
  // not "once": a tab that was in the background may be suspended again; the next click wakes it up
  window.addEventListener("pointerdown", unlock);
  window.addEventListener("keydown", unlock);
  return () => {
    window.removeEventListener("pointerdown", unlock);
    window.removeEventListener("keydown", unlock);
  };
}

export function playChime() {
  if (!soundEnabled() || !ctx) return; // no click on the page yet → browser does not allow sound
  if (ctx.state === "suspended") {
    void ctx.resume().then(() => {
      if (ctx) notes(ctx);
    });
    return;
  }
  notes(ctx);
}

function notes(ctx: AudioContext) {
  const now = ctx.currentTime;
  // two soft notes (E5 → A5), each fading out
  [
    [659.25, 0],
    [880, 0.14],
  ].forEach(([freq, start]) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, now + start);
    gain.gain.exponentialRampToValueAtTime(0.18, now + start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + start + 0.45);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now + start);
    osc.stop(now + start + 0.5);
  });
}
