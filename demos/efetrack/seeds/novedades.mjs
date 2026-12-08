// Seed of the «videos» and «seguimiento» demos (commit 0aa8e04 of efetrack:
// unreviewed videos, automatic transcripts, search inside videos, metrics and the
// Monday digest). PRODUCTION, fictional project, removed with `--cleanup`.
//
//   node demos/efetrack/seeds/novedades.mjs --build    once: builds the world and
//                                                      WAITS for production's job to
//                                                      transcribe the videos (~15 min)
//   node demos/efetrack/seeds/novedades.mjs            what demo.sh runs before each
//                                                      check/recording: resets what the
//                                                      demos change, mints Lucía's session
//                                                      and draws the digest preview
//   node demos/efetrack/seeds/novedades.mjs --cleanup  removes it all (files included)
//
// Why two steps: the transcript the «videos» demo shows is the real one, made by
// production's job (ElevenLabs) ten minutes after the upload. Rebuilding the world
// before every recording would mean waiting for it again, and paying it again.
//
// The world:
//
//   Logística Sur            project `demo` (description carries [efetrackdemo])
//     Transportes del Sur    its only client; feature «Importador de maestros»
//     Lucía Ferraro          PO, MEMBER of this project only: the protagonist
//     Camila Ruiz            dev, uploads the videos
//     3 videos by Camila     6, 4 and 2.5 days old, with voice, no approval; Camila
//                            commented on her own «Fecha de alta» one
//     12 weeks of done cards, more of them lately and closing faster
//     2 blocked cards        9 and 4 days blocked; 3 open ones waiting for weeks
//
// Everything is written straight to the database except the videos, which go
// through the real upload API (the app's services would post to Slack).

import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { api, DEMO_MARK, mail, prodRun, setVar, STATE_DIR, writeState } from "./lib/prod.mjs";
import { makeTalkingVideo } from "./lib/talking-video.mjs";
import { writeDigestPreview } from "./lib/digest-preview.mjs";

export const LUCIA_STATE = join(STATE_DIR, "lucia.json");
const DIGEST_FILE = join(STATE_DIR, "digest.html");
const PEOPLE = {
  lucia: { email: mail("lucia"), name: "Lucía Ferraro" },
  camila: { email: mail("camila"), name: "Camila Ruiz" },
};
const DAY = 864e5;

// ── The cards for the metrics ────────────────────────────────────────────────
const DONE_TITLES = [
  "Importar clientes desde CSV", "Detectar columnas por nombre", "Mapeo manual de columnas", "Previsualizar las primeras filas",
  "Rechazar archivos de más de 20 MB", "Normalizar razones sociales", "Validar el formato del CUIT", "Importar direcciones de entrega",
  "Geolocalizar direcciones", "Importar condiciones de pago", "Avisar las filas con errores", "Descargar el log de la importación",
  "Importar proveedores desde CSV", "Mostrar el progreso de la importación", "Cancelar una importación en curso", "Importar contactos de cada cliente",
  "Unificar teléfonos al formato +54", "Deduplicar clientes por CUIT", "Historial de importaciones", "Reintentar una importación fallida",
  "Permisos para importar", "Plantilla de ejemplo para descargar", "Importar listas de precios", "Validar códigos postales",
  "Importar zonas de reparto", "Asignar zona según el código postal", "Mostrar el usuario que importó", "Importar el maestro de productos",
  "Unidades de medida al importar", "Exportar la plantilla con errores marcados", "Ordenar el listado por fecha de alta",
];
// Cards closed per week, oldest first; the last one is this week (in progress).
const PER_WEEK = [1, 2, 1, 2, 3, 2, 3, 4, 3, 5, 4, 1];

/** Monday 00:00 in Argentina (UTC-3) of the week of `d`, in UTC. */
function weekStartArt(d) {
  const local = new Date(d.getTime() - 3 * 3600e3);
  const sinceMonday = (local.getUTCDay() + 6) % 7;
  return new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() - sinceMonday) + 3 * 3600e3);
}

