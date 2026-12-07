// Seed of the `correo` demo (TAGEX-33). Idempotent, STAGING ONLY.
//
//   node demos/tagex/seeds/correo.mjs            rebuilds the world from scratch
//   node demos/tagex/seeds/correo.mjs --cleanup  removes it (and its sessions)
//
// The world (fictional, every address a `+test` alias of the team mailbox):
//
//   Heladería Polo Sur     (tenant tagexdemo-polo-sur, no domain of its own)
//     Valeria Ortiz        Admin, the protagonist (session minted here)
//     "Promo de verano"    a published experience with a capture form, served by
//                          the QR on the shop's counter (`tagexdemo-polo-sur-mostrador-1`)
//     12 customers
//     its brand "Heladería Polo Sur" with an email profile (no address of its own)
//     "Bienvenida de verano"  a campaign that already sent 500 mails TODAY from the
//                          shared domain: 500 email_send rows (status sent, today,
//                          viaSharedDomain) under one finished enrollment. They are
//                          records only, nothing is mailed; they put the workspace at
//                          the shared domain's daily cap. The campaign is paused.
//
// Everything hangs from the tenant and is deleted with it on every run.

import { join } from "node:path";
import { base, setVar, stagingRun, STATE_DIR, writeState } from "./lib/staging.mjs";

const mail = (who) => `federicofiorottowork+tagexdemo-${who}+test@gmail.com`;
const slugify = (s) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z]+/g, "-");
const TENANT = { id: "tagexdemo-polo-sur", name: "Heladería Polo Sur" };
const ADMIN = { who: "valeria", first: "Valeria", last: "Ortiz" };
const MODULES_FROM = "e2e-tenant";
const NODE = "tagexdemo-polo-sur-promo";
const BATCH = "tagexdemo-polo-sur-mostrador";
const ITEM = `${BATCH}-1`;
export const ADMIN_STATE = join(STATE_DIR, "valeria.json");

const CUSTOMERS = ["Pilar", "Franco", "Delfina", "Ramiro", "Olivia", "Benjamín", "Catalina", "Thiago", "Josefina", "Lautaro", "Victoria", "Felipe"]
  .map((name, i) => ({ name, daysAgo: 1 + i * 2, email: mail(`p-${slugify(name)}`) }));

const CONTENT = {
  title: "Promo de verano", flow: "Scroll", i18n: { locales: ["es"], defaultLocale: "es" },
  nodes: { title: "Promo de verano", pages: [{ id: "page-1", name: "Inicio", entries: [
    { id: "polo-hero", type: "hero-section", title: "Heladería Polo Sur", description: "Dejanos tu email y te mandamos un 2x1 para la próxima." },
    { id: "polo-club", type: "newsletter", title: "Tu 2x1 de verano", subtitle: "Te lo mandamos por mail.", placeholder: "Tu email", buttonText: "Quiero mi 2x1", afterSubmitAction: "none", askPhone: false, emailRequired: true },
  ] }] },
};

const WIPE = `
const ok = (e) => /^federicofiorottowork\\+tagexdemo-[a-z-]+\\+test@gmail\\.com$/.test(e);
if (!P.emails.every(ok) || !P.tenant.startsWith("tagexdemo-")) throw new Error("refusing: not a demo identity");
await p.tenant.deleteMany({ where: { id: P.tenant } });
await p.user.deleteMany({ where: { email: { in: P.emails } } });
`;

