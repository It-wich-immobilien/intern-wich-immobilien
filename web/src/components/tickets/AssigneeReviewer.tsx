"use client";
// "Für wen?" + "Prüfer:in" in the create forms.
// Default: ticket for someone else → I am the supervisor; ticket for myself → nobody (choose e.g. Niclas).
import { useState } from "react";
import type { PersonOption } from "@/lib/tickets/people";

export function AssigneeReviewer({
  people,
  me,
  defaultAssignee,
  allowNoAssignee = false,
  t,
}: {
  people: PersonOption[];
  me: string;
  defaultAssignee?: string;
  allowNoAssignee?: boolean;
  t: { forWhom: string; me: string; reviewer: string; reviewerHint: string; nobody: string };
}) {
  const start = defaultAssignee ?? me;
  const [assignee, setAssignee] = useState(start);
  const [reviewer, setReviewer] = useState(start && start !== me ? me : "");
  const [touched, setTouched] = useState(false);
  const field = "mt-1 block w-full rounded-md border border-neutral-300 bg-white px-3 py-2";
  const label = (p: PersonOption) => `${p.name}${p.id === me ? ` (${t.me})` : ""}${p.isTest ? " · Test" : ""}`;

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <label className="block text-sm font-medium">
        {t.forWhom}
        <select
          name="assignee"
          value={assignee}
          onChange={(e) => {
            const v = e.target.value;
            setAssignee(v);
            if (!touched) setReviewer(v && v !== me ? me : "");
            else if (reviewer === v) setReviewer(""); // nobody reviews their own work
          }}
          className={field}
        >
          {allowNoAssignee && <option value="">–</option>}
          {people.map((p) => (
            <option key={p.id} value={p.id}>
              {label(p)}
            </option>
          ))}
        </select>
      </label>
      <label className="block text-sm font-medium">
        👁 {t.reviewer}
        <select
          name="reviewer"
          value={reviewer}
          onChange={(e) => {
            setTouched(true);
            setReviewer(e.target.value);
          }}
          className={field}
        >
          <option value="">— {t.nobody} —</option>
          {people
            .filter((p) => p.id !== assignee)
            .map((p) => (
              <option key={p.id} value={p.id}>
                {label(p)}
              </option>
            ))}
        </select>
        <span className="mt-1 block text-xs font-normal text-neutral-500">{t.reviewerHint}</span>
      </label>
    </div>
  );
}
