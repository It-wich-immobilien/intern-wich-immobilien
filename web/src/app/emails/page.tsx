// WICH-24 (Caleb 11.12.2026, Niclas agreed): "E-Mails" – the email activities from onOffice, read live, read only.
// Everyone sees the emails of their own onOffice user (like in onOffice); admins can pick a person or see all.
// Nothing is stored in our database; opening the list is logged (log_onoffice_view "emails", 0092), opening one
// email goes to the property page (Maklerbuch entry) and is logged there. Never sent to AI. Sending comes later.
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowDownLeft, ArrowUpRight, Building2, ChevronRight, Mail } from "lucide-react";
import { getMessages } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { getViewer } from "@/lib/shell/viewer";
import { onofficeConfigured } from "@/lib/onoffice/client";
import { onofficeIdOf, onofficeUsers } from "@/lib/onoffice/data";
import { EMAIL_PAGE_SIZE, emailPage, type EmailDirection } from "@/lib/onoffice/emails";
import { Alert } from "@/components/ui/Alert";

export const dynamic = "force-dynamic";

// "2026-12-11 10:15:00" (Berlin time from onOffice) → "11.12.2026, 10:15" without converting time zones
function when(raw: string, locale: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/.exec(raw);
  if (!m) return raw || "–";
  const dateText = locale === "en" ? `${m[3]}/${m[2]}/${m[1]}` : `${m[3]}.${m[2]}.${m[1]}`;
  return m[4] ? `${dateText}, ${m[4]}:${m[5]}` : dateText;
}

