// Cross-platform test runner: expands test/*.test.mjs in JS so Node 20 on Windows cmd.exe never receives an unexpanded literal glob.
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const testDir = path.join(root, "test");
const extraArgs = process.argv.slice(2);

const files = fs
  .readdirSync(testDir)
  .filter((name) => name.endsWith(".test.mjs"))
  .sort()
  .map((name) => path.join("test", name));

if (files.length === 0) {
  console.error("[run-tests] No *.test.mjs files found in", testDir);
  process.exit(1);
}

const res = spawnSync(process.execPath, ["--test", ...extraArgs, ...files], {
  cwd: root,
  stdio: "inherit",
});

if (res.error) {
  console.error("[run-tests] Failed to launch node --test:", res.error);
  process.exit(1);
}
process.exit(res.status ?? 1);
