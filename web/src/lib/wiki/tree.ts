// Builds the page tree (sidebar) from a flat list of pages.
export type PageListItem = {
  id: string;
  parent_id: string | null;
  path: string;
  title: string;
  position: number;
  status: string;
  confidential?: boolean; // top of a confidential area (🔒)
};

export type TreeNode = PageListItem & { children: TreeNode[] };

export function buildTree(pages: PageListItem[]): TreeNode[] {
  const byId = new Map<string, TreeNode>();
  pages.forEach((p) => byId.set(p.id, { ...p, children: [] }));

  const roots: TreeNode[] = [];
  byId.forEach((node) => {
    const parent = node.parent_id ? byId.get(node.parent_id) : undefined;
    // A page whose parent is not visible to this person is shown at the top level.
    (parent ? parent.children : roots).push(node);
  });

  const sort = (nodes: TreeNode[]) => {
    nodes.sort((a, b) => a.position - b.position || a.title.localeCompare(b.title, "de"));
    nodes.forEach((n) => sort(n.children));
  };
  sort(roots);
  return roots;
}

// Breadcrumb: the chain of parent pages above the given page.
export function ancestors(pages: PageListItem[], pageId: string): PageListItem[] {
  const byId = new Map(pages.map((p) => [p.id, p]));
  const chain: PageListItem[] = [];
  let current = byId.get(pageId);
  while (current?.parent_id) {
    const parent = byId.get(current.parent_id);
    if (!parent) break;
    chain.unshift(parent);
    current = parent;
  }
  return chain;
}
