"use client";
// Edit form: title + content (block editor or raw Markdown) + save / submit for approval.
import dynamic from "next/dynamic";
import Link from "next/link";
import { useActionState, useState } from "react";
import { savePage, type SaveState } from "@/lib/wiki/actions";
import type { Messages } from "@/i18n/config";
import { Alert } from "@/components/ui/Alert";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { MarkdownPreview } from "./MarkdownPreview";
import { Paperclip, PenLine } from "lucide-react";
import { GermanHint } from "@/components/ui/GermanHint";
import {
  ACCEPT,
  drawingsIn,
  markdownFor,
  sceneUrlOf,
  uploadWikiFile,
  UploadError,
  type UploadErrorCode,
} from "@/lib/wiki/files";

// The editor only works in the browser (not on the server).
const BlockEditor = dynamic(() => import("./BlockEditor"), {
  ssr: false,
  loading: () => <div className="h-64 animate-pulse rounded-md bg-neutral-100" />,
});
// Drawing board (large) – only loaded when someone opens it.
const DrawingEditor = dynamic(() => import("./DrawingEditor"), { ssr: false });

type Props = {
  t: Messages["wikiEdit"];
  pending: string;
  locale: "de" | "en";
  direct: boolean; // true = goes live immediately, false = suggestion
  mode: "new" | "edit";
  initialTitle: string;
  initialMarkdown: string;
  pageId?: string;
  parentId?: string;
  requestId?: string;
  baseUpdatedAt?: string;
  cancelHref: string;
  contextLabel: string; // e.g. "Neue Seite unter: Überblick"
  folder: string; // uploads get the access of this page (the page itself, or the parent for new pages)
};

