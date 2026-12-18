// WICH-24 (Caleb 11.12.2026): read one email from onOffice – live, read only, nothing stored.
// Only your own emails (onOffice user in your profile); admins may open every email. Every look is logged
// (log_onoffice_view: "maklerbuch_eintrag" for the property, or "emails" with the entry number when there is none).
// The text is shown as plain text, never as HTML; it never goes to any AI.
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowDownLeft, ArrowLeft, ArrowUpRight, Building2 } from "lucide-react";
import { getMessages } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { getViewer } from "@/lib/shell/viewer";
import { onofficeConfigured } from "@/lib/onoffice/client";
import { onofficeIdOf, onofficeUsers } from "@/lib/onoffice/data";
import { emailEntry, type EmailDetail } from "@/lib/onoffice/emails";
import { Alert } from "@/components/ui/Alert";

export const dynamic = "force-dynamic";

function when(raw: string, locale: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/.exec(raw);
  if (!m) return raw || "–";
  const dateText = locale === "en" ? `${m[3]}/${m[2]}/${m[1]}` : `${m[3]}.${m[2]}.${m[1]}`;
  return m[4] ? `${dateText}, ${m[4]}:${m[5]}` : dateText;
}

export default async function EmailPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ e?: string; a?: string }> }) {
  const { t, locale } = await getMessages();
  const te = t.emails;
  const viewer = await getViewer();
  if (!viewer) redirect("/anmelden");
  const { id } = await params;
  const sp = await searchParams;
  if (!/^\d{1,12}$/.test(id)) redirect("/emails");
  const estate = /^\d{1,10}$/.test(sp.e ?? "") ? Number(sp.e) : null;
  const address = /^\d{1,10}$/.test(sp.a ?? "") ? Number(sp.a) : null;

  const back = (
    <Link href="/emails" className="inline-flex items-center gap-1 text-sm text-neutral-600 hover:underline">
      <ArrowLeft className="h-4 w-4" aria-hidden /> {te.title}
    </Link>
  );
  if (!onofficeConfigured()) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        {back}
        <p className="card p-4 text-sm text-neutral-600">{te.notConnected}</p>
      </div>
    );
  }

  let mail: EmailDetail | null = null;
  let failed = false;
  try {
    mail = await emailEntry(id, estate, address);
  } catch (err) {
    console.error("[E-Mail] onOffice:", err instanceof Error ? err.message : err);
    failed = true;
  }

  // only your own emails, unless you are an admin (and not "viewing as" someone)
  const ownId = await onofficeIdOf(viewer.id);
  const allowed = !!mail && ((viewer.isAdmin && !viewer.actingAs) || (!!ownId && mail.userId === ownId));
  if (mail && !allowed) mail = null;

  if (mail) {
    const supabase = await createClient();
    const firstEstate = mail.estateIds[0];
    const { error } = firstEstate
      ? await supabase.rpc("log_onoffice_view", { p_what: "maklerbuch_eintrag", p_estate: String(firstEstate), p_detail: id })
      : await supabase.rpc("log_onoffice_view", { p_what: "emails", p_estate: "0", p_detail: id });
    if (error) console.error("[E-Mail] Protokoll:", error.message);
  }

  if (!mail) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        {back}
        {failed ? <Alert kind="error">{te.loadError}</Alert> : <p className="card p-4 text-sm text-neutral-600">{te.notFound}</p>}
      </div>
    );
  }

  const m = mail; // non-null from here (closures below don't see the narrowing of a "let")
  const users = await onofficeUsers();
  const userName = users.find((u) => String(u.id) === m.userId);
  const supabase = await createClient();
  const { data: estates } = m.estateIds.length
    ? await supabase.from("onoffice_estates").select("id, objektnr, title").in("id", m.estateIds.map(String))
    : { data: [] as { id: string; objektnr: string | null; title: string | null }[] };

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      {back}
      <article className="card space-y-4 p-5">
        <header className="space-y-1">
          <p className="flex items-center gap-2 text-xs font-medium text-neutral-500">
            {m.direction === "in" ? <ArrowDownLeft className="h-4 w-4 text-green-700" aria-hidden /> : <ArrowUpRight className="h-4 w-4 text-brand" aria-hidden />}
            {m.direction === "in" ? te.incoming : m.direction === "out" ? te.outgoing : ""} · {when(m.date, locale)} ·{" "}
            {userName?.name ?? userName?.username ?? (m.userId ? `#${m.userId}` : "–")}
          </p>
          <h1 className="text-xl font-bold">{m.people.length ? m.people.map((p) => p.name).join(", ") : te.noContact}</h1>
          {m.people.some((p) => p.email) && (
            <p className="text-sm text-neutral-600">{m.people.map((p) => p.email).filter(Boolean).join(", ")}</p>
          )}
          {(estates ?? []).map((e: { id: string; objektnr: string | null; title: string | null }) => (
            <Link key={e.id} href={`/objekte/${e.id}?tab=log&eintrag=${id}`} className="mr-3 inline-flex items-center gap-1 text-sm text-brand hover:underline">
              <Building2 className="h-3.5 w-3.5" aria-hidden /> {e.title || e.objektnr || `#${e.id}`}
            </Link>
          ))}
          {m.note && <p className="text-sm text-neutral-700">{m.note}</p>}
        </header>
        {m.mail ? (
          <div className="whitespace-pre-wrap break-words border-t border-neutral-200 pt-4 text-sm leading-relaxed dark:border-neutral-800">{m.mail}</div>
        ) : (
          <p className="border-t border-neutral-200 pt-4 text-sm text-neutral-500 dark:border-neutral-800">{te.noText}</p>
        )}
      </article>
      <p className="text-xs text-neutral-500">{te.detailNote}</p>
    </div>
  );
}
