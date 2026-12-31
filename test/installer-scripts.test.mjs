import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import zlib from "node:zlib";
import { spawnSync } from "node:child_process";
import { applyUpdate, extractTgzToDir, resetReleaseCache, REPO, PACKAGE } from "../lib/update.js";

const root = path.resolve(import.meta.dirname, "..");
const ps = path.join(process.env.SystemRoot || "C:\\Windows", "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
const quote = (s) => "'" + String(s).replace(/'/g, "''") + "'";

function makeTarHeader(nameAscii, size, typeFlagChar = "0") {
  const hdr = Buffer.alloc(512, 0);
  hdr.write(nameAscii.slice(0, 100), 0, "ascii");
  hdr.write("0000644\0", 100, "ascii");
  hdr.write("0000000\0", 108, "ascii");
  hdr.write("0000000\0", 116, "ascii");
  hdr.write(size.toString(8).padStart(11, "0") + "\0", 124, "ascii");
  hdr.write(Math.floor(Date.now() / 1000).toString(8).padStart(11, "0") + "\0", 136, "ascii");
  hdr.fill(0x20, 148, 156);
  hdr[156] = typeFlagChar.charCodeAt(0);
  hdr.write("ustar\0", 257, "ascii");
  hdr.write("00", 263, "ascii");
  let sum = 0;
  for (let i = 0; i < 512; i += 1) sum += hdr[i];
  hdr.write(sum.toString(8).padStart(6, "0") + "\0 ", 148, "ascii");
  return hdr;
}

function makePaxPathRecord(utf8Path) {
  const bodySuffix = Buffer.from(` path=${utf8Path}\n`, "utf8");
  let digits = String(bodySuffix.length + 2).length;
  let total = digits + bodySuffix.length;
  if (String(total).length !== digits) total += 1;
  return Buffer.concat([Buffer.from(String(total), "ascii"), bodySuffix]);
}

// Pure-Node USTAR+PAX .tgz builder (matches npm pack layout, avoids Windows en-US bsdtar 0xC0000005 crash on CJK names).
function buildNpmStyleTgz(srcDir, outTgzFile) {
  const chunks = [];
  const walk = (dir, relBase = "") => {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const rel = relBase ? `${relBase}/${ent.name}` : ent.name;
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) {
        walk(full, rel);
      } else if (ent.isFile()) {
        const tarPath = `package/${rel}`;
        const data = fs.readFileSync(full);
        const needsPax = Buffer.byteLength(tarPath, "utf8") > 99 || /[^\x20-\x7e]/.test(tarPath);
        if (needsPax) {
          const paxBuf = makePaxPathRecord(tarPath);
          chunks.push(makeTarHeader("PaxHeader/entry", paxBuf.length, "x"));
          chunks.push(paxBuf);
          const paxRem = paxBuf.length % 512;
          if (paxRem) chunks.push(Buffer.alloc(512 - paxRem, 0));
        }
        const safeAscii = tarPath.replace(/[^\x20-\x7e]/g, "_");
        chunks.push(makeTarHeader(safeAscii, data.length, "0"));
        chunks.push(data);
        const rem = data.length % 512;
        if (rem) chunks.push(Buffer.alloc(512 - rem, 0));
      }
    }
  };
  walk(srcDir);
  chunks.push(Buffer.alloc(1024, 0));
  fs.writeFileSync(outTgzFile, zlib.gzipSync(Buffer.concat(chunks)));
}

function buildTarGz(entries, outFile) {
  const chunks = [];
  for (const [name, content] of entries) {
    const data = Buffer.isBuffer(content) ? content : Buffer.from(content, "utf8");
    chunks.push(makeTarHeader(name, data.length, "0"));
    chunks.push(data);
    const rem = data.length % 512;
    if (rem) chunks.push(Buffer.alloc(512 - rem, 0));
  }
  chunks.push(Buffer.alloc(1024, 0));
  fs.writeFileSync(outFile, zlib.gzipSync(Buffer.concat(chunks)));
}

