// onOffice API – read only. Runs ONLY on the server: token + secret come from web/.env
// (ONOFFICE_API_TOKEN, ONOFFICE_API_SECRET – never NEXT_PUBLIC_, never in the browser).
// Every request is signed (HMAC version 2): base64(HMAC-SHA256(timestamp + token + resourcetype + actionid, secret)).
import crypto from "node:crypto";

export const GET = "urn:onoffice-de-ns:smart:2.5:smartml:action:get";
export const READ = "urn:onoffice-de-ns:smart:2.5:smartml:action:read";

export function onofficeConfigured() {
  return !!process.env.ONOFFICE_API_TOKEN && !!process.env.ONOFFICE_API_SECRET;
}

type Record_ = { id?: string | number; elements?: Record<string, unknown> };
export type OnOfficeData = { meta?: { cntabsolute?: number | null }; records?: Record_[] };

export async function onoffice(actionid: string, resourcetype: string, parameters: Record<string, unknown> = {}): Promise<OnOfficeData> {
  const token = process.env.ONOFFICE_API_TOKEN ?? "";
  const secret = process.env.ONOFFICE_API_SECRET ?? "";
  const url = process.env.ONOFFICE_API_URL || "https://api.onoffice.de/api/stable/api.php";
  if (!token || !secret) throw new Error("onOffice not configured");
  const timestamp = String(Math.floor(Date.now() / 1000));
  const hmac = crypto.createHmac("sha256", secret).update(timestamp + token + resourcetype + actionid).digest("base64");
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      token,
      request: { actions: [{ actionid, resourceid: "", identifier: "", resourcetype, timestamp, hmac, hmac_version: "2", parameters }] },
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(30000),
  });
  const json = (await res.json().catch(() => null)) as {
    status?: { errorcode?: number; message?: string };
    response?: { results?: { status?: { errorcode?: number; message?: string }; data?: OnOfficeData }[] };
  } | null;
  if (!json) throw new Error(`onOffice HTTP ${res.status}`);
  if (json.status?.errorcode) throw new Error(`onOffice ${json.status.errorcode}: ${json.status.message}`);
  const r = json.response?.results?.[0];
  if (!r) throw new Error("onOffice: empty answer");
  if (r.status?.errorcode) throw new Error(`onOffice ${r.status.errorcode}: ${r.status.message}`);
  return r.data ?? {};
}
