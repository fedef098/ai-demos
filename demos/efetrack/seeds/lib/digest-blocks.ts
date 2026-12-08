// Prints the Monday digest exactly as efetrack builds it, from the data on stdin.
// Runs inside the efetrack checkout (cwd), with `--conditions=react-server`:
//   node --conditions=react-server --import tsx <this file> < data.json
import { readFileSync } from "node:fs";
import { join } from "node:path";

const input = JSON.parse(readFileSync(0, "utf8")) as {
  project: { name: string; slug: string };
  weekStart: string;
  data: unknown;
};
const { digestMessage } = (await import(join(process.cwd(), "src/services/digestService.ts"))) as {
  digestMessage: (project: unknown, weekStart: Date, data: never) => unknown;
};
const message = digestMessage(input.project, new Date(input.weekStart), input.data as never);
process.stdout.write(JSON.stringify(message));
