// Reads the chosen language (from the cookie) and returns the matching texts.
// Server-only: uses next/headers.
import { cookies } from "next/headers";
import { DEFAULT_LOCALE, LOCALES, LOCALE_COOKIE, type Locale } from "./config";
import de from "./messages/de.json";
import en from "./messages/en.json";

export type Messages = typeof de;

// Typed so that en.json MUST contain every key that de.json has.
// A missing English text becomes a build error instead of a blank button.
const dictionaries: Record<Locale, Messages> = { de, en };

export async function getLocale(): Promise<Locale> {
  const value = (await cookies()).get(LOCALE_COOKIE)?.value;
  return LOCALES.includes(value as Locale) ? (value as Locale) : DEFAULT_LOCALE;
}

export async function getMessages(): Promise<{ locale: Locale; t: Messages }> {
  const locale = await getLocale();
  return { locale, t: dictionaries[locale] };
}
