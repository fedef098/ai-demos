// Seed of the `productos-digitales` demo (TAGEX-8). Idempotent, preview by default, staging with DEMO_TARGET=staging
// (TAGEX-8 is not on staging yet; see ../README.md).
//
//   node demos/tagex/seeds/productos-digitales.mjs            rebuilds the world from scratch
//   node demos/tagex/seeds/productos-digitales.mjs --cleanup  removes it (and its sessions)
//
// The world (fictional, every address a `+test` alias of the team mailbox):
//
//   La Segunda (demo)        (tenant tagexdemo-la-segunda)
//     Lucía Benítez          Admin (marketing), the protagonist (session minted here)
//     Remera / Gorra         two physical products, so the catalog mixes both types
//     L2ARENA20              a shared coupon, 20% off
//     Descuento L2 Arena     the digital product: delivered as that coupon, cap 500,
//                            11 units already claimed by 11 people at the show, so
//                            the visitor's is "Unidad #0012 de 500"
//     L2 Arena · Show        a published experience with the digital-product block,
//                            served by the QR on the screen (`tagexdemo-l2-pantalla-1`)
//   Martina                  the visitor; nothing of hers exists. She claims on camera.
//
// The 11 prior units are written the way `claimDigitalUnit` writes them (contact,
// coupon issuance, unit with its serial, `issued` + `claimed` events, the
// product's sequence at 11). They are not claimed over HTTP because the public
// claim route allows 10 claims per IP every 10 minutes, and the demo's own two
// claims would then be refused.
//
// Everything is deleted and recreated on every run (the tenant cascades its
// products, units, coupons, experiences, tags, contacts and sessions).

import { join } from "node:path";
// DEMO_TARGET=staging runs the same seed inside staging's `app` service instead
// of the preview pod (same Prisma body, different transport).
const lib = process.env.DEMO_TARGET === "staging"
  ? await import("./lib/staging.mjs")
  : await import("./lib/preview.mjs");
const { base, setVar, STATE_DIR, writeState } = lib;
const previewRun = lib.previewRun ?? lib.stagingRun;

const mail = (who) => `federicofiorottowork+tagexdemo-${who}+test@gmail.com`;
const TENANT = { id: "tagexdemo-la-segunda", name: "La Segunda (demo)" };
const NODE = "tagexdemo-l2-arena-show";
const BATCH = "tagexdemo-l2-pantalla";
const ITEM = "tagexdemo-l2-pantalla-1";
const BLOCK = "l2-descuento";
const MODULES_FROM = "default-tenant";
const ADMIN = { who: "lucia-l2", first: "Lucía", last: "Benítez" };
const VISITOR = "martina-l2";
const PRIOR_UNITS = 11;
const MAX_UNITS = 500;

export const ADMIN_STATE = join(STATE_DIR, "lucia.json");

const PRIOR = [
  ["Sofía", "Acosta"], ["Juan", "Pereyra"], ["Camila", "Romero"], ["Matías", "Giménez"],
  ["Florencia", "Medina"], ["Nicolás", "Herrera"], ["Agustina", "Ríos"], ["Lautaro", "Domínguez"],
  ["Valentina", "Suárez"], ["Tomás", "Castro"], ["Micaela", "Vera"],
].slice(0, PRIOR_UNITS).map(([name, lastName], i) => ({
  name, lastName, minutesAgo: 95 - i * 8,
  email: mail(`l2-${name.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")}`),
}));

const CONTENT = {
  title: "L2 Arena · Show",
  flow: "Scroll",
  i18n: { locales: ["es"], defaultLocale: "es" },
  nodes: {
    title: "L2 Arena · Show",
    description: "La activación de La Segunda en el show de L2 Arena",
    pages: [{
      id: "page-1",
      name: "Inicio",
      entries: [
        { id: "l2-hero", type: "hero-section", title: "La Segunda en L2 Arena", description: "Gracias por venir al show. Esta noche hay un regalo para vos.", badge: "En vivo", showBadge: true },
        {
          id: BLOCK,
          type: "digital-product",
          title: "20% de descuento en tu próximo seguro",
          subtitle: "Dejá tu email y llevate el tuyo.",
          productId: "__PRODUCT__",
          buttonText: "Lo quiero",
          emailPlaceholder: "tu@email.com",
          successTitle: "¡Es tuyo!",
          showUnitNumber: true,
          requireConsent: false,
          consentText: "",
        },
      ],
    }],
  },
};

