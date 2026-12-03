// Helpers for the efetrack demos. efetrack has NO staging: these seeds write to
// PRODUCTION (https://efetrack.adavance.com), with Federico's OK (2026-12-03), and
// only ever touch what they mark as demo:
//
//   - the project whose slug is `demo` AND whose description carries DEMO_MARK;
//   - users whose email is a `+efetrackdemo-…+test` alias of the team mailbox.
//
// Every seed takes `--cleanup`, which removes all of it, files included.
//
//   prodRun(body, params)  runs `body` (async JS; `p` = a connected PrismaClient,
//                          `P` = params, `fs`/`path` available) inside the prod
//                          `app` service, from /app, and returns what it prints as
//                          `RESULT <json>`.
//   api(path, init)        calls the deployed app as the demo session (cookie).
//   writeState(file, tok)  writes the Playwright storageState (600).
//
// Never prints a session or the database URL: the remote script only returns the
// token inside RESULT, which the caller writes to a 600 file.
//
// What the seeds do NOT do, on purpose: create updates, comments or bugs through
// the app's services. Those post to the team's Slack channel; the seed writes them
// straight to the database instead. On camera the demo only links a video and
// closes a request, and neither notifies anyone.

import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { appendFileSync, chmodSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const PROJECT = "263a77f9-f084-4426-a5ea-754c29a481cc"; // Railway: feature-tracker
const ENVIRONMENT = "production"; // efetrack has no other environment.
const SERVICE = "app";
export const PROD_HOST = "efetrack.adavance.com";
export const DEMO_SLUG = "demo";
export const DEMO_MARK = "[efetrackdemo]";
export const COOKIE = "__Host-ft_session";

export const base = new URL(process.env.DEMO_BASE_URL ?? `https://${PROD_HOST}`);
if (base.hostname !== PROD_HOST) {
  throw new Error(`The efetrack demo seeds only know ${PROD_HOST}, not ${base.hostname}.`);
}

export const mail = (who) => `federicofiorottowork+efetrackdemo-${who}+test@gmail.com`;
export const SEEDS_DIR = dirname(dirname(fileURLToPath(import.meta.url)));
export const WORKSPACE = dirname(SEEDS_DIR);
export const STATE_DIR = join(SEEDS_DIR, ".state");

export function prodRun(body, params = {}) {
  const js = `
const { PrismaClient } = require("@prisma/client");
// Next standalone: the app's bundle does not ship the adapter as a module; the
// image keeps one for the migration tools under /opt/tools.
const { PrismaPg } = (() => { try { return require("@prisma/adapter-pg"); } catch { return require("/opt/tools/node_modules/@prisma/adapter-pg"); } })();
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const P = ${JSON.stringify(params)};
const p = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
const out = (v) => console.log("RESULT " + JSON.stringify(v));
/** The app's session JWT (HS256, same claims as signSession), signed here: \`jose\` lives inside the bundle. */
function signSession(claims, sub, seconds) {
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const now = Math.floor(Date.now() / 1000);
  const head = b64({ alg: "HS256" }) + "." + b64({ ...claims, sub, iat: now, exp: now + seconds });
  return head + "." + crypto.createHmac("sha256", process.env.JWT_SECRET).update(head).digest("base64url");
}
const DEMO_SLUG = ${JSON.stringify(DEMO_SLUG)}, DEMO_MARK = ${JSON.stringify(DEMO_MARK)};
const isDemoEmail = (e) => /^federicofiorottowork\\+efetrackdemo-[a-z]+\\+test@gmail\\.com$/.test(e);
/** The demo project, or null. Refuses a project called "demo" that the seed did not create. */
async function demoProject() {
  const pr = await p.project.findUnique({ where: { slug: DEMO_SLUG } });
  if (pr && !(pr.description ?? "").includes(DEMO_MARK)) throw new Error("a project with slug 'demo' exists and is not the demo's: refusing to touch it");
  return pr;
}
function removeFile(key) {
  if (!key) return;
  const root = path.resolve(process.env.STORAGE_LOCAL_DIR || ".storage");
  const file = path.resolve(root, key);
  if (!file.startsWith(root + path.sep)) return;
  try { fs.unlinkSync(file); } catch {}
}
(async () => {
  try { ${body} } finally { await p.$disconnect(); }
})().catch((e) => { console.log("ERROR " + String(e && e.message || e).replace(/postgres(ql)?:\\/\\/\\S+/g, "<db>").slice(0, 800)); process.exit(1); });
`;
  const b64 = Buffer.from(js).toString("base64");
  const file = `/app/.demo-${randomBytes(6).toString("hex")}.cjs`;
  const args = ["ssh", "-p", PROJECT, "-e", ENVIRONMENT, "-s", SERVICE,
    `sh -c 'cd /app && echo ${b64} | base64 -d > ${file} && node ${file}; rm -f ${file}'`];
  let raw;
  try {
    raw = execFileSync("railway", args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], maxBuffer: 8 << 20 });
  } catch (e) {
    raw = String(e.stdout ?? "");
  }
  const lines = raw.split("\n").map((l) => l.replace(/\r/g, "").trim());
  const err = lines.find((l) => l.startsWith("ERROR "));
  if (err) throw new Error(`prod script failed: ${err.slice(6)}`);
  const res = lines.find((l) => l.startsWith("RESULT "));
  if (!res) throw new Error("prod script returned nothing (railway ssh failed?)");
  return JSON.parse(res.slice(7));
}

/** The deployed app, as the demo session. Mutations need a same-origin Origin. */
export async function api(path, token, init = {}) {
  const res = await fetch(new URL(path, base), {
    ...init,
    headers: { cookie: `${COOKIE}=${token}`, origin: base.origin, ...(init.headers ?? {}) },
  });
  const text = await res.text();
  let data = null;
  try { data = JSON.parse(text); } catch {}
  if (!res.ok) throw new Error(`${init.method ?? "GET"} ${path} → ${res.status} ${data?.error ?? text.slice(0, 200)}`);
  return data;
}

export function setVar(name, value) {
  const file = process.env.DEMO_VARS ?? join(STATE_DIR, "vars.env");
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
  appendFileSync(file, `${name}=${value}\n`, { mode: 0o600 });
}

export function writeState(file, token, hours = 3) {
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
  const state = {
    cookies: [{
      name: COOKIE, value: token, domain: base.hostname, path: "/",
      expires: Math.floor(Date.now() / 1000) + hours * 3600, httpOnly: true, secure: true, sameSite: "Lax",
    }],
    origins: [],
  };
  writeFileSync(file, JSON.stringify(state), { mode: 0o600 });
  chmodSync(file, 0o600);
}
