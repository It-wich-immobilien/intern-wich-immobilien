// Role checkboxes (without "everyone" – every person always has it)
import type { Messages } from "@/i18n/config";

export function RoleCheckboxes({ keys, selected, roles }: { keys: string[]; selected: string[]; roles: Messages["roles"] }) {
  const name = (k: string) => roles[k as keyof typeof roles] ?? k;
  return (
    <div className="grid gap-1 sm:grid-cols-2 lg:grid-cols-3">
      {keys
        .filter((k) => k !== "everyone")
        .sort((a, b) => (a === "admin" ? -1 : b === "admin" ? 1 : name(a).localeCompare(name(b), "de")))
        .map((k) => (
          <label key={k} className="flex items-center gap-2 rounded px-2 py-1 hover:bg-neutral-50">
            <input type="checkbox" name="role" value={k} defaultChecked={selected.includes(k)} className="h-4 w-4" />
            <span className={k === "admin" ? "font-semibold" : ""}>{name(k)}</span>
          </label>
        ))}
    </div>
  );
}