const WIPE = `
const ok = (e) => /^federicofiorottowork\\+tagexdemo-[a-z0-9-]+\\+test@gmail\\.com$/.test(e);
if (!P.emails.every(ok) || !P.tenant.startsWith("tagexdemo-")) throw new Error("refusing: not a demo identity");
await p.tenant.deleteMany({ where: { id: P.tenant } });
await p.user.deleteMany({ where: { email: { in: P.emails } } });
`;

const BUILD = `
${WIPE}
const src = await p.tenant.findUnique({ where: { id: P.modulesFrom }, select: { presetId: true, presetVersion: true, planSlug: true } });
const mods = await p.tenantModule.findMany({ where: { tenantId: P.modulesFrom }, select: { module: true, enabled: true } });
const role = await p.role.findFirst({ where: { tenantId: null, slug: "admin-role" }, select: { id: true, rank: true } });
await p.tenant.create({ data: { id: P.tenant, name: P.tenantName, slug: P.tenant, planSlug: src.planSlug, presetId: src.presetId, presetVersion: src.presetVersion } });
await p.tenantModule.createMany({ data: mods.map((m) => ({ ...m, tenantId: P.tenant, reason: "tagex demo seed" })) });
await copyCategories(P.modulesFrom, P.tenant);
const a = P.admin;
const user = await p.user.create({ data: {
  fullName: a.first + " " + a.last, firstName: a.first, lastName: a.last, email: a.email,
  hashedPassword: "demo-no-login-" + crypto.randomBytes(24).toString("hex"),
  emailConfirmed: true, rank: role.rank, tenantId: P.tenant, createdAt: new Date(Date.now() - 400 * 86400e3),
} });
await p.userRole.create({ data: { userId: user.id, roleId: role.id } });
await p.membership.create({ data: { userId: user.id, tenantId: P.tenant, rank: role.rank, roles: { create: [{ roleId: role.id }] } } });

const day = (n) => new Date(Date.now() - n * 86400e3);
await p.product.create({ data: { tenantId: P.tenant, name: "Remera L2 Arena", description: "Remera oficial del show", sku: "L2-REM-001", type: "physical", currentPrice: 18000, currency: "ARS", currentStock: 240, createdAt: day(20) } });
await p.product.create({ data: { tenantId: P.tenant, name: "Gorra La Segunda", description: "Gorra bordada", sku: "L2-GOR-001", type: "physical", currentPrice: 12000, currency: "ARS", currentStock: 120, createdAt: day(18) } });
const coupon = await p.coupon.create({ data: { tenantId: P.tenant, code: "L2ARENA20", description: "20% de descuento en tu próximo seguro", codeMode: "SHARED", discountType: "PERCENTAGE", discountValue: 20, currentRedemptions: P.prior.length, createdAt: day(3) } });
const product = await p.product.create({ data: { tenantId: P.tenant, name: "Descuento L2 Arena", description: "20% para quienes vinieron al show", type: "digital", currentPrice: 0, currency: "ARS", currentStock: 0, createdAt: day(2) } });
await p.digitalProductSettings.create({ data: { productId: product.id, tenantId: P.tenant, deliveryMethod: "coupon", couponId: coupon.id, maxUnits: P.maxUnits, unitsPerPerson: 1, unitsIssued: P.prior.length } });

const content = P.content;
content.nodes.pages[0].entries.find((e) => e.id === P.block).productId = product.id;
await p.contentNode.create({ data: { id: P.node, tenantId: P.tenant, title: content.title, content: JSON.stringify(content), published: true } });
// No tag batch: Lucía creates the experience's own QR on camera (TAGEX-8). The
// earlier units get attached to that QR by the watcher below once it exists.

let serial = 0;
for (const c of P.prior) {
  serial += 1;
  const when = new Date(Date.now() - c.minutesAgo * 60e3);
  const contact = await p.contact.create({ data: { tenantId: P.tenant, name: c.name, lastName: c.lastName, email: c.email, createdAt: when, lastScanDate: when, country: "AR", city: "Buenos Aires" } });
  const iss = await p.couponIssuance.create({ data: { couponId: coupon.id, tenantId: P.tenant, email: c.email, issuedAt: when, createdAt: when } });
  const unit = await p.digitalUnit.create({ data: {
    publicId: crypto.randomBytes(16).toString("base64url"), tenantId: P.tenant, productId: product.id, serial,
    deliveryMethod: "coupon", contactId: contact.id, ownerEmail: c.email, tagBatchItemId: null, contentNodeId: P.node,
    blockId: P.block, claimedAt: when, createdAt: when, couponIssuanceId: iss.id,
  } });
  await p.digitalUnitEvent.createMany({ data: [
    { tenantId: P.tenant, unitId: unit.id, type: "issued", actor: "visitor", createdAt: when },
    { tenantId: P.tenant, unitId: unit.id, type: "claimed", toContactId: contact.id, toEmail: c.email, actor: "visitor", createdAt: when },
  ] });
}

const { SignJWT } = require("jose");
const s = await p.session.create({ data: { userId: user.id, userAgent: "Demo recording (demofed)", ip: null, expiresAt: new Date(Date.now() + 3 * 3600e3) } });
const token = await new SignJWT({ userId: user.id, tenantId: P.tenant, email: a.email, sid: s.id, typ: "session" })
  .setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime("3h").sign(new TextEncoder().encode(process.env.JWT_SECRET));
out({ token });
`;

