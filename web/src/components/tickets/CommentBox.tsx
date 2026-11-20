"use client";
// Write a comment (and/or attach screenshots) under a ticket.
import { useState } from "react";
import { useRouter } from "next/navigation";
import type { Messages } from "@/i18n/config";
import { commentTicket } from "@/lib/tickets/actions";
import { uploadTicketFiles } from "@/lib/tickets/files";
import { FilePicker } from "./FilePicker";
import { Alert } from "@/components/ui/Alert";

export function CommentBox({ ticketId, t }: { ticketId: string; t: Messages["tickets"] }) {
  const router = useRouter();
  const [body, setBody] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function send() {
    if (busy || (!body.trim() && !files.length)) return;
    setBusy(true);
    setError("");
    const res = await commentTicket(ticketId, body);
    if (!res.ok) {
      setBusy(false);
      setError(t.errors[res.error as keyof typeof t.errors] ?? t.errors.generic);
      return;
    }
    try {
      if (files.length) await uploadTicketFiles(ticketId, files);
    } catch {
      setError(t.fileErrors.failed);
    }
    setBody("");
    setFiles([]);
    setBusy(false);
    router.refresh();
  }

  return (
    <div className="space-y-3" data-files-scope>
      {error && <Alert kind="error">{error}</Alert>}
      <textarea
        value={body}
        onChange={(e) => setBody(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) send();
        }}
        rows={3}
        placeholder={t.commentPh}
        className="block w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-sm"
      />
      <FilePicker files={files} onChange={setFiles} onError={(c) => setError(t.fileErrors[c as keyof typeof t.fileErrors] ?? t.fileErrors.failed)} t={t.files} pasteAnywhere />
      <button
        type="button"
        onClick={send}
        disabled={busy}
        className="rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-700 disabled:opacity-60"
      >
        {busy ? t.sending : t.comment}
      </button>
    </div>
  );
}
