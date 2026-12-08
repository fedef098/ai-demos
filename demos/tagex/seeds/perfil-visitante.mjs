// Seed of the `perfil-visitante` demo: the shared La Segunda world (see la-segunda.mjs). STAGING ONLY.
import { buildWorld } from "./la-segunda.mjs";
try {
  const r = buildWorld();
  console.log("✓ perfil-visitante: La Segunda (demo) lista", JSON.stringify(r).slice(0, 200));
} catch (e) {
  console.error("✖ seed perfil-visitante: " + e.message);
  process.exit(1);
}
