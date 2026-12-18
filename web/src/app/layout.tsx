// The frame around every page.
// Logged in: side menu (different per role) + top bar (🔔, light/dark, language, name, sign out).
// Not logged in (sign-in pages): only a slim top bar.
import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import "./globals.css";
import { getMessages } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { NotificationToasts } from "@/components/shell/NotificationToasts";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { ChatWidget } from "@/components/chat/ChatWidget";
import { voiceLanguages } from "@/lib/ai/openrouter";
import { getViewer, OfflineError, type Viewer } from "@/lib/shell/viewer";
import { OfflineBar, RememberViewer } from "@/components/shell/OfflineBar";
import { menuFor } from "@/lib/shell/nav";
import { Sidebar, MenuButton } from "@/components/shell/Sidebar";
import { AppBadge } from "@/components/shell/AppBadge";
import { inboxCount } from "@/lib/questions/inbox-count";
import { BackButton } from "@/components/shell/BackButton";
import { ThemeToggle, THEME_COOKIE } from "@/components/shell/ThemeToggle";
import { ViewAsBanner } from "@/components/shell/ViewAsBanner";
import { StickyTop } from "@/components/shell/StickyTop";
import { BrandLogo } from "@/components/shell/BrandLogo";
import { signOut } from "@/lib/auth/actions";
import { Bell, FlaskConical } from "lucide-react";
import { isTestStage } from "@/lib/stage";

