// Seed of the `clientes` demo (TAGEX-13 + TAGEX-26). Idempotent, STAGING ONLY.
//
//   node demos/tagex/seeds/clientes.mjs            rebuilds the world from scratch
//   node demos/tagex/seeds/clientes.mjs --cleanup  removes it (and its sessions)
//
// The world (fictional, every address a `+test` alias of the team mailbox):
//
//   Bodega Altos del Sur     (tenant tagexdemo-altos-del-sur)
//     Lucas Benítez          Admin, the protagonist (session minted here)
//     3 experiences, each with its own tag batch:
//       "Noche de espumantes"  the Sunday sparkling-wine night (batch "Espumantes · domingo")
//       "Bar de la Plaza"      the QR on the tables of the bar (batch "Mesas del bar")
//       "Club Altos del Sur"   the club sign-up, also reached from Instagram (utm_source=instagram)
//     16 customers, each with the visit they came from (a PAGE_VIEW on that
//     experience's tag, then EMAIL_SUBMITTED), spread over the last 3 weeks
//     6 anonymous visitors (opened a tag, left nothing)
//
// Visitor rows are global (no tenant), so the seed names them `tagexdemo-v-*` and
// deletes them itself; everything else hangs from the tenant and cascades.

import { join } from "node:path";
import { stagingRun, STATE_DIR, writeState } from "./lib/staging.mjs";

const mail = (who) => `federicofiorottowork+tagexdemo-${who}+test@gmail.com`;
const slugify = (s) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z]+/g, "-");
const TENANT = { id: "tagexdemo-altos-del-sur", name: "Bodega Altos del Sur" };
const ADMIN = { who: "lucas", first: "Lucas", last: "Benítez" };
const MODULES_FROM = "e2e-tenant";
export const ADMIN_STATE = join(STATE_DIR, "lucas.json");

const EXPERIENCES = [
  { key: "espumantes", title: "Noche de espumantes", batch: "Espumantes · domingo" },
  { key: "bar", title: "Bar de la Plaza", batch: "Mesas del bar" },
  { key: "club", title: "Club Altos del Sur", batch: "Club · cartelería" },
];

// [first, last, experience, days ago, utm source, scans, device]
const PEOPLE = [
  ["Agustina", "Molina", "espumantes", 2, null, 3, "mobile"],
  ["Tomás", "Arce", "espumantes", 2, null, 1, "mobile"],
  ["Florencia", "Giménez", "espumantes", 2, null, 2, "mobile"],
  ["Nicolás", "Herrera", "espumantes", 2, null, 1, "mobile"],
  ["Milagros", "Paz", "espumantes", 2, null, 4, "mobile"],
  ["Santiago", "Rey", "espumantes", 3, null, 1, "mobile"],
  ["Lucía", "Navarro", "bar", 1, null, 2, "mobile"],
  ["Matías", "Romero", "bar", 4, null, 1, "mobile"],
  ["Carla", "Benítez", "bar", 6, null, 5, "desktop>mobile"],
  ["Joaquín", "Vera", "bar", 9, null, 1, "mobile"],
  ["Sol", "Medina", "bar", 12, null, 2, "mobile"],
  ["Emilia", "Castro", "club", 5, "instagram", 1, "mobile"],
  ["Bruno", "Aguirre", "club", 7, "instagram", 3, "mobile"],
  ["Abril", "Peralta", "club", 10, "instagram", 1, "desktop"],
  ["Gonzalo", "Funes", "club", 15, null, 2, "desktop"],
  ["Renata", "Díaz", "club", 20, null, 1, "mobile"],
].map(([first, last, exp, daysAgo, utm, scans, device], i) => ({
  first, last, exp, daysAgo, utm, scans, device, email: mail(`k-${slugify(first)}`), visitor: `tagexdemo-v-k${i}`,
}));
const ANON = [["espumantes", 2], ["espumantes", 2], ["bar", 3], ["bar", 8], ["club", 4], ["espumantes", 2]]
  .map(([exp, daysAgo], i) => ({ exp, daysAgo, visitor: `tagexdemo-v-a${i}` }));

