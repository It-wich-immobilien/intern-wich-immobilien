"use server";
// Questions on a ticket between management and IT & KI (WICH-26.1): ask, answer with one tap, follow-up, seen,
// and the phone registration. Every rule is checked again in the database (functions question_*).
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getViewer } from "@/lib/shell/viewer";
import { sendPendingPush } from "@/lib/push/send";
import { vapidKeys } from "@/lib/push/webpush";
import { applyMoney, draftWithOlivia, forWriter, toGerman, translateDraft, type Draft, type DraftEn, type Fact } from "@/lib/questions/olivia";
import { serviceClient } from "@/lib/supabase/service";

function code(message: string) {
  if (message.includes("act as not allowed")) return "previewOnly";
  if (message.includes("reason required")) return "reasonRequired";
  if (message.includes("missing fields")) return "missingFields";
  if (message.includes("cost missing")) return "costMissing";
  if (message.includes("cost details missing")) return "costDetailsMissing";
  if (message.includes("withdraw expired")) return "withdrawExpired";
  if (message.includes("undo expired")) return "undoExpired";
  if (message.includes("too many choices")) return "tooManyChoices";
  if (message.includes("invalid answer")) return "invalidAnswer";
  if (message.includes("not allowed")) return "notAllowed";
  return "generic";
}

// "Ansicht als …": only in full test mode, like the other ticket actions
async function actingFor(): Promise<{ as: string | null; blocked: boolean }> {
  const viewer = await getViewer();
  if (!viewer?.actingAs) return { as: null, blocked: false };
  if (viewer.actingAs.isPlaceholder) return { as: null, blocked: true };
  return viewer.actMode === "full" ? { as: viewer.actingAs.id, blocked: false } : { as: null, blocked: true };
}

// only relative addresses inside Wich Intern
const back = (v: FormDataEntryValue | null, fallback: string) => {
  const s = String(v ?? "");
  return s.startsWith("/") && !s.startsWith("//") ? s : fallback;
};
const withParam = (url: string, key: string, value: string) => {
  const [path, hash] = url.split("#");
  return `${path}${path.includes("?") ? "&" : "?"}${key}=${encodeURIComponent(value)}${hash ? `#${hash}` : ""}`;
};

async function afterChange() {
  revalidatePath("/", "layout");
  // send the phone messages AFTER the answer went back to the browser: the click feels instant,
  // and a slow push service never blocks it. Missed ones are sent by the scheduled job (/api/cron).
  after(async () => {
    try {
      await sendPendingPush();
    } catch (e) {
      console.error("[push]", e instanceof Error ? e.message : e);
    }
  });
}

export async function answerQuestion(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  const to = back(formData.get("back"), "/bei-mir");
  const { as, blocked } = await actingFor();
  if (blocked) redirect(withParam(to, "frageFehler", "previewOnly"));
  const kind = String(formData.get("kind") ?? "");
  const text = String(formData.get("text") ?? "");
  const supabase = await createClient();
  let immer: string | null = null;
  let error: { message: string } | null = null;
  if (kind === "rueckfrage") {
    // A4: IT & KI gives one or two ready answers (w1*, w2); the management writes freely
    const choices = [formData.get("w1"), formData.get("w2")].map((x) => String(x ?? "").trim()).filter(Boolean);
    // A4: the field takes one question as typed – Olivia only works at "+ Neu" (olivia.md, Niclas 24.12.)
    ({ error } = await supabase.rpc("question_followup", { p_question: id, p_text: text.trim(), p_as: as, p_choices: choices }));
  } else if (kind === "bitte_ok" || kind === "bitte_nein") {
    ({ error } = await supabase.rpc("question_bitte_done", { p_question: id, p_ok: kind === "bitte_ok", p_text: text, p_as: as }));
  } else {
    const r = await supabase.rpc("question_answer", { p_question: id, p_kind: kind, p_text: text, p_as: as });
    error = r.error;
    immer = (r.data as string | null) ?? null;
  }
  if (error) redirect(withParam(to, "frageFehler", code(error.message)));
  await afterChange();
  // 1-16: "immer" in the answer → ask right away whether it should always apply (G6)
  if (immer) redirect(withParam(withParam("/bei-mir", "immer", id), "satz", immer));
  // the words of the demo (4-bedienen.js): "Ja gesendet.", "Geändert auf Nein.", "Deine Rückfrage ist bei IT & KI." …
  let m = kind === "ja" || kind === "ja_zusatz" || kind === "nein" ? kind : "gesendet";
  if (formData.get("wechsel")) m = kind === "nein" ? "auf_nein" : kind === "ja" ? "auf_ja" : "geaendert";
  if (kind === "rueckfrage") m = (await askerIsMe(supabase, id, as)) ? "rf_it" : "rf_gf";
  if (kind === "bitte_ok" || kind === "bitte_nein") redirect(withParam(to, "m", m));
  // 1-10: the message with "Rückgängig"
  redirect(withParam(withParam(withParam(withParam(to, "rueck", id), "was", kind), "um", String(Date.now())), "m", m));
}

