import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const logCenter = await import("../lib/log-center.js");

test("log center caps every plugin log file at 1 MiB", () => {
  assert.equal(logCenter.MAX_LOG_BYTES, 1024 * 1024);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "genn-log-"));
  const prev = process.env.DSH_HOME;
  try {
    process.env.DSH_HOME = tmp;
    logCenter.setLogSettings({ mode: "detail" });
    const file = logCenter.pluginLogFile();
    const chunk = "x".repeat(900) + "\n";
    for (let i = 0; i < 1500; i++) logCenter.appendCapped(file, chunk, { level: "info" });
    const size = fs.statSync(file).size;
    assert.ok(size > 0, "log must contain data");
    assert.ok(size <= 1024 * 1024, `log must stay <= 1 MiB, got ${size}`);
    assert.ok(size > 700 * 1024, "log should keep a useful tail instead of becoming empty");
  } finally {
    if (prev === undefined) delete process.env.DSH_HOME;
    else process.env.DSH_HOME = prev;
  }
});

test("log modes persist issues only, detailed or nothing", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "genn-log-mode-"));
  const prev = process.env.DSH_HOME;
  try {
    process.env.DSH_HOME = tmp;
    const file = logCenter.pluginLogFile();

    logCenter.setLogSettings({ mode: "issues" });
    assert.equal(logCenter.appendCapped(file, "info-line", { level: "info" }), false);
    assert.equal(logCenter.appendCapped(file, "warn-line", { level: "warn" }), true);
    assert.equal(logCenter.appendCapped(file, "error-line", { level: "error" }), true);
    let text = fs.readFileSync(file, "utf8");
    assert.match(text, /warn-line/);
    assert.match(text, /error-line/);
    assert.ok(!text.includes("info-line"));

    logCenter.setLogSettings({ mode: "detail" });
    assert.equal(logCenter.appendCapped(file, "detail-line", { level: "info" }), true);
    text = fs.readFileSync(file, "utf8");
    assert.match(text, /detail-line/);

    logCenter.setLogSettings({ mode: "off" });
    assert.equal(logCenter.appendCapped(file, "off-line", { level: "error" }), false);
    assert.ok(!fs.readFileSync(file, "utf8").includes("off-line"));
    assert.equal(logCenter.getLogSettings().mode, "off");
    logCenter.setLogSettings({ mode: "issues" });
  } finally {
    if (prev === undefined) delete process.env.DSH_HOME;
    else process.env.DSH_HOME = prev;
  }
});

test("log snapshot and redacted copy always carry the current DSH version", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "genn-log-snap-"));
  const prev = process.env.DSH_HOME;
  try {
    process.env.DSH_HOME = tmp;
    logCenter.setLogSettings({ mode: "detail" });
    logCenter.appendPluginLog("error", "test", "Authorization: Bearer secret-token-1234567890 at C:\\Users\\alice\\work", "sk-abcdefghijklmnopqrstuvwxyz user alice@example.com");
    const snap = logCenter.buildLogSnapshot({ dshVersion: "0.4.1-alpha.1" });
    assert.equal(snap.dshVersion, "0.4.1-alpha.1");
    assert.match(snap.text, /DSH 版本 \(DSH version\): 0\.4\.1-alpha\.1/);
    assert.match(snap.redactedText, /DSH 版本 \(DSH version\): 0\.4\.1-alpha\.1/);
    assert.ok(!snap.redactedText.includes("secret-token-1234567890"));
    assert.ok(!snap.redactedText.includes("sk-abcdefghijklmnopqrstuvwxyz"));
    assert.ok(!snap.redactedText.includes("alice@example.com"));
    assert.match(snap.redactedText, /<redacted>/);
    assert.equal(snap.maxBytes, 1024 * 1024);
  } finally {
    if (prev === undefined) delete process.env.DSH_HOME;
    else process.env.DSH_HOME = prev;
  }
});
