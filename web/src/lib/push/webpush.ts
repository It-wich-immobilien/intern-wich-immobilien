// Web Push without an extra package (WICH-26.1): VAPID signature (RFC 8292) and payload encryption
// aes128gcm (RFC 8291), both with node:crypto. Server only.
// Keys come from .env.production.local (VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT) – never in Git.
// Create them once on the server with: node scripts/vapid-keys.mjs <path to .env.production.local>
import { createECDH, createCipheriv, type ECDH, createHmac, createPrivateKey, randomBytes, sign } from "node:crypto";

export type PushTarget = { endpoint: string; p256dh: string; auth: string };
export type PushPayload = { title: string; body: string; url: string; tag?: string; badge?: number };
export type VapidKeys = { publicKey: string; privateKey: string; subject: string };

const b64u = (b: Buffer) => b.toString("base64url");
const fromB64u = (s: string) => Buffer.from(s.replace(/=+$/, ""), "base64url");

export function vapidKeys(): VapidKeys | null {
  const publicKey = process.env.VAPID_PUBLIC_KEY?.trim();
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim();
  const subject = process.env.VAPID_SUBJECT?.trim() || "mailto:it@wich-immobilien.de";
  return publicKey && privateKey ? { publicKey, privateKey, subject } : null;
}

// JWT ES256 for the push service of the device (Apple, Google, Mozilla …)
export function vapidJwt(audience: string, keys: VapidKeys, now = Math.floor(Date.now() / 1000)): string {
  const pub = fromB64u(keys.publicKey); // 65 bytes: 0x04 || x || y
  const key = createPrivateKey({
    key: { kty: "EC", crv: "P-256", x: b64u(pub.subarray(1, 33)), y: b64u(pub.subarray(33, 65)), d: keys.privateKey.replace(/=+$/, "") },
    format: "jwk",
  });
  const head = b64u(Buffer.from(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const body = b64u(Buffer.from(JSON.stringify({ aud: audience, exp: now + 12 * 3600, sub: keys.subject })));
  const sig = sign("sha256", Buffer.from(`${head}.${body}`), { key, dsaEncoding: "ieee-p1363" });
  return `${head}.${body}.${b64u(sig)}`;
}

const hmac = (key: Buffer, data: Buffer) => createHmac("sha256", key).update(data).digest();

// RFC 8291: one record, aes128gcm. Returns the request body.
export function encryptPayload(target: Pick<PushTarget, "p256dh" | "auth">, plaintext: Buffer, salt = randomBytes(16), sender?: ECDH): Buffer {
  const uaPublic = fromB64u(target.p256dh);
  const authSecret = fromB64u(target.auth);
  if (uaPublic.length !== 65 || authSecret.length !== 16) throw new Error("invalid subscription keys");
  let ecdh = sender;
  if (!ecdh) {
    ecdh = createECDH("prime256v1");
    ecdh.generateKeys();
  }
  const asPublic = ecdh.getPublicKey(); // 65 bytes
  const shared = ecdh.computeSecret(uaPublic);
  const prkKey = hmac(authSecret, shared);
  const keyInfo = Buffer.concat([Buffer.from("WebPush: info\0"), uaPublic, asPublic, Buffer.from([1])]);
  const ikm = hmac(prkKey, keyInfo);
  const prk = hmac(salt, ikm);
  const cek = hmac(prk, Buffer.from("Content-Encoding: aes128gcm\0\x01", "binary")).subarray(0, 16);
  const nonce = hmac(prk, Buffer.from("Content-Encoding: nonce\0\x01", "binary")).subarray(0, 12);
  const cipher = createCipheriv("aes-128-gcm", cek, nonce);
  const enc = Buffer.concat([cipher.update(Buffer.concat([plaintext, Buffer.from([2])])), cipher.final(), cipher.getAuthTag()]);
  const header = Buffer.alloc(21);
  salt.copy(header, 0);
  header.writeUInt32BE(4096, 16);
  header.writeUInt8(asPublic.length, 20);
  return Buffer.concat([header, asPublic, enc]);
}

export type SendResult = { ok: boolean; status: number; gone: boolean; error?: string };

export async function sendPush(target: PushTarget, payload: PushPayload, keys: VapidKeys): Promise<SendResult> {
  const audience = new URL(target.endpoint).origin;
  const body = encryptPayload(target, Buffer.from(JSON.stringify(payload)));
  try {
    const res = await fetch(target.endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Encoding": "aes128gcm",
        TTL: "86400",
        Urgency: "high",
        Authorization: `vapid t=${vapidJwt(audience, keys)}, k=${keys.publicKey}`,
      },
      body: new Uint8Array(body),
      signal: AbortSignal.timeout(10_000),
    });
    // 404/410: the device unsubscribed or the app was removed → delete it
    const gone = res.status === 404 || res.status === 410;
    return res.ok ? { ok: true, status: res.status, gone: false } : { ok: false, status: res.status, gone, error: (await res.text()).slice(0, 200) };
  } catch (e) {
    return { ok: false, status: 0, gone: false, error: e instanceof Error ? e.message : String(e) };
  }
}
