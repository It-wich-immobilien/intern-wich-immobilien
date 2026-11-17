// The frame around every page: <html>, header with app name and language switch.
import type { Metadata } from "next";
import "./globals.css";
import { getMessages } from "@/i18n/server";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getMessages();
  return { title: t.app.name, description: t.app.tagline };
}

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const { locale, t } = await getMessages();

  return (
    <html lang={locale}>
      <body className="min-h-screen bg-neutral-50 text-neutral-900 antialiased">
        <header className="border-b border-neutral-200 bg-white">
          <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
            <span className="text-lg font-semibold">{t.app.name}</span>
            <LanguageSwitcher current={locale} label={t.language.label} />
          </div>
        </header>
        <main className="mx-auto max-w-5xl px-6 py-10">{children}</main>
      </body>
    </html>
  );
}
