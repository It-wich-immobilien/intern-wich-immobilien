// Traffic light for a target (Niclas, 09.12.2026): green from the target, yellow from three quarters of it, otherwise red;
// grey = no data. hoch = higher is better (e.g. mandates), otherwise lower is better (costs): green up to the target,
// yellow up to gelbBis (e.g. 375 € / 500 €; without gelbBis: target ÷ 0.75), red above.
// Used by the KPI overview (ZieleUeberblick) and by "Heute" (Die Lage).
export type Ampel = "gruen" | "gelb" | "rot" | "grau";

export function ampel(ist: number | null, ziel: number, hoch: boolean, gelbBis?: number | null): Ampel {
  if (ist == null || !Number.isFinite(ist)) return "grau";
  return hoch ? (ist >= ziel ? "gruen" : ist >= ziel * 0.75 ? "gelb" : "rot") : ist <= ziel ? "gruen" : ist <= (gelbBis ?? ziel / 0.75) ? "gelb" : "rot";
}

export const AMPEL_BAR: Record<Ampel, string> = { gruen: "bg-green-600", gelb: "bg-amber-400", rot: "bg-red-500", grau: "bg-neutral-300" };
export const AMPEL_BADGE: Record<Ampel, string> = {
  gruen: "bg-green-100 text-green-800 dark:bg-green-950/50 dark:text-green-300",
  gelb: "bg-amber-100 text-amber-900 dark:bg-amber-950/50 dark:text-amber-200",
  rot: "bg-red-100 text-red-800 dark:bg-red-950/50 dark:text-red-300",
  grau: "bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-400",
};

// Niclas 09.12.2026: green from the target, yellow between minimum and target, red below the minimum.
// Costs (lower is better): green up to the target, yellow up to gelbBis (500 €), red above.
export function ampelZiel(ist: number | null, minimum: number, ziel: number, hoch: boolean, gelbBis?: number | null): Ampel {
  if (ist == null || !Number.isFinite(ist)) return "grau";
  if (hoch) return ist >= ziel ? "gruen" : ist >= minimum ? "gelb" : "rot";
  return ist <= ziel ? "gruen" : ist <= (gelbBis ?? minimum) ? "gelb" : "rot";
}
