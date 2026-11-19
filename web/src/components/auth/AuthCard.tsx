// The white box in the middle of the screen used by all login pages.
import type { ReactNode } from "react";

export function AuthCard({ title, intro, children }: { title: string; intro?: string; children: ReactNode }) {
  return (
    <div className="mx-auto max-w-md rounded-lg border border-neutral-200 bg-white p-6 shadow-sm">
      <h1 className="text-2xl font-bold">{title}</h1>
      {intro && <p className="mt-2 text-sm text-neutral-600">{intro}</p>}
      <div className="mt-6">{children}</div>
    </div>
  );
}
