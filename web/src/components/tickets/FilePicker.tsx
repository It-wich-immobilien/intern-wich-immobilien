"use client";
// Pick screenshots/PDFs: button, or paste a screenshot with Ctrl+V (Windows: Win+Shift+S, then Ctrl+V).
import { useEffect, useRef } from "react";
import { ACCEPT, checkFile } from "@/lib/tickets/files";
import { UploadError } from "@/lib/wiki/files";
import { FileText, Paperclip, X } from "lucide-react";

export function FilePicker({
  files,
  onChange,
  onError,
  t,
}: {
  files: File[];
  onChange: (files: File[]) => void;
  onError: (code: string) => void;
  t: { add: string; pasteHint: string; remove: string };
}) {
  const input = useRef<HTMLInputElement>(null);
  const filesRef = useRef(files);
  filesRef.current = files;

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
    if (ok.length) onChange([...filesRef.current, ...ok].slice(0, 5));
  }

  // Ctrl+V anywhere on the page adds a pasted screenshot
  useEffect(() => {
    function paste(e: ClipboardEvent) {
      const pasted = [...(e.clipboardData?.files ?? [])];
      if (pasted.length) {
        e.preventDefault();
        add(pasted.map((f, i) => (f.name && f.name !== "image.png" ? f : new File([f], `Screenshot-${Date.now()}-${i}.png`, { type: f.type }))));
      }
    }
    window.addEventListener("paste", paste);
    return () => window.removeEventListener("paste", paste);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => input.current?.click()}
          className="btn btn-secondary py-1.5"
        >
          <Paperclip className="h-4 w-4" aria-hidden /> {t.add}
        </button>
        <span className="text-xs text-neutral-500">{t.pasteHint}</span>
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
              <button
                type="button"
                onClick={() => onChange(files.filter((_, j) => j !== i))}
                aria-label={t.remove}
                className="text-neutral-500 hover:text-red-700"
              >
                <X className="h-3.5 w-3.5" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