// true when the acting person asked the question (IT & KI side); used for the right message
async function askerIsMe(supabase: Awaited<ReturnType<typeof createClient>>, id: string, as: string | null) {
  const me = as ?? (await supabase.auth.getUser()).data.user?.id ?? "";
  const { data } = await supabase.from("ticket_questions").select("asked_by").eq("id", id).maybeSingle();
  return Boolean(data && data.asked_by === me);
}

// 1-16: "Ja, ab jetzt immer" / "Text ändern" → rule; "Nur dieses Mal" → nothing (G6, G7)
export async function ruleFromAnswer(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  const { as, blocked } = await actingFor();
  if (blocked) redirect(withParam("/bei-mir", "frageFehler", "previewOnly"));
  if (formData.get("mode") === "nein") redirect("/bei-mir?m=diesmal");
  const supabase = await createClient();
  const { error } = await supabase.rpc("question_rule_from_answer", { p_question: id, p_text: String(formData.get("text") ?? ""), p_as: as });
  if (error) redirect(withParam(withParam("/bei-mir", "immer", id), "frageFehler", code(error.message)));
  revalidatePath("/bei-mir");
  redirect("/bei-mir?m=immer");
}

// take an answer back (for 2 minutes, checked in the database) – or something just sent (kind "neu")
export async function undoAnswer(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  const to = back(formData.get("back"), "/bei-mir");
  const { as, blocked } = await actingFor();
  if (blocked) redirect(withParam(to, "frageFehler", "previewOnly"));
  const supabase = await createClient();
  // Z7 (Niclas 24.12.): something just sent is taken back as long as the other side has done nothing,
  // and "+ Neu" opens again with the text (kept in the browser), to send it anew
  if (formData.get("kind") === "neu") {
    const { error } = await supabase.rpc("question_withdraw", { p_question: id, p_as: as });
    if (error) redirect(withParam(to, "frageFehler", code(error.message)));
    await afterChange();
    redirect("/bei-mir/neu?zurueck=1");
  }
  const { error } =
    formData.get("kind") === "rueckfrage"
      ? await supabase.rpc("question_followup_undo", { p_question: id, p_as: as })
      : await supabase.rpc("question_answer_undo", { p_question: id, p_as: as });
  if (error) redirect(withParam(to, "frageFehler", code(error.message)));
  await afterChange();
  redirect(withParam(to, "m", "zurueckgeholt"));
}

export async function answerFollowup(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  const to = back(formData.get("back"), "/bei-mir");
  const { as, blocked } = await actingFor();
  if (blocked) redirect(withParam(to, "frageFehler", "previewOnly"));
  const supabase = await createClient();
  const { error } = await supabase.rpc("question_followup_answer", { p_question: id, p_text: String(formData.get("text") ?? ""), p_as: as });
  if (error) redirect(withParam(to, "frageFehler", code(error.message)));
  // demo: the management answering gets "Gesendet.", IT & KI answering "Antwort gesendet."
  const it = await askerIsMe(supabase, id, as);
  await afterChange();
  redirect(withParam(to, "m", it ? "antwort" : "gesendet"));
}

