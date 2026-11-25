// Colours of "Meine Notizen" (sticky notes). rot = wichtig – such notes are shown first.
export const NOTE_COLORS = ["gelb", "gruen", "blau", "rosa", "rot"] as const;
export type NoteColor = (typeof NOTE_COLORS)[number];

// note background + coloured bar on the left + the dot in the colour picker (dark mode: see globals.css)
export const NOTE_STYLE: Record<NoteColor, { note: string; dot: string }> = {
  gelb: { note: "bg-amber-50 border-l-amber-400", dot: "bg-amber-400" },
  gruen: { note: "bg-green-50 border-l-green-500", dot: "bg-green-500" },
  blau: { note: "bg-blue-50 border-l-blue-500", dot: "bg-blue-500" },
  rosa: { note: "bg-pink-50 border-l-pink-400", dot: "bg-pink-400" },
  rot: { note: "bg-red-50 border-l-red-600", dot: "bg-red-600" },
};
