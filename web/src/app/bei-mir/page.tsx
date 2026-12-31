// /bei-mir – Schritt 1 „Fragen beantworten“ (WICH-26.1) genau nach dem Baupaket der Geschäftsführung (Fassung 5.2):
// Bildschirme 1-01 bis 1-24 und laptop-1, Wörter und Reihenfolge wie dort, Aussehen aus tickets.css, Logik wie sicht()
// in der Vorführung (lib/questions/view.ts). Oben (Laptop): Bei mir · Regeln · Geld · + Neu. Handy: Leiste unten.
// „Aufgaben der IT“ und „Suchen“ kommen in Schritt 4 (Niclas, E-Mail 7, B1).
import "./tickets.css";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getMessages } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { getViewer } from "@/lib/shell/viewer";
import { PushToggle } from "@/components/questions/PushToggle";
import { DetailActions } from "@/components/questions/DetailActions";
import { ZoomBild } from "@/components/questions/ZoomBild";
import { FertigMelden } from "@/components/questions/FertigMelden";
import { TagWahl } from "@/components/questions/TagWahl";
import { berlinDay, berlinIso, checkQuestion, clockLabel, isWorking, nextWorking, plusDays, proposal, untilLabel, untilLong } from "@/lib/questions/tage";
import { MoreToggle } from "@/components/questions/MoreToggle";
import { PendingButton } from "@/components/questions/PendingButton";
import { UndoBar } from "@/components/questions/UndoBar";
import { AutoTranslate } from "@/components/tickets/AutoTranslate";
import { Q_SELECT, type Question } from "@/components/questions/types";
import { addRule, answerQuestion, answerFollowup, ruleFromAnswer, setRule } from "@/lib/questions/actions";
import { find, ruleFor, sentence, type Ticket as STicket } from "@/lib/questions/search";
import { ZEI, answerText, artOf, purchaseOf, sinceText, view, withWhom, type Side } from "@/lib/questions/view";

type Tab = "ich" | "regeln" | "geld" | "mehr" | "such";
type Rule = { id: string; text: string; active: boolean; created_at: string; key: string | null };
type Buy = { id: string; what: string; amount: number; recurring: boolean; decided: string; status: string; created_at: string; ends_on: string | null };
type SP = {
  tab?: string; f?: string; frageFehler?: string; gesendet?: string; rueck?: string; was?: string; um?: string; zurueck?: string;
  lauf?: string; skip?: string; aendern?: string; rfrage?: string; immer?: string; satz?: string; edit?: string; regel?: string;
  per?: string; p?: string; erledigt?: string; m?: string; q?: string; tag?: string; tagneu?: string; fertig?: string;
};

const MONTHS_DE = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
const MONTHS_EN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
// e-mail addresses stand out, like mitMail() in the demo (class "fest")
function withMail(text: string): React.ReactNode {
  const parts = text.split(/(\S+@\S+)/g);
  return parts.length === 1 ? text : parts.map((x, i) => (i % 2 ? <span key={i} className="fest">{x}</span> : x));
}
const ymOf = (d: string | Date) => new Date(d).toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" }).slice(0, 7);

