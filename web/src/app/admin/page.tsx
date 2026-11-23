// /admin – overview: system status, people, wiki, AI chat (totals only), credit, latest activity.
import Link from "next/link";
import { getMessages } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { getOpenRouterCredit } from "@/lib/admin/credit";
import { ActivityList } from "@/components/admin/ActivityList";
import type { ActivityRow } from "@/lib/admin/activity";
import { sendNewsAction, setActAsModeAction, syncOnOfficeAction } from "@/lib/admin/actions";
import { onofficeConfigured } from "@/lib/onoffice/client";
import { aiConfig } from "@/lib/ai/openrouter";
import { Eye, Megaphone } from "lucide-react";
import { Alert } from "@/components/ui/Alert";

// Asks Supabase "are you there?" (moved here from the start page)
async function isSupabaseReachable(): Promise<boolean> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return false;
  try {
    const res = await fetch(`${url}/auth/v1/health`, { headers: { apikey: key }, cache: "no-store", signal: AbortSignal.timeout(5000) });
    return res.ok;
  } catch {
    return false;
  }
}

function Tile({ label, value, hint, href }: { label: string; value: string | number; hint?: string; href?: string }) {
  const body = (
    <div className="h-full card p-4 hover:border-neutral-400">
      <p className="text-xs font-medium uppercase tracking-wide text-neutral-500">{label}</p>
      <p className="mt-1 text-2xl font-bold">{value}</p>
      {hint && <p className="mt-1 text-xs text-neutral-500">{hint}</p>}
    </div>
  );
  return href ? <Link href={href}>{body}</Link> : body;
}

