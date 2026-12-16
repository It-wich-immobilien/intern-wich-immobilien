// /bei-mir – "Bei mir" (WICH-26.1) in the look of the management's build package (Fassung 5.2, tickets.css):
// tabs on top (Bei mir · Bei der anderen Seite · Erledigt · Regeln · Geld), list on the left, the opened item on the right.
// On the phone the list and the item are separate pages (?f=… opens one).
// Rule Z1: every open item is with exactly one side (calculated, components/questions/types.ts).
// Rule Z5: in "Bei mir" what needs an answer first, then answers that arrived, then infos; the oldest first.
import "./tickets.css";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getMessages } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { getViewer } from "@/lib/shell/viewer";
import { PushToggle } from "@/components/questions/PushToggle";
import { DetailActions, type ActionMode } from "@/components/questions/DetailActions";
import { PendingButton } from "@/components/questions/PendingButton";
import { Q_SELECT, personName, qTicket, questionWith, type Question } from "@/components/questions/types";
import { addNote, setLimits, setRule } from "@/lib/questions/actions";
import { LinkTicket } from "@/components/questions/LinkTicket";
import { recentTicketIds } from "@/lib/tickets/recent";
import { UndoBar } from "@/components/questions/UndoBar";

type Tab = "ich" | "andere" | "erledigt" | "regeln" | "geld";
type Rule = { id: string; text: string; active: boolean; created_at: string };
type Purchase = { id: string; what: string; amount: number; recurring: boolean; decided: string; status: string; created_at: string; created_by: string };

