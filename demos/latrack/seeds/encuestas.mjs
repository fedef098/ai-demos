// Seed for encuestas (Demo Media / La Brisa, QA only).
//
// The poll "Demo ¿Qué canción ponemos a las 7?" is created ON CAMERA with «Los dos»
// (pop-up on open + home block). The seed:
//   · removes the "Demo …" polls earlier runs left (their entries cascade);
//   · snapshots La Brisa's home (blocks of the DRAFT and PUBLISHED rows) into
//     seeds/.state/encuestas-home.json and adds a poll block ("demo-encuesta", no pinned
//     poll: it shows the newest open poll, which is the one created on camera) right
//     under the hero, in both rows. A snapshot left by a run that died is restored first;
//   · leaves a watcher that, when the new poll appears, writes CONTEST_PATH and adds the
//     41 morning votes (installId demo-vote-*), and, once the listener's own vote arrives,
//     trickles in more votes (one every ~4 s, Peso Pluma catching up) so the results move
//     on screen. Declared in the script's `watch:` notes.
// `--cleanup` removes the Demo polls and puts La Brisa's home back exactly as it was.

import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { BRAND_ID, ensureAdminSession, isCleanup, isWatch, pruneDemoAudit, remote, runWatch, startWatcher, stopWatcher, warm } from "./_qa.mjs";

const PREFIX = "Demo ";
const VOTES = [14, 19, 8]; // morning votes per option, in the order typed on camera
const TRICKLE = { every: 4000, max: 45, weights: [0.25, 0.2, 0.55] };
const BLOCK = { id: "demo-encuesta", type: "poll", hidden: false, showResults: true };
const SNAP = join(dirname(fileURLToPath(import.meta.url)), ".state", "encuestas-home.json");

if (isWatch) {
  runWatch(`
    let id = null;
    while (Date.now() < deadline && !id) {
      const r = await q('select id, options from "Contest" where "brandId" = $1 and title like $2 and "createdAt" > $3 order by "createdAt" desc limit 1',
        [P.brandId, P.prefix + '%', P.since]);
      if (r.length && r[0].options.length >= P.votes.length) id = r[0].id; else await sleep(400);
    }
    if (!id) return;
    let n = 0;
    const stamp = Date.now().toString(36);
    const add = (opt, minsAgo) => q('insert into "ContestEntry" (id, "contestId", "installId", option, "createdAt") values ($1, $2, $3, $4, now() - make_interval(mins => $5)) on conflict do nothing',
      ['demo_vote_' + n + '_' + stamp, id, 'demo-vote-' + n++, opt, minsAgo]);
    for (const [opt, count] of P.votes.entries())
      for (let i = 0; i < count; i++) await add(opt, 2 + (n * 7) % 50);
    console.log("DEMO_VAR CONTEST_PATH=/contests/" + id);
    // Wait for the listener's own vote (any installId that is not ours), then trickle.
    while (Date.now() < deadline) {
      const v = await q('select 1 from "ContestEntry" where "contestId" = $1 and "installId" not like $2 limit 1', [id, 'demo-vote-%']);
      if (v.length) break;
      await sleep(500);
    }
    let rnd = 7;
    const pick = () => { rnd = (rnd * 1103515245 + 12345) % 2147483648; let x = rnd / 2147483648; for (const [i, w] of P.trickle.weights.entries()) { if ((x -= w) < 0) return i; } return 0; };
    for (let k = 0; k < P.trickle.max && Date.now() < deadline; k++) {
      await sleep(P.trickle.every);
      await add(pick(), 0);
    }
  `, { brandId: BRAND_ID, prefix: PREFIX, since: process.argv[3], votes: VOTES, trickle: TRICKLE }, 20);
} else {
  stopWatcher("encuestas");
  const prev = existsSync(SNAP) ? JSON.parse(readFileSync(SNAP, "utf8")) : null;
  const [res] = remote(`
    const del = await q('delete from "Contest" where "brandId" = $1 and title like $2 returning id', [P.brandId, P.prefix + '%']);
    let restored = 0;
    if (P.prev) {
      if (P.prev.brandId !== P.brandId) throw new Error('snapshot is of another brand');
      for (const l of P.prev.layouts)
        restored += (await db.query('update "HomeLayout" set blocks = $1::jsonb where id = $2 and "brandId" = $3', [JSON.stringify(l.blocks), l.id, P.brandId])).rowCount;
    }
    let snapshot = null, added = 0;
    if (!P.cleanup) {
      const layouts = await q('select id, state, blocks from "HomeLayout" where "brandId" = $1', [P.brandId]);
      snapshot = { brandId: P.brandId, takenAt: new Date().toISOString(), layouts };
      for (const l of layouts) {
        const blocks = l.blocks.filter((b) => b.id !== P.block.id);
        const at = Math.max(0, blocks.findIndex((b) => b.type === 'hero') + 1);
        blocks.splice(at, 0, P.block);
        added += (await db.query('update "HomeLayout" set blocks = $1::jsonb where id = $2', [JSON.stringify(blocks), l.id])).rowCount;
      }
    }
    out({ deleted: del.length, restored, added, snapshot });
  `, { brandId: BRAND_ID, prefix: PREFIX, prev, cleanup: isCleanup, block: BLOCK });

  if (isCleanup) rmSync(SNAP, { force: true });
  else {
    // Keep the FIRST snapshot (the real home) if one is already there: it was restored above.
    writeFileSync(SNAP, JSON.stringify(res.snapshot), { mode: 0o600 });
    await ensureAdminSession();
    startWatcher("encuestas", fileURLToPath(import.meta.url), [new Date().toISOString()]);
    await warm(["/contests/new", "/contests"]);
  }
  pruneDemoAudit();
  console.log(
    `encuestas: removed ${res.deleted} Demo poll(s); ${res.restored ? `La Brisa's home restored (${res.restored} rows)` : "no home snapshot to restore"}` +
      (isCleanup ? "." : `; poll block added to ${res.added} home rows; watcher waiting for the new poll.`),
  );
}
