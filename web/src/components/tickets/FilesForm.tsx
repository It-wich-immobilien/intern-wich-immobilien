"use client";
// A ticket form with attachments (task, development ticket, sub-ticket):
//   1. the server action creates the ticket and returns its number,
//   2. the browser uploads the attached files to it (with the person's own login),
//   3. the new ticket opens.
// <FormFiles> can be placed anywhere inside the form; the whole form accepts dropped files.
import { createContext, useContext, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { uploadTicketFiles } from "@/lib/tickets/files";
import { FilePicker } from "./FilePicker";
import { Alert } from "@/components/ui/Alert";

type Result = { ok: true; id: string; key: string } | { ok: false; error: string };
type FileTexts = { add: string; pasteHint: string; remove: string; dropHint?: string; dropHere?: string };

const Ctx = createContext<{ files: File[]; setFiles: (f: File[]) => void } | null>(null);

export function FilesForm({
  action,
  next,
  errorPath,
  className,
  children,
}: {
  action: (formData: FormData) => Promise<Result>;
  next: string; // where to go afterwards, "{key}" = the new ticket, e.g. "/tickets/{key}?neu=1"
  errorPath: string; // where errors are shown (?fehler=…)
  className?: string;
  children: ReactNode;
}) {
  const router = useRouter();
  const [files, setFiles] = useState<File[]>([]);
  const sep = (url: string) => (url.includes("?") ? "&" : "?");

  async function submit(formData: FormData) {
    const r = await action(formData);
    if (!r.ok) {
      router.push(`${errorPath}${sep(errorPath)}fehler=${r.error}`);
      return;
    }
    let url = next.replace("{key}", r.key);
    if (files.length) {
      try {
        await uploadTicketFiles(r.id, files);
      } catch {
        // the ticket exists – the files can be attached again on its page
        url = `/tickets/${r.key}${sep(`/tickets/${r.key}`)}fehler=upload`;
      }
    }
    setFiles([]);
    router.push(url);
    router.refresh();
  }

  return (
    <Ctx.Provider value={{ files, setFiles }}>
      <form action={submit} className={className}>
        {children}
      </form>
    </Ctx.Provider>
  );
}

// The attachment field inside a FilesForm
export function FormFiles({ t, errors, className }: { t: FileTexts; errors: Record<string, string>; className?: string }) {
  const ctx = useContext(Ctx);
  const [error, setError] = useState("");
  if (!ctx) return null;
  return (
    <div className={className}>
      {error && (
        <div className="mb-2">
          <Alert kind="error">{error}</Alert>
        </div>
      )}
      <FilePicker
        files={ctx.files}
        onChange={(f) => {
          setError("");
          ctx.setFiles(f);
        }}
        onError={(c) => setError(errors[c] ?? errors.failed)}
        t={t}
      />
    </div>
  );
}
