"use client";
// Draws a Mermaid diagram (text → graphic) in the browser.
// If the diagram has an error, the text is shown instead.
import { useEffect, useId, useState } from "react";

export function Mermaid({ chart }: { chart: string }) {
  const id = "mermaid-" + useId().replace(/[^a-zA-Z0-9]/g, "");
  const [svg, setSvg] = useState("");
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const mermaid = (await import("mermaid")).default;
        mermaid.initialize({ startOnLoad: false, securityLevel: "strict", theme: "neutral" });
        const result = await mermaid.render(id, chart);
        if (!cancelled) setSvg(result.svg);
      } catch {
        if (!cancelled) setFailed(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [chart, id]);

  if (failed) {
    return (
      <pre className="overflow-x-auto rounded-md bg-neutral-100 p-4 text-sm">
        <code>{chart}</code>
      </pre>
    );
  }
  return (
    <div
      className="not-prose my-6 flex justify-center overflow-x-auto rounded-md border border-neutral-200 bg-white p-4"
      // SVG produced by Mermaid with securityLevel "strict" (no scripts, no HTML labels)
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}
