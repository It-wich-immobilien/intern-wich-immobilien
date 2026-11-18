"use client";
// The page tree on the left, like in Confluence. Highlights the open page.
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { TreeNode } from "@/lib/wiki/tree";

export function PageTree({ nodes, draftLabel }: { nodes: TreeNode[]; draftLabel: string }) {
  const pathname = usePathname();
  return <TreeLevel nodes={nodes} pathname={pathname} depth={0} draftLabel={draftLabel} />;
}

function TreeLevel({
  nodes,
  pathname,
  depth,
  draftLabel,
}: {
  nodes: TreeNode[];
  pathname: string;
  depth: number;
  draftLabel: string;
}) {
  return (
    <ul className={depth === 0 ? "space-y-1" : "mt-1 space-y-1 border-l border-neutral-200 pl-3"}>
      {nodes.map((node) => {
        const href = `/wiki/${node.path}`;
        const active = pathname === href;
        return (
          <li key={node.id}>
            <Link
              href={href}
              aria-current={active ? "page" : undefined}
              className={
                "block rounded px-2 py-1 text-sm transition-colors " +
                (active
                  ? "bg-neutral-900 font-medium text-white"
                  : depth === 0
                    ? "font-medium text-neutral-900 hover:bg-neutral-100"
                    : "text-neutral-700 hover:bg-neutral-100")
              }
            >
              {node.title}
              {node.status !== "published" && (
                <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-xs text-amber-800">{draftLabel}</span>
              )}
            </Link>
            {node.children.length > 0 && (
              <TreeLevel nodes={node.children} pathname={pathname} depth={depth + 1} draftLabel={draftLabel} />
            )}
          </li>
        );
      })}
    </ul>
  );
}