// Phones: correct width and zoom; the on-screen keyboard resizes the page (needed by the editor).
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  interactiveWidget: "resizes-content",
};

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getMessages();
  // "notranslate": the phone's Chrome translated the app on its own ("Wich Intern" → "What internal").
  // The app has its own DE | EN switch, so browser translation is switched off.
  // Testversion (wich-dev): „TEST ·“ vor dem Titel, damit der Tab nie mit live verwechselt wird
  return { title: `${isTestStage() ? "TEST · " : ""}${t.app.name}`, description: t.app.tagline, other: { google: "notranslate" } };
}

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const { locale, t } = await getMessages();
  const jar = await cookies();
  const theme = jar.get(THEME_COOKIE)?.value === "dark" ? "dark" : "light";

  // Who is logged in? null = not logged in (or authenticator code missing).
  // Bad internet (Supabase not reachable) is NOT "logged out": then we draw the menu from what this
  // browser remembered and show "Verbindung schwach" – the chat stays available.
  let viewer: Viewer | null = null;
  let offline = false;
  try {
    viewer = await getViewer();
  } catch (e) {
    if (!(e instanceof OfflineError)) throw e;
    offline = true;
    try {
      const hint = JSON.parse(jar.get("viewer_hint")?.value ?? "") as { n: string; r: string[]; a: boolean };
      viewer = {
        realId: "", realName: hint.n, isAdmin: hint.a, id: "", name: hint.n, roles: hint.r,
        viewAdmin: hint.a, actingAs: null, actMode: "preview",
      };
    } catch {
      viewer = { realId: "", realName: "", isAdmin: false, id: "", name: "", roles: [], viewAdmin: false, actingAs: null, actMode: "preview" };
    }
  }

  // Unread notifications (bell) – always those of the logged-in person
  let unread = 0;
  if (viewer && !offline) {
    const supabase = await createClient();
    // due "Meine Notizen" reminders become notifications first (only my own, 0030)
    const { error: notesError } = await supabase.rpc("notes_deliver_due");
    if (notesError && !/notes_deliver_due/.test(notesError.message)) console.warn("[notizen]", notesError.message);
    const { count } = await supabase
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .is("read_at", null);
    unread = count ?? 0;
  }

  // "Bei mir": the number next to the entry in the menu and on the app icon (Niclas 18.12.)
  let inbox = 0;
  let myInbox = 0;
  if (viewer && !offline && viewer.id && (viewer.roles.includes("management") || viewer.roles.includes("admin"))) {
    const supabase = await createClient();
    inbox = await inboxCount(supabase, viewer.id);
    // the app icon belongs to this device, so it shows the logged-in person, also while viewing as someone else
    myInbox = viewer.actingAs ? await inboxCount(supabase, viewer.realId) : inbox;
  }

  const bar = (
    <div className="flex shrink-0 items-center gap-1 md:gap-3">
      {viewer && !offline && <NotificationToasts unread={unread} kinds={t.notifications.kinds} closeLabel={t.notifications.close} openLabel={t.notifications.open} soundOnLabel={t.notifications.soundOn} soundOffLabel={t.notifications.soundOff} />}
      {viewer && (
        <Link
          href="/benachrichtigungen"
          aria-label={`${t.nav.notifications}${unread ? ` (${unread})` : ""}`}
          title={t.nav.notifications}
          className="relative rounded-lg p-2 text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900"
        >
          <Bell className="h-5 w-5" aria-hidden />
          {unread > 0 && (
            <span className="absolute -right-1 -top-1 min-w-5 rounded-full bg-red-600 px-1.5 py-0.5 text-center text-[10px] font-semibold leading-none text-white">
              {unread > 99 ? "99+" : unread}
            </span>
          )}
        </Link>
      )}
      <ThemeToggle initial={theme} labels={{ dark: t.shell.darkMode, light: t.shell.lightMode }} />
      <LanguageSwitcher current={locale} label={t.language.label} />
    </div>
  );

  return (
    <html lang={locale} translate="no" className={theme === "dark" ? "dark" : undefined}>
      <body className="min-h-screen bg-neutral-50 text-neutral-900 antialiased md:pr-[var(--chat-side,0px)]">
        {isTestStage() && (
          // Testversion: immer sichtbar, auch vor der Anmeldung
          <div role="note" className="flex items-center justify-center gap-2 bg-amber-300 px-3 py-1 text-center text-xs font-semibold text-amber-950">
            <FlaskConical className="h-3.5 w-3.5 shrink-0" aria-hidden /> {t.shell.testStage}
          </div>
        )}
        {viewer ? (
          <div className="flex min-h-screen">
            {!offline && <AppBadge count={myInbox} />}
            <Sidebar
              items={menuFor(viewer.roles, viewer.viewAdmin)}
              counts={{ inbox }}
              labels={t.shell.nav}
              footer={
                <div className="space-y-2 px-2 text-sm">
                  <p className="truncate font-medium" title={viewer.realName}>
                    {viewer.realName}
                  </p>
                  <form action={signOut}>
                    <button type="submit" className="text-neutral-500 hover:text-neutral-900 hover:underline">
                      {t.dashboard.logout}
                    </button>
                  </form>
                </div>
              }
            />
            <div className="flex min-w-0 flex-1 flex-col">
              {!offline && !viewer.actingAs && (
                <RememberViewer value={JSON.stringify({ n: viewer.realName, r: viewer.roles, a: viewer.isAdmin })} />
              )}
              {/* WICH-22.2: banners and top bar stay at the top while scrolling */}
              <StickyTop>
                {offline && <OfflineBar t={t.shell.offline} />}
                {viewer.actingAs && (
                  <ViewAsBanner name={viewer.actingAs.name} isTest={viewer.actingAs.isTest} isPlaceholder={viewer.actingAs.isPlaceholder} mode={viewer.actMode} t={t.shell.viewAs} />
                )}
                <header className="flex items-center justify-between gap-2 border-b border-neutral-200 bg-white px-3 py-2.5 md:gap-4 md:px-8">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <MenuButton label={t.shell.menu} />
                    <BackButton label={t.shell.back} />
                    <Link href="/" className="md:hidden" aria-label={t.app.name}>
                      <BrandLogo variant="symbol" />
                    </Link>
                  </div>
                  {bar}
                </header>
              </StickyTop>
              <main className="w-full flex-1 px-4 py-6 md:px-8 md:py-8">{children}</main>
            </div>
          </div>
        ) : (
          <>
            <header className="border-b border-neutral-200 bg-white">
              <div className="flex w-full items-center justify-between gap-3 px-4 py-3 md:gap-6 md:px-6 md:py-4">
                <Link href="/" aria-label={t.app.name}>
                  <BrandLogo />
                </Link>
                {bar}
              </div>
            </header>
            <main className="w-full px-4 py-6 md:px-6 md:py-8">{children}</main>
          </>
        )}
        {/* KI-Chat: stays open while moving through the app */}
        {viewer && (
          <ChatWidget
            t={t.chat}
            tt={{ files: t.tickets.files, fileErrors: t.tickets.fileErrors, errors: t.tickets.errors, statuses: t.tickets.statuses, priorities: t.tickets.priorities, categories: t.tickets.categories, severities: t.tickets.bug.severities }}
            locale={locale}
            voiceLanguages={voiceLanguages()}
          />
        )}
      </body>
    </html>
  );
}
