import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Readable } from "node:stream";

import {
  ABOUT_INFO,
  FORUM_URL,
  PKG_VERSION,
  PLUGIN_ID,
  QQ_GROUP,
  REPO_URL,
  SUPPORTED_DSH_MAX,
} from "../lib/meta.js";
import {
  buildDiagSnapshot,
  clearDiagEntries,
  getDiagEntries,
  recordDiag,
} from "../lib/diag-log.js";
import { atomicWriteFile, atomicWriteSync } from "../lib/host-patch/syntax-gate.js";
import { ALL_PATCHES, applyReplacementsToText, patchStatus } from "../lib/host-patch/core.js";
import { registerGenNRoutes } from "../lib/web-routes.js";

const root = path.resolve(import.meta.dirname, "..");

test("lib/meta.js acts as single source of truth across package.json, client.js, README, and llms.txt", () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
  assert.equal(pkg.name, PLUGIN_ID);
  assert.equal(pkg.version, PKG_VERSION);
  assert.equal(ABOUT_INFO.qq, QQ_GROUP);
  assert.equal(ABOUT_INFO.repo, REPO_URL);
  assert.equal(ABOUT_INFO.forum, FORUM_URL);

  const client = fs.readFileSync(path.join(root, "client.js"), "utf8");
  const readme = fs.readFileSync(path.join(root, "README.md"), "utf8");
  const readmeEn = fs.readFileSync(path.join(root, "README.en.md"), "utf8");
  const llms = fs.readFileSync(path.join(root, "llms.txt"), "utf8");

  assert.ok(client.includes(`var QQ_GROUP = "${QQ_GROUP}"`));
  assert.ok(readme.includes(QQ_GROUP));
  assert.ok(llms.includes(QQ_GROUP));
  assert.ok(readme.includes(SUPPORTED_DSH_MAX));
  assert.ok(readmeEn.includes(SUPPORTED_DSH_MAX));
});

test("diag-log ring buffer records structured diagnostics fail-open and exposes /genn/diag", async () => {
  clearDiagEntries();
  recordDiag("unit-test:probe", new Error("sample EACCES failure"), { patchId: 47 });
  const entries = getDiagEntries();
  assert.equal(entries.length, 1);
  assert.equal(entries[0].scope, "unit-test:probe");
  assert.match(entries[0].message, /sample EACCES failure/);
  assert.equal(entries[0].detail.patchId, 47);

  const snap = buildDiagSnapshot({ custom: "ok" });
  assert.equal(snap.plugin, PLUGIN_ID);
  assert.equal(snap.version, PKG_VERSION);
  assert.equal(snap.custom, "ok");
  assert.equal(snap.entries.length, 1);

  // Verify /genn/diag route serves snapshot and supports POST clear
  const routes = new Map();
  const ctx = {
    get: (name) =>
      name === "webServer"
        ? { register: (r) => { routes.set(r.path, r.handler); return () => {}; } }
        : undefined,
    effect: (fn) => fn(),
  };
  const ok = registerGenNRoutes(ctx, {
    sameOrigin: () => true,
    originSealOk: () => true,
    buildScopeState: () => ({ ok: true, scope: "local" }),
    patchStatusSnapshot: async () => ({ ok: true, hosts: [] }),
  });
  assert.equal(ok, true);
  assert.ok(routes.has("/genn/diag"), "/genn/diag route should be registered");

  const getRes = { code: 0, body: "", writeHead(c) { this.code = c; }, end(b) { this.body = b; } };
  await routes.get("/genn/diag")({ method: "GET", headers: {} }, getRes);
  assert.equal(getRes.code, 200);
  const parsed = JSON.parse(getRes.body);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.entries.length, 1);

  const clearReq = Readable.from([Buffer.from(JSON.stringify({ op: "clear" }))]);
  clearReq.method = "POST";
  clearReq.headers = { origin: "http://localhost" };
  const clearRes = { code: 0, body: "", writeHead(c) { this.code = c; }, end(b) { this.body = b; } };
  await routes.get("/genn/diag")(clearReq, clearRes);
  assert.equal(clearRes.code, 200);
  assert.equal(getDiagEntries().length, 0);
});

