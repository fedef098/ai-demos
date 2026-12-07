// Seed of the `agencias` demo (TAGEX-7). Idempotent, STAGING ONLY.
//
//   node demos/tagex/seeds/agencias.mjs            rebuilds the world from scratch
//   node demos/tagex/seeds/agencias.mjs --cleanup  removes it (and with it every session)
//
// The world: two fictional workspaces and their people, all `+test` aliases of the
// team mailbox (federicofiorottowork+tagexdemo-<who>+test@gmail.com), nobody real.
//
//   Cervecería Andina   (tenant tagexdemo-cerveceria-andina) — the brand
//     Carolina Méndez   Admin, the protagonist (session minted here)
//     Valentina Gómez   Marketing, active
//     Diego Herrera     Operador, active
//     Lucía Pérez       Marketing, added by the seed through the real API: pending,
//                       her claim link goes to the script as ${LUCIA_CLAIM}
//     Joaquín Sosa      Analista, added the same way and never activated: his link
//                       goes to the script as ${JOAQUIN_OLD_CLAIM}
//   Agencia Pampa       (tenant tagexdemo-agencia-pampa) — the agency
//     Tomás Ibarra      Admin of his agency; already has a Tagex account. The story
//                       adds him to the brand on camera (session minted here, in
//                       his own workspace).
//   Martina Ruiz        does not exist: she is created on camera.
//
// Everything is deleted and recreated on every run (tenants first, which cascades
// their members, invitations and sessions; then any leftover demo user), so the
// second run leaves exactly what the first did. Sessions and claim tokens never
// reach stdout: they go to seeds/.state/ (600, gitignored) and DEMO_VARS.
//
// Staging sends real email (Resend is configured there): the claim links and the
// "you were added" notice land in the team mailbox's +test aliases.

import { randomBytes } from "node:crypto";
import { join } from "node:path";
import { base, setVar, stagingRun, STATE_DIR, writeState } from "./lib/staging.mjs";

const mail = (who) => `federicofiorottowork+tagexdemo-${who}+test@gmail.com`;
const BRAND = { id: "tagexdemo-cerveceria-andina", name: "Cervecería Andina" };
const AGENCY = { id: "tagexdemo-agencia-pampa", name: "Agencia Pampa" };
const MODULES_FROM = "e2e-tenant"; // a generic-preset staging tenant: its modules are cloned

const PEOPLE = [
  { who: "carolina", first: "Carolina", last: "Méndez", tenant: BRAND.id, role: "admin-role", daysAgo: 210 },
  { who: "valentina", first: "Valentina", last: "Gómez", tenant: BRAND.id, role: "marketing-role", daysAgo: 120 },
  { who: "diego", first: "Diego", last: "Herrera", tenant: BRAND.id, role: "operador-role", daysAgo: 64 },
  { who: "agencia", first: "Tomás", last: "Ibarra", tenant: AGENCY.id, role: "admin-role", daysAgo: 300 },
];
// Created through the real API, as Carolina, so their links are the product's own.
const PENDING = [
  { who: "lucia", first: "Lucía", last: "Pérez", role: "marketing-role", var: "LUCIA_CLAIM" },
  { who: "joaquin", first: "Joaquín", last: "Sosa", role: "analista-role", var: "JOAQUIN_OLD_CLAIM" },
];
const ALL_EMAILS = [...PEOPLE, ...PENDING, { who: "martina" }].map((p) => mail(p.who));

export const ADMIN_STATE = join(STATE_DIR, "carolina.json");
export const AGENCY_STATE = join(STATE_DIR, "tomas.json");

const WIPE = `
const ok = (e) => /^federicofiorottowork\\+tagexdemo-[a-z]+\\+test@gmail\\.com$/.test(e);
if (!P.emails.every(ok) || !P.tenants.every((t) => t.startsWith("tagexdemo-"))) throw new Error("refusing: not a demo identity");
await p.tenant.deleteMany({ where: { id: { in: P.tenants } } });
await p.user.deleteMany({ where: { email: { in: P.emails } } });
`;