export default async function AdminOverview({ searchParams }: { searchParams: Promise<{ neuigkeit?: string; n?: string }> }) {
  const { neuigkeit, n: sentTo } = await searchParams;
  const { t, locale } = await getMessages();
  const ta = t.admin;
  const supabase = await createClient();
  const [{ data: o }, credit, { data: activity }, { data: modeRow }, dbOk] = await Promise.all([
    supabase.rpc("admin_overview"),
    getOpenRouterCredit(),
    supabase.rpc("admin_activity", { p_user: null, p_before: null, p_limit: 12 }),
    supabase.from("app_settings").select("value").eq("key", "act_as_mode").maybeSingle(),
    isSupabaseReachable(),
  ]);
  const { data: oo } = await supabase.from("onoffice_sync").select("last_ok_at, last_error, estates, appointments, users").eq("id", 1).maybeSingle();
  const sync = (oo ?? null) as { last_ok_at: string | null; last_error: string | null; estates: number | null; appointments: number | null; users: number | null } | null;
  const syncedAt = sync?.last_ok_at
    ? new Date(sync.last_ok_at).toLocaleString(locale === "de" ? "de-DE" : "en-GB", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Berlin" })
    : null;
  const ooOk = onofficeConfigured() && !!sync?.last_ok_at && !sync?.last_error;
  // Only "set / not set" – never the keys themselves
  const status = [
    { label: ta.status.db, ok: dbOk, text: dbOk ? ta.status.reachable : ta.status.unreachable },
    { label: ta.status.ai, ok: !!aiConfig().key, text: aiConfig().key ? ta.status.configured : ta.status.missing },
    { label: ta.status.mail, ok: !!process.env.BREVO_API_KEY, text: process.env.BREVO_API_KEY ? ta.status.configured : ta.status.missingOptional },
    {
      label: ta.status.onoffice,
      ok: ooOk,
      text: !onofficeConfigured()
        ? ta.status.missing
        : sync?.last_error
          ? ta.status.syncFailed
          : syncedAt
            ? ta.status.synced.replace("{t}", syncedAt).replace("{e}", String(sync?.estates ?? 0)).replace("{a}", String(sync?.appointments ?? 0))
            : ta.status.neverSynced,
    },
  ];
  const actMode = modeRow?.value === "full" ? "full" : "preview";
  const v = (o ?? {}) as Record<string, number>;
  const usd = (n: number | null | undefined) =>
    n == null ? "–" : n.toLocaleString(locale === "de" ? "de-DE" : "en-GB", { style: "currency", currency: "USD" });
  const num = (n: number | undefined) => (n ?? 0).toLocaleString(locale === "de" ? "de-DE" : "en-GB");

  return (
    <div className="space-y-8">
      <section>
        <h2 className="mb-3 font-semibold">{ta.status.title}</h2>
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {status.map((x) => (
            <li key={x.label} className="card p-4">
              <p className="text-xs font-medium uppercase tracking-wide text-neutral-500">{x.label}</p>
              <p className={"mt-1 flex items-center gap-2 font-medium " + (x.ok ? "text-green-700" : "text-red-700")}>
                <span aria-hidden className="h-2.5 w-2.5 rounded-full bg-current" />
                {x.text}
              </p>
            </li>
          ))}
        </ul>
        {onofficeConfigured() && (
          <form action={syncOnOfficeAction} className="mt-3 flex flex-wrap items-center gap-3">
            <button type="submit" className="btn btn-secondary">
              {ta.status.syncNow}
            </button>
            <span className="text-xs text-neutral-500">{ta.status.syncHint}</span>
            {sync?.last_error && <span className="text-xs text-red-700">{sync.last_error}</span>}
          </form>
        )}
      </section>

      <section>
        <h2 className="mb-3 font-semibold">{ta.sections.people}</h2>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          <Tile label={ta.k.usersActive} value={num(v.users_active)} hint={`${num(v.users_inactive)} ${ta.k.inactive}`} href="/admin/personen" />
          <Tile label={ta.k.admins} value={num(v.admins)} href="/admin/personen" />
          <Tile label={ta.k.invites} value={num(v.invites_open)} href="/admin/personen" />
          <Tile label={ta.k.logins7d} value={num(v.logins_7d)} />
          <Tile label={ta.k.changes7d} value={num(v.changes_7d)} href="/admin/aktivitaeten" />
        </div>
      </section>

      <section>
        <h2 className="mb-3 font-semibold">{ta.sections.wiki}</h2>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          <Tile label={ta.k.pages} value={num(v.pages)} href="/admin/zugriff" />
          <Tile label={ta.k.vaults} value={num(v.vault_areas)} href="/admin/zugriff" />
          <Tile label={ta.k.requests} value={num(v.requests_open)} href="/wiki/freigaben" />
        </div>
      </section>

      <section>
        <h2 className="mb-3 font-semibold">{ta.sections.ai}</h2>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          <Tile label={ta.k.aiQuestions} value={num(v.ai_questions_month)} hint={ta.k.thisMonth} />
          <Tile label={ta.k.aiPeople} value={num(v.ai_people_month)} hint={ta.k.thisMonth} />
          <Tile label={ta.k.aiChats} value={num(v.ai_chats)} />
          <Tile label={ta.k.voiceMinutes} value={num(v.voice_minutes_month)} hint={ta.k.thisMonth} />
          <Tile label={ta.k.ttsChars} value={num(v.tts_chars_month)} hint={ta.k.thisMonth} />
          <Tile
            label={ta.k.aiTokens}
            value={num((v.ai_tokens_in_month ?? 0) + (v.ai_tokens_out_month ?? 0))}
            hint={`${num(v.ai_tokens_in_month)} in · ${num(v.ai_tokens_out_month)} out`}
          />
          <Tile
            label={ta.k.creditUsed}
            value={credit ? usd(credit.usageMonthly ?? credit.usage) : "–"}
            hint={credit ? (credit.usageMonthly != null ? ta.k.thisMonth : ta.k.total) : ta.k.noCredit}
          />
          <Tile
            label={ta.k.creditLeft}
            value={credit?.remaining != null ? usd(credit.remaining) : "–"}
            hint={credit?.limit != null ? `${ta.k.limit}: ${usd(credit.limit)}` : ta.k.noLimit}
          />
        </div>
        <p className="mt-2 text-xs text-neutral-500">{ta.aiPrivacy}</p>
      </section>

      <section id="neuigkeit" className="card scroll-mt-4 p-4 md:p-6">
        <h2 className="flex items-center gap-2 font-semibold">
          <Megaphone className="h-4 w-4 text-neutral-500" aria-hidden /> {ta.news.title}
        </h2>
        <p className="mt-1 text-sm text-neutral-600">{ta.news.intro}</p>
        {neuigkeit === "ok" && <div className="mt-3"><Alert kind="success">{ta.news.sent.replace("{n}", sentTo ?? "0")}</Alert></div>}
        {neuigkeit && neuigkeit !== "ok" && (
          <div className="mt-3">
            <Alert kind="error">{ta.news.errors[neuigkeit as keyof typeof ta.news.errors] ?? ta.news.errors.generic}</Alert>
          </div>
        )}
        <form action={sendNewsAction} className="mt-3 grid gap-3 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_auto] md:items-end">
          <label className="text-sm">
            {ta.news.titleLabel}
            <input name="title" required minLength={3} maxLength={200} placeholder={ta.news.titlePh} className="field mt-1 w-full" />
          </label>
          <label className="text-sm">
            {ta.news.pathLabel}
            <input name="path" defaultValue="ueberblick/neuigkeiten" placeholder="ueberblick/neuigkeiten" className="field mt-1 w-full" />
          </label>
          <button type="submit" className="btn btn-primary">{ta.news.send}</button>
        </form>
        <p className="mt-2 text-xs text-neutral-500">{ta.news.hint}</p>
      </section>

      <section className="card p-4 md:p-6">
        <h2 className="flex items-center gap-2 font-semibold"><Eye className="h-4 w-4 text-neutral-500" aria-hidden /> {ta.viewAsMode.title}</h2>
        <p className="mt-1 text-sm text-neutral-600">{ta.viewAsMode.intro}</p>
        <form action={setActAsModeAction} className="mt-3 flex flex-wrap items-center gap-4 text-sm">
          <label className="flex items-center gap-2">
            <input type="radio" name="mode" value="full" defaultChecked={actMode === "full"} /> {ta.viewAsMode.full}
          </label>
          <label className="flex items-center gap-2">
            <input type="radio" name="mode" value="preview" defaultChecked={actMode === "preview"} /> {ta.viewAsMode.preview}
          </label>
          <button type="submit" className="rounded-md bg-neutral-900 px-3 py-1.5 font-medium text-white hover:bg-neutral-700">
            {ta.viewAsMode.save}
          </button>
        </form>
        <p className="mt-2 text-xs text-amber-800">{ta.viewAsMode.warning}</p>
      </section>

      <section className="card p-4 md:p-6">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-semibold">{ta.sections.latest}</h2>
          <Link href="/admin/aktivitaeten" className="text-sm underline">
            {ta.showAll}
          </Link>
        </div>
        <ActivityList rows={(activity ?? []) as ActivityRow[]} t={ta} roles={t.roles} locale={locale} />
      </section>
    </div>
  );
}
