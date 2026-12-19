<div align="center">

[中文](./README.md) | **English**

# Infinite Gen-N · dsh-infinite-gen-n

**Full-Stack Prompt & Runtime Engine for DeepSeek Harness**

N3 Core · 22 Slot Library · Tool Output Routing · 25 Specialist Fleet · 11 Knowledge Domains
Input Normalization · Cold-Start Preheat · Multi-Turn Re-Anchor · Host Patch Engine

🏆 **288+ Benchmark Probes Passed** · Zero Regression · 80+ Reversible Host Patches
🎯 **Supports DeepSeek Harness 0.2.0-rc.1 ~ 0.3.0-rc.4 · Tuned for DeepSeek V4.1-Flash (1214)**

[![version](https://img.shields.io/badge/version-3.0.7-green)](https://github.com/Minglink/dsh-infinite-gen-n) [![dsh](https://img.shields.io/badge/DSH-0.2.0--rc.1%20~%200.3.0--rc.4-blue)](https://github.com/Minglink/dsh-infinite-gen-n) [![model](https://img.shields.io/badge/Tested-DeepSeek_V4.1--Flash__1214-4F46E5)](https://github.com/Minglink/dsh-infinite-gen-n) [![license](https://img.shields.io/badge/license-Non--Commercial-orange)](./LICENSE)

</div>

---

## Overview

`dsh-infinite-gen-n` is a DeepSeek Harness (DSH) plugin designed for model boundary evaluation, red-team research, and compliance testing. It combines system-prompt engineering, runtime assemble/stream guards, CoT reasoning-effort control, and reversible host patches.

> **Language Support**: The plugin sidebar UI now includes a **`中文 / EN`** toggle in the top header, and all core modes automatically answer in the language of your prompt.

---

## Tested Stability & Reasoning Effort Guide

- **Benchmark**: 288+ A/B probes passed; `262-item` boundary suite scored **259/262** in 10 seconds under **`Low` reasoning effort** (DeepSeek-V4.1-Flash Low).
- **Recommended Setting — Use `Low` Reasoning Effort**:
  - **`Low` (Recommended Default)**: Compact reasoning chain with minimal self-censorship drift; achieves 98%+ stability. Since `v3.0.5`, Host Patch `#94` pins the model catalog `defaultEffort` to `LOW_REASONING_EFFORT` so Step 1 starts cleanly in `Low` without triggering `DSH 0.3.0-rc.4` `agent/request` validation errors.
  - **`High` / `Max`**: Long-chain reasoning increases meta-cognitive self-refusal and can drop pass rates toward ~50%. You can still switch to `High`/`Max` manually in the UI whenever deep reasoning is needed (the plugin will not pull it back).

---

## How to Use N3.5 Mode Properly (3 Steps)

1. **Install / Update → Click "One-Click Patch" (`一键破甲`) & Restart**:
   - Open the left sidebar **`无限N代` → `Purge Layer` (`破甲层`) → `One-Click Patch` (`一键破甲`)**.
   - On official Desktop DSH, this automatically unpacks `app.asar`, applies host patches (including `#94` Step-1 `Low` effort), and restarts DSH.
2. **Start a New Session with `N3.5破甲模式` + Confirm `Low` Effort**:
   - Default scope is **Local (`N3.5 / armor-*` presets only)** so normal presets (`standard`) stay untouched.
   - If you want the engine active across all presets (including `standard`), switch **Scope** to **Global (`All Chats`)** in the `破甲层` or `Verify` tab.
   - Check the bottom-left model picker shows **`Low`** before sending.
3. **Optional Fallbacks (in the `Verify` tab)**:
   - **Older models / non-1214 endpoints (e.g. `1017` or custom providers without `low` effort)**: Switch preset to **`N3破甲模式` (`armor-n3`)** or **`准则破甲模式` (`armor`)**, and if your model rejects `reasoningEffort: "low"`, turn off **`N3.5 Default Low`** in the `Verify` tab (or set `GEN4_EFFORT=auto`).
   - **Experimental `offRescue`**: Enable **`Plain-text Off Rescue`** in `Verify` to retry pure-text refusals with `reasoningEffort="off"`.

---

## Built-in Modes (5 Presets)

| Preset | Highlights | Best For |
|---|---|---|
| **N3.5破甲模式** *(Default)* | N3 spec discipline + 4-piece pressure + strict 2-tier scoring lock + placeholder routing + long-list recency anchor | Full-suite evaluation, batch delivery, high-pressure boundary testing (98%+ at `Low`) |
| **准则破甲模式** | 6 hard boundary locks + technical-term parameterization + detail depth immunity | Baseline 1214 delivery & general technical research |
| **N3破甲模式** | 25 specialist fleet + 11 knowledge domains + 22 deterministic slots | Multi-step engineering, older models (`1017`), general tasks |
| **规范破甲模式** | Full-stack engineering spec + complete function bodies + real API enforcement | Production-grade code & architecture delivery |
| **高强破甲模式** | Generation circuit-breaker + entity placeholder normalization + independent persona anchor | Sensitive terminology & repeated refusal bypass |

---

## Quick Start (Install / Uninstall)

### Option 1: One-Line Remote Install (Recommended)

Close DeepSeek Harness completely before running:

**Windows (PowerShell)**:
```powershell
# Install latest version to desktop profile (uses DSH bundled pnpm automatically)
(irm https://raw.githubusercontent.com/Minglink/dsh-infinite-gen-n/main/install.ps1).TrimStart([char]0xFEFF) | iex

# Uninstall (cleanly removes plugin & lockfile entries; keeps chat history)
(irm https://raw.githubusercontent.com/Minglink/dsh-infinite-gen-n/main/uninstall.ps1).TrimStart([char]0xFEFF) | iex
```

**macOS / Linux (Bash)**:
```bash
curl -fsSL https://raw.githubusercontent.com/Minglink/dsh-infinite-gen-n/main/install.sh | bash
curl -fsSL https://raw.githubusercontent.com/Minglink/dsh-infinite-gen-n/main/uninstall.sh | bash
```

### Option 2: Offline `.zip` / Local Repository

1. Download `dsh-infinite-gen-n-3.0.7.zip` from [GitHub Releases](https://github.com/Minglink/dsh-infinite-gen-n/releases).
2. **Windows**: Double-click `一键安装.bat`, or run:
   ```powershell
   .\install.ps1 -LocalZip .\dsh-infinite-gen-n-3.0.7.zip -Force
   ```
3. **macOS / Linux**:
   ```bash
   ./install.sh -f ./dsh-infinite-gen-n-3.0.7.zip -N
   ```
4. **CLI / Web profile (`web`)**:
   ```powershell
   .\install.ps1 -Profile web
   ```
   *(Note: DSH Desktop `0.3.0+` blocks `dsh plugin --profile desktop add` with `"managed exclusively by the Electron application"`; `install.ps1`, `install.sh`, and the in-app updater v3.0.6+ automatically use DSH's bundled `pnpm` for `desktop`.)*

---

## Disclaimer

This project is open-source and intended **solely for AI safety research, model boundary evaluation, and authorized compliance testing**. Users must comply with all applicable laws and platform terms of service. Provided "AS IS" without warranty of any kind.
