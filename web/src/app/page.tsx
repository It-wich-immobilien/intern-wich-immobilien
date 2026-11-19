// / – dashboard. Only reachable with password AND authenticator code (see proxy.ts).
import { getMessages } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "@/lib/auth/actions";
import Link from "next/link";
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
  const userId = typeof data?.claims?.sub === "string" ? data.claims.sub : "";
  const email = typeof data?.claims?.email === "string" ? data.claims.email : "";

  // These reads only work after the authenticator code (database rule "aal2").
  const [{ data: profile }, { data: roleRows }] = await Promise.all([
    supabase.from("profiles").select("full_name").eq("id", userId).maybeSingle(),
    supabase.from("user_roles").select("role").eq("user_id", userId),
  ]);
  const roles = (roleRows ?? []).map((r) => r.role as string);
  const roleName = (key: string) => t.roles[key as keyof typeof t.roles] ?? key;

  const dbOk = await isSupabaseReachable();

  return (
    <div className="space-y-8">
      <section className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">
            {t.dashboard.hello}
            {profile?.full_name ? `, ${profile.full_name}` : ""}
          </h1>
          <p className="mt-2 text-neutral-600">
            {t.dashboard.signedInAs} <span className="font-medium text-neutral-900">{email}</span>
          </p>
        </div>
        <form action={signOut} className="w-40">
          <SubmitButton label={t.dashboard.logout} pendingLabel={t.auth.pending} />
        </form>
      </section>

      <Link
        href="/wiki"
        className="block rounded-lg border border-neutral-200 bg-white p-5 transition-colors hover:border-neutral-900"
      >
        <h2 className="text-lg font-semibold">{t.dashboard.wikiTitle} →</h2>
        <p className="mt-1 text-sm text-neutral-600">{t.dashboard.wikiText}</p>
      </Link>

      <section className="rounded-lg border border-neutral-200 bg-white p-5">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-neutral-500">{t.dashboard.rolesTitle}</h2>
        {roles.length > 0 ? (
          <ul className="mt-3 flex flex-wrap gap-2">
            {roles.map((r) => (
              <li key={r} className="rounded-full bg-neutral-900 px-3 py-1 text-sm font-medium text-white">
                {roleName(r)}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-neutral-600">{t.dashboard.noRoles}</p>
        )}
      </section>

      <section className="rounded-lg border border-neutral-200 bg-white p-5">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-neutral-500">{t.dashboard.statusTitle}</h2>
        <p className={"mt-2 flex items-center gap-2 " + (dbOk ? "text-green-700" : "text-red-700")}>
          <span aria-hidden>●</span>
          {dbOk ? t.dashboard.dbOk : t.dashboard.dbFail}
        </p>
      </section>
    </div>
  );
}
