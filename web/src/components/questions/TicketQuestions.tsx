// "Fragen zu diesem Ticket" on the ticket page (WICH-26.1) in the look of "Bei mir" (management's tickets.css, 16.12.).
// Only a list here: each item opens in "Bei mir", where it is answered. New questions, infos and purchases are written
// with Olivia (KI) under "+ Neu" (the ticket is already chosen). The purchases of the ticket are listed below.
import "@/app/bei-mir/tickets.css";
import Link from "next/link";
import type { Messages } from "@/i18n/config";
import { createClient } from "@/lib/supabase/server";
import type { Viewer } from "@/lib/shell/viewer";
import { Q_SELECT, type Purchase, type Question } from "./types";

export async function TicketQuestions({
  ticketId, ticketKey, viewer, t, locale, notice, error,
}: { ticketId: string; ticketKey: string; viewer: Viewer; t: Messages["questions"]; locale: string; notice?: string | null; error?: string }) {
  const partner = viewer.viewAdmin || viewer.roles.includes("management");
  const supabase = await createClient();
  const [{ data }, { data: buys }] = await Promise.all([
    supabase.from("ticket_questions").select(Q_SELECT).eq("ticket_id", ticketId).order("created_at"),
    partner ? supabase.from("it_purchases").select("*").eq("ticket_id", ticketId).order("created_at") : Promise.resolve({ data: [] }),
  ]);
  const list = (data ?? []) as unknown as Question[];
  const purchases = (buys ?? []) as Purchase[];
  if (!partner && list.length === 0) return null;
  const tb = t.ticketBox;
  const tv = t.v2;
  const me = viewer.id;
  const fmt = (d: string) =>
    new Date(d).toLocaleString(locale === "de" ? "de-DE" : "en-GB", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Berlin" });
  const eur = (n: number) => `${Number(n).toLocaleString("de-DE", { minimumFractionDigits: 0, maximumFractionDigits: 2 })} €`;
  const errorText = error ? (t.errors as Record<string, string>)[error] : null;

  // same signs and colours as in "Bei mir"
  const withMoney = new Set(list.filter((q) => (Array.isArray(q.purchase) ? q.purchase.length > 0 : Boolean(q.purchase))).map((q) => q.id));
  const look = (q: Question): { z: string; icon: string; label: string } => {
    const money = withMoney.has(q.id) || Boolean(q.source_question && withMoney.has(q.source_question) && q.kind === "info");
    if (q.status === "rueckgaengig") return { z: "z-eilig", icon: "↺", label: tv.kindUndo };
    if (q.status === "rueckfrage") return { z: "z-rueck", icon: "↩", label: tv.kindFollowup };
    if (q.kind === "info") return money ? { z: "z-geld", icon: "€", label: tv.kindMoneyInfo } : { z: "z-info", icon: "i", label: tv.kindInfo };
    if (q.status === "beantwortet" || q.status === "erledigt")
      return { z: "z-ansehen", icon: money ? "€" : "✓", label: money ? tv.kindMoneyAnswer : tv.kindAnswer };
    if (money) return { z: "z-geld", icon: "€", label: tv.kindMoneyQuestion };
    if (q.kind === "regel") return { z: "z-regel", icon: "§", label: tv.kindRuleLabel };
    return { z: "z-frage", icon: "?", label: tv.kindQuestion };
  };
  const status = (q: Question) => (q.kind === "info" && q.status === "offen" ? t.statusInfoUnread : t.status[q.status]);
  const counts = (p: Purchase) => ["genehmigt", "gebucht", "rueckgaengig", "gekuendigt", "bleibt"].includes(p.status);

  return (
    <section id="fragen" className="v2 bm card scroll-mt-24 p-5 md:p-6">
      <div className="s-inhalt" style={{ padding: 0, overflow: "visible" }}>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
          <h3 style={{ margin: 0, fontSize: 20 }}>{tb.title}</h3>
          {partner && (
            <span style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <Link href="/bei-mir" className="kn t" style={{ width: "auto", minHeight: 38, fontSize: 14.5 }}>
                {tb.openInbox}
              </Link>
              <Link href={`/bei-mir/neu?ticket=${ticketKey}`} className="kn h" style={{ width: "auto", minHeight: 38, fontSize: 14.5 }}>
                {tb.withOlivia}
              </Link>
            </span>
          )}
        </div>
        {notice && <p className="ok" role="status">{notice}</p>}
        {errorText && <p className="ok fehler" role="alert">{errorText}</p>}

        {list.length === 0 ? (
          <p className="ruhe" style={{ textAlign: "left", padding: "4px 2px" }}>{tb.none}</p>
        ) : (
          list.map((q) => {
            const l = look(q);
            const mine = q.asked_by === me || q.asked_to === me;
            const inner = (
              <>
                <i className="zei" aria-hidden="true">{l.icon}</i>
                <span>
                  {q.title}
                  <small>
                    {l.label} · {status(q)} · {fmt(q.created_at)}
                  </small>
                </span>
                {mine && <em className="pf" aria-hidden="true">›</em>}
              </>
            );
            // party to it → opens in "Bei mir"; others only read the line
            return mine ? (
              <Link key={q.id} href={`/bei-mir?f=${q.id}`} className={`ball ${l.z}`}>
                {inner}
              </Link>
            ) : (
              <div key={q.id} className={`ball ${l.z}`}>
                {inner}
              </div>
            );
          })
        )}

        {purchases.length > 0 && (
          <>
            <h4 className="gr">
              <span>{tb.purchases}</span>
              {purchases.length}
            </h4>
            {purchases.map((p) => (
              <div key={p.id} className="posten">
                <span>
                  {p.what}
                  <small>
                    {p.decided === "selbst" ? tb.decidedSelf : tb.decidedAsked} · {tb.purchaseStatus[p.status]}
                    {p.ends_on ? ` · ${new Date(p.ends_on).toLocaleDateString("de-DE")}` : p.booked_at ? ` · ${fmt(p.booked_at)}` : ""}
                  </small>
                </span>
                <b className={counts(p) ? "" : "weg"}>
                  {eur(p.amount)}
                  {p.recurring && <small>{tb.recurringShort}</small>}
                </b>
              </div>
            ))}
          </>
        )}
      </div>
    </section>
  );
}