const content = (title) => JSON.stringify({
  title, flow: "Scroll", i18n: { locales: ["es"], defaultLocale: "es" },
  nodes: { title, pages: [{ id: "page-1", name: "Inicio", entries: [
    { id: "hero", type: "hero-section", title: "Bodega Altos del Sur", description: title },
    { id: "club", type: "newsletter", title: "Sumate al club", placeholder: "Tu email", buttonText: "Sumarme", afterSubmitAction: "none", askPhone: false, emailRequired: true },
  ] }] },
});

const WIPE = `
const ok = (e) => /^federicofiorottowork\\+tagexdemo-[a-z-]+\\+test@gmail\\.com$/.test(e);
if (!P.emails.every(ok) || !P.tenant.startsWith("tagexdemo-") || !P.visitors.every((v) => v.startsWith("tagexdemo-v-"))) throw new Error("refusing: not a demo identity");
await p.tenant.deleteMany({ where: { id: P.tenant } });
await p.user.deleteMany({ where: { email: { in: P.emails } } });
await p.visitor.deleteMany({ where: { id: { in: P.visitors } } });
`;

const BUILD = `
${WIPE}
const src = await p.tenant.findUnique({ where: { id: P.modulesFrom }, select: { presetId: true, presetVersion: true, planSlug: true } });
const mods = await p.tenantModule.findMany({ where: { tenantId: P.modulesFrom }, select: { module: true, enabled: true } });
const role = await p.role.findFirst({ where: { tenantId: null, slug: "admin-role" }, select: { id: true, rank: true } });
const T = P.tenant;
await p.tenant.create({ data: { id: T, name: P.tenantName, slug: T, planSlug: src.planSlug, presetId: src.presetId, presetVersion: src.presetVersion } });
await p.tenantModule.createMany({ data: mods.map((m) => ({ ...m, tenantId: T, reason: "tagex demo seed" })) });
await copyCategories(P.modulesFrom, T);
const a = P.admin;
const user = await p.user.create({ data: { fullName: a.first + " " + a.last, firstName: a.first, lastName: a.last, email: a.email,
  hashedPassword: "demo-no-login-" + crypto.randomBytes(24).toString("hex"), emailConfirmed: true, rank: role.rank, tenantId: T } });
await p.userRole.create({ data: { userId: user.id, roleId: role.id } });
await p.membership.create({ data: { userId: user.id, tenantId: T, rank: role.rank, roles: { create: [{ roleId: role.id }] } } });
const exp = {};
for (const e of P.experiences) {
  const node = "tagexdemo-ads-" + e.key, batch = node + "-tags", item = batch + "-1";
  await p.contentNode.create({ data: { id: node, tenantId: T, title: e.title, content: e.content, published: true } });
  await p.tagBatch.create({ data: { id: batch, tenantId: T, userId: user.id, name: e.batch, amountOfTags: 1, contentNodeId: node } });
  await p.tagBatchItem.create({ data: { id: item, tagBatchId: batch } });
  exp[e.key] = { node, batch, item };
}
const UA = { mobile: ["mobile", "iOS", "Safari"], desktop: ["desktop", "macOS", "Chrome"] };
const at = (days, min) => new Date(Date.now() - days * 86400e3 - min * 60e3);
let i = 0;
for (const c of P.people) {
  const when = at(c.daysAgo, 40 + i * 7); i++;
  // "desktop>mobile": first visit from a computer, every later one from the phone, so
  // the profile's "first seen from" (TAGEX-26) differs from the last device.
  const [firstDev, laterDev] = c.device.split(">"); const later = laterDev ?? firstDev;
  const e = exp[c.exp]; const [deviceType, os, browser] = UA[firstDev]; const L = UA[later];
  await p.visitor.create({ data: { id: c.visitor, firstSeenAt: when, lastSeenAt: when, deviceType: L[0], os: L[1], browser: L[2], country: "AR", city: "Mendoza" } });
  const contact = await p.contact.create({ data: { tenantId: T, name: c.first, lastName: c.last, email: c.email, createdAt: when, lastScanDate: at(Math.max(0, c.daysAgo - c.scans + 1), 5), country: "AR", city: "Mendoza" } });
  await p.visitorContact.create({ data: { visitorId: c.visitor, tenantId: T, contactId: contact.id, linkedAt: when } });
  const base = { visitorId: c.visitor, tenantId: T, tagBatchItemId: e.item, tagBatchId: e.batch, contentNodeId: e.node, contactId: contact.id,
    country: "AR", city: "Mendoza", region: "Mendoza", deviceType, os, browser, language: "es-AR", utmSource: c.utm,
    metadata: c.utm ? { utm: { source: c.utm, medium: "social" } } : undefined };
  await p.visitorEvent.create({ data: { ...base, type: "PAGE_VIEW", createdAt: when } });
  await p.visitorEvent.create({ data: { ...base, type: "EMAIL_SUBMITTED", createdAt: new Date(when.getTime() + 50e3), metadata: { email: c.email } } });
  for (let s = 1; s < c.scans; s++) await p.visitorEvent.create({ data: { ...base, deviceType: L[0], os: L[1], browser: L[2], type: "PAGE_VIEW", createdAt: at(Math.max(0, c.daysAgo - s), 30) } });
  // The list's "Scans" counts the tags scanned by the customer: one per visit.
  for (let s = 0; s < c.scans; s++) await p.tagBatchItem.create({ data: { id: e.batch + "-" + c.visitor.slice(12) + "-" + s, tagBatchId: e.batch,
    scanContactId: contact.id, scanDate: at(Math.max(0, c.daysAgo - s), 30), scanCity: "Mendoza", scanCountry: "AR" } });
}
for (const v of P.anon) {
  const when = at(v.daysAgo, 20 + i * 5); i++; const e = exp[v.exp];
  await p.visitor.create({ data: { id: v.visitor, firstSeenAt: when, lastSeenAt: when, deviceType: "mobile", os: "Android", browser: "Chrome", country: "AR", city: "Mendoza" } });
  await p.visitorEvent.create({ data: { visitorId: v.visitor, tenantId: T, tagBatchItemId: e.item, tagBatchId: e.batch, contentNodeId: e.node, type: "PAGE_VIEW",
    country: "AR", city: "Mendoza", deviceType: "mobile", os: "Android", browser: "Chrome", language: "es-AR", createdAt: when } });
}
const { SignJWT } = await import("jose");
const s = await p.session.create({ data: { userId: user.id, userAgent: "Demo recording (demofed)", ip: null, expiresAt: new Date(Date.now() + 3 * 3600e3) } });
const token = await new SignJWT({ userId: user.id, tenantId: T, email: a.email, sid: s.id, typ: "session" })
  .setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime("3h").sign(new TextEncoder().encode(process.env.JWT_SECRET));
out({ token });
`;

