// Shared world of the La Segunda demos (TAGEX-44/17, 34, 39, 47). Idempotent, STAGING ONLY.
//
//   node demos/tagex/seeds/la-segunda.mjs            rebuilds the demo's own rows
//   node demos/tagex/seeds/la-segunda.mjs --cleanup  removes them
//
// Unlike the other Tagex seeds this one does NOT recreate the tenant: the workspace
// «La Segunda (demo)» (tagexdemo-la-segunda) already exists in staging with its
// Spanish preset (la-segunda-es), Lucía Benítez (admin) and the TAGEX-8 world
// (products, the L2 Arena experience and its 11 claimers). This seed only adds and
// replaces rows it owns, every id prefixed `tagexdemo-l2v-` (visitors
// `tagexdemo-v-l2v-`), plus:
//   - removes the QA leftovers of 2026-12-07 (contacts at *qa1207*@example.com and
//     their import), and the contacts/batches the demos create on camera
//     (example.com addresses of the import file, the «Parador Villa Gesell» batch),
//     so every take starts from the same place;
//   - mints Lucía's session into seeds/.state/lucia-l2.json.
//
// The world it adds (fictional people, every address @example.com):
//   Campaigns  «Verano 2027»: Parador La Segunda (Pinamar), Balneario Cariló (Cariló)
//              «Shows en vivo»: Teatro Gran Rex (Buenos Aires)
//   Batches    those three (leads: no product) + «Gorras · Tienda Rosario» (product
//              Gorra La Segunda, so its scanners are customers)
//   Experiences «Trivia del verano», «Cotizá tu seguro»
//   ~40 contacts over the last 3 weeks, today included, each with the scan they came
//   from, most with email consent; 3 partial leads; 8 imported 3 weeks ago
//   («socios-club-2026.xlsx»)
//   Martín Sosa: a visitor with three sessions (scans + consented behavior)
//   Paula Ferreyra: a visitor who declined the banner (scans, no behavior)
//   The workspace's own Microsoft Clarity project id, so the profile links to it.

import { createHash } from "node:crypto";
import { join } from "node:path";
import { stagingRun, STATE_DIR, writeState } from "./lib/staging.mjs";

export const T = "tagexdemo-la-segunda";
export const LUCIA_STATE = join(STATE_DIR, "lucia-l2.json");
const P = "tagexdemo-l2v-";
// Contact and visitor ids look like the app's own (they show in the profile and the URL).
const hid = (k) => "cmxl2v" + createHash("sha256").update("l2v:" + k).digest("hex").slice(0, 19);
const ex = (s) => `${s}@example.com`;
const slug = (s) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z]+/g, ".").replace(/^\.|\.$/g, "");

// The people the import file of the `importar` demo carries: removed on every run
// so the take imports them as new.
export const IMPORT_FILE_PEOPLE = [
  ["Juan Cruz", "juancruz.ledesma"], ["Juan Cruz Pérez", "jcperez"], ["María José Funes", "mariajose.funes"],
  ["Ana Laura Quiroga", "analaura.q"], ["Diego Maradiaga", "dmaradiaga"], ["Rocío Benavídez", "rocio.benavidez"],
  ["Ezequiel Toledo", "eze.toledo"], ["Carolina Bustos", "caro.bustos"], ["Gastón Ibáñez", "gaston.ibanez"],
  ["Lucila Méndez", "lucila.mendez"], ["Federico Arias", "fede.arias"], ["Sofía Belén Ortiz", "sofibelen.ortiz"],
].map(([full, user]) => ({ full, email: ex(user) }));