// The QR is created on camera, so its URL does not exist when the seed runs. A
// detached copy of this script waits for it (up to 10 min), attaches the earlier
// units to that tag (they were claimed from the same screen) and hands the phone
// its URL through DEMO_VARS; the recorder waits for a late variable.
const WATCH = `
const b = await p.tagBatch.findFirst({ where: { tenantId: P.tenant, contentNodeId: P.node, experienceQr: true, deletedAt: null }, select: { id: true, items: { select: { id: true }, take: 1 } } });
if (!b || !b.items.length) { out({ ready: false }); return; }
await p.digitalUnit.updateMany({ where: { tenantId: P.tenant, contentNodeId: P.node, tagBatchItemId: null, serial: { lte: P.priorCount } }, data: { tagBatchItemId: b.items[0].id } });
out({ ready: true, batch: b.id, item: b.items[0].id });
`;

async function watchQr() {
  const params = { tenant: TENANT.id, node: NODE, priorCount: PRIOR_UNITS };
  const deadline = Date.now() + 10 * 60e3;
  while (Date.now() < deadline) {
    let r = null;
    try { r = previewRun(WATCH, params); } catch { r = null; }
    if (r?.ready) {
      setVar("L2_TAG", `${base.origin}/experience/${r.item}?inApp=1`);
      setVar("L2_QR_BATCH", r.batch);
      return;
    }
    await new Promise((res) => setTimeout(res, 1500));
  }
}

async function main() {
  if (process.argv.includes("--watch-qr")) return watchQr();
  const params = { emails: [mail(ADMIN.who), mail(VISITOR), ...PRIOR.map((c) => c.email)], tenant: TENANT.id };
  if (process.argv.includes("--cleanup")) {
    previewRun(`${WIPE}\nout({ ok: true });`, params);
    console.log("✓ productos-digitales: La Segunda (demo) and its people removed from the preview (their sessions with them)");
    return;
  }
  const res = previewRun(BUILD, {
    ...params,
    tenantName: TENANT.name,
    modulesFrom: MODULES_FROM,
    admin: { ...ADMIN, email: mail(ADMIN.who) },
    content: CONTENT,
    node: NODE,
    batch: BATCH,
    item: ITEM,
    block: BLOCK,
    prior: PRIOR,
    maxUnits: MAX_UNITS,
  });
  // The products page opens in grid view unless the browser remembers "list";
  // the units column only exists in the list.
  writeState(ADMIN_STATE,
    [{ name: "tagex_token", value: res.token, expires: Math.floor(Date.now() / 1000) + 3 * 3600 }],
    [{ name: "tagex:view:/products", value: "list" }]);
  // Absolute: the phone opens it in its own context, which has no base URL.
  // `?inApp=1` keeps the "Abrir en la app de Tagex" prompt off camera: it is the
  // app's own signal that the page is already inside the app, and the only thing
  // it changes on the public page is that prompt (OpenInAppInterstitial).
  // L2_TAG / L2_QR_BATCH come from the watcher, once Lucía has created the QR.
  const { spawn } = await import("node:child_process");
  const { fileURLToPath } = await import("node:url");
  spawn(process.execPath, [fileURLToPath(import.meta.url), "--watch-qr"], { detached: true, stdio: "ignore", env: process.env }).unref();
  setVar("MARTINA_EMAIL", mail(VISITOR));
  console.log(`✓ productos-digitales: ${TENANT.name} (Lucía, 2 físicos, «Descuento L2 Arena» con ${PRIOR_UNITS} de ${MAX_UNITS} entregadas, la experiencia del show, todavía sin QR) listo en el preview`);
}

main().catch((e) => {
  console.error(`✖ seed productos-digitales: ${e.message}`);
  process.exit(1);
});
