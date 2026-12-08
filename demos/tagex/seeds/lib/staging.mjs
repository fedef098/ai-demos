// Shared helpers for the Tagex demos. STAGING ONLY (https://tagex-qa.adavance.com,
// Railway project Tagex, environment `staging`), never production.
//
//   stagingRun(body, params)  runs `body` (async JS with `p` = a connected
//                             PrismaClient and `P` = params) inside the staging
//                             `app` service, from /app/clients/tagex, and returns
//                             whatever it prints as `RESULT <json>`.
//   setVar(name, value)       hands a value to the script (`${NAME}`) through the
//                             run's DEMO_VARS file.
//   writeState(file, cookie)  writes a Playwright storageState (600) holding one
//                             session cookie.
//
// Never prints a session, a claim token or the database URL: the remote script
// only returns them inside RESULT, which the caller writes to 600 files.

import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { appendFileSync, chmodSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const PROJECT = "46dd1712-e11b-4198-b982-8b9dd112ea0e"; // Tagex
const ENVIRONMENT = "staging"; // Hard-coded on purpose: these seeds never touch production.
const SERVICE = "app";
export const STAGING_HOST = "tagex-qa.adavance.com";

export const base = new URL(process.env.DEMO_BASE_URL ?? `https://${STAGING_HOST}`);
if (base.hostname !== STAGING_HOST) {
  throw new Error(`The Tagex demo seeds only run against staging (${STAGING_HOST}), not ${base.hostname}.`);
}

export const SEEDS_DIR = dirname(dirname(fileURLToPath(import.meta.url)));
export const WORKSPACE = dirname(SEEDS_DIR);
export const STATE_DIR = join(SEEDS_DIR, ".state");

export function stagingRun(body, params = {}) {
  const js = `
const { PrismaClient } = require("@prisma/client");
const crypto = require("node:crypto");
const P = ${JSON.stringify(params)};
const p = new PrismaClient();
const out = (v) => console.log("RESULT " + JSON.stringify(v));
// A workspace the product provisions starts with the 7 DEFAULT_CATEGORIES of
// @tagex/db (seedTenant / createDefaultCategories). This script runs in the
// app's standalone image, which has no TS sources to import that list from, so
// a demo workspace copies the categories of its modules source tenant (made by
// seedTenant) instead of repeating the list. Without them the product wizard
// cannot create a product: a category is required.
const copyCategories = async (from, to) => {
  const cats = await p.category.findMany({ where: { tenantId: from, deletedAt: null }, select: { slug: true, name: true } });
  if (cats.length === 0) throw new Error("the modules source tenant has no categories to copy");
  await p.category.createMany({ data: cats.map((c) => ({ ...c, tenantId: to })) });
};
(async () => {
  try { ${body} } finally { await p.$disconnect(); }
})().catch((e) => { console.log("ERROR " + String(e && e.message || e).replace(/postgres(ql)?:\\/\\/\\S+/g, "<db>").replace(/\\s+/g, " ").slice(-700)); process.exit(1); });
`;
  const b64 = Buffer.from(js).toString("base64");
  const file = `/app/clients/tagex/.demo-${randomBytes(6).toString("hex")}.cjs`;
  const args = ["ssh", "-p", PROJECT, "-e", ENVIRONMENT, "-s", SERVICE,
    `sh -c 'cd /app/clients/tagex && echo ${b64} | base64 -d > ${file} && node ${file}; rm -f ${file}'`];
  // Staging's app sleeps when idle: an ssh to a sleeping service lands on Railway's
  // account banner and runs nothing. Wake it over HTTP and retry (no RESULT and no
  // ERROR line means the script never ran).
  let raw = "";
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      raw = execFileSync("railway", args, { encoding: "utf8", stdio: ["ignore", "pipe", process.env.DEMO_SEED_DEBUG ? "inherit" : "ignore"], maxBuffer: 8 << 20 });
    } catch (e) {
      raw = String(e.stdout ?? "");
    }
    if (/^(RESULT|ERROR) /m.test(raw.replace(/\r/g, ""))) break;
    try { execFileSync("curl", ["-s", "-o", "/dev/null", "-m", "60", `https://${STAGING_HOST}/login`]); } catch {}
    execFileSync("sleep", ["8"]);
  }
  const lines = raw.split("\n").map((l) => l.replace(/\r/g, "").trim());
  const err = lines.find((l) => l.startsWith("ERROR "));
  if (err) throw new Error(`staging script failed: ${err.slice(6)}`);
  const res = lines.find((l) => l.startsWith("RESULT "));
  if (!res && process.env.DEMO_SEED_DEBUG) console.error("RAW", raw.length, raw.slice(0, 300).replace(/RESULT.*/g, "RESULT…"));
  if (!res) throw new Error("staging script returned nothing (railway ssh failed?)");
  return JSON.parse(res.slice(7));
}

export function setVar(name, value) {
  const file = process.env.DEMO_VARS ?? join(STATE_DIR, "vars.env");
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
  appendFileSync(file, `${name}=${value}\n`, { mode: 0o600 });
}

export function writeState(file, cookies, localStorage = []) {
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
  const state = {
    cookies: cookies.map(({ name, value, expires }) => ({
      name, value, domain: base.hostname, path: "/", expires, httpOnly: true, secure: true, sameSite: "Lax",
    })),
    origins: localStorage.length ? [{ origin: base.origin, localStorage }] : [],
  };
  writeFileSync(file, JSON.stringify(state), { mode: 0o600 });
  chmodSync(file, 0o600);
}
