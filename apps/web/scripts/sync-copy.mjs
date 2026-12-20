// Menyalin sumber copy bersama ke dalam app web (docs/10 4.4).
// Jalankan `pnpm --filter web sync:copy` setelah mengubah copy/eligibility.json.
import { copyFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const source = resolve(here, "../../../copy/eligibility.json");
const target = resolve(here, "../lib/copy/eligibility.data.json");

mkdirSync(dirname(target), { recursive: true });
copyFileSync(source, target);
console.log(`copied ${source} -> ${target}`);