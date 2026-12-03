// Seed for sponsors (Demo Media / La Brisa, QA only).
//
// The campaign "Demo Taquería El Güero" is created ON CAMERA. The seed removes the ones
// earlier runs left (every sponsor of Demo Media named "Demo Taquería…", with its
// creatives and stats). `--cleanup` does the same removal.
//
// Since 3 Dec 2026 the video also opens and closes on the listener app (efetrack
// LATRACK-1 pattern), so the new banner has to be the one the home shows:
//
//   · La Brisa's published home gets a sponsor slot right under the hero (a "sponsor"
//     block, id "demo-sponsor"). Without that block a home banner has nowhere to go.
//   · The real demo banner "Taquería El Güero · 2x1 martes" (demo-sp-guero-banner) is
//     paused while recording, so the slot is empty before and shows only the new
//     campaign after (rotation would otherwise pick either).
//
// Both are SNAPSHOTTED in seeds/.state/sponsors-snapshot.json and put back: on every
// seed if a previous run died before its cleanup, and by `--cleanup`, which then
// verifies La Brisa's published home and that banner are exactly as before. The
// other demo sponsors (Mueblería Don Pepe) are never touched.
//
// The campaign runs on Thursdays (the day it is chosen on camera), so the phone only
// shows it on a Thursday in Houston: the seed refuses to run on another day unless
// DEMO_ANY_DAY=1 (for --check).

import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { BRAND_ID, COMPANY_ID, ensureAdminSession, isCleanup, remote, pruneDemoAudit } from "./_qa.mjs";

const SNAP = join(import.meta.dirname, ".state", "sponsors-snapshot.json");
const GUERO = "demo-sp-guero-banner";
const BLOCK = { id: "demo-sponsor", type: "sponsor", hidden: false };

const day = new Intl.DateTimeFormat("en-US", { timeZone: "America/Chicago", weekday: "short" }).format(new Date());
if (!isCleanup && day !== "Thu" && process.env.DEMO_ANY_DAY !== "1") {
  throw new Error(`sponsors: the campaign is set to Thursdays on camera and today in Houston is ${day}; the phone would show no banner. Change the day in sponsors.demo.yml (chip, banner text, narration) or set DEMO_ANY_DAY=1 for a --check.`);
}

const prev = existsSync(SNAP) ? JSON.parse(readFileSync(SNAP, "utf8")) : null;
const [res] = remote(`
  const ids = (await q('select id from "Sponsor" where "companyId" = $1 and name like $2', [P.companyId, 'Demo Taquería%'])).map((r) => r.id);
  if (ids.length) {
    await q('update "Contest" set "sponsorId" = null where "sponsorId" = any($1)', [ids]);
    await q('delete from "SponsorDeviceDay" where "sponsorId" = any($1)', [ids]);
    await q('delete from "Sponsor" where id = any($1)', [ids]);
  }
  let restored = false;
  if (P.snap) {
    await q('update "HomeLayout" set blocks = $2::jsonb where "brandId" = $1 and state = $3::"LayoutState"', [P.brandId, JSON.stringify(P.snap.blocks), "PUBLISHED"]);
    await q('update "Sponsor" set "isActive" = $2 where id = $1', [P.guero, P.snap.gueroActive]);
    restored = true;
  }
  const home = (await q('select blocks from "HomeLayout" where "brandId" = $1 and state = $2::"LayoutState"', [P.brandId, "PUBLISHED"]))[0];
  const guero = (await q('select "isActive" from "Sponsor" where id = $1 and "companyId" = $2', [P.guero, P.companyId]))[0];
  if (!home) throw new Error("La Brisa has no published home");
  let snapshot = null;
  if (!P.cleanup) {
    snapshot = { blocks: home.blocks, gueroActive: guero ? guero.isActive : null };
    const blocks = home.blocks.filter((b) => b.id !== P.block.id);
    const at = Math.max(0, blocks.findIndex((b) => b.type === "hero") + 1);
    blocks.splice(at, 0, P.block);
    await q('update "HomeLayout" set blocks = $2::jsonb where "brandId" = $1 and state = $3::"LayoutState"', [P.brandId, JSON.stringify(blocks), "PUBLISHED"]);
    if (guero) await q('update "Sponsor" set "isActive" = false where id = $1', [P.guero]);
  }
  out({ deleted: ids.length, restored, snapshot, now: { blocks: home.blocks, gueroActive: guero ? guero.isActive : null } });
`, { companyId: COMPANY_ID, brandId: BRAND_ID, guero: GUERO, block: BLOCK, snap: prev, cleanup: isCleanup });

if (isCleanup) {
  if (prev) {
    const same = JSON.stringify(res.now.blocks) === JSON.stringify(prev.blocks) && res.now.gueroActive === prev.gueroActive;
    if (!same) throw new Error(`sponsors: La Brisa's home or the Güero banner was NOT restored. Snapshot kept in ${SNAP}.`);
  }
  rmSync(SNAP, { force: true });
} else {
  // Snapshot of the state BEFORE this seed touched it (a restored one, if a run died).
  writeFileSync(SNAP, JSON.stringify(res.snapshot), { mode: 0o600 });
  await ensureAdminSession();
}
pruneDemoAudit();
console.log(
  `sponsors: removed ${res.deleted} earlier Demo sponsor(s)` +
    (res.restored ? "; La Brisa's home and the Güero banner restored from the snapshot" : "") +
    (isCleanup ? (prev ? "; verified: home and Güero banner as before." : ".") : `; sponsor slot added under the hero, Güero banner paused (was ${res.snapshot.gueroActive ? "active" : "inactive"}).`),
);
