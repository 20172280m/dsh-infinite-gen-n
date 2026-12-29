import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import {
  FORUM_URL,
  PKG_VERSION,
  PLUGIN_ID,
  QQ_GROUP,
  REPO_URL,
  SUPPORTED_DSH_MAX,
} from "../lib/meta.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SKIP_DIRS = new Set(["node_modules", ".git", ".dsh"]);
const JS_EXT = new Set([".js", ".mjs", ".cjs"]);

function collectJsFiles(dir, out = []) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(ent.name)) continue;
    const fp = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      collectJsFiles(fp, out);
    } else if (ent.isFile() && JS_EXT.has(path.extname(ent.name).toLowerCase())) {
      out.push(fp);
    }
  }
  return out;
}

const files = collectJsFiles(ROOT).sort();
let failures = 0;

for (const fp of files) {
  const rel = path.relative(ROOT, fp).replace(/\\/g, "/");
  const res = spawnSync(process.execPath, ["--check", fp], {
    cwd: ROOT,
    encoding: "utf8",
    windowsHide: true,
  });
  if (res.status !== 0) {
    failures += 1;
    console.error(`[FAIL] syntax-check: ${rel}\n${res.stderr || res.stdout}`);
  }
}

// Metadata single-source-of-truth check
function assertContains(relPath, needle, label) {
  const text = fs.readFileSync(path.join(ROOT, relPath), "utf8");
  if (!text.includes(needle)) {
    failures += 1;
    console.error(`[FAIL] meta-sync: ${relPath} missing ${label} (${needle})`);
  }
}

assertContains("package.json", `"name": "${PLUGIN_ID}"`, "PLUGIN_ID");
assertContains("package.json", `"version": "${PKG_VERSION}"`, "PKG_VERSION");
assertContains("client.js", `var QQ_GROUP = "${QQ_GROUP}"`, "client QQ_GROUP");
assertContains("client.js", `var REPO_URL = "${REPO_URL}"`, "client REPO_URL");
assertContains("client.js", `var FORUM_URL = "${FORUM_URL}"`, "client FORUM_URL");
assertContains("llms.txt", QQ_GROUP, "llms.txt QQ_GROUP");
assertContains("README.md", QQ_GROUP, "README.md QQ_GROUP");
assertContains("README.md", SUPPORTED_DSH_MAX, "README.md SUPPORTED_DSH_MAX");
assertContains("README.en.md", SUPPORTED_DSH_MAX, "README.en.md SUPPORTED_DSH_MAX");

if (failures > 0) {
  console.error(`syntax-check failed with ${failures} error(s) across ${files.length} JS modules.`);
  process.exit(1);
}

console.log(`syntax-check OK: ${files.length} JS/MJS/CJS files + metadata sync verified.`);
