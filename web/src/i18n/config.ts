// Language settings shared by server and browser code.
// No server-only imports here, so client components can use it too.

export const LOCALES = ["de", "en"] as const;
export type Locale = (typeof LOCALES)[number];

export const DEFAULT_LOCALE: Locale = "de"; // German is the working language
export const LOCALE_COOKIE = "lang"; // cookie that remembers the user's choice

// The shape of all texts (taken from de.json). Type only – no file is bundled.
export type Messages = typeof import("./messages/de.json");
