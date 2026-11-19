// /board/neu – new development ticket WICH-x (Admin + Geschäftsführung), e.g. Niclas → Caleb.
// The number is given automatically. Optional: for whom, deadline, people to keep in the loop.
import Link from "next/link";
import { redirect } from "next/navigation";
import { getMessages } from "@/i18n/server";
import { getViewer } from "@/lib/shell/viewer";
import { createOwnTicket } from "@/lib/tickets/actions";
import { PRIORITIES, STATUSES } from "@/lib/tickets/types";
import { getPeople } from "@/lib/tickets/people";
import { PeopleSelect } from "@/components/tickets/PeopleSelect";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { Alert } from "@/components/ui/Alert";

const field = "mt-1 block w-full rounded-md border border-neutral-300 bg-white px-3 py-2";

export default async function NewOwnTicket({ searchParams }: { searchParams: Promise<{ fehler?: string }> }) {
  const { t } = await getMessages();
  const tt = t.tickets;
  const viewer = await getViewer();
  if (!viewer) redirect("/anmelden");
  // own roles (not the "Ansicht als" person): creating WICH tickets is never done on someone's behalf
  if (viewer.actingAs || !(viewer.isAdmin || viewer.roles.includes("management")))
    return <Alert kind="error">{tt.errors.notAllowed}</Alert>;
  const { fehler } = await searchParams;
  const people = await getPeople(viewer);
  const ta = t.tasks;

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <p className="text-sm">
        <Link href={viewer.isAdmin ? "/board" : "/aufgaben"} className="text-neutral-500 hover:underline">
          ← {viewer.isAdmin ? tt.board : t.tasks.title}
        </Link>
      </p>
      <form action={createOwnTicket} className="space-y-4 rounded-lg border border-neutral-200 bg-white p-4 md:p-6">
        <h1 className="text-2xl font-bold">{tt.newOwn}</h1>
        <p className="text-sm text-neutral-600">{tt.newOwnIntro}</p>
        {fehler && <Alert kind="error">{tt.errors[fehler as keyof typeof tt.errors] ?? tt.errors.generic}</Alert>}
        <label className="block text-sm font-medium">
          {ta.forWhom}
          <select name="assignee" defaultValue={viewer.id} className={field + " sm:w-80"}>
            {people.map((p) => (
              <option key={p.id} value={p.id}>
                {p.id === viewer.id ? `${p.name} (${ta.me})` : p.name}
                {p.isTest ? " · Test" : ""}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm font-medium">
          {tt.fields.title}
          <input name="title" required maxLength={200} placeholder={tt.fields.titlePh} className={field} />
        </label>
        <label className="block text-sm font-medium">
          {tt.fields.description}
          <textarea name="description" rows={8} className={field} />
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm font-medium">
            {tt.priority}
            <select name="priority" defaultValue="normal" className={field}>
              {PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {tt.priorities[p]}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm font-medium">
            {tt.status}
            <select name="status" defaultValue="neu" className={field}>
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {tt.statuses[s]}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label className="block text-sm font-medium sm:w-1/2">
          {ta.due}
          <input type="date" name="due" className={field} />
        </label>
        <div className="text-sm">
          <p className="font-medium">{ta.people}</p>
          <p className="mb-2 text-xs text-neutral-500">{ta.peopleHint}</p>
          <PeopleSelect name="people" people={people} t={ta.picker} />
        </div>
        <div className="sm:w-56">
          <SubmitButton label={tt.create} pendingLabel={t.auth.pending} />
        </div>
      </form>
    </div>
  );
}
