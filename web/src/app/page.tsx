// / – dashboard. Only reachable when logged in (the gatekeeper in proxy.ts makes sure).
import { getMessages } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "@/lib/auth/actions";
import { SubmitButton } from "@/components/ui/SubmitButton";

// Asks Supabase "are you there?" using the URL and key from web/.env.
async function isSupabaseReachable(): Promise<boolean> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return false;
  try {
    const res = await fetch(`${url}/auth/v1/health`, { headers: { apikey: key }, cache: "no-store" });
    return res.ok;
  } catch {
    return false;
  }
}

export default async function DashboardPage() {
  const { t } = await getMessages();
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims(); // verified identity of the logged-in user
  const email = typeof data?.claims?.email === "string" ? data.claims.email : "";
  const dbOk = await isSupabaseReachable();

  return (
    <div className="space-y-8">
      <section className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">{t.dashboard.hello}</h1>
          <p className="mt-2 text-neutral-600">
            {t.dashboard.signedInAs} <span className="font-medium text-neutral-900">{email}</span>
          </p>
        </div>
        <form action={signOut} className="w-40">
          <SubmitButton label={t.dashboard.logout} pendingLabel={t.auth.pending} />
        </form>
      </section>

      <p className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
        {t.dashboard.nextStep}
      </p>

      <section className="rounded-lg border border-neutral-200 bg-white p-5">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-neutral-500">
          {t.dashboard.statusTitle}
        </h2>
        <p className={"mt-2 flex items-center gap-2 " + (dbOk ? "text-green-700" : "text-red-700")}>
          <span aria-hidden>●</span>
          {dbOk ? t.dashboard.dbOk : t.dashboard.dbFail}
        </p>
      </section>
    </div>
  );
}