const BUILD = `
${WIPE}
const src = await p.tenant.findUnique({ where: { id: P.modulesFrom }, select: { presetId: true, presetVersion: true, planSlug: true } });
if (!src) throw new Error("modules source tenant not found");
const mods = await p.tenantModule.findMany({ where: { tenantId: P.modulesFrom }, select: { module: true, enabled: true } });
const roles = Object.fromEntries((await p.role.findMany({ where: { tenantId: null, slug: { not: null } }, select: { id: true, slug: true, rank: true } })).map((r) => [r.slug, r]));
for (const t of P.workspaces) {
  await p.tenant.create({ data: { id: t.id, name: t.name, slug: t.id, planSlug: src.planSlug, presetId: src.presetId, presetVersion: src.presetVersion } });
  await p.tenantModule.createMany({ data: mods.map((m) => ({ ...m, tenantId: t.id, reason: "tagex demo seed" })) });
  await copyCategories(P.modulesFrom, t.id);
}
const ids = {};
for (const u of P.people) {
  const role = roles[u.role];
  const when = new Date(Date.now() - u.daysAgo * 86400e3);
  const user = await p.user.create({ data: {
    fullName: u.first + " " + u.last, firstName: u.first, lastName: u.last, email: u.email,
    hashedPassword: "demo-no-login-" + crypto.randomBytes(24).toString("hex"),
    emailConfirmed: true, rank: role.rank, tenantId: u.tenant, createdAt: when,
  } });
  await p.userRole.create({ data: { userId: user.id, roleId: role.id } });
  await p.membership.create({ data: { userId: user.id, tenantId: u.tenant, rank: role.rank, createdAt: when, roles: { create: [{ roleId: role.id }] } } });
  ids[u.who] = user.id;
}
const { SignJWT } = await import("jose");
const key = new TextEncoder().encode(process.env.JWT_SECRET);
const sessions = {};
for (const m of P.mint) {
  const s = await p.session.create({ data: { userId: ids[m.who], userAgent: "Demo recording (demofed)", ip: null, expiresAt: new Date(Date.now() + 3 * 3600e3) } });
  sessions[m.who] = await new SignJWT({ userId: ids[m.who], tenantId: m.tenant, email: m.email, sid: s.id, typ: "session" })
    .setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime("3h").sign(key);
}
out({ sessions, roleIds: Object.fromEntries(Object.entries(roles).map(([k, v]) => [k, v.id])) });
`;

async function api(token, method, path, body) {
  const r = await fetch(new URL(path, base), {
    method,
    headers: { cookie: `tagex_token=${token}`, "content-type": "application/json", origin: base.origin },
    body: body ? JSON.stringify(body) : undefined,
  });
  const j = await r.json().catch(() => null);
  if (!r.ok) throw new Error(`${method} ${path} → HTTP ${r.status} ${j?.message ?? ""}`);
  return j;
}

async function main() {
  const params = { emails: ALL_EMAILS, tenants: [BRAND.id, AGENCY.id] };
  if (process.argv.includes("--cleanup")) {
    stagingRun(`${WIPE}\nout({ ok: true });`, params);
    console.log("✓ agencias: demo workspaces and people removed (their sessions with them)");
    return;
  }

  const res = stagingRun(BUILD, {
    ...params,
    modulesFrom: MODULES_FROM,
    workspaces: [BRAND, AGENCY],
    people: PEOPLE.map((u) => ({ ...u, email: mail(u.who) })),
    mint: [
      { who: "carolina", tenant: BRAND.id, email: mail("carolina") },
      { who: "agencia", tenant: AGENCY.id, email: mail("agencia") },
    ],
  });
  const exp = Math.floor(Date.now() / 1000) + 3 * 3600;
  writeState(ADMIN_STATE, [{ name: "tagex_token", value: res.sessions.carolina, expires: exp }]);
  writeState(AGENCY_STATE, [{ name: "tagex_token", value: res.sessions.agencia, expires: exp }]);

  // The pending members, through the same endpoint the "Add user" wizard calls.
  for (const u of PENDING) {
    const j = await api(res.sessions.carolina, "POST", "/api/v1/base/users", {
      fullName: `${u.first} ${u.last}`, email: mail(u.who), tenantUUID: BRAND.id,
      rolesUUIDs: [res.roleIds[u.role]], permissionUUIDs: [], department: null,
    });
    const path = j?.content?.claim?.path;
    if (!path) throw new Error(`no claim link for ${u.first}`);
    setVar(u.var, path);
  }
  // What the script types: the addresses (so no mailbox is hardcoded in the YAML)
  // and the password Lucía chooses, random on every run (typed into a masked field).
  setVar("TOMAS_EMAIL", mail("agencia"));
  setVar("MARTINA_EMAIL", mail("martina"));
  setVar("JOAQUIN_EMAIL", mail("joaquin"));
  setVar("LUCIA_PW", `Andina-${randomBytes(9).toString("base64url")}`);
  console.log(`✓ agencias: ${BRAND.name} (Carolina, Valentina, Diego, Lucía y Joaquín pendientes) y ${AGENCY.name} (Tomás) listos en ${base.hostname}`);
}

main().catch((e) => {
  console.error(`✖ seed agencias: ${e.message}`);
  process.exit(1);
});
