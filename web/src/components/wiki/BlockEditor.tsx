"use client";
// The block editor (BlockNote), like Confluence/Notion: type "/" for headings, lists,
// tables, code, diagrams. Reads and writes Markdown so pages stay readable and searchable.
import "@blocknote/core/fonts/inter.css";
import "@blocknote/mantine/style.css";
import { useEffect, useRef, useState } from "react";
import { BlockNoteSchema, createCodeBlockSpec, defaultBlockSpecs } from "@blocknote/core";
import * as locales from "@blocknote/core/locales";
import { useCreateBlockNote } from "@blocknote/react";
import { BlockNoteView } from "@blocknote/mantine";
import { normalizeFences } from "@/lib/wiki/markdown";
import { uploadWikiFile, UploadError, type UploadErrorCode } from "@/lib/wiki/files";

// Languages for code blocks. "mermaid" = diagram, drawn on the page.
// Every language used in our pages must be listed, or the editor cannot open them.
const CODE_LANGUAGES = {
  text: { name: "Text" },
  mermaid: { name: "Mermaid (Diagramm)" },
  sql: { name: "SQL" },
  bash: { name: "Bash", aliases: ["sh", "shell"] },
  powershell: { name: "PowerShell", aliases: ["ps", "ps1", "pwsh"] },
  html: { name: "HTML" },
  markdown: { name: "Markdown", aliases: ["md"] },
  json: { name: "JSON" },
  typescript: { name: "TypeScript", aliases: ["ts", "tsx"] },
  javascript: { name: "JavaScript", aliases: ["js", "jsx"] },
};

// Video and audio blocks are not offered (only images and PDFs can be uploaded).
// eslint-disable-next-line @typescript-eslint/no-unused-vars
const { video, audio, ...blockSpecs } = defaultBlockSpecs;

const schema = BlockNoteSchema.create({
  blockSpecs: {
    ...blockSpecs,
    codeBlock: createCodeBlockSpec({ defaultLanguage: "text", supportedLanguages: CODE_LANGUAGES }),
  },
});

type Props = {
  initialMarkdown: string;
  locale: "de" | "en";
  onChange: (markdown: string, json: unknown) => void;
  folder: string; // page whose access the uploaded files get
  onUploadError: (code: UploadErrorCode) => void;
};

export default function BlockEditor({ initialMarkdown, locale, onChange, folder, onUploadError }: Props) {
  const editor = useCreateBlockNote({
    schema,
    dictionary: locale === "de" ? locales.de : locales.en,
    // "/" → Bild / Datei, drag & drop and paste: upload to Supabase Storage
    uploadFile: async (file: File) => {
      try {
        return await uploadWikiFile(folder, file);
      } catch (e) {
        onUploadError(e instanceof UploadError ? e.code : "failed");
        throw e;
      }
    },
  });
  const loaded = useRef(false);
  // Only the content at the moment the editor opens is loaded (typing must not reload it).
  const [startMarkdown] = useState(initialMarkdown);

  // Load the page's Markdown into the editor once.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const blocks = await editor.tryParseMarkdownToBlocks(normalizeFences(startMarkdown));
      if (cancelled) return;
      editor.replaceBlocks(editor.document, blocks);
      loaded.current = true;
    })();
    return () => {
      cancelled = true;
    };
  }, [editor, startMarkdown]);

  return (
    <BlockNoteView
      editor={editor}
      theme="light"
      onChange={async () => {
        if (!loaded.current) return;
        const markdown = await editor.blocksToMarkdownLossy(editor.document);
        onChange(markdown, editor.document);
      }}
    />
  );
}
