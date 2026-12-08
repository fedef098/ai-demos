// Seed of the `audiencia` demo: the shared La Segunda world plus ONE draft email
// campaign, "Seguimiento de cotizaciones" (trigger: registration on Cotizá tu
// seguro), with its audience reset to nobody narrowed. STAGING ONLY. Nothing is
// published or sent: the campaign stays a draft, and the take never presses Publish.
import { readFileSync } from "node:fs";
import { buildWorld, LUCIA_STATE } from "./la-segunda.mjs";
import { stagingRun, base } from "./lib/staging.mjs";

const NAME = "Seguimiento de cotizaciones";
try {
  buildWorld();
  // Other drafts this world grew while preparing the demos go away (ours, by name).
  const r = stagingRun(`
    const T = "tagexdemo-la-segunda";
    const { Prisma } = require("@prisma/client");
    await p.emailCampaign.updateMany({ where: { tenantId: T, deletedAt: null, status: "draft", name: { in: ["Bienvenida verano 2027"] } }, data: { deletedAt: new Date() } });
    const keep = await p.emailCampaign.findMany({ where: { tenantId: T, deletedAt: null, name: P.name }, orderBy: { createdAt: "asc" }, select: { id: true, status: true } });
    if (keep.some((c) => c.status !== "draft")) throw new Error("a non-draft campaign carries the demo's name");
    for (const c of keep.slice(1)) await p.emailCampaign.update({ where: { id: c.id }, data: { deletedAt: new Date() } });
    if (keep[0]) await p.emailCampaign.update({ where: { id: keep[0].id }, data: { segmentFilter: Prisma.DbNull, productId: null } });
    // Two customers of the cap (Rosario) also went to a show at the Gran Rex and scanned
    // its QR there: the audience can narrow customers -> customers who were at the Gran Rex.
    // Older than their cap scan, so lastScanDate does not move. The items hang off the
    // seed's own batch, so the next buildWorld wipes them with it.
    const b = await p.tagBatch.findFirst({ where: { tenantId: T, id: "tagexdemo-l2v-b-granrex" }, select: { id: true, contentNodeId: true } });
    for (const [email, days] of [["agustin.ramos@example.com", 4], ["pilar.gimenez@example.com", 5]]) {
      const c = await p.contact.findFirst({ where: { tenantId: T, email }, select: { id: true } });
      if (!c) throw new Error("missing demo contact " + email);
      const when = new Date(Date.now() - days * 86400e3); when.setUTCHours(1, 30, 0, 0);
      await p.tagBatchItem.create({ data: { id: b.id + "-show-" + days, tagBatchId: b.id, scanContactId: c.id, scanDate: when, scanCity: "Buenos Aires", scanCountry: "AR" } });
      const vc = await p.visitorContact.findFirst({ where: { tenantId: T, contactId: c.id }, select: { visitorId: true } });
      if (vc) await p.visitorEvent.create({ data: { visitorId: vc.visitorId, tenantId: T, tagBatchItemId: b.id + "-show-" + days, tagBatchId: b.id, contentNodeId: b.contentNodeId, contactId: c.id,
        country: "AR", city: "Buenos Aires", region: "Buenos Aires", deviceType: "mobile", os: "Android", browser: "Chrome", language: "es-AR", isBot: false, type: "PAGE_VIEW", createdAt: when } });
    }
    out({ id: keep[0]?.id ?? null });
  `, { name: NAME });
  let id = r.id;
  if (!id) {
    const st = JSON.parse(readFileSync(LUCIA_STATE, "utf8"));
    const cookie = st.cookies.map((c) => `${c.name}=${c.value}`).join("; ");
    const res = await fetch(new URL("/api/v1/email/campaigns", base), {
      method: "POST", headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({ flowTemplateId: "welcome-series", triggerKind: "registration", experienceId: "tagexdemo-l2v-n-cotiza", name: NAME }),
    });
    const j = await res.json();
    if (res.status !== 201) throw new Error(`creating the draft answered ${res.status}`);
    id = j.content.uuid;
  }
  if (process.env.DEMO_VARS) {
    const { appendFileSync } = await import("node:fs");
    appendFileSync(process.env.DEMO_VARS, `CAMPAIGN_ID=${id}\n`);
  }
  console.log(`✓ audiencia: La Segunda (demo) lista, borrador ${NAME} ${id}`);
} catch (e) {
  console.error("✖ seed audiencia: " + e.message);
  process.exit(1);
}