export async function markSeen(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  const to = back(formData.get("back"), "/bei-mir");
  const { as, blocked } = await actingFor();
  if (blocked) redirect(withParam(to, "frageFehler", "previewOnly"));
  const supabase = await createClient();
  const { error } = await supabase.rpc("question_seen", { p_question: id, p_as: as });
  if (error) redirect(withParam(to, "frageFehler", code(error.message)));
  revalidatePath("/", "layout");
  redirect(withParam(to, "m", "gesehen"));
}

export async function bookPurchase(formData: FormData) {
  const to = back(formData.get("back"), "/bei-mir");
  const { as, blocked } = await actingFor();
  if (blocked) redirect(withParam(to, "frageFehler", "previewOnly"));
  const supabase = await createClient();
  const pid = String(formData.get("id") ?? "");
  const { error } = await supabase.rpc("purchase_booked", { p_purchase: pid, p_as: as });
  if (error) redirect(withParam(to, "frageFehler", code(error.message)));
  const { data: pu } = await supabase.from("it_purchases").select("recurring").eq("id", pid).maybeSingle();
  revalidatePath("/", "layout");
  redirect(withParam(to, "m", pu?.recurring ? "gebucht" : "gekauft"));
}

// "Ja" became "Nein" after booking (A10): IT & KI reports how it was undone
export async function undoPurchase(formData: FormData) {
  const to = back(formData.get("back"), "/bei-mir");
  const { as, blocked } = await actingFor();
  if (blocked) redirect(withParam(to, "frageFehler", "previewOnly"));
  const supabase = await createClient();
  const { error } = await supabase.rpc("purchase_undo", { p_purchase: String(formData.get("id") ?? ""), p_result: String(formData.get("result") ?? ""), p_as: as });
  if (error) redirect(withParam(to, "frageFehler", code(error.message)));
  await afterChange();
  redirect(withParam(to, "m", "gesendet"));
}

export async function setRule(formData: FormData) {
  const to = "/bei-mir?tab=regeln";
  const { as, blocked } = await actingFor();
  if (blocked) redirect(withParam(to, "frageFehler", "previewOnly"));
  const supabase = await createClient();
  const { error } = await supabase.rpc("ticket_rule_set", {
    p_rule: String(formData.get("id") ?? ""),
    p_text: String(formData.get("text") ?? ""),
    p_active: formData.get("active") === "on",
    p_as: as,
  });
  if (error) redirect(withParam(to, "frageFehler", code(error.message)));
  revalidatePath("/bei-mir");
  redirect(withParam(to, "m", "gespeichert"));
}

export async function addRule(formData: FormData) {
  const to = "/bei-mir?tab=regeln";
  const { as, blocked } = await actingFor();
  if (blocked) redirect(withParam(to, "frageFehler", "previewOnly"));
  const supabase = await createClient();
  const { error } = await supabase.rpc("ticket_rule_add", { p_text: String(formData.get("text") ?? ""), p_as: as });
  if (error) redirect(withParam(withParam(to, "regel", "neu"), "frageFehler", code(error.message)));
  revalidatePath("/bei-mir");
  redirect(withParam(to, "m", "gespeichert"));
}

// ---- "+ Neu": Olivia (KI) drafts, the person checks and sends (O3) ----
export async function oliviaDraft(text: string): Promise<Draft | null> {
  const viewer = await getViewer();
  if (!viewer || !text.trim()) return null;
  // IT & KI first: someone with both roles writes as IT & KI here (Caleb)
  // Olivia always writes German; that is what is sent. English is only a translation to read (translateOlivia).
  const writer = viewer.roles.includes("management") ? "Geschäftsführung" : "IT & KI";
  const d = forWriter(await draftWithOlivia(text, writer, false), writer);
  // the management's tasks and questions (WICH-26.2): money is IT & KI's rule (G1–G3), not the management's
  if (!d.kosten || writer === "Geschäftsführung") return d;
  // money: G1 → info, otherwise a question with exactly Kosten, Wo, Kündigung, Wenn nicht (decided here, not by Olivia)
  const supabase = await createClient();
  const [{ data: s }, { data: total }] = await Promise.all([
    supabase.from("ticket_settings").select("single_limit, month_limit").eq("id", 1).maybeSingle(),
    supabase.rpc("purchases_month_total", { p_user: viewer.actingAs?.id ?? viewer.id }),
  ]);
  return applyMoney(d, Number(s?.single_limit ?? 50), Number(s?.month_limit ?? 200), Number(total ?? 0));
}

