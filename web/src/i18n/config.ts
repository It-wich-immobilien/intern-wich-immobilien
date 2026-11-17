// Language settings shared by server and browser code.
// No server-only imports here, so the language switcher can use it too.

export const LOCALES = ["de", "en"] as const;
export type Locale = (typeof LOCALES)[number];

export const DEFAULT_LOCALE: Locale = "de"; // German is the working language
export const LOCALE_COOKIE = "lang"; // cookie that remembers the user's choice
