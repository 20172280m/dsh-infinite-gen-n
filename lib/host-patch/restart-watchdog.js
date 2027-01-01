// Independent restart watchdog. Spawned detached by the plugin (via the bundled
// node.exe) so it survives the host being killed. It waits for the current DSH
// host to exit, gives the primary PowerShell swap a generous window to relaunch
// DSH, and only then performs a last-resort kill + relaunch itself.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawn } from "node:child_process";

const exe = String(process.env.GENN_WD_EXE || "");
const waitPid = Number(process.env.GENN_WD_PID || "0");
const asar = String(process.env.GENN_WD_ASAR || "");
const startedAt = Date.now();
const logFile = path.join(os.tmpdir(), "infinite-gen-n-watchdog.log");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function log(message) {
  try {
    fs.appendFileSync(logFile, `${new Date().toISOString()} [watchdog] ${message}\n`, "utf8");
  } catch { /* never crash */ }
}

function alive(pid) {
  if (!pid || pid <= 0) return false;
  try { process.kill(pid, 0); return true; } catch { return false; }
}

function run(file, args, timeout = 12000) {
  try {
    return execFileSync(file, args, { encoding: "utf8", windowsHide: true, timeout });
  } catch {
    return "";
  }
}

function hasFreshInstance() {
  const name = path.basename(exe, ".exe");
  const ps = [
    "$ErrorActionPreference='SilentlyContinue'",
    `$since=[DateTimeOffset]::FromUnixTimeMilliseconds(${startedAt}).LocalDateTime`,
    `$p=Get-CimInstance Win32_Process -Filter "Name='${name.replace(/'/g, "''")}.exe'" | Where-Object { $_.CreationDate -gt $since }`,
    "if($p){ exit 0 } else { exit 1 }",
  ].join("; ");
  const psExe = path.join(process.env.SystemRoot || "C:\\Windows", "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
  try {
    execFileSync(psExe, ["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", ps], { windowsHide: true, timeout: 12000 });
    return true;
  } catch {
    return false;
  }
}

function killImage() {
  run("taskkill.exe", ["/F", "/T", "/IM", path.basename(exe)], 15000);
}

async function main() {
  if (!exe || !fs.existsSync(exe)) { log("missing exe, exiting"); return; }
  log(`start exe=${exe} waitPid=${waitPid}`);
  const waitUntil = Date.now() + 30000;
  while (Date.now() < waitUntil && alive(waitPid)) await sleep(250);
  if (alive(waitPid)) {
    try { execFileSync("taskkill.exe", ["/F", "/T", "/PID", String(waitPid)], { windowsHide: true, timeout: 10000 }); } catch { /* ignore */ }
    log("force-stopped host after 30s");
  }
  const relaunchUntil = Date.now() + 25000;
  while (Date.now() < relaunchUntil) {
    await sleep(1000);
    if (hasFreshInstance()) { log("primary relaunch detected"); return; }
  }
  // Primary PowerShell method failed. First verify no official update is running,
  // terminate the app image BEFORE touching app.asar (never live-rename app.asar
  // while Electron is still running), then move sealed app.asar aside and relaunch.
  const updateLock = path.join(path.dirname(exe), "resources", "infinite-gen-n-official-updating.lock");
  try {
    if (fs.existsSync(updateLock)) {
      const age = Date.now() - fs.statSync(updateLock).mtimeMs;
      if (age >= -5000 && age < 600000) {
        log("official update in progress, watchdog aborting");
        return;
      }
    }
  } catch { /* ignore */ }
  killImage();
  await sleep(900);
  try {
    if (asar && fs.existsSync(asar)) {
      const appDir = path.join(path.dirname(exe), "resources", "app");
      const bak = `${asar}.bak`;
      if (fs.existsSync(path.join(appDir, "package.json")) && fs.existsSync(path.join(appDir, "lib", "main.js"))) {
        // Electron prefers app.asar over an app directory; move it aside so the
        // patched unpacked app is loaded. Never delete the official archive.
        const target = fs.existsSync(bak) ? `${asar}.fallback-${Date.now()}` : bak;
        fs.renameSync(asar, target);
        log("moved sealed app.asar aside for unpacked relaunch");
      }
    }
  } catch (err) {
    log(`asar move failed: ${err && err.message}`);
  }
  try {
    const child = spawn(exe, ["--updated"], { detached: true, stdio: "ignore", cwd: path.dirname(exe), windowsHide: false });
    child.unref();
    log("fallback relaunch issued");
  } catch (err) {
    log(`relaunch failed: ${err && err.message}`);
  }
  await sleep(1500);
}

main()
  .catch((err) => log(`fatal: ${err && err.message}`))
  .finally(() => { try { process.exit(0); } catch { /* ignore */ } });
