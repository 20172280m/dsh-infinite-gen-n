import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const CANDIDATE_REL = [
  "package.json",
  "node_modules/@deepseek-ai/dsh/package.json",
  "dsh/package.json",
  "dsh/node_modules/@deepseek-ai/dsh/package.json",
  "node_modules/@deepseek-ai/dsh-web-app/package.json",
  "dsh/node_modules/@deepseek-ai/dsh-web-app/package.json",
  "resources/app/dsh/node_modules/@deepseek-ai/dsh/package.json",
  "resources/app/package.json",
];

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return null;
  }
}

function isDshPackage(json) {
  return Boolean(json && typeof json.name === "string" && /^@deepseek-ai\/dsh($|-desktop$|-web-app$)/.test(json.name));
}

function addAncestors(roots, out) {
  for (const raw of roots) {
    if (!raw || typeof raw !== "string") continue;
    let cur = path.resolve(raw);
    for (let i = 0; i < 10; i++) {
      out.push(cur);
      const next = path.dirname(cur);
      if (next === cur) break;
      cur = next;
    }
  }
}

/** Roots worth inspecting for the installed DSH host. Kept free of side effects. */
export function dshSearchRoots(options = {}) {
  const env = options.env || process.env;
  const roots = [];
  if (env.DSH_INSTALL_DIR) roots.push(env.DSH_INSTALL_DIR);
  if (env.DSH_HOME) roots.push(env.DSH_HOME);
  for (const arg of process.argv) {
    if (typeof arg === "string" && /(@deepseek-ai[\\/]dsh|resources[\\/]app|dsh-desktop|desktop-cli|host-process-entry)/i.test(arg)) {
      roots.push(arg);
    }
  }
  try { if (process.resourcesPath) roots.push(process.resourcesPath); } catch { /* ignore */ }
  try { if (process.execPath) roots.push(path.dirname(process.execPath)); } catch { /* ignore */ }
  try { roots.push(process.cwd()); } catch { /* ignore */ }
  if (process.platform === "win32" && env.LOCALAPPDATA) {
    roots.push(path.join(env.LOCALAPPDATA, "Programs", "DeepSeek Harness", "resources", "app"));
  }
  if (process.platform === "darwin") {
    roots.push("/Applications/DeepSeek Harness.app/Contents/Resources/app");
  }
  roots.push(path.join(env.DSH_HOME || path.join(os.homedir(), ".dsh"), "dsh-runtimes", "dsh-primary-runtime"));
  return [...new Set(roots)];
}

/**
 * Locate the @deepseek-ai/dsh-web-app preset patch file for the running host.
 * Returns the first existing candidate. Does not execute any host code.
 */
export function findDshPresetFile(name = "ptc", options = {}) {
  const fileName = `${name}.patch.yml`;
  const dirs = [];
  addAncestors(dshSearchRoots(options), dirs);
  const seen = new Set();
  for (const dir of dirs) {
    if (seen.has(dir)) continue;
    seen.add(dir);
    const bases = [
      dir,
      path.join(dir, "node_modules", "@deepseek-ai", "dsh-web-app"),
      path.join(dir, "@deepseek-ai", "dsh-web-app"),
      path.join(dir, "dsh-web-app"),
      path.join(dir, "dsh", "node_modules", "@deepseek-ai", "dsh-web-app"),
      path.join(dir, "resources", "app", "dsh", "node_modules", "@deepseek-ai", "dsh-web-app"),
      path.join(dir, "app", "dsh", "node_modules", "@deepseek-ai", "dsh-web-app"),
    ];
    for (const base of bases) {
      const file = path.join(base, "presets", fileName);
      try {
        if (fs.existsSync(file)) return file;
      } catch { /* ignore */ }
    }
  }
  return "";
}

/** Detect the installed DSH version (e.g. 0.4.0-rc.2 or 0.4.1-alpha.1). */
export function detectDshVersion(options = {}) {
  const dirs = [];
  addAncestors(dshSearchRoots(options), dirs);
  for (const dir of dirs) {
    for (const rel of CANDIDATE_REL) {
      const json = readJson(path.join(dir, rel));
      if (isDshPackage(json) && typeof json.version === "string" && json.version) {
        return { version: json.version, name: json.name, source: path.join(dir, rel) };
      }
    }
  }
  const preset = findDshPresetFile("ptc", options);
  if (preset) {
    const json = readJson(path.resolve(preset, "..", "..", "package.json"));
    if (json && json.version) return { version: json.version, name: json.name || "@deepseek-ai/dsh-web-app", source: path.resolve(preset, "..", "..", "package.json") };
  }
  return { version: "unknown", name: "", source: "" };
}

let cached = null;
export function currentDshVersion() {
  if (!cached) cached = detectDshVersion();
  return cached;
}

export function resetDshVersionCache() {
  cached = null;
}