const EXPERIENCES = [
  { key: "trivia", title: "Trivia del verano", hero: "¿Cuánto sabés de la costa?", cta: "Jugá y ganá una sombrilla" },
  { key: "cotiza", title: "Cotizá tu seguro", hero: "Tu auto, asegurado en minutos", cta: "Dejanos tu email y te cotizamos" },
];
const CAMPAIGNS = [
  { key: "verano", name: "Verano 2027" },
  { key: "shows", name: "Shows en vivo" },
];
const BATCHES = [
  { key: "pinamar", name: "Parador Pinamar · verano", camp: "verano", place: "Parador La Segunda", city: "Pinamar", exp: "trivia" },
  { key: "carilo", name: "Balneario Cariló · verano", camp: "verano", place: "Balneario Cariló", city: "Cariló", exp: "trivia" },
  { key: "granrex", name: "Teatro Gran Rex · shows", camp: "shows", place: "Teatro Gran Rex", city: "Buenos Aires", exp: "cotiza" },
  { key: "gorras", name: "Gorras · Tienda Rosario", camp: null, place: "Tienda La Segunda", city: "Rosario", exp: "cotiza", product: "Gorra La Segunda" },
];

// [first, last, batch, days ago, hour of day (local), email consent, phone]
const LEADS = [
  ["Martín", "Sosa", "pinamar", 2, 17, true, true],
  ["Valeria", "Godoy", "pinamar", 0, 11, true, false],
  ["Ignacio", "Paz", "pinamar", 0, 10, true, true],
  ["Camila", "Ruiz", "pinamar", 0, 9, false, false],
  ["Julieta", "Marín", "pinamar", 1, 18, true, false],
  ["Bautista", "Correa", "pinamar", 1, 16, true, true],
  ["Paula", "Ferreyra", "pinamar", 2, 15, true, false],
  ["Santino", "Luna", "pinamar", 5, 17, true, false],
  ["Milagros", "Acuña", "pinamar", 9, 12, false, false],
  ["Lucas", "Benítez", "carilo", 0, 12, true, true],
  ["Abril", "Sánchez", "carilo", 1, 19, true, false],
  ["Joaquín", "Molina", "carilo", 2, 18, true, false],
  ["Renata", "Vidal", "carilo", 3, 17, false, true],
  ["Tomás", "Aguirre", "carilo", 8, 16, true, false],
  ["Emilia", "Rojas", "carilo", 12, 15, true, false],
  ["Facundo", "Herrera", "granrex", 0, 22, true, false],
  ["Delfina", "Quiroga", "granrex", 1, 23, true, true],
  ["Benjamín", "Torres", "granrex", 1, 22, false, false],
  ["Catalina", "Peralta", "granrex", 6, 21, true, false],
  ["Thiago", "Navarro", "granrex", 6, 22, true, false],
  ["Morena", "Castro", "granrex", 13, 21, true, true],
  ["Agustín", "Ramos", "gorras", 0, 13, true, false],
  ["Pilar", "Giménez", "gorras", 3, 14, true, false],
  ["Franco", "Domínguez", "gorras", 7, 11, true, true],
  ["Victoria", "Suárez", "gorras", 15, 12, false, false],
].map(([first, last, batch, daysAgo, hour, consent, phone], i) => ({
  first, last, batch, daysAgo, hour, consent, i,
  id: hid(`c-${i}`),
  email: ex(`${slug(first)}.${slug(last)}`),
  phone: phone ? `+54911555${String(3100 + i).padStart(4, "0")}` : null,
  visitor: hid(`v-${i}`),
}));
// Typed the email in the autosaved form and left (TAGEX-15).
const PARTIAL = [["Ramiro", "Ponce", "pinamar", 1], ["Josefina", "Lagos", "carilo", 2], ["Lautaro", "Ibarra", "granrex", 4]]
  .map(([first, last, batch, daysAgo], i) => ({ first, last, batch, daysAgo, id: hid(`p-${i}`), email: ex(`${slug(first)}.${slug(last)}`), visitor: hid(`vp-${i}`) }));
// Imported 3 weeks ago from the club's list.
const IMPORTED = [["Hernán", "Vázquez", true], ["Silvina", "Moreno", true], ["Gustavo", "Paredes", false], ["Claudia", "Rivas", true],
  ["Marcelo", "Ojeda", true], ["Natalia", "Prieto", false], ["Ricardo", "Leiva", true], ["Andrea", "Campos", true]]
  .map(([first, last, consent], i) => ({ first, last, consent, id: hid(`i-${i}`), email: ex(`${slug(first)}.${slug(last)}`) }));

