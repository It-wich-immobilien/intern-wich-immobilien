// Start page: welcome text in the chosen language + database connection check.
import { getMessages } from "@/i18n/server";

// Asks Supabase "are you there?" using the URL and key from web/.env.
// Reads no data – it only proves the connection settings are correct.
async function isSupabaseReachable(): Promise<boolean> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return false;

  try {
    const res = await fetch(`${url}/auth/v1/health`, {
      headers: { apikey: key },
      cache: "no-store",
    });
    return res.ok;
  } catch {
    return false;
  }
}

export default async function HomePage() {
  const { t } = await getMessages();
  const dbOk = await isSupabaseReachable();

  return (
    <div className="space-y-8">
      <section>
        <h1 className="text-3xl font-bold">{t.home.welcome}</h1>
        <p className="mt-2 text-neutral-600">{t.home.intro}</p>
      </section>

      <section className="rounded-lg border border-neutral-200 bg-white p-5">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-neutral-500">
          {t.home.statusTitle}
        </h2>
        <p className={"mt-2 flex items-center gap-2 " + (dbOk ? "text-green-700" : "text-red-700")}>
          <span aria-hidden>●</span>
          {dbOk ? t.home.dbOk : t.home.dbFail}
        </p>
      </section>
    </div>
  );
}
