// The side menu: one shared layout for everyone, different entries per role.
// roles: shown if the person has at least one of these roles (empty = everyone).
// ready: false = built in a later step of WICH-3 (hidden until then).
export type NavKey = "today" | "tasks" | "all" | "tickets" | "board" | "wiki" | "chat" | "admin";

export type NavItem = {
  key: NavKey;
  href?: string; // page
  action?: "chat"; // opens the chat window instead of a page
  icon: string;
  roles?: string[];
  adminOnly?: boolean;
  ready: boolean;
};

export const NAV: NavItem[] = [
  { key: "today", href: "/", icon: "🏠", ready: true },
  { key: "tasks", href: "/aufgaben", icon: "✅", ready: true }, // WICH-3.2
  { key: "all", href: "/tickets/alle", icon: "🔎", ready: true }, // all tickets + tasks, with filters
  { key: "tickets", href: "/tickets", icon: "🎫", ready: true }, // WICH-3.3: "Problem melden" for everyone
  { key: "board", href: "/board", icon: "🗂️", adminOnly: true, ready: true }, // WICH-3.3: IT board (admins only)
  { key: "wiki", href: "/wiki", icon: "📖", ready: true },
  { key: "chat", action: "chat", icon: "💬", ready: true },
  { key: "admin", href: "/admin", icon: "🛠️", adminOnly: true, ready: true },
];

export function menuFor(roles: string[], isAdmin: boolean): NavItem[] {
  return NAV.filter(
    (item) =>
      item.ready &&
      (!item.adminOnly || isAdmin) &&
      (!item.roles?.length || item.roles.some((r) => roles.includes(r)) || (isAdmin && item.roles.includes("admin"))),
  );
}