function metricCards(now) {
  const first = weekStartArt(now).getTime() - (PER_WEEK.length - 1) * 7 * DAY;
  const cards = [];
  let n = 0;
  PER_WEEK.forEach((count, w) => {
    for (let i = 0; i < count; i++) {
      const isThisWeek = w === PER_WEEK.length - 1;
      // Tuesday to Friday at 15:00 UTC; this week, earlier today.
      const doneAt = isThisWeek ? new Date(Math.min(now.getTime() - 2 * 3600e3, weekStartArt(now).getTime() + 10 * 3600e3))
        : new Date(first + w * 7 * DAY + (1 + (i % 4)) * DAY + 12 * 3600e3);
      // The team got faster: the old ones took 8-14 days, the recent ones 2-6.
      const lead = w < 8 ? 8 + ((i * 3 + w) % 7) : 2 + ((i * 2 + w) % 5);
      cards.push({ title: DONE_TITLES[n++ % DONE_TITLES.length], status: "DONE", createdAt: new Date(doneAt.getTime() - lead * DAY), doneAt });
    }
  });
  const ago = (d) => new Date(now.getTime() - d * DAY);
  cards.push(
    { title: "Integrar la API de AFIP para validar CUIT", status: "BLOCKED", createdAt: ago(16), statusChangedAt: ago(9.2), bucket: "Ahora" },
    { title: "Definir el formato del archivo del banco", status: "BLOCKED", createdAt: ago(10), statusChangedAt: ago(4.1), bucket: "Ahora" },
    { title: "Importar proveedores desde el ERP", status: "TODO", createdAt: ago(45), bucket: "Después" },
    { title: "Alertas por mail cuando falla una importación", status: "TODO", createdAt: ago(38), bucket: "Próximo" },
    { title: "Reimportar sólo las filas con errores", status: "IN_PROGRESS", createdAt: ago(12), bucket: "Ahora" },
  );
  return cards.map((c) => ({
    ...c,
    createdAt: c.createdAt.toISOString(),
    doneAt: c.doneAt?.toISOString() ?? null,
    statusChangedAt: (c.statusChangedAt ?? c.doneAt ?? c.createdAt).toISOString(),
  }));
}

// ── Remote scripts ───────────────────────────────────────────────────────────
const WIPE = `
const emails = P.emails.filter(isDemoEmail);
const users = await p.user.findMany({ where: { email: { in: emails } }, select: { id: true } });
const ids = users.map((u) => u.id);
const pr = await demoProject();
if (pr) await p.project.delete({ where: { id: pr.id } });
const assets = await p.asset.findMany({ where: { uploadedById: { in: ids } }, select: { id: true, key: true, posterKey: true } });
for (const a of assets) { removeFile(a.key); removeFile(a.posterKey); }
await p.asset.deleteMany({ where: { id: { in: assets.map((a) => a.id) } } });
for (const id of ids) {
  try { await p.user.delete({ where: { id } }); }
  catch { await p.user.update({ where: { id }, data: { active: false, tokenVersion: { increment: 1 } } }); }
}
`;

const BUILD = `
${WIPE}
const user = (u) => p.user.upsert({
  where: { email: u.email },
  update: { name: u.name, role: "MEMBER", active: true, tokenVersion: { increment: 1 } },
  create: { email: u.email, name: u.name, role: "MEMBER" },
});
const lucia = await user(P.people.lucia);
const camila = await user(P.people.camila);
const project = await p.project.create({ data: {
  slug: DEMO_SLUG, name: "Logística Sur", position: 9999, bucketsSeededAt: new Date(),
  description: "Proyecto ficticio de las demos de videos y métricas. " + DEMO_MARK + " Lo crea y lo borra el seed de ai-demos.",
} });
await p.projectMembership.createMany({ data: [lucia, camila].map((u) => ({ userId: u.id, projectId: project.id })) });
const buckets = {};
for (const [position, name] of ["Ahora", "Próximo", "Después"].entries()) {
  buckets[name] = (await p.bucket.create({ data: { projectId: project.id, name, position } })).id;
}
const product = await p.product.create({ data: { projectId: project.id, slug: "demo-transportes-del-sur", name: "Transportes del Sur", ownerDevId: camila.id, poId: lucia.id } });
const feature = await p.feature.create({ data: { projectId: project.id, key: "IMP", name: "Importador de maestros" } });
const cell = await p.productFeature.create({ data: { productId: product.id, featureId: feature.id } });
let number = 0;
for (const c of P.cards) {
  number += 1;
  await p.task.create({ data: {
    projectId: project.id, number, title: c.title, status: c.status, productId: product.id,
    assigneeId: camila.id, createdById: lucia.id, bucketId: c.bucket ? buckets[c.bucket] : null, position: number,
    createdAt: new Date(c.createdAt), doneAt: c.doneAt ? new Date(c.doneAt) : null, statusChangedAt: new Date(c.statusChangedAt),
  } });
}
const token = signSession({ email: camila.email, name: camila.name, role: "MEMBER", tv: camila.tokenVersion }, camila.id, 3600);
out({ token, cell: cell.id, camila: camila.id });
`;

