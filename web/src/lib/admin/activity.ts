// Turns raw activity-log rows into readable sentences ("Caleb hat Anna die Rolle Verkauf gegeben").
import type { Messages } from "@/i18n/config";

export type ActivityRow = {
  id: number;
  at: string;
  actor: string | null;
  actor_name: string | null;
  action: string;
  entity: string;
  entity_id: string | null;
  old_data: Record<string, unknown> | null;
  new_data: Record<string, unknown> | null;
  details: Record<string, unknown> | null;
  page_title: string | null;
  page_path: string | null;
  page_hidden: boolean;
  subject_name: string | null;
};

const fill = (tpl: string, vars: Record<string, string>) => tpl.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? "");

export function describe(row: ActivityRow, ta: Messages["admin"]["act"], roleName: (k: string) => string): string {
  const n = row.new_data ?? {};
  const o = row.old_data ?? {};
  const s = (v: unknown) => (v == null ? "" : String(v));
  const page = row.page_title ? `„${row.page_title}“` : ta.aPage;
  const person = row.subject_name ?? ta.aPerson;

  if (row.page_hidden) return ta.vaultChange;
  if (row.action === "mfa_reset") return fill(ta.mfaReset, { person });
  if (row.action === "placeholder_unlock") return fill(ta.placeholderUnlock, { person });
  if (row.action === "onoffice_view") {
    const d = row.details ?? {};
    const area = (ta.onofficeAreas as Record<string, string>)[s(d.what)] ?? s(d.what);
    return fill(d.detail ? ta.onofficeViewDetail : ta.onofficeView, { area, estate: s(row.entity_id), detail: s(d.detail) });
  }
  if (row.action === "view_as_start") return fill(ta.viewAsStart, { person });
  if (row.action === "view_as_end") return fill(ta.viewAsEnd, { person });
  if (row.entity === "it_tickets") {
    const d = row.details ?? {};
    const ticket = `${s(d.key)} „${s(d.title)}“`;
    const as = row.subject_name ? fill(ta.ticketAs, { person: row.subject_name }) : "";
    const tpl = { ticket_report: ta.ticketReport, ticket_create: ta.ticketCreate, ticket_status: ta.ticketStatus,
                  ticket_edit: ta.ticketEdit, ticket_comment: ta.ticketComment,
                  ticket_task: ta.ticketTask, ticket_people: ta.ticketPeople, ticket_sub: ta.ticketSub, ticket_confidential: ta.ticketConfidential,
                  idea_create: ta.ideaCreate, ticket_delete: ta.ticketDelete, ticket_restore: ta.ticketRestore }[row.action];
    if (tpl) return fill(tpl, { ticket, as, parent: s(d.parent), to: (ta.statusNames as Record<string, string>)[s(d.to)] ?? s(d.to) });
  }
  if (row.entity === "app_settings" && s(n.key) === "act_as_mode")
    return n.value === "full" ? ta.actModeFull : ta.actModePreview;

  switch (row.entity) {
    case "pages":
      if (row.action === "insert") return fill(ta.pageCreated, { page });
      if (row.action === "delete") return fill(ta.pageDeleted, { page: s(o.title) ? `„${s(o.title)}“` : page });
      if (o.path !== n.path) return fill(ta.pageMoved, { page, to: `/wiki/${s(n.path)}` });
      if (o.title !== n.title || o.status !== n.status || o.updated_at !== n.updated_at) return fill(ta.pageEdited, { page });
      if (o.position !== n.position) return fill(ta.pageReordered, { page });
      return fill(ta.pageEdited, { page });
    case "page_access": {
      const r = (row.action === "delete" ? o : n) as Record<string, unknown>;
      const who = r.role ? roleName(s(r.role)) : person;
      return fill(row.action === "delete" ? ta.accessRemoved : ta.accessAdded, { who, page });
    }
    case "page_editors": {
      const r = (row.action === "delete" ? o : n) as Record<string, unknown>;
      return fill(row.action === "delete" ? ta.editorRemoved : ta.editorAdded, { role: roleName(s(r.role)), page });
    }
    case "user_roles": {
      const r = (row.action === "delete" ? o : n) as Record<string, unknown>;
      if (s(r.role) === "everyone") return fill(row.action === "delete" ? ta.roleRemoved : ta.registered, { person, role: roleName("everyone") });
      return fill(row.action === "delete" ? ta.roleRemoved : ta.roleAdded, { person, role: roleName(s(r.role)) });
    }
    case "allowed_emails": {
      const email = s(n.email || o.email);
      if (row.action === "insert") return fill(ta.inviteAdded, { email });
      if (row.action === "delete") return fill(ta.inviteRemoved, { email });
      return fill(ta.inviteChanged, { email });
    }
    case "profiles":
      if (row.action === "insert") return fill(ta.registered, { person: s(n.full_name || n.email) || person });
      if (o.is_active !== n.is_active) return fill(n.is_active ? ta.activated : ta.deactivated, { person });
      if (o.onoffice_user_id !== n.onoffice_user_id || o.is_test !== n.is_test) return fill(ta.metaChanged, { person });
      return fill(ta.profileChanged, { person });
    case "page_change_requests": {
      const title = `„${s(n.title || o.title)}“`;
      if (row.action === "insert") return fill(n.source === "doc-sync" ? ta.docConflict : ta.suggestionNew, { title, page });
      if (o.status === "pending" && n.status === "approved") return fill(ta.suggestionApproved, { title });
      if (o.status === "pending" && n.status === "rejected") return fill(ta.suggestionRejected, { title });
      if (o.status === "pending" && n.status === "withdrawn") return fill(ta.suggestionWithdrawn, { title });
      return fill(ta.suggestionEdited, { title });
    }
    case "roles":
      return fill(ta.roleDefChanged, { role: s(n.key || o.key) });
    default:
      return `${row.action} · ${row.entity}`;
  }
}
