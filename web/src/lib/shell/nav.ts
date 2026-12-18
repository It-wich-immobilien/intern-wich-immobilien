// The side menu: one shared layout for everyone, entries grouped, different entries per role.
//   Arbeit:     Mein Dashboard · Bei mir (Geschäftsführung + IT & KI) · Marketing · Aufgaben & Tickets · Kalender · Objekte · E-Mails · IT-Hilfe
//   Wissen:     Wiki · KI-Assistent · KI-Agenten · Team
//   Verwaltung: IT-Board · Admin   (admins only)
// roles: shown if the person has at least one of these roles (empty = everyone).
// match: other addresses that also belong to this entry (e.g. ticket pages → "Aufgaben & Tickets").
export type NavKey = "today" | "inbox" | "marketing" | "tasks" | "calendar" | "estates" | "emails" | "tickets" | "board" | "wiki" | "chat" | "agents" | "team" | "admin";
export type NavGroup = "work" | "knowledge" | "manage";

export type NavItem = {
  key: NavKey;
  group: NavGroup;
  href?: string; // page
  action?: "chat"; // opens the chat window instead of a page
  icon: string; // Lucide icon name, see components/ui/NavIcon.tsx
  match?: string[]; // address prefixes that also mark this entry as active
  exact?: boolean; // only exactly this address (not sub-pages)
  roles?: string[];
  adminOnly?: boolean;
  ready: boolean;
};

export const NAV: NavItem[] = [
  { key: "today", group: "work", href: "/", icon: "dashboard", ready: true },
  { key: "inbox", group: "work", href: "/bei-mir", icon: "inbox", roles: ["management", "admin"], ready: true }, // WICH-26: questions between management and IT & KI
  { key: "marketing", group: "work", href: "/marketing", icon: "marketing", ready: true }, // Marketing-Dashboard: Freigaben (Wunsch Niclas 01.12.2026)
  { key: "tasks", group: "work", href: "/aufgaben", icon: "tasks", match: ["/tickets/"], ready: true }, // incl. "Alle" + ticket pages
  { key: "calendar", group: "work", href: "/kalender", icon: "calendar", ready: true }, // onOffice appointments (team)
  { key: "estates", group: "work", href: "/objekte", icon: "estates", ready: true }, // onOffice properties
  { key: "emails", group: "work", href: "/emails", icon: "mail", ready: true }, // WICH-24: email activities from onOffice, live, read only
  { key: "tickets", group: "work", href: "/tickets", icon: "help", exact: true, ready: true }, // IT-Hilfe: "Problem melden" + my reports
  { key: "wiki", group: "knowledge", href: "/wiki", icon: "wiki", ready: true },
  { key: "chat", group: "knowledge", action: "chat", icon: "ai", ready: true },
  { key: "agents", group: "knowledge", href: "/ki-team", icon: "agents", ready: true }, // Felix & Co. (WICH-6.7)
  { key: "team", group: "knowledge", href: "/team", icon: "team", ready: true }, // who has which role
  { key: "board", group: "manage", href: "/board", icon: "board", adminOnly: true, ready: true },
  { key: "admin", group: "manage", href: "/admin", icon: "admin", adminOnly: true, ready: true },
];

export const GROUPS: NavGroup[] = ["work", "knowledge", "manage"];

export function menuFor(roles: string[], isAdmin: boolean): NavItem[] {
  return NAV.filter(
    (item) =>
      item.ready &&
      (!item.adminOnly || isAdmin) &&
      (!item.roles?.length || item.roles.some((r) => roles.includes(r)) || (isAdmin && item.roles.includes("admin"))),
  );
}

// How well does an address fit a menu entry? (longest match wins; 0 = not at all)
export function matchScore(item: NavItem, path: string): number {
  if (!item.href) return 0;
  if (item.href === "/") return path === "/" ? 1 : 0;
  if (path === item.href) return item.href.length + 1;
  if (item.exact) return 0;
  const prefixes = [`${item.href}/`, ...(item.match ?? [])];
  return Math.max(0, ...prefixes.filter((p) => path.startsWith(p)).map((p) => p.length));
}