const ADD_VIDEOS = `
const pr = await demoProject();
if (!pr) throw new Error("no demo project");
const ids = [];
for (const v of P.videos) {
  const asset = await p.asset.findUnique({ where: { id: v.asset } });
  if (!asset || asset.uploadedById !== P.camila || asset.status !== "READY") throw new Error("asset not ready: " + (asset && asset.status));
  const at = new Date(Date.now() - v.daysAgo * 864e5);
  const u = await p.update.create({ data: {
    productFeatureId: P.cell, kind: "VIDEO", authorId: P.camila, assetId: asset.id, occurredAt: at, createdAt: at,
    title: v.title, body: v.body,
  } });
  if (v.ownComment) await p.comment.create({ data: { updateId: u.id, authorId: P.camila, body: v.ownComment, createdAt: at } });
  ids.push(asset.id);
}
out({ assets: ids });
`;

const STATUS = `
const rows = await p.asset.findMany({ where: { id: { in: P.assets } }, select: { id: true, filename: true, autoTranscript: true, transcript: true } });
out(rows.map((r) => ({ file: r.filename, state: r.autoTranscript, chars: (r.transcript || "").length, hasPhrase: /hoja de errores/i.test(r.transcript || "") })));
`;

// What the demos change: Lucía's approval. Plus her session and the digest data.
const RESET = `
const pr = await demoProject();
if (!pr) throw new Error("no demo world: run novedades.mjs --build first");
const lucia = await p.user.findUnique({ where: { email: P.lucia } });
if (!lucia || !isDemoEmail(lucia.email)) throw new Error("no Lucía");
const excel = await p.asset.findFirst({ where: { filename: "exportar-a-excel.mp4", uploadedBy: { email: P.camila } } });
if (!excel || !/hoja de errores/i.test(excel.transcript || "")) throw new Error("the Excel video is not transcribed yet: wait for the job (novedades.mjs --build waits for it)");
await p.updateApproval.deleteMany({ where: { update: { productFeature: { product: { projectId: pr.id } } } } });
const fresh = await p.user.update({ where: { id: lucia.id }, data: { tokenVersion: { increment: 1 } } });
const token = signSession({ email: fresh.email, name: fresh.name, role: "MEMBER", tv: fresh.tokenVersion }, fresh.id, 3 * 3600);

// The digest's data, as digestData() reads it (digestService.ts).
const DAY = 864e5, now = new Date();
const ws = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 12));
ws.setUTCDate(ws.getUTCDate() - ((ws.getUTCDay() + 6) % 7));
if (ws > now) ws.setUTCDate(ws.getUTCDate() - 7);
const from = new Date(ws.getTime() - 7 * DAY);
const app = "https://efetrack.adavance.com";
const card = (id) => app + "/projects/demo/implementation?task=" + id;
const done = await p.task.findMany({ where: { projectId: pr.id, deletedAt: null, status: "DONE", doneAt: { gte: from, lt: ws } }, orderBy: { doneAt: "asc" } });
const blocked = await p.task.findMany({ where: { projectId: pr.id, deletedAt: null, status: "BLOCKED", statusChangedAt: { lte: new Date(now - 3 * DAY) } }, orderBy: { statusChangedAt: "asc" } });
const videos = await p.update.findMany({
  where: { kind: "VIDEO", productFeature: { product: { projectId: pr.id } }, occurredAt: { lte: new Date(now - 2 * DAY) } },
  include: { productFeature: { include: { product: true, feature: true } }, comments: { select: { authorId: true } } },
  orderBy: { occurredAt: "asc" },
});
const data = {
  done: done.map((t) => ({ key: "DEMO-" + t.number, title: t.title, href: card(t.id) })),
  blocked: blocked.map((t) => ({ key: "DEMO-" + t.number, title: t.title, href: card(t.id), days: Math.floor((now - t.statusChangedAt) / DAY) })),
  videos: videos.filter((v) => !v.comments.some((c) => c.authorId !== v.authorId)).map((v) => ({
    title: v.title, where: v.productFeature.product.name + " · " + v.productFeature.feature.name,
    href: app + "/products/" + v.productFeature.product.slug + "/" + v.productFeature.feature.key + "?update=" + v.id,
    days: Math.floor((now - v.occurredAt) / DAY),
  })),
};
out({ token, weekStart: ws.toISOString(), data });
`;

