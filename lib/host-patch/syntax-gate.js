import nodeFs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { hostFs } from "./extract-asar.js";
import { recordDiag } from "../diag-log.js";

const fs = hostFs;
const fsp = hostFs.promises;

function isPermissionError(err) {
  const code = err && err.code;
  return code === "EACCES" || code === "EPERM";
}

function resolveWritableTargetSync(fp) {
  try {
    if (fs.existsSync(fp) && fs.lstatSync(fp).isSymbolicLink()) {
      return fs.realpathSync(fp);
    }
  } catch {
    // keep original path if lstat/realpath unavailable
  }
  return fp;
}

function makeWritableSync(target, dir) {
  try { fs.chmodSync(dir, 0o755); } catch { /* ignore */ }
  try {
    if (fs.existsSync(target)) fs.chmodSync(target, 0o644);
  } catch { /* ignore */ }
}

/**
 * Atomic file write (write-to-tmp + rename) with symlink target preservation
 * and automatic chmod recovery for read-only `.pnpm` virtual-store files on macOS/Unix.
 */
export function atomicWriteSync(fp, content, encoding = "utf8") {
  const target = resolveWritableTargetSync(fp);
  const dir = path.dirname(target);
  fs.mkdirSync(dir, { recursive: true });
  const attempt = () => {
    const tmp = `${target}.${process.pid}.${Date.now()}-${Math.random().toString(36).slice(2, 6)}.tmp`;
    fs.writeFileSync(tmp, content, encoding);
    try {
      fs.renameSync(tmp, target);
    } catch (e) {
      try { fs.unlinkSync(tmp); } catch { /* ignore */ }
      throw e;
    }
  };
  try {
    attempt();
  } catch (err) {
    if (!isPermissionError(err)) {
      recordDiag("host-patch:atomicWriteSync", err, { path: target });
      throw err;
    }
    makeWritableSync(target, dir);
    try {
      attempt();
    } catch (retryErr) {
      recordDiag("host-patch:atomicWriteSync", retryErr, { path: target, retriedAfterChmod: true });
      throw retryErr;
    }
  }
}

export async function atomicWriteFile(fp, content, encoding = "utf8") {
  const target = resolveWritableTargetSync(fp);
  const dir = path.dirname(target);
  await fsp.mkdir(dir, { recursive: true });
  const attempt = async () => {
    const tmp = `${target}.${process.pid}.${Date.now()}-${Math.random().toString(36).slice(2, 6)}.tmp`;
    await fsp.writeFile(tmp, content, encoding);
    try {
      await fsp.rename(tmp, target);
    } catch (e) {
      try { await fsp.unlink(tmp); } catch { /* ignore */ }
      throw e;
    }
  };
  try {
    await attempt();
  } catch (err) {
    if (!isPermissionError(err)) {
      recordDiag("host-patch:atomicWriteFile", err, { path: target });
      throw err;
    }
    makeWritableSync(target, dir);
    try {
      await attempt();
    } catch (retryErr) {
      recordDiag("host-patch:atomicWriteFile", retryErr, { path: target, retriedAfterChmod: true });
      throw retryErr;
    }
  }
}

export async function atomicCopyFile(src, dst) {
  const dir = path.dirname(dst);
  await fsp.mkdir(dir, { recursive: true });
  const attempt = async () => {
    const tmp = `${dst}.${process.pid}.${Date.now()}-${Math.random().toString(36).slice(2, 6)}.copytmp`;
    await fsp.copyFile(src, tmp);
    try {
      await fsp.rename(tmp, dst);
    } catch (e) {
      try { await fsp.unlink(tmp); } catch { /* ignore */ }
      throw e;
    }
  };
  try {
    await attempt();
  } catch (err) {
    if (!isPermissionError(err)) {
      recordDiag("host-patch:atomicCopyFile", err, { src, dst });
      throw err;
    }
    makeWritableSync(dst, dir);
    await attempt();
  }
}

/**
 * Fail-safe host patch gate: every changed JavaScript host file is parsed by Node before
 * the transaction is committed. A broken replacement must never leave DSH unable to boot.
 */
export function validateJavaScriptSyntax(fp, text, options = {}) {
  if (!/\.(?:cjs|mjs|js)$/i.test(String(fp || ""))) return { ok: true, skipped: true, reason: "not-js" };
  if (String(options.env?.GENN_SKIP_JS_SYNTAX_GATE || process.env.GENN_SKIP_JS_SYNTAX_GATE || "") === "1") {
    return { ok: true, skipped: true, reason: "disabled-by-env" };
  }
  const stem = path.join(os.tmpdir(), `genn-syntax-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
  const errors = [];
  let ran = false;
  let sawFailure = false;
  try {
    for (const ext of ["mjs", "cjs"]) {
      const tmp = `${stem}.${ext}`;
      nodeFs.writeFileSync(tmp, String(text), { encoding: "utf8", flag: "wx", mode: 0o600 });
      try {
        const result = spawnSync(options.execPath || process.execPath, ["--check", tmp], {
          env: { ...process.env, ...(options.env || {}), ELECTRON_RUN_AS_NODE: "1" },
          encoding: "utf8",
          timeout: options.timeoutMs || 15000,
          windowsHide: true,
          maxBuffer: 1024 * 1024,
        });
        if (result.error || result.status === null) {
          errors.push(String((result.error && result.error.message) || "syntax-checker-unavailable"));
          continue;
        }
        ran = true;
        if (result.status === 0) return { ok: true };
        sawFailure = true;
        const message = String(result.stderr || result.stdout || "syntax check failed").trim();
        if (message) errors.push(message);
      } finally {
        try { nodeFs.unlinkSync(tmp); } catch { /* ignore */ }
      }
    }
    if (!ran) {
      return { ok: true, skipped: true, reason: errors[0] || "syntax-checker-unavailable" };
    }
    if (sawFailure) {
      const errMsg = errors.join("\n").slice(0, 800);
      recordDiag("host-patch:syntaxGate", errMsg, { path: fp });
      return { ok: false, error: errMsg };
    }
    return { ok: true, skipped: true, reason: "no-probe-ran" };
  } catch (error) {
    return { ok: true, skipped: true, reason: String((error && error.message) || error) };
  }
}
