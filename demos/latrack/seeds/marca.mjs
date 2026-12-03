// Seed for the "marca" module demo, against Latrack QA (never production).
//
// Since 3 Dec 2026 (efetrack LATRACK-1/LATRACK-2) the video edits La Brisa's REAL
// brand on camera, so the listener app shows the change: name, slogan, logo,
// colours, background colour, Instagram and the reel kit. That writes on La Brisa,
// so this seed keeps a SNAPSHOT of La Brisa's Brand row (every column the brand
// form saves) and its BrandKit row, and puts it back:
//
//   · on every seed, if a snapshot from the previous run is still there (the run
//     died before its cleanup), it is restored first, then a fresh one is taken;
//   · `--cleanup`, run right after the recording, restores it and deletes it,
//     together with the logo the video uploaded (its Asset row) and the
//     brand.update / brand.reel_kit audit lines the video wrote for La Brisa.
//
// It also still removes a "Demo Brisa Norte" brand, which the earlier version of
// the video created. The snapshot lives in seeds/.state/ (gitignored).
//
//   node seeds/marca.mjs            seed
//   node seeds/marca.mjs --cleanup  restore La Brisa's brand and remove the snapshot

import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ADMIN_STATE, CLEANUP, DEMO_COMPANY_SLUG, STATE_DIR, WORLD_JS, DELETE_DEMO_JS, adminSession, qaRun } from "./lib/qa.mjs";

const SNAP = join(STATE_DIR, "marca-snapshot.json");

// The Brand columns the console's brand form writes (updateBrand), plus updatedAt.
const BRAND_COLS = ["name", "slogan", "description", "logoUrl", "primaryColor", "accentColor", "themeMode", "backgroundColor",
  "websiteUrl", "instagram", "tiktok", "facebook", "youtube", "x", "cabinaVoiceNotes", "cabinaPhotos", "publicSlug", "updatedAt"];
const KIT_COLS = ["titleFontKey", "titleFontFamily", "bodyFontKey", "bodyFontFamily", "captionSize", "captionActiveColor",
  "captionStyle", "lowerThirdStyle", "logoPosition", "socialHandle", "updatedAt"];
const q = (c) => `"${c}"`;
const CASTS = { themeMode: '::"ThemeMode"', captionSize: '::"ReelCaptionSize"', captionStyle: '::"ReelCaptionStyle"', lowerThirdStyle: '::"ReelLowerThirdStyle"', logoPosition: '::"ReelLogoPosition"' };
const setList = (cols) => cols.map((c, i) => `${q(c)} = $${i + 2}${CASTS[c] ?? ""}`).join(", ");

const RESTORE_JS = `
if (P.snap) {
  const s = P.snap;
  if (s.brandId !== brisa.id) throw new Error("snapshot is of another brand");
  await db.query('begin');
  const now = (await db.query('select "logoUrl" from "Brand" where id = $1', [brisa.id])).rows[0];
  // The logo the video uploaded (only when it differs from the snapshot's).
  if (now.logoUrl && now.logoUrl !== s.brand.logoUrl)
    restoredAssets = (await db.query('delete from "Asset" where "companyId" = $1 and $2 like \\'%\\' || key', [co.id, now.logoUrl])).rowCount;
  await db.query('update "Brand" set ${setList(BRAND_COLS)} where id = $1', [brisa.id, ...P.brandCols.map((c) => s.brand[c])]);
  if (s.kit) {
    await db.query('update "BrandKit" set ${setList(KIT_COLS)} where "brandId" = $1', [brisa.id, ...P.kitCols.map((c) => s.kit[c])]);
  } else {
    await db.query('delete from "BrandKit" where "brandId" = $1', [brisa.id]);
  }
  restoredAudit = (await db.query('delete from "AuditLog" where "companyId" = $1 and "entityId" = $2 and action = any($3) and "createdAt" >= $4', [co.id, brisa.id, ["brand.update", "brand.reel_kit"], s.takenAt])).rowCount;
  await db.query('commit');
  restored = true;
}
`;

const SNAPSHOT_JS = `
const brand = (await db.query('select ' + P.brandCols.map((c) => '"' + c + '"').join(', ') + ' from "Brand" where id = $1', [brisa.id])).rows[0];
const kit = (await db.query('select ' + P.kitCols.map((c) => '"' + c + '"').join(', ') + ' from "BrandKit" where "brandId" = $1', [brisa.id])).rows[0] ?? null;
const takenAt = (await db.query('select now() as t')).rows[0].t;
snapshot = { brandId: brisa.id, takenAt, brand, kit };
`;

// Read back after a restore: what the cleanup verifies.
const CHECK_JS = `
check = (await db.query('select ' + P.brandCols.filter((c) => c !== "updatedAt").map((c) => '"' + c + '"').join(', ') + ' from "Brand" where id = $1', [brisa.id])).rows[0];
checkKit = (await db.query('select ' + P.kitCols.filter((c) => c !== "updatedAt").map((c) => '"' + c + '"').join(', ') + ' from "BrandKit" where "brandId" = $1', [brisa.id])).rows[0] ?? null;
`;

const prev = existsSync(SNAP) ? JSON.parse(readFileSync(SNAP, "utf8")) : null;
const r = qaRun(
  `${WORLD_JS}
${DELETE_DEMO_JS}
let restored = false, restoredAudit = 0, restoredAssets = 0, snapshot = null, check = null, checkKit = null;
${RESTORE_JS}
if (P.cleanup) { ${CHECK_JS} } else { ${SNAPSHOT_JS} }
out({ brisa: brisa.id, del, restored, restoredAudit, restoredAssets, snapshot, check, checkKit });`,
  { company: DEMO_COMPANY_SLUG, del: { brands: ["Demo Brisa Norte"] }, snap: prev, cleanup: CLEANUP, brandCols: BRAND_COLS, kitCols: KIT_COLS },
);

if (CLEANUP) {
  // Verify: La Brisa is exactly the snapshot again (every form column and the kit).
  if (prev) {
    const diff = [
      ...BRAND_COLS.filter((c) => c !== "updatedAt" && JSON.stringify(r.check[c]) !== JSON.stringify(prev.brand[c])).map((c) => `Brand.${c}`),
      ...(prev.kit ? KIT_COLS.filter((c) => c !== "updatedAt" && JSON.stringify(r.checkKit?.[c]) !== JSON.stringify(prev.kit[c])).map((c) => `BrandKit.${c}`) : r.checkKit ? ["BrandKit (should not exist)"] : []),
    ];
    if (diff.length) throw new Error(`La Brisa was NOT restored; differs in ${diff.join(", ")}. Snapshot kept in ${SNAP}.`);
  }
  rmSync(SNAP, { force: true });
} else {
  mkdirSync(STATE_DIR, { recursive: true, mode: 0o700 });
  writeFileSync(SNAP, JSON.stringify(r.snapshot), { mode: 0o600 });
  await adminSession(ADMIN_STATE);
}
console.log(
  `${CLEANUP ? "cleaned" : "seeded"}: ${r.restored ? `La Brisa's brand restored from the snapshot (${r.restoredAssets} uploaded logo(s), ${r.restoredAudit} audit line(s) removed)` : "no snapshot to restore"}` +
    `; ${r.del.brands} old "Demo Brisa Norte" brand(s) removed` +
    (CLEANUP ? (prev ? "; verified: La Brisa matches the snapshot." : ".") : `; snapshot taken ("${r.snapshot.brand.name}", ${r.snapshot.brand.themeMode}, background ${r.snapshot.brand.backgroundColor ?? "default"}).`),
);
