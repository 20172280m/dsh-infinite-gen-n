import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const ROOT = path.resolve(import.meta.dirname, "..");

test("index.js: startup upgrade marker does not silently auto-patch or restart by default", () => {
  const src = fs.readFileSync(path.join(ROOT, "index.js"), "utf8");
  assert.match(src, /if \(process\.env\.GEN4_AUTO_REAPPLY === "1"\)/);
  assert.match(src, /trace\("upgrade-marker-cleared"/);
  assert.match(src, /armor:upgradeMarkerCleared/);
});

test("index.js: patchApplyAll rolls back newly extracted app/ when any host patch fails", () => {
  const src = fs.readFileSync(path.join(ROOT, "index.js"), "utf8");
  const idx = src.indexOf("function patchApplyAll(");
  assert.ok(idx >= 0, "patchApplyAll should exist");
  const slice = src.slice(idx, idx + 6500);
  assert.match(slice, /const anyHostError = hosts\.some\(\(h\) => Boolean\(h && h\.error\)\)/);
  assert.match(slice, /core\.restoreSealedExtract\(unpackedDesktop\.appDir, unpackedDesktop\.prev\)/);
  assert.match(slice, /!anyHostError/);
});

test("lib/host-patch/core.js: win32 never live-renames app.asar in-process while Electron runs", () => {
  const src = fs.readFileSync(path.join(ROOT, "lib/host-patch/core.js"), "utf8");
  const idx = src.indexOf("export function scheduleSealedDesktopRestart(");
  assert.ok(idx >= 0, "scheduleSealedDesktopRestart should exist");
  const slice = src.slice(idx, idx + 1500);
  assert.match(slice, /if \(process\.platform === "win32"\)/);
  const win32Pos = slice.indexOf('if (process.platform === "win32")');
  const renamePos = slice.indexOf("renameAsarAside(handoff.asar)");
  assert.ok(win32Pos >= 0 && renamePos > win32Pos, "win32 branch must return before live renameAsarAside");
  assert.match(slice.slice(win32Pos, renamePos), /desktop\.scheduleAsarRenameWhenIdle/);
});

test("lib/host-patch/desktop.js: ASAR_SWAP_PS1 protects official installers and aborts Move-Item if DSH is still alive", () => {
  const src = fs.readFileSync(path.join(ROOT, "lib/host-patch/desktop.js"), "utf8");
  assert.match(src, /\$installerNameRx = 'unins\|uninstall\|setup\|install\|updater\|elevate'/);
  assert.match(src, /\[string\]\$_\.ProcessName -match \$installerNameRx/);
  assert.match(src, /\[string\]\$_\.Name -match \$installerNameRx/);
  assert.match(src, /\$stillAlive = @\(Get-Process/);
  assert.match(src, /if \(\$stillAlive\.Count -gt 0\)/);
  assert.match(src, /Join-Path \$appDir 'lib\\\\main\.js'/);

  if (process.platform === "win32") {
    const start = src.indexOf("const ASAR_SWAP_PS1 = [");
    const end = src.indexOf('].join("\\r\\n");', start);
    assert.ok(start >= 0 && end > start, "ASAR_SWAP_PS1 literal should be found");
    const ps1Lines = Function(`return ${src.slice(start + "const ASAR_SWAP_PS1 = ".length, end + 1)};`)();
    const ps1Script = ps1Lines.join("\r\n");
    const res = spawnSync(
      "powershell.exe",
      [
        "-NoProfile",
        "-NonInteractive",
        "-Command",
        "$code = [Console]::In.ReadToEnd(); $tok = $null; $err = $null; [void][System.Management.Automation.Language.Parser]::ParseInput($code, [ref]$tok, [ref]$err); if ($err.Count -gt 0) { $err | ForEach-Object { [Console]::Error.WriteLine($_.Message) }; exit 1 }",
      ],
      { input: ps1Script, encoding: "utf8", windowsHide: true },
    );
    assert.equal(res.status, 0, `ASAR_SWAP_PS1 PowerShell parse failed: ${res.stderr}`);
  }
});

test("lib/host-patch/restart-watchdog.js: respects official-updating lock and kills Electron before renaming app.asar", () => {
  const src = fs.readFileSync(path.join(ROOT, "lib/host-patch/restart-watchdog.js"), "utf8");
  assert.match(src, /infinite-gen-n-official-updating\.lock/);
  assert.match(src, /path\.join\(appDir, "lib", "main\.js"\)/);
  const killIdx = src.indexOf("killImage()");
  const renameIdx = src.indexOf("fs.renameSync(asar, target)");
  assert.ok(killIdx >= 0 && renameIdx >= 0, "both killImage() and fs.renameSync(asar, target) should exist");
  assert.ok(killIdx < renameIdx, "killImage() must execute BEFORE fs.renameSync(asar, target)");
});