const BUILD = `
${WIPE}
const src = await p.tenant.findUnique({ where: { id: P.modulesFrom }, select: { presetId: true, presetVersion: true, planSlug: true } });
const mods = await p.tenantModule.findMany({ where: { tenantId: P.modulesFrom }, select: { module: true, enabled: true } });
const role = await p.role.findFirst({ where: { tenantId: null, slug: "admin-role" }, select: { id: true, rank: true } });
const T = P.tenant;
// emailSenderLocalPart: the fixed address on the shared domain (polosur-demo@…), set
// here so the screen does not show the tenant id.
await p.tenant.create({ data: { id: T, name: P.tenantName, slug: T, emailSenderLocalPart: "polosur-demo", planSlug: src.planSlug, presetId: src.presetId, presetVersion: src.presetVersion } });
await p.tenantModule.createMany({ data: mods.map((m) => ({ ...m, tenantId: T, reason: "tagex demo seed" })) });
await copyCategories(P.modulesFrom, T);
const a = P.admin;
const user = await p.user.create({ data: { fullName: a.first + " " + a.last, firstName: a.first, lastName: a.last, email: a.email,
  hashedPassword: "demo-no-login-" + crypto.randomBytes(24).toString("hex"), emailConfirmed: true, rank: role.rank, tenantId: T } });
await p.userRole.create({ data: { userId: user.id, roleId: role.id } });
await p.membership.create({ data: { userId: user.id, tenantId: T, rank: role.rank, roles: { create: [{ roleId: role.id }] } } });
await p.contentNode.create({ data: { id: P.node, tenantId: T, title: P.content.title, content: JSON.stringify(P.content), published: true } });
await p.tagBatch.create({ data: { id: P.batch, tenantId: T, userId: user.id, name: "QR del mostrador", amountOfTags: 1, contentNodeId: P.node } });
await p.tagBatchItem.create({ data: { id: P.item, tagBatchId: P.batch } });
for (const c of P.customers) {
  const when = new Date(Date.now() - c.daysAgo * 86400e3);
  await p.contact.create({ data: { tenantId: T, name: c.name, email: c.email, createdAt: when, lastScanDate: when, country: "AR", city: "Rosario" } });
}
const brand = await p.brandTemplate.create({ data: { name: P.tenantName, design: {}, isDefault: true, tenantId: T, createdById: user.id } });
await p.emailBrandProfile.create({ data: { tenantId: T, brandTemplateId: brand.id, fromName: P.tenantName, replyTo: P.admin.email, legalName: P.tenantName + " S.R.L.", legalAddress: "Bv. Oroño 1200, Rosario" } });
const first = await p.contact.findFirst({ where: { tenantId: T }, orderBy: { createdAt: "asc" } });
const camp = await p.emailCampaign.create({ data: { name: "Bienvenida de verano", status: "paused", tenantId: T, brandTemplateId: brand.id, contentNodeId: P.node } });
const enr = await p.emailEnrollment.create({ data: { tenantId: T, campaignId: camp.id, contactId: first.id, status: "completed", completedAt: new Date(), endReason: "demo seed" } });
const dayStart = new Date(); dayStart.setUTCHours(0, 0, 0, 0);
const span = Math.max(60e3, Date.now() - dayStart.getTime() - 60e3);
await p.emailSend.createMany({ data: Array.from({ length: 500 }, (_, i) => ({ tenantId: T, campaignId: camp.id, enrollmentId: enr.id, nodeId: "seed-" + i,
  subject: "Tu 2x1 de verano", status: "sent", viaSharedDomain: true, sentAt: new Date(dayStart.getTime() + 30e3 + Math.floor((span * i) / 500)) })) });
const { SignJWT } = await import("jose");
const s = await p.session.create({ data: { userId: user.id, userAgent: "Demo recording (demofed)", ip: null, expiresAt: new Date(Date.now() + 3 * 3600e3) } });
const token = await new SignJWT({ userId: user.id, tenantId: T, email: a.email, sid: s.id, typ: "session" })
  .setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime("3h").sign(new TextEncoder().encode(process.env.JWT_SECRET));
out({ token });
`;

async function main() {
  const params = { emails: [mail(ADMIN.who), ...CUSTOMERS.map((c) => c.email)], tenant: TENANT.id };
  if (process.argv.includes("--cleanup")) {
    stagingRun(`${WIPE}\nout({ ok: true });`, params);
    console.log("✓ correo: Heladería Polo Sur and its people removed (their sessions with them)");
    return;
  }
  const res = stagingRun(BUILD, {
    ...params, tenantName: TENANT.name, modulesFrom: MODULES_FROM, admin: { ...ADMIN, email: mail(ADMIN.who) },
    content: CONTENT, node: NODE, batch: BATCH, item: ITEM, customers: CUSTOMERS,
  });
  writeState(ADMIN_STATE, [{ name: "tagex_token", value: res.token, expires: Math.floor(Date.now() / 1000) + 3 * 3600 }]);
  setVar("POLO_TAG", `${base.origin}/experience/${ITEM}`);
  // Typed on camera with a typo in the domain (gmial); never submitted.
  setVar("PILAR_TYPO", "federicofiorottowork+tagexdemo-pilar+test@gmial.com");
  console.log(`✓ correo: ${TENANT.name} (Valeria, la promo con su QR y ${CUSTOMERS.length} clientes) listo`);
}

main().catch((e) => {
  console.error(`✖ seed correo: ${e.message}`);
  process.exit(1);
});
