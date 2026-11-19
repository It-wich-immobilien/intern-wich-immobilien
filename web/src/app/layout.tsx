// The frame around every page: header with app name, navigation (when logged in) and language switch.
import type { Metadata, Viewport } from "next";
import Link from "next/link";
import "./globals.css";
import { getMessages } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { ChatWidget } from "@/components/chat/ChatWidget";
import { voiceLanguages } from "@/lib/ai/openrouter";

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

  // Unread notifications (🔔) and admin link
  let unread = 0;
  let isAdmin = false;
  if (loggedIn) {
    const { data: admin } = await supabase.rpc("is_admin");
    isAdmin = admin === true;
    const { count } = await supabase
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .is("read_at", null);
    unread = count ?? 0;
  }

  return (
    <html lang={locale}>
      <body className="min-h-screen bg-neutral-50 text-neutral-900 antialiased md:pr-[var(--chat-side,0px)]">
        <header className="border-b border-neutral-200 bg-white">
          <div className="flex w-full items-center justify-between gap-6 px-6 py-4">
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
                  {isAdmin && (
                    <Link href="/admin" className="hover:text-neutral-900">
                      {t.nav.admin}
                    </Link>
                  )}
                </nav>
              )}
            </div>
            <div className="flex items-center gap-4">
              {loggedIn && (
                <Link
                  href="/benachrichtigungen"
                  aria-label={`${t.nav.notifications}${unread ? ` (${unread})` : ""}`}
                  title={t.nav.notifications}
                  className="relative rounded-md p-1.5 text-lg leading-none hover:bg-neutral-100"
                >
                  <span aria-hidden>🔔</span>
                  {unread > 0 && (
                    <span className="absolute -right-1 -top-1 min-w-5 rounded-full bg-red-600 px-1.5 py-0.5 text-center text-[10px] font-semibold leading-none text-white">
                      {unread > 99 ? "99+" : unread}
                    </span>
                  )}
                </Link>
              )}
              <LanguageSwitcher current={locale} label={t.language.label} />
            </div>
          </div>
        </header>
        <main className="w-full px-6 py-8">{children}</main>
        {/* KI-Chat: stays open while moving through the app */}
        {loggedIn && <ChatWidget t={t.chat} locale={locale} voiceLanguages={voiceLanguages()} />}
      </body>
    </html>
  );
}