const content = (e) => JSON.stringify({
  title: e.title, flow: "Scroll", i18n: { locales: ["es"], defaultLocale: "es" },
  nodes: { title: e.title, pages: [{ id: "page-1", name: "Inicio", entries: [
    { id: "hero", type: "hero-section", title: e.hero, description: "La Segunda Seguros" },
    { id: "form", type: "newsletter", title: e.cta, placeholder: "Tu email", buttonText: "Enviar", afterSubmitAction: "none", askPhone: false, emailRequired: true },
  ] }] },
});

const WIPE = `
const T = P.T;
if (T !== "tagexdemo-la-segunda") throw new Error("refusing: not the La Segunda demo workspace");
const mine = { startsWith: P.prefix };
// Contacts: ours, the QA leftovers and the ones the demos create on camera (all @example.com).
const doomed = await p.contact.findMany({ where: { tenantId: T, OR: [
  { id: mine }, { id: { in: P.contactIds } }, { email: { contains: "qa1207" } }, { email: { in: P.cameraEmails } },
] }, select: { id: true, email: true } });
if (!doomed.every((c) => c.id.startsWith(P.prefix) || P.contactIds.includes(c.id) || (c.email || "").endsWith("@example.com"))) throw new Error("refusing: a non-example contact matched");
const ids = doomed.map((c) => c.id);
await p.consentRecord.deleteMany({ where: { tenantId: T, contactId: { in: ids } } });
await p.visitorContact.deleteMany({ where: { tenantId: T, contactId: { in: ids } } });
await p.visitorEvent.deleteMany({ where: { tenantId: T, OR: [{ contactId: { in: ids } }, { visitorId: { startsWith: "tagexdemo-v-l2v-" } }, { visitorId: { in: P.visitorIds } }] } });
await p.customerBehaviorEvent.deleteMany({ where: { tenantId: T, OR: [{ visitorId: { startsWith: "tagexdemo-v-l2v-" } }, { visitorId: { in: P.visitorIds } }, { contactId: { in: ids } }] } });
await p.tagBatchItem.updateMany({ where: { scanContactId: { in: ids } }, data: { scanContactId: null } });
await p.contact.deleteMany({ where: { tenantId: T, id: { in: ids } } });
await p.contactImport.deleteMany({ where: { tenantId: T, OR: [{ id: mine }, { fileName: { contains: "1207" } }, { fileName: P.cameraFile }, { contacts: { none: {} } }] } });
// Batches: ours and the one made on camera (soft-deleted ones too).
const oldBatches = await p.tagBatch.findMany({ where: { tenantId: T, OR: [{ id: mine }, { name: { startsWith: "Parador Villa Gesell" } }] }, select: { id: true } });
const bids = oldBatches.map((b) => b.id);
await p.visitorEvent.deleteMany({ where: { tenantId: T, tagBatchId: { in: bids } } });
await p.tagBatchItem.deleteMany({ where: { tagBatchId: { in: bids } } });
await p.tagBatch.deleteMany({ where: { tenantId: T, id: { in: bids } } });
await p.campaign.deleteMany({ where: { tenantId: T, OR: [{ id: mine }, { name: { in: P.campaignNames } }] } });
await p.contentNode.deleteMany({ where: { tenantId: T, id: mine } });
await p.visitor.deleteMany({ where: { OR: [{ id: { startsWith: "tagexdemo-v-l2v-" } }, { id: { in: P.visitorIds } }] } });
`;

