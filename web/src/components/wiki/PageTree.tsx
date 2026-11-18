"use client";
// The page tree on the left, like in Confluence: sections can be opened and closed (▸ / ▾).
// The branch of the open page is always expanded. Your choice is remembered in this browser.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import type { TreeNode } from "@/lib/wiki/tree";

const STORAGE_KEY = "wiki-tree-open";

function findTrail(nodes: TreeNode[], href: string, trail: string[] = []): string[] | null {
  for (const n of nodes) {
    if (`/wiki/${n.path}` === href) return [...trail, n.id];
    const found = findTrail(n.children, href, [...trail, n.id]);
    if (found) return found;
  }
  return null;
}

export function PageTree({
  nodes,
  draftLabel,
  expandLabel,
  collapseLabel,
}: {
  nodes: TreeNode[];
  draftLabel: string;
  expandLabel: string;
  collapseLabel: string;
}) {
  const pathname = usePathname();
  const activeTrail = useMemo(() => findTrail(nodes, pathname) ?? [], [nodes, pathname]);
  const [open, setOpen] = useState<Set<string>>(() => new Set());

  // Load remembered state once (browser storage can be unavailable – then simply start closed).
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
      if (Array.isArray(saved)) setOpen(new Set(saved as string[]));
    } catch {
      /* ignore */
    }
  }, []);

  function toggle(id: string) {
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify([...next]));
      } catch {
        /* ignore */
      }
      return next;
    });
  }

  return (
    <TreeLevel
      nodes={nodes}
      pathname={pathname}
      depth={0}
      isOpen={(id) => open.has(id) || activeTrail.slice(0, -1).includes(id)}
      toggle={toggle}
      labels={{ draftLabel, expandLabel, collapseLabel }}
    />
  );
}

function TreeLevel({
  nodes,
  pathname,
  depth,
  isOpen,
  toggle,
  labels,
}: {
  nodes: TreeNode[];
  pathname: string;
  depth: number;
  isOpen: (id: string) => boolean;
  toggle: (id: string) => void;
  labels: { draftLabel: string; expandLabel: string; collapseLabel: string };
}) {
  return (
    <ul className={depth === 0 ? "space-y-0.5" : "mt-0.5 space-y-0.5 border-l border-neutral-200 pl-2"}>
      {nodes.map((node) => {
        const href = `/wiki/${node.path}`;
        const active = pathname === href;
        const hasChildren = node.children.length > 0;
        const expanded = hasChildren && isOpen(node.id);
        return (
          <li key={node.id}>
            <div className="flex items-start">
              {hasChildren ? (
                <button
                  type="button"
                  onClick={() => toggle(node.id)}
                  aria-expanded={expanded}
                  aria-label={`${expanded ? labels.collapseLabel : labels.expandLabel}: ${node.title}`}
                  className="mt-0.5 flex h-6 w-5 shrink-0 items-center justify-center rounded text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900"
                >
                  <span aria-hidden className={"text-xs transition-transform " + (expanded ? "rotate-90" : "")}>
                    ▶
                  </span>
                </button>
              ) : (
                <span className="w-5 shrink-0" />
              )}
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={
                  "block flex-1 rounded px-2 py-1 text-sm transition-colors " +
                  (active
                    ? "bg-neutral-900 font-medium text-white"
                    : depth === 0
                      ? "font-medium text-neutral-900 hover:bg-neutral-100"
                      : "text-neutral-700 hover:bg-neutral-100")
                }
              >
                {node.confidential && (
                  <span aria-hidden className="mr-1">
                    🔒
                  </span>
                )}
                {node.title}
                {node.status !== "published" && (
                  <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-xs text-amber-800">{labels.draftLabel}</span>
                )}
              </Link>
            </div>
            {expanded && (
              <TreeLevel
                nodes={node.children}
                pathname={pathname}
                depth={depth + 1}
                isOpen={isOpen}
                toggle={toggle}
                labels={labels}
              />
            )}
          </li>
        );
      })}
    </ul>
  );
}
