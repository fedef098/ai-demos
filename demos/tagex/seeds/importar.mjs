// Seed of the `importar` demo: the shared La Segunda world (see la-segunda.mjs). STAGING ONLY.
import { buildWorld } from "./la-segunda.mjs";
try {
  const r = buildWorld();
  console.log("✓ importar: La Segunda (demo) lista", JSON.stringify(r).slice(0, 200));
} catch (e) {
  console.error("✖ seed importar: " + e.message);
  process.exit(1);
}