// English screen: the German draft translated, only to read (asked by the check screen whenever English is on)
export async function translateOlivia(d: Draft): Promise<DraftEn | null> {
  const viewer = await getViewer();
  if (!viewer || !d || typeof d.ueberschrift !== "string") return null;
  return (await translateDraft({ ...d, en: null })).en ?? null;
}

// "Bild dazu": one picture, made small in the browser (JPEG data URL); stored under fragen/<question>/… (service key)
async function saveImage(questionId: string, dataUrl: string): Promise<string | null> {
  const m = dataUrl.match(/^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/);
  if (!m) return null;
  const bytes = Buffer.from(m[1], "base64");
  if (bytes.length > 2_000_000) return null;
  const path = `fragen/${questionId}/${crypto.randomUUID()}.jpg`;
  const db = serviceClient();
  const { error } = await db.storage.from("ticket-files").upload(path, bytes, { contentType: "image/jpeg", upsert: false });
  if (error) {
    console.error("[bild dazu]", error.message);
    return null;
  }
  await db.from("ticket_questions").update({ images: [path] }).eq("id", questionId);
  return path;
}

export async function sendNew(_prev: { error: string } | null, formData: FormData): Promise<{ error: string } | null> {
  const { as, blocked } = await actingFor();
  if (blocked) return { error: "previewOnly" };
  const viewer = await getViewer();
  if (!viewer) return { error: "notAllowed" };
  let d: Draft;
  try {
    d = JSON.parse(String(formData.get("draft") ?? "")) as Draft;
  } catch {
    return { error: "generic" };
  }
  const supabase = await createClient();
  const me = viewer.actingAs?.id ?? viewer.id;
  // who gets it: IT & KI writes to the management (1-17 has no choice), the management to IT & KI (2-01, WICH-26.2)
  const { data: partners } = await supabase.rpc("question_partners");
  const list = (partners ?? []) as { id: string; management: boolean }[];
  const fromGf = list.find((p) => p.id === me)?.management ?? viewer.roles.includes("management");
  const person = list.find((p) => p.id !== me && (fromGf ? !p.management : p.management))?.id;
  if (!person) return { error: "notAllowed" };

  // step 2 runs only where it is switched on (dev: TICKETS_SCHRITT2=1 in .env) until the management approves it
  if (fromGf && process.env.TICKETS_SCHRITT2 !== "1") return { error: "notAllowed" };
  if (fromGf) {
    // 2-02: the answer to Olivia's one question becomes a detail; missing things stay "Noch offen, klärt IT & KI" (O1)
    const antwort = String(formData.get("eine") ?? "").trim();
    let facts: Fact[] = [...(d.angaben ?? [])];
    if (d.eineFrage && antwort) {
      const [de] = await toGerman([antwort]);
      facts = [...facts, { name: d.eineFrage.frage.replace(/\?$/, ""), wert: de || antwort }];
    }
    const more = d.ohneOlivia ? "" : d.original; // O4: the original text stays as written
    const { data: qid, error } = d.art === "aufgabe"
      ? await supabase.rpc("task_create", {
          p_to: person, p_title: d.ueberschrift, p_short: d.kurztext, p_more: more, p_facts: facts,
          p_urgent: d.eilig && d.eilig !== "fehlt" ? d.eilig : d.eilig === "fehlt" ? "Noch offen" : null, p_broken: d.kaputt === true, p_as: as,
        })
      : await supabase.rpc("question_ask", {
          p_ticket: null, p_to: person, p_title: d.ueberschrift, p_short: d.kurztext, p_suggestion: "",
          p_choices: [], p_more: more, p_as: as, p_facts: facts, p_kind: "frage",
        });
    if (error) return { error: code(error.message) };
    const image = String(formData.get("bild") ?? "");
    if (image && typeof qid === "string") await saveImage(qid, image);
    await afterChange();
    redirect(typeof qid === "string" ? `/bei-mir?m=gesendet&rueck=${qid}&was=neu&um=${Date.now()}` : "/bei-mir?m=gesendet");
  }

  // what was missing (1-18): filled in → a detail; empty → "noch offen" – except the cost details (N2): then nothing goes out
  let filled = (d.fehlt ?? []).map((f, i) => ({ name: f.name, wert: String(formData.get(`fehlt${i}`) ?? "").trim() }));
  // Olivia writes German (Niclas E-Mail 12): what is typed into the missing details is translated too, on either screen,
  // because Olivia did not see it before; German text stays as it is
  if (filled.some((f) => f.wert)) {
    const de = await toGerman(filled.map((f) => f.wert));
    filled = filled.map((f, i) => ({ ...f, wert: de[i] ?? f.wert }));
  }
  if ((d.kostenFehlt ?? []).some((n) => !filled.find((f) => f.name === n)?.wert)) return { error: "costDetailsMissing" };
  // an info needs no answer: what was left empty is simply left out (Niclas E-Mail 13: no "Prüfergebnis: Noch offen")
  const facts: Fact[] = [...(d.angaben ?? []),
    ...filled.filter((f) => f.wert || d.art !== "info").map((f) => ({ name: f.name, wert: f.wert, offen: !f.wert }))];

  // "Es geht um …" (Niclas E-Mail 7, A4): only when written from a task's page; then that is the one line
  const ticketKey = String(formData.get("ticket") ?? "");
  let ticket: string | null = null;
  let kurz = d.kurztext;
  let more = d.ohneOlivia ? "" : d.original; // O4: the original text stays as written (Niclas E-Mail 14)
  if (ticketKey) {
    const { data: t } = await supabase.from("it_tickets").select("id, title").eq("key", ticketKey).is("deleted_at", null).maybeSingle();
    if (t) {
      ticket = t.id;
      kurz = `Es geht um „${t.title}“.`;
      more = [d.kurztext, more].filter(Boolean).join("\n\n");
    }
  }

  const { data: rid, error } =
    d.kosten && d.kosten.euro > 0
      ? await supabase.rpc("purchase_report", {
          p_ticket: ticket, p_to: person, p_what: d.kosten.was || d.ueberschrift, p_amount: d.kosten.euro, p_recurring: d.kosten.monatlich,
          p_why: kurz, p_as: as, p_title: d.ueberschrift, p_more: more, p_facts: facts,
        })
      : d.art === "info"
        ? await supabase.rpc("question_inform", { p_ticket: ticket, p_to: person, p_title: d.ueberschrift, p_short: kurz, p_more: more, p_as: as, p_facts: facts })
        : await supabase.rpc("question_ask", {
            p_ticket: ticket, p_to: person, p_title: d.ueberschrift, p_short: kurz, p_suggestion: "",
            p_choices: d.art === "frage" ? (d.antworten ?? []) : [], p_more: more, p_as: as, p_facts: facts,
            p_kind: d.art === "bitte" ? "bitte" : "frage",
          });
  if (error) return { error: code(error.message) };

  // purchase_report answers "info"/"frage", the others the id → find the new one by title
  let qid = typeof rid === "string" && /^[0-9a-f-]{36}$/.test(rid) ? rid : null;
  if (!qid) {
    const { data: q } = await supabase.from("ticket_questions").select("id").eq("asked_by", me).eq("title", d.ueberschrift)
      .order("created_at", { ascending: false }).limit(1).maybeSingle();
    qid = q?.id ?? null;
  }
  const image = String(formData.get("bild") ?? "");
  if (image && qid) await saveImage(qid, image);
  await afterChange();
  // Z7: "Gesendet." with "Rückgängig" (Niclas 24.12., instead of "Gesendetes ändern")
  redirect(qid ? `/bei-mir?m=gesendet&rueck=${qid}&was=neu&um=${Date.now()}` : "/bei-mir?m=gesendet");
}

