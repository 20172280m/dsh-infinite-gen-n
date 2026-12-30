import fs from "node:fs";
import { findDshPresetFile } from "./dsh-version.js";

const IS_WIN = process.platform === "win32";

/* ------------------------------------------------------------------ *
 * Tiny YAML-subset reader for DSH's preset.patch.yml files.
 * Supports mappings, sequences, quoted scalars, block scalars and !!js.
 * It is intentionally dependency-free so the plugin loads on any host.
 * ------------------------------------------------------------------ */

function indentOf(line) {
  return line.length - line.trimStart().length;
}

function isBlank(line) {
  return !line || /^\s*(#.*)?$/.test(line);
}

function parseScalar(raw) {
  const s = String(raw || "").trim();
  if (!s) return "";
  if (s.startsWith("!!js")) {
    let expr = s.slice(4).trim();
    if ((expr.startsWith('"') && expr.endsWith('"')) || (expr.startsWith("'") && expr.endsWith("'"))) {
      expr = expr.slice(1, -1);
    }
    return { __js: expr };
  }
  if (s === "true") return true;
  if (s === "false") return false;
  if (s === "null" || s === "~") return null;
  if (/^-?\d+(\.\d+)?$/.test(s)) return Number(s);
  if ((s.startsWith("'") && s.endsWith("'")) || (s.startsWith('"') && s.endsWith('"'))) {
    if (s.startsWith("'")) return s.slice(1, -1).replace(/''/g, "'");
    try { return JSON.parse(s); } catch { return s.slice(1, -1); }
  }
  return s;
}

function nextContent(lines, i) {
  while (i < lines.length && isBlank(lines[i])) i += 1;
  return i;
}

function splitKey(text) {
  const m = /^([A-Za-z0-9_.-]+):(?:\s*(.*))?$/.exec(text);
  if (!m) return null;
  return { key: m[1], rest: (m[2] || "").trim() };
}

function parseMap(lines, i, indent) {
  const obj = {};
  while (true) {
    i = nextContent(lines, i);
    if (i >= lines.length) break;
    const line = lines[i];
    const ind = indentOf(line);
    if (ind < indent) break;
    if (ind > indent) { i += 1; continue; }
    if (line.trimStart().startsWith("- ")) break;
    const kv = splitKey(line.trim());
    if (!kv) { i += 1; continue; }
    i += 1;
    if (kv.rest === "|" || kv.rest === ">") {
      const block = [];
      while (i < lines.length) {
        if (!isBlank(lines[i]) && indentOf(lines[i]) <= indent) break;
        block.push(lines[i].slice(Math.min(indent + 2, lines[i].length)));
        i += 1;
      }
      obj[kv.key] = block.join(kv.rest === "|" ? "\n" : " ").trim();
      continue;
    }
    if (kv.rest !== "") {
      obj[kv.key] = parseScalar(kv.rest);
      continue;
    }
    const j = nextContent(lines, i);
    if (j >= lines.length || indentOf(lines[j]) <= ind) { obj[kv.key] = null; continue; }
    const childIndent = indentOf(lines[j]);
    const parsed = parseNode(lines, j, childIndent);
    obj[kv.key] = parsed.value;
    i = parsed.next;
  }
  return { value: obj, next: i };
}

function parseSeq(lines, i, indent) {
  const arr = [];
  while (true) {
    i = nextContent(lines, i);
    if (i >= lines.length) break;
    const line = lines[i];
    const ind = indentOf(line);
    if (ind !== indent || !line.trimStart().startsWith("-")) break;
    const rest = line.slice(ind + 1).trim();
    if (rest === "") {
      const j = nextContent(lines, i + 1);
      if (j >= lines.length || indentOf(lines[j]) <= indent) { arr.push(null); i = j; continue; }
      const parsed = parseNode(lines, j, indentOf(lines[j]));
      arr.push(parsed.value);
      i = parsed.next;
      continue;
    }
    const kv = splitKey(rest);
    if (kv) {
      const item = {};
      if (kv.rest === "") {
        const j = nextContent(lines, i + 1);
        if (j < lines.length && indentOf(lines[j]) > indent) {
          const parsed = parseNode(lines, j, indentOf(lines[j]));
          item[kv.key] = parsed.value;
          i = parsed.next;
        } else {
          item[kv.key] = null;
          i += 1;
        }
      } else {
        item[kv.key] = parseScalar(kv.rest);
        i += 1;
      }
      // Continuation keys of this sequence item live two spaces in.
      const contIndent = indent + 2;
      const j = nextContent(lines, i);
      if (j < lines.length && indentOf(lines[j]) > indent) {
        const cont = parseMap(lines, j, Math.max(contIndent, indentOf(lines[j])));
        Object.assign(item, cont.value);
        i = cont.next;
      }
      arr.push(item);
      continue;
    }
    arr.push(parseScalar(rest));
    i += 1;
  }
  return { value: arr, next: i };
}

function parseNode(lines, i, indent) {
  const line = lines[i] || "";
  if (/^\s*-(\s|$)/.test(line) && indentOf(line) === indent) return parseSeq(lines, i, indent);
  return parseMap(lines, i, indent);
}

/** Parse a DSH preset patch YAML document into plain JS values. */
export function parsePresetYaml(text) {
  const lines = String(text || "").replace(/^\uFEFF/, "").split(/\r?\n/);
  const start = nextContent(lines, 0);
  if (start >= lines.length) return [];
  const parsed = parseNode(lines, start, indentOf(lines[start]));
  return parsed.value;
}

function profileContextPresent(ctx) {
  try {
    return Boolean(ctx && typeof ctx.get === "function" && ctx.get("profileContext") !== undefined);
  } catch {
    return false;
  }
}

/** Evaluate the small subset of !!js expressions used by DSH preset files. */
export function evalPresetDisabled(value, ctx = null) {
  if (value === true) return true;
  if (value === false || value === undefined || value === null) return false;
  const expr = typeof value === "object" && value.__js !== undefined ? String(value.__js) : String(value);
  const s = expr.trim().replace(/^!!js\s*/, "").replace(/^"(.*)"$/, "$1");
  if (/^true$/.test(s)) return true;
  if (/^false$/.test(s)) return false;
  if (/^process\.platform\s*===\s*['"]win32['"]$/.test(s)) return IS_WIN;
  if (/^process\.platform\s*!==\s*['"]win32['"]$/.test(s)) return !IS_WIN;
  if (/ctx\.get\(['"]profileContext['"]\)/.test(s)) {
    const present = profileContextPresent(ctx);
    return /^\s*!/.test(s) ? !present : present;
  }
  // Unknown host-specific expression: keep the row enabled, matching DSH's default.
  return false;
}

function normalizeRow(row, ctx) {
  const out = {};
  for (const [k, v] of Object.entries(row || {})) {
    if (k === "disabled") {
      if (evalPresetDisabled(v, ctx)) out.disabled = true;
      continue;
    }
    if (Array.isArray(v)) out[k] = v.map((x) => (x && typeof x === "object" && !Array.isArray(x) ? normalizeRow(x, ctx) : x));
    else if (v && typeof v === "object" && !Array.isArray(v) && v.__js === undefined) out[k] = normalizeRowWithJs(v, ctx);
    else out[k] = v;
  }
  return out;
}

function normalizeRowWithJs(obj, ctx) {
  const out = {};
  for (const [k, v] of Object.entries(obj || {})) {
    if (k === "disabled") {
      if (evalPresetDisabled(v, ctx)) out.disabled = true;
      continue;
    }
    if (Array.isArray(v)) out[k] = v.map((x) => (x && typeof x === "object" ? normalizeRowWithJs(x, ctx) : x));
    else if (v && typeof v === "object" && v.__js === undefined) out[k] = normalizeRowWithJs(v, ctx);
    else if (v && typeof v === "object" && v.__js !== undefined) out[k] = v.__js;
    else out[k] = v;
  }
  return out;
}

/** A row is a model tool when its id/name identifies a tool package. */
export function isToolPresetRow(row) {
  if (!row || typeof row !== "object") return false;
  const id = String(row.id || "");
  const name = String(row.name || "");
  if (id === "tool-result-pruner") return false;
  if (/^tool-/.test(id)) return true;
  if (id === "present" || /dsh-tool-present/.test(name)) return true;
  if (/\/tools$/.test(name) && /plugin-/.test(name)) return true;
  if (row.group && Array.isArray(row.config)) return row.config.some(isToolPresetRow);
  return false;
}

function findPtcPreset(doc) {
  const rows = Array.isArray(doc) ? doc : [];
  const pool = [];
  const visit = (node) => {
    if (Array.isArray(node)) return node.forEach(visit);
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node.insert)) pool.push(...node.insert);
    if (node.name === "@deepseek-ai/dsh-agent-preset" && node.config && Array.isArray(node.config.plugins)) pool.push(node);
    for (const v of Object.values(node)) if (v && typeof v === "object") visit(v);
  };
  visit(rows);
  return (
    pool.find((n) => n && n.config && n.config.id === "ptc") ||
    pool.find((n) => n && n.config && Array.isArray(n.config.plugins)) ||
    null
  );
}

/**
 * Extract the tool rows of the built-in "智能体模式" (ptc) preset from a DSH
 * preset file. Non-tool rows (persona, instructions, planning, compaction...)
 * are deliberately excluded so the plugin keeps its own prompts and personas.
 */
export function alignToolRowsFromPtcText(text, ctx = null) {
  let doc;
  try { doc = parsePresetYaml(text); } catch { return []; }
  const preset = findPtcPreset(doc);
  if (!preset) return [];
  // Keep the host's PTC transport rows (tool-registry-ptc / tool-executor-ptc /
  // tool-presentation) so the model uses the single run_code tool, matching the
  // built-in 智能体模式 (ptc) preset exactly. CUA stays exposed as `cua` inside PTC.
  const rows = preset.config.plugins.filter((r) => isToolPresetRow(r));
  return rows.map((r) => normalizeRow(r, ctx));
}

/** Read the running host's ptc preset file and align all plugin presets to it. */
export function alignedToolRows(ctx = null) {
  const file = findDshPresetFile("ptc");
  if (!file) return null;
  try {
    const rows = alignToolRowsFromPtcText(fs.readFileSync(file, "utf8"), ctx);
    return rows.length > 0 ? { file, rows } : null;
  } catch {
    return null;
  }
}
