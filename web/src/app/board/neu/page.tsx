// /board/neu – new development ticket WICH-x (Admin + Geschäftsführung), e.g. Niclas → Caleb.
// The number is given automatically. Optional: for whom, deadline, people to keep in the loop.
import Link from "next/link";
import { redirect } from "next/navigation";
import { getMessages } from "@/i18n/server";
import { getViewer } from "@/lib/shell/viewer";
import { createOwnTicketResult } from "@/lib/tickets/actions";
import { PRIORITIES, STATUSES } from "@/lib/tickets/types";
import { getPeople } from "@/lib/tickets/people";
import { PeopleSelect } from "@/components/tickets/PeopleSelect";
import { AssigneeReviewer } from "@/components/tickets/AssigneeReviewer";
import { ConfidentialBox } from "@/components/tickets/ConfidentialBox";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { Alert } from "@/components/ui/Alert";
import { FilesForm, FormFiles } from "@/components/tickets/FilesForm";

import { GermanHint } from "@/components/ui/GermanHint";
const field = "field mt-1 block w-full";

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
      <FilesForm action={createOwnTicketResult} next="/tickets/{key}" errorPath="/board/neu" className="space-y-4 card p-4 md:p-6">
        <h1 className="text-2xl font-bold">{tt.newOwn}</h1>
        <p className="text-sm text-neutral-600">{tt.newOwnIntro}</p>
        {fehler && <Alert kind="error">{tt.errors[fehler as keyof typeof tt.errors] ?? tt.errors.generic}</Alert>}
        <AssigneeReviewer people={people} me={viewer.id} t={ta} />
        <label className="block text-sm font-medium">
          {tt.fields.title}
          <input name="title" required maxLength={200} placeholder={tt.fields.titlePh} className={field} />
        </label>
        <label className="block text-sm font-medium">
          {tt.fields.description}
          <textarea name="description" rows={8} className={field} />
          <GermanHint />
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
        <FormFiles t={tt.files} errors={tt.fileErrors} />
        <ConfidentialBox t={tt.confidential} />
        <div className="sm:w-56">
          <SubmitButton label={tt.create} pendingLabel={t.auth.pending} />
        </div>
      </FilesForm>
    </div>
  );
}
