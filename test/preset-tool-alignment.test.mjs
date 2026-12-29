import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { ROWS } from "../preset-rows.js";
import { alignToolRowsFromPtcText, isToolPresetRow } from "../lib/preset-tools.js";
import { mergePresetRows } from "../lib/preset-builder.js";

const fixtures = path.join(import.meta.dirname, "fixtures", "dsh-presets");
const read = (version) => fs.readFileSync(path.join(fixtures, `dsh-v${version}-ptc.yml`), "utf8");
const ids = (rows) =>
  rows.map((r) => {
    let off = Boolean(r.disabled);
    if (process.platform !== "win32") {
      if (r.id === "tool-bash") off = false;
      else if (r.id === "tool-pwsh") off = true;
    }
    return r.id + (off ? "(off)" : "");
  });

const EXPECTED = {
  "0.1.7-alpha.1": "tool-bash(off) tool-pwsh tool-fs tool-fs-search tool-jobs tool-skill tool-goal delegation tool-ask-user tool-todo tool-web tool-presentation present tool-plugin-manager(off)",
  "0.2.1-rc.1": "tool-bash(off) tool-pwsh tool-fs tool-fs-search tool-jobs tool-schedule tool-skill tool-goal delegation tool-ask-user tool-todo tool-web tool-presentation present tool-plugin-manager(off) tool-plugin-market(off)",
  "0.2.2-rc.2": "tool-bash(off) tool-pwsh tool-fs tool-fs-search tool-jobs tool-schedule tool-skill tool-goal delegation tool-ask-user tool-todo tool-web tool-executor-ptc present tool-office tool-plugin-manager(off) tool-plugin-market(off)",
  "0.2.3-alpha.3": "tool-bash(off) tool-pwsh tool-fs tool-fs-search tool-jobs tool-schedule tool-skill tool-goal delegation tool-ask-user tool-todo tool-web tool-registry-ptc present tool-document tool-plugin-manager(off) tool-plugin-market(off)",
  "0.3.0-alpha.1": "tool-bash(off) tool-pwsh tool-fs tool-fs-search tool-jobs tool-schedule tool-skill tool-goal delegation tool-ask-user tool-todo tool-web tool-registry-ptc present tool-document tool-plugin-manager(off) tool-plugin-market(off)",
  "0.4.0-rc.2": "tool-bash(off) tool-pwsh tool-fs tool-fs-search tool-jobs tool-schedule tool-skill tool-goal tool-subagent-control tool-subagent tool-subagent-fork tool-ask-user tool-todo tool-web tool-registry-ptc present tool-document tool-plugin-manager(off) tool-plugin-market(off)",
  "0.4.1-alpha.1": "tool-bash(off) tool-pwsh tool-fs tool-fs-search tool-jobs tool-cua tool-schedule tool-skill tool-goal tool-subagent-control tool-subagent tool-subagent-fork tool-ask-user tool-todo tool-web tool-registry-ptc tool-cordis present tool-document tool-plugin-manager(off) tool-plugin-market(off)",
};

for (const [version, expected] of Object.entries(EXPECTED)) {
  test(`DSH ${version}: all preset tools align to built-in ptc agent mode`, () => {
    const rows = alignToolRowsFromPtcText(read(version), null);
    assert.equal(ids(rows).join(" "), expected);
    // The parser must not pick up non-tool rows (persona / instructions / planning / compaction).
    assert.ok(rows.every((r) => isToolPresetRow(r)));
    assert.ok(!rows.some((r) => ["persona", "agent-instructions", "progress-updates", "time-context", "skill-filesystem", "command-goal", "planning", "compaction"].includes(r.id)));
  });
}

test("tool alignment never changes plugin persona, prompts or non-tool rows", () => {
  const originalNonTools = ROWS.filter((r) => !isToolPresetRow(r));
  for (const version of Object.keys(EXPECTED)) {
    const tools = alignToolRowsFromPtcText(read(version), null);
    const merged = mergePresetRows(tools);
    const mergedNonTools = merged.filter((r) => !isToolPresetRow(r));
    assert.deepEqual(mergedNonTools.map((r) => r.id).sort(), originalNonTools.map((r) => r.id).sort());
    for (const original of originalNonTools) {
      const next = mergedNonTools.find((r) => r.id === original.id);
      assert.deepEqual(next, original, `${version} changed non-tool row ${original.id}`);
    }
    // Every plugin preset is derived from the same merged rows, so all five share the tool set.
    assert.equal(merged[merged.length - 1].id, "armor-genn");
  }
});

test("0.4.1 ptc-exposed cua and cordis are present, legacy worker tools come from the host roster", () => {
  const latest = alignToolRowsFromPtcText(read("0.4.1-alpha.1"), null);
  assert.ok(latest.some((r) => r.id === "tool-cua" && r.config && r.config.exposedTool === "cua"));
  assert.ok(latest.some((r) => r.id === "tool-cordis"));
  assert.ok(latest.some((r) => r.id === "tool-registry-ptc"));
  const older = alignToolRowsFromPtcText(read("0.2.2-rc.2"), null);
  assert.ok(older.some((r) => r.id === "tool-executor-ptc"));
  assert.ok(older.some((r) => r.id === "tool-office"));
  assert.ok(!older.some((r) => r.id === "tool-registry-ptc"));
});

test("plugin-manager stays enabled when profileContext exists", () => {
  const rows = alignToolRowsFromPtcText(read("0.4.1-alpha.1"), { get: (k) => (k === "profileContext" ? {} : undefined) });
  const manager = rows.find((r) => r.id === "tool-plugin-manager");
  assert.ok(manager);
  assert.notEqual(manager.disabled, true);
});
