// Shows a page's Markdown as formatted text: headings, tables, lists, code, diagrams.
// Raw HTML inside Markdown is NOT executed (react-markdown escapes it) – safe by default.
// Images and PDFs come from /wiki/datei/… (same access as the page).
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import Link from "next/link";
import { Mermaid } from "./Mermaid";

type HastNode = { type: string; tagName?: string; value?: string; properties?: Record<string, unknown>; children?: HastNode[] };

function textOf(node: HastNode | undefined): string {
  if (!node) return "";
  if (node.type === "text") return node.value ?? "";
  return (node.children ?? []).map(textOf).join("");
}

export function MarkdownContent({ markdown }: { markdown: string }) {
  return (
    <div className="prose prose-neutral max-w-none prose-headings:scroll-mt-20 prose-table:text-sm prose-th:bg-neutral-50 prose-pre:bg-neutral-900 dark:prose-invert dark:prose-pre:bg-neutral-100">
      <Markdown
        remarkPlugins={[remarkGfm]}
        components={{
          // ```mermaid … ``` → diagram
          pre({ node, children }) {
            const code = (node as HastNode | undefined)?.children?.find((c) => c.tagName === "code");
            const classes = (code?.properties?.className as string[] | undefined) ?? [];
            if (classes.includes("language-mermaid")) return <Mermaid chart={textOf(code).trim()} />;
            return <pre>{children}</pre>;
          },
          // Internal links (/wiki/…) stay inside the app; external links open in a new tab.
          a({ href, children }) {
            // Uploaded files (PDFs) open in a new tab
            if (href?.startsWith("/wiki/datei/")) {
              return (
                <a href={href} target="_blank" rel="noopener">
                  {children}
                </a>
              );
            }
            if (href?.startsWith("/")) return <Link href={href}>{children}</Link>;
            return (
              <a href={href} target="_blank" rel="noopener noreferrer">
                {children}
              </a>
            );
          },
          // Images: never wider than the page; click opens the full size.
          img({ src, alt }) {
            if (typeof src !== "string" || !src) return null;
            return (
              <a href={src} target="_blank" rel="noopener" className="block">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={src} alt={alt ?? ""} loading="lazy" className="mx-auto max-h-[70vh] max-w-full rounded-md border border-neutral-200 bg-white" />
              </a>
            );
          },
          // Wide tables scroll instead of breaking the layout.
          table({ children }) {
            return (
              <div className="overflow-x-auto">
                <table>{children}</table>
              </div>
            );
          },
        }}
      >
        {markdown}
      </Markdown>
    </div>
  );
}
