// / – "Mein Tag": start page for everyone. Only reachable with password AND authenticator code (see proxy.ts).
// WICH-3.1: frame only. Tasks (3.2), tickets (3.3), onOffice (3.4) and the role dashboards (3.5) fill the cards later.
// With "Ansicht als …" the page shows the other person's name and roles.
import Link from "next/link";
import { redirect } from "next/navigation";
import { getMessages } from "@/i18n/server";
import { getViewer } from "@/lib/shell/viewer";
import { createClient } from "@/lib/supabase/server";
import { todayBerlin } from "@/lib/tickets/types";

// Asks Supabase "are you there?" using the URL and key from web/.env.
async function isSupabaseReachable(): Promise<boolean> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return false;
  try {
    const res = await fetch(`${url}/auth/v1/health`, { headers: { apikey: key }, cache: "no-store" });
    return res.ok;
  } catch {
    return false;
  }
}

export default async function TodayPage() {
  const { t, locale } = await getMessages();
  const td = t.today;
  const viewer = await getViewer();
  if (!viewer) redirect("/anmelden");

  const roles = viewer.roles.filter((r) => r !== "everyone");
  const roleName = (key: string) => t.roles[key as keyof typeof t.roles] ?? key;
  const firstName = viewer.name.split(" ")[0];
  const hour = Number(new Date().toLocaleString("en-GB", { hour: "numeric", hour12: false, timeZone: "Europe/Berlin" }));
  const greeting = hour < 11 ? td.morning : hour < 18 ? td.day : td.evening;
  const date = new Date().toLocaleDateString(locale === "de" ? "de-DE" : "en-GB", {
    weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Berlin",
  });
  const dbOk = await isSupabaseReachable();

  // Open tickets: admins = everything on the IT board, everyone else = own reported problems
  const supabase = await createClient();
  const board = viewer.isAdmin && viewer.viewAdmin;
  let ticketQuery = supabase.from("it_tickets").select("id", { count: "exact", head: true }).neq("status", "erledigt");
  ticketQuery = board ? ticketQuery.in("series", ["WICH", "IT"]) : ticketQuery.eq("series", "IT").eq("reporter", viewer.id);
  // Tasks for me (AUF + WICH where I'm responsible): due today, overdue, all open
  const today = todayBerlin();
  const mine = () => supabase.from("it_tickets").select("id", { count: "exact", head: true })
    .eq("assignee", viewer.id).neq("series", "IT").neq("status", "erledigt");
  const [{ count: openTickets }, { count: dueToday }, { count: overdue }, { count: openTasks }] = await Promise.all([
    ticketQuery,
    mine().eq("due_date", today),
    mine().lt("due_date", today),
    mine(),
  ]);

  const cards: { key: keyof typeof td.cards; icon: string; soon?: string; value?: number; href?: string; hint?: string }[] = [
    { key: "dueToday", icon: "📅", value: dueToday ?? 0, href: "/aufgaben", hint: td.tasksHint },
    { key: "overdue", icon: "⏰", value: overdue ?? 0, href: "/aufgaben", hint: td.tasksHint },
    { key: "waiting", icon: "📨", value: openTasks ?? 0, href: "/aufgaben", hint: td.openHint },
    { key: "tickets", icon: "🎫", value: openTickets ?? 0, href: board ? "/board" : "/tickets", hint: board ? td.ticketsBoard : td.ticketsMine },
  ];

  return (
    <div className="space-y-8">
      <section>
        <p className="text-sm text-neutral-500">{date}</p>
        <h1 className="mt-1 text-3xl font-bold">
          {greeting}, {firstName}
        </h1>
        {roles.length > 0 ? (
          <ul className="mt-3 flex flex-wrap gap-2">
            {roles.map((r) => (
              <li key={r} className="rounded-full bg-brand/10 px-3 py-1 text-sm font-medium text-brand">
                {roleName(r)}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-neutral-600">{t.dashboard.noRoles}</p>
        )}
      </section>

      <section className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {cards.map((c) => {
          const body = (
            <div className={"h-full rounded-lg border border-neutral-200 bg-white p-4 " + (c.href ? "hover:border-brand" : "")}>
              <p className="text-sm font-medium text-neutral-600">
                <span aria-hidden>{c.icon}</span> {td.cards[c.key]}
              </p>
              <p className={"mt-2 text-2xl font-bold " + (c.value == null ? "text-neutral-300" : "")}>{c.value ?? "–"}</p>
              <p className="mt-1 text-xs text-neutral-500">{c.soon ? td.soon.replace("{ticket}", c.soon) : c.hint}</p>
            </div>
          );
          return c.href ? (
            <Link key={c.key} href={c.href}>
              {body}
            </Link>
          ) : (
            <div key={c.key}>{body}</div>
          );
        })}
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <Link
          href="/wiki"
          className="block rounded-lg border border-neutral-200 bg-white p-5 transition-colors hover:border-brand"
        >
          <h2 className="text-lg font-semibold">{t.dashboard.wikiTitle} →</h2>
          <p className="mt-1 text-sm text-neutral-600">{t.dashboard.wikiText}</p>
        </Link>
        <section className="rounded-lg border border-neutral-200 bg-white p-5">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-neutral-500">{t.dashboard.statusTitle}</h2>
          <p className={"mt-2 flex items-center gap-2 " + (dbOk ? "text-green-700" : "text-red-700")}>
            <span aria-hidden>●</span>
            {dbOk ? t.dashboard.dbOk : t.dashboard.dbFail}
          </p>
        </section>
      </div>
    </div>
  );
}
