// The frame around every page: header with app name, navigation (when logged in) and language switch.
import type { Metadata, Viewport } from "next";
import Link from "next/link";
import "./globals.css";
import { getMessages } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";

// Phones: correct width and zoom; the on-screen keyboard resizes the page (needed by the editor).
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  interactiveWidget: "resizes-content",
};

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getMessages();
  return { title: t.app.name, description: t.app.tagline };
}

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const { locale, t } = await getMessages();

  // Show the navigation only to logged-in people (the gatekeeper protects the pages anyway).
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const loggedIn = data?.claims?.aal === "aal2";

  return (
    <html lang={locale}>
      <body className="min-h-screen bg-neutral-50 text-neutral-900 antialiased">
        <header className="border-b border-neutral-200 bg-white">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-6 px-6 py-4">
            <div className="flex items-center gap-8">
              <Link href="/" className="text-lg font-semibold">
                {t.app.name}
              </Link>
              {loggedIn && (
                <nav className="flex gap-5 text-sm font-medium text-neutral-600">
                  <Link href="/" className="hover:text-neutral-900">
                    {t.nav.dashboard}
                  </Link>
                  <Link href="/wiki" className="hover:text-neutral-900">
                    {t.nav.wiki}
                  </Link>
                </nav>
              )}
            </div>
            <LanguageSwitcher current={locale} label={t.language.label} />
          </div>
        </header>
        <main className="mx-auto max-w-7xl px-6 py-10">{children}</main>
      </body>
    </html>
  );
}
