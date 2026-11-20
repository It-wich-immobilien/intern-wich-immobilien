"use client";
// The page tree on the left, like in Confluence: sections can be opened and closed (▸ / ▾).
// The branch of the open page is always expanded. Your choice is remembered in this browser.
// Admins: "⇅ Seiten ordnen" → drag pages: upper edge = before, lower edge = after, middle = inside.
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition, type DragEvent } from "react";
import type { TreeNode } from "@/lib/wiki/tree";
import { movePage } from "@/lib/wiki/move-actions";
import { ArrowUpDown, Lock } from "lucide-react";

const STORAGE_KEY = "wiki-tree-open";

type Where = "before" | "inside" | "after";
type Drop = { id: string; where: Where } | { id: "top"; where: "inside" };

export type TreeLabels = {
  draftLabel: string;
  expandLabel: string;
  collapseLabel: string;
  arrange: string;
  arrangeDone: string;
  arrangeHint: string;
  dropTop: string;
  moving: string;
  moveErrors: Record<"notAllowed" | "loop" | "exists" | "generic", string>;
};

function findTrail(nodes: TreeNode[], href: string, trail: string[] = []): string[] | null {
  for (const n of nodes) {
    if (`/wiki/${n.path}` === href) return [...trail, n.id];
    const found = findTrail(n.children, href, [...trail, n.id]);
    if (found) return found;
  }
  return null;
}

function contains(node: TreeNode, id: string): boolean {
  return node.id === id || node.children.some((c) => contains(c, id));
}
function findNode(nodes: TreeNode[], id: string): TreeNode | null {
  for (const n of nodes) {
    if (n.id === id) return n;
    const f = findNode(n.children, id);
    if (f) return f;
  }
  return null;
}

export function PageTree({ nodes, labels, canArrange }: { nodes: TreeNode[]; labels: TreeLabels; canArrange: boolean }) {
  const pathname = usePathname();
  const router = useRouter();
  const activeTrail = useMemo(() => findTrail(nodes, pathname) ?? [], [nodes, pathname]);
  const [open, setOpen] = useState<Set<string>>(() => new Set());
  const [arranging, setArranging] = useState(false);
  const [dragId, setDragId] = useState<string | null>(null);
  const [drop, setDrop] = useState<Drop | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  // Load remembered state once (browser storage can be unavailable – then simply start closed).
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
      if (Array.isArray(saved)) setOpen(new Set(saved as string[]));
    } catch {
      /* ignore */
    }
  }, []);

  // When you open a page, its parent sections are opened once – after that you can close them freely.
  // (Before: they were forced open as long as the page was shown, so ▼ did nothing.)
  useEffect(() => {
    const parents = activeTrail.slice(0, -1);
    if (parents.length === 0) return;
    setOpen((prev) => (parents.every((id) => prev.has(id)) ? prev : new Set([...prev, ...parents])));
  }, [activeTrail]);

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

  // Drop: work out new parent and position, then ask the database
  function doDrop(target: Drop, parentOf: (id: string) => string | null, nextSibling: (id: string) => string | null) {
    const moving = dragId;
    setDragId(null);
    setDrop(null);
    if (!moving || target.id === moving) return;
    let parent: string | null;
    let before: string | null;
    if (target.id === "top") {
      parent = null;
      before = null;
    } else if (target.where === "inside") {
      parent = target.id;
      before = null;
    } else {
      parent = parentOf(target.id);
      before = target.where === "before" ? target.id : nextSibling(target.id);
      if (before === moving) return; // already there
    }
    const movingNode = findNode(nodes, moving);
    if (movingNode && parent && contains(movingNode, parent)) {
      setError(labels.moveErrors.loop);
      return;
    }
    setError(null);
    startTransition(async () => {
      const result = await movePage(moving, parent, before);
      if (!result.ok) setError(labels.moveErrors[result.error]);
      else {
        if (parent) setOpen((prev) => new Set(prev).add(parent));
        router.refresh();
      }
    });
  }

  // Parent / next sibling as shown in the tree
  const parentMap = useMemo(() => {
    const m = new Map<string, { parent: string | null; next: string | null }>();
    const walk = (list: TreeNode[], parent: string | null) =>
      list.forEach((n, i) => {
        m.set(n.id, { parent, next: list[i + 1]?.id ?? null });
        walk(n.children, n.id);
      });
    walk(nodes, null);
    return m;
  }, [nodes]);

  const dnd = arranging
    ? {
        dragId,
        drop,
        onStart: (id: string) => {
          setDragId(id);
          setError(null);
        },
        onOver: (target: Drop) => setDrop(target),
        onEnd: () => {
          setDragId(null);
          setDrop(null);
        },
        onDrop: (target: Drop) =>
          doDrop(
            target,
            (id) => parentMap.get(id)?.parent ?? null,
            (id) => parentMap.get(id)?.next ?? null,
          ),
      }
    : null;

  return (
    <div>
      <TreeLevel
        nodes={nodes}
        pathname={pathname}
        depth={0}
        isOpen={(id) => open.has(id)}
        toggle={toggle}
        labels={labels}
        dnd={dnd}
      />
      {arranging && (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            dnd?.onOver({ id: "top", where: "inside" });
          }}
          onDrop={(e) => {
            e.preventDefault();
            dnd?.onDrop({ id: "top", where: "inside" });
          }}
          className={
            "mt-2 rounded border border-dashed px-2 py-2 text-center text-xs " +
            (drop?.id === "top" ? "border-blue-500 bg-blue-50 text-blue-800" : "border-neutral-300 text-neutral-500")
          }
        >
          {labels.dropTop}
        </div>
      )}
      {canArrange && (
        <div className="mt-3 px-2">
          <button
            type="button"
            onClick={() => {
              setArranging((a) => !a);
              setError(null);
            }}
            className={
              "hidden rounded px-2 py-1 text-xs font-medium md:inline-block " +
              (arranging ? "bg-blue-600 text-white hover:bg-blue-700" : "text-neutral-600 hover:bg-neutral-100")
            }
          >
            {arranging ? labels.arrangeDone : (<><ArrowUpDown className="mr-1 inline h-3.5 w-3.5 align-[-2px]" aria-hidden />{labels.arrange}</>)}
          </button>
          {arranging && <p className="mt-1 text-xs text-neutral-500">{labels.arrangeHint}</p>}
          {pending && <p className="mt-1 text-xs text-neutral-500">{labels.moving}</p>}
          {error && <p className="mt-1 text-xs text-red-700">{error}</p>}
        </div>
      )}
    </div>
  );
}

