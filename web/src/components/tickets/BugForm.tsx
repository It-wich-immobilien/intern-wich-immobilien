"use client";
// "Fehler melden" (BUG-x, 0045): a fault in Wich Intern itself. Short questions, how bad it is (→ priority),
// screenshots. Page, browser, screen size and language are added automatically – nobody has to type them.
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { Messages } from "@/i18n/config";
import { reportBug } from "@/lib/tickets/actions";
import { uploadTicketFiles } from "@/lib/tickets/files";
import { SEVERITIES, type Severity } from "@/lib/tickets/types";
import { FilePicker } from "./FilePicker";
import { Alert } from "@/components/ui/Alert";
import { Info, ShieldAlert } from "lucide-react";

import { GermanHint } from "@/components/ui/GermanHint";
const field = "field mt-1 block w-full";

// Only a path inside Wich Intern is taken over (no other addresses, no query values with possible data)
const cleanPage = (v: string | null) =>
  v && v.startsWith("/") && !v.startsWith("//") ? v.replace(/[^\w\-./]/g, "").slice(0, 200) : "";

export function BugForm({ t, page, locale }: { t: Messages["tickets"]; page: string | null; locale: string }) {
  const router = useRouter();
  const tb = t.bug;
  const [severity, setSeverity] = useState<Severity | "">("");
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [ctx, setCtx] = useState({ browser: "", screen: "" });
  const seite = cleanPage(page);

  useEffect(() => {
    setCtx({ browser: navigator.userAgent.slice(0, 300), screen: `${window.innerWidth} × ${window.innerHeight}` });
  }, []);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const f = new FormData(e.currentTarget);
    const get = (k: string) => String(f.get(k) ?? "").trim();
    setBusy(true);
    setError("");
    const res = await reportBug({
      title: get("title"),
      answers: {
        doing: get("doing"),
        happened: get("happened"),
        expected: get("expected"),
        steps: get("steps"),
        severity,
        page: get("page") || seite,
        browser: ctx.browser,
        screen: ctx.screen,
        language: locale,
      },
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
        {tb.title}
        <input name="title" required maxLength={200} placeholder={tb.titlePh} className={field} />
      </label>
      <label className="block text-sm font-medium">
        {tb.doing}
        <textarea name="doing" required rows={2} placeholder={tb.doingPh} className={field} />
      </label>
      <label className="block text-sm font-medium">
        {tb.happened}
        <textarea name="happened" required rows={3} placeholder={tb.happenedPh} className={field} />
      </label>
      <label className="block text-sm font-medium">
        {tb.expected}
        <textarea name="expected" required rows={2} placeholder={tb.expectedPh} className={field} />
      </label>
      <label className="block text-sm font-medium">
        {tb.steps} <span className="font-normal text-neutral-500">({t.optional})</span>
        <textarea name="steps" rows={3} placeholder={tb.stepsPh} className={field} />
        <GermanHint />
      </label>

      <fieldset className="text-sm">
        <legend className="font-medium">{tb.severity}</legend>
        <div className="mt-2 space-y-2">
          {SEVERITIES.map((s) => (
            <label key={s} className="flex items-start gap-2">
              <input type="radio" name="severity" value={s} required checked={severity === s} onChange={() => setSeverity(s)} className="mt-1" />
              <span>
                {tb.severities[s]}
                <span className="block text-xs text-neutral-500">{tb.severityHints[s]}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <label className="block text-sm font-medium">
        {tb.page}
        <input name="page" defaultValue={seite} maxLength={200} placeholder="/aufgaben" className={field + " font-mono text-xs"} />
      </label>

      <div className="text-sm">
        <p className="mb-2 font-medium">{tb.screenshot}</p>
        <FilePicker files={files} onChange={setFiles} onError={(c) => setError(t.fileErrors[c as keyof typeof t.fileErrors] ?? t.fileErrors.failed)} t={t.files} pasteAnywhere />
      </div>

      <p className="flex items-start gap-2 rounded-md border border-neutral-200 bg-neutral-50 p-3 text-xs text-neutral-600">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-neutral-500" aria-hidden />
        <span>
          {tb.auto} <span className="font-mono">{ctx.screen}</span>
        </span>
      </p>

      <button type="submit" disabled={busy || !severity} className="btn btn-primary px-5 py-2.5">
        {busy ? t.sending : tb.send}
      </button>
    </form>
  );
}
