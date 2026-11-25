"use client";
// Attach screenshots/PDFs – three ways, in every ticket form and comment:
//  • click "Datei anhängen"
//  • drag files onto the form (the whole form is the drop zone, it lights up)
//  • paste a screenshot with Ctrl + V (Windows: Win + Shift + S or the Snipping Tool, then Ctrl + V)
// Paste goes to the picker whose form you are working in. With `pasteAnywhere` (Problem melden, comment
// box) a paste also counts when nothing is focused – never when you are typing in another form.
import { useEffect, useRef, useState } from "react";
import { ACCEPT, checkFile } from "@/lib/tickets/files";
import { UploadError } from "@/lib/wiki/files";
import { FileText, Paperclip, Upload, X } from "lucide-react";

const MAX_FILES = 5;

export function FilePicker({
  files,
  onChange,
  onError,
  t,
  pasteAnywhere = false,
}: {
  files: File[];
  onChange: (files: File[]) => void;
  onError: (code: string) => void;
  t: { add: string; pasteHint: string; remove: string; dropHint?: string; dropHere?: string };
  pasteAnywhere?: boolean;
}) {
  const root = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const filesRef = useRef(files);
  filesRef.current = files;
  const [dragging, setDragging] = useState(false);

  function add(list: File[]) {
    const ok: File[] = [];
    for (const f of list) {
      try {
        checkFile(f);
        ok.push(f);
      } catch (e) {
        onError(e instanceof UploadError ? e.code : "failed");
      }
    }
    if (ok.length) onChange([...filesRef.current, ...ok].slice(0, MAX_FILES));
  }
  const named = (list: File[]) =>
    list.map((f, i) => (f.name && f.name !== "image.png" ? f : new File([f], `Screenshot-${Date.now()}-${i}.png`, { type: f.type })));

  // the area this picker belongs to: its form, or the box marked data-files-scope (comment box)
  const scope = () => root.current?.closest("form, [data-files-scope]") ?? root.current?.parentElement ?? null;

  // Ctrl + V
  useEffect(() => {
    function paste(e: ClipboardEvent) {
      const pasted = [...(e.clipboardData?.files ?? [])];
      if (!pasted.length) return;
      const area = scope();
      const active = document.activeElement;
      const inside = !!area && !!active && area.contains(active);
      const nothingFocused = !active || active === document.body;
      if (!inside && !(pasteAnywhere && nothingFocused)) return;
      e.preventDefault();
      add(named(pasted));
    }
    window.addEventListener("paste", paste);
    return () => window.removeEventListener("paste", paste);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pasteAnywhere]);

  // drag & drop onto the whole form; dropping a file somewhere else on the page doesn't open it in the browser
  useEffect(() => {
    const area = scope();
    if (!area) return;
    const hasFiles = (e: DragEvent) => [...(e.dataTransfer?.types ?? [])].includes("Files");
    let depth = 0;
    const enter = (e: Event) => {
      if (!hasFiles(e as DragEvent)) return;
      depth++;
      setDragging(true);
    };
    const over = (e: Event) => {
      if (!hasFiles(e as DragEvent)) return;
      e.preventDefault();
      (e as DragEvent).dataTransfer!.dropEffect = "copy";
    };
    const leave = () => {
      depth = Math.max(0, depth - 1);
      if (!depth) setDragging(false);
    };
    const drop = (e: Event) => {
      const d = e as DragEvent;
      if (!hasFiles(d)) return;
      e.preventDefault();
      e.stopPropagation();
      depth = 0;
      setDragging(false);
      add(named([...(d.dataTransfer?.files ?? [])]));
    };
    const guard = (e: DragEvent) => {
      if (hasFiles(e)) e.preventDefault();
    };
    area.addEventListener("dragenter", enter);
    area.addEventListener("dragover", over);
    area.addEventListener("dragleave", leave);
    area.addEventListener("drop", drop);
    window.addEventListener("dragover", guard);
    window.addEventListener("drop", guard);
    return () => {
      area.removeEventListener("dragenter", enter);
      area.removeEventListener("dragover", over);
      area.removeEventListener("dragleave", leave);
      area.removeEventListener("drop", drop);
      window.removeEventListener("dragover", guard);
      window.removeEventListener("drop", guard);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div ref={root} className="space-y-2">
      <div
        className={
          "flex flex-wrap items-center gap-3 rounded-lg border-2 border-dashed px-3 py-2.5 transition-colors " +
          (dragging ? "border-brand bg-brand/5" : "border-neutral-200")
        }
      >
        {dragging ? (
          <p className="flex items-center gap-2 py-1 text-sm font-medium text-brand">
            <Upload className="h-4 w-4" aria-hidden /> {t.dropHere ?? t.add}
          </p>
        ) : (
          <>
            <button type="button" onClick={() => input.current?.click()} className="btn btn-secondary py-1.5" disabled={files.length >= MAX_FILES}>
              <Paperclip className="h-4 w-4" aria-hidden /> {t.add}
            </button>
            <span className="text-xs text-neutral-500">{t.dropHint ?? t.pasteHint}</span>
          </>
        )}
        <input
          ref={input}
          type="file"
          accept={ACCEPT}
          multiple
          hidden
          onChange={(e) => {
            add([...(e.target.files ?? [])]);
            e.target.value = "";
          }}
        />
      </div>
      {files.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {files.map((f, i) => (
            <li key={i} className="flex items-center gap-2 rounded-md border border-neutral-200 bg-neutral-50 px-2 py-1 text-xs">
              {f.type.startsWith("image/") ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={URL.createObjectURL(f)} alt="" className="h-10 w-14 rounded object-cover" />
              ) : (
                <FileText className="h-4 w-4" aria-hidden />
              )}
              <span className="max-w-40 truncate">{f.name}</span>
              <button type="button" onClick={() => onChange(files.filter((_, j) => j !== i))} aria-label={t.remove} className="text-neutral-500 hover:text-red-700">
                <X className="h-3.5 w-3.5" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
