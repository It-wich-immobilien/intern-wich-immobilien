// onOffice API – read only. Runs ONLY on the server: token + secret come from web/.env
// (ONOFFICE_API_TOKEN, ONOFFICE_API_SECRET – never NEXT_PUBLIC_, never in the browser).
// Every request is signed (HMAC version 2): base64(HMAC-SHA256(timestamp + token + resourcetype + actionid, secret)).
import crypto from "node:crypto";

export const GET = "urn:onoffice-de-ns:smart:2.5:smartml:action:get";
export const READ = "urn:onoffice-de-ns:smart:2.5:smartml:action:read";

export function onofficeConfigured() {
  return !!process.env.ONOFFICE_API_TOKEN && !!process.env.ONOFFICE_API_SECRET;
}

type Record_ = { id?: string | number; elements?: Record<string, unknown>; [k: string]: unknown };
export type OnOfficeData = { meta?: { cntabsolute?: number | null }; records?: Record_[] };

type Result = { status?: { errorcode?: number; message?: string }; data?: OnOfficeData };
export type Call = { actionid: string; resourcetype: string; parameters?: Record<string, unknown>; resourceid?: string };

async function send(calls: Call[]): Promise<Result[]> {
  const token = process.env.ONOFFICE_API_TOKEN ?? "";
  const secret = process.env.ONOFFICE_API_SECRET ?? "";
  const url = process.env.ONOFFICE_API_URL || "https://api.onoffice.de/api/stable/api.php";
  if (!token || !secret) throw new Error("onOffice not configured");
  const timestamp = String(Math.floor(Date.now() / 1000));
  const actions = calls.map((c, i) => ({
    actionid: c.actionid,
    resourceid: c.resourceid ?? "",
    identifier: String(i),
    resourcetype: c.resourcetype,
    timestamp,
    hmac: crypto.createHmac("sha256", secret).update(timestamp + token + c.resourcetype + c.actionid).digest("base64"),
    hmac_version: "2",
    parameters: c.parameters ?? {},
  }));
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token, request: { actions } }),
    cache: "no-store",
    signal: AbortSignal.timeout(45000),
  });
  const json = (await res.json().catch(() => null)) as {
    status?: { errorcode?: number; message?: string };
    response?: { results?: (Result & { identifier?: string })[] };
  } | null;
  if (!json) throw new Error(`onOffice HTTP ${res.status}`);
  if (json.status?.errorcode) throw new Error(`onOffice ${json.status.errorcode}: ${json.status.message}`);
  const results = json.response?.results ?? [];
  // answers come back with our identifier → put them in the order of the calls
  return calls.map((_, i) => results.find((r) => r.identifier === String(i)) ?? results[i] ?? { status: { errorcode: -1, message: "no answer" } });
}

export async function onoffice(actionid: string, resourcetype: string, parameters: Record<string, unknown> = {}, resourceid = ""): Promise<OnOfficeData> {
  const [r] = await send([{ actionid, resourcetype, parameters, resourceid }]);
  if (!r) throw new Error("onOffice: empty answer");
  if (r.status?.errorcode) throw new Error(`onOffice ${r.status.errorcode}: ${r.status.message}`);
  return r.data ?? {};
}

// Several calls in ONE request (max. 50 per request) – each answer on its own: data or the error message
export async function onofficeMany(calls: Call[]): Promise<({ data: OnOfficeData } | { error: string })[]> {
  const out: ({ data: OnOfficeData } | { error: string })[] = [];
  for (let i = 0; i < calls.length; i += 50) {
    const part = await send(calls.slice(i, i + 50));
    for (const r of part) out.push(r.status?.errorcode ? { error: `onOffice ${r.status.errorcode}: ${r.status.message}` } : { data: r.data ?? {} });
  }
  return out;
}

// Short memory cache for live reads (default 90 s): opening the same property again, switching tabs
// or several people looking at it doesn't ask onOffice every time. Only in this server's memory, never stored.
const memo = new Map<string, { at: number; value: Promise<unknown> }>();
export function cached<T>(key: string, fn: () => Promise<T>, ttlMs = 90_000): Promise<T> {
  const hit = memo.get(key);
  if (hit && Date.now() - hit.at < ttlMs) return hit.value as Promise<T>;
  const value = fn().catch((err) => {
    memo.delete(key); // errors are not kept
    throw err;
  });
  memo.set(key, { at: Date.now(), value });
  if (memo.size > 500) for (const [k, v] of memo) if (Date.now() - v.at > ttlMs) memo.delete(k);
  return value;
}