type Dnd = {
  dragId: string | null;
  drop: Drop | null;
  onStart: (id: string) => void;
  onOver: (target: Drop) => void;
  onEnd: () => void;
  onDrop: (target: Drop) => void;
} | null;

function whereIn(e: DragEvent<HTMLElement>): Where {
  const r = e.currentTarget.getBoundingClientRect();
  const y = (e.clientY - r.top) / r.height;
  return y < 0.3 ? "before" : y > 0.7 ? "after" : "inside";
}

function TreeLevel({
  nodes,
  pathname,
  depth,
  isOpen,
  toggle,
  labels,
  dnd,
}: {
  nodes: TreeNode[];
  pathname: string;
  depth: number;
  isOpen: (id: string) => boolean;
  toggle: (id: string) => void;
  labels: TreeLabels;
  dnd: Dnd;
}) {
  return (
    <ul className={depth === 0 ? "space-y-0.5" : "mt-0.5 space-y-0.5 border-l border-neutral-200 pl-2"}>
      {nodes.map((node) => {
        const href = `/wiki/${node.path}`;
        const active = pathname === href;
        const hasChildren = node.children.length > 0;
        const expanded = hasChildren && isOpen(node.id);
        const target = dnd?.drop && dnd.drop.id === node.id ? dnd.drop.where : null;
        const dragging = dnd?.dragId === node.id;
        return (
          <li key={node.id}>
            <div
              className={
                "flex items-start rounded " +
                (target === "before" ? "border-t-2 border-blue-500 " : "") +
                (target === "after" ? "border-b-2 border-blue-500 " : "") +
                (target === "inside" ? "bg-blue-50 ring-1 ring-blue-500 " : "") +
                (dragging ? "opacity-40 " : "") +
                (dnd ? "cursor-grab " : "")
              }
              draggable={Boolean(dnd)}
              onDragStart={
                dnd
                  ? (e) => {
                      e.dataTransfer.effectAllowed = "move";
                      e.dataTransfer.setData("text/plain", node.id);
                      dnd.onStart(node.id);
                    }
                  : undefined
              }
              onDragOver={
                dnd
                  ? (e) => {
                      e.preventDefault();
                      const where = whereIn(e);
                      if (dnd.drop?.id !== node.id || dnd.drop.where !== where) dnd.onOver({ id: node.id, where });
                    }
                  : undefined
              }
              onDrop={
                dnd
                  ? (e) => {
                      e.preventDefault();
                      dnd.onDrop({ id: node.id, where: whereIn(e) });
                    }
                  : undefined
              }
              onDragEnd={dnd ? () => dnd.onEnd() : undefined}
            >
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
                draggable={false}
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
                {dnd && (
                  <span aria-hidden className="mr-1 text-neutral-400">
                    ⋮⋮
                  </span>
                )}
                {node.confidential && (
                  <Lock aria-hidden className="mr-1 inline h-3.5 w-3.5 align-[-2px] text-neutral-500" />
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
                dnd={dnd}
              />
            )}
          </li>
        );
      })}
    </ul>
  );
}
