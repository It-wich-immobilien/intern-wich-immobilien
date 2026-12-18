// Creates the key pair for phone notifications (Web Push, WICH-26.1) ONCE and writes it into the env file.
// Prints only the public key – the private key never appears on screen.
//   node scripts/vapid-keys.mjs /opt/wich-intern-dev/shared/.env.production.local
// Already there → nothing is changed (otherwise every registered phone would stop getting messages).
import fs from "node:fs";
import { generateKeyPairSync } from "node:crypto";

const file = process.argv[2];
if (!file || !fs.existsSync(file)) {
  console.error("Bitte den Pfad zur .env.production.local angeben (Datei muss existieren).");
  process.exit(1);
}
const text = fs.readFileSync(file, "utf8");
if (/^\s*VAPID_PRIVATE_KEY\s*=/m.test(text)) {
  const pub = text.match(/^\s*VAPID_PUBLIC_KEY\s*=\s*(\S+)/m)?.[1] ?? "(fehlt)";
  console.log("Schon vorhanden, nichts geändert. Öffentlicher Schlüssel:", pub);
  process.exit(0);
}
const { publicKey, privateKey } = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
const jp = publicKey.export({ format: "jwk" });
const jk = privateKey.export({ format: "jwk" });
const pub = Buffer.concat([Buffer.from([4]), Buffer.from(jp.x, "base64url"), Buffer.from(jp.y, "base64url")]).toString("base64url");
const add = `${text.endsWith("\n") || text === "" ? "" : "\n"}# Web Push (WICH-26.1), created ${new Date().toISOString().slice(0, 10)}\nVAPID_PUBLIC_KEY=${pub}\nVAPID_PRIVATE_KEY=${jk.d}\nVAPID_SUBJECT=mailto:it@wich-immobilien.de\n`;
fs.appendFileSync(file, add, { mode: 0o600 });
console.log("Fertig. Öffentlicher Schlüssel:", pub);