const BUILD = `
${WIPE}
const lucia = await p.membership.findFirst({ where: { tenantId: T, status: "active" }, orderBy: { rank: "asc" }, select: { userId: true, user: { select: { email: true } } } });
const product = await p.product.findFirst({ where: { tenantId: T, name: "Gorra La Segunda" }, select: { id: true } });
const at = (days, hour, min = 0) => { const d = new Date(Date.now() - days * 86400e3); d.setUTCHours(hour + 3, min, 0, 0); if (d > new Date()) d.setTime(Date.now() - (5 + min) * 60e3); return d; };
const nodes = {};
for (const e of P.experiences) {
  await p.contentNode.create({ data: { id: P.prefix + "n-" + e.key, tenantId: T, title: e.title, content: e.content, published: true } });
  nodes[e.key] = P.prefix + "n-" + e.key;
}
const camps = {};
for (const c of P.campaigns) { await p.campaign.create({ data: { id: P.prefix + "camp-" + c.key, tenantId: T, name: c.name, createdAt: at(25, 12) } }); camps[c.key] = P.prefix + "camp-" + c.key; }
const batches = {};
for (const b of P.batches) {
  const id = P.prefix + "b-" + b.key;
  await p.tagBatch.create({ data: { id, tenantId: T, userId: lucia.userId, name: b.name, amountOfTags: 200, contentNodeId: nodes[b.exp],
    productId: b.product ? product.id : null, campaignId: b.camp ? camps[b.camp] : null, placeName: b.place, placeCity: b.city, tagType: "QR_ONLY", createdAt: at(24, 12) } });
  await p.tagBatchItem.create({ data: { id: id + "-1", tagBatchId: id } });
  batches[b.key] = { id, item: id + "-1", node: nodes[b.exp], city: b.city };
}
// Consent: one tenant-wide policy version, the text of the capture forms.
const text = "Acepto recibir novedades y promociones de La Segunda por email.";
const textHash = crypto.createHash("sha256").update(text).digest("hex");
let policy = await p.consentPolicy.findFirst({ where: { tenantId: T, scope: "", textHash } });
if (!policy) { const last = await p.consentPolicy.findFirst({ where: { tenantId: T, scope: "" }, orderBy: { version: "desc" } });
  policy = await p.consentPolicy.create({ data: { tenantId: T, scope: "", textHash, text, version: (last?.version ?? 0) + 1 } }); }
const MOB = ["mobile", "iOS", "Safari"], AND = ["mobile", "Android", "Chrome"];
const ev = (b, visitorId, contactId, dev, extra) => ({ visitorId, tenantId: T, tagBatchItemId: b.item, tagBatchId: b.id, contentNodeId: b.node, contactId,
  country: "AR", city: b.city, region: "Buenos Aires", deviceType: dev[0], os: dev[1], browser: dev[2], language: "es-AR", isBot: false, ...extra });
let k = 0;
const scanItem = async (b, contactId, when) => p.tagBatchItem.create({ data: { id: b.id + "-s" + (k++), tagBatchId: b.id, scanContactId: contactId, scanDate: when, scanCity: b.city, scanCountry: "AR" } });
for (const c of P.leads) {
  const b = batches[c.batch]; const when = at(c.daysAgo, c.hour, (c.i * 7) % 50); const dev = c.i % 3 ? MOB : AND;
  await p.visitor.create({ data: { id: c.visitor, firstSeenAt: when, lastSeenAt: when, deviceType: dev[0], os: dev[1], browser: dev[2], country: "AR", city: b.city } });
  await p.contact.create({ data: { id: c.id, tenantId: T, name: c.first, lastName: c.last, email: c.email, phone: c.phone, createdAt: when, lastScanDate: when, country: "AR", city: b.city } });
  await p.visitorContact.create({ data: { visitorId: c.visitor, tenantId: T, contactId: c.id, linkedAt: when } });
  await p.visitorEvent.create({ data: ev(b, c.visitor, c.id, dev, { type: "PAGE_VIEW", createdAt: when }) });
  await p.visitorEvent.create({ data: ev(b, c.visitor, c.id, dev, { type: "EMAIL_SUBMITTED", createdAt: new Date(when.getTime() + 70e3), metadata: { email: c.email } }) });
  await scanItem(b, c.id, when);
  if (c.consent) await p.consentRecord.create({ data: { tenantId: T, contactId: c.id, channel: "EMAIL", action: "GRANTED", policyId: policy.id, subject: c.email,
    tagBatchItemId: b.item, tagBatchId: b.id, blockId: "form", visitorId: c.visitor, country: "AR", city: b.city, createdAt: new Date(when.getTime() + 70e3) } });
}
for (const c of P.partial) {
  const b = batches[c.batch]; const when = at(c.daysAgo, 18, 10);
  await p.visitor.create({ data: { id: c.visitor, firstSeenAt: when, lastSeenAt: when, deviceType: "mobile", os: "iOS", browser: "Safari", country: "AR", city: b.city } });
  await p.contact.create({ data: { id: c.id, tenantId: T, name: c.first, lastName: c.last, email: c.email, partialLeadAt: when, createdAt: when, lastScanDate: when, country: "AR", city: b.city } });
  await p.visitorContact.create({ data: { visitorId: c.visitor, tenantId: T, contactId: c.id, linkedAt: when } });
  await p.visitorEvent.create({ data: ev(b, c.visitor, c.id, MOB, { type: "PAGE_VIEW", createdAt: when }) });
}
const imp = await p.contactImport.create({ data: { id: P.prefix + "import", tenantId: T, createdById: lucia.userId, fileName: "socios-club-2026.xlsx", format: "xlsx",
  duplicateMode: "skip", mapping: {}, rowCount: P.imported.length, createdCount: P.imported.length, consentCount: P.imported.filter((c) => c.consent).length, createdAt: at(21, 15) } });
for (const c of P.imported) {
  await p.contact.create({ data: { id: c.id, tenantId: T, name: c.first, lastName: c.last, email: c.email, importId: imp.id, createdAt: at(21, 15) } });
  if (c.consent) await p.consentRecord.create({ data: { tenantId: T, contactId: c.id, channel: "EMAIL", action: "GRANTED", policyId: policy.id, subject: c.email, contactImportId: imp.id, recordedById: lucia.userId, createdAt: at(21, 15) } });
}
// Martín Sosa (lead 0): three sessions, behavior recorded after he accepted the banner.
const martin = P.leads[0]; const pin = batches.pinamar, car = batches.carilo, rex = batches.granrex;
const beh = async (b, when, eventName, extra = {}) => p.customerBehaviorEvent.create({ data: { tenantId: T, visitorId: martin.visitor, contactId: martin.id, sessionId: extra.sid,
  tagBatchItemId: b.item, tagBatchId: b.id, contentNodeId: b.node, eventName, path: "/experience/" + b.item, deviceType: "mobile", os: "Android", browser: "Chrome",
  country: "AR", city: b.city, language: "es-AR", viewportW: 390, viewportH: 844, consented: true, createdAt: when,
  scrollDepth: extra.scroll ?? null, durationMs: extra.dur ?? null, props: extra.props ?? undefined } });
const plus = (d, s) => new Date(d.getTime() + s * 1000);
const sessions = [
  { b: pin, start: at(2, 17, 0), sid: "s-pin", lead: true, clicks: 4, scroll: 100, dur: 312, rage: 0 },
  { b: car, start: at(1, 18, 30), sid: "s-car", lead: false, clicks: 6, scroll: 85, dur: 248, rage: 2 },
  { b: rex, start: at(0, 0, 40), sid: "s-rex", lead: false, clicks: 3, scroll: 70, dur: 141, rage: 0, formAbandon: true },
];
await p.visitor.update({ where: { id: martin.visitor }, data: { firstSeenAt: sessions[0].start, lastSeenAt: plus(sessions[2].start, sessions[2].dur), deviceType: "mobile", os: "Android", browser: "Chrome" } });
await p.visitorEvent.deleteMany({ where: { visitorId: martin.visitor } });
for (const s of sessions) {
  await p.visitorEvent.create({ data: ev(s.b, martin.visitor, martin.id, AND, { type: "PAGE_VIEW", createdAt: s.start, metadata: s.b === pin ? { utm: { source: "qr", medium: "parador", campaign: "verano-2027" } } : undefined }) });
  if (s.lead) await p.visitorEvent.create({ data: ev(s.b, martin.visitor, martin.id, AND, { type: "EMAIL_SUBMITTED", createdAt: plus(s.start, 95), metadata: { email: martin.email } }) });
  if (s.b !== pin) await scanItem(s.b, martin.id, s.start);
  await beh(s.b, plus(s.start, 2), "pageview", { sid: s.sid, props: { utm: null } });
  for (let i = 0; i < s.clicks; i++) await beh(s.b, plus(s.start, 15 + i * 20), "click", { sid: s.sid });
  for (let i = 0; i < s.rage; i++) await beh(s.b, plus(s.start, 140 + i * 3), "rage_click", { sid: s.sid });
  if (s.formAbandon) await beh(s.b, plus(s.start, s.dur - 20), "form_abandon", { sid: s.sid });
  await beh(s.b, plus(s.start, s.dur), "page_exit", { sid: s.sid, scroll: s.scroll, dur: s.dur * 1000, props: { engagedMs: Math.round(s.dur * 780), maxScroll: s.scroll } });
}
await p.contact.update({ where: { id: martin.id }, data: { lastScanDate: sessions[2].start, createdAt: plus(sessions[0].start, 95) } });
// Paula Ferreyra (lead 6) came back twice without accepting the banner: scans only.
const paula = P.leads[6];
for (const [b, d, h] of [[car, 1, 13], [rex, 0, 0]]) { const w = at(d, h, 20); await p.visitorEvent.create({ data: ev(b, paula.visitor, paula.id, MOB, { type: "PAGE_VIEW", createdAt: w }) }); await scanItem(b, paula.id, w); }
// The workspace's own Clarity project, so the profile links to its recordings.
const ten = await p.tenant.findUnique({ where: { id: T }, select: { analyticsPixels: true } });
const px = (Array.isArray(ten.analyticsPixels) ? ten.analyticsPixels : []).filter((x) => x && x.provider !== "clarity");
await p.tenant.update({ where: { id: T }, data: { analyticsPixels: [...px, { provider: "clarity", id: P.clarity, enabled: true }] } });
const { SignJWT } = await import("jose");
const s = await p.session.create({ data: { userId: lucia.userId, userAgent: "Demo recording (demofed)", ip: null, expiresAt: new Date(Date.now() + 4 * 3600e3) } });
const token = await new SignJWT({ userId: lucia.userId, tenantId: T, email: lucia.user.email, sid: s.id, typ: "session" })
  .setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime("4h").sign(new TextEncoder().encode(process.env.JWT_SECRET));
out({ token, martin: martin.visitor, paula: paula.visitor, camps, batches: Object.fromEntries(Object.entries(batches).map(([k, v]) => [k, v.id])) });
`;

