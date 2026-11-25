// Small onOffice client for the admin scripts (read only). Same signing as lib/onoffice/client.ts.
import crypto from "node:crypto";
import { loadOnOfficeEnv } from "./env.mjs";

export const GET = "urn:onoffice-de-ns:smart:2.5:smartml:action:get";
export const READ = "urn:onoffice-de-ns:smart:2.5:smartml:action:read";

export async function onoffice(actionid, resourcetype, parameters = {}) {
  const { token, secret, url } = loadOnOfficeEnv();
  const timestamp = String(Math.floor(Date.now() / 1000));
  const hmac = crypto.createHmac("sha256", secret).update(timestamp + token + resourcetype + actionid).digest("base64");
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token, request: { actions: [{ actionid, resourceid: "", identifier: "", resourcetype, timestamp, hmac, hmac_version: "2", parameters }] } }),
    signal: AbortSignal.timeout(30000),
  });
  const json = await res.json().catch(() => null);
  if (!json) throw new Error(`HTTP ${res.status}`);
  if (json.status?.errorcode) throw new Error(`onOffice ${json.status.errorcode}: ${json.status.message}`);
  const r = json.response?.results?.[0];
  if (r?.status?.errorcode) throw new Error(`onOffice ${r.status.errorcode}: ${r.status.message}`);
  return r?.data ?? {};
}
