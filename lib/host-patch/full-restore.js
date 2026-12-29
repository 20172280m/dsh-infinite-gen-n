import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

function isFile(p) {
  try { return fs.statSync(p).isFile(); } catch { return false; }
}

function exeCandidates() {
  const env = process.env;
  const out = [];
  if (env.DSH_NODE_EXECUTABLE && !/node(\.exe)?$/i.test(path.basename(env.DSH_NODE_EXECUTABLE))) out.push(env.DSH_NODE_EXECUTABLE);
  try {
    if (process.execPath && !/node(\.exe)?$/i.test(path.basename(process.execPath))) out.push(process.execPath);
  } catch { /* ignore */ }
  try {
    if (process.resourcesPath) {
      const dir = path.dirname(path.normalize(process.resourcesPath));
      out.push(path.join(dir, "DeepSeek Harness.exe"), path.join(dir, "deepseek-harness.exe"), path.join(dir, "DSH Desktop.exe"));
    }
  } catch { /* ignore */ }
  if (env.LOCALAPPDATA) {
    const dir = path.join(env.LOCALAPPDATA, "Programs", "DeepSeek Harness");
    out.push(path.join(dir, "DeepSeek Harness.exe"), path.join(dir, "deepseek-harness.exe"));
  }
  for (const arg of process.argv) {
    if (typeof arg === "string" && /[\\/]resources[\\/]app[\\/]/i.test(arg)) {
      const dir = path.dirname(path.normalize(arg.slice(0, arg.search(/[\\/]resources[\\/]app[\\/]/i))));
      out.push(path.join(dir, "DeepSeek Harness.exe"), path.join(dir, "deepseek-harness.exe"));
    }
  }
  return [...new Set(out)];
}

export function findDesktopExeForRecovery() {
  for (const cand of exeCandidates()) {
    try {
      if (!isFile(cand)) continue;
      const root = path.dirname(path.normalize(cand));
      if (fs.existsSync(path.join(root, "resources"))) return path.normalize(cand);
    } catch { /* ignore */ }
  }
  return "";
}

export function recoverScriptPath() {
  return fileURLToPath(new URL("../../recover-dsh.ps1", import.meta.url));
}

export function fullRestoreAvailable() {
  return process.platform === "win32" && isFile(recoverScriptPath());
}

function psQuote(value) {
  return "'" + String(value || "").replace(/'/g, "''") + "'";
}

/**
 * Spawn an independent PowerShell helper that waits for DSH to stop, runs the
 * real recover-dsh.ps1 (restore official app.asar, quarantine unpacked app and
 * the plugin, remove it from the profile), then relaunches the original app.
 * The helper is fully standalone so it survives the plugin directory moving.
 */
export function scheduleFullRestore({ exe = "", installDir = "", dshHome = "", profile = "" } = {}) {
  if (process.platform !== "win32") return { scheduled: false, error: "windows-only" };
  const script = recoverScriptPath();
  if (!isFile(script)) return { scheduled: false, error: "recover-script-missing" };
  const exePath = exe || findDesktopExeForRecovery();
  const install = installDir || (exePath ? path.dirname(path.normalize(exePath)) : "");
  if (!install) return { scheduled: false, error: "install-not-found" };
  const home = dshHome || process.env.DSH_HOME || path.join(os.homedir(), ".dsh");
  const prof = profile || process.env.DSH_PROFILE || "desktop";
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "genn-full-restore-"));
  const scriptCopy = path.join(tmp, "recover-dsh.ps1");
  fs.copyFileSync(script, scriptCopy);
  const logPath = path.join(os.tmpdir(), "infinite-gen-n-full-restore.log");
  const wrapper = path.join(tmp, "run-full-restore.ps1");
  const ps = [
    "$ErrorActionPreference = 'Continue'",
    "Set-Location -LiteralPath ([System.IO.Path]::GetTempPath())",
    "Start-Sleep -Milliseconds 1200",
    "$log = " + psQuote(logPath),
    "function Note([string]$m) { try { if ((Test-Path -LiteralPath $log) -and ((Get-Item -LiteralPath $log).Length -gt 1048576)) { $tail = Get-Content -LiteralPath $log -Tail 3000 -Encoding utf8; Set-Content -LiteralPath $log -Value $tail -Encoding utf8 }; Add-Content -LiteralPath $log -Value ((Get-Date).ToString('o') + ' [full-restore] ' + $m) -Encoding utf8 } catch {} }",
    "Note 'begin helper'",
    "$code = 1",
    "try { $out = & " + psQuote(scriptCopy) + " -InstallDir " + psQuote(install) + " -DshHome " + psQuote(home) + " -Profile " + psQuote(prof) + " -ForceClose 2>&1; $code = $LASTEXITCODE; Note ('recover exit=' + $code + ' ' + (($out | Out-String) -replace '\\s+', ' ')) } catch { Note ('recover threw: ' + $_.Exception.Message) }",
    "if ($code -eq 0 -and " + psQuote(exePath || "") + " -ne '') { try { if (Test-Path -LiteralPath " + psQuote(exePath || "") + ") { Start-Sleep -Milliseconds 800; Start-Process -FilePath " + psQuote(exePath || "") + " -WorkingDirectory " + psQuote(install) + "; Note ('relaunched ' + " + psQuote(exePath || "") + ") } } catch { Note ('relaunch failed: ' + $_.Exception.Message) } }",
    "Note 'helper done'",
  ].join("\r\n");
  fs.writeFileSync(wrapper, "\ufeff" + ps, "utf8");
  const psExe = path.join(process.env.SystemRoot || "C:\\Windows", "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
  const psBin = isFile(psExe) ? psExe : "powershell.exe";
  const child = spawn(psBin, ["-NoProfile", "-ExecutionPolicy", "Bypass", "-WindowStyle", "Hidden", "-File", wrapper], {
    detached: true,
    stdio: "ignore",
    windowsHide: true,
    shell: false,
    cwd: tmp,
    env: { ...process.env, GENN_FULL_RESTORE: "1" },
  });
  child.on("error", () => {});
  child.unref();
  return { scheduled: true, log: logPath, installDir: install, script, wrapper, pid: child.pid || 0 };
}