async function main() {
  const params = {
    emails: [mail(ADMIN.who), ...PEOPLE.map((c) => c.email)],
    tenant: TENANT.id,
    visitors: [...PEOPLE, ...ANON].map((v) => v.visitor),
  };
  if (process.argv.includes("--cleanup")) {
    stagingRun(`${WIPE}\nout({ ok: true });`, params);
    console.log("✓ clientes: Bodega Altos del Sur, its people and visitors removed (their sessions with them)");
    return;
  }
  const res = stagingRun(BUILD, {
    ...params,
    tenantName: TENANT.name,
    modulesFrom: MODULES_FROM,
    admin: { ...ADMIN, email: mail(ADMIN.who) },
    experiences: EXPERIENCES.map((e) => ({ ...e, content: content(e.title) })),
    people: PEOPLE,
    anon: ANON,
  });
  writeState(ADMIN_STATE, [{ name: "tagex_token", value: res.token, expires: Math.floor(Date.now() / 1000) + 3 * 3600 }]);
  console.log(`✓ clientes: ${TENANT.name} (Lucas, 3 experiencias, ${PEOPLE.length} clientes y ${ANON.length} visitantes anónimos) listo`);
}

main().catch((e) => {
  console.error(`✖ seed clientes: ${e.message}`);
  process.exit(1);
});
