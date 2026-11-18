// AI credit of the app's OpenRouter key (usage and limit). Only the key is sent, no chat content.
// Cached for 5 minutes.
export type Credit = { usage: number; usageMonthly: number | null; limit: number | null; remaining: number | null };

export async function getOpenRouterCredit(): Promise<Credit | null> {
  const key = process.env.OPENROUTER_API_KEY;
  if (!key) return null;
  try {
    const res = await fetch("https://openrouter.ai/api/v1/key", {
      headers: { Authorization: `Bearer ${key}` },
      next: { revalidate: 300 },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return null;
    const d = (await res.json())?.data ?? {};
    const num = (v: unknown) => (typeof v === "number" ? v : null);
    return { usage: num(d.usage) ?? 0, usageMonthly: num(d.usage_monthly), limit: num(d.limit), remaining: num(d.limit_remaining) };
  } catch {
    return null;
  }
}
