// The fictional videos the demo uploads, WITH a voice, so production's job really
// transcribes them (the «videos» demo shows that transcript and searches it).
//
// The screen is drawn with ffmpeg; the voice is Kokoro (local, free, a different
// voice from the demo's narration so it reads as Camila talking over her video).
// Each line is placed at its second: the «videos» demo searches «hoja de errores»,
// said at 0:20 of the Excel video, right when the downloaded file shows.

import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const SYNTH = join(HERE, "../../../../plugins/demofed/skills/demofed/runner/kokoro_synth.py");
const PY = join(process.env.DEMO_VOICE_VENV ?? join(process.env.HOME, ".cache", "demo-voice-venv"), "bin", "python");
const F = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf";
const FB = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf";

const t = (text, font, color, size, x, y, enable) =>
  `drawtext=fontfile=${font}:text='${text}':fontcolor=${color}:fontsize=${size}:x=${x}:y=${y}${enable ? `:enable='${enable}'` : ""}`;

const header = (title) => [
  "drawbox=x=0:y=0:w=1280:h=64:color=0x0f3d3a:t=fill",
  t(title, FB, "white", 26, 32, 18),
  "drawbox=x=40:y=100:w=1200:h=560:color=white:t=fill",
];

export const VIDEOS = {
  excel: {
    seconds: 30,
    filename: "exportar-a-excel.mp4",
    screen: [
      ...header("Transportes del Sur · Importador de maestros"),
      t("Importación del 3 de diciembre", FB, "0x1f2937", 30, 72, 130),
      t("1.240 filas importadas · 0 errores", F, "0x15803d", 24, 72, 178),
      "drawbox=x=72:y=230:w=1136:h=44:color=0xe5e7eb:t=fill",
      t("Código        Razón social                    CUIT              Alta", FB, "0x374151", 20, 88, 242),
      t("C-0001        Frigorífico Las Lomas SA        30-71234567-1     02/12", F, "0x374151", 20, 88, 292),
      t("C-0002        Distribuidora Norte SRL         30-70987654-3     02/12", F, "0x374151", 20, 88, 332),
      t("C-0003        Lácteos del Valle SA            30-69876543-9     01/12", F, "0x374151", 20, 88, 372),
      "drawbox=x=900:y=128:w=300:h=60:color=0x0f766e:t=fill:enable='gte(t,8)'",
      t("Exportar a Excel", FB, "white", 26, 950, 144, "gte(t,8)"),
      "drawbox=x=896:y=124:w=308:h=68:color=0xf59e0b:t=4:enable='between(t,11,14)'",
      "drawbox=x=72:y=470:w=1136:h=150:color=0xf1f5f9:t=fill:enable='between(t,13,19.99)'",
      t("Generando resultado-importacion.xlsx…", F, "0x334155", 26, 110, 530, "between(t,13,19.99)"),
      "drawbox=x=72:y=470:w=1136:h=150:color=0xdcfce7:t=fill:enable='gte(t,20)'",
      t("✓ resultado-importacion.xlsx descargado", FB, "0x166534", 30, 110, 505, "gte(t,20)"),
      t("Hoja Clientes y hoja Errores · listo para mandar a administración", F, "0x166534", 22, 110, 560, "gte(t,20)"),
    ],
    lines: [
      [1, "Este es el importador de Transportes del Sur, con mil doscientas cuarenta filas importadas."],
      [8.5, "Agregué el botón Exportar a Excel."],
      [13, "Al tocarlo, se genera el archivo con el resultado."],
      [20, "Ya está descargado. Trae la hoja de clientes y la hoja de errores, listo para administración."],
    ],
  },
  cuit: {
    seconds: 18,
    filename: "cuit-duplicados.mp4",
    screen: [
      ...header("Transportes del Sur · Importador de maestros"),
      t("Validación de CUIT", FB, "0x1f2937", 30, 72, 130),
      "drawbox=x=72:y=230:w=1136:h=44:color=0xe5e7eb:t=fill",
      t("Fila    Razón social                    CUIT", FB, "0x374151", 20, 88, 242),
      t("212     Distribuidora Norte SRL         30-70987654-3", F, "0x374151", 20, 88, 292),
      "drawbox=x=72:y=320:w=1136:h=44:color=0xfee2e2:t=fill:enable='gte(t,7)'",
      t("214     Distribuidora del Norte SRL     30-70987654-3   ← CUIT repetido", F, "0xb91c1c", 20, 88, 332, "gte(t,7)"),
    ],
    lines: [
      [1, "El importador ahora valida los CUIT antes de guardar."],
      [7, "Si uno viene repetido, marca la fila y no la importa dos veces."],
    ],
  },
  alta: {
    seconds: 15,
    filename: "fecha-de-alta.mp4",
    screen: [
      ...header("Transportes del Sur · Clientes"),
      "drawbox=x=72:y=150:w=1136:h=44:color=0xe5e7eb:t=fill",
      t("Razón social                    CUIT              Fecha de alta ▼", FB, "0x374151", 20, 88, 162),
      t("Lácteos del Valle SA            30-69876543-9     01/12/2026", F, "0x374151", 20, 88, 212),
      t("Frigorífico Las Lomas SA        30-71234567-1     28/11/2026", F, "0x374151", 20, 88, 252),
      t("Agroinsumos Pampa SRL           33-71122334-9     20/11/2026", F, "0x374151", 20, 88, 292),
    ],
    lines: [
      [1, "El listado de clientes ahora muestra la fecha de alta de cada uno."],
      [7, "Y se puede ordenar por esa columna."],
    ],
  },
};

/** Builds `kind` into `out` (mp4 with AAC audio). */
export function makeTalkingVideo(kind, out) {
  const v = VIDEOS[kind];
  if (!v) throw new Error(`unknown video ${kind}`);
  const dir = mkdtempSync(join(tmpdir(), "efetrackdemo-voice-"));
  try {
    const items = v.lines.map(([, text], i) => ({ text, out: join(dir, `l${i}.wav`) }));
    execFileSync(PY, [SYNTH], { input: JSON.stringify({ voice: "ef_dora", lang: "e", items }), stdio: ["pipe", "ignore", "inherit"] });
    const inputs = ["-f", "lavfi", "-i", `color=c=0xf3f4f6:s=1280x720:r=25:d=${v.seconds}`];
    for (const it of items) inputs.push("-i", it.out);
    const mixes = v.lines.map(([at], i) => `[${i + 1}:a]adelay=${Math.round(at * 1000)}:all=1[a${i}]`);
    const filter = [
      `[0:v]${v.screen.join(",")}[v]`,
      ...mixes,
      `${v.lines.map((_, i) => `[a${i}]`).join("")}amix=inputs=${v.lines.length}:normalize=0,apad,atrim=0:${v.seconds}[a]`,
    ].join(";");
    const script = join(dir, "filter.txt");
    writeFileSync(script, filter);
    execFileSync("nice", ["-n", "15", "ffmpeg", "-loglevel", "error", "-y", ...inputs, "-filter_complex_script", script,
      "-map", "[v]", "-map", "[a]", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "128k",
      "-t", String(v.seconds), "-movflags", "+faststart", out], { stdio: "inherit" });
    return v;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  makeTalkingVideo(process.argv[2], process.argv[3]);
}