export default async function InboxPage({ searchParams }: { searchParams: Promise<SP> }) {
  const { t, locale } = await getMessages();
  const tq = t.questions;
  const b = tq.bp;
  const viewer = await getViewer();
  if (!viewer) redirect("/anmelden");
  const sp = await searchParams;
  const tab: Tab = (["ich", "regeln", "geld", "mehr", "such"] as const).find((x) => x === sp.tab) ?? "ich";
  const me = viewer.id;
  // the role "management" decides the side, also when the person is admin as well (Niclas has both)
  const isGf = viewer.roles.includes("management");
  const r: Side = isGf ? "gf" : "it";
  const supabase = await createClient();
  const loc = locale === "de" ? "de-DE" : "en-GB";
  const en = locale === "en";
  const fmtDate = (d: string) => new Date(d).toLocaleDateString(loc, { day: "numeric", month: "long", timeZone: "Europe/Berlin" });
  const eur = (n: number) => `${Number(n).toLocaleString("de-DE", { minimumFractionDigits: Number.isInteger(Number(n)) ? 0 : 2, maximumFractionDigits: 2 })} €`;
  const href = (tb: Tab, extra = "") => `/bei-mir${tb === "ich" ? "" : `?tab=${tb}`}${extra ? `${tb === "ich" ? "?" : "&"}${extra}` : ""}`;

  // everything open that I am part of; done ones only when opened directly (from the ticket page)
  const { data, error } = await supabase
    .from("ticket_questions")
    .select(Q_SELECT)
    .or(`asked_by.eq.${me},asked_to.eq.${me}`)
    .neq("status", "erledigt")
    .order("with_since", { ascending: true })
    .limit(300);
  if (error) console.error("[bei-mir]", error.message);
  const open = (data ?? []) as unknown as Question[];
  let direct: Question | undefined;
  const wanted = sp.f ?? sp.aendern ?? sp.rfrage ?? sp.tag ?? sp.tagneu ?? sp.fertig;
  if (wanted && !open.find((q) => q.id === wanted)) {
    const { data: one } = await supabase.from("ticket_questions").select(Q_SELECT).eq("id", wanted).maybeSingle();
    direct = (one ?? undefined) as unknown as Question | undefined;
  }

  // "Erledigt (letzte 14 Tage)" – agreed by Niclas (E-Mail 8, Nr. 3) until "Suchen" runs in step 4, then it goes away
  let done: Question[] = [];
  if (sp.erledigt) {
    const since = new Date(Date.now() - 14 * 86400000).toISOString();
    const { data: dn } = await supabase
      .from("ticket_questions")
      .select(Q_SELECT)
      .or(`asked_by.eq.${me},asked_to.eq.${me}`)
      .eq("status", "erledigt")
      .gte("updated_at", since)
      .order("updated_at", { ascending: false })
      .limit(200);
    done = (dn ?? []) as unknown as Question[];
  }

  // working days for the tasks (WICH-26.2): Bavarian holidays from the database
  const { data: hol } = await supabase.from("public_holidays").select("day").gte("day", berlinDay(new Date()));
  const holidays = new Set(((hol ?? []) as { day: string }[]).map((h) => h.day));
  const now = new Date();

  // Z4: a committed task whose day is still coming and about which nothing is asked is not in "Bei mir";
  // IT & KI sees it under "Als Nächstes zugesagt" (2-04)
  // T5: once "Klappt es morgen?" is asked, the task is in "Bei mir" again (demo: dran() with t.klappt)
  const scheduled = (q: Question) => q.kind === "aufgabe" && q.status === "in_arbeit" && !q.followup_at && !!q.due_at && new Date(q.due_at) >= now
    && q.check_state !== "gefragt";
  const naechste = open.filter((q) => withWhom(q) === me && scheduled(q))
    .sort((a, b2) => (a.due_at ?? "").localeCompare(b2.due_at ?? ""));
  // "Bei mir" (Z4, Z5): what is with me – questions and requests first, then infos; the oldest first
  const mine = open.filter((q) => withWhom(q) === me && !scheduled(q));
  const lesen = (q: Question) => q.kind === "info";
  const ich = [...mine.filter((q) => !lesen(q)), ...mine.filter(lesen)];
  const vt = {
    art: b.art, wer: b.wer, f: b.f, kurzBeantwortet: b.kurzBeantwortet, kurzJetzt: b.kurzJetzt, anders: b.anders,
    kuendigen: b.kuendigen, zurueckgeben: b.zurueckgeben, esGehtUm: b.esGehtUm, liegtBeiKurz: b.liegtBeiKurz, ja: b.ja, nein: b.nein,
    task: {
      untilLong: (iso: string, urgent: boolean) => untilLong(iso, urgent, now, loc, b.tag),
      question: (iso: string, urgent: boolean) => checkQuestion(iso, urgent, now, loc, b.tag),
      date: (iso: string, urgent: boolean) => (urgent ? clockLabel(iso, b.tag) : fmtDate(iso)),
      clock: (iso: string) => clockLabel(iso, b.tag),
      zugesagt: b.tag.zugesagt, fertig: b.tag.fertig, spaet: b.tag.spaet, verspaetet: b.tag.verspaetet,
      wichtig: b.plan.wichtig, wichtigJa: b.plan.wichtigJa, wichtigDu: b.plan.wichtigDu, jetztWichtig: b.plan.jetztWichtig,
      frueherGebraucht: b.plan.frueherGebraucht, schreibtDazu: b.plan.schreibtDazu, neuerTag: b.plan.neuerTag,
      dafuerSpaeter: b.plan.dafuerSpaeter, erstAm: b.plan.erstAm, neuGeplant: b.plan.neuGeplant, keinTag: b.plan.keinTag,
      istFertig: b.fertig.istFertig, wo: b.plan.wo,
      nichtFrei: b.frei.noch, fehltNoch: b.frei.fehltNoch, woranLag: b.fertig.woranLag, neu: b.fertig.wasNeu,
    },
  };
  const actionT = {
    ja: b.ja, jaZusatz: b.jaZusatz, nein: b.nein, rueckfrage: b.rueckfrage, etwasAnderes: b.etwasAnderes, gesehen: b.gesehen,
    erledigt: b.erledigt, erledigtZusatz: b.erledigtZusatz, gehtNicht: b.gehtNicht, istGekauft: b.istGekauft, istGebucht: b.istGebucht,
    gekuendigt: b.gekuendigt, zurueckgegeben: b.zurueckgegeben, bleibt: b.bleibt, antwortAendern: b.antwortAendern, abbrechen: b.abbrechen,
    hierSchreiben: b.hierSchreiben, leerFehler: b.leerFehler, zusatzPh: b.zusatzPh, deineAntwort: b.deineAntwort, antwortSenden: b.antwortSenden,
    mod: b.mod,
  };

  // "Der Reihe nach durchgehen" (1-13, 1-14): one after the other, "Später ›" puts it aside
  const walkN = tab === "ich" ? Number(sp.lauf ?? 0) : 0;
  const skips = (sp.skip ?? "").split(",").filter(Boolean);
  const queue = walkN > 0 ? ich.filter((q) => !skips.includes(q.id)) : [];
  const walkUrl = (n: number, sk: string[]) => `/bei-mir?lauf=${n}${sk.length ? `&skip=${sk.join(",")}` : ""}`;
  const walkCurrent = walkN > 0 ? queue[0] : undefined;
  const all = direct ? [...open, direct] : open;
  const selected = walkN > 0 ? walkCurrent : all.find((q) => q.id === wanted) ?? (tab === "ich" && !sp.erledigt ? ich[0] : undefined);
  const back = walkN > 0 ? walkUrl(walkN, skips) : href("ich"); // 1-10: after the answer the list with "… gesendet."

  // earlier questions and answers of the opened item ("Frühere Fragen ansehen") and whether the answer was changed
  type Hist = { at: string; what: string; new_value: string | null; old_value: string | null };
  let hist: Hist[] = [];
  if (selected) {
    const { data: h } = await supabase.from("ticket_history").select("at, what, new_value, old_value").eq("question_id", selected.id).order("at").order("id");
    hist = (h ?? []) as Hist[];
  }
  const pairs: [string, string][] = [];
  for (const h of hist) {
    if (h.what === "rueckfrage") pairs.push([h.new_value ?? "", ""]);
    if (h.what === "rueckfrage_antwort" && pairs.length && !pairs[pairs.length - 1][1]) pairs[pairs.length - 1][1] = h.new_value ?? "";
  }
  const changed = hist.some((h) => h.what === "antwort_geaendert");
  // WICH-26.2 (Caleb 31.12.): a task shows its ticket number as a link and the ticket's subtasks, read only –
  // a bridge until the projects of step 3 (each subtask is already its own ticket)
  type Sub = { key: string; title: string; status: string };
  let subs: Sub[] = [];
  if (selected?.kind === "aufgabe" && selected.ticket_id) {
    const { data: sd } = await supabase.from("it_tickets").select("key, title, status")
      .eq("parent_id", selected.ticket_id).is("deleted_at", null);
    // by number: WICH-4.1, WICH-4.2, … WICH-4.10
    subs = ((sd ?? []) as Sub[]).sort((x, y) => x.key.localeCompare(y.key, "de", { numeric: true }));
  }

  const banner = sp.frageFehler ? (
    <p className="ok fehler" role="alert">{(tq.errors as Record<string, string>)[sp.frageFehler] ?? tq.errors.generic}</p>
  ) : null;
  // the black bar at the bottom after every action, with the words of the demo (1-10); "Rückgängig" where an undo exists
  const meldText = sp.m ? (b.meld as Record<string, string>)[sp.m] : undefined;
  const undoBar = !meldText ? null : sp.rueck ? (
    <UndoBar id={sp.rueck} kind={sp.was} back={walkN > 0 ? walkUrl(walkN, skips) : href("ich")}
      text={meldText} undo={b.rueckgaengig} at={Number(sp.um ?? 0)} />
  ) : (
    <div className="meld" role="status"><span>{meldText}</span></div>
  );

  // ---------- one item (demo: ticket()) ----------
  // between: shown right above the answer buttons (the bar after an answer in "Der Reihe nach")
  const detail = (q: Question, between?: React.ReactNode) => {
    const v = view(q, me, vt, fmtDate, changed, r);
    const art = v.eilig ? "eilig" : v.art;
    // 2-05: the proposed day (T2, T3) as the first button
    const pr = v.mode === "it_tag" ? proposal(!!q.urgent_reason, !!q.broken, now, holidays) : null;
    const tag = pr
      ? { label: untilLabel(pr, !!q.urgent_reason, now, loc, b.tag), due: pr.iso, href: `/bei-mir?tag=${q.id}`, anderer: b.tag.anderer }
      : undefined;
    const buy = purchaseOf(q);
    const tkey = (Array.isArray(q.ticket) ? q.ticket[0] : q.ticket)?.key ?? null;
    // English screen: what the other side wrote is translated by the browser (no AI), the German stays binding (Caleb 21.12.)
    const tr = en ? { "data-tr": "" } : {};
    return (
      <>
        <AutoTranslate key={`${locale}-${q.id}-${q.updated_at ?? ""}`} active={en} busyLabel={b.uebersetzen} className={`t-inhalt z-${art}`}>
          <div className="t-marke"><i className="zei" aria-hidden="true">{art === "eilig" ? "!" : ZEI[v.art]}</i>{art === "eilig" ? b.tag.eilig : b.art[v.art]}</div>
          <h3 {...tr}>{v.kopf}</h3>
          {v.neukarte && (
            <div className="neukarte">
              <small>{b.antwortet.replace("{wer}", b.wer[v.neukarte.wer])}</small>
              <p {...(v.neukarte.text.includes("@") ? {} : tr)}>{withMail(v.neukarte.text)}</p>
              <small>{b.gefragtWar.replace("{f}", v.neukarte.frage)}</small>
            </div>
          )}
          {v.kurz && <p className="t-kurz" {...tr}>{v.kurz}</p>}
          {v.facts.length > 0 && (
            <dl className="fakten">
              {v.facts.map((f, i) => (
                <div key={i}><dt {...tr}>{f.name}</dt><dd {...(f.wert.includes("@") ? {} : tr)}>{withMail(f.wert)}</dd></div>
              ))}
            </dl>
          )}
          {q.kind === "aufgabe" && tkey && (
            <dl className="fakten">
              <div><dt>{b.tag.ticket}</dt><dd><Link href={`/tickets/${tkey}`}>{tkey}</Link></dd></div>
              {q.id === selected?.id && subs.length > 0 && (
                <div><dt>{b.tag.unteraufgaben}</dt><dd>
                  {subs.map((x) => (
                    <span key={x.key} style={{ display: "block" }}>
                      <Link href={`/tickets/${x.key}`}>{x.key}</Link> {x.title}{" "}
                      <small style={{ display: "inline" }}>· {(t.tickets.statuses as Record<string, string>)[x.status] ?? x.status}</small>
                    </span>
                  ))}
                </dd></div>
              )}
            </dl>
          )}
          {en && <div className="de-hinweis" role="note"><b>{b.nurDeutsch}</b><span>{b.nurLesen}</span></div>}
          {(q.images ?? []).map((p) => (
            <ZoomBild key={p} src={`/bei-mir/bild/${p}`} alt={b.bildAlt} close={b.bildZu} />
          ))}
          {/* 2-17 / 2-18: the proof of „Fertig melden“ – video to play (also on the iPhone), pictures to enlarge */}
          {q.kind === "aufgabe" && q.status === "zur_freigabe" && q.show_kind === "video" && (q.show_files ?? []).map((p) => (
            <video key={p} className="foto" src={`/bei-mir/nachweis/${p}`} controls playsInline preload="metadata" />
          ))}
          {q.kind === "aufgabe" && q.status === "zur_freigabe" && q.show_kind === "bilder" && (q.show_files ?? []).map((p) => (
            <ZoomBild key={p} src={`/bei-mir/nachweis/${p}`} alt={b.fertig.bildAlt} close={b.bildZu} />
          ))}
          {/* 2-16: back with a marked spot – the picture with the spot for IT & KI */}
          {q.kind === "aufgabe" && q.status !== "zur_freigabe" && q.return_text && q.return_mark && (
            <div style={{ position: "relative", maxWidth: 520 }} aria-label={b.frei.stelle}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className="foto" src={`/bei-mir/nachweis/${q.return_mark.file}`} alt={b.frei.stelle} style={{ display: "block", width: "100%" }} />
              <span aria-hidden style={{ position: "absolute", left: `${q.return_mark.x}%`, top: `${q.return_mark.y}%`, width: 26, height: 26,
                marginLeft: -13, marginTop: -13, borderRadius: "50%", border: "3px solid #dc2626", background: "rgba(220,38,38,.15)" }} />
            </div>
          )}
          {q.more_context && !q.followup_at && (
            <MoreToggle open={b.mehr} close={b.weniger}>
              <div className="mehrtext"><div style={{ whiteSpace: "pre-wrap" }} {...tr}>{q.more_context}</div></div>
            </MoreToggle>
          )}
          {pairs.length > 0 && !(q.followup_at && pairs.length === 1 && !pairs[0][1]) && (
            <MoreToggle open={b.frueher} close={b.frueherZu}>
              <div className="paare">{pairs.map(([fr, an], i) => <div key={i}><b {...tr}>{fr}</b>{an.includes("@") ? withMail(an) : <span {...tr}>{an}</span>}</div>)}</div>
            </MoreToggle>
          )}
        </AutoTranslate>
        {between}
        <DetailActions
          mode={v.mode}
          id={q.id}
          back={back}
          choices={v.choices}
          purchase={buy ? { id: buy.id, recurring: buy.recurring } : null}
          aendernHref={`/bei-mir?aendern=${q.id}`}
          rfrageHref={r === "it" && q.kind !== "info" ? `/bei-mir?rfrage=${q.id}` : undefined}
          tag={tag}
          frei={{ pics: q.show_kind === "bilder" ? (q.show_files ?? []).map((f) => ({ file: f, src: `/bei-mir/nachweis/${f}` })) : [], t: b.frei }}
          task={{ important: !!q.important, canEarlier: q.status === "in_arbeit", rows: q.plan ?? [], today: berlinDay(now), t: b.plan }}
          neu={{ href: `/bei-mir?tagneu=${q.id}`, urgent: !!q.urgent_reason, ja: b.tag.jaKlappt,
                 fertigHref: `/bei-mir?fertig=${q.id}`, fertig: b.fertig.fertigMelden,
                 tagLabel: q.urgent_reason ? b.tag.neueZeit : b.tag.neuerTag, neinLabel: q.urgent_reason ? b.tag.neinZeit : b.tag.neinTag }}
          t={actionT}
        />
      </>
    );
  };

  // ---------- 1-15: Antwort ändern ----------
  const aendern = (q: Question) => {
    const buy = purchaseOf(q);
    const jn = q.answer_kind !== "auswahl";
    const isJa = q.answer_kind === "ja" || q.answer_kind === "ja_zusatz";
    const lang = locale === "de" ? MONTHS_DE : MONTHS_EN;
    const now = new Date();
    const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0)).toISOString();
    const folgen: [string, string][] = buy?.booked_at
      ? [
          [b.schonPassiert, (buy.recurring ? b.f.gebuchtAm : b.f.gekauftAm).replace("{d}", fmtDate(buy.booked_at))],
          [b.kostetDich, buy.recurring ? b.eurFuer.replace("{e}", eur(buy.amount)).replace("{m}", lang[Number(ymOf(now).slice(5)) - 1]) : eur(buy.amount)],
          [b.danach, buy.recurring ? b.kuendigungZum.replace("{d}", fmtDate(end)) : b.itKlaert],
        ]
      : [[b.schonPassiert, b.nochNichts], [b.danach, b.itSiehtSofort]];
    const others = jn ? [] : (q.choices ?? []).filter((c) => c !== q.answer_text);
    return (
      <>
        <div className="t-kopf"><Link href={href("ich", `f=${q.id}`)}>{b.zurueck}</Link></div>
        <div className="t-inhalt z-frage">
          <div className="t-marke"><i className="zei" aria-hidden="true">?</i>{b.art.frage}</div>
          <h3>{jn ? (isJa ? b.jaInNein : b.neinInJa) : b.stattdessen}</h3>
          <div className="regelkarte">
            {q.title}
            <small>{b.bisher.replace("{a}", answerText(q, vt)).replace("{d}", q.answered_at ? fmtDate(q.answered_at) : "")}</small>
          </div>
          <dl className="fakten">{folgen.map(([n, w]) => <div key={n}><dt>{n}</dt><dd>{w}</dd></div>)}</dl>
        </div>
        <form action={answerQuestion} className="t-unten">
          <input type="hidden" name="id" value={q.id} />
          <input type="hidden" name="back" value={href("ich")} />
          <input type="hidden" name="wechsel" value="1" />
          <div className="s-kopf"><b>{jn ? b.warumFrei : b.neueAntwort}</b><Link href={href("ich", `f=${q.id}`)}>{b.abbrechen}</Link></div>
          {jn ? (
            <>
              <textarea name="text" rows={2} className="feld" placeholder={b.hierSchreiben} />
              <PendingButton className="kn h" name="kind" value={isJa ? "nein" : "ja"}>{isJa ? b.aufNein : b.aufJa}</PendingButton>
              <Link href={href("ich", `f=${q.id}`)} className="kn">{isJa ? b.beiJa : b.beiNein}</Link>
            </>
          ) : (
            <>
              <input type="hidden" name="kind" value="auswahl" />
              {others.map((c, i) => <PendingButton key={c} className={`kn${i === 0 ? " h" : ""}`} name="text" value={c}>{c}</PendingButton>)}
            </>
          )}
        </form>
      </>
    );
  };

  // ---------- 2-08 (used from step 1 on): Rückfrage of IT & KI with one or two ready answers (A4) ----------
  const rfrage = (q: Question) => (
    <>
      <div className="t-kopf"><Link href={href("ich", `f=${q.id}`)}>{b.zurueck}</Link></div>
      <form action={answerQuestion} id="rf" className="t-inhalt z-frage">
        <input type="hidden" name="id" value={q.id} />
        <input type="hidden" name="back" value={href("ich", `f=${q.id}`)} />
        <input type="hidden" name="kind" value="rueckfrage" />
        <div className="t-marke"><i className="zei" aria-hidden="true">{ZEI[artOf(q)]}</i>{b.art[artOf(q)]}</div>
        <h3>{q.title}</h3>
        <p className="f-titel">{b.rf.deine}</p>
        <textarea name="text" rows={2} className="feld" placeholder={b.rf.ph} required />
        <p className="f-titel">{b.rf.antworten}</p>
        <input name="w1" className="feld ein" placeholder={b.rf.w1} autoComplete="off" required />
        <input name="w2" className="feld ein" placeholder={b.rf.w2} autoComplete="off" />
        <p className="ruhe li">{b.rf.hint}</p>
      </form>
      <div className="t-unten">
        <PendingButton className="kn h" form="rf">{b.rf.send}</PendingButton>
        <Link href={href("ich", `f=${q.id}`)} className="kn">{b.abbrechen}</Link>
      </div>
    </>
  );

  // ---------- 2-06 / 2-07: choose the day (or today's hour for an urgent task) ----------
  const tagWahl = (q: Question, neu = false) => {
    const urgent = !!q.urgent_reason;
    // 2-12: the day committed so far cannot be chosen again
    const was = neu && q.due_at ? berlinDay(new Date(q.due_at)) : "";
    const today = berlinDay(now);
    // from this week's Monday, eight weeks, Monday to Friday
    const wd = new Date(`${today}T12:00:00Z`).getUTCDay();
    const monday = plusDays(today, -((wd + 6) % 7));
    const days = [];
    for (let i = 0; i < 56; i++) {
      const d = plusDays(monday, i);
      const w = new Date(`${d}T12:00:00Z`).getUTCDay();
      if (w === 0 || w === 6) continue;
      const date = new Date(`${d}T12:00:00Z`);
      const first = i === 0 || d.endsWith("-01") || (date.getUTCDate() <= 3 && w === 1);
      days.push({
        day: d, iso: berlinIso(d, 18), today: d === today, off: d < today || !isWorking(d, holidays) || (!urgent && d === was),
        short: String(date.getUTCDate()), month: first ? date.toLocaleDateString(loc, { month: "short", timeZone: "UTC" }).replace(".", "") : undefined,
        label: untilLabel({ day: d, hour: 18 }, false, now, loc, b.tag).replace(/^\S+\s/, ""),
      });
    }
    const nowH = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone: "Europe/Berlin" }).format(now));
    const hours: { h: number; iso: string; label?: string }[] = isWorking(today, holidays)
      ? Array.from({ length: 18 - Math.max(8, nowH + 1) + 1 }, (_, k) => Math.max(8, nowH + 1) + k).filter((h) => h <= 18)
          .map((h): { h: number; iso: string; label?: string } => ({ h, iso: berlinIso(today, h) }))
      : [];
    // a new time for an urgent task may also be the next working day
    if (neu && urgent) {
      const nx = nextWorking(today, holidays);
      for (let h = 8; h <= 18; h++) hours.push({ h, iso: berlinIso(nx, h), label: untilLabel({ day: nx, hour: h }, true, now, loc, b.tag) });
    }
    const hoursLeft = hours.filter((x) => !q.due_at || x.iso !== new Date(q.due_at).toISOString());
    return (
      <>
        <div className="t-kopf"><Link href={href("ich", `f=${q.id}`)}>{b.zurueck}</Link></div>
        <TagWahl id={q.id} back={href("ich")} cancel={href("ich", `f=${q.id}`)} urgent={urgent} days={days} hours={hoursLeft} t={b.tag}
          neu={neu ? { grund: b.tag.grund, grundPh: b.tag.grundPh, grundFehlt: b.tag.grundFehlt, tagFehlt: b.tag.tagFehlt, jetzt: b.tag.jetzt, jetztZeit: b.tag.jetztZeit } : undefined}
          head={<>
            <div className="t-marke"><i className="zei" aria-hidden="true">{urgent ? "!" : "+"}</i>{urgent ? b.tag.eilig : b.art.aufgabe}</div>
            {/* 2-12: after "Klappt es morgen?" the heading stays the question; "Zugesagt bis morgen, 18. Dezember." */}
            <h3>{neu && q.check_state === "gefragt" && q.due_at ? checkQuestion(q.due_at, urgent, now, loc, b.tag) : q.title}</h3>
            {neu && q.due_at && <p className="t-kurz">{b.tag.zugesagtSatz.replace("{d}", untilLong(q.due_at, urgent, now, loc, b.tag))}</p>}
          </>} />
      </>
    );
  };

  // ---------- 1-16: Soll das ab jetzt immer gelten? ----------
  const immer = (id: string, satz: string) => (
    <>
      <div className="t-inhalt erst">
        <div className="n-ok"><span className="l-haken">✓</span><span>{b.schonGesendet}</span></div>
        <h3>{b.immerTitel}</h3>
        {sp.edit ? null : <div className="regelkarte">{withMail(satz)}</div>}
      </div>
      {sp.edit ? (
        <form action={ruleFromAnswer} className="t-unten">
          <input type="hidden" name="id" value={id} />
          <textarea name="text" rows={3} className="feld" defaultValue={satz} required />
          <PendingButton className="kn h">{b.speichern}</PendingButton>
        </form>
      ) : (
        <div className="t-unten">
          <form action={ruleFromAnswer}>
            <input type="hidden" name="id" value={id} />
            <input type="hidden" name="text" value={satz} />
            <PendingButton className="kn h">{b.jaImmer}</PendingButton>
          </form>
          <form action={ruleFromAnswer}>
            <input type="hidden" name="id" value={id} />
            <input type="hidden" name="mode" value="nein" />
            <PendingButton className="kn">{b.nurDiesmal}</PendingButton>
          </form>
          <Link className="kn" href={`/bei-mir?immer=${id}&satz=${encodeURIComponent(satz)}&edit=1`}>{b.textAendern}</Link>
        </div>
      )}
    </>
  );

  // ---------- the list (1-01, 1-02) ----------
  const group = (q: Question) => (lesen(q) ? b.grLesen : r === "gf" ? b.grAntwort : b.grTun);
  const liste = (
    <AutoTranslate key={`${locale}-${ich.map((q) => q.id + (q.updated_at ?? "")).join(",")}`} active={en} busyLabel={b.uebersetzen} className="s-inhalt">
      <div className="kopfz"><h3>{b.beiMir}</h3><Link className="lupe md:hidden" href={href("such")}>{b.suchen}</Link></div>
      {banner}
      <PushToggle quiet t={tq.push} />
      {ich.length === 0 ? (
        <div className="l-ende"><span className="l-haken">✓</span><h3>{b.leerTitel}</h3><p>{b.leerText}</p></div>
      ) : (
        <>
          {ich.length > 1 && <Link href={walkUrl(ich.length, [])} className="kn h lauf">{b.lauf}</Link>}
          {ich.map((q, i) => {
            const g = group(q);
            const head = i === 0 || group(ich[i - 1]) !== g;
            const a = q.kind === "aufgabe" && q.urgent_reason ? "eilig" : artOf(q);
            const age = lesen(q) ? "" : sinceText(q.with_since, new Date(), b.seitGestern, b.seitDatum, fmtDate);
            return (
              <div key={q.id} style={{ display: "contents" }}>
                {head && <h4 className="gr"><span>{g}</span>{ich.filter((x) => group(x) === g).length}</h4>}
                <Link href={href("ich", `f=${q.id}`)} className={`ball z-${a}${selected?.id === q.id ? " gewaehlt" : ""}`}>
                  <i className="zei" aria-hidden="true">{a === "eilig" ? "!" : ZEI[a]}</i>
                  <span><span {...(en ? { "data-tr": "" } : {})}>{q.followup_at && withWhom(q) === me ? q.followup_text : q.title}</span><small>{a === "eilig" ? b.tag.eilig : b.art[a]}{age}</small></span>
                  <em className="pf" aria-hidden="true">›</em>
                </Link>
              </div>
            );
          })}
        </>
      )}
      {naechste.length > 0 && (
        <>
          <h4 className="gr"><span>{b.tag.naechstes}</span></h4>
          {naechste.map((q) => (
            <Link key={q.id} href={href("ich", `f=${q.id}`)} className="treffer">
              <span className="t-o"><span {...(en ? { "data-tr": "" } : {})}>{q.title}</span>
                <em>{untilLabel({ day: berlinDay(new Date(q.due_at ?? "")), hour: Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone: "Europe/Berlin" }).format(new Date(q.due_at ?? ""))) }, !!q.urgent_reason, now, loc, b.tag).replace(/^\S+/, (x) => x.toLowerCase())}</em></span>
            </Link>
          ))}
        </>
      )}
    </AutoTranslate>
  );

  const erledigtListe = (
    <div className="s-inhalt">
      <div className="kopfz"><h3>{b.erledigtTitel}</h3></div>
      {done.length === 0 ? (
        <p className="ruhe li">{b.erledigtLeer}</p>
      ) : (
        done.map((q) => {
          const a = artOf(q);
          return (
            <Link key={q.id} href={`/bei-mir?erledigt=1&f=${q.id}`} className={`ball z-${a}${sp.f === q.id ? " gewaehlt" : ""}`}>
              <i className="zei" aria-hidden="true">{ZEI[a]}</i>
              <span>{q.title}<small>{b.art[a]} · {b.erledigtAm.replace("{d}", fmtDate(q.updated_at ?? q.created_at))}</small></span>
              <em className="pf" aria-hidden="true">›</em>
            </Link>
          );
        })
      )}
    </div>
  );

  // ---------- 1-22 / 1-23: Regeln ----------
  let regeln: React.ReactNode = null;
  if (tab === "regeln") {
    const { data: rl } = await supabase.from("ticket_rules").select("id, text, active, created_at, key").eq("active", true).order("created_at").order("key", { nullsFirst: false });
    // both starting rules have the same time; "grenzen" before "monatlich" as in 1-22
    const rules = (rl ?? []) as Rule[];
    const open1 = sp.regel && sp.regel !== "neu" ? rules.find((x) => x.id === sp.regel) : undefined;
    const vom = (d: string) => b.vom.replace("{d}", fmtDate(d));
    regeln = isGf && open1 ? (
      <>
        <div className="t-kopf"><Link href={href("regeln")}>{b.zurueck}</Link></div>
        <div className="t-inhalt">
          <h3>{b.regelnTitel}</h3>
          <div className="regelkarte">{withMail(open1.text)}</div>
          <p className="ruhe li">{vom(open1.created_at)}</p>
        </div>
        <form action={setRule} className="t-unten">
          <input type="hidden" name="id" value={open1.id} />
          <input type="hidden" name="active" value="on" />
          <div className="s-kopf"><b>{b.regelAendern}</b><Link href={href("regeln")}>{b.abbrechen}</Link></div>
          <textarea name="text" rows={3} className="feld" defaultValue={open1.text} required />
          <PendingButton className="kn h">{b.speichern}</PendingButton>
        </form>
      </>
    ) : isGf && sp.regel === "neu" ? (
      <>
        <div className="t-kopf"><Link href={href("regeln")}>{b.zurueck}</Link></div>
        <div className="t-inhalt"><h3>{b.regelnTitel}</h3></div>
        <form action={addRule} className="t-unten">
          <div className="s-kopf"><b>{b.neueRegel}</b><Link href={href("regeln")}>{b.abbrechen}</Link></div>
          <textarea name="text" rows={3} className="feld" placeholder={b.hierSchreiben} required />
          <PendingButton className="kn h">{b.speichern}</PendingButton>
        </form>
      </>
    ) : (
      <>
      <div className="t-kopf md:hidden"><Link href={href("mehr")}>{b.zurueck}</Link></div>
      <div className="s-inhalt">
        <div className="kopfz"><h3>{b.regelnTitel}</h3></div>
        {banner}
        {rules.map((x) =>
          isGf ? (
            <Link key={x.id} className="regel" href={href("regeln", `regel=${x.id}`)}>{withMail(x.text)}<small>{vom(x.created_at)}</small></Link>
          ) : (
            <div key={x.id} className="regel">{withMail(x.text)}<small>{vom(x.created_at)}</small></div>
          ),
        )}
        {isGf && <Link className="f-hilfe" href={href("regeln", "regel=neu")}>{b.neueRegelPlus}</Link>}
      </div>
      </>
    );
  }

  // ---------- 1-24: Geld ----------
  let geld: React.ReactNode = null;
  if (tab === "geld") {
    const [{ data: pb }, { data: st }] = await Promise.all([
      supabase.from("it_purchases").select("id, what, amount, recurring, decided, status, created_at, ends_on").order("created_at", { ascending: false }).limit(1000),
      supabase.from("ticket_settings").select("month_limit").eq("id", 1).maybeSingle(),
    ]);
    const buys = ((pb ?? []) as Buy[]).filter((x) => ["genehmigt", "gebucht", "rueckgaengig", "gekuendigt", "bleibt"].includes(x.status));
    const per = (["monat", "quartal", "jahr", "gesamt"] as const).find((x) => x === sp.per) ?? "monat";
    const nowYm = ymOf(new Date());
    const keyOf = (ym: string) => (per === "monat" ? ym : per === "quartal" ? `${ym.slice(0, 4)}-Q${Math.ceil(Number(ym.slice(5)) / 3)}` : per === "jahr" ? ym.slice(0, 4) : "alle");
    const cur = sp.p && keyOf(nowYm).length === sp.p.length ? sp.p : keyOf(nowYm);
    const firstYm = buys.length ? buys.map((x) => ymOf(x.created_at)).sort()[0] : nowYm;
    // months in the period, up to today
    const months: string[] = [];
    for (let y = Number(firstYm.slice(0, 4)), mo = Number(firstYm.slice(5)); `${y}-${String(mo).padStart(2, "0")}` <= nowYm; mo === 12 ? (y++, (mo = 1)) : mo++) {
      const ym = `${y}-${String(mo).padStart(2, "0")}`;
      if (keyOf(ym) === cur) months.push(ym);
    }
    // a monthly one counts in every month from its start until it ends
    const inMonth = (x: Buy, ym: string) =>
      x.recurring ? ymOf(x.created_at) <= ym && (!x.ends_on || ymOf(x.ends_on) >= ym) : ymOf(x.created_at) === ym;
    const sum = (f: (x: Buy) => boolean) => months.reduce((s, ym) => s + buys.filter((x) => f(x) && inMonth(x, ym)).reduce((a, x) => a + Number(x.amount), 0), 0);
    const allein = sum((x) => x.decided === "selbst");
    const mitJa = sum((x) => x.decided !== "selbst");
    const weiter = buys.filter((x) => x.recurring && (!x.ends_on || ymOf(x.ends_on) > nowYm)).reduce((a, x) => a + Number(x.amount), 0);
    const limit = Number(st?.month_limit ?? 200);
    const posten = buys.filter((x) => months.some((ym) => inMonth(x, ym)));
    const lang = locale === "de" ? MONTHS_DE : MONTHS_EN;
    const title =
      per === "monat" ? `${lang[Number(cur.slice(5)) - 1]} ${cur.slice(0, 4)}`
      : per === "quartal" ? b.quartal.replace("{q}", cur.slice(-1)).replace("{y}", cur.slice(0, 4))
      : per === "jahr" ? cur
      : b.seit.replace("{m}", lang[Number(firstYm.slice(5)) - 1]).replace("{y}", firstYm.slice(0, 4));
    // pager: one step back / forward, not into the future and not before the first purchase
    const keys = [...new Set((() => {
      const l: string[] = [];
      for (let y = Number(firstYm.slice(0, 4)), mo = Number(firstYm.slice(5)); `${y}-${String(mo).padStart(2, "0")}` <= nowYm; mo === 12 ? (y++, (mo = 1)) : mo++) l.push(keyOf(`${y}-${String(mo).padStart(2, "0")}`));
      return l;
    })())];
    const i = keys.indexOf(cur);
    const prev = i > 0 ? keys[i - 1] : null;
    const next = i >= 0 && i < keys.length - 1 ? keys[i + 1] : null;
    const perHref = (p: string, k?: string | null) => href("geld", `per=${p}${k ? `&p=${k}` : ""}`);
    geld = (
      <>
      <div className="t-kopf md:hidden"><Link href={href("mehr")}>{b.zurueck}</Link></div>
      <div className="s-inhalt">
        <div className="kopfz"><h3>{b.geldTitel}</h3></div>
        <div className="per">
          {(["monat", "quartal", "jahr", "gesamt"] as const).map((p) => (
            <Link key={p} href={perHref(p)} className={per === p ? "an" : ""}>{b.per[p]}</Link>
          ))}
        </div>
        {per !== "gesamt" && (
          <div className="pager">
            {prev ? <Link href={perHref(per, prev)} aria-label={b.zurueckKurz}>‹</Link> : <button disabled aria-label={b.zurueckKurz}>‹</button>}
            <h3>{title}</h3>
            {next ? <Link href={perHref(per, next)} aria-label={b.weiterKurz}>›</Link> : <button disabled aria-label={b.weiterKurz}>›</button>}
          </div>
        )}
        {per === "gesamt" && <div className="pager"><span /><h3>{title}</h3><span /></div>}
        <div className="topf">
          <div><span>{b.allein}</span><b>{per === "monat" ? b.vonX.replace("{a}", eur(allein)).replace("{b}", eur(limit)) : eur(allein)}</b></div>
          {per === "monat" && <span className="balken"><i style={{ width: `${Math.min(100, (allein / limit) * 100)}%` }} /></span>}
          <div><span>{b.mitJa}</span><b>{eur(mitJa)}</b></div>
          <div><span>{b.zusammen}</span><b>{eur(allein + mitJa)}</b></div>
          <div><span>{b.laeuft}</span><b>{eur(weiter)}</b></div>
        </div>
        {posten.map((x) => (
          <div key={x.id} className="posten">
            <span>{x.what}<small>{(x.decided === "selbst" ? b.itAllein : b.vonDir).replace("{d}", fmtDate(x.created_at))}</small></span>
            <b>{eur(x.amount)}{x.recurring && <small>{b.imMonat}</small>}</b>
          </div>
        ))}
      </div>
      </>
    );
  }

  // ---------- 4-11 to 4-14: Suchen (built early, Caleb 17.12.) ----------
  let suche: React.ReactNode = null;
  if (tab === "such") {
    const q = (sp.q ?? "").trim().slice(0, 200);
    const short = (d: string) => new Date(d).toLocaleDateString(loc, { day: "numeric", month: "short", timeZone: "Europe/Berlin" }).replace(/\.$/, "");
    const treffer = (key: string, link: string, title: string, right: string) => (
      <Link key={key} className="treffer" href={link}><span className="t-o"><span>{title}</span><em>{right}</em></span></Link>
    );
    const sv = b.such;
    let e: React.ReactNode;
    if (!q) {
      // "Zuletzt beantwortet": questions of IT & KI with an answer, newest answer first
      const { data: z } = await supabase
        .from("ticket_questions").select(Q_SELECT).or(`asked_by.eq.${me},asked_to.eq.${me}`)
        .not("answer_kind", "is", null).order("answered_at", { ascending: false }).limit(4);
      const last = (z ?? []) as unknown as Question[];
      e = (
        <>
          <p className="klein-t">{sv.beispiel}</p>
          <div className="bsp-w">
            {(sv.bsp as string[]).slice(isGf ? 0 : 1).map((x) => <Link key={x} href={href("such", `q=${encodeURIComponent(x)}`)}>{x}</Link>)}
          </div>
          {last.length > 0 && <p className="klein-t">{sv.zuletzt}</p>}
          {last.map((x) => treffer(x.id, `/bei-mir?f=${x.id}`, x.title, answerText(x, vt)))}
        </>
      );
    } else {
      const [{ data: qs }, { data: tk }, { data: rl }] = await Promise.all([
        supabase.from("ticket_questions").select(Q_SELECT).or(`asked_by.eq.${me},asked_to.eq.${me}`).order("created_at", { ascending: false }).limit(500),
        supabase.from("it_tickets").select("id, key, title, description, status, created_at, done_at").is("deleted_at", null).order("created_at", { ascending: false }).limit(1000),
        supabase.from("ticket_rules").select("text").eq("active", true),
      ]);
      const hits = find(q, (qs ?? []) as unknown as Question[], (tk ?? []) as STicket[]);
      const rule = !hits.length || hits[0].n < 3 ? ruleFor(q, (rl ?? []) as { text: string }[]) : undefined;
      const top = hits.length ? hits.filter((h) => h.n === hits[0].n) : [];
      const link = (h: (typeof hits)[number]) =>
        h.kind === "frage" ? treffer(h.q.id, `/bei-mir?f=${h.q.id}`, h.q.title, short(h.at)) : treffer(h.t.id, `/tickets/${h.t.key}`, h.t.title, short(h.at));
      const say = (x: string) => <div className="antwort"><small>{b.oliviaKi}</small>{withMail(x)}</div>;
      if (rule) e = say((isGf ? sv.deineRegel : sv.dieRegel) + rule.text);
      else if (!hits.length) e = say(sv.nichts);
      else if (top.length > 1) e = <>{say(sv.mehrere.replace("{n}", String(top.length)))}{top.slice(0, 8).map(link)}</>;
      else {
        const more = hits.slice(1, 3).filter((h) => h.n >= 3);
        e = (
          <>
            {say(sentence(hits[0], me, isGf, sv.satz, fmtDate, withWhom))}
            <p className="klein-t">{sv.diesesTicket}</p>
            {link(hits[0])}
            {more.length > 0 && <p className="klein-t">{sv.vielleicht}</p>}
            {more.map(link)}
          </>
        );
      }
    }
    suche = (
      <>
        <div className="t-kopf md:hidden"><Link href={href("ich")}>{b.zurueck}</Link></div>
        <div className="s-inhalt">
          <div className="kopfz"><h3>{b.suchen}</h3></div>
          <form className="such" action="/bei-mir" method="get">
            <input type="hidden" name="tab" value="such" />
            <input name="q" defaultValue={q} placeholder={sv.ph} autoComplete="off" enterKeyHint="search" aria-label={b.suchen} />
            <button type="submit" aria-label={sv.fragen}>→</button>
          </form>
          {e}
        </div>
      </>
    );
  }

  // ---------- frame: laptop tabs on top, phone bar at the bottom ----------
  const count = ich.length;
  const tabs = (
    <nav className="lap-o" aria-label={b.beiMir}>
      <Link href={href("ich")} className={tab === "ich" ? "an" : ""}>{b.beiMir}{count > 0 && <i>{count}</i>}</Link>
      <Link href={href("regeln")} className={tab === "regeln" ? "an" : ""}>{b.regeln}</Link>
      <Link href={href("geld")} className={tab === "geld" ? "an" : ""}>{b.geld}</Link>
      <span className="frei" />
      <Link href={href("such")} className={tab === "such" ? "an" : ""}>{b.suchen}</Link>
      <Link href="/bei-mir/neu" className="plus">{b.neuKnopf}</Link>
    </nav>
  );
  const phoneNav = (
    <nav className="l-nav drei3 bm-unten" aria-label={b.beiMir}>
      <Link href={href("ich")} className={tab === "ich" ? "an" : ""}>{b.beiMir}{count > 0 && <i>{count}</i>}</Link>
      <Link href="/bei-mir/neu" className="plus">{b.neuKnopf}</Link>
      <Link href={href("mehr")} className={tab !== "ich" && tab !== "such" ? "an" : ""}>{b.regelnGeld}</Link>
    </nav>
  );

  let body: React.ReactNode;
  if (sp.immer) {
    body = <div className="lap-k eine"><div>{immer(sp.immer, sp.satz ?? "")}</div></div>;
  } else if (sp.aendern && selected) {
    body = <div className="lap-k eine"><div>{aendern(selected)}</div></div>;
  } else if (sp.rfrage && selected) {
    body = <div className="lap-k eine"><div>{rfrage(selected)}</div></div>;
  } else if (sp.tag && selected && selected.kind === "aufgabe" && selected.status === "wartet_auf_tag" && withWhom(selected) === me) {
    body = <div className="lap-k eine"><div>{tagWahl(selected)}</div></div>;
  } else if (sp.fertig && selected && selected.kind === "aufgabe" && ["in_arbeit", "ueberfaellig", "neu_planen"].includes(selected.status)
             && withWhom(selected) === me) {
    // 2-15: „Fertig melden“
    const q = selected;
    const urgent = !!q.urgent_reason;
    body = (
      <div className="lap-k eine"><div>
        <FertigMelden id={q.id} back={href("ich")} cancel={href("ich", `f=${q.id}`)} broken={!!q.broken} urgent={urgent} t={b.fertig}
          head={<>
            <div className="t-marke"><i className="zei" aria-hidden="true">{urgent ? "!" : "+"}</i>{urgent ? b.tag.eilig : b.art.aufgabe}</div>
            <h3>{q.title}</h3>
            {q.due_at && <p className="t-kurz">{b.tag.zugesagtSatz.replace("{d}", untilLong(q.due_at, urgent, now, loc, b.tag))}</p>}
          </>} />
      </div></div>
    );
  } else if (sp.tagneu && selected && selected.kind === "aufgabe" && (selected.status === "in_arbeit" || selected.status === "ueberfaellig")
             && withWhom(selected) === me) {
    body = <div className="lap-k eine"><div>{tagWahl(selected, true)}</div></div>;
  } else if (walkN > 0) {
    const pos = walkN - queue.length;
    const done = Math.max(0, walkN - skips.length - queue.length);
    // demo: ZAHL = Nichts, Eine Sache, Zwei Sachen …
    const words = b.zahlen as string[];
    const n2w = (n: number) => words[n] ?? b.nSachen.replace("{n}", String(n));
    body = (
      <div className="lap-k eine">
        <div>
          {walkCurrent ? (
            <>
              <div className="l-kopf">
                <div className="l-zeile">
                  <Link href={href("ich")}>{b.beenden}</Link>
                  <span>{b.vonN.replace("{i}", String(Math.min(walkN, pos + 1))).replace("{n}", String(walkN))}</span>
                  <Link href={walkUrl(walkN, [...skips, walkCurrent.id])}>{b.spaeter}</Link>
                </div>
                <div className="l-balken" aria-hidden="true">
                  {Array.from({ length: walkN }, (_, k) => <i key={k} className={k < pos ? "voll" : k === pos ? "jetzt" : ""} />)}
                </div>
              </div>
              {detail(walkCurrent, undoBar)}
            </>
          ) : (
            <>
              <div className="l-ende">
                <span className="l-haken">✓</span>
                <h3>{b.einmalDurch}</h3>
                <p>
                  {b.nErledigt.replace("{n}", n2w(done))}
                  {skips.length > 0 ? " " + b.nSpaeter.replace("{n}", n2w(skips.length)) : ""}
                </p>
              </div>
              {undoBar}
              <div className="t-unten"><Link href={href("ich")} className="kn h">{b.zurueckZuBeiMir}</Link></div>
            </>
          )}
        </div>
      </div>
    );
  } else if (sp.erledigt) {
    body = (
      <div className="lap-k" data-offen={sp.f ? "1" : "0"}>
        <div className="lap-liste">{erledigtListe}</div>
        <div className="lap-t">
          {selected ? (
            <>
              <div className="t-kopf md:hidden"><Link href="/bei-mir?erledigt=1">{b.zurueck}</Link></div>
              {detail(selected)}
            </>
          ) : (
            <div className="leer" />
          )}
        </div>
      </div>
    );
  } else if (tab === "such") {
    body = <div className="lap-k eine"><div>{suche}</div></div>;
  } else if (tab === "mehr") {
    // phone, third button until step 4 brings "Aufgaben der IT": the way to Regeln and Geld
    body = (
      <div className="lap-k eine">
        <div>
          <div className="s-inhalt">
            <div className="kopfz"><h3>{b.regelnGeld}</h3></div>
            <Link className="regel" href={href("regeln")}>{b.regeln}</Link>
            <Link className="regel" href={href("geld")}>{b.geld}</Link>
          </div>
        </div>
      </div>
    );
  } else if (tab === "regeln") {
    body = <div className="lap-k eine"><div>{regeln}</div></div>;
  } else if (tab === "geld") {
    body = <div className="lap-k eine"><div>{geld}</div></div>;
  } else {
    body = (
      <div className="lap-k" data-offen={sp.f ? "1" : "0"}>
        <div className="lap-liste">
          {liste}
          {undoBar}
        </div>
        <div className="lap-t">
          {selected ? (
            <>
              <div className="t-kopf md:hidden"><Link href={href("ich")}>{b.zurueck}</Link></div>
              {detail(selected)}
            </>
          ) : (
            <div className="leer" />
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="v2 lap bm" data-r={r}>
      <div className="lap-r">
        {tabs}
        {body}
        {!(sp.f || walkN > 0 || sp.aendern || sp.rfrage || sp.immer || sp.tag || sp.tagneu || sp.fertig) && phoneNav}
      </div>
    </div>
  );
}
