"use client";
// "Problem melden": guided questions, priority (suggested from "Kannst du weiterarbeiten?"), screenshots.
import { useState } from "react";
import { useRouter } from "next/navigation";
import type { Messages } from "@/i18n/config";
import { reportProblem } from "@/lib/tickets/actions";
import { uploadTicketFiles } from "@/lib/tickets/files";
import { CATEGORIES, PRIORITIES, type Priority } from "@/lib/tickets/types";
import { FilePicker } from "./FilePicker";
import { Alert } from "@/components/ui/Alert";
import { Lock, ShieldAlert } from "lucide-react";

import { GermanHint } from "@/components/ui/GermanHint";
const SUGGEST: Record<string, Priority> = { ja: "normal", eingeschraenkt: "hoch", nein: "dringend" };
const field = "field mt-1 block w-full";

export function ReportForm({ t }: { t: Messages["tickets"] }) {
  const router = useRouter();
  const [category, setCategory] = useState("");
  const [work, setWork] = useState("");
  const [priority, setPriority] = useState<Priority>("normal");
  const [touched, setTouched] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const f = new FormData(e.currentTarget);
    const get = (k: string) => String(f.get(k) ?? "").trim();
    setBusy(true);
    setError("");
    const res = await reportProblem({
      title: get("title"),
      description: get("description"),
      category,
      priority,
      answers: { doing: get("doing"), happened: get("happened"), since: get("since"), work },
      confidential: f.get("confidential") === "on",
    });
    if (!res.ok) {
      setBusy(false);
      setError(t.errors[res.error as keyof typeof t.errors] ?? t.errors.generic);
      return;
    }
    try {
      if (files.length) await uploadTicketFiles(res.id, files);
      router.push(`/tickets/${res.key}?neu=1`);
    } catch {
      router.push(`/tickets/${res.key}?fehler=upload`);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      {error && <Alert kind="error">{error}</Alert>}
      <p className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /> {t.noSecrets}
      </p>

      <label className="block text-sm font-medium">
        {t.q.category}
        <select required value={category} onChange={(e) => setCategory(e.target.value)} className={field}>
          <option value="" disabled>
            {t.choose}
          </option>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {t.categories[c]}
            </option>
          ))}
        </select>
        {category && <span className="mt-1 block text-xs font-normal text-neutral-500">{t.categoryHints[category as keyof typeof t.categoryHints]}</span>}
      </label>

      <label className="block text-sm font-medium">
        {t.q.title}
        <input name="title" required maxLength={200} placeholder={t.q.titlePh} className={field} />
      </label>
      <label className="block text-sm font-medium">
        {t.q.doing}
        <textarea name="doing" rows={2} className={field} />
      </label>
      <label className="block text-sm font-medium">
        {t.q.happened}
        <textarea name="happened" rows={3} placeholder={t.q.happenedPh} className={field} />
        <GermanHint />
      </label>
      <label className="block text-sm font-medium">
        {t.q.since}
        <input name="since" placeholder={t.q.sincePh} className={field} />
      </label>

      <fieldset className="text-sm">
        <legend className="font-medium">{t.q.work}</legend>
        <div className="mt-2 flex flex-wrap gap-4">
          {(["ja", "eingeschraenkt", "nein"] as const).map((w) => (
            <label key={w} className="flex items-center gap-2">
              <input
                type="radio"
                name="work"
                value={w}
                required
                checked={work === w}
                onChange={() => {
                  setWork(w);
                  if (!touched) setPriority(SUGGEST[w]);
                }}
              />
              {t.work[w]}
            </label>
          ))}
        </div>
      </fieldset>

      <label className="block text-sm font-medium">
        {t.priority}
        <select
          value={priority}
          onChange={(e) => {
            setTouched(true);
            setPriority(e.target.value as Priority);
          }}
          className={field + " sm:w-64"}
        >
          {PRIORITIES.map((p) => (
            <option key={p} value={p}>
              {t.priorities[p]}
            </option>
          ))}
        </select>
        <span className="mt-1 block text-xs font-normal text-neutral-500">{t.priorityHint}</span>
      </label>

      <label className="block text-sm font-medium">
        {t.q.more}
        <textarea name="description" rows={3} className={field} />
        <GermanHint />
      </label>

      <div className="text-sm">
        <p className="mb-2 font-medium">{t.q.screenshot}</p>
        <FilePicker files={files} onChange={setFiles} onError={(c) => setError(t.fileErrors[c as keyof typeof t.fileErrors] ?? t.fileErrors.failed)} t={t.files} pasteAnywhere />
      </div>

      <label className="flex items-start gap-2 rounded-md border border-neutral-200 bg-neutral-50 p-3 text-sm">
        <input type="checkbox" name="confidential" className="mt-0.5 h-4 w-4" />
        <span>
          <span className="flex items-center gap-1.5 font-medium">
            <Lock className="h-4 w-4 text-neutral-500" aria-hidden /> {t.confidential.label}
          </span>
          <span className="block text-xs text-neutral-500">{t.confidential.hintIt}</span>
        </span>
      </label>

      <button
        type="submit"
        disabled={busy}
        className="btn btn-primary px-5 py-2.5"
      >
        {busy ? t.sending : t.send}
      </button>
    </form>
  );
}