function makeMiniPluginSource(baseDir, version = "3.2.1") {
  const src = path.join(baseDir, "src-plugin");
  const files = {
    "package.json": JSON.stringify({ name: "dsh-infinite-gen-n", version }, null, 2) + "\n",
    "index.js": `export const VERSION = "${version}";\n`,
    "client.js": `export const CLIENT_VERSION = "${version}";\n`,
    "normalize.js": "export function normalize(x) { return x; }\n",
    "lib/host-patch/core.js": "export const PATCHES = [];\n",
    "lib/host-patch/desktop.js": "export const DESKTOP = true;\n",
    "prompts/N2.md": "# Prompt N2\n",
    "spoof-engine/index.js": "export const SPOOF = true;\n",
    "knowledge/index.json": "{}\n",
    "specialists/roster.json": "[]\n",
    "一键安装.bat": "@echo off\r\n",
  };
  for (const [rel, content] of Object.entries(files)) {
    const full = path.join(src, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content, "utf8");
  }
  return src;
}

test("Windows .ps1 and .bat scripts are pure 7-bit ASCII without BOM; .sh scripts use strict LF without BOM", () => {
  const asciiFiles = [
    "install.ps1",
    "uninstall.ps1",
    "recover-dsh.ps1",
    "install.bat",
    "uninstall.bat",
    "recover-dsh.bat",
    "一键安装.bat",
    "一键卸载.bat",
    "一键恢复DSH.bat",
  ];
  for (const name of asciiFiles) {
    const buf = fs.readFileSync(path.join(root, name));
    assert.ok(buf.length > 0, `${name} should not be empty`);
    assert.equal(
      buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf,
      false,
      `${name} must NOT start with a UTF-8 BOM (breaks irm ... | iex)`,
    );
    const badIndex = buf.findIndex((b) => b >= 0x80 || (b < 0x20 && b !== 0x09 && b !== 0x0a && b !== 0x0d));
    assert.equal(
      badIndex,
      -1,
      `${name} contains non-ASCII byte 0x${badIndex >= 0 ? buf[badIndex].toString(16) : "00"} at offset ${badIndex} (causes GBK/CP936 ParserError in PowerShell 5.1)`,
    );
  }

  for (const shName of ["install.sh", "uninstall.sh"]) {
    const buf = fs.readFileSync(path.join(root, shName));
    assert.equal(buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf, false, `${shName} must not have UTF-8 BOM`);
    assert.equal(buf.includes(0x0d), false, `${shName} must use LF (\\n) only, found CR (\\r)`);
  }

  const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
  for (const shipped of [...asciiFiles, "install.sh", "uninstall.sh"]) {
    assert.ok(pkg.files.includes(shipped), `package.json files[] must ship ${shipped}`);
  }
  assert.equal(
    pkg.scripts.test.includes("*"),
    false,
    "package.json scripts.test must not rely on shell glob expansion (breaks Windows Node 20 CI)",
  );
});

