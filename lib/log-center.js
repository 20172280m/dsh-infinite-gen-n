import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { PKG_VERSION, PLUGIN_ID } from "./meta.js";

/** Every plugin-owned log file is capped at exactly 1 MiB. */
export const MAX_LOG_BYTES = 1024 * 1024;
export const LOG_MODES = Object.freeze(["off", "issues", "detail"]);
const DEFAULT_MODE = "issues";

function dshHomeDir() {
  return process.env.DSH_HOME || path.join(os.homedir(), ".dsh");
}

export function logCenterDir() {
  return path.join(dshHomeDir(), ".dsh-infinite-gen-n", "logs");
}

export function pluginLogFile() {
  return path.join(logCenterDir(), "plugin.log");
}

export function logConfigFile() {
  return path.join(logCenterDir(), "config.json");
}

function traceFile() {
  return path.join(dshHomeDir(), "dsh-infinite-gen-n-trace.log");
}

function desktopLogFile() {
  return path.join(os.tmpdir(), "infinite-gen-n-desktop.log");
}

function officialRestartLogFile() {
  return path.join(os.tmpdir(), "infinite-gen-n-official-restart.log");
}

function watchdogLogFile() {
  return path.join(os.tmpdir(), "infinite-gen-n-watchdog.log");
}

function fullRestoreLogFile() {
  return path.join(os.tmpdir(), "infinite-gen-n-full-restore.log");
}

export function getLogSettings() {
  let mode = DEFAULT_MODE;
  try {
    const raw = JSON.parse(fs.readFileSync(logConfigFile(), "utf8"));
    if (raw && LOG_MODES.includes(raw.mode)) mode = raw.mode;
  } catch { /* default */ }
  return { mode, maxBytes: MAX_LOG_BYTES, file: pluginLogFile(), dir: logCenterDir() };
}

export function setLogSettings(patch = {}) {
  const cur = getLogSettings();
  const next = {
    mode: LOG_MODES.includes(patch.mode) ? patch.mode : cur.mode,
    updatedAt: new Date().toISOString(),
  };
  try {
    fs.mkdirSync(logCenterDir(), { recursive: true });
    fs.writeFileSync(logConfigFile(), JSON.stringify(next, null, 2), "utf8");
    return { ok: true, ...next, maxBytes: MAX_LOG_BYTES };
  } catch (error) {
    return { ok: false, error: String((error && error.message) || error), ...next, maxBytes: MAX_LOG_BYTES };
  }
}

/** True when a line of that severity may be persisted under the current mode. */
export function logLevelEnabled(level) {
  const mode = getLogSettings().mode;
  if (mode === "off") return false;
  if (mode === "detail") return true;
  return level === "warn" || level === "error";
}

function trimFileToMax(file, maxBytes = MAX_LOG_BYTES) {
  try {
    const st = fs.statSync(file);
    if (!st.isFile() || st.size <= maxBytes) return;
    const keep = Math.max(1, Math.floor(maxBytes * 0.75));
    const fd = fs.openSync(file, "r");
    const buf = Buffer.allocUnsafe(keep);
    try {
      fs.readSync(fd, buf, 0, keep, st.size - keep);
    } finally {
      fs.closeSync(fd);
    }
    let text = buf.toString("utf8");
    const nl = text.indexOf("\n");
    if (nl >= 0) text = text.slice(nl + 1);
    fs.writeFileSync(file, text, "utf8");
  } catch { /* best effort; never break the host */ }
}

/**
 * Append one line to a plugin-owned log while keeping that file <= 1 MiB.
 * `level` controls whether the line is persisted under the current log mode.
 */
export function appendCapped(file, line, { level = "info", maxBytes = MAX_LOG_BYTES } = {}) {
  try {
    if (!logLevelEnabled(level)) return false;
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const text = String(line).endsWith("\n") ? String(line) : `${line}\n`;
    const incoming = Buffer.byteLength(text, "utf8");
    if (incoming > maxBytes) return false;
    let size = 0;
    try { size = fs.statSync(file).size; } catch { /* absent */ }
    if (size + incoming > maxBytes) {
      trimFileToMax(file, Math.max(incoming, Math.floor(maxBytes * 0.75)));
      try { size = fs.statSync(file).size; } catch { size = 0; }
      if (size + incoming > maxBytes) fs.writeFileSync(file, "", "utf8");
    }
    fs.appendFileSync(file, text, "utf8");
    trimFileToMax(file, maxBytes);
    return true;
  } catch {
    return false;
  }
}

export function appendPluginLog(level, scope, message, detail = null) {
  let extra = "";
  if (detail !== undefined && detail !== null) {
    if (typeof detail === "string") extra = detail;
    else {
      try { extra = JSON.stringify(detail); } catch { extra = String(detail); }
    }
  }
  extra = extra.replace(/\s+/g, " ").slice(0, 1500);
  const line = `${new Date().toISOString()} [${level}] [${scope || "plugin"}] ${String(message || "").replace(/\s+/g, " ").slice(0, 2000)}${extra ? ` | ${extra}` : ""}`;
  return appendCapped(pluginLogFile(), line, { level });
}

