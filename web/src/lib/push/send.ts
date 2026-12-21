// Sends the open phone messages (push_messages) to all devices of the person (WICH-26.1).
// Called right after an action that wrote a message (ask, answer, follow-up). Server only, secret key.
// A message counts as sent once every device was tried; devices that are gone (404/410) are removed.
import { serviceClient } from "@/lib/supabase/service";
import { sendPush, vapidKeys } from "./webpush";
import { inboxCount } from "@/lib/questions/inbox-count";

type Msg = { id: string; user_id: string; title: string; body: string; url: string; question_id: string | null };
type Device = { id: string; user_id: string; endpoint: string; p256dh: string; auth: string; failures: number };

// 1-03: a new Frage, Bitte or Info looks like the package on the phone: the phone shows "Wich Intern · jetzt",
// the bold line is only the heading, below it how many are new ("2 neue"). Other messages keep their wording.
const NEW = /^(Frage|Bitte|Info): /;
export function look(m: Pick<Msg, "title" | "body">, badge: number): { title: string; body: string } {
  if (!NEW.test(m.title)) return { title: m.title, body: m.body };
  return { title: m.title.replace(NEW, ""), body: badge > 1 ? `${badge} neue` : "" };
}

export async function sendPendingPush(): Promise<{ sent: number; skipped?: string }> {
  const keys = vapidKeys();
  if (!keys) return { sent: 0, skipped: "no VAPID keys" };
  const db = serviceClient();
  const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const { data: msgs, error } = await db
    .from("push_messages")
    .select("id, user_id, title, body, url, question_id")
    .is("sent_at", null)
    .gte("created_at", since)
    .order("created_at")
    .limit(20);
  if (error || !msgs?.length) return { sent: 0, skipped: error?.message };
  const users = [...new Set((msgs as Msg[]).map((m) => m.user_id))];
  const { data: devs } = await db.from("push_devices").select("id, user_id, endpoint, p256dh, auth, failures").in("user_id", users);
  const devices = (devs ?? []) as Device[];

  let sent = 0;
  for (const m of msgs as Msg[]) {
    // mark first, so a second call at the same time does not send twice
    const { data: claimed } = await db.from("push_messages").update({ sent_at: new Date().toISOString() }).eq("id", m.id).is("sent_at", null).select("id");
    if (!claimed?.length) continue;
    let ok = 0;
    const errors: string[] = [];
    // the number for the app icon (Niclas 18.12.), counted when the message goes out
    const badge = await inboxCount(db, m.user_id);
    for (const d of devices.filter((x) => x.user_id === m.user_id)) {
      const r = await sendPush(d, { ...look(m, badge), url: m.url, tag: m.question_id ?? m.id, badge }, keys);
      if (r.ok) {
        ok++;
        await db.from("push_devices").update({ last_ok_at: new Date().toISOString(), failures: 0 }).eq("id", d.id);
      } else if (r.gone || d.failures >= 4) {
        await db.from("push_devices").delete().eq("id", d.id);
        errors.push(`${r.status} removed`);
      } else {
        await db.from("push_devices").update({ failures: d.failures + 1 }).eq("id", d.id);
        errors.push(`${r.status} ${r.error ?? ""}`.trim());
      }
    }
    await db.from("push_messages").update({ devices_ok: ok, error: errors.length ? errors.join("; ").slice(0, 500) : null }).eq("id", m.id);
    if (ok) sent++;
  }
  return { sent };
}
