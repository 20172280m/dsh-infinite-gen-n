import os from "node:os";
import { PKG_VERSION, PLUGIN_ID } from "./meta.js";
import { appendPluginLog } from "./log-center.js";
import { currentDshVersion } from "./dsh-version.js";

const MAX_DIAG_ENTRIES = 60;
const ring = [];
let seq = 0;

function formatErrorMessage(err) {
  if (!err) return "unknown";
  if (typeof err === "string") return err.slice(0, 500);
  const code = err.code ? `[${err.code}] ` : "";
  const msg = err.message || String(err);
  return `${code}${msg}`.slice(0, 500);
}

/**
 * Fail-open structured diagnostic recorder.
 * Replaces silent empty `catch {}` blocks without ever throwing or crashing the host.
 */
export function recordDiag(scope, err, detail = null) {
  try {
    seq += 1;
    const entry = {
      seq,
      at: new Date().toISOString(),
      scope: String(scope || "unknown"),
      message: formatErrorMessage(err),
      ...(detail && typeof detail === "object" ? { detail } : detail != null ? { detail: String(detail) } : {}),
    };
    ring.push(entry);
    if (ring.length > MAX_DIAG_ENTRIES) {
      ring.splice(0, ring.length - MAX_DIAG_ENTRIES);
    }
    // Persist issue-level diagnostics (subject to the 1 MiB cap and log mode).
    appendPluginLog("error", entry.scope, entry.message, detail);
    return entry;
  } catch {
    return null;
  }
}

/** Informational trace line; only persisted in "detail" log mode. */
export function recordInfo(scope, message, detail = null) {
  try {
    appendPluginLog("info", scope || "plugin", message, detail);
  } catch { /* never break the host */ }
}

export function getDiagEntries(limit = MAX_DIAG_ENTRIES) {
  const n = Math.max(0, Math.min(MAX_DIAG_ENTRIES, Number(limit) || MAX_DIAG_ENTRIES));
  return ring.slice(-n);
}

export function clearDiagEntries() {
  ring.length = 0;
}

export function buildDiagSnapshot(extra = {}) {
  return {
    plugin: PLUGIN_ID,
    version: PKG_VERSION,
    dshVersion: currentDshVersion().version || "unknown",
    platform: process.platform,
    arch: process.arch,
    node: process.version,
    release: os.release(),
    capturedAt: new Date().toISOString(),
    count: ring.length,
    ...extra,
    entries: getDiagEntries(),
  };
}
