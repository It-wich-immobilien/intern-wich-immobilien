// /aufgaben/idee – "Neue Idee" (IDEE-x): only Admins + Geschäftsführung. An idea is discussed before it
// becomes a ticket: creator, for whom, people involved – no reviewer, no sub-tickets. The creator decides
// "Angenommen" / "Abgelehnt"; an accepted idea becomes a WICH ticket with one click.
import Link from "next/link";
import { redirect } from "next/navigation";
import { Lightbulb } from "lucide-react";
import { getMessages } from "@/i18n/server";
import { getViewer } from "@/lib/shell/viewer";
import { createIdeaResult } from "@/lib/tickets/actions";
import { getPeople } from "@/lib/tickets/people";
import { PeopleSelect } from "@/components/tickets/PeopleSelect";
import { ConfidentialBox } from "@/components/tickets/ConfidentialBox";
import { FilesForm, FormFiles } from "@/components/tickets/FilesForm";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { Alert } from "@/components/ui/Alert";

import { GermanHint } from "@/components/ui/GermanHint";
const field = "field mt-1 block w-full";

export default async function NewIdeaPage({ searchParams }: { searchParams: Promise<{ fehler?: string; fuer?: string }> }) {
  const { t } = await getMessages();
  const tt = t.tickets;
  const ti = t.ideas;
  const viewer = await getViewer();
  if (!viewer) redirect("/anmelden");
  const { fehler, fuer } = await searchParams;
  const allowed = viewer.roles.includes("admin") || viewer.roles.includes("management");
  if (!allowed) {
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <Alert kind="error">{ti.onlyLeads}</Alert>
        <Link href="/aufgaben?ansicht=ideen" className="text-sm underline">
          ← {ti.title}
        </Link>
      </div>
    );
  }
  const people = (await getPeople(viewer)).filter((p) => p.id !== viewer.id);

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <p className="text-sm">
        <Link href="/aufgaben?ansicht=ideen" className="text-neutral-500 hover:underline">
          ← {ti.title}
        </Link>
      </p>
      <FilesForm action={createIdeaResult} next="/tickets/{key}?neu=1" errorPath="/aufgaben/idee" className="card space-y-4 p-4 md:p-6">
        <h1 className="flex items-center gap-2 text-2xl font-bold">
          <Lightbulb className="h-6 w-6 text-amber-500" aria-hidden /> {ti.new}
        </h1>
        <p className="text-sm text-neutral-600">{ti.newIntro}</p>
        {fehler && <Alert kind="error">{tt.errors[fehler as keyof typeof tt.errors] ?? tt.errors.generic}</Alert>}
        <label className="block text-sm font-medium">
          {ti.forWhom}
          <select name="assignee" required defaultValue={fuer ?? ""} className={field}>
            <option value="" disabled>
              {ti.choose}
            </option>
            {people.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
                {p.isTest ? " · Test" : ""}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm font-medium">
          {tt.fields.title}
          <input name="title" required maxLength={200} placeholder={ti.titlePh} className={field} />
        </label>
        <label className="block text-sm font-medium">
          {tt.fields.description}
          <textarea name="description" rows={7} placeholder={ti.descriptionPh} className={field} />
          <GermanHint />
        </label>
        <div className="text-sm">
          <p className="font-medium">{t.tasks.people}</p>
          <p className="mb-2 text-xs text-neutral-500">{ti.peopleHint}</p>
          <PeopleSelect name="people" people={people} t={t.tasks.picker} />
        </div>
        <FormFiles t={tt.files} errors={tt.fileErrors} />
        <ConfidentialBox t={tt.confidential} />
        <div className="sm:w-56">
          <SubmitButton label={ti.create} pendingLabel={t.auth.pending} />
        </div>
      </FilesForm>
    </div>
  );
}
