"use client";
// On/off switch (WICH-29, animation 1 "toggle squash"): the knob stretches while it slides and snaps back round.
// Submit button of the surrounding form: it flips at once, the server action does the real change.
import { useState } from "react";

export function ToggleSwitch({ on, label }: { on: boolean; label: string }) {
  const [state, setState] = useState(on);
  const [moving, setMoving] = useState(false);
  return (
    <button
      type="submit"
      role="switch"
      aria-checked={state}
      aria-label={label}
      title={label}
      className={`mo-switch${state ? " on" : ""}${moving ? " moving" : ""}`}
      onClick={() => { setMoving(true); setState((v) => !v); setTimeout(() => setMoving(false), 160); }}
    >
      <i aria-hidden />
    </button>
  );
}
