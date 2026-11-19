"use client";
// Same display as the published page – used for the "Vorschau" tab while editing.
import { MarkdownContent } from "./MarkdownContent";

export function MarkdownPreview({ markdown }: { markdown: string }) {
  return <MarkdownContent markdown={markdown} />;
}
