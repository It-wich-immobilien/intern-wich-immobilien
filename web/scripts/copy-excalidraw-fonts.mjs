// Copies the Excalidraw fonts into public/excalidraw/fonts, so the drawing board loads them
// from our own server instead of a foreign CDN (no visitor data to third parties – DSGVO).
// Runs automatically after `npm install` (package.json → "postinstall").
// The folder is generated → it is in .gitignore.
import fs from "node:fs";
import path from "node:path";

const from = path.resolve("node_modules/@excalidraw/excalidraw/dist/prod/fonts");
const to = path.resolve("public/excalidraw/fonts");

if (!fs.existsSync(from)) {
  console.warn("⚠ Excalidraw-Schriften nicht gefunden (Paket noch nicht installiert?) – übersprungen.");
  process.exit(0);
}
fs.rmSync(to, { recursive: true, force: true });
fs.mkdirSync(path.dirname(to), { recursive: true });
fs.cpSync(from, to, { recursive: true });
console.log("✔ Excalidraw-Schriften nach public/excalidraw/fonts kopiert.");
