// Scheduled job, called every 5 minutes by scripts/server.mjs (npm run server) on the computer/server running the app.
//  1. Note reminders: delivers every due reminder (notes_deliver_all) – also when nobody has the app open.
//  2. onOffice copy: starts the sync when the last successful one is older than 15 minutes.
//  3. Daily Stand-up der KI-Agenten: ab 9:00 (deutsche Zeit) einmal pro Tag (WICH-6.7).
//  5. Fragen zwischen Geschäftsführung und IT & KI (WICH-26.1): genau eine Erinnerung am nächsten Arbeitstag um 8 Uhr
//     (question_remind_due, fällt genau einmal aus), danach alle noch nicht gesendeten Meldungen aufs Handy senden.
//     Aufgaben (WICH-26.2 Teil B, task_tick): „Klappt es morgen?“ am Arbeitstag davor um 9 Uhr (T5),
//     „überfällig“ am Arbeitstag danach um 8 Uhr (T8) – bei Eiligem eine Stunde vorher bzw. sofort.
//  4. Papierkorb: Tickets, die seit mehr als 30 Tagen gelöscht sind, endgültig entfernen – erst die Dateien im
//     Speicher, dann die Tickets (0047). Schlägt das Löschen der Dateien fehl, bleiben die Tickets bis zum nächsten Lauf.
// Protected by CRON_SECRET (in .env.production.local, never in Git). Without the right secret: 404, nothing happens.
// Read only towards onOffice – nothing is ever written there.
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { onofficeConfigured } from "@/lib/onoffice/client";
import { runOnOfficeSync } from "@/lib/onoffice/sync";
import { standupIfDue } from "@/lib/ai/standup";
import { sendPendingPush } from "@/lib/push/send";

export const dynamic = "force-dynamic";

const SYNC_EVERY_MS = 14 * 60000; // a little under 15 minutes, so a 15-minute rhythm is not skipped

// Compares in constant time, so the secret cannot be guessed character by character.
function same(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const sent = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  if (!secret || secret.length < 32 || !same(sent, secret)) {
    return new NextResponse("Not found", { status: 404 });
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) return NextResponse.json({ ok: false, error: "supabase not configured" }, { status: 500 });
  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

  const result: Record<string, unknown> = {};

  // 1. Note reminders
  const notes = await db.rpc("notes_deliver_all");
  result.notes = notes.error ? { error: notes.error.message } : { delivered: notes.data ?? 0 };

  // 2. onOffice copy (only when due)
  if (!onofficeConfigured()) {
    result.onoffice = "not configured";
  } else {
    const { data: state } = await db.from("onoffice_sync").select("last_ok_at").eq("id", 1).maybeSingle();
    const last = state?.last_ok_at ? new Date(state.last_ok_at).getTime() : 0;
    if (Date.now() - last < SYNC_EVERY_MS) {
      result.onoffice = "not due";
    } else {
      result.onoffice = await runOnOfficeSync();
    }
  }

  // 3. Daily Stand-up (Fehler hier stoppen nichts anderes)
  try {
    result.standup = await standupIfDue();
  } catch (e) {
    result.standup = { error: e instanceof Error ? e.message : String(e) };
  }

  // 4. Papierkorb nach 30 Tagen leeren
  try {
    const files = await db.rpc("it_purge_files");
    if (files.error) throw new Error(files.error.message);
    const paths = (files.data ?? []) as string[];
    for (let i = 0; i < paths.length; i += 100) {
      const removed = await db.storage.from("ticket-files").remove(paths.slice(i, i + 100));
      if (removed.error) throw new Error(removed.error.message);
    }
    const purged = await db.rpc("it_purge");
    if (purged.error) throw new Error(purged.error.message);
    result.purge = { files: paths.length, tickets: purged.data ?? 0 };
  } catch (e) {
    result.purge = { error: e instanceof Error ? e.message : String(e) };
  }

  // 5. Erinnerungen + Meldungen aufs Handy (Fehler hier stoppen nichts anderes)
  try {
    const due = await db.rpc("question_remind_due");
    if (due.error) throw new Error(due.error.message);
    const tasks = await db.rpc("task_tick");
    if (tasks.error) console.error("[cron] task_tick", tasks.error.message);
    result.questions = { reminded: due.data ?? 0, tasks: tasks.error ? { error: tasks.error.message } : tasks.data, push: await sendPendingPush() };
  } catch (e) {
    result.questions = { error: e instanceof Error ? e.message : String(e) };
    console.error("[cron] questions", result.questions);
  }

  const failed = Boolean((result.purge as { error?: string })?.error) || Boolean((result.standup as { error?: string })?.error) || Boolean((result.notes as { error?: string })?.error) ||
    (typeof result.onoffice === "object" && result.onoffice !== null && (result.onoffice as { ok?: boolean }).ok === false);
  if (failed) console.error("[cron]", JSON.stringify(result));
  return NextResponse.json({ ok: !failed, ...result }, { status: failed ? 500 : 200 });
}