test("install.ps1 and uninstall.ps1 parse cleanly in Windows PowerShell 5.1 and support Invoke-Expression (irm | iex)", { skip: process.platform !== "win32" }, () => {
  for (const name of ["install.ps1", "uninstall.ps1", "recover-dsh.ps1"]) {
    const file = path.join(root, name);
    const check = `$tokens = $null; $errors = $null; [void][System.Management.Automation.Language.Parser]::ParseFile(${quote(file)}, [ref]$tokens, [ref]$errors); if ($errors -and $errors.Count -gt 0) { $errors | ForEach-Object { [Console]::Error.WriteLine($_.Message) }; exit 1 }`;
    const res = spawnSync(ps, ["-NoProfile", "-NonInteractive", "-Command", check], { encoding: "utf8", timeout: 15000, windowsHide: true });
    assert.equal(res.status, 0, `${name} failed PS 5.1 parse: ${res.stderr || res.stdout}`);
  }

  // Simulate `irm .../install.ps1 | iex` inside an interactive session and verify the caller continues running afterward.
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "genn-iex-"));
  try {
    const dshHome = path.join(tmp, "dsh-home");
    fs.mkdirSync(path.join(dshHome, "profiles", "desktop"), { recursive: true });
    const src = makeMiniPluginSource(tmp, "3.2.1");
    const iexCmd = [
      `$env:DSH_HOME = ${quote(dshHome)}`,
      `Set-Location -LiteralPath ${quote(src)}`,
      `$raw = [System.IO.File]::ReadAllText(${quote(path.join(root, "install.ps1"))}, [System.Text.Encoding]::UTF8)`,
      `Invoke-Expression $raw`,
      `Write-Host "AFTER-IEX-ALIVE"`,
    ].join("; ");
    const res = spawnSync(ps, ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", iexCmd], {
      encoding: "utf8",
      timeout: 30000,
      windowsHide: true,
    });
    assert.equal(res.status, 0, res.stderr || res.stdout);
    assert.match(res.stdout, /INSTALL-OK v3\.2\.1/);
    assert.match(res.stdout, /AFTER-IEX-ALIVE/, "iex must not abruptly kill the user's PowerShell console");
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("install.ps1 & uninstall.ps1 handle Chinese+space paths, missing desktop profile, poisoned pnpm.ps1, zero-pnpm fallback, stale junctions, and CWD self-uninstall", { skip: process.platform !== "win32" }, () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "genn-测试 用户-"));
  try {
    const dshHome = path.join(tmp, "我的 DSH 目录");
    fs.mkdirSync(dshHome, { recursive: true });
    // Poisoned PATH: pnpm.ps1 throws if ever picked, pnpm.cmd exits 1, and NO node/pnpm exist in PATH!
    const poisonBin = path.join(tmp, "poison-bin");
    fs.mkdirSync(poisonBin, { recursive: true });
    fs.writeFileSync(path.join(poisonBin, "pnpm.ps1"), 'throw "POISON_PS1_EXECUTED"\r\n', "utf8");
    fs.writeFileSync(path.join(poisonBin, "pnpm.cmd"), "@echo off\r\necho simulated offline pnpm failure 1>&2\r\nexit /b 1\r\n", "utf8");

    const srcV1 = makeMiniPluginSource(path.join(tmp, "v1"), "3.2.0");
    const installCopy = path.join(srcV1, "install.ps1");
    fs.copyFileSync(path.join(root, "install.ps1"), installCopy);

    const minimalEnv = {
      ...process.env,
      PATH: `${poisonBin};${ path.join(process.env.SystemRoot || "C:\\Windows", "System32") }`,
      Path: `${poisonBin};${ path.join(process.env.SystemRoot || "C:\\Windows", "System32") }`,
      DSH_NODE_EXECUTABLE: "",
      DSH_DESKTOP_INSTALL: path.join(tmp, "no-desktop-install"),
      LOCALAPPDATA: path.join(tmp, "empty-localappdata"),
      APPDATA: path.join(tmp, "empty-appdata"),
      NO_PAUSE: "1",
    };

    // 1) Install into fresh DSH_HOME with NO profiles/desktop, NO node, and failing pnpm.
    const r1 = spawnSync(
      ps,
      ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", installCopy, "-DshHome", dshHome, "-Force"],
      { encoding: "utf8", timeout: 30000, windowsHide: true, env: minimalEnv },
    );
    assert.equal(r1.status, 0, r1.stderr || r1.stdout);
    assert.equal(r1.stdout.includes("POISON_PS1_EXECUTED"), false, "must never invoke pnpm.ps1 shim");
    assert.match(r1.stdout, /INSTALL-OK v3\.2\.0/);

    const profilePjPath = path.join(dshHome, "profiles", "desktop", "package.json");
    const profilePkg1 = JSON.parse(fs.readFileSync(profilePjPath, "utf8"));
    assert.ok(Array.isArray(profilePkg1.dsh.profile.bundles), "single-element bundles must remain a JSON Array, never a string");
    assert.deepEqual(profilePkg1.dsh.profile.bundles, ["dsh-infinite-gen-n"]);
    assert.equal(profilePkg1.dependencies["dsh-infinite-gen-n"], "file:../../plugins/dsh-infinite-gen-n");

    // 2) Add a sibling bundle + replace node_modules\dsh-infinite-gen-n with a stale NTFS junction (simulating stale .pnpm link).
    profilePkg1.dependencies["other-plugin"] = "1.0.0";
    profilePkg1.dsh.profile.bundles = ["other-plugin", "dsh-infinite-gen-n"];
    fs.writeFileSync(profilePjPath, JSON.stringify(profilePkg1, null, 2) + "\n", "utf8");

    const nmPlugin = path.join(dshHome, "profiles", "desktop", "node_modules", "dsh-infinite-gen-n");
    fs.rmSync(nmPlugin, { recursive: true, force: true });
    const fakePnpmStore = path.join(tmp, "fake-pnpm-store");
    fs.mkdirSync(fakePnpmStore, { recursive: true });
    fs.writeFileSync(path.join(fakePnpmStore, "package.json"), JSON.stringify({ name: "dsh-infinite-gen-n", version: "3.1.0" }), "utf8");
    fs.writeFileSync(path.join(fakePnpmStore, "index.js"), "// stale store file\n", "utf8");
    fs.symlinkSync(fakePnpmStore, nmPlugin, "junction");

    const srcV2 = makeMiniPluginSource(path.join(tmp, "v2"), "3.2.1");
    fs.copyFileSync(path.join(root, "install.ps1"), path.join(srcV2, "install.ps1"));
    const r2 = spawnSync(
      ps,
      ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", path.join(srcV2, "install.ps1"), "-DshHome", dshHome, "-Force"],
      { encoding: "utf8", timeout: 30000, windowsHide: true, env: minimalEnv },
    );
    assert.equal(r2.status, 0, r2.stderr || r2.stdout);
    assert.match(r2.stdout, /INSTALL-OK v3\.2\.1/);
    assert.equal(fs.readFileSync(path.join(fakePnpmStore, "index.js"), "utf8"), "// stale store file\n", "must unlink junction without corrupting target store");
    assert.equal(fs.readFileSync(path.join(nmPlugin, "index.js"), "utf8"), 'export const VERSION = "3.2.1";\n');

    // 3) Run -Doctor check
    const rDoc = spawnSync(
      ps,
      ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", path.join(root, "install.ps1"), "-DshHome", dshHome, "-Doctor"],
      { encoding: "utf8", timeout: 20000, windowsHide: true, env: minimalEnv },
    );
    assert.equal(rDoc.status, 0, rDoc.stderr || rDoc.stdout);
    assert.match(rDoc.stdout, /DOCTOR-OK/);

    // 4) Run uninstall.ps1 WHILE CWD is inside $DshHome\plugins\dsh-infinite-gen-n and verify 1-element remaining bundles stays an Array!
    const installedPluginDir = path.join(dshHome, "plugins", "dsh-infinite-gen-n");
    const rUn = spawnSync(
      ps,
      ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", path.join(root, "uninstall.ps1"), "-DshHome", dshHome],
      { cwd: installedPluginDir, encoding: "utf8", timeout: 30000, windowsHide: true, env: minimalEnv },
    );
    assert.equal(rUn.status, 0, rUn.stderr || rUn.stdout);
    assert.match(rUn.stdout, /UNINSTALL-OK/);
    assert.equal(fs.existsSync(installedPluginDir), false, "uninstall must release CWD and delete plugins/dsh-infinite-gen-n");
    assert.equal(fs.existsSync(nmPlugin), false, "uninstall must delete profile node_modules/dsh-infinite-gen-n");

    const profilePkgAfter = JSON.parse(fs.readFileSync(profilePjPath, "utf8"));
    assert.equal(Object.hasOwn(profilePkgAfter.dependencies, "dsh-infinite-gen-n"), false);
    assert.equal(profilePkgAfter.dependencies["other-plugin"], "1.0.0");
    assert.ok(Array.isArray(profilePkgAfter.dsh.profile.bundles), "remaining 1-element bundles must stay a JSON Array");
    assert.deepEqual(profilePkgAfter.dsh.profile.bundles, ["other-plugin"]);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("install.ps1 -LocalZip supports both .zip (with bracket chars) and .tgz archives; updater direct-extracts .tgz when pnpm fails", { skip: process.platform !== "win32" }, async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "genn-archive-"));
  try {
    const stage = path.join(tmp, "stage");
    const pkgDir = path.join(stage, "package");
    fs.mkdirSync(stage, { recursive: true });
    const miniSrc = makeMiniPluginSource(tmp, "3.2.1");
    const gapDir = path.join(stage, "gap-cover");
    fs.mkdirSync(gapDir, { recursive: true });
    fs.writeFileSync(path.join(gapDir, "package.json"), JSON.stringify({ name: "dsh-gap-cover", version: "1.0.0" }) + "\n", "utf8");
    fs.writeFileSync(path.join(gapDir, "index.js"), "export {};\n", "utf8");
    fs.cpSync(miniSrc, pkgDir, { recursive: true });

    // Build real .tgz (npm pack layout: package/... with PAX UTF-8 records for CJK filenames)
    const tgzPath = path.join(tmp, "dsh-infinite-gen-n-3.2.1.tgz");
    buildNpmStyleTgz(miniSrc, tgzPath);

    // Build real .zip with [1] brackets in filename (common browser duplicate download name that breaks Expand-Archive -Path)
    const zipPath = path.join(tmp, "dsh-infinite-gen-n-3.2.1 [1].zip");
    const zipRes = spawnSync(
      ps,
      [
        "-NoProfile",
        "-NonInteractive",
        "-Command",
        `Add-Type -AssemblyName System.IO.Compression.FileSystem; [System.IO.Compression.ZipFile]::CreateFromDirectory(${quote(stage)}, ${quote(zipPath)})`,
      ],
      { encoding: "utf8", windowsHide: true },
    );
    assert.equal(zipRes.status, 0, zipRes.stderr || zipRes.stdout);

    // Test 1: install.ps1 -LocalZip with bracketed .zip
    const homeZip = path.join(tmp, "home-zip");
    fs.mkdirSync(homeZip, { recursive: true });
    const rZip = spawnSync(
      ps,
      ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", path.join(root, "install.ps1"), "-DshHome", homeZip, "-LocalZip", zipPath, "-Force"],
      { encoding: "utf8", timeout: 30000, windowsHide: true },
    );
    assert.equal(rZip.status, 0, rZip.stderr || rZip.stdout);
    assert.match(rZip.stdout, /INSTALL-OK v3\.2\.1/);

    // Test 2: install.ps1 -LocalZip with .tgz
    const homeTgz = path.join(tmp, "home-tgz");
    fs.mkdirSync(homeTgz, { recursive: true });
    const rTgz = spawnSync(
      ps,
      ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", path.join(root, "install.ps1"), "-DshHome", homeTgz, "-LocalZip", tgzPath, "-Force"],
      { encoding: "utf8", timeout: 30000, windowsHide: true },
    );
    assert.equal(rTgz.status, 0, rTgz.stderr || rTgz.stdout);
    assert.match(rTgz.stdout, /INSTALL-OK v3\.2\.1/);

    // Test 3: pure-Node extractTgzToDir + applyUpdate zero-pnpm fallback
    const extractedNode = path.join(tmp, "extracted-node");
    extractTgzToDir(tgzPath, extractedNode);
    assert.equal(JSON.parse(fs.readFileSync(path.join(extractedNode, "package.json"), "utf8")).version, "3.2.1");
    assert.equal(fs.existsSync(path.join(extractedNode, "一键安装.bat")), true, "PAX/UTF-8 Chinese filenames must extract intact");

    const homeUpdater = path.join(tmp, "home-updater");
    const profDir = path.join(homeUpdater, "profiles", "desktop");
    fs.mkdirSync(path.join(profDir, "node_modules", PACKAGE), { recursive: true });
    // Put a broken sibling dependency in package.json so real pnpm add (if present) fails and triggers directInstallFromTgz!
    fs.writeFileSync(
      path.join(profDir, "package.json"),
      JSON.stringify({
        dependencies: {
          "broken-nonexistent-local-pkg": "file:./definitely-does-not-exist-anywhere-99999.tgz",
          [PACKAGE]: "3.1.0",
        },
        dsh: { profile: { bundles: [PACKAGE] } },
      }, null, 2) + "\n",
      "utf8",
    );
    fs.writeFileSync(path.join(profDir, "node_modules", PACKAGE, "package.json"), JSON.stringify({ version: "3.1.0" }), "utf8");

    const tgzBytes = fs.readFileSync(tgzPath);
    const digest = crypto.createHash("sha256").update(tgzBytes).digest("hex");
    const rel = {
      tag_name: "v3.2.1",
      name: "v3.2.1",
      draft: false,
      prerelease: false,
      published_at: "2026-12-30T00:00:00Z",
      html_url: `https://github.com/${REPO}/releases/tag/v3.2.1`,
      body: "notes",
      assets: [
        {
          name: `${PACKAGE}-3.2.1.tgz`,
          size: tgzBytes.length,
          digest: `sha256:${digest}`,
          browser_download_url: `https://github.com/${REPO}/releases/download/v3.2.1/${PACKAGE}-3.2.1.tgz`,
        },
      ],
    };
    const fakeFetch = async (url) => {
      if (String(url).includes("/releases?per_page=20")) {
        const b = Buffer.from(JSON.stringify([rel]));
        return { ok: true, status: 200, headers: { get: () => String(b.length) }, arrayBuffer: async () => b, json: async () => [rel] };
      }
      if (String(url).endsWith(".tgz")) {
        return { ok: true, status: 200, headers: { get: () => String(tgzBytes.length) }, arrayBuffer: async () => tgzBytes };
      }
      throw new Error("unexpected url: " + url);
    };
    resetReleaseCache();
    const upRes = await applyUpdate({ ref: "v3.2.1", home: homeUpdater, fetchImpl: fakeFetch });
    assert.equal(upRes.ok, true, upRes.error);
    assert.equal(upRes.applied, true);
    assert.equal(
      JSON.parse(fs.readFileSync(path.join(profDir, "node_modules", PACKAGE, "package.json"), "utf8")).version,
      "3.2.1",
    );
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("install.sh and uninstall.sh pass bash -n and execute end-to-end zero-pnpm install & uninstall", (t) => {
  const candidates = process.platform === "win32"
    ? ["C:\\Program Files\\Git\\bin\\bash.exe", "C:\\Program Files (x86)\\Git\\bin\\bash.exe"]
    : ["/bin/bash", "bash"];
  const bashBin = candidates.find((c) => (path.isAbsolute(c) ? fs.existsSync(c) : true));
  if (!bashBin) {
    t.skip("No Git/POSIX bash available on this host");
    return;
  }
  const probe = spawnSync(bashBin, ["-c", "echo ok"], { encoding: "utf8", timeout: 5000, windowsHide: true });
  if (probe.status !== 0) {
    t.skip("bash executable is not functional");
    return;
  }
  for (const sh of ["install.sh", "uninstall.sh"]) {
    const res = spawnSync(bashBin, ["-n", path.join(root, sh)], { encoding: "utf8", timeout: 10000, windowsHide: true });
    assert.equal(res.status, 0, `${sh} bash -n failed: ${res.stderr || res.stdout}`);
  }

  // Execute full end-to-end install.sh + uninstall.sh on Linux/macOS (on Windows Git Bash, paths & node use POSIX conventions; test POSIX hosts natively).
  if (process.platform !== "win32") {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "genn-sh-e2e-"));
    try {
      const dshHome = path.join(tmp, "dsh-home");
      fs.mkdirSync(dshHome, { recursive: true });
      const miniSrc = makeMiniPluginSource(tmp, "3.2.1");
      fs.copyFileSync(path.join(root, "install.sh"), path.join(miniSrc, "install.sh"));
      const shEnv = {
        ...process.env,
        DSH_HOME: dshHome,
        DSH_NODE_EXECUTABLE: process.execPath,
        PATH: "/usr/bin:/bin",
      };
      const rInst = spawnSync(bashBin, [path.join(miniSrc, "install.sh"), "-N"], {
        cwd: miniSrc,
        encoding: "utf8",
        timeout: 30000,
        env: shEnv,
      });
      assert.equal(rInst.status, 0, rInst.stderr || rInst.stdout);
      assert.match(rInst.stdout, /INSTALL-OK v3\.2\.1/);
      const pj = JSON.parse(fs.readFileSync(path.join(dshHome, "profiles", "desktop", "package.json"), "utf8"));
      assert.deepEqual(pj.dsh.profile.bundles, ["dsh-infinite-gen-n"]);

      const rUn = spawnSync(bashBin, [path.join(root, "uninstall.sh")], {
        cwd: path.join(dshHome, "plugins", "dsh-infinite-gen-n"),
        encoding: "utf8",
        timeout: 30000,
        env: shEnv,
      });
      assert.equal(rUn.status, 0, rUn.stderr || rUn.stdout);
      assert.match(rUn.stdout, /UNINSTALL-OK/);
      assert.equal(fs.existsSync(path.join(dshHome, "plugins", "dsh-infinite-gen-n")), false);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  }
});

