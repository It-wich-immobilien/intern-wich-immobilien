// /tickets – "Problem melden" (everyone) + "Meine Meldungen" (own IT tickets with status).
// With "Ansicht als …" it shows the reports of the shown person.
import Link from "next/link";
import { RememberList } from "@/components/shell/RememberList";
import { redirect } from "next/navigation";
import { getMessages } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { getViewer } from "@/lib/shell/viewer";
import { ReportForm } from "@/components/tickets/ReportForm";
import { PriorityBadge, TicketStatusBadge } from "@/components/tickets/Badges";
import type { Priority, Status } from "@/lib/tickets/types";
import { LifeBuoy } from "lucide-react";

type Row = { id: string; key: string; series: string; title: string; status: Status; priority: Priority; updated_at: string };

export default async function TicketsPage() {
  const { t, locale } = await getMessages();
  const tt = t.tickets;
  const viewer = await getViewer();
  if (!viewer) redirect("/anmelden");
  const supabase = await createClient();
  const { data } = await supabase
    .from("it_tickets")
    .select("id, key, series, title, status, priority, updated_at")
    .eq("series", "IT")
    .eq("reporter", viewer.id)
    .order("updated_at", { ascending: false })
    .limit(50);
  const rows = (data ?? []) as Row[];
  const fmt = (d: string) =>
    new Date(d).toLocaleString(locale === "de" ? "de-DE" : "en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Berlin" });

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <RememberList />
      <section className="card p-4 md:p-6">
        <h1 className="flex items-center gap-2 text-2xl font-bold">
          <LifeBuoy className="h-6 w-6 text-brand" aria-hidden /> {tt.reportTitle}
        </h1>
        <p className="mb-5 mt-1 text-sm text-neutral-600">{tt.reportIntro}</p>
        <ReportForm t={tt} />
      </section>

      <section className="h-fit card p-4 md:p-6">
        <h2 className="font-semibold">{tt.mine}</h2>
        {rows.length === 0 ? (
          <p className="mt-3 text-sm text-neutral-500">{tt.mineEmpty}</p>
        ) : (
          <ul className="mt-3 divide-y divide-neutral-200">
            {rows.map((r) => (
              <li key={r.id} className="py-3">
                <Link href={`/tickets/${r.key}`} className="font-medium hover:underline">
                  <span className="text-neutral-500">{r.key}</span> {r.title}
                </Link>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-neutral-500">
                  <TicketStatusBadge ticket={r} tt={tt} />
                  <PriorityBadge priority={r.priority} label={tt.priorities[r.priority]} />
                  <span>
                    {tt.updated} {fmt(r.updated_at)}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
