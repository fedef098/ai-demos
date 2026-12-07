// Seed of the `autoguardado` demo (TAGEX-15). Idempotent, STAGING ONLY.
//
//   node demos/tagex/seeds/autoguardado.mjs            rebuilds the world from scratch
//   node demos/tagex/seeds/autoguardado.mjs --cleanup  removes it (and its sessions)
//
// The world (fictional, every address a `+test` alias of the team mailbox):
//
//   Bodega Los Cerros     (tenant tagexdemo-bodega-cerros)
//     Sofía Ríos          Admin, the protagonist (session minted here)
//     "Feria de Vinos"    a published experience with a capture form (newsletter
//                         block), autosave OFF, served by the tag of the stand
//                         (`tagexdemo-cerros-stand-1`, a QR on the counter)
//     8 customers         who left their email at earlier tastings, so the list
//                         is not empty
//   Ana                   the visitor; nothing of hers exists. She types her
//                         email on camera and leaves without pressing the button.
//
// Everything is deleted and recreated on every run (the tenant cascades its
// experiences, tags, customers, visitors and sessions).

import { join } from "node:path";
import { base, setVar, stagingRun, STATE_DIR, writeState } from "./lib/staging.mjs";

const mail = (who) => `federicofiorottowork+tagexdemo-${who}+test@gmail.com`;
const TENANT = { id: "tagexdemo-bodega-cerros", name: "Bodega Los Cerros" };
const NODE = "tagexdemo-cerros-feria";
const BATCH = "tagexdemo-cerros-stand";
const ITEM = "tagexdemo-cerros-stand-1";
const MODULES_FROM = "e2e-tenant";
const ADMIN = { who: "sofia", first: "Sofía", last: "Ríos" };
const VISITOR = "ana";

export const ADMIN_STATE = join(STATE_DIR, "sofia.json");

const CUSTOMERS = [
  ["Martín", "Quiroga", 3], ["Paula", "Ferreyra", 5], ["Ignacio", "Sosa", 8], ["Camila", "Videla", 11],
  ["Rodrigo", "Ponce", 15], ["Julieta", "Lucero", 20], ["Facundo", "Ortiz", 26], ["Valeria", "Correa", 33],
].map(([name, lastName, daysAgo]) => ({ name, lastName, daysAgo, email: mail(`c-${name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")}`) }));

// The editor reads the experience's name from nodes.title; without it, its first
// save renames the page "Default experience".
const CONTENT = {
  title: "Feria de Vinos",
  flow: "Scroll",
  i18n: { locales: ["es"], defaultLocale: "es" },
  nodes: {
    title: "Feria de Vinos",
    description: "El stand de la bodega en la Feria de Vinos de Mendoza",
    pages: [{
      id: "page-1",
      name: "Inicio",
      entries: [
        { id: "cerros-hero", type: "hero-section", title: "Bodega Los Cerros", description: "Gracias por pasar por nuestro stand en la Feria de Vinos.", badge: "Feria de Vinos 2026", showBadge: true },
        {
          id: "cerros-club",
          type: "newsletter",
          title: "Sumate al club de la bodega",
          description: "Te avisamos de las catas y los lanzamientos.",
          placeholder: "Tu email",
          buttonText: "Quiero sumarme",
          afterSubmitAction: "none",
          askPhone: false,
          emailRequired: true,
        },
      ],
    }],
  },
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
const content = JSON.stringify(P.content);
await p.contentNode.create({ data: { id: P.node, tenantId: P.tenant, title: P.content.title, content, published: true } });
await p.tagBatch.create({ data: { id: P.batch, tenantId: P.tenant, userId: user.id, name: "Stand Feria de Vinos", amountOfTags: 1, contentNodeId: P.node } });
await p.tagBatchItem.create({ data: { id: P.item, tagBatchId: P.batch } });
for (const c of P.customers) {
  const when = new Date(Date.now() - c.daysAgo * 86400e3);
  await p.contact.create({ data: { tenantId: P.tenant, name: c.name, lastName: c.lastName, email: c.email, createdAt: when, lastScanDate: when, country: "AR", city: "Mendoza" } });
}
const { SignJWT } = await import("jose");
const s = await p.session.create({ data: { userId: user.id, userAgent: "Demo recording (demofed)", ip: null, expiresAt: new Date(Date.now() + 3 * 3600e3) } });
const token = await new SignJWT({ userId: user.id, tenantId: P.tenant, email: a.email, sid: s.id, typ: "session" })
  .setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime("3h").sign(new TextEncoder().encode(process.env.JWT_SECRET));
out({ token });
`;

async function main() {
  const params = { emails: [mail(ADMIN.who), mail(VISITOR), ...CUSTOMERS.map((c) => c.email)], tenant: TENANT.id };
  if (process.argv.includes("--cleanup")) {
    stagingRun(`${WIPE}\nout({ ok: true });`, params);
    console.log("✓ autoguardado: Bodega Los Cerros and its people removed (their sessions with them)");
    return;
  }
  const res = stagingRun(BUILD, {
    ...params,
    tenantName: TENANT.name,
    modulesFrom: MODULES_FROM,
    admin: { ...ADMIN, email: mail(ADMIN.who) },
    content: CONTENT,
    node: NODE,
    batch: BATCH,
    item: ITEM,
    customers: CUSTOMERS,
  });
  writeState(ADMIN_STATE, [{ name: "tagex_token", value: res.token, expires: Math.floor(Date.now() / 1000) + 3 * 3600 }]);
  setVar("FERIA_EDITOR", `/experiences/editor/${NODE}`);
  // Absolute: the phone opens it in its own context, which has no base URL.
  setVar("FERIA_TAG", `${base.origin}/experience/${ITEM}`);
  setVar("ANA_EMAIL", mail(VISITOR));
  console.log(`✓ autoguardado: ${TENANT.name} (Sofía, la experiencia de la feria con su QR y 8 clientes) listo`);
}

main().catch((e) => {
  console.error(`✖ seed autoguardado: ${e.message}`);
  process.exit(1);
});