// ── Steps ────────────────────────────────────────────────────────────────────
const VIDEOS = [
  { kind: "excel", daysAgo: 6, title: "Exportar a Excel desde el importador", body: "Al terminar la importación, «Exportar a Excel» baja el resultado con la hoja de clientes y la de errores." },
  { kind: "cuit", daysAgo: 4, title: "CUIT duplicados en el importador", body: "Un CUIT repetido marca la fila y no se importa dos veces." },
  { kind: "alta", daysAgo: 2.5, title: "Fecha de alta en el listado de clientes", body: "La columna nueva, ordenable.", ownComment: "Falta probarlo con más de mil clientes." },
];

async function upload(token, kind) {
  const dir = mkdtempSync(join(tmpdir(), "efetrackdemo-"));
  try {
    const mp4 = join(dir, `${kind}.mp4`);
    const png = join(dir, "poster.png");
    const v = makeTalkingVideo(kind, mp4);
    execFileSync("ffmpeg", ["-loglevel", "error", "-y", "-ss", "2", "-i", mp4, "-frames:v", "1", "-vf", "scale=640:-1", png]);
    const { asset, target } = await api("/api/uploads", token, {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ filename: v.filename, contentType: "video/mp4", sizeBytes: statSync(mp4).size }),
    });
    await api(target.url, token, { method: target.method ?? "PUT", headers: target.headers ?? {}, body: readFileSync(mp4) });
    await api(`/api/uploads/${asset.id}/complete`, token, {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ durationSec: v.seconds }),
    });
    await api(`/api/uploads/${asset.id}/poster`, token, {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ png: readFileSync(png).toString("base64") }),
    });
    return asset.id;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

async function build(params) {
  const res = prodRun(BUILD, { ...params, people: PEOPLE, mark: DEMO_MARK, cards: metricCards(new Date()) });
  const videos = [];
  for (const v of VIDEOS) videos.push({ ...v, asset: await upload(res.token, v.kind) });
  const { assets } = prodRun(ADD_VIDEOS, { videos, camila: res.camila, cell: res.cell });
  console.log("· world built; waiting for production's job to transcribe the 3 videos (it waits 10 min after an upload, runs every 5)");
  const deadline = Date.now() + 35 * 60e3;
  for (;;) {
    const rows = prodRun(STATUS, { assets });
    console.log(`  ${new Date().toLocaleTimeString("es-AR")} ${rows.map((r) => `${r.file}=${r.state ?? "pending"}`).join(" ")}`);
    if (rows.some((r) => r.state === "FAILED" || r.state === "SKIPPED")) throw new Error("the job could not transcribe a video: see `railway logs -s app | grep transcribe`");
    if (rows.every((r) => r.state === "DONE")) {
      if (!rows.find((r) => r.file === "exportar-a-excel.mp4")?.hasPhrase) throw new Error("the Excel transcript does not say «hoja de errores»");
      break;
    }
    if (Date.now() > deadline) throw new Error("timed out waiting for the transcripts");
    await new Promise((r) => setTimeout(r, 60e3));
  }
  console.log("✓ novedades: Logística Sur listo, con los 3 videos transcriptos por el job");
}

async function main() {
  const params = { emails: Object.values(PEOPLE).map((u) => u.email) };
  if (process.argv.includes("--cleanup")) {
    prodRun(`${WIPE}\nout({ ok: true });`, params);
    rmSync(DIGEST_FILE, { force: true });
    console.log("✓ novedades: Logística Sur, Lucía, Camila y los videos borrados");
    return;
  }
  if (process.argv.includes("--build")) return build(params);
  const res = prodRun(RESET, { lucia: PEOPLE.lucia.email, camila: PEOPLE.camila.email });
  writeState(LUCIA_STATE, res.token);
  try {
    writeDigestPreview(DIGEST_FILE, { project: { name: "Logística Sur", slug: "demo" }, weekStart: res.weekStart, data: res.data });
  } catch (e) {
    // It needs the efetrack checkout with its node_modules, which the host's
    // janitor deletes now and then. The data is the same on every reset (the
    // reset undoes the only thing the demos change), so the last one still holds.
    if (!existsSync(DIGEST_FILE)) throw e;
    console.warn(`· no pude regenerar la vista del resumen (${e.message.split("\n")[0]}); uso la anterior`);
  }
  setVar("DIGEST_PREVIEW_URL", `file://${DIGEST_FILE}`);
  console.log(`✓ novedades: reseteado (${res.data.done.length} cerradas la semana pasada, ${res.data.blocked.length} trabadas, ${res.data.videos.length} videos en el resumen)`);
}

main().catch((e) => {
  console.error(`✖ seed novedades: ${e.message}`);
  process.exit(1);
});