export function params() {
  return {
    T,
    prefix: P,
    cameraEmails: IMPORT_FILE_PEOPLE.map((x) => x.email),
    cameraFile: "planilla-stand-verano.xlsx",
    campaignNames: CAMPAIGNS.map((c) => c.name),
    contactIds: [...LEADS, ...PARTIAL, ...IMPORTED].map((c) => c.id),
    visitorIds: [...LEADS, ...PARTIAL].map((c) => c.visitor),
  };
}

export function buildWorld() {
  const res = stagingRun(BUILD, {
    ...params(),
    experiences: EXPERIENCES.map((e) => ({ ...e, content: content(e) })),
    campaigns: CAMPAIGNS, batches: BATCHES, leads: LEADS, partial: PARTIAL, imported: IMPORTED,
    clarity: "l2seg7k3pd",
  });
  writeState(LUCIA_STATE, [{ name: "tagex_token", value: res.token, expires: Math.floor(Date.now() / 1000) + 4 * 3600 }]);
  const { token, ...rest } = res;
  return rest;
}

const isMain = process.argv[1] && import.meta.url.endsWith(process.argv[1].split("/").pop());
if (isMain) {
  try {
    if (process.argv.includes("--cleanup")) {
      stagingRun(`${WIPE}\nout({ ok: true });`, params());
      console.log("✓ la-segunda: demo rows removed");
    } else {
      const r = buildWorld();
      console.log(`✓ la-segunda: ${LEADS.length} leads, ${PARTIAL.length} parciales, ${IMPORTED.length} importados, campañas y lotes listos · ${JSON.stringify(r)}`);
    }
  } catch (e) {
    console.error(`✖ seed la-segunda: ${e.message}`);
    process.exit(1);
  }
}