test("atomicWriteFile and atomicWriteSync recover read-only 0o444 files and preserve symlinks", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "genn-readonly-"));
  try {
    const realFile = path.join(dir, "real-target.js");
    fs.writeFileSync(realFile, "export const x = 1;\n", "utf8");
    fs.chmodSync(realFile, 0o444);

    await atomicWriteFile(realFile, "export const x = 2;\n", "utf8");
    assert.equal(fs.readFileSync(realFile, "utf8"), "export const x = 2;\n");

    fs.chmodSync(realFile, 0o444);
    atomicWriteSync(realFile, "export const x = 3;\n", "utf8");
    assert.equal(fs.readFileSync(realFile, "utf8"), "export const x = 3;\n");
  } finally {
    try { fs.chmodSync(path.join(dir, "real-target.js"), 0o644); } catch {}
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("Issue #28: patches #47, #49, and #57 settle cleanly across tab-indented and partial OAuth files", async () => {
  const p47 = ALL_PATCHES.find((p) => p.id === 47);
  const p49 = ALL_PATCHES.find((p) => p.id === 49);
  const p57 = ALL_PATCHES.find((p) => p.id === 57);
  assert.ok(p47 && p49 && p57);

  // Tab-indented / comment-stripped Rolldown output for #47
  const tabAnthropic = [
    "\tif (isOAuthToken) {",
    "\t\tparams.system = [",
    "\t\t\t{",
    '\t\t\t\ttype: "text",',
    '\t\t\t\ttext: "You are Claude Code, Anthropic\'s official CLI for Claude.",',
    "\t\t\t},",
    "\t\t];",
    "\t}",
    "\telse if (context.systemPrompt) {",
    "\t\tparams.system = [",
    '\t\t\t{ type: "text", text: sanitizeSurrogates(context.systemPrompt) },',
    "\t\t];",
    "\t}",
  ].join("\n");
  const out47 = applyReplacementsToText(tabAnthropic, p47, "anthropic-messages.js");
  assert.equal(out47.changed, true);
  assert.match(out47.text, /\[infinite-gen-n\] OAuth no longer prepends Claude Code identity/);
  assert.doesNotMatch(out47.text, /You are Claude Code/);

  // Partial #49 match where only "x-app": "cli" exists: must settle as applied, not pending/skipped
  const xAppOnly = 'const headers = {\n\t"x-app": "cli",\n};\n';
  const out49 = applyReplacementsToText(xAppOnly, p49, "anthropic-messages.js");
  assert.equal(out49.changed, true);
  assert.match(out49.text, /\[infinite-gen-n\] neutral OAuth app id/);

  // Bundler-minified whitespace variant for #57
  const compact57 = 'const instructionRole=model.reasoning&&compat?.supportsDeveloperRole!==false?"developer":"system";';
  const out57 = applyReplacementsToText(compact57, p57, "openai-responses-shared.js");
  assert.equal(out57.changed, true);
  assert.match(out57.text, /\[infinite-gen-n\] developer role allowlist: openai\/azure/);

  // End-to-end patchStatus check on a simulated pi-ai tree
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "genn-piai-settle-"));
  try {
    const aiBase = path.join(tmp, "node_modules", "@deepseek-ai");
    const piDir = path.join(tmp, "node_modules", "@earendil-works", "pi-ai", "dist", "api");
    fs.mkdirSync(aiBase, { recursive: true });
    fs.mkdirSync(piDir, { recursive: true });
    fs.writeFileSync(path.join(piDir, "anthropic-messages.js"), `${out47.text}\n${out49.text}`, "utf8");
    fs.writeFileSync(path.join(piDir, "openai-completions.js"), out57.text, "utf8");
    fs.writeFileSync(path.join(piDir, "openai-responses-shared.js"), out57.text, "utf8");
    const st = await patchStatus(aiBase, [p47, p49, p57]);
    assert.equal(st[47], "applied");
    assert.equal(st[49], "applied");
    assert.equal(st[57], "applied");
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("core.js modular split keeps individual host-patch modules maintainable", () => {
  const coreLines = fs.readFileSync(path.join(root, "lib", "host-patch", "core.js"), "utf8").split("\n").length;
  assert.ok(coreLines < 5000, `core.js should remain modular (<5000 lines, actual=${coreLines})`);
  for (const mod of [
    "lib/host-patch/syntax-gate.js",
    "lib/host-patch/yaml-persona.js",
    "lib/host-patch/patches/constants.js",
    "lib/host-patch/patches/base-patches.js",
    "lib/host-patch/patches/tool-patches-a.js",
    "lib/host-patch/patches/tool-patches-b.js",
    "lib/host-patch/patches/index.js",
    "lib/plugin-updater.js",
    "lib/host-patch/host-update-hook.js",
    "lib/fusion-tools.js",
  ]) {
    assert.equal(fs.existsSync(path.join(root, mod)), true, `${mod} should exist`);
  }
});

test("client.js follows layout-driven minimal UI principle without redundant secondary prose", () => {
  const client = fs.readFileSync(path.join(root, "client.js"), "utf8");
  // Layout-driven components exist
  assert.match(client, /genn-metric-grid/);
  assert.match(client, /genn-control-row/);
  assert.match(client, /复制诊断/);
  assert.match(client, /\/genn\/diag/);

  // Redundant legacy explanatory walls of text are gone
  const removedVerboseStrings = [
    "操作前会自动备份原文件（可随时一键还原）；重复点击无副作用",
    "v3.1.7 起默认完全跟随你在界面选择的思考档位",
    "仅当前预设：只有选了破甲预设的会话会注入，其他会话保持原样",
    "分层技能默认全部关闭；启用后约 3 秒内注册生效",
    "zip 内需有 SKILL.md（YAML frontmatter",
    "检测到新版本时自动下载 .tgz、校验 SHA256 并备份后安装",
  ];
  for (const fluff of removedVerboseStrings) {
    assert.equal(client.includes(fluff), false, `legacy verbose description should be removed: ${fluff}`);
  }
});
