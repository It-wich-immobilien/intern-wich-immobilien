// A coloured message box: red for errors, green for success.
import type { ReactNode } from "react";

export function Alert({ kind, children }: { kind: "error" | "success"; children: ReactNode }) {
  const style =
    kind === "error"
      ? "border-red-200 bg-red-50 text-red-800"
      : "border-green-200 bg-green-50 text-green-800";
  return (
    <div role={kind === "error" ? "alert" : "status"} className={`rounded-md border px-3 py-2 text-sm ${style}`}>
      {children}
    </div>
  );
}
