"use client";
// Write a comment (and/or attach files) under a ticket. The files belong to the comment and show in it (0048).
// @-Erwähnungen (0037): "@" tippen → Liste der Kolleg:innen, mit Klick, Enter oder Tab auswählen.
// Erwähnte bekommen eine Benachrichtigung (Glocke), sofern sie das Ticket sehen dürfen.
import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { Messages } from "@/i18n/config";
import { commentTicket } from "@/lib/tickets/actions";
import { uploadTicketFiles } from "@/lib/tickets/files";
import { FilePicker } from "./FilePicker";
import { Alert } from "@/components/ui/Alert";
import { AtSign } from "lucide-react";

import { GermanHint } from "@/components/ui/GermanHint";
export type MentionPerson = { id: string; name: string };

// Text vor dem Cursor endet mit "@…" (höchstens zwei Wörter, z. B. "@Niclas W")
const MENTION_AT_END = /(^|\s)@([\p{L}\p{M}.'-]*(?: [\p{L}\p{M}.'-]*)?)$/u;

export function CommentBox({
  ticketId,
  t,
  people = [],
  me,
}: {
  ticketId: string;
  t: Messages["tickets"];
  people?: MentionPerson[];
  me?: string;
}) {
  const router = useRouter();
  const ref = useRef<HTMLTextAreaElement>(null);
  const [body, setBody] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState<string | null>(null); // null = Liste zu
  const [active, setActive] = useState(0);
  const [picked, setPicked] = useState<MentionPerson[]>([]);

  const others = useMemo(() => people.filter((p) => p.id !== me), [people, me]);
  const matches = useMemo(() => {
    if (query === null) return [];
    const q = query.trim().toLowerCase();
    return others
      .filter((p) => {
        const n = p.name.toLowerCase();
        return !q || n.startsWith(q) || n.split(/\s+/).some((w) => w.startsWith(q));
      })
      .slice(0, 6);
  }, [others, query]);
  const open = query !== null && matches.length > 0;

  function update(value: string, caret: number) {
    setBody(value);
    const m = value.slice(0, caret).match(MENTION_AT_END);
    setQuery(m ? m[2] : null);
    setActive(0);
  }

  function choose(p: MentionPerson) {
    const el = ref.current;
    const caret = el?.selectionStart ?? body.length;
    const before = body.slice(0, caret);
    const m = before.match(MENTION_AT_END);
    if (!m) return;
    const start = caret - m[2].length - 1; // Position des "@"
    const insert = `@${p.name} `;
    const next = body.slice(0, start) + insert + body.slice(caret);
    setBody(next);
    setPicked((prev) => (prev.some((x) => x.id === p.id) ? prev : [...prev, p]));
    setQuery(null);
    requestAnimationFrame(() => {
      el?.focus();
      const pos = start + insert.length;
      el?.setSelectionRange(pos, pos);
    });
  }

  async function send() {
    if (busy || (!body.trim() && !files.length)) return;
    setBusy(true);
    setError("");
    setNotice("");
    // Nur wer noch als "@Name" im Text steht, wird benachrichtigt
    const mentioned = picked.filter((p) => body.includes(`@${p.name}`));
    const res = await commentTicket(ticketId, body, mentioned.map((p) => p.id), files.length > 0);
    if (!res.ok) {
      setBusy(false);
      setError(t.errors[res.error as keyof typeof t.errors] ?? t.errors.generic);
      return;
    }
    try {
      if (files.length) await uploadTicketFiles(ticketId, files, res.commentId);
    } catch {
      setError(t.fileErrors.failed);
    }
    if (res.notVisible?.length) {
      const names = res.notVisible.map((id) => others.find((p) => p.id === id)?.name ?? "?").join(", ");
      setNotice(t.mentionNotVisible.replace("{names}", names));
    }
    setBody("");
    setFiles([]);
    setPicked([]);
    setBusy(false);
    router.refresh();
  }

  return (
    <div className="space-y-3" data-files-scope>
      {error && <Alert kind="error">{error}</Alert>}
      {notice && <p role="status" className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">{notice}</p>}
      <div className="relative">
        <textarea
          ref={ref}
          value={body}
          onChange={(e) => update(e.target.value, e.target.selectionStart ?? e.target.value.length)}
          onClick={(e) => update(e.currentTarget.value, e.currentTarget.selectionStart ?? 0)}
          onBlur={() => setTimeout(() => setQuery(null), 150)}
          onKeyDown={(e) => {
            if (open) {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setActive((a) => (a + 1) % matches.length);
                return;
              }
              if (e.key === "ArrowUp") {
                e.preventDefault();
                setActive((a) => (a - 1 + matches.length) % matches.length);
                return;
              }
              if ((e.key === "Enter" && !e.ctrlKey && !e.metaKey) || e.key === "Tab") {
                e.preventDefault();
                choose(matches[active]);
                return;
              }
              if (e.key === "Escape") {
                e.preventDefault();
                setQuery(null);
                return;
              }
            }
            if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) send();
          }}
          rows={3}
          placeholder={t.commentPh}
          aria-autocomplete="list"
          aria-expanded={open}
          className="block w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-sm"
        />
        <GermanHint />
        {open && (
          <ul
            role="listbox"
            className="absolute left-2 top-full z-20 mt-1 w-64 overflow-hidden rounded-md border border-neutral-200 bg-white shadow-lg"
          >
            {matches.map((p, i) => (
              <li key={p.id} role="option" aria-selected={i === active}>
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault(); // Fokus im Textfeld behalten
                    choose(p);
                  }}
                  onMouseEnter={() => setActive(i)}
                  className={"flex w-full items-center gap-2 px-3 py-2 text-left text-sm " + (i === active ? "bg-brand/10 text-brand" : "text-neutral-800")}
                >
                  <AtSign className="h-3.5 w-3.5 shrink-0" aria-hidden />
                  {p.name}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      {others.length > 0 && <p className="text-xs text-neutral-500">{t.mentionHint}</p>}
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