test("install.sh archive install picks the root main plugin instead of a sibling gap-cover package", { skip: process.platform === "win32" }, (t) => {
  const candidates = process.platform === "win32"
    ? ["C:\\Program Files\\Git\\bin\\bash.exe", "C:\\Program Files (x86)\\Git\\bin\\bash.exe"]
    : ["/bin/bash", "bash"];
  const bashBin = candidates.find((c) => (path.isAbsolute(c) ? fs.existsSync(c) : true));
  if (!bashBin) {
    t.skip("No Git/POSIX bash available on this host");
    return;
  }
  const probe = spawnSync(bashBin, ["-c", "echo ok"], { encoding: "utf8", timeout: 5000, windowsHide: true });
  if (probe.status !== 0) {
    t.skip("bash executable is not functional");
    return;
  }
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "genn-archive-select-"));
  try {
    const miniSrc = makeMiniPluginSource(tmp, "3.2.1");
    const installerDir = path.join(tmp, "installer");
    fs.mkdirSync(installerDir, { recursive: true });
    const installer = path.join(installerDir, "install.sh");
    fs.copyFileSync(path.join(root, "install.sh"), installer);

    const entries = [
      ["dsh-infinite-gen-n-main/gap-cover/package.json", JSON.stringify({ name: "dsh-gap-cover", version: "1.0.0" }) + "\n"],
      ["dsh-infinite-gen-n-main/gap-cover/index.js", "export {};\n"],
      ["dsh-infinite-gen-n-main/package.json", fs.readFileSync(path.join(miniSrc, "package.json"), "utf8")],
    ];
    const addTree = (dir, relBase) => {
      for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
        const rel = relBase ? relBase + "/" + ent.name : ent.name;
        const full = path.join(dir, ent.name);
        if (ent.isDirectory()) {
          addTree(full, rel);
        } else if (ent.isFile() && rel !== "package.json" && /^[\x20-\x7e]+$/.test(rel)) {
          entries.push(["dsh-infinite-gen-n-main/" + rel, fs.readFileSync(full)]);
        }
      }
    };
    addTree(miniSrc, "");
    const archive = path.join(tmp, "main.tgz");
    buildTarGz(entries, archive);

    const dshHome = path.join(tmp, "dsh-home");
    fs.mkdirSync(dshHome, { recursive: true });
    const r = spawnSync(bashBin, [installer, "-f", archive, "-N"], {
      cwd: tmp,
      encoding: "utf8",
      timeout: 30000,
      env: { ...process.env, DSH_HOME: dshHome, DSH_NODE_EXECUTABLE: process.execPath, PATH: "/usr/bin:/bin" },
    });
    assert.equal(r.status, 0, r.stderr || r.stdout);
    assert.match(r.stdout, /INSTALL-OK v3\.2\.1/);
    const installedPj = JSON.parse(fs.readFileSync(path.join(dshHome, "plugins", "dsh-infinite-gen-n", "package.json"), "utf8"));
    assert.equal(installedPj.name, "dsh-infinite-gen-n");
    assert.equal(fs.existsSync(path.join(dshHome, "plugins", "dsh-gap-cover")), false);
    assert.equal(fs.existsSync(path.join(dshHome, "profiles", "desktop", "node_modules", "dsh-infinite-gen-n", "lib", "host-patch", "core.js")), true);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
