"use client";
// Button „Status abrufen“ (WICH-6.7): erstellt ein frisches Stand-up und lädt die Seite neu. Nur für Admins sichtbar.
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw } from "lucide-react";
import { refreshStandup } from "@/lib/ai/standupActions";

export function StandupRefresh({ t }: { t: { refresh: string; refreshing: string; errors: Record<"notAllowed" | "tooSoon" | "failed", string> } }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          start(async () => {
            setError("");
            const r = await refreshStandup();
            if (!r.ok) return setError(t.errors[r.error]);
            router.refresh();
          })
        }
        className="btn btn-secondary inline-flex items-center gap-1.5 disabled:opacity-60"
      >
        <RefreshCw className={"h-4 w-4 " + (pending ? "animate-spin" : "")} aria-hidden /> {pending ? t.refreshing : t.refresh}
      </button>
      {error && <p className="text-xs text-red-700">{error}</p>}
    </div>
  );
}
