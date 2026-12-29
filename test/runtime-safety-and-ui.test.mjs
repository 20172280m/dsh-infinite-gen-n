import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8");

test("restart hardening spawns an independent watchdog and accepts renamed desktop exes", () => {
  const desktop = read("lib/host-patch/desktop.js");
  assert.match(desktop, /restart-watchdog\.js/);
  assert.match(desktop, /GENN_WD_EXE/);
  assert.match(desktop, /restart watchdog spawned/);
  assert.match(desktop, /Portable\/renamed installs/);
  assert.match(desktop, /resources", "app\.asar"/);
  assert.match(read("lib/host-patch/restart-watchdog.js"), /primary relaunch detected/);
  assert.match(read("lib/host-patch/restart-watchdog.js"), /fallback relaunch issued/);
});

test("revert button is wired to the complete recover-dsh.ps1 path", () => {
  const routes = read("lib/web-routes.js");
  assert.match(routes, /scheduleFullRestore/);
  assert.match(routes, /fullRestoreAvailable/);
  assert.match(routes, /fullRestore: true/);
  const helper = read("lib/host-patch/full-restore.js");
  assert.match(helper, /recover-dsh\.ps1/);
  assert.match(helper, /-ForceClose/);
  assert.match(helper, /Start-Process -FilePath/);
  const client = read("client.js");
  assert.match(client, /已开始完整恢复原版 DSH/);
  assert.match(client, /完整原版恢复/);
});

test("log tab exposes DSH version, 1 MiB cap, mode switch and redacted copy", () => {
  const client = read("client.js");
  assert.match(client, /function LogsTab/);
  assert.match(client, /LOGS_URL = "\/genn\/logs"/);
  assert.match(client, /DSH " \+ snap\.dshVersion/);
  assert.match(client, /复制脱敏日志/);
  assert.match(client, /仅问题日志/);
  assert.match(client, /详细日志/);
  assert.match(client, /\["logs", lang === "en" \? "Logs" : "日志"\]/);
  assert.match(client, /genn-log-view/);
  assert.match(read("lib/web-routes.js"), /\/genn\/logs/);
  assert.match(read("lib/log-center.js"), /MAX_LOG_BYTES = 1024 \* 1024/);
});

test("legacy preset ids are registered as hidden aliases for #53", () => {
  const index = read("index.js");
  for (const id of ["armor-n35", "armor-1214", "armor-supreme"]) {
    assert.ok(index.includes(`"${id}"`), `missing legacy alias ${id}`);
  }
  assert.match(index, /availability: "hidden"/);
});

test("tools are built from the live host ptc preset, not from a static prompt", () => {
  const index = read("index.js");
  assert.match(index, /buildPresetRows\(ctx\)/);
  assert.match(index, /rowsForVariant\(item\.variant, presetRows\)/);
  assert.match(read("lib/preset-tools.js"), /alignToolRowsFromPtcText/);
});
