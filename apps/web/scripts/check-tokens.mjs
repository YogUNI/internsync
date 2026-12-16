#!/usr/bin/env node
/**
 * Fail when a raw hex colour appears in web source. All colour must come from
 * design/tokens.css (docs/10 2.1). Token definitions live outside apps/web.
 */
import { readdirSync, readFileSync } from "node:fs";
import { extname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const WEB_ROOT = fileURLToPath(new URL("..", import.meta.url));
const SCAN_DIRS = ["app", "components", "lib"];
const EXTENSIONS = new Set([".ts", ".tsx", ".js", ".jsx", ".mjs", ".css"]);
const HEX = /#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\b/g;

function* walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "node_modules" || entry.name.startsWith(".")) continue;
      yield* walk(path);
    } else {
      yield path;
    }
  }
}

const hits = [];
for (const dir of SCAN_DIRS) {
  let files;
  try {
    files = [...walk(join(WEB_ROOT, dir))];
  } catch {
    continue;
  }
  for (const file of files) {
    if (!EXTENSIONS.has(extname(file))) continue;
    const lines = readFileSync(file, "utf8").split(/\r?\n/);
    lines.forEach((line, index) => {
      const matches = line.match(HEX);
      if (matches) {
        hits.push({
          file: relative(WEB_ROOT, file).split(sep).join("/"),
          line: index + 1,
          matches,
        });
      }
    });
  }
}

if (hits.length === 0) {
  console.log(`check-tokens: OK (${SCAN_DIRS.join(", ")})`);
  process.exit(0);
}

console.error(
  "check-tokens: warna hex tidak diizinkan di apps/web; pakai token design/tokens.css.",
);
for (const hit of hits) {
  console.error(`  ${hit.file}:${hit.line} → ${hit.matches.join(", ")}`);
}
process.exit(1);