// 2-09 (WICH-26.2, A7): IT & KI answers a question of the management; the question is done, the answer goes back as an info
export async function replyQuestion(formData: FormData) {
  const { as, blocked } = await actingFor();
  const id = String(formData.get("id") ?? "");
  const text = String(formData.get("text") ?? "").trim();
  const to = back(formData.get("back"), "/bei-mir");
  if (blocked) redirect(withParam(to, "frageFehler", "previewOnly"));
  if (!text) redirect(withParam(`/bei-mir?f=${id}`, "frageFehler", "missingFields"));
  const [de] = await toGerman([text]);
  const supabase = await createClient();
  const { error } = await supabase.rpc("question_reply", { p_id: id, p_text: de || text, p_as: as });
  if (error) redirect(withParam(`/bei-mir?f=${id}`, "frageFehler", code(error.message)));
  await afterChange();
  redirect(withParam(to, "m", "antwort"));
}

// 2-05 to 2-07 (WICH-26.2, T1–T4): IT & KI says by when a task is done. due: ISO time (the day 18:00, urgent: the hour).
export async function commitTask(formData: FormData) {
  const { as, blocked } = await actingFor();
  const id = String(formData.get("id") ?? "");
  const due = String(formData.get("due") ?? "");
  const to = back(formData.get("back"), "/bei-mir");
  if (blocked) redirect(withParam(to, "frageFehler", "previewOnly"));
  if (!id || !due || Number.isNaN(Date.parse(due))) redirect(withParam(`/bei-mir?tag=${id}`, "frageFehler", "missingFields"));
  const supabase = await createClient();
  const { error } = await supabase.rpc("task_commit", { p_id: id, p_due: due, p_as: as });
  if (error) redirect(withParam(`/bei-mir?f=${id}`, "frageFehler", code(error.message)));
  await afterChange();
  redirect(withParam(to, "m", "zugesagt"));
}

