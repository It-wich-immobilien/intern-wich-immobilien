// E-mails about wiki suggestions and urgent IT tickets, sent via Brevo (HTTP API, works on any hosting).
// Optional: without BREVO_API_KEY in .env only the in-app notifications (🔔) are used.
//
//   BREVO_API_KEY=xkeysib-…        (server only – never with NEXT_PUBLIC_, keep in the password manager)
//   MAIL_FROM=it@wich-immobilien.de (optional)
//
// Which e-mails go out is decided by the database (notifications_take_emails): only those of the
// suggestion the current person just submitted or decided, each one only once.
import { createClient } from "@/lib/supabase/server";

type Row = { email: string; full_name: string | null; kind: string; title: string; comment: string | null };

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function compose(row: Row, site: string) {
  const hello = `Hallo ${row.full_name?.split(" ")[0] || ""}`.trim() + ",";
  switch (row.kind) {
    case "request_new":
      return {
        subject: `Neuer Vorschlag im Wiki: ${row.title}`,
        text: `es gibt einen neuen Vorschlag im Wiki: „${row.title}“.`,
        link: `${site}/wiki/freigaben`,
        button: "Zu den Freigaben",
        hello,
      };
    case "request_approved":
      return {
        subject: `Dein Vorschlag ist online: ${row.title}`,
        text: `dein Vorschlag „${row.title}“ wurde freigegeben und ist jetzt im Wiki sichtbar.`,
        link: `${site}/wiki/vorschlaege`,
        button: "Meine Vorschläge",
        hello,
      };
    case "request_rejected":
      return {
        subject: `Dein Vorschlag wurde abgelehnt: ${row.title}`,
        text: `dein Vorschlag „${row.title}“ wurde abgelehnt.${row.comment ? ` Kommentar: „${row.comment}“` : ""}`,
        link: `${site}/wiki/vorschlaege`,
        button: "Meine Vorschläge",
        hello,
      };
    default:
      return null;
  }
}

type Mail = { subject: string; text: string; link: string; button: string; hello: string };

async function send(key: string, from: string, to: { email: string; full_name: string | null }, mail: Mail) {
  const html =
    `<p>${esc(mail.hello)}</p><p>${esc(mail.text)}</p>` +
    `<p><a href="${esc(mail.link)}" style="display:inline-block;background:#171717;color:#fff;padding:10px 16px;border-radius:6px;text-decoration:none">${esc(mail.button)}</a></p>` +
    `<p style="color:#737373;font-size:12px">Wich Intern – automatische Nachricht. Benachrichtigungen findest du auch in der App (Glocke oben rechts).</p>`;
  const res = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": key, "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({
      sender: { name: "Wich Intern", email: from },
      to: [{ email: to.email, name: to.full_name ?? undefined }],
      subject: mail.subject,
      htmlContent: html,
      textContent: `${mail.hello}\n\n${mail.text}\n\n${mail.button}: ${mail.link}`,
    }),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) console.error(`[E-Mail] Brevo ${res.status}: ${await res.text()}`);
}

export async function emailNotifications(requestId: string) {
  const key = process.env.BREVO_API_KEY;
  if (!key || !requestId) return;
  const site = process.env.SITE_URL ?? "http://localhost:3000";
  const from = process.env.MAIL_FROM ?? "it@wich-immobilien.de";

  try {
    const supabase = await createClient();
    const { data } = await supabase.rpc("notifications_take_emails", { p_request: requestId });
    for (const row of (data ?? []) as Row[]) {
      const mail = compose(row, site);
      if (mail) await send(key, from, row, mail);
    }
  } catch (e) {
    // Never block saving because of an e-mail problem.
    console.error("[E-Mail] Versand fehlgeschlagen:", e);
  }
}

// WICH-3.3: urgent IT tickets ("dringend") also go to the admins by e-mail.
export async function emailTicketNotifications(ticketId: string) {
  const key = process.env.BREVO_API_KEY;
  if (!key || !ticketId) return;
  const site = process.env.SITE_URL ?? "http://localhost:3000";
  const from = process.env.MAIL_FROM ?? "it@wich-immobilien.de";
  try {
    const supabase = await createClient();
    const { data } = await supabase.rpc("notifications_take_ticket_emails", { p_ticket: ticketId });
    for (const row of (data ?? []) as { email: string; full_name: string | null; title: string }[]) {
      const ticketKey = row.title.split(" ")[0];
      await send(key, from, row, {
        subject: `Dringendes IT-Problem: ${row.title}`,
        text: `es wurde ein dringendes Problem gemeldet: „${row.title}“.`,
        link: `${site}/tickets/${ticketKey}`,
        button: "Ticket öffnen",
        hello: `Hallo ${row.full_name?.split(" ")[0] || ""}`.trim() + ",",
      });
    }
  } catch (e) {
    console.error("[E-Mail] Versand fehlgeschlagen:", e);
  }
}
