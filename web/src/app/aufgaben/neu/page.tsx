// /aufgaben/neu – new task AUF-x: for yourself or a colleague, with deadline and people to keep in the loop.
import Link from "next/link";
import { redirect } from "next/navigation";
import { getMessages } from "@/i18n/server";
import { getViewer } from "@/lib/shell/viewer";
import { createTaskResult } from "@/lib/tickets/actions";
import { getPeople } from "@/lib/tickets/people";
import { PRIORITIES } from "@/lib/tickets/types";
import { PeopleSelect } from "@/components/tickets/PeopleSelect";
import { AssigneeReviewer } from "@/components/tickets/AssigneeReviewer";
import { ConfidentialBox } from "@/components/tickets/ConfidentialBox";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { Alert } from "@/components/ui/Alert";
import { FilesForm, FormFiles } from "@/components/tickets/FilesForm";

import { GermanHint } from "@/components/ui/GermanHint";
const field = "field mt-1 block w-full";

export default async function NewTask({ searchParams }: { searchParams: Promise<{ fehler?: string; fuer?: string; titel?: string }> }) {
  const { t } = await getMessages();
  const tt = t.tickets;
  const ta = t.tasks;
  const viewer = await getViewer();
  if (!viewer) redirect("/anmelden");
  const { fehler, fuer, titel } = await searchParams; // titel: from "Meine Notizen" → "Als Aufgabe"
  const people = await getPeople(viewer);
  const canDev = viewer.roles.includes("admin") || viewer.roles.includes("management");

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <p className="text-sm">
        <Link href="/aufgaben" className="text-neutral-500 hover:underline">
          ← {ta.title}
        </Link>
      </p>
      <FilesForm action={createTaskResult} next="/tickets/{key}?neu=1" errorPath="/aufgaben/neu" className="space-y-4 card p-4 md:p-6">
        <h1 className="text-2xl font-bold">{ta.new}</h1>
        <p className="text-sm text-neutral-600">{ta.newIntro}</p>
        {fehler && <Alert kind="error">{tt.errors[fehler as keyof typeof tt.errors] ?? tt.errors.generic}</Alert>}
        <AssigneeReviewer people={people} me={viewer.id} defaultAssignee={fuer} t={ta} />
        <label className="block text-sm font-medium">
          {tt.fields.title}
          <input name="title" required maxLength={200} defaultValue={titel?.slice(0, 200)} placeholder={ta.titlePh} className={field} />
        </label>
        <label className="block text-sm font-medium">
          {tt.fields.description}
          <textarea name="description" rows={5} className={field} />
          <GermanHint />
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
        <FormFiles t={tt.files} errors={tt.fileErrors} />
        <ConfidentialBox t={tt.confidential} />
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
      </FilesForm>
    </div>
  );
}