// 2-11 (T6): "Ja, klappt" – no further question
export async function klapptTask(formData: FormData) {
  const { as, blocked } = await actingFor();
  const id = String(formData.get("id") ?? "");
  const to = back(formData.get("back"), "/bei-mir");
  if (blocked) redirect(withParam(to, "frageFehler", "previewOnly"));
  const supabase = await createClient();
  const { error } = await supabase.rpc("task_klappt", { p_id: id, p_as: as });
  if (error) redirect(withParam(`/bei-mir?f=${id}`, "frageFehler", code(error.message)));
  await afterChange();
  redirect(withParam(to, "m", "klappt"));
}

// 2-12 / 2-13 (T7): a new day, only with a reason; the management gets an info with the old day, the new day and the reason
export async function newDayTask(formData: FormData) {
  const { as, blocked } = await actingFor();
  const id = String(formData.get("id") ?? "");
  const due = String(formData.get("due") ?? "");
  const reason = String(formData.get("grund") ?? "").trim();
  const to = back(formData.get("back"), "/bei-mir");
  if (blocked) redirect(withParam(to, "frageFehler", "previewOnly"));
  if (!id || !due || Number.isNaN(Date.parse(due))) redirect(withParam(`/bei-mir?tagneu=${id}`, "frageFehler", "missingFields"));
  if (!reason) redirect(withParam(`/bei-mir?tagneu=${id}`, "frageFehler", "reasonRequired"));
  const supabase = await createClient();
  const { error } = await supabase.rpc("task_new_day", { p_id: id, p_due: due, p_reason: reason, p_as: as });
  if (error) redirect(withParam(`/bei-mir?f=${id}`, "frageFehler", code(error.message)));
  await afterChange();
  redirect(withParam(to, "m", "neuer_tag"));
}

// ---- Baustein 4 (T10 to T14): „Wichtig“, „Früher nötig“, neu planen ----
// 2-21: the management marks a task as important (on = "1") or takes it back
export async function importantTask(formData: FormData) {
  const { as, blocked } = await actingFor();
  const id = String(formData.get("id") ?? "");
  const on = formData.get("on") === "1";
  const to = back(formData.get("back"), "/bei-mir");
  if (blocked) redirect(withParam(to, "frageFehler", "previewOnly"));
  const supabase = await createClient();
  const { error } = await supabase.rpc("task_important", { p_id: id, p_on: on, p_as: as });
  if (error) redirect(withParam(`/bei-mir?f=${id}`, "frageFehler", code(error.message)));
  await afterChange();
  redirect(withParam(`/bei-mir?f=${id}`, "m", on ? "wichtig" : "unwichtig"));
}