export default async function InboxPage({ searchParams }: { searchParams: Promise<{ tab?: string; f?: string; frageFehler?: string; gesendet?: string; rueck?: string; was?: string; um?: string; zurueck?: string; lauf?: string; skip?: string }> }) {
  const { t, locale } = await getMessages();
  const tq = t.questions;
  const tv = tq.v2;
  const viewer = await getViewer();
  if (!viewer) redirect("/anmelden");
  const sp = await searchParams;
  const tab: Tab = (["ich", "andere", "erledigt", "regeln", "geld"] as const).find((x) => x === sp.tab) ?? "ich";
  const me = viewer.id;
  const isManagement = viewer.roles.includes("management");
  const supabase = await createClient();

  const since = new Date(Date.now() - 14 * 24 * 3600 * 1000).toISOString();
  const { data, error } = await supabase
    .from("ticket_questions")
    .select(Q_SELECT)
    .or(`asked_by.eq.${me},asked_to.eq.${me}`)
    .or(`status.neq.erledigt,updated_at.gte.${since}`)
    .order("with_since", { ascending: true })
    .limit(300);
  if (error) console.error("[bei-mir]", error.message);
  const all = (data ?? []) as unknown as Question[];

  // groups (Z5)
  const withMe = all.filter((q) => questionWith(q) === me);
  const needs = withMe.filter((q) => q.status !== "beantwortet" && q.kind !== "info");
  const answered = withMe.filter((q) => q.status === "beantwortet");
  const infos = withMe.filter((q) => q.kind === "info" && q.status === "offen");
  const other = all.filter((q) => q.status !== "erledigt" && questionWith(q) !== me);
  // Done: newest first by when it was finished, the last ten on top (Caleb 16.12.)
  const doneAt = (q: Question) => q.updated_at ?? q.answered_at ?? q.with_since;
  const done = all
    .filter((q) => q.status === "erledigt")
    .sort((a, b) => doneAt(b).localeCompare(doneAt(a)))
    .slice(0, 50);
  const doneRecent = done.slice(0, 10);
  const doneEarlier = done.slice(10);

  const fmt = (d: string) =>
    new Date(d).toLocaleString(locale === "de" ? "de-DE" : "en-GB", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Berlin" });
  const fmtDay = (d: string) => new Date(d).toLocaleDateString(locale === "de" ? "de-DE" : "en-GB", { day: "numeric", month: "long", timeZone: "Europe/Berlin" });
  const eur = (n: number) => `${Number(n).toLocaleString("de-DE", { minimumFractionDigits: 0, maximumFractionDigits: 2 })} €`;
  const href = (tb: Tab, f?: string) => `/bei-mir?tab=${tb}${f ? `&f=${f}` : ""}`;

  // what each item is (icon, colour, label) – colours from the build package: Frage blue, Antwort green, Info grey, red for undo
  // an info after a cancellation/return points to its purchase question (0106) → € like the purchase
  const hasBuy = (q: Question) => (Array.isArray(q.purchase) ? q.purchase.length > 0 : Boolean(q.purchase));
  const withMoney = new Set(all.filter(hasBuy).map((q) => q.id));
  const look = (q: Question): { z: string; icon: string; label: string } => {
    const money = hasBuy(q) || (q.kind === "info" && Boolean(q.source_question && withMoney.has(q.source_question)));
    if (q.status === "rueckgaengig") return { z: "z-eilig", icon: "↺", label: tv.kindUndo };
    if (q.status === "rueckfrage" && q.asked_by === me) return { z: "z-rueck", icon: "↩", label: tv.kindFollowup };
    if (q.kind === "info") return money ? { z: "z-geld", icon: "€", label: tv.kindMoneyInfo } : { z: "z-info", icon: "i", label: tv.kindInfo };
    if (q.status === "beantwortet" || q.status === "erledigt")
      return { z: "z-ansehen", icon: money ? "€" : "✓", label: money ? tv.kindMoneyAnswer : tv.kindAnswer };
    if (money) return { z: "z-geld", icon: "€", label: tv.kindMoneyQuestion };
    if (q.kind === "regel") return { z: "z-regel", icon: "§", label: tv.kindRuleLabel };
    return { z: "z-frage", icon: "?", label: tv.kindQuestion };
  };
  const listFor: Record<Tab, Question[]> = { ich: [...needs, ...answered, ...infos], andere: other, erledigt: done, regeln: [], geld: [] };
  const list = listFor[tab];
  // "Der Reihe nach durchgehen" (screens 1-13 / 1-14): one item after the other, "Später" puts it aside
  const walkN = tab === "ich" ? Number(sp.lauf ?? 0) : 0;
  const skips = (sp.skip ?? "").split(",").filter(Boolean);
  const queue = walkN > 0 ? listFor.ich.filter((q) => !skips.includes(q.id)) : [];
  const walkUrl = (n: number, sk: string[]) => `/bei-mir?tab=ich&lauf=${n}${sk.length ? `&skip=${sk.join(",")}` : ""}`;
  const walkCurrent = walkN > 0 ? queue[0] : undefined;
  const selected = walkN > 0 ? walkCurrent : list.find((q) => q.id === sp.f) ?? (sp.f ? all.find((q) => q.id === sp.f) : undefined) ?? list[0];
  const back = walkN > 0 ? walkUrl(walkN, skips) : href(tab);
  // the opened item has no ticket yet → offer to link one (Caleb 16.12.)
  type LinkT = { id: string; key: string; title: string; status: string };
  let linkTickets: LinkT[] = [];
  let linkRecent: string[] = [];
  if (selected && !qTicket(selected)) {
    const [{ data: tk }, rid] = await Promise.all([
      supabase.from("it_tickets").select("id, key, title, status").is("deleted_at", null).order("updated_at", { ascending: false }).limit(400),
      recentTicketIds(supabase, me, 5),
    ]);
    linkTickets = (tk ?? []) as LinkT[];
    linkRecent = rid;
  }

  // the conversation of the opened item (Caleb 16.12.): everything said, in order, from the history
  type Hist = { id: number; at: string; who: string | null; what: string; old_value: string | null; new_value: string | null };
  let hist: Hist[] = [];
  if (selected) {
    const ids = [selected.id, selected.source_question].filter((x): x is string => Boolean(x));
    const { data: h } = await supabase
      .from("ticket_history")
      .select("id, at, who, what, old_value, new_value")
      .in("question_id", ids)
      .order("at")
      .order("id");
    hist = (h ?? []) as Hist[];
  }

  // what can be done with the opened item
  const modeOf = (q: Question): ActionMode => {
    if (q.status === "offen" && q.asked_to === me) return q.kind === "info" ? "seen" : "answer";
    if (q.status === "rueckfrage" && q.asked_by === me) return "followup";
    const buy = Array.isArray(q.purchase) ? q.purchase[0] : q.purchase;
    if (q.status === "beantwortet" && q.asked_by === me && buy?.status === "genehmigt") return "book";
    if (q.status === "beantwortet" && q.asked_by === me) return "seen";
    if (q.status === "rueckgaengig" && q.asked_by === me) return "undo";
    if (q.asked_to === me && q.kind !== "info" && (q.status === "beantwortet" || q.status === "erledigt" || q.status === "rueckgaengig")) return "change";
    return "none";
  };
  const actionT = {
    yes: tq.yes, yesNote: tq.yesNote, no: tq.no, followup: tq.followup, notePh: tq.notePh, noPh: tq.noPh, followupPh: tq.followupPh,
    followupAfterPh: tq.followupAfterPh, followupAnswerPh: tq.followupAnswerPh, send: tq.send, cancel: tq.cancel, seen: tq.seen,
    changeAnswer: tq.changeAnswer, bought: tv.bought, undo: { gekuendigt: tq.undo.gekuendigt, zurueckgegeben: tq.undo.zurueckgegeben, bleibt: tq.undo.bleibt },
  };
  const otherName = (() => {
    const q = other[0];
    return q ? (q.asked_by === me ? personName(q.askee) : personName(q.asker)) : "";
  })();

  // money + rules (only for management and IT & KI)
  const partner = isManagement || viewer.viewAdmin;
  let lim: { single_limit: number; month_limit: number } | null = null;
  let rules: Rule[] = [];
  let buys: Purchase[] = [];
  if (partner && (tab === "regeln" || tab === "geld")) {
    const monthStart = new Date(new Date().toLocaleString("en-US", { timeZone: "Europe/Berlin" }));
    monthStart.setDate(1);
    monthStart.setHours(0, 0, 0, 0);
    const [l, r, p] = await Promise.all([
      supabase.from("ticket_settings").select("single_limit, month_limit").eq("id", 1).maybeSingle(),
      supabase.from("ticket_rules").select("id, text, active, created_at").order("created_at"),
      supabase.from("it_purchases").select("id, what, amount, recurring, decided, status, created_at, created_by").gte("created_at", monthStart.toISOString()).order("created_at", { ascending: false }),
    ]);
    lim = (l.data as { single_limit: number; month_limit: number } | null) ?? null;
    rules = (r.data ?? []) as Rule[];
    buys = (p.data ?? []) as Purchase[];
  }
  const counts = (p: Purchase) => ["genehmigt", "gebucht", "rueckgaengig", "gekuendigt", "bleibt"].includes(p.status);
  const sum = (xs: Purchase[]) => xs.filter(counts).reduce((a, p) => a + Number(p.amount), 0);
  const alone = sum(buys.filter((p) => p.decided === "selbst"));
  const withYes = sum(buys.filter((p) => p.decided === "gefragt"));
  const monthly = sum(buys.filter((p) => p.recurring && p.status !== "gekuendigt"));

  const errorText = sp.frageFehler ? (tq.errors as Record<string, string>)[sp.frageFehler] ?? tq.errors.generic : null;
  const answerName = sp.was === "rueckfrage" ? null : sp.was ? (tq.kinds as Record<string, string>)[sp.was] : undefined;
  const banner = errorText ? (
    <p className="ok fehler" role="alert">{errorText}</p>
  ) : sp.rueck ? (
    <UndoBar
      id={sp.rueck}
      kind={sp.was}
      back={walkN > 0 ? back : href(tab, sp.rueck)}
      text={answerName === null ? tv.followupSent : answerName ? tv.sentAs.replace("{answer}", answerName) : tq.sent}
      undo={tv.undo}
      at={Number(sp.um ?? 0)}
    />
  ) : sp.zurueck ? (
    <p className="ok" role="status">{tv.undone}</p>
  ) : sp.gesendet ? (
    <p className="ok" role="status">{tq.sent}</p>
  ) : null;

  const tabs: { k: Tab; label: string; n?: number }[] = [
    { k: "ich", label: tv.tabMe, n: withMe.length },
    { k: "andere", label: tv.tabOther, n: other.length },
    { k: "erledigt", label: tv.tabDone },
    ...(partner ? ([{ k: "regeln", label: tv.tabRules }, { k: "geld", label: tv.tabMoney }] as { k: Tab; label: string }[]) : []),
  ];

  const item = (q: Question) => {
    const l = look(q);
    const tk = qTicket(q);
    return (
      <Link key={q.id} href={href(tab, q.id)} className={`ball ${l.z}${selected?.id === q.id ? " gewaehlt" : ""}`} scroll={false}>
        <i className="zei" aria-hidden="true">{l.icon}</i>
        <span>
          {q.title}
          <small>
            {l.label}
            {tk ? ` ${tv.onTicket.replace("{key}", tk.key)}` : ` · ${tv.withoutTicket}`} ·{" "}
            {tab === "erledigt" ? tv.doneAt.replace("{date}", fmt(doneAt(q))) : fmt(q.with_since)}
          </small>
        </span>
        <em className="pf" aria-hidden="true">›</em>
      </Link>
    );
  };
  const group = (title: string, xs: Question[]) =>
    xs.length > 0 && (
      <>
        <h4 className="gr">
          <span>{title}</span>
          {xs.length}
        </h4>
        {xs.map(item)}
      </>
    );

  // one line of the conversation: who said what (answers like "ja_zusatz: text" are made readable)
  const said = (h: Hist) => {
    const v = h.what === "rueckfrage_zurueckgenommen" || h.what === "antwort_zurueckgenommen" ? null : h.new_value;
    if (!v) return "";
    if (h.what === "antwort" || h.what === "antwort_geaendert") {
      const i = v.indexOf(": ");
      const k = i < 0 ? v : v.slice(0, i);
      const label = (tq.kinds as Record<string, string>)[k];
      return label ? (i < 0 ? label : k === "auswahl" ? v.slice(i + 2) : `${label}: ${v.slice(i + 2)}`) : v;
    }
    return v;
  };
  const talk = (q: Question) => {
    const label = (what: string) => (tv.h as Record<string, string>)[what];
    // the first "Frage"/"Info" only repeats the heading above → left out
    const lines = hist.filter((h, i) => label(h.what) && !(i === 0 && (h.what === "frage" || h.what === "info") && h.new_value === q.title));
    const other = q.asked_by === me ? personName(q.askee) : personName(q.asker);
    const canNote = q.status !== "erledigt" && (q.asked_by === me || q.asked_to === me) && modeOf(q) === "none";
    if (lines.length === 0 && !canNote) return null;
    const chat = new Set(["frage", "info", "antwort", "antwort_geaendert", "rueckfrage", "rueckfrage_antwort", "nachtrag"]);
    const tz = { timeZone: "Europe/Berlin" } as const;
    const loc = locale === "de" ? "de-DE" : "en-GB";
    const day = (d: string) => new Date(d).toLocaleDateString(loc, { ...tz, weekday: "short", day: "numeric", month: "long" });
    const time = (d: string) => new Date(d).toLocaleTimeString(loc, { ...tz, hour: "2-digit", minute: "2-digit" });
    const SHOW = 6;
    const row = (h: Hist, i: number, arr: Hist[]) => {
      const mine = h.who === me;
      const text = said(h);
      const newDay = i === 0 || day(arr[i - 1].at) !== day(h.at);
      const prev = arr[i - 1];
      const sameSender = !newDay && prev && chat.has(prev.what) && prev.who === h.who;
      return (
        <div key={h.id} style={{ display: "contents" }}>
          {newDay && <p className="bl-tag">{day(h.at)}</p>}
          {chat.has(h.what) ? (
            <div className={`bl${mine ? " ich" : ""}`}>
              {!sameSender && !mine && <b>{other}</b>}
              {h.what !== "nachtrag" || !text ? <em>{label(h.what)}</em> : null}
              {text && <span>{text}</span>}
              <small>{time(h.at)}</small>
            </div>
          ) : (
            <p className="bl-sys">
              {label(h.what)}
              {text && !["gesehen", "kauf_gebucht"].includes(h.what) ? ` – ${text}` : ""} · {time(h.at)}
            </p>
          )}
        </div>
      );
    };
    const older = lines.length > SHOW ? lines.slice(0, lines.length - SHOW) : [];
    const recent = lines.slice(older.length);
    return (
      <div className="gespraech">
        {lines.length > 0 && (
          <>
            <h4 className="gr">
              <span>{tv.talk}</span>
              {lines.length}
            </h4>
            <div className="bl-box">
              {older.length > 0 && (
                <details className="bl-alt">
                  <summary>{tv.talkOlder.replace("{n}", String(older.length))}</summary>
                  <div className="bl-box innen">{older.map((h, i, arr) => row(h, i, arr))}</div>
                </details>
              )}
              {recent.map((h, i, arr) => row(h, i, arr))}
            </div>
          </>
        )}
        {canNote && (
          <details className="bl-nachtrag">
            <summary>{tv.noteAdd}</summary>
            <form action={addNote} className="reihe" style={{ marginTop: 10 }}>
              <input type="hidden" name="id" value={q.id} />
              <input type="hidden" name="back" value={walkN > 0 ? back : href(tab, q.id)} />
              <textarea name="text" rows={3} required placeholder={tv.notePh} className="feld" />
              <PendingButton className="kn h">{tv.noteSend}</PendingButton>
            </form>
          </details>
        )}
      </div>
    );
  };

  const detail = (q: Question) => {
    const l = look(q);
    const tk = qTicket(q);
    const purchase = Array.isArray(q.purchase) ? q.purchase[0] : (q.purchase ?? null);
    const answerLabel = q.answer_kind ? (q.answer_kind === "auswahl" ? q.answer_text : tq.kinds[q.answer_kind]) : null;
    return (
      <>
        <div className={`t-inhalt ${l.z}`}>
          <p className="t-kopf md:hidden" style={{ padding: 0 }}>
            <Link href={href(tab)} className="kn t" style={{ justifyContent: "flex-start", width: "auto" }}>
              {tv.back}
            </Link>
          </p>
          <div className="t-marke">
            <i className="zei" aria-hidden="true">{l.icon}</i>
            {l.label}
          </div>
          {/* a question/info is not a ticket of its own: it always belongs to one (Caleb 15.12.) */}
          {tk && (
            <Link href={`/tickets/${tk.key}#fragen`} className="zeile-r tkt">
              <span>
                <small>{tv.belongsTo}</small>
                <b>{tk.key}</b> {tk.title}
              </span>
              <em>{tv.openTicket}</em>
            </Link>
          )}
          {!tk && (
            <LinkTicket
              id={q.id}
              back={href(tab, q.id)}
              tickets={linkTickets}
              recentIds={linkRecent}
              statusLabel={t.tickets.statuses}
              t={{ title: tv.linkTitle, link: tv.link, picker: tq.neu.picker }}
            />
          )}
          <h3>{q.title}</h3>
          {q.short_text && <p className="t-kurz">{q.short_text}</p>}
          <dl className="fakten">
            {(q.facts ?? []).map((f) => (
              <div key={f.name} className={f.offen ? "offen" : ""}>
                <dt>{f.name}</dt>
                <dd>{f.offen ? tv.fOpen : f.wert}</dd>
              </div>
            ))}
            {q.suggestion && (
              <div>
                <dt>{tv.fSuggestion}</dt>
                <dd>{q.suggestion}</dd>
              </div>
            )}
            {answerLabel && q.status !== "offen" && q.status !== "rueckfrage" && (
              <div>
                <dt>{tv.fAnswer}</dt>
                <dd>
                  {answerLabel}
                  {q.answer_text && q.answer_kind !== "auswahl" ? `: ${q.answer_text}` : ""}
                  {q.answered_at && <small> · {fmt(q.answered_at)}</small>}
                </dd>
              </div>
            )}
            {q.status === "rueckfrage" && q.followup_text && (
              <div>
                <dt>{tv.fFollowup}</dt>
                <dd>{q.followup_text}</dd>
              </div>
            )}
            <div>
              <dt>{q.asked_by === me ? tv.fTo : tv.fFrom}</dt>
              <dd>{q.asked_by === me ? personName(q.askee) : personName(q.asker)}</dd>
            </div>
            <div>
              <dt>{tv.fSince}</dt>
              <dd>{fmt(q.with_since)}</dd>
            </div>
            <div>
              <dt>{tv.fStatus}</dt>
              <dd>{q.kind === "info" && q.status === "offen" ? tq.statusInfoUnread : tq.status[q.status]}</dd>
            </div>
          </dl>
          {q.more_context && (
            <details>
              <summary className="mehr" style={{ display: "inline-flex", alignItems: "center", listStyle: "none" }}>
                {tq.moreContext}
              </summary>
              <div className="mehrtext" style={{ marginTop: 12, whiteSpace: "pre-wrap" }}>
                {q.more_context}
              </div>
            </details>
          )}
          {talk(q)}
        </div>
        <DetailActions
          key={q.id}
          mode={modeOf(q)}
          id={q.id}
          back={back}
          choices={q.choices}
          isInfo={q.kind === "info"}
          purchase={purchase ? { id: purchase.id, recurring: purchase.recurring } : null}
          t={actionT}
        />
      </>
    );
  };

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <PushToggle t={tq.push} />
      <div className="v2 lap bm">
        <div className="lap-r">
          <nav className="lap-o" aria-label={tq.title}>
            {tabs.map((x) => (
              <Link key={x.k} href={href(x.k)} className={tab === x.k ? "an" : ""} aria-current={tab === x.k ? "page" : undefined}>
                {x.label}
                {x.n ? <i>{x.n}</i> : null}
              </Link>
            ))}
            {partner && (
              <>
                <span className="frei" />
                <Link href="/bei-mir/neu" className="plus">
                  {tv.newBtn}
                </Link>
              </>
            )}
          </nav>

          {walkN > 0 ? (
            <div className="lap-k eine">
              <div>
                <div className="l-kopf">
                  <div className="l-zeile">
                    <Link href={href("ich")}>{tv.walkStop}</Link>
                    <span>
                      {walkCurrent
                        ? tv.walkOf.replace("{i}", String(Math.min(walkN, Math.max(1, walkN - queue.length + 1)))).replace("{n}", String(walkN))
                        : ""}
                    </span>
                    {walkCurrent ? <Link href={walkUrl(walkN, [...skips, walkCurrent.id])}>{tv.walkLater}</Link> : <span />}
                  </div>
                  <div className="l-balken" aria-hidden="true">
                    {Array.from({ length: walkN }, (_, i) => {
                      const pos = walkN - queue.length;
                      return <i key={i} className={i < pos || !walkCurrent ? "voll" : i === pos ? "jetzt" : ""} />;
                    })}
                  </div>
                </div>
                {banner && <div style={{ padding: "8px 14px 0" }}>{banner}</div>}
                {walkCurrent ? (
                  detail(walkCurrent)
                ) : (
                  <>
                    <div className="l-ende">
                      <span className="l-haken">✓</span>
                      <h3>{tv.walkEndTitle}</h3>
                      <p>
                        {tv.walkEndText
                          .replace("{done}", String(Math.max(0, walkN - skips.length - queue.length)))
                          .replace("{later}", String(skips.length))}
                      </p>
                    </div>
                    <div className="t-unten">
                      <Link href={href("ich")} className="kn h">
                        {tv.walkBack}
                      </Link>
                    </div>
                  </>
                )}
              </div>
            </div>
          ) : tab === "regeln" || tab === "geld" ? (
            <div className="lap-k eine">
              <div>
                <div className="s-inhalt">
                  {banner}
                  {tab === "regeln" && lim && (
                    <>
                      <h3>{tv.rulesTitle}</h3>
                      <div className="regel">
                        {tv.ruleLimit.replace("{single}", eur(lim.single_limit)).replace("{month}", eur(lim.month_limit))}
                        <small>{tv.ruleFixed}</small>
                      </div>
                      <div className="regel">
                        {tv.ruleMonthly}
                        <small>{tv.ruleFixed}</small>
                      </div>
                      {rules.map((r) =>
                        isManagement ? (
                          <details key={r.id} className={`regel${r.active ? "" : " aus"}`}>
                            <summary style={{ listStyle: "none", cursor: "pointer" }}>
                              {r.text}
                              <small>
                                {tv.ruleFrom.replace("{date}", fmtDay(r.created_at))}
                                {r.active ? "" : ` · ${tv.ruleOff}`} · {tv.ruleEdit}
                              </small>
                            </summary>
                            <form action={setRule} className="reihe" style={{ marginTop: 10 }}>
                              <input type="hidden" name="id" value={r.id} />
                              <textarea name="text" rows={2} required defaultValue={r.text} className="feld" />
                              <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 14 }}>
                                <input type="checkbox" name="active" defaultChecked={r.active} /> {tq.rules.activeLabel}
                              </label>
                              <PendingButton className="kn h">{tq.rules.save}</PendingButton>
                            </form>
                          </details>
                        ) : (
                          <div key={r.id} className={`regel${r.active ? "" : " aus"}`}>
                            {r.text}
                            <small>
                              {tv.ruleFrom.replace("{date}", fmtDay(r.created_at))}
                              {r.active ? "" : ` · ${tv.ruleOff}`}
                            </small>
                          </div>
                        ),
                      )}
                      {isManagement && (
                        <details className="regel">
                          <summary style={{ listStyle: "none", cursor: "pointer", color: "var(--ink)", fontWeight: 600 }}>{tv.limitsEdit}</summary>
                          <form action={setLimits} className="reihe" style={{ marginTop: 10 }}>
                            <label style={{ fontSize: 14 }}>
                              {tq.rules.single}
                              <input name="single" required inputMode="decimal" defaultValue={String(lim.single_limit).replace(".", ",")} className="feld" style={{ minHeight: 44 }} />
                            </label>
                            <label style={{ fontSize: 14 }}>
                              {tq.rules.month}
                              <input name="month" required inputMode="decimal" defaultValue={String(lim.month_limit).replace(".", ",")} className="feld" style={{ minHeight: 44 }} />
                            </label>
                            <PendingButton className="kn h">{tq.rules.save}</PendingButton>
                          </form>
                        </details>
                      )}
                    </>
                  )}

                  {tab === "geld" && lim && (
                    <>
                      <h3>
                        {tv.moneyTitle}
                        <small>{new Date().toLocaleString(locale === "de" ? "de-DE" : "en-GB", { month: "long", year: "numeric", timeZone: "Europe/Berlin" })}</small>
                      </h3>
                      <div className="topf">
                        <div>
                          <span>{tv.moneyAlone}</span>
                          <b>
                            {eur(alone)} / {eur(lim.month_limit)}
                          </b>
                        </div>
                        <span className="balken">
                          <i style={{ width: `${Math.min(100, (alone / Math.max(1, Number(lim.month_limit))) * 100)}%` }} />
                        </span>
                        <div>
                          <span>{tv.moneyWithYes}</span>
                          <b>{eur(withYes)}</b>
                        </div>
                        <div>
                          <span>{tv.moneyTotal}</span>
                          <b>{eur(alone + withYes)}</b>
                        </div>
                        <div>
                          <span>{tv.moneyMonthly}</span>
                          <b>{eur(monthly)}</b>
                        </div>
                      </div>
                      {buys.length === 0 ? (
                        <p className="ruhe">{tv.moneyNone}</p>
                      ) : (
                        buys.map((p) => (
                          <div key={p.id} className="posten">
                            <span>
                              {p.what}
                              <small>
                                {fmtDay(p.created_at)}, {p.decided === "selbst" ? tv.moneyByAlone : tv.moneyByYes} · {tq.ticketBox.purchaseStatus[p.status as keyof typeof tq.ticketBox.purchaseStatus]}
                              </small>
                            </span>
                            <b className={counts(p) ? "" : "weg"}>
                              {eur(p.amount)}
                              {p.recurring && <small>{tv.moneyPerMonth}</small>}
                            </b>
                          </div>
                        ))
                      )}
                    </>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="lap-k" data-offen={sp.f ? "1" : "0"}>
              <div className="lap-liste">
                <div className="s-inhalt">
                  {banner}
                  {tab === "ich" && (
                    <>
                      {listFor.ich.length > 1 && (
                        <Link href={walkUrl(listFor.ich.length, [])} className="kn h lauf">
                          {tv.walk}
                        </Link>
                      )}
                      {group(tv.grNeedsYou, needs)}
                      {group(tv.grAnswered, answered)}
                      {group(tv.grRead, infos)}
                      {withMe.length === 0 && <p className="ruhe">{tv.emptyMe}</p>}
                    </>
                  )}
                  {tab === "andere" && (other.length ? group(tv.grWaiting.replace("{name}", otherName), other) : <p className="ruhe">{tv.emptyOther}</p>)}
                  {tab === "erledigt" &&
                    (done.length ? (
                      <>
                        {group(tv.grDoneRecent, doneRecent)}
                        {group(tv.grDoneEarlier, doneEarlier)}
                      </>
                    ) : (
                      <p className="ruhe">{tv.emptyDone}</p>
                    ))}
                </div>
              </div>
              <div className="lap-t">{selected ? detail(selected) : <div className="leer">{list.length ? tv.pick : null}</div>}</div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
