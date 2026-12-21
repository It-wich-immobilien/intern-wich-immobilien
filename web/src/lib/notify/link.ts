// Wohin führt eine Benachrichtigung? Gemeinsam für die Seite /benachrichtigungen und die Pop-ups.
export function notificationHref(kind: string, ticketKey: string | null, pagePath: string | null): string {
  // „Bitte freigeben“ (KI-Team) öffnet das Marketing-Dashboard – dort gibt Niclas frei (Wunsch 01.12.2026)
  if (kind === "route_approve") return ticketKey ? `/marketing?tab=team#t-${ticketKey}` : "/marketing?tab=team#freigaben";
  // a new Meta campaign asks to be assigned (0079): KPIs page, at the districts
  if (kind === "kampagne_neu") return "/marketing?tab=kennzahlen&zuordnen=lk#landkreise";
  if (kind === "morgen_check") return "/admin/morgen-check";
  // questions between management and IT & KI (WICH-26.1): answered on "Bei mir"
  if (kind.startsWith("frage_")) return "/bei-mir";
  if (kind.startsWith("ticket_") || kind.startsWith("idea_") || kind.startsWith("route_") || kind === "task_new" || kind === "reviewer_removed" || kind === "mention")
    return ticketKey ? `/tickets/${ticketKey}` : "/tickets";
  if (kind === "note_reminder") return "/#notizen";
  if (kind === "news") return pagePath ? `/wiki/${pagePath}` : "/wiki";
  if (kind === "request_new" || kind === "docsync_conflict") return "/wiki/freigaben";
  if (kind === "request_approved" && pagePath) return `/wiki/${pagePath}`;
  return "/wiki/vorschlaege";
}
