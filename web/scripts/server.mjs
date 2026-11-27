// Runs Wich Intern as a real server (not the dev mode) – on our computer now, on the VPS later.
//
//   npm run server              build the current code, start it, run the scheduled job
//   npm run server -- --pull    first fetch the newest code of the current branch (git pull) – for the VPS
//   npm run server -- --no-build  start the last build again without building (quick restart)
//
// What it does:
//  1. Checks the settings (.env + .env.production.local). Shows only NAMES of missing settings, never values.
//  2. Builds the app (next build) – the running version stays untouched until the build is finished.
//  3. Starts it on http://localhost:3100 (PORT in .env.production.local). Restarts it if it crashes.
//  4. Every 5 minutes: calls /api/cron with CRON_SECRET (note reminders, onOffice copy).
// Stop with Ctrl + C. Update = Ctrl + C, then run the command again.
import fs from "node:fs";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = new Set(process.argv.slice(2));
const CRON_EVERY_MS = 5 * 60000;

function readEnv(file) {
  const full = path.join(root, file);
  if (!fs.existsSync(full)) return {};
  const out = {};
  for (const raw of fs.readFileSync(full, "utf8").replace(/^﻿/, "").split(/\r?\n/)) {
    const m = raw.trim().match(/^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!m) continue;
    let v = m[2].trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    out[m[1]] = v;
  }
  return out;
}

const log = (msg) => console.log(`[server ${new Date().toLocaleTimeString("de-DE")}] ${msg}`);

// 1. Settings
const env = { ...readEnv(".env"), ...readEnv(".env.production"), ...readEnv(".env.production.local"), ...process.env };
const missing = ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "SUPABASE_SECRET_KEY", "SITE_URL", "CRON_SECRET"]
  .filter((k) => !env[k]);
if (missing.length) {
  console.error(`Missing settings: ${missing.join(", ")}\nSee SERVER-SETUP.md, step A.`);
  process.exit(1);
}
if (env.CRON_SECRET.length < 32) {
  console.error("CRON_SECRET is too short (at least 32 characters). See SERVER-SETUP.md, step A.");
  process.exit(1);
}
if (!env.SITE_URL.startsWith("https://")) log(`Note: SITE_URL is ${env.SITE_URL} – e-mail links point there.`);
const PORT = String(env.PORT || 3100);
const nextBin = path.join(root, "node_modules", "next", "dist", "bin", "next");
if (!fs.existsSync(nextBin)) {
  console.error("Next.js is not installed – run: npm ci");
  process.exit(1);
}

const run = (cmd, cmdArgs) => spawnSync(cmd, cmdArgs, { cwd: root, stdio: "inherit", shell: process.platform === "win32" && cmd !== process.execPath });

// 2. Optional: newest code
if (args.has("--pull")) {
  log("git pull …");
  if (run("git", ["pull", "--ff-only"]).status !== 0) process.exit(1);
  log("npm ci …");
  if (run("npm", ["ci"]).status !== 0) process.exit(1);
}

// 3. Build
if (!args.has("--no-build")) {
  log("Building (takes a few minutes) …");
  const b = spawnSync(process.execPath, [nextBin, "build"], { cwd: root, stdio: "inherit", env: { ...process.env, NODE_ENV: "production" } });
  if (b.status !== 0) {
    console.error("Build failed – the server was not started. Fix the error above and run the command again.");
    process.exit(1);
  }
}

// 4. Start + restart on crash
let child = null;
let stopping = false;
function start() {
  log(`Starting on http://localhost:${PORT} (public: ${env.SITE_URL})`);
  child = spawn(process.execPath, [nextBin, "start", "-p", PORT], { cwd: root, stdio: "inherit", env: { ...process.env, NODE_ENV: "production" } });
  child.on("exit", (code) => {
    if (stopping) return;
    log(`App stopped (code ${code}) – restarting in 5 seconds.`);
    setTimeout(start, 5000);
  });
}
start();

// 5. Scheduled job
async function cron() {
  try {
    const res = await fetch(`http://127.0.0.1:${PORT}/api/cron`, { headers: { authorization: `Bearer ${env.CRON_SECRET}` } });
    const body = await res.json().catch(() => ({}));
    const notes = body.notes?.delivered ?? body.notes?.error ?? "?";
    const onoffice = typeof body.onoffice === "string" ? body.onoffice : body.onoffice?.ok ? "copied" : body.onoffice?.error ?? "?";
    if (!res.ok) log(`Scheduled job: problem (HTTP ${res.status}) – reminders: ${notes}, onOffice: ${onoffice}`);
    else if (body.notes?.delivered || onoffice === "copied") log(`Scheduled job: reminders ${notes}, onOffice ${onoffice}`);
    if (body.standup === "created") log("Scheduled job: Daily Stand-up der KI-Agenten erstellt");
  } catch {
    // App is still starting – next round.
  }
}
setTimeout(cron, 30000);
const timer = setInterval(cron, CRON_EVERY_MS);

function stop() {
  stopping = true;
  clearInterval(timer);
  log("Stopping …");
  child?.kill();
  setTimeout(() => process.exit(0), 1500);
}
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