export default async function EmailsPage({ searchParams }: { searchParams: Promise<{ person?: string; direction?: string; page?: string }> }) {
  const { t, locale } = await getMessages();
  const te = t.emails;
  const viewer = await getViewer();
  if (!viewer) redirect("/anmelden");
  const sp = await searchParams;

  const header = (
    <header className="space-y-1">
      <h1 className="flex items-center gap-2 text-2xl font-bold">
        <Mail className="h-6 w-6 text-brand" aria-hidden /> {te.title}
      </h1>
      <p className="text-sm text-neutral-600">{te.intro}</p>
    </header>
  );

  if (!onofficeConfigured()) {
    return (
      <div className="mx-auto max-w-5xl space-y-6">
        {header}
        <p className="card p-4 text-sm text-neutral-600">{te.notConnected}</p>
      </div>
    );
  }

  // whose emails: your own onOffice user; admins (not while "viewing as" someone) may pick a person or "all"
  const ownId = await onofficeIdOf(viewer.id);
  const canPick = viewer.isAdmin && !viewer.actingAs;
  const users = await onofficeUsers();
  const known = new Set(users.map((u) => String(u.id)));
  let person: string | null;
  if (canPick) {
    person = sp.person === "all" ? null : sp.person && known.has(sp.person) ? sp.person : ownId;
  } else {
    person = ownId;
  }
  if (!canPick && !ownId) {
    return (
      <div className="mx-auto max-w-5xl space-y-6">
        {header}
        <p className="card p-4 text-sm text-neutral-600">{te.noOnofficeUser}</p>
      </div>
    );
  }
  const direction: EmailDirection | null = sp.direction === "in" || sp.direction === "out" ? sp.direction : null;
  const page = Math.max(1, Math.min(Number.parseInt(sp.page ?? "1", 10) || 1, 200));

  const href = (change: { person?: string | null; direction?: EmailDirection | null; page?: number }) => {
    const x = { person: canPick ? (person ?? "all") : null, direction, page: 1, ...change };
    const q = new URLSearchParams();
    if (canPick && x.person) q.set("person", x.person);
    if (x.direction) q.set("direction", x.direction);
    if (x.page > 1) q.set("page", String(x.page));
    const s = q.toString();
    return s ? `/emails?${s}` : "/emails";
  };

  let result: Awaited<ReturnType<typeof emailPage>> | null = null;
  let failed = false;
  try {
    result = await emailPage({ userId: person, direction, page });
  } catch (err) {
    console.error("[E-Mails] onOffice:", err instanceof Error ? err.message : err);
    failed = true;
  }

  const supabase = await createClient();
  // access log: who looked at whose email list (no customer data in the log)
  if (result) {
    const { error } = await supabase.rpc("log_onoffice_view", { p_what: "emails", p_estate: "0", p_detail: person && /^\d{1,12}$/.test(person) ? person : null });
    if (error) console.error("[E-Mails] Protokoll:", error.message);
  }

  const estateIds = [...new Set((result?.rows ?? []).flatMap((r) => r.estateIds).map(String))];
  const { data: estates } = estateIds.length
    ? await supabase.from("onoffice_estates").select("id, objektnr, title").in("id", estateIds)
    : { data: [] as { id: string; objektnr: string | null; title: string | null }[] };
  const estateName = new Map((estates ?? []).map((e: { id: string; objektnr: string | null; title: string | null }) => [String(e.id), e.title || e.objektnr || `#${e.id}`]));
  const userName = new Map(users.map((u) => [String(u.id), u.name ?? u.username ?? String(u.id)]));
  const pages = result ? Math.max(1, Math.ceil(result.total / EMAIL_PAGE_SIZE)) : 1;
  const chip = (active: boolean) =>
    `rounded-md border px-3 py-1 text-sm ${active ? "border-brand bg-brand/10 font-medium text-brand" : "border-neutral-300 hover:bg-neutral-100 dark:border-neutral-700"}`;

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      {header}

      <div className="flex flex-wrap items-end gap-3">
        {canPick && (
          <form method="get" action="/emails" className="flex items-end gap-2">
            {direction && <input type="hidden" name="direction" value={direction} />}
            <label className="space-y-1 text-xs text-neutral-600">
              {te.person}
              <select name="person" defaultValue={person ?? "all"} className="field block">
                <option value="all">{te.everyone}</option>
                {users.map((u) => (
                  <option key={u.id} value={String(u.id)}>
                    {u.name ?? u.username ?? u.id}
                  </option>
                ))}
              </select>
            </label>
            <button type="submit" className="btn btn-secondary">{te.show}</button>
          </form>
        )}
        <nav className="flex flex-wrap gap-2" aria-label={te.directionLabel}>
          <Link href={href({ direction: null })} className={chip(!direction)}>{te.both}</Link>
          <Link href={href({ direction: "in" })} className={chip(direction === "in")}>
            <ArrowDownLeft className="mr-1 inline h-3.5 w-3.5 align-[-2px]" aria-hidden /> {te.incoming}
          </Link>
          <Link href={href({ direction: "out" })} className={chip(direction === "out")}>
            <ArrowUpRight className="mr-1 inline h-3.5 w-3.5 align-[-2px]" aria-hidden /> {te.outgoing}
          </Link>
        </nav>
      </div>

      {failed && <Alert kind="error">{te.loadError}</Alert>}

      {result && (
        <>
          <p className="text-sm font-medium">{te.count.replace("{n}", result.total.toLocaleString(locale === "en" ? "en-GB" : "de-DE"))}</p>
          <ul className="space-y-2">
            {result.rows.map((r) => {
              const estate = r.estateIds[0];
              const q = new URLSearchParams();
              if (estate) q.set("e", String(estate));
              if (r.addressIds[0]) q.set("a", String(r.addressIds[0]));
              return (
                <li key={r.id}>
                  {/* the whole row opens the email (text read live, look logged) */}
                  <Link href={`/emails/${r.id}${q.toString() ? `?${q.toString()}` : ""}`} className="card flex items-start gap-3 p-3 hover:border-brand/40 hover:bg-brand/5">
                    <span
                      className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${r.direction === "in" ? "bg-green-50 text-green-700" : "bg-brand/10 text-brand"}`}
                      title={r.direction === "in" ? te.incoming : r.direction === "out" ? te.outgoing : ""}
                    >
                      {r.direction === "in" ? <ArrowDownLeft className="h-4 w-4" aria-label={te.incoming} /> : <ArrowUpRight className="h-4 w-4" aria-label={te.outgoing} />}
                    </span>
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <p className="font-medium">
                        {r.people.length ? r.people.map((p) => p.name).join(", ") : te.noContact}
                        {r.people[0]?.email && <span className="ml-2 text-xs font-normal text-neutral-500">{r.people[0].email}</span>}
                      </p>
                      <p className="text-xs text-neutral-500">
                        {when(r.date, locale)} · {userName.get(r.userId) ?? (r.userId ? `#${r.userId}` : "–")}
                        {estate && (
                          <>
                            {" · "}
                            <Building2 className="inline h-3 w-3 align-[-1px]" aria-hidden /> {estateName.get(String(estate)) ?? `#${estate}`}
                            {r.estateIds.length > 1 && ` +${r.estateIds.length - 1}`}
                          </>
                        )}
                      </p>
                    </div>
                    <span className="inline-flex shrink-0 items-center gap-1 self-center text-sm text-brand">
                      {te.open} <ChevronRight className="h-4 w-4" aria-hidden />
                    </span>
                  </Link>
                </li>
              );
            })}
            {result.rows.length === 0 && <li className="card p-4 text-sm text-neutral-600">{te.none}</li>}
          </ul>
          {pages > 1 && (
            <nav className="flex items-center justify-between text-sm" aria-label={te.pages}>
              {page > 1 ? <Link href={href({ page: page - 1 })} className="btn btn-secondary">{te.prev}</Link> : <span />}
              <span className="text-neutral-500">{te.page.replace("{n}", String(page)).replace("{m}", String(pages))}</span>
              {page < pages ? <Link href={href({ page: page + 1 })} className="btn btn-secondary">{te.next}</Link> : <span />}
            </nav>
          )}
          <p className="text-xs text-neutral-500">{te.note}</p>
        </>
      )}
    </div>
  );
}