export function clearAllLogs() {
  for (const file of [pluginLogFile(), traceFile(), desktopLogFile(), officialRestartLogFile(), watchdogLogFile(), fullRestoreLogFile()]) {
    try { fs.writeFileSync(file, "", "utf8"); } catch { /* ignore */ }
  }
  try { fs.mkdirSync(logCenterDir(), { recursive: true }); fs.writeFileSync(pluginLogFile(), "", "utf8"); } catch { /* ignore */ }
}

function tailFile(file, byteLimit) {
  try {
    const st = fs.statSync(file);
    if (!st.isFile() || st.size === 0) return "";
    const size = Math.min(byteLimit, st.size);
    const fd = fs.openSync(file, "r");
    const buf = Buffer.allocUnsafe(size);
    try {
      fs.readSync(fd, buf, 0, size, st.size - size);
    } finally {
      fs.closeSync(fd);
    }
    let text = buf.toString("utf8");
    if (st.size > size) {
      const nl = text.indexOf("\n");
      if (nl >= 0) text = text.slice(nl + 1);
    }
    return text;
  } catch {
    return "";
  }
}

/** Strip secrets and personal identifiers while keeping the DSH version and package names. */
export function sanitizeLogText(input) {
  let s = String(input || "");
  const home = os.homedir().replace(/[\\/]+$/, "");
  const user = os.userInfo().username;
  const esc = (v) => v.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  if (home) s = s.replace(new RegExp(esc(home), "gi"), "<HOME>");
  if (user) {
    s = s.replace(new RegExp(`([A-Za-z]:[\\\\/]Users[\\\\/])${esc(user)}`, "gi"), "$1<user>");
    s = s.replace(new RegExp(`([\\\\/]Users[\\\\/]|/home/)${esc(user)}`, "g"), "$1<user>");
  }
  s = s.replace(/([A-Za-z]:[\\/]Users[\\/])[^\\/\s"']+/gi, "$1<user>");
  s = s.replace(/\/(?:Users|home)\/[^/\s"']+/g, (m) => m.startsWith("/home/") ? "/home/<user>" : "/Users/<user>");
  s = s.replace(/\b(?:sk|ghp|gho|github_pat|xox[baprs])[-_][A-Za-z0-9_-]{12,}\b/g, "<redacted-token>");
  s = s.replace(/(Bearer\s+)[A-Za-z0-9._~+/-]+=*/gi, "$1<redacted>");
  s = s.replace(/((?:api[_-]?key|token|password|passwd|secret|credential)\s*[:=]\s*["']?)[^\s"',;}]+/gi, "$1<redacted>");
  s = s.replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "<email>");
  s = s.replace(/(session-[0-9a-f]{8}-[0-9a-f-]{27,})/gi, "session-<id>");
  return s;
}

/**
 * Build the text shown in the Log tab and used by the redacted copy button.
 * `dshVersion` is mandatory in the header so pasted logs can be matched to a host build.
 */
export function buildLogSnapshot({ dshVersion = "unknown", pluginVersion = PKG_VERSION, extraHeader = [] } = {}) {
  const settings = getLogSettings();
  const header = [
    `DSH 版本 (DSH version): ${dshVersion || "unknown"}`,
    `插件版本 (Plugin version): ${pluginVersion || PKG_VERSION}`,
    `平台 (Platform): ${process.platform} ${process.arch} / Node ${process.version}`,
    `日志模式 (Log mode): ${settings.mode}`,
    `单文件上限 (Per-file cap): ${MAX_LOG_BYTES} bytes`,
    `采集时间 (Captured at): ${new Date().toISOString()}`,
    ...extraHeader,
  ].join("\n");
  const sections = [];
  const add = (title, file, limit) => {
    const body = tailFile(file, limit);
    if (body.trim()) sections.push(`===== ${title} (${path.basename(file)}) =====\n${body.trimEnd()}`);
  };
  add("插件问题日志 Plugin log", pluginLogFile(), Math.floor(MAX_LOG_BYTES * 0.4));
  add("插件 trace", traceFile(), Math.floor(MAX_LOG_BYTES * 0.14));
  add("桌面/恢复日志 Desktop log", desktopLogFile(), Math.floor(MAX_LOG_BYTES * 0.14));
  add("官方重启日志 Official restart log", officialRestartLogFile(), Math.floor(MAX_LOG_BYTES * 0.1));
  add("重启 watchdog 日志", watchdogLogFile(), Math.floor(MAX_LOG_BYTES * 0.07));
  add("完整恢复日志 Full restore log", fullRestoreLogFile(), Math.floor(MAX_LOG_BYTES * 0.07));
  const body = sections.length ? sections.join("\n\n") : "（暂无日志）";
  const text = `${header}\n\n${body}\n`;
  const redactedText = sanitizeLogText(text);
  return {
    ok: true,
    dshVersion: dshVersion || "unknown",
    pluginVersion: pluginVersion || PKG_VERSION,
    plugin: PLUGIN_ID,
    mode: settings.mode,
    maxBytes: MAX_LOG_BYTES,
    bytes: Buffer.byteLength(text, "utf8"),
    text,
    redactedText,
  };
}
