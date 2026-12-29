import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PKG_VERSION, PLUGIN_ID } from "../lib/meta.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const MANIFEST_NAME = "MANIFEST-SHA256.txt";
const SKIP_DIRS = new Set(["node_modules", ".git", ".github", "test"]);

function walk(dir, out = []) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(ent.name)) continue;
    const fp = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      walk(fp, out);
    } else if (ent.isFile() && ent.name !== MANIFEST_NAME && ent.name !== ".gitignore") {
      out.push(fp);
    }
  }
  return out;
}

const entries = walk(ROOT)
  .map((fp) => {
    const rel = path.relative(ROOT, fp).replace(/\\/g, "/");
    const buf = fs.readFileSync(fp);
    const sha = createHash("sha256").update(buf).digest("hex");
    return { rel, size: buf.length, sha };
  })
  .sort((a, b) => a.rel.localeCompare(b.rel));

const lines = [
  `# ${PLUGIN_ID} v${PKG_VERSION} - per-file SHA256 manifest`,
  "# format: <sha256>  <size-bytes>  <relative-path>",
  ...entries.map((e) => `${e.sha}  ${e.size}  ${e.rel}`),
  "",
];

fs.writeFileSync(path.join(ROOT, MANIFEST_NAME), lines.join("\n"), "utf8");
console.log(`Updated ${MANIFEST_NAME} (${entries.length} files, v${PKG_VERSION}).`);
