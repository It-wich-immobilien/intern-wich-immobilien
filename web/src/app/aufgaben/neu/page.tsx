// /aufgaben/neu – new task AUF-x: for yourself or a colleague, with deadline and people to keep in the loop.
import Link from "next/link";
import { redirect } from "next/navigation";
import { getMessages } from "@/i18n/server";
import { getViewer } from "@/lib/shell/viewer";
import { createTask } from "@/lib/tickets/actions";
import { getPeople } from "@/lib/tickets/people";
import { PRIORITIES } from "@/lib/tickets/types";
import { PeopleSelect } from "@/components/tickets/PeopleSelect";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { Alert } from "@/components/ui/Alert";

const field = "mt-1 block w-full rounded-md border border-neutral-300 bg-white px-3 py-2";

export default async function NewTask({ searchParams }: { searchParams: Promise<{ fehler?: string; fuer?: string }> }) {
  const { t } = await getMessages();
  const tt = t.tickets;
  const ta = t.tasks;
  const viewer = await getViewer();
  if (!viewer) redirect("/anmelden");
  const { fehler, fuer } = await searchParams;
  const people = await getPeople(viewer);
  const canDev = viewer.roles.includes("admin") || viewer.roles.includes("management");

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <p className="text-sm">
        <Link href="/aufgaben" className="text-neutral-500 hover:underline">
          ← {ta.title}
        </Link>
      </p>
      <form action={createTask} className="space-y-4 rounded-lg border border-neutral-200 bg-white p-4 md:p-6">
        <h1 className="text-2xl font-bold">{ta.new}</h1>
        <p className="text-sm text-neutral-600">{ta.newIntro}</p>
        {fehler && <Alert kind="error">{tt.errors[fehler as keyof typeof tt.errors] ?? tt.errors.generic}</Alert>}
        <label className="block text-sm font-medium">
          {ta.forWhom}
          <select name="assignee" defaultValue={fuer ?? viewer.id} className={field + " sm:w-80"}>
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
          <input name="title" required maxLength={200} placeholder={ta.titlePh} className={field} />
        </label>
        <label className="block text-sm font-medium">
          {tt.fields.description}
          <textarea name="description" rows={5} className={field} />
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm font-medium">
            {ta.due}
            <input type="date" name="due" className={field} />
          </label>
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
        </div>
        <div className="text-sm">
          <p className="font-medium">{ta.people}</p>
          <p className="mb-2 text-xs text-neutral-500">{ta.peopleHint}</p>
          <PeopleSelect name="people" people={people} t={ta.picker} />
        </div>
        <p className="text-xs text-neutral-500">{ta.urgentHint}</p>
        <div className="sm:w-56">
          <SubmitButton label={ta.create} pendingLabel={t.auth.pending} />
        </div>
        {canDev && (
          <p className="border-t border-neutral-200 pt-3 text-xs text-neutral-500">
            {ta.devHint}{" "}
            <Link href="/board/neu" className="underline">
              {ta.devLink}
            </Link>
          </p>
        )}
      </form>
    </div>
  );
}