export function PageEditor(props: Props) {
  const { t } = props;
  const [state, action] = useActionState<SaveState, FormData>(savePage, { status: "idle" });
  const [title, setTitle] = useState(props.initialTitle);
  const [markdown, setMarkdown] = useState(props.initialMarkdown);
  const [json, setJson] = useState<unknown>(null);
  const [tab, setTab] = useState<"editor" | "markdown" | "preview">("editor");
  // Each switch back to the editor re-reads the Markdown (key forces a fresh editor).
  const [editorKey, setEditorKey] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<UploadErrorCode | "empty" | null>(null);
  // null = closed, "new" = new drawing, otherwise the picture URL of the drawing being edited
  const [drawing, setDrawing] = useState<string | null>(null);
  const drawings = drawingsIn(markdown);

  // Change the Markdown from outside the editor (upload, drawing) → editor reloads it
  function changeMarkdown(next: (current: string) => string) {
    setMarkdown(next);
    if (tab === "editor") {
      setJson(null);
      setEditorKey((k) => k + 1);
    }
  }

  async function onPickFiles(files: FileList | null) {
    if (!files?.length) return;
    setUploading(true);
    setUploadError(null);
    const snippets: string[] = [];
    for (const file of Array.from(files)) {
      try {
        snippets.push(markdownFor(await uploadWikiFile(props.folder, file), file.name));
      } catch (e) {
        setUploadError(e instanceof UploadError ? e.code : "failed");
      }
    }
    if (snippets.length) changeMarkdown((m) => `${m.trimEnd()}\n\n${snippets.join("\n\n")}\n`);
    setUploading(false);
  }

  function onDrawingSaved(pngUrl: string) {
    const old = drawing;
    setDrawing(null);
    if (old && old !== "new") changeMarkdown((m) => m.split(old).join(pngUrl));
    else changeMarkdown((m) => `${m.trimEnd()}\n\n![${t.files.drawingAlt}](${pngUrl})\n`);
  }

  function switchTab(next: "editor" | "markdown" | "preview") {
    if (next === "editor" && tab === "markdown") {
      setJson(null);
      setEditorKey((k) => k + 1);
    }
    setTab(next);
  }

  const submitLabel = props.direct && !props.requestId ? t.publish : t.submitForApproval;

  return (
    <form action={action} className="space-y-6">
      <input type="hidden" name="mode" value={props.mode} />
      {props.pageId && <input type="hidden" name="page_id" value={props.pageId} />}
      {props.parentId && <input type="hidden" name="parent_id" value={props.parentId} />}
      {props.requestId && <input type="hidden" name="request_id" value={props.requestId} />}
      {props.baseUpdatedAt && <input type="hidden" name="base_updated_at" value={props.baseUpdatedAt} />}
      <input type="hidden" name="content_md" value={markdown} />
      <input type="hidden" name="content_json" value={json ? JSON.stringify(json) : ""} />

      <p className="text-sm text-neutral-500">{props.contextLabel}</p>

      {!props.direct && <Alert kind="success">{t.approvalHint}</Alert>}
      {state.status === "error" && <Alert kind="error">{t.errors[state.error]}</Alert>}

      <div>
        <label htmlFor="title" className="mb-1 block text-sm font-medium text-neutral-700">
          {t.titleLabel}
        </label>
        <input
          id="title"
          name="title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={200}
          required
          className="w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-2xl font-bold outline-none focus:border-neutral-900"
        />
      </div>

      <div>
        <div role="tablist" className="mb-2 flex gap-1 border-b border-neutral-200">
          {(["editor", "markdown", "preview"] as const).map((key) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={tab === key}
              onClick={() => switchTab(key)}
              className={
                "-mb-px border-b-2 px-3 py-2 text-sm font-medium " +
                (tab === key ? "border-neutral-900 text-neutral-900" : "border-transparent text-neutral-500 hover:text-neutral-900")
              }
            >
              {t.tabs[key]}
            </button>
          ))}
        </div>

        {/* Upload images / PDFs and drawings */}
        <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
          <label className="cursor-pointer rounded-md border border-neutral-300 px-3 py-1.5 hover:bg-neutral-100">
            <Paperclip className="mr-1 inline h-4 w-4 align-[-3px]" aria-hidden /> {uploading ? t.files.uploading : t.files.upload}
            <input
              type="file"
              accept={ACCEPT}
              multiple
              className="sr-only"
              disabled={uploading}
              onChange={(e) => {
                onPickFiles(e.target.files);
                e.target.value = "";
              }}
            />
          </label>
          <button
            type="button"
            onClick={() => setDrawing("new")}
            className="rounded-md border border-neutral-300 px-3 py-1.5 hover:bg-neutral-100"
          >
            <PenLine className="mr-1 inline h-4 w-4 align-[-3px]" aria-hidden /> {t.files.newDrawing}
          </button>
          {drawings.map((url, i) => (
            <button
              key={url}
              type="button"
              onClick={() => setDrawing(url)}
              title={t.files.editDrawing}
              className="flex items-center gap-2 rounded-md border border-neutral-300 px-2 py-1 hover:bg-neutral-100"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={url} alt="" className="h-7 w-10 rounded bg-white object-contain" />
              {t.files.editDrawing} {drawings.length > 1 ? i + 1 : ""}
            </button>
          ))}
          <span className="text-xs text-neutral-500">{t.files.hint}</span>
        </div>
        {uploadError && (
          <div className="mb-3">
            <Alert kind="error">{t.files.errors[uploadError]}</Alert>
          </div>
        )}

        {tab === "editor" && (
          <div className="min-h-64 rounded-md border border-neutral-200 bg-white py-4">
            <BlockEditor
              key={editorKey}
              initialMarkdown={markdown}
              locale={props.locale}
              onChange={(md, blocks) => {
                setMarkdown(md);
                setJson(blocks);
              }}
              folder={props.folder}
              onUploadError={setUploadError}
            />
            <p className="px-6 pt-2 text-xs text-neutral-500">{t.editorHint}</p>
          </div>
        )}

        {tab === "markdown" && (
          <div>
            <textarea
              value={markdown}
              onChange={(e) => setMarkdown(e.target.value)}
              rows={24}
              spellCheck={false}
              className="w-full rounded-md border border-neutral-300 bg-white p-3 font-mono text-sm outline-none focus:border-neutral-900"
            />
            <GermanHint />
            <p className="pt-1 text-xs text-neutral-500">{t.markdownHint}</p>
          </div>
        )}

        {tab === "preview" && (
          <div className="rounded-md border border-neutral-200 bg-white p-6">
            <MarkdownPreview markdown={markdown} />
          </div>
        )}
      </div>

      {drawing && (
        <DrawingEditor
          t={t.files}
          folder={props.folder}
          locale={props.locale}
          sceneUrl={drawing === "new" ? null : sceneUrlOf(drawing)}
          onSaved={onDrawingSaved}
          onClose={() => setDrawing(null)}
        />
      )}

      <div className="flex flex-wrap items-center gap-3">
        <div className="w-64">
          <SubmitButton label={submitLabel} pendingLabel={props.pending} />
        </div>
        <Link href={props.cancelHref} className="text-sm text-neutral-600 underline hover:text-neutral-900">
          {t.cancel}
        </Link>
      </div>
    </form>
  );
}
