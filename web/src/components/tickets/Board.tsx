"use client";
// The IT board: five columns (Neu · In Arbeit · Wartet · Zur Prüfung · Erledigt).
// Drag a card into another column to change its status (computer). On the phone: open the card and use the buttons.
import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { Messages } from "@/i18n/config";
import { moveTicket } from "@/lib/tickets/actions";
import { STATUSES, type Priority, type Status } from "@/lib/tickets/types";
import { PriorityBadge } from "./Badges";
import { CalendarClock, CornerDownRight, Eye, Lock } from "lucide-react";

export type Card = {
  id: string;
  key: string;
  series: "WICH" | "IT" | "AUF" | "IDEE" | "BUG";
  title: string;
  priority: Priority;
  status: Status;
  reporter: string;
  age: string;
  parentKey: string | null; // sub-ticket of …
  reviewer: string | null; // Prüfer:in
  confidential: boolean;
  subs: { done: number; total: number } | null; // has sub-tickets
  due?: { label: string; tone: "overdue" | "today" | null } | null; // deadline (tasks)
};

const RANK: Record<Priority, number> = { dringend: 0, hoch: 1, normal: 2, niedrig: 3 };

export function Board({ cards: initial, t }: { cards: Card[]; t: Messages["tickets"] }) {
  const [cards, setCards] = useState(initial);
  const [over, setOver] = useState<Status | null>(null);
  const [error, setError] = useState("");
  const [, startTransition] = useTransition();
  const router = useRouter();

  function drop(id: string, status: Status) {
    const card = cards.find((c) => c.id === id);
    setOver(null);
    if (!card || card.status === status) return;
    const before = cards;
    setCards(cards.map((c) => (c.id === id ? { ...c, status } : c))); // show it at once
    startTransition(async () => {
      const res = await moveTicket(id, status);
      if (!res.ok) {
        setCards(before);
        // IT-Ticket ohne Lösung nach „Erledigt“ gezogen → Ticket-Seite, dort Lösung eintragen (WICH-6.4)
        if (res.error === "solutionRequired") return router.push(`/tickets/${card.key}?fehler=solutionRequired#loesung`);
        setError(t.errors[res.error as keyof typeof t.errors] ?? t.errors.generic);
      } else setError("");
    });
  }

  return (
    <div>
      {error && <p className="mb-3 text-sm text-red-700">{error}</p>}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
        {STATUSES.map((status) => {
          const list = cards
            .filter((c) => c.status === status)
            .sort((a, b) => RANK[a.priority] - RANK[b.priority]);
          return (
            <section
              key={status}
              onDragOver={(e) => {
                e.preventDefault();
                setOver(status);
              }}
              onDragLeave={() => setOver((o) => (o === status ? null : o))}
              onDrop={(e) => {
                e.preventDefault();
                drop(e.dataTransfer.getData("text/plain"), status);
              }}
              className={
                "min-h-40 rounded-xl border p-3 transition-colors " +
                (over === status ? "border-brand bg-brand/5" : "border-neutral-200 bg-neutral-100/70")
              }
            >
              <h2 className="mb-3 flex items-center justify-between text-sm font-semibold">
                {t.statuses[status]}
                <span className="rounded-full bg-white px-2 py-0.5 text-xs text-neutral-500">{list.length}</span>
              </h2>
              <ul className="space-y-2">
                {list.map((c) => (
                  <li
                    key={c.id}
                    draggable
                    onDragStart={(e) => e.dataTransfer.setData("text/plain", c.id)}
                    className="cursor-grab rounded-lg border border-neutral-200 bg-white p-3 shadow-sm transition-shadow hover:shadow-md active:cursor-grabbing"
                  >
                    <Link href={`/tickets/${c.key}`} className="block">
                      <p className="flex items-center justify-between gap-2 text-xs">
                        <span className={"font-semibold " + (c.series === "WICH" ? "text-brand" : "text-neutral-500")}>{c.key}</span>
                        <PriorityBadge priority={c.priority} label={t.priorities[c.priority]} />
                      </p>
                      {c.parentKey && <p className="mt-1 text-xs text-neutral-500"><CornerDownRight className="mr-0.5 inline h-3 w-3 align-[-1px]" aria-hidden />{t.subOf} {c.parentKey}</p>}
                      <p className="mt-1 text-sm font-medium hover:underline">
                        {c.confidential && <Lock className="mr-1 inline h-3.5 w-3.5 text-neutral-500" aria-hidden />}
                        {c.title}
                      </p>
                      {c.subs && (
                        <p className="mt-2 flex items-center gap-2 text-xs text-neutral-500">
                          <span className="h-1.5 w-16 overflow-hidden rounded-full bg-neutral-200">
                            <span className="block h-full bg-brand" style={{ width: `${(c.subs.done / c.subs.total) * 100}%` }} />
                          </span>
                          {c.subs.done}/{c.subs.total}
                        </p>
                      )}
                      {c.due && (
                        <p
                          className={
                            "mt-2 flex items-center gap-1 text-xs font-medium " +
                            (c.due.tone === "overdue" ? "text-red-700" : c.due.tone === "today" ? "text-amber-800" : "text-neutral-600")
                          }
                        >
                          <CalendarClock className="h-3.5 w-3.5" aria-hidden /> {c.due.label}
                        </p>
                      )}
                      <p className="mt-2 text-xs text-neutral-500">
                        {c.reporter} · {c.age}
                        {c.reviewer && (
                          <span className="mt-0.5 flex items-center gap-1">
                            <Eye className="h-3.5 w-3.5" aria-hidden /> {c.reviewer}
                          </span>
                        )}
                      </p>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}
