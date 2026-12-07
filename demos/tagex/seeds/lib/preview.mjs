// Shared helpers for the Tagex demos that run against the PREVIEW
// (https://tagex-preview.clawdio.adavance.com, k3s namespace `tagex-preview` on
// the clawdio cluster), never staging or production. Used while a card is
// deployed to the preview and not yet to staging (TAGEX-8 today).
//
//   previewRun(body, params)  runs `body` (async JS with `p` = a connected
//                             PrismaClient and `P` = params) inside the preview
//                             `app` pod, from /app/clients/tagex (where
//                             `@prisma/client` and `jose` resolve, and where the
//                             pod's own DATABASE_URL and JWT_SECRET are in the
//                             environment), and returns what it prints as
//                             `RESULT <json>`. The script goes in through stdin:
//                             nothing is written into the pod.
//
//   setVar / writeState       as in staging.mjs (copied, not imported: importing
//                             staging.mjs would trip its staging-only host check).
//                             writeState also takes localStorage entries.
//
// Same contract as staging.mjs: never prints a session or the database URL; the
// remote script only returns them inside RESULT, which the caller writes to 600
// files.

import { execFileSync } from "node:child_process";
import { appendFileSync, chmodSync, mkdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const NAMESPACE = "tagex-preview"; // Hard-coded on purpose: these seeds never touch anything else.
export const PREVIEW_HOST = "tagex-preview.clawdio.adavance.com";

export const base = new URL(process.env.DEMO_BASE_URL ?? `https://${PREVIEW_HOST}`);
if (base.hostname !== PREVIEW_HOST) {
  throw new Error(`This Tagex demo seed only runs against the preview (${PREVIEW_HOST}), not ${base.hostname}.`);
}

export const SEEDS_DIR = dirname(dirname(fileURLToPath(import.meta.url)));
export const STATE_DIR = join(SEEDS_DIR, ".state");

export function previewRun(body, params = {}) {
  const js = `
const { PrismaClient } = require("@prisma/client");
const crypto = require("node:crypto");
const P = ${JSON.stringify(params)};
const p = new PrismaClient();
const out = (v) => console.log("RESULT " + JSON.stringify(v));
// A workspace the product provisions starts with the 7 DEFAULT_CATEGORIES of
// @tagex/db (seedTenant / createDefaultCategories). As in staging.mjs: this script runs in the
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
})().catch((e) => { console.log("ERROR " + String(e && e.message || e).replace(/postgres(ql)?:\\/\\/\\S+/g, "<db>").slice(0, 600)); process.exit(1); });
`;
  const env = { ...process.env, KUBECONFIG: process.env.KUBECONFIG ?? join(homedir(), ".kube", "config") };
  const args = ["-n", NAMESPACE, "exec", "-i", "deploy/app", "-c", "app", "--",
    "sh", "-c", "cd /app/clients/tagex && node -"];
  let raw;
  try {
    raw = execFileSync("kubectl", args, { input: js, encoding: "utf8", env, stdio: ["pipe", "pipe", "ignore"], maxBuffer: 8 << 20 });
  } catch (e) {
    raw = String(e.stdout ?? "");
  }
  const lines = raw.split("\n").map((l) => l.replace(/\r/g, "").trim());
  const err = lines.find((l) => l.startsWith("ERROR "));
  if (err) throw new Error(`preview script failed: ${err.slice(6)}`);
  const res = lines.find((l) => l.startsWith("RESULT "));
  if (!res) throw new Error("preview script returned nothing (kubectl exec failed?)");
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