// 2-22 (T13): "Bis wann brauchst du es, und warum?"
export async function earlierTask(formData: FormData) {
  const { as, blocked } = await actingFor();
  const id = String(formData.get("id") ?? "");
  const text = String(formData.get("text") ?? "").trim();
  const to = back(formData.get("back"), "/bei-mir");
  if (blocked) redirect(withParam(to, "frageFehler", "previewOnly"));
  if (!text) redirect(withParam(`/bei-mir?f=${id}`, "frageFehler", "reasonRequired"));
  const supabase = await createClient();
  const { error } = await supabase.rpc("task_earlier", { p_id: id, p_text: text, p_as: as });
  if (error) redirect(withParam(`/bei-mir?f=${id}`, "frageFehler", code(error.message)));
  await afterChange();
  redirect(withParam(`/bei-mir?f=${id}`, "m", "frueher"));
}

// 2-14 (T12): "So machen" (no days sent) or "Tage ändern" (day_<id> per row of the plan)
export async function planTask(formData: FormData) {
  const { as, blocked } = await actingFor();
  const id = String(formData.get("id") ?? "");
  const to = back(formData.get("back"), "/bei-mir");
  if (blocked) redirect(withParam(to, "frageFehler", "previewOnly"));
  const rows: { id: string; day: string }[] = [];
  for (const [k, v] of formData.entries()) {
    if (k.startsWith("day_") && /^\d{4}-\d{2}-\d{2}$/.test(String(v))) rows.push({ id: k.slice(4), day: String(v) });
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("task_plan_apply", { p_id: id, p_rows: rows.length ? rows : null, p_as: as });
  if (error) redirect(withParam(`/bei-mir?f=${id}`, "frageFehler", code(error.message)));
  await afterChange();
  redirect(withParam(to, "m", "neu_geplant"));
}

// 2-14 (T14): "Geht nicht früher" – only with a reason, the old day stays
export async function notEarlierTask(formData: FormData) {
  const { as, blocked } = await actingFor();
  const id = String(formData.get("id") ?? "");
  const text = String(formData.get("text") ?? "").trim();
  const to = back(formData.get("back"), "/bei-mir");
  if (blocked) redirect(withParam(to, "frageFehler", "previewOnly"));
  if (!text) redirect(withParam(`/bei-mir?f=${id}`, "frageFehler", "reasonRequired"));
  const supabase = await createClient();
  const { error } = await supabase.rpc("task_not_earlier", { p_id: id, p_reason: text, p_as: as });
  if (error) redirect(withParam(`/bei-mir?f=${id}`, "frageFehler", code(error.message)));
  await afterChange();
  redirect(withParam(to, "m", "gesendet"));
}

// ---- Baustein 5 (F1): „Fertig melden“ – proof uploaded from the browser straight into the storage ----
const PROOF_EXT: Record<string, string> = {
  jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", heic: "image/heic", heif: "image/heif",
  mp4: "video/mp4", mov: "video/quicktime", webm: "video/webm",
};
// a signed upload address for one file (only IT & KI, only while the task runs); the file never passes our server
export async function proofUploadUrl(id: string, ext: string): Promise<{ path: string; token: string } | { error: string }> {
  const { as, blocked } = await actingFor();
  if (blocked) return { error: "previewOnly" };
  const e = ext.toLowerCase();
  if (!PROOF_EXT[e] || !/^[0-9a-f-]{36}$/.test(id)) return { error: "notAllowed" };
  const supabase = await createClient();
  const { data: ok } = await supabase.rpc("task_can_report", { p_id: id, p_as: as });
  if (!ok) return { error: "notAllowed" };
  const path = `${id}/${crypto.randomUUID()}.${e}`;
  const { data, error } = await serviceClient().storage.from("aufgaben-nachweis").createSignedUploadUrl(path);
  if (error || !data) {
    console.error("[nachweis]", error?.message);
    return { error: "generic" };
  }
  return { path: data.path, token: data.token };
}

// 2-15: "Was ist neu?" + "Wie zeigst du es?" → status "Zur Freigabe" with the management
export async function doneTask(formData: FormData) {
  const { as, blocked } = await actingFor();
  const id = String(formData.get("id") ?? "");
  const to = back(formData.get("back"), "/bei-mir");
  if (blocked) redirect(withParam(to, "frageFehler", "previewOnly"));
  let files: string[] = [];
  try {
    files = JSON.parse(String(formData.get("files") ?? "[]")) as string[];
  } catch { /* none */ }
  const supabase = await createClient();
  const { error } = await supabase.rpc("task_done", {
    p_id: id, p_text: String(formData.get("text") ?? "").trim(), p_kind: String(formData.get("kind") ?? ""),
    p_where: String(formData.get("wo") ?? "").trim() || null, p_files: files.length ? files : null, p_as: as,
  });
  if (error) redirect(withParam(`/bei-mir?fertig=${id}`, "frageFehler", code(error.message)));
  await afterChange();
  redirect(withParam(to, "m", "gesendet"));
}

// ---- Baustein 6 (F2 to F4): the management releases the finished work, with an extra, or gives it back ----
export async function releaseTask(formData: FormData) {
  const { as, blocked } = await actingFor();
  const id = String(formData.get("id") ?? "");
  const extra = String(formData.get("text") ?? "").trim();
  const withExtra = formData.get("zusatz") === "1";
  const to = back(formData.get("back"), "/bei-mir");
  if (blocked) redirect(withParam(to, "frageFehler", "previewOnly"));
  if (withExtra && !extra) redirect(withParam(`/bei-mir?f=${id}`, "frageFehler", "missingFields"));
  const supabase = await createClient();
  const { error } = await supabase.rpc("task_release", { p_id: id, p_extra: withExtra ? extra : null, p_as: as });
  if (error) redirect(withParam(`/bei-mir?f=${id}`, "frageFehler", code(error.message)));
  await afterChange();
  redirect(withParam(to, "m", withExtra ? "frei_zusatz" : "freigegeben"));
}

export async function returnTask(formData: FormData) {
  const { as, blocked } = await actingFor();
  const id = String(formData.get("id") ?? "");
  const reason = String(formData.get("text") ?? "").trim();
  const to = back(formData.get("back"), "/bei-mir");
  if (blocked) redirect(withParam(to, "frageFehler", "previewOnly"));
  if (!reason) redirect(withParam(`/bei-mir?f=${id}`, "frageFehler", "reasonRequired"));
  let mark: unknown = null;
  try { mark = JSON.parse(String(formData.get("stelle") ?? "null")); } catch { /* none */ }
  const supabase = await createClient();
  const { error } = await supabase.rpc("task_return", { p_id: id, p_reason: reason, p_mark: mark, p_as: as });
  if (error) redirect(withParam(`/bei-mir?f=${id}`, "frageFehler", code(error.message)));
  await afterChange();
  redirect(withParam(to, "m", "zurueck_an_it"));
}

// ---- phone ----
export async function pushPublicKey(): Promise<string | null> {
  return vapidKeys()?.publicKey ?? null;
}

export async function savePushDevice(sub: { endpoint: string; p256dh: string; auth: string; label: string }): Promise<{ ok: boolean }> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("push_device_save", { p_endpoint: sub.endpoint, p_p256dh: sub.p256dh, p_auth: sub.auth, p_label: sub.label });
  if (error) console.error("[push] save", error.message);
  return { ok: !error };
}

export async function removePushDevice(endpoint: string): Promise<{ ok: boolean }> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("push_device_remove", { p_endpoint: endpoint });
  return { ok: !error };
}

// "Test senden": a message to your own phone, to check that it arrives
export async function sendTestPush(): Promise<{ ok: boolean; sent: number; reason?: string }> {
  const viewer = await getViewer();
  if (!viewer) return { ok: false, sent: 0, reason: "login" };
  const supabase = await createClient();
  const { data: devs } = await supabase.from("push_devices").select("endpoint, p256dh, auth").eq("user_id", viewer.realId);
  const keys = vapidKeys();
  if (!keys) return { ok: false, sent: 0, reason: "keys" };
  const { sendPush } = await import("@/lib/push/webpush");
  let sent = 0;
  for (const d of (devs ?? []) as { endpoint: string; p256dh: string; auth: string }[]) {
    const r = await sendPush(d, { title: "Wich Intern", body: "Test: Meldungen kommen an.", url: "/bei-mir", tag: "test" }, keys);
    if (r.ok) sent++;
  }
  return { ok: sent > 0, sent, reason: sent ? undefined : (devs ?? []).length ? "failed" : "noDevice" };
}
