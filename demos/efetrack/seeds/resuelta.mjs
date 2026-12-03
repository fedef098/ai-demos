// Seed of the `resuelta` demo («Resuelta en»). Idempotent, PRODUCTION (efetrack
// has no staging; Federico's OK, 2026-12-03). Everything it creates is fictional
// and is removed with `--cleanup`.
//
//   node demos/efetrack/seeds/resuelta.mjs            rebuilds the world from scratch
//   node demos/efetrack/seeds/resuelta.mjs --cleanup  removes it (files included)
//
// The world:
//
//   Logística Sur            project `demo` (description carries [efetrackdemo])
//     Transportes del Sur    its only client
//     Importador de maestros the feature
//     Camila Ruiz            MEMBER of the project only, the protagonist (session minted)
//     Martín Gómez           MEMBER, the client's contact who filed the request
//     the request (REQUEST, open)  «Bajar el resultado del importador en Excel», 3 days ago
//     DEMO-3 (IN_PROGRESS)   «Exportar el resultado del importador a Excel», born from the
//                            request, Camila's, in «Ahora»; plus DEMO-1 and DEMO-2 (TODO)
//     the video (VIDEO)      «Exportar a Excel desde el importador», 30 s, uploaded through
//                            the real upload API as Camila; the export shows at 0:20
//     a NOTE                 «Se agregó el mapeo de columnas», so the picker has a list
//
// Camila is a MEMBER of this project only, so nothing of the real projects shows on
// camera. The request, the task and the video are written straight to the database
// (the app's services would post them to the team's Slack).

import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { api, DEMO_MARK, mail, prodRun, setVar, STATE_DIR, writeState } from "./lib/prod.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
export const CAMILA_STATE = join(STATE_DIR, "camila.json");
const PEOPLE = {
  camila: { email: mail("camila"), name: "Camila Ruiz" },
  martin: { email: mail("martin"), name: "Martín Gómez" },
};

// Removes the project (cascade: client, feature, cells, updates, tasks, buckets,
// memberships), the demo users' files and assets, and the users themselves.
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
  // A user with history somewhere else (an audit row) cannot be deleted: it is
  // left inactive and reused on the next run.
  try { await p.user.delete({ where: { id } }); }
  catch { await p.user.update({ where: { id }, data: { active: false, tokenVersion: { increment: 1 } } }); }
}
`;

const BUILD = `
${WIPE}
const ago = (days, h = 10) => { const d = new Date(Date.now() - days * 864e5); d.setHours(h, 0, 0, 0); return d; };
const user = (u) => p.user.upsert({
  where: { email: u.email },
  update: { name: u.name, role: "MEMBER", active: true, tokenVersion: { increment: 1 } },
  create: { email: u.email, name: u.name, role: "MEMBER" },
});
const camila = await user(P.people.camila);
const martin = await user(P.people.martin);
const project = await p.project.create({ data: {
  slug: DEMO_SLUG, name: "Logística Sur", position: 9999, bucketsSeededAt: new Date(),
  description: "Proyecto ficticio de la demo «Resuelta en». " + DEMO_MARK + " Lo crea y lo borra el seed de ai-demos.",
} });
await p.projectMembership.createMany({ data: [camila, martin].map((u) => ({ userId: u.id, projectId: project.id })) });
const [ahora] = await Promise.all(["Ahora", "Próximo", "Después"].map((name, position) =>
  p.bucket.create({ data: { projectId: project.id, name, position } })));
