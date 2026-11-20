"use client";
// Full-screen drawing (Excalidraw). Saving stores a picture for the page and the drawing
// itself, so it can be opened and changed again later.
import "./excalidraw-assets";
import "@excalidraw/excalidraw/index.css";
import { useState } from "react";
import { Excalidraw, exportToBlob, serializeAsJSON } from "@excalidraw/excalidraw";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import type { Messages } from "@/i18n/config";
import { uploadDrawing, UploadError } from "@/lib/wiki/files";
import { PenLine } from "lucide-react";

type Props = {
  t: Messages["wikiEdit"]["files"];
  folder: string;
  locale: "de" | "en";
  sceneUrl: string | null; // null = new drawing
  onSaved: (pngUrl: string) => void;
  onClose: () => void;
};

export default function DrawingEditor({ t, folder, locale, sceneUrl, onSaved, onClose }: Props) {
  const [api, setApi] = useState<ExcalidrawImperativeAPI | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Existing drawing: load it once
  const [initialData] = useState(() =>
    sceneUrl
      ? fetch(sceneUrl)
          .then((r) => (r.ok ? r.json() : null))
          .then((scene) => (scene ? { elements: scene.elements, appState: scene.appState, files: scene.files, scrollToContent: true } : null))
      : null,
  );

  async function save() {
    if (!api) return;
    const elements = api.getSceneElements();
    if (elements.length === 0) {
      setError(t.errors.empty);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const appState = api.getAppState();
      const files = api.getFiles();
      const png = await exportToBlob({
        elements,
        appState: { ...appState, exportBackground: true, exportWithDarkMode: false, exportScale: 2 },
        files,
        mimeType: "image/png",
        exportPadding: 16,
      });
      const scene = serializeAsJSON(elements, appState, files, "local");
      onSaved(await uploadDrawing(folder, png, scene));
    } catch (e) {
      setError(t.errors[e instanceof UploadError ? e.code : "failed"]);
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-white" role="dialog" aria-modal="true">
      <div className="flex flex-wrap items-center gap-3 border-b border-neutral-200 px-4 py-2">
        <h2 className="flex items-center gap-2 font-semibold"><PenLine className="h-4 w-4" aria-hidden /> {sceneUrl ? t.editDrawing : t.newDrawing}</h2>
        {error && <span className="text-sm text-red-700">{error}</span>}
        <div className="ml-auto flex gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="rounded-md border border-neutral-300 px-3 py-1.5 text-sm hover:bg-neutral-100"
          >
            {t.cancel}
          </button>
          <button
            type="button"
            onClick={save}
            disabled={saving || !api}
            className="rounded-md bg-neutral-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-neutral-700 disabled:opacity-50"
          >
            {saving ? t.saving : t.saveDrawing}
          </button>
        </div>
      </div>
      <div className="min-h-0 flex-1">
        <Excalidraw
          excalidrawAPI={(a) => setApi(a)}
          initialData={initialData}
          langCode={locale === "de" ? "de-DE" : "en"}
          UIOptions={{ canvasActions: { loadScene: false, saveToActiveFile: false, export: false, toggleTheme: false } }}
        />
      </div>
    </div>
  );
}