const product = await p.product.create({ data: { projectId: project.id, slug: "demo-transportes-del-sur", name: "Transportes del Sur", ownerDevId: camila.id, poId: martin.id } });
const feature = await p.feature.create({ data: { projectId: project.id, key: "IMP", name: "Importador de maestros" } });
const cell = await p.productFeature.create({ data: { productId: product.id, featureId: feature.id } });
const request = await p.update.create({ data: {
  productFeatureId: cell.id, kind: "REQUEST", bugStatus: "OPEN", authorId: martin.id, occurredAt: ago(3, 11), createdAt: ago(3, 11),
  title: "Bajar el resultado del importador en Excel",
  body: "Hoy copiamos la tabla a mano para mandársela a administración después de cada importación.",
} });
await p.update.create({ data: {
  productFeatureId: cell.id, kind: "NOTE", authorId: camila.id, occurredAt: ago(6, 16), createdAt: ago(6, 16),
  title: "Se agregó el mapeo de columnas", body: "El importador reconoce las columnas por nombre aunque vengan en otro orden.",
} });
const task = (number, title, extra = {}) => p.task.create({ data: {
  projectId: project.id, number, title, productId: product.id, assigneeId: camila.id, createdById: camila.id,
  bucketId: ahora.id, position: number, ...extra,
} });
await task(1, "Validar CUIT duplicados en el importador");
await task(2, "Mostrar la fecha de alta en el listado de clientes");
const main = await task(3, "Exportar el resultado del importador a Excel", {
  status: "IN_PROGRESS", updateId: request.id, createdById: martin.id, position: 0,
  description: "Que al terminar la importación se pueda bajar el resultado en un Excel, con una hoja de clientes y otra de errores.",
});
const token = signSession({ email: camila.email, name: camila.name, role: "MEMBER", tv: camila.tokenVersion }, camila.id, 3 * 3600);
out({ token, cell: cell.id, camila: camila.id, task: main.id });
`;

// The video goes in as an update only once its file is uploaded and READY.
const ADD_VIDEO = `
const pr = await demoProject();
if (!pr) throw new Error("no demo project");
const asset = await p.asset.findUnique({ where: { id: P.asset } });
if (!asset || asset.uploadedById !== P.camila || asset.status !== "READY") throw new Error("asset not ready: " + (asset && asset.status));
const d = new Date(); d.setHours(d.getHours() - 2, 0, 0, 0);
const video = await p.update.create({ data: {
  productFeatureId: P.cell, kind: "VIDEO", authorId: P.camila, assetId: asset.id, occurredAt: d, createdAt: d,
  title: "Exportar a Excel desde el importador",
  body: "Al terminar la importación, «Exportar a Excel» baja el resultado con la hoja de clientes y la de errores.",
} });
out({ video: video.id });
`;

async function uploadVideo(token) {
  const dir = mkdtempSync(join(tmpdir(), "efetrackdemo-"));
  try {
    const mp4 = join(dir, "exportar-a-excel.mp4");
    const png = join(dir, "poster.png");
    execFileSync("bash", [join(HERE, "make-video.sh"), mp4], { stdio: "inherit" });
    execFileSync("ffmpeg", ["-loglevel", "error", "-y", "-ss", "2", "-i", mp4, "-frames:v", "1", "-vf", "scale=640:-1", png]);
    const sizeBytes = statSync(mp4).size;
    const { asset, target } = await api("/api/uploads", token, {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ filename: "exportar-a-excel.mp4", contentType: "video/mp4", sizeBytes }),
    });
    await api(target.url, token, { method: target.method ?? "PUT", headers: target.headers ?? {}, body: readFileSync(mp4) });
    await api(`/api/uploads/${asset.id}/complete`, token, {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ durationSec: 30 }),
    });
    await api(`/api/uploads/${asset.id}/poster`, token, {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ png: readFileSync(png).toString("base64") }),
    });
    return asset.id;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

async function main() {
  const params = { emails: Object.values(PEOPLE).map((u) => u.email) };
  if (process.argv.includes("--cleanup")) {
    prodRun(`${WIPE}\nout({ ok: true });`, params);
    console.log("✓ resuelta: Logística Sur, Camila, Martín y el video borrados");
    return;
  }
  const res = prodRun(BUILD, { ...params, people: PEOPLE, mark: DEMO_MARK });
  writeState(CAMILA_STATE, res.token);
  const asset = await uploadVideo(res.token);
  prodRun(ADD_VIDEO, { asset, camila: res.camila, cell: res.cell });
  setVar("TASK_ID", res.task);
  console.log("✓ resuelta: Logística Sur (Camila, el pedido de Martín, DEMO-3 y el video de 0:30) listo");
}

main().catch((e) => {
  console.error(`✖ seed resuelta: ${e.message}`);
  process.exit(1);
});
