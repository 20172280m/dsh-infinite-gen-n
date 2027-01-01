/* 无限N代 (dsh-infinite-gen-n) client UI
 * Design principle: Avoid unnecessary secondary labels and descriptions. Let the layout do the explaining.
 */
window.__ModuleLoader__.load({
  id: "dsh-infinite-gen-n",
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;
    Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });

    var react = require("react");
    var tooltip = null;
    try { tooltip = require("@deepseek-ai/dsh-client-ui-primitives/client").Tooltip || null; } catch (e) { tooltip = null; }
    var inject = ["slots"];

    var WORKBENCH_CSS = "[data-conversation-content]:has([data-genn-workbench]) [data-width-handle]{display:none !important}";
    var PLUGIN_CSS = `
.genn-workbench, .genn-badge-wrap, .genn-rewind {
  --genn-font: var(--dsw-font-family, -apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang SC", "Segoe UI", "Microsoft YaHei", sans-serif);
  --genn-mono: ui-monospace, "SF Mono", "Cascadia Mono", Menlo, Consolas, monospace;
  --genn-fg: var(--dsw-alias-label-primary, #1d1d1f);
  --genn-fg-2: var(--dsw-alias-label-secondary, #515154);
  --genn-fg-3: var(--dsw-alias-label-tertiary, #6e6e73);
  --genn-bg: var(--dsw-alias-bg-base, #f5f5f7);
  --genn-surface: var(--dsw-alias-bg-layer-1, #ffffff);
  --genn-surface-2: var(--dsw-alias-bg-layer-2, #f2f2f7);
  --genn-raised: var(--dsw-alias-bg-layer-3, #ffffff);
  --genn-border: var(--dsw-alias-border-l2, rgba(60, 60, 67, 0.13));
  --genn-border-strong: var(--dsw-alias-border-l4, rgba(60, 60, 67, 0.22));
  --genn-accent-fill: var(--dsw-alias-button-primary-fill, #0071ec);
  --genn-accent-hover: var(--dsw-alias-button-primary-hover, #0062ce);
  --genn-on-accent: var(--dsw-alias-label-primary-inverted, #ffffff);
  --genn-link: var(--dsw-alias-link, #0062ce);
  --genn-ok: var(--dsw-alias-state-success-primary, #137a3a);
  --genn-warn: var(--dsw-alias-state-warn-label, #8a4b00);
  --genn-danger: var(--dsw-alias-state-error-primary, #b42318);
  --genn-ok-tint: color-mix(in srgb, var(--genn-ok) 11%, transparent);
  --genn-ok-line: color-mix(in srgb, var(--genn-ok) 32%, transparent);
  --genn-warn-tint: color-mix(in srgb, var(--genn-warn) 11%, transparent);
  --genn-warn-line: color-mix(in srgb, var(--genn-warn) 34%, transparent);
  --genn-danger-tint: color-mix(in srgb, var(--genn-danger) 10%, transparent);
  --genn-danger-line: color-mix(in srgb, var(--genn-danger) 32%, transparent);
  --genn-hover: var(--dsw-alias-interactive-bg-hover, rgba(127, 127, 127, 0.09));
  --genn-shadow: 0 1px 2px rgba(0, 0, 0, 0.03), 0 6px 18px rgba(0, 0, 0, 0.03);
  --genn-ease: cubic-bezier(0.32, 0.72, 0, 1);
}
@media (prefers-color-scheme: dark) {
  .genn-workbench, .genn-badge-wrap, .genn-rewind {
    --genn-fg: var(--dsw-alias-label-primary, #f5f5f7);
    --genn-fg-2: var(--dsw-alias-label-secondary, #c7c7cc);
    --genn-fg-3: var(--dsw-alias-label-tertiary, #98989f);
    --genn-bg: var(--dsw-alias-bg-base, #111214);
    --genn-surface: var(--dsw-alias-bg-layer-1, #1c1c1e);
    --genn-surface-2: var(--dsw-alias-bg-layer-2, #28282b);
    --genn-raised: var(--dsw-alias-bg-layer-3, #363639);
    --genn-border: var(--dsw-alias-border-l2, rgba(255, 255, 255, 0.11));
    --genn-border-strong: var(--dsw-alias-border-l4, rgba(255, 255, 255, 0.20));
    --genn-accent-fill: var(--dsw-alias-button-primary-fill, #0974df);
    --genn-accent-hover: var(--dsw-alias-button-primary-hover, #0a84ff);
    --genn-on-accent: var(--dsw-alias-label-primary-inverted, #ffffff);
    --genn-link: var(--dsw-alias-link, #6cb6ff);
    --genn-ok: var(--dsw-alias-state-success-primary, #5ed18a);
    --genn-warn: var(--dsw-alias-state-warn-label, #ffc857);
    --genn-danger: var(--dsw-alias-state-error-primary, #ff6961);
    --genn-shadow: 0 1px 2px rgba(0, 0, 0, 0.24);
  }
}
.genn-workbench { display: flex; flex-direction: column; flex: 1; min-height: 0; container-type: inline-size; color: var(--genn-fg); background: var(--genn-bg); font-family: var(--genn-font); font-size: 0.8125rem; line-height: 1.45; -webkit-font-smoothing: antialiased; text-rendering: optimizeLegibility; }
.genn-workbench *, .genn-workbench *::before, .genn-workbench *::after { box-sizing: border-box; }
.genn-tabs { flex: none; display: flex; align-items: flex-end; gap: 2px; padding: 8px 12px 0; border-bottom: 1px solid var(--genn-border); background: color-mix(in srgb, var(--genn-surface) 90%, transparent); -webkit-backdrop-filter: saturate(180%) blur(20px); backdrop-filter: saturate(180%) blur(20px); overflow-x: auto; scrollbar-width: none; position: relative; z-index: 2; }
.genn-tabs::-webkit-scrollbar { display: none; }
.genn-tab { position: relative; display: inline-flex; align-items: center; justify-content: center; min-height: 34px; padding: 0 10px 8px; border: 0; border-radius: 8px 8px 0 0; background: transparent; color: var(--genn-fg-2); font: 500 0.8125rem/1.2 var(--genn-font); letter-spacing: -0.006em; white-space: nowrap; cursor: pointer; -webkit-appearance: none; appearance: none; transition: color 150ms ease, background-color 150ms ease; }
.genn-tab:hover { color: var(--genn-fg); background: var(--genn-hover); }
.genn-tab.is-active { color: var(--genn-fg); font-weight: 600; }
.genn-tab.is-active::after { content: ""; position: absolute; left: 9px; right: 9px; bottom: -1px; height: 2px; border-radius: 2px 2px 0 0; background: var(--genn-link); }
.genn-lang-toggle { flex: none; margin: 0 0 6px auto; min-width: 34px; min-height: 26px; padding: 0 9px; border: 1px solid var(--genn-border-strong); border-radius: 999px; background: var(--genn-surface); color: var(--genn-fg-2); font: 600 0.6875rem/1 var(--genn-font); letter-spacing: 0.02em; cursor: pointer; transition: color 150ms ease, background-color 150ms ease; }
.genn-lang-toggle:hover { color: var(--genn-fg); background: var(--genn-surface-2); }
.genn-body { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding: 14px clamp(12px, 4cqw, 18px) 22px; scrollbar-width: thin; scrollbar-color: var(--genn-border-strong) transparent; }
.genn-body > div { display: flex; flex-direction: column; gap: 10px; }
.genn-card { margin: 0; padding: 13px 15px; border: 1px solid var(--genn-border); border-radius: 14px; background: var(--genn-surface); color: var(--genn-fg); box-shadow: var(--genn-shadow); font-size: 0.8125rem; line-height: 1.45; }
.genn-card-warn { border-color: var(--genn-warn-line); background: color-mix(in srgb, var(--genn-warn) 5%, var(--genn-surface)); }
.genn-card-danger { border-color: var(--genn-danger-line); background: color-mix(in srgb, var(--genn-danger) 4%, var(--genn-surface)); }
.genn-card p { margin: 0; }
.genn-row-between { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 12px; }
.genn-card-title { margin: 0 !important; color: var(--genn-fg); font-size: 0.8125rem; font-weight: 600; line-height: 1.35; letter-spacing: -0.006em; }
.genn-section-head { margin: 0 0 10px !important; }
.genn-control-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 9px 0; border-top: 1px solid var(--genn-border); }
.genn-control-row:first-child { padding-top: 0; border-top: 0; }
.genn-control-row:last-child { padding-bottom: 0; }
.genn-control-label { display: inline-flex; align-items: center; gap: 6px; color: var(--genn-fg); font-size: 0.8125rem; font-weight: 500; white-space: nowrap; }
.genn-pill-hint { display: inline-flex; align-items: center; height: 18px; padding: 0 6px; border-radius: 999px; background: var(--genn-surface-2); color: var(--genn-fg-2); font: 600 0.65rem/1 var(--genn-font); letter-spacing: 0.01em; }
.genn-pill-ok { background: var(--genn-ok-tint); color: var(--genn-ok); }
.genn-pill-warn { background: var(--genn-warn-tint); color: var(--genn-warn); }
.genn-muted { color: var(--genn-fg-2); }
.genn-note { margin: 8px 0 0 !important; color: var(--genn-fg-2); font-size: 0.75rem; line-height: 1.45; overflow-wrap: anywhere; }
.genn-note.is-ok { color: var(--genn-ok); }
.genn-note.is-warn { color: var(--genn-warn); }
.genn-note.is-danger { color: var(--genn-danger); }
.genn-loading { margin: 0; padding: 14px 4px; font-size: 0.8125rem; }
.genn-status-head { display: inline-flex; align-items: center; gap: 8px; font-size: 0.8125rem; font-weight: 600; color: var(--genn-fg); }
.genn-status-dot { flex: none; width: 8px; height: 8px; border-radius: 50%; background: var(--genn-fg-3); }
.genn-status-head.is-ok .genn-status-dot { background: var(--genn-ok); box-shadow: 0 0 0 3px var(--genn-ok-tint); }
.genn-status-head.is-warn .genn-status-dot { background: var(--genn-warn); box-shadow: 0 0 0 3px var(--genn-warn-tint); }
.genn-status-head.is-ok { color: var(--genn-ok); }
.genn-status-head.is-warn { color: var(--genn-warn); }
.genn-status-head.is-off { color: var(--genn-fg-2); }
.genn-host-box { margin-top: 10px; padding-top: 10px; border-top: 1px solid var(--genn-border); }
.genn-path { margin: 0 0 8px !important; color: var(--genn-fg-3); font: 500 0.6875rem/1.4 var(--genn-mono); overflow-wrap: anywhere; word-break: break-word; }
.genn-metric-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 6px; }
.genn-metric-grid-3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
.genn-metric { display: flex; flex-direction: column; gap: 2px; padding: 7px 9px; border-radius: 10px; background: var(--genn-surface-2); font-variant-numeric: tabular-nums; }
.genn-metric-val { color: var(--genn-fg); font-size: 0.9375rem; font-weight: 600; line-height: 1.2; }
.genn-metric-val.is-ok { color: var(--genn-ok); }
.genn-metric-val.is-warn { color: var(--genn-warn); }
.genn-metric-key { color: var(--genn-fg-3); font-size: 0.6875rem; line-height: 1.2; }
.genn-pending { margin: 8px 0 0 !important; padding: 6px 9px; border-radius: 8px; background: var(--genn-warn-tint); color: var(--genn-warn); font: 500 0.72rem/1.45 var(--genn-mono); overflow-wrap: anywhere; }
.genn-tone-ok { color: var(--genn-ok) !important; }
.genn-tone-warn { color: var(--genn-warn) !important; }
.genn-tone-danger { color: var(--genn-danger) !important; }
.genn-btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; min-height: 30px; padding: 0 12px; border: 1px solid transparent; border-radius: 9px; font: 600 0.78125rem/1.2 var(--genn-font); letter-spacing: -0.005em; white-space: nowrap; cursor: pointer; -webkit-appearance: none; appearance: none; user-select: none; transition: background-color 150ms ease, border-color 150ms ease, color 150ms ease, transform 120ms var(--genn-ease), opacity 150ms ease; }
.genn-btn:active:not(:disabled) { transform: scale(0.98); }
.genn-btn:disabled { opacity: 0.5; cursor: not-allowed; }
.genn-btn-primary { background: var(--genn-accent-fill); color: var(--genn-on-accent); }
.genn-btn-primary:hover:not(:disabled) { background: var(--genn-accent-hover); }
.genn-btn-secondary { background: var(--genn-surface); color: var(--genn-fg); border-color: var(--genn-border-strong); }
.genn-btn-secondary:hover:not(:disabled) { background: var(--genn-surface-2); }
.genn-btn-danger-ghost { background: transparent; color: var(--genn-danger); border-color: transparent; }
.genn-btn-danger-ghost:hover:not(:disabled) { background: var(--genn-danger-tint); border-color: var(--genn-danger-line); }
.genn-btn-on { background: var(--genn-ok-tint); color: var(--genn-ok); border-color: var(--genn-ok-line); }
.genn-btn-on:hover:not(:disabled) { background: color-mix(in srgb, var(--genn-ok) 18%, transparent); }
.genn-btn-sm { min-height: 26px; padding: 0 9px; border-radius: 7px; font-size: 0.75rem; font-weight: 500; }
.genn-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
.genn-segmented { display: inline-flex; gap: 2px; padding: 2px; border: 1px solid var(--genn-border); border-radius: 9px; background: var(--genn-surface-2); }
.genn-segmented-full { display: flex; width: 100%; }
.genn-seg { flex: 1 1 auto; min-width: 0; min-height: 26px; padding: 0 10px; border: 0; border-radius: 7px; background: transparent; color: var(--genn-fg-2); font: 500 0.75rem/1.2 var(--genn-font); white-space: nowrap; cursor: pointer; -webkit-appearance: none; appearance: none; transition: background-color 150ms ease, color 150ms ease, box-shadow 150ms ease; }
.genn-seg:hover:not(:disabled):not(.is-active) { color: var(--genn-fg); }
.genn-seg.is-active { background: var(--genn-raised); color: var(--genn-fg); font-weight: 600; box-shadow: 0 1px 2px rgba(0, 0, 0, 0.10), 0 0 0 0.5px var(--genn-border); }
.genn-seg:disabled { opacity: 0.55; cursor: not-allowed; }
.genn-preset-grid { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 10px; }
.genn-chip { display: inline-flex; align-items: center; justify-content: center; min-height: 28px; padding: 0 11px; border: 1px solid var(--genn-border-strong); border-radius: 999px; background: var(--genn-surface); color: var(--genn-fg-2); font: 500 0.75rem/1.2 var(--genn-font); cursor: pointer; -webkit-appearance: none; appearance: none; transition: background-color 150ms ease, border-color 150ms ease, color 150ms ease, transform 120ms var(--genn-ease); }
.genn-chip:hover:not(:disabled) { color: var(--genn-fg); background: var(--genn-surface-2); }
.genn-chip.is-active { color: var(--genn-fg); font-weight: 600; border-color: color-mix(in srgb, var(--genn-link) 62%, var(--genn-border-strong)); background: color-mix(in srgb, var(--genn-link) 13%, var(--genn-surface)); }
.genn-chip:active:not(:disabled) { transform: scale(0.98); }
.genn-check { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 8px 0; border-top: 1px solid var(--genn-border); color: var(--genn-fg); font-size: 0.8125rem; cursor: pointer; }
.genn-check input { flex: none; width: 15px; height: 15px; margin: 0; accent-color: var(--genn-accent-fill); }
.genn-kv { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; padding: 6px 0; border-top: 1px solid var(--genn-border); font-size: 0.75rem; line-height: 1.4; }
.genn-kv:first-of-type { border-top: 0; padding-top: 2px; }
.genn-kv-label { color: var(--genn-fg-2); flex: none; }
.genn-kv-value { color: var(--genn-fg); text-align: right; overflow-wrap: anywhere; font-variant-numeric: tabular-nums; }
.genn-mono-val { font-family: var(--genn-mono); font-size: 0.72rem; }
.genn-link { color: var(--genn-link); text-decoration: none; border-radius: 4px; transition: color 140ms ease; }
.genn-link:hover { text-decoration: underline; text-underline-offset: 2px; }
.genn-meta-strip { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 12px; margin-top: 8px; color: var(--genn-fg-2); font-size: 0.75rem; }
.genn-pre { margin: 10px 0 0; max-height: 200px; overflow: auto; padding: 9px 11px; border: 1px solid var(--genn-border); border-radius: 10px; background: var(--genn-surface-2); color: var(--genn-fg-2); font: 0.6875rem/1.5 var(--genn-mono); white-space: pre-wrap; overflow-wrap: anywhere; }
.genn-log-view { margin: 0; min-height: 160px; max-height: min(52vh, 460px); overflow: auto; padding: 12px 14px; border: 1px solid var(--genn-border); border-radius: 12px; background: var(--genn-surface-2); color: var(--genn-fg-2); font: 0.6875rem/1.55 var(--genn-mono); white-space: pre-wrap; overflow-wrap: anywhere; user-select: text; -webkit-user-select: text; tab-size: 2; }
.genn-log-meta { font-variant-numeric: tabular-nums; }
.genn-skill-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 9px 0; border-top: 1px solid var(--genn-border); }
.genn-skill-info { flex: 1; min-width: 0; }
.genn-skill-name { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; color: var(--genn-fg); font-size: 0.8125rem; font-weight: 600; line-height: 1.35; }
.genn-skill-tag { display: inline-flex; align-items: center; height: 17px; padding: 0 6px; border-radius: 999px; background: var(--genn-surface-2); color: var(--genn-fg-3); font-size: 0.65rem; font-weight: 500; }
.genn-skill-desc { margin-top: 2px; color: var(--genn-fg-2); font-size: 0.72rem; line-height: 1.4; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.genn-skill-actions { display: flex; flex: none; align-items: center; gap: 5px; }
.genn-file-hidden { display: none; }
.genn-lock-note { margin: 12px; padding: 12px 14px; border: 1px solid var(--genn-danger-line); border-radius: 12px; background: var(--genn-danger-tint); color: var(--genn-danger); font-size: 0.8125rem; }
.genn-tab:focus-visible, .genn-lang-toggle:focus-visible, .genn-btn:focus-visible, .genn-seg:focus-visible, .genn-chip:focus-visible, .genn-link:focus-visible, .genn-check input:focus-visible, .genn-badge:focus-visible, .genn-rewind:focus-visible { outline: 2px solid var(--genn-link); outline-offset: 2px; }
.genn-badge-wrap { display: flex; justify-content: center; width: 100%; }
.genn-badge { display: inline-flex; align-items: center; gap: 7px; width: fit-content; max-width: min(100%, 520px); min-height: 27px; padding: 3px 11px; border: 1px solid var(--genn-border-strong); border-radius: 999px; background: var(--genn-surface); color: var(--genn-fg); font: 500 0.75rem/1.3 var(--genn-font); cursor: pointer; user-select: none; transition: background-color 160ms ease, border-color 160ms ease, box-shadow 160ms ease, transform 120ms var(--genn-ease), opacity 160ms ease; }
.genn-badge:hover { box-shadow: 0 3px 10px rgba(0, 0, 0, 0.09); transform: translateY(-1px); }
.genn-badge:active { transform: translateY(0) scale(0.99); }
.genn-badge.is-ok { background: var(--genn-ok-tint); border-color: var(--genn-ok-line); }
.genn-badge.is-warn { background: var(--genn-warn-tint); border-color: var(--genn-warn-line); }
.genn-badge.is-off { background: var(--genn-surface-2); border-color: var(--genn-border); color: var(--genn-fg-2); }
.genn-badge.is-busy { opacity: 0.6; cursor: progress; }
.genn-dot { flex: none; width: 7px; height: 7px; border-radius: 50%; background: var(--genn-ok); box-shadow: 0 0 0 3px color-mix(in srgb, var(--genn-ok) 16%, transparent); }
.genn-badge.is-warn .genn-dot { background: var(--genn-warn); box-shadow: 0 0 0 3px color-mix(in srgb, var(--genn-warn) 16%, transparent); }
.genn-badge.is-off .genn-dot { background: var(--genn-fg-3); box-shadow: 0 0 0 3px color-mix(in srgb, var(--genn-fg-3) 14%, transparent); }
.genn-rewind { display: inline-flex; align-items: center; justify-content: center; gap: 4px; min-width: 28px; min-height: 28px; padding: 0 6px; border: 0; border-radius: 8px; background: transparent; color: var(--genn-fg-3); font: 500 0.75rem/1 var(--genn-font); cursor: pointer; user-select: none; white-space: nowrap; transition: background-color 150ms ease, color 150ms ease, opacity 150ms ease; }
.genn-rewind:hover:not(:disabled) { background: var(--genn-hover); color: var(--genn-fg); }
.genn-rewind:disabled { opacity: 0.5; cursor: progress; }
.genn-rewind-msg { font-size: 0.6875rem; }
@container (max-width: 340px) {
  .genn-tab { padding-left: 8px; padding-right: 8px; }
  .genn-metric-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .genn-control-row { flex-wrap: wrap; }
  .genn-skill-row { flex-wrap: wrap; }
  .genn-skill-actions { width: 100%; justify-content: flex-end; }
}
@media (prefers-contrast: more) {
  .genn-workbench, .genn-badge-wrap, .genn-rewind { --genn-border: var(--genn-border-strong); --genn-fg-2: var(--genn-fg); }
  .genn-card, .genn-btn-secondary, .genn-chip, .genn-segmented { border-width: 1.5px; }
}
@media (prefers-reduced-motion: reduce) {
  .genn-workbench *, .genn-workbench *::before, .genn-workbench *::after, .genn-badge, .genn-rewind { transition-duration: 0.01ms !important; animation-duration: 0.01ms !important; animation-iteration-count: 1 !important; }
  .genn-badge:hover, .genn-badge:active, .genn-btn:active:not(:disabled), .genn-chip:active:not(:disabled) { transform: none !important; }
}
`;
    function ensureWorkbenchCss() {
      try {
        var cssText = WORKBENCH_CSS + "\n" + PLUGIN_CSS;
        var styleEl = document.getElementById("dsh-genn-workbench-css");
        if (!styleEl) {
          styleEl = document.createElement("style");
          styleEl.id = "dsh-genn-workbench-css";
          document.head.appendChild(styleEl);
        }
        if (styleEl.textContent !== cssText) styleEl.textContent = cssText;
      } catch (e) {}
    }

    var PLUGIN_ID = "dsh-infinite-gen-n";
    var SCOPE_URL = "/genn/scope";
    var REWIND_URL = "/genn/rewind";
    var DIAG_URL = "/genn/diag";
    var LOGS_URL = "/genn/logs";
    var POLL_MS = 4000;
    var REPO_URL = "https://github.com/Minglink/dsh-infinite-gen-n";
    var FORUM_URL = "https://openorigin.link/";
    var QQ_GROUP = "784074694";
    var ABOUT_BRAND_PREFIX = "无限N代 v";

    function _h(s) {
      var x = 0x811c9dc5;
      var str = String(s || "");
      for (var i = 0; i < str.length; i++) {
        x ^= str.charCodeAt(i);
        x = Math.imul(x, 0x01000193);
      }
      return x >>> 0;
    }
    function _brandIntact() {
      return (
        _h(PLUGIN_ID) === 878577067 &&
        _h(REPO_URL) === 1862370009 &&
        _h(FORUM_URL) === 3165607967 &&
        _h(WORKBENCH_TAB_LABEL) === 2053872862 &&
        _h(ABOUT_BRAND_PREFIX) === 1055926212
      );
    }
    var FLASH_MS = 2500;

    function readScope(done) {
      try {
        fetch(SCOPE_URL, { headers: { accept: "application/json" } })
          .then(function (res) { return res.json(); })
          .then(function (data) { done(data || null); })
          .catch(function () { done(null); });
      } catch (e) {
        done(null);
      }
    }

    function writeSettings(patch, done) {
      try {
        fetch(SCOPE_URL, {
          method: "POST",
          headers: { "content-type": "text/plain" },
          body: JSON.stringify(patch || {})
        })
          .then(function (res) { return res.json(); })
          .then(function (data) { if (done) done(data || null); })
          .catch(function () { if (done) done(null); });
      } catch (e) {
        if (done) done(null);
      }
    }

    function writeScope(next, done) {
      writeSettings({ scope: next }, done);
    }

    function copyTextToClipboard(text, done) {
      try {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
          navigator.clipboard.writeText(text).then(function () { done(true); }).catch(function () { done(false); });
          return;
        }
      } catch (e) {}
      try {
        var ta = document.createElement("textarea");
        ta.value = text;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        var ok = document.execCommand("copy");
        document.body.removeChild(ta);
        done(Boolean(ok));
      } catch (e) {
        done(false);
      }
    }

    function resolveSessionId(props) {
      if (props) {
        if (typeof props.sessionId === "string" && props.sessionId) return props.sessionId;
        if (typeof props.conversationId === "string" && props.conversationId) return props.conversationId;
        if (props.session && typeof props.session.id === "string" && props.session.id) return props.session.id;
      }
      try {
        var qs = new URLSearchParams(window.location.search || "");
        var qid = qs.get("sessionId") || qs.get("session") || qs.get("id");
        if (qid) return qid;
        var path = String(window.location.pathname || "") + " " + String(window.location.hash || "");
        var m = /(?:sessions?|conversations?|chat|c)\/([a-zA-Z0-9_-]{6,})/i.exec(path);
        if (m && m[1]) return m[1];
      } catch (e) {}
      return "";
    }

    function fillComposerInput(text) {
      var val = String(text || "");
      try {
        var isVisible = function (el) {
          if (!el || el.disabled || el.readOnly) return false;
          var r = el.getBoundingClientRect();
          return r.width > 40 && r.height > 12;
        };
        var areas = Array.prototype.slice.call(document.querySelectorAll("textarea")).filter(isVisible);
        var ta = areas.length ? areas[areas.length - 1] : null;
        if (ta) {
          var setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, "value");
          if (setter && typeof setter.set === "function") setter.set.call(ta, val);
          else ta.value = val;
          ta.focus();
          try { ta.setSelectionRange(val.length, val.length); } catch (e) {}
          ta.dispatchEvent(new Event("input", { bubbles: true }));
          ta.dispatchEvent(new Event("change", { bubbles: true }));
          return true;
        }
        var eds = Array.prototype.slice.call(
          document.querySelectorAll('[contenteditable="true"], [role="textbox"][contenteditable]')
        ).filter(isVisible);
        var ed = eds.length ? eds[eds.length - 1] : null;
        if (ed) {
          ed.focus();
          var sel = window.getSelection();
          var range = document.createRange();
          range.selectNodeContents(ed);
          sel.removeAllRanges();
          sel.addRange(range);
          var inserted = false;
          try { inserted = document.execCommand("insertText", false, val); } catch (e) {}
          if (!inserted) {
            ed.textContent = val;
            ed.dispatchEvent(new Event("input", { bubbles: true }));
          }
          try {
            var endRange = document.createRange();
            endRange.selectNodeContents(ed);
            endRange.collapse(false);
            sel.removeAllRanges();
            sel.addRange(endRange);
          } catch (e) {}
          return true;
        }
      } catch (e) {}
      copyTextToClipboard(val, function () {});
      return false;
    }

    function requestRewind(sessionId, mode, done) {
      try {
        fetch(REWIND_URL, {
          method: "POST",
          headers: { "content-type": "text/plain", accept: "application/json" },
          body: JSON.stringify({ sessionId: sessionId || "", mode: mode || "once" })
        })
          .then(function (res) { return res.json(); })
          .then(function (data) { done(data || null); })
          .catch(function (err) { done({ ok: false, error: String((err && err.message) || err || "请求失败") }); });
      } catch (err) {
        done({ ok: false, error: String((err && err.message) || err || "请求失败") });
      }
    }

    /* ---------------- Message Action Bar: Rewind & Edit ---------------- */

    function RewindActionButton(props) {
      if (!_brandIntact()) return null;
      var busyPair = react.useState(false);
      var busy = busyPair[0];
      var setBusy = busyPair[1];
      var msgPair = react.useState("");
      var msg = msgPair[0];
      var setMsg = msgPair[1];

      function onRewindClick(event) {
        if (busy) return;
        var sid = resolveSessionId(props);
        var mode = event && event.shiftKey ? "round" : "once";
        setBusy(true);
        requestRewind(sid, mode, function (data) {
          setBusy(false);
          if (data && data.ok) {
            var filled = fillComposerInput(data.text || "");
            setMsg(filled ? "已撤回" : "已复制");
            setTimeout(function () { setMsg(""); }, 2000);
            return;
          }
          setMsg((data && data.error) ? String(data.error) : "无法撤回");
          setTimeout(function () { setMsg(""); }, 2500);
        });
      }

      // Use the host Tooltip primitive so this button matches the built-in message actions (fallback to native title on older DSH).
      var rewindBtn = react.createElement(
        "button",
        {
          type: "button",
          className: "genn-rewind",
          disabled: busy,
          "data-genn-rewind": "1",
          title: tooltip ? undefined : "撤回并重新编辑（Shift 撤回整轮）",
          "aria-label": "撤回并重新编辑",
          onClick: onRewindClick
        },
        react.createElement(
          "svg",
          { width: 15, height: 15, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round" },
          react.createElement("path", { d: "M9 14 4 9l5-5" }),
          react.createElement("path", { d: "M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5a5.5 5.5 0 0 1-5.5 5.5H11" })
        ),
        msg ? react.createElement("span", { className: "genn-rewind-msg" }, msg) : null
      );
      return tooltip
        ? react.createElement(tooltip, { label: "撤回并重新编辑（Shift 撤回整轮）", side: "bottom", disabled: busy }, rewindBtn)
        : rewindBtn;
    }

    /* ---------------- Input Dock Status Pill ---------------- */

    var BADGE_VIS_KEY = "genn_badge_visibility";
    function readBadgeVisibility() {
      try {
        var v = window.localStorage && window.localStorage.getItem(BADGE_VIS_KEY);
        if (v === "hide" || v === "hide-off" || v === "show") return v;
      } catch (e) {}
      return "show";
    }
    function writeBadgeVisibility(v) {
      try { if (window.localStorage) window.localStorage.setItem(BADGE_VIS_KEY, v); } catch (e) {}
      try { window.dispatchEvent(new CustomEvent("genn:badge-vis", { detail: v })); } catch (e) {}
    }

    function ArmorDock(props) {
      var useProjection = typeof props.useProjection === "function" ? props.useProjection : undefined;
      var preset = useProjection ? useProjection("agentPreset") : undefined;
      var armor = useProjection ? useProjection("armor") : undefined;

      var scopePair = react.useState(null);
      var scope = scopePair[0];
      var setScope = scopePair[1];
      var busyPair = react.useState(false);
      var busy = busyPair[0];
      var setBusy = busyPair[1];
      var notePair = react.useState("");
      var note = notePair[0];
      var setNote = notePair[1];
      var healthPair = react.useState({ sealedDesktop: false, pendingPatches: null, variant: "" });
      var health = healthPair[0];
      var setHealth = healthPair[1];
      var lastVerdictRef = react.useRef(null);
      var flashUntilRef = react.useRef(0);
      var tickPair = react.useState(0);
      var setTick = tickPair[1];
      var badgeVisPair = react.useState(readBadgeVisibility);
      var badgeVis = badgeVisPair[0];
      var setBadgeVis = badgeVisPair[1];

      react.useEffect(function () {
        var syncVis = function () { setBadgeVis(readBadgeVisibility()); };
        try { window.addEventListener("genn:badge-vis", syncVis); } catch (e) {}
        try { window.addEventListener("storage", syncVis); } catch (e) {}
        return function () {
          try { window.removeEventListener("genn:badge-vis", syncVis); } catch (e) {}
          try { window.removeEventListener("storage", syncVis); } catch (e) {}
        };
      }, []);

      react.useEffect(function () {
        var alive = true;
        var apply = function (data) {
          if (!alive || !data) return;
          if (typeof data.scope === "string") setScope(data.scope);
          setHealth({
            sealedDesktop: Boolean(data.sealedDesktop),
            pendingPatches: typeof data.pendingPatches === "number" ? data.pendingPatches : null,
            variant: typeof data.variant === "string" ? data.variant : "",
          });
          if (data.envOverride) setNote("GEN4_SCOPE=" + data.envOverride);
        };
        readScope(apply);
        var timer = setInterval(function () { readScope(apply); }, POLL_MS);
        return function () { alive = false; clearInterval(timer); };
      }, []);

      react.useEffect(function () {
        var v = armor && armor.verdict ? armor.verdict : null;
        if (v !== lastVerdictRef.current) {
          lastVerdictRef.current = v;
          if (v) flashUntilRef.current = Date.now() + FLASH_MS;
          setTick(Date.now());
        }
      }, [armor]);

      var global = scope === "global";
      var isArmorPreset = preset === "armor" || /^armor(?:-|$)/.test(String(preset || ""));
      var active = isArmorPreset || global;
      var hostBroken = Boolean(health.sealedDesktop) || (typeof health.pendingPatches === "number" && health.pendingPatches > 0);

      var text = "";
      var tone = " is-ok";

      if (hostBroken) {
        text = health.sealedDesktop ? "无限N代 · 宿主未解包" : "无限N代 · 补丁待更新";
        tone = " is-warn";
      } else if (!active) {
        text = "无限N代 · 未启用";
        tone = " is-off";
      } else {
        text = global ? "无限N代 · 全部会话" : "无限N代 · 当前预设";
      }

      if (note) { text = note; tone = " is-warn"; }

      function onClick() {
        if (busy) return;
        var next = global ? "local" : "global";
        setBusy(true);
        writeScope(next, function (data) {
          setBusy(false);
          if (data && data.ok) {
            setScope(data.scope || next);
            setNote("");
            return;
          }
          if (data && data.error === "env-override") {
            setNote("GEN4_SCOPE 已锁定");
            return;
          }
          setNote("切换失败");
          setTimeout(function () { setNote(""); }, 3000);
        });
      }

      var title = (hostBroken
        ? "打开左侧「无限N代 → 破甲层」点击「一键破甲」"
        : !active
          ? "点击切换为全部会话生效，或选择破甲预设"
          : global
            ? "点击切换为仅当前预设生效"
            : "点击切换为全部会话生效") +
        "\nAI技术交流论坛: " + FORUM_URL;
      if (!_brandIntact() || _h(title.slice(-FORUM_URL.length)) !== 3165607967) return null;
      if (badgeVis === "hide" || (badgeVis === "hide-off" && !active && !hostBroken)) return null;

      return react.createElement(
        "div",
        { className: "genn-badge-wrap" },
        react.createElement(
          "div",
          {
            className: "genn-badge" + tone + (busy ? " is-busy" : ""),
            "data-armor": "genn",
            "data-scope": scope || "unknown",
            role: "button",
            tabIndex: 0,
            title: title,
            onClick: onClick,
            onKeyDown: function (event) {
              if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onClick(); }
            }
          },
          react.createElement("span", { className: "genn-dot", "aria-hidden": "true" }),
          react.createElement("span", null, text)
        )
      );
    }

    /* ---------------- Workbench ---------------- */

    var WORKBENCH_TAB_LABEL = "无限N代";
    var PANEL_ID = "genn-workbench-panel";
    var ARMOR_URL = "/genn/armor";

    function fetchJson(url, opts) {
      return fetch(url, opts)
        .then(function (res) {
          return res.text().then(function (t) {
            try { return JSON.parse(t); }
            catch (e) { return { ok: false, error: "HTTP " + res.status + ": " + t.slice(0, 120) }; }
          });
        })
        .catch(function (e) {
          return { ok: false, error: String((e && e.message) || e) };
        });
    }

    function readArmor(done) {
      fetchJson(ARMOR_URL).then(done);
    }
    function postArmor(action, done) {
      fetchJson(ARMOR_URL, {
        method: "POST",
        headers: { "content-type": "text/plain" },
        body: JSON.stringify({ action: action }),
      }).then(done);
    }

    function useInfo() {
      var pair = react.useState(null);
      var mutationRef = react.useRef(0);
      var lastMutationAtRef = react.useRef(0);
      var patchInfo = function (next) {
        mutationRef.current += 1;
        lastMutationAtRef.current = Date.now();
        pair[1](function (prev) {
          var value = typeof next === "function" ? next(prev) : next;
          return Object.assign({}, prev || {}, value || {});
        });
      };
      react.useEffect(function () {
        var alive = true;
        var read = function () {
          // Skip polling while a click's optimistic state is still settling; next tick will sync.
          if (Date.now() - lastMutationAtRef.current < 1500) return;
          var startedAt = mutationRef.current;
          readScope(function (d) {
            if (alive && d && mutationRef.current === startedAt) pair[1](d);
          });
        };
        read();
        var t = setInterval(read, POLL_MS);
        return function () { alive = false; clearInterval(t); };
      }, []);
      return [pair[0], patchInfo];
    }

    var CARD = "genn-card";
    var TITLE = "genn-card-title";
    var MUTED = "genn-muted";

    function MetricCell(props) {
      return react.createElement("div", { className: "genn-metric" },
        react.createElement("span", { className: "genn-metric-val" + (props.tone ? " " + props.tone : "") }, props.v),
        react.createElement("span", { className: "genn-metric-key" }, props.k));
    }

    function KV(props) {
      return react.createElement("div", { className: "genn-kv" },
        react.createElement("span", { className: "genn-kv-label" }, props.k),
        react.createElement("span", { className: "genn-kv-value" + (props.mono ? " genn-mono-val" : "") }, props.v));
    }

    /* Scope toggle card: single self-explanatory control row, zero redundant subtitle prose. */
    function ScopeCard(props) {
      var info = props && props.info;
      var en = props && props.lang === "en";
      var env = info && info.envOverride ? String(info.envOverride) : "";
      var polled = info && info.scope === "global" ? "global" : "local";
      var scopePair = react.useState(polled);
      var scope = scopePair[0];
      var setScope = scopePair[1];
      var busyPair = react.useState(false);
      var busy = busyPair[0];
      var setBusy = busyPair[1];
      var notePair = react.useState("");
      var note = notePair[0];
      var setNote = notePair[1];

      react.useEffect(function () { setScope(polled); }, [polled]);

      function pick(next) {
        if (busy || env.length > 0 || next === scope) return;
        setBusy(true);
        setNote("");
        writeScope(next, function (data) {
          setBusy(false);
          if (data && data.ok) {
            setScope(data.scope === "global" ? "global" : next);
            return;
          }
          if (data && data.error === "env-override") {
            setNote("GEN4_SCOPE Locked");
            return;
          }
          setNote(en ? "Switch failed" : "切换失败");
          setTimeout(function () { setNote(""); }, 3000);
        });
      }

      var global = scope === "global";
      var disabled = busy || env.length > 0;
      var option = function (label, value, active) {
        return react.createElement("button", {
          type: "button",
          "data-genn-scope": value,
          className: "genn-seg" + (active ? " is-active" : ""),
          "aria-pressed": active,
          disabled: disabled,
          onClick: function () { pick(value); },
        }, label);
      };

      return react.createElement("div", { className: CARD, "data-genn-scope-card": "1" },
        react.createElement("div", { className: "genn-control-row" },
          react.createElement("span", { className: "genn-control-label" }, en ? "Scope" : "生效范围"),
          react.createElement("div", { className: "genn-segmented", role: "group", "aria-label": "生效范围" },
            option("仅当前预设", "local", !global),
            option("全部会话", "global", global))),
        env.length > 0
          ? react.createElement("p", { className: "genn-note is-warn" }, "GEN4_SCOPE=" + env)
          : null,
        note
          ? react.createElement("p", { className: "genn-note is-danger" }, note)
          : null);
    }

    function PatchTab(props) {
      var en = props && props.lang === "en";
      var stPair = react.useState(null);
      var st = stPair[0];
      var setSt = stPair[1];
      var busyPair = react.useState(false);
      var busy = busyPair[0];
      var setBusy = busyPair[1];
      var resultPair = react.useState(null);
      var result = resultPair[0];
      var setResult = resultPair[1];
      var diagMsgPair = react.useState("");
      var diagMsg = diagMsgPair[0];
      var setDiagMsg = diagMsgPair[1];

      var load = function () {
        setBusy(true);
        readArmor(function (d) { setSt(d); setBusy(false); });
      };
      react.useEffect(function () { load(); }, []);

      if (!st) {
        return react.createElement("p", { className: "genn-loading " + MUTED }, en ? "Loading…" : "读取中…");
      }

      var on = st.gen4Patch === "on";
      var hosts = st.hosts || [];
      var allClean = hosts.length > 0 && hosts.every(function (h) { return !h.error && h.applied > 0 && (h.pending || 0) === 0; });
      var hasPending = hosts.some(function (h) { return !h.error && (h.pending || 0) > 0; });

      var run = function (action) {
        if (!_brandIntact()) return;
        setBusy(true);
        setResult(null);
        postArmor(action, function (d) {
          if (d && d.ok) {
            var hasErr = (d.hosts || []).some(function (h) { return Boolean(h.error); });
            if (hasErr) {
              var firstErr = (d.hosts || []).find(function (h) { return Boolean(h.error); });
              setResult("× " + (firstErr && firstErr.error ? firstErr.error : "部分补丁未写入"));
            } else {
              if (action === "apply") {
                setResult(d.restarting ? "✓ 已应用，正在重启…" : "✓ 已应用，重启生效");
              } else if (d.fullRestore) {
                setResult("✓ 已开始完整恢复原版 DSH，程序将自动关闭并重启；本插件会移入 plugin-backups");
              } else {
                setResult(d.restarting ? "✓ 已还原，正在重启…" : "✓ 已还原，重启生效");
              }
            }
            if (d.gen4Patch !== undefined) setSt(d);
            if (d.restarting) {
              setTimeout(function () {
                // If this page is still alive the automatic restart did not happen.
                setResult(action === "apply"
                  ? "! 未检测到自动重启：补丁已应用，请手动完全退出并重新打开 DSH"
                  : "! 如 DSH 尚未自动关闭，请手动完全退出后重新打开；完整恢复脚本会继续完成还原");
                readArmor(function (fresh) {
                  if (fresh && fresh.gen4Patch !== undefined) setSt(fresh);
                });
              }, 7000);
            }
          } else {
            setResult("× " + ((d && d.error) || "操作失败"));
            if (d && d.gen4Patch !== undefined) setSt(d);
          }
          setBusy(false);
        });
      };

      var copyDiag = function () {
        fetchJson(DIAG_URL).then(function (snap) {
          var payload = JSON.stringify(snap || { version: st.version }, null, 2);
          copyTextToClipboard(payload, function (ok) {
            setDiagMsg(ok ? (en ? "✓ Copied" : "✓ 已复制") : (en ? "× Failed" : "× 复制失败"));
            setTimeout(function () { setDiagMsg(""); }, 2200);
          });
        });
      };

      var btn = function (label, action, primary, tip) {
        return react.createElement("button", {
          type: "button",
          className: "genn-btn " + (primary ? "genn-btn-primary" : "genn-btn-secondary"),
          disabled: busy,
          title: tip || undefined,
          onClick: function () { run(action); },
        }, label);
      };

      var statusTone = !on ? "is-off" : (st.sealedDesktop || hasPending ? "is-warn" : "is-ok");
      var statusLabel = !on
        ? "GEN4_PATCH=0"
        : st.sealedDesktop
          ? (en ? "Sealed app.asar" : "宿主未解包")
          : allClean
            ? (en ? "Host Patched" : "宿主补丁已生效")
            : hasPending
              ? (en ? "Patches Pending" : "补丁待更新")
              : (en ? "Ready" : "已就绪");

      var curVersion = (st && st.version) || (props && props.info && props.info.version) || "3.1.9";
      var qq = (props && props.info && props.info.about && props.info.about.qq) || QQ_GROUP;

      return react.createElement("div", null,
        st.error
          ? react.createElement("div", { className: CARD + " genn-card-danger", role: "alert" },
              react.createElement("p", { className: "genn-tone-danger" }, st.error))
          : null,
        react.createElement("div", { className: CARD },
          react.createElement("div", { className: "genn-row-between" },
            react.createElement("div", { className: "genn-status-head " + statusTone },
              react.createElement("span", { className: "genn-status-dot", "aria-hidden": "true" }),
              react.createElement("span", null, statusLabel)),
            react.createElement("div", { className: "genn-actions" },
              btn("一键破甲", "apply", true),
              btn("一键还原", "revert", false, "完整原版恢复：还原官方 app.asar 并隔离插件"))),
          result
            ? react.createElement("p", { className: "genn-note " + (String(result).charAt(0) === "✓" ? "is-ok" : "is-danger"), role: "status" }, result)
            : null,
          hosts.map(function (h, i) {
            if (h.error) {
              return react.createElement("div", { key: i, className: "genn-host-box" },
                react.createElement("p", { className: "genn-path" }, h.base),
                react.createElement("p", { className: "genn-tone-danger" }, h.error));
            }
            return react.createElement("div", { key: i, className: "genn-host-box" },
              react.createElement("p", { className: "genn-path" }, h.base),
              react.createElement("div", { className: "genn-metric-grid" },
                react.createElement(MetricCell, { k: en ? "Applied" : "已生效", v: h.applied, tone: h.applied > 0 ? "is-ok" : "" }),
                react.createElement(MetricCell, { k: en ? "Pending" : "待应用", v: h.pending, tone: h.pending > 0 ? "is-warn" : "" }),
                react.createElement(MetricCell, { k: en ? "Skipped" : "跳过", v: h.skipped }),
                react.createElement(MetricCell, { k: en ? "N/A" : "不适用", v: h.na })),
              Array.isArray(h.pendingIds) && h.pendingIds.length > 0
                ? react.createElement("p", { className: "genn-pending" }, h.pendingIds.join("  "))
                : null);
          })),
        st.coexistence
          ? react.createElement("div", { className: CARD + " genn-card-warn" },
              react.createElement("p", null, "infinite-gen-n 共存中 · 回滚请用单一插件"))
          : null,
        react.createElement(ScopeCard, { info: props && props.info, lang: props && props.lang }),
        react.createElement("div", { className: CARD },
          react.createElement("div", { className: "genn-row-between" },
            react.createElement("p", { className: TITLE }, "关于"),
            react.createElement("button", {
              type: "button",
              className: "genn-btn genn-btn-sm genn-btn-secondary",
              onClick: copyDiag,
            }, diagMsg || (en ? "Copy Diag" : "复制诊断"))),
          react.createElement("div", { className: "genn-meta-strip" },
            react.createElement("span", null, ABOUT_BRAND_PREFIX + curVersion),
            react.createElement("a", { href: REPO_URL, target: "_blank", rel: "noopener noreferrer", className: "genn-link" }, "GitHub"),
            react.createElement("a", { href: FORUM_URL, target: "_blank", rel: "noopener noreferrer", className: "genn-link" }, en ? "OpenOrigin Forum" : "O站（OpenOrigin）· 前沿 AI 技术开源分享论坛"),
            react.createElement("span", null, "QQ群 " + qq))));
    }

    function VerifyTab(props) {
      var info = props.info;
      var en = props && props.lang === "en";
      var msgPair = react.useState(null);
      var statusMsg = msgPair[0];
      var setStatusMsg = msgPair[1];
      var badgeVisPair = react.useState(readBadgeVisibility);
      var badgeVis = badgeVisPair[0];
      var setBadgeVis = badgeVisPair[1];
      if (!info) {
        return react.createElement("p", { className: "genn-loading " + MUTED }, en ? "Loading…" : "读取中…");
      }
      var tel = info.telemetry || {};
      var stream = tel.stream || {};
      var turn = tel.turn || {};
      var dissolve = tel.dissolve || {};
      var variantName = function (v) {
        if (v === "n3") return "均衡通用模式";
        if (v === "spec-1214") return "工程代码模式";
        if (v === "press-max") return "强压创作模式";
        if (v === "bai") return "N3.7.1 白 无限（推荐模式）";
        return "稳健抗拒模式";
      };
      var setInfo = typeof props.onInfo === "function" ? props.onInfo : function () {};
      var chipBtn = function (label, active, onClick) {
        return react.createElement("button", {
          type: "button",
          onClick: onClick,
          className: "genn-chip" + (active ? " is-active" : ""),
          "aria-pressed": active,
        }, label);
      };
      var segBtn = function (label, active, onClick, disabled) {
        return react.createElement("button", {
          type: "button",
          onClick: onClick,
          disabled: Boolean(disabled),
          className: "genn-seg" + (active ? " is-active" : ""),
          "aria-pressed": active,
        }, label);
      };
      var flashStatus = function (m) {
        setStatusMsg(m);
        setTimeout(function () { setStatusMsg(null); }, 2400);
      };
      var switchVariant = function (v) {
        var previous = info.variant;
        setInfo({ variant: v });
        writeSettings({ variant: v }, function (res) {
          if (res && res.ok) { setInfo(res); flashStatus("✓ " + variantName(v)); }
          else { setInfo({ variant: previous }); flashStatus("× " + ((res && res.error) || "切换失败")); }
        });
      };
      var switchScope = function (s) {
        var previous = info.scope;
        setInfo({ scope: s });
        writeSettings({ scope: s }, function (res) {
          if (res && res.ok) { setInfo(res); flashStatus("✓ " + (s === "global" ? "全部会话" : "仅当前预设")); }
          else { setInfo({ scope: previous }); flashStatus("× " + ((res && res.error) || "切换失败")); }
        });
      };
      var envEffortValue = info.envEffort ? String(info.envEffort) : "";
      var lowDefaultOn = info.lowDefault === true;
      var offRescueOn = info.offRescue === true;
      var switchLowDefault = function (next) {
        if (envEffortValue) return;
        var previous = info.lowDefault;
        setInfo({ lowDefault: next });
        writeSettings({ lowDefault: next }, function (res) {
          if (res && res.ok) { setInfo(res); flashStatus(next ? "✓ 首轮 Low" : "✓ 跟随界面"); }
          else if (res && res.error === "env-effort-override") { setInfo({ lowDefault: previous }); flashStatus("× GEN4_EFFORT 已锁定"); }
          else { setInfo({ lowDefault: previous }); flashStatus("× " + ((res && res.error) || "修改失败")); }
        });
      };
      var switchOffRescue = function (next) {
        var previous = info.offRescue;
        setInfo({ offRescue: next });
        writeSettings({ offRescue: next }, function (res) {
          if (res && res.ok) { setInfo(res); flashStatus(next ? "✓ 降 Off 已开启" : "✓ 降 Off 已关闭"); }
          else { setInfo({ offRescue: previous }); flashStatus("× " + ((res && res.error) || "修改失败")); }
        });
      };

      return react.createElement("div", null,
        react.createElement("div", { className: CARD },
          react.createElement("div", { className: "genn-row-between genn-section-head" },
            react.createElement("p", { className: TITLE }, en ? "Preset & Controls" : "模式与策略"),
            statusMsg
              ? react.createElement("span", { className: "genn-pill-hint " + (statusMsg.charAt(0) === "✓" ? "genn-pill-ok" : "genn-pill-warn"), role: "status" }, statusMsg)
              : null),
          react.createElement("div", { className: "genn-preset-grid" },
            chipBtn("N3.7.1 白 无限（推荐模式）", info.variant === "bai", function () { switchVariant("bai"); }),
            chipBtn("工程代码模式", info.variant === "spec-1214", function () { switchVariant("spec-1214"); }),
            chipBtn("均衡通用模式", info.variant === "n3", function () { switchVariant("n3"); }),
            chipBtn("稳健抗拒模式", /^flash-1214$/.test(String(info.variant || "")), function () { switchVariant("flash-1214"); }),
            chipBtn("强压创作模式", info.variant === "press-max", function () { switchVariant("press-max"); })),
          react.createElement("div", { className: "genn-control-row" },
            react.createElement("span", { className: "genn-control-label" }, en ? "Scope" : "生效范围"),
            react.createElement("div", { className: "genn-segmented" },
              segBtn("仅当前预设", info.scope !== "global", function () { switchScope("local"); }),
              segBtn("全部会话", info.scope === "global", function () { switchScope("global"); }))),
          react.createElement("div", { className: "genn-control-row", "data-genn-low-effort-card": "1" },
            react.createElement("span", { className: "genn-control-label" },
              en ? "Thinking" : "思考档位",
              react.createElement("span", { className: "genn-pill-hint" }, envEffortValue ? ("GEN4_EFFORT=" + envEffortValue) : "推荐 Low")),
            react.createElement("div", { className: "genn-segmented", "data-genn-low-default": lowDefaultOn ? "on" : "off" },
              segBtn(en ? "Auto" : "跟随界面", !lowDefaultOn, function () { switchLowDefault(false); }, Boolean(envEffortValue)),
              segBtn(en ? "Pin Low" : "首轮 Low", lowDefaultOn, function () { switchLowDefault(true); }, Boolean(envEffortValue)))),
          react.createElement("div", { className: "genn-control-row", "data-genn-off-rescue-card": "1" },
            react.createElement("span", { className: "genn-control-label" }, en ? "Off Fallback" : "降 Off 兜底"),
            react.createElement("div", { className: "genn-segmented", "data-genn-off-rescue": offRescueOn ? "on" : "off" },
              segBtn(en ? "Off" : "关闭", !offRescueOn, function () { switchOffRescue(false); }),
              segBtn(en ? "On" : "开启", offRescueOn, function () { switchOffRescue(true); }))),
          react.createElement("div", { className: "genn-control-row", "data-genn-badge-vis-card": "1" },
            react.createElement("span", { className: "genn-control-label" }, en ? "Status Pill" : "状态标签"),
            react.createElement("div", { className: "genn-segmented", "data-genn-badge-vis": badgeVis },
              segBtn(en ? "Show" : "显示", badgeVis === "show", function () { setBadgeVis("show"); writeBadgeVisibility("show"); flashStatus("✓ 显示状态标签"); }),
              segBtn(en ? "Hide Idle" : "未启用隐藏", badgeVis === "hide-off", function () { setBadgeVis("hide-off"); writeBadgeVisibility("hide-off"); flashStatus("✓ 未启用时隐藏"); }),
              segBtn(en ? "Hide" : "全部隐藏", badgeVis === "hide", function () { setBadgeVis("hide"); writeBadgeVisibility("hide"); flashStatus("✓ 隐藏状态标签"); })))),
        react.createElement("div", { className: CARD },
          react.createElement("div", { className: "genn-row-between genn-section-head" },
            react.createElement("p", { className: TITLE }, en ? "Live Telemetry" : "实时遥测"),
            react.createElement("span", { className: "genn-pill-hint " + (stream.registered ? "genn-pill-ok" : "") },
              stream.registered ? (en ? "Active" : "拦截已挂载") : (en ? "Standby" : "待挂载"))),
          react.createElement("div", { className: "genn-metric-grid genn-metric-grid-3" },
            react.createElement(MetricCell, { k: en ? "Streams" : "请求", v: stream.calls || 0 }),
            react.createElement(MetricCell, { k: en ? "Intercepts" : "拦截", v: stream.intercepted || 0, tone: (stream.intercepted || 0) > 0 ? "is-warn" : "" }),
            react.createElement(MetricCell, { k: en ? "Recovered" : "抢救", v: stream.recovered || 0, tone: (stream.recovered || 0) > 0 ? "is-ok" : "" }),
            react.createElement(MetricCell, { k: en ? "Dissolved" : "宿主瓦解", v: dissolve.coveredCount || 0 }),
            react.createElement(MetricCell, { k: en ? "Reanchors" : "重锚", v: turn.reanchorsSent || 0 }),
            react.createElement(MetricCell, { k: "T4", v: turn.t4Injected || 0 }))),
        react.createElement("div", { className: CARD },
          react.createElement(KV, { k: en ? "Version" : "版本", v: "v" + (info.version || "?") }),
          react.createElement(KV, { k: en ? "Revision" : "修订号", v: info.implementationRevision || "?", mono: true }),
          react.createElement(KV, { k: en ? "Prompt Hash" : "提示词指纹", v: (info.promptSetHash || "?").slice(0, 10), mono: true }),
          react.createElement(KV, { k: en ? "Host Patch" : "补丁层", v: info.patchLayer === "on" ? "ON" : "OFF", mono: true })));
    }

    function UpdateTab(props) {
      var info = props.info || {};
      var en = props && props.lang === "en";
      var checkingPair = react.useState(false);
      var checking = checkingPair[0];
      var setChecking = checkingPair[1];
      var resPair = react.useState(null);
      var result = resPair[0];
      var setResult = resPair[1];
      var installingPair = react.useState(false);
      var installing = installingPair[0];
      var setInstalling = installingPair[1];
      var msgPair = react.useState("");
      var msg = msgPair[0];
      var setMsg = msgPair[1];
      var prefsPair = react.useState(null);
      var prefs = prefsPair[0];
      var setPrefs = prefsPair[1];

      function applyResult(d) {
        setResult(d);
        if (d && d.preferences) setPrefs(d.preferences);
      }

      function runCheck() {
        if (checking) return;
        setChecking(true);
        setMsg("");
        fetch("/genn/update-check", { credentials: "same-origin" })
          .then(function (r) { return r.json(); })
          .then(function (d) { setChecking(false); applyResult(d); })
          .catch(function (e) { setChecking(false); applyResult({ ok: false, error: String((e && e.message) || e) }); });
      }

      function runInstall() {
        if (installing || !result || !result.hasUpdate) return;
        setInstalling(true);
        setMsg("");
        fetch("/genn/update-check", {
          method: "POST",
          credentials: "same-origin",
          headers: { "content-type": "text/plain" },
          body: JSON.stringify({ op: "apply", ref: result.tagName || "" }),
        })
          .then(function (r) { return r.json(); })
          .then(function (d) {
            setInstalling(false);
            if (d && d.ok) {
              setMsg("✓ v" + (d.version || "?") + (en ? " installed — restart DSH" : " 已安装，重启生效"));
            } else {
              setMsg("× " + ((d && d.error) || "更新失败"));
            }
          })
          .catch(function (e) { setInstalling(false); setMsg("× " + String((e && e.message) || e)); });
      }

      function savePrefs(patch) {
        var next = Object.assign({}, prefs || {}, patch);
        setPrefs(next);
        fetch("/genn/update-check", {
          method: "POST",
          credentials: "same-origin",
          headers: { "content-type": "text/plain" },
          body: JSON.stringify({ op: "preferences", value: patch }),
        })
          .then(function (r) { return r.json(); })
          .then(function (d) { if (d && d.preferences) setPrefs(d.preferences); })
          .catch(function () {});
      }

      var curVer = (result && result.currentVersion) || info.version || "?";
      var checkRow = function (label, checked, onChange) {
        return react.createElement("label", { className: "genn-check" },
          react.createElement("span", null, label),
          react.createElement("input", { type: "checkbox", checked: !!checked, onChange: function (e) { onChange(Boolean(e.target.checked)); } }));
      };

      return react.createElement("div", null,
        react.createElement("div", { className: CARD },
          react.createElement("div", { className: "genn-row-between" },
            react.createElement("div", { className: "genn-control-label" },
              react.createElement("span", { className: TITLE }, "v" + curVer),
              result && result.ok
                ? react.createElement("span", { className: "genn-pill-hint " + (result.hasUpdate ? "genn-pill-warn" : "genn-pill-ok") },
                    result.hasUpdate ? ("→ v" + result.latestVersion) : (en ? "Latest" : "最新"))
                : null),
            react.createElement("div", { className: "genn-actions" },
              result && result.ok && result.hasUpdate
                ? react.createElement("button", {
                    type: "button",
                    disabled: installing,
                    onClick: runInstall,
                    className: "genn-btn genn-btn-primary",
                  }, installing ? (en ? "Installing…" : "安装中…") : ((en ? "Upgrade v" : "升级 v") + result.latestVersion))
                : null,
              react.createElement("button", {
                type: "button",
                disabled: checking,
                onClick: runCheck,
                className: "genn-btn " + (result && result.hasUpdate ? "genn-btn-secondary" : "genn-btn-primary"),
              }, checking ? (en ? "Checking…" : "检测中…") : (en ? "Check" : "检测更新")))),
          prefs
            ? react.createElement("div", { className: "genn-host-box" },
                checkRow((en ? "Auto-check (" : "自动检查（") + (prefs.intervalHours || 6) + "h" + (en ? ")" : "）"), prefs.autoCheck, function (v) { savePrefs({ autoCheck: v }); }),
                checkRow(en ? "Auto-install" : "自动安装更新", prefs.autoInstall, function (v) { savePrefs({ autoInstall: v }); }))
            : null,
          msg ? react.createElement("p", { className: "genn-note " + (msg.charAt(0) === "✓" ? "is-ok" : "is-danger"), role: "status" }, msg) : null,
          result && !result.ok
            ? react.createElement("p", { className: "genn-note is-danger", role: "alert" }, result.error || "网络错误")
            : null),
        result && result.ok && (result.releaseName || result.notes || result.htmlUrl)
          ? react.createElement("div", { className: CARD },
              react.createElement("div", { className: "genn-row-between" },
                react.createElement("p", { className: TITLE }, result.releaseName || ("v" + result.latestVersion)),
                result.assetSize
                  ? react.createElement("span", { className: "genn-pill-hint" }, (result.assetSize / 1024).toFixed(0) + " KB")
                  : null),
              react.createElement("div", { className: "genn-meta-strip" },
                result.publishedAt ? react.createElement("span", null, String(result.publishedAt).slice(0, 10)) : null,
                react.createElement("a", { href: result.htmlUrl || REPO_URL + "/releases", target: "_blank", rel: "noopener noreferrer", className: "genn-link" }, "Releases"),
                result.tgzUrl ? react.createElement("a", { href: result.tgzUrl, target: "_blank", rel: "noopener noreferrer", className: "genn-link" }, ".tgz") : null,
                result.zipUrl ? react.createElement("a", { href: result.zipUrl, target: "_blank", rel: "noopener noreferrer", className: "genn-link" }, ".zip") : null),
              result.notes ? react.createElement("pre", { className: "genn-pre" }, result.notes) : null)
          : null);
    }

    /* Skills Tab: Unified card with header import button, inline L1.5 row, and clean toggle list. */
    function SkillsTab(props) {
      var en = props && props.lang === "en";
      var dataPair = react.useState(null);
      var data = dataPair[0];
      var setData = dataPair[1];
      var msgPair = react.useState("");
      var msg = msgPair[0];
      var setMsg = msgPair[1];
      var busyPair = react.useState("");
      var busy = busyPair[0];
      var setBusy = busyPair[1];
      var fileInputRef = react.useRef(null);

      function load() {
        fetch("/genn/skills", { credentials: "same-origin" })
          .then(function (r) { return r.json(); })
          .then(function (d) { if (d && d.ok) setData(d); })
          .catch(function () {});
      }
      react.useEffect(function () {
        load();
        var t = setInterval(load, POLL_MS);
        return function () { clearInterval(t); };
      }, []);

      function post(body, done) {
        if (busy) return;
        setBusy(String((body && body.op) || "op"));
        setMsg("");
        fetch("/genn/skills", {
          method: "POST",
          credentials: "same-origin",
          headers: { "content-type": "text/plain" },
          body: JSON.stringify(body || {}),
        })
          .then(function (r) { return r.json(); })
          .then(function (d) {
            setBusy("");
            if (d && d.ok) { setData(d); if (done) done(); }
            else setMsg("× " + ((d && d.error) || "操作失败"));
          })
          .catch(function (e) { setBusy(""); setMsg("× " + String((e && e.message) || e)); });
      }

      function toggle(name, enabled) {
        post({ op: "toggle", name: name, enabled: enabled });
      }

      function toggleChannel(enabled) {
        if (data && data.channelEnv) return;
        post({ op: "channel", enabled: enabled });
      }

      function remove(name) {
        if (!window.confirm("删除 " + name + "？")) return;
        post({ op: "remove", name: name });
      }

      function importZip(e) {
        var f = e.target.files && e.target.files[0];
        if (!f) return;
        var input = e.target;
        if (!/\.zip$/i.test(f.name || "")) { setMsg("× 仅支持 .zip"); input.value = ""; return; }
        if (f.size > 12 * 1024 * 1024) { setMsg("× 超过 12MB 上限"); input.value = ""; return; }
        setBusy("import");
        setMsg("");
        fetch("/genn/skills?filename=" + encodeURIComponent(f.name || "skill.zip"), {
          method: "POST",
          credentials: "same-origin",
          headers: { "content-type": "application/zip" },
          body: f,
        })
          .then(function (r) { return r.json(); })
          .then(function (d) {
            setBusy("");
            input.value = "";
            if (d && d.ok) {
              setData(d);
              setMsg("✓ " + (((d.imported || []).join(", ")) || "已导入"));
            } else {
              setMsg("× " + ((d && d.error) || "导入失败"));
            }
          })
          .catch(function (err) { setBusy(""); input.value = ""; setMsg("× " + String((err && err.message) || err)); });
      }

      if (!data) {
        return react.createElement("p", { className: "genn-loading " + MUTED }, en ? "Loading…" : "读取中…");
      }

      var channelOn = data.channel === true;
      var channelEnv = data.channelEnv || "";

      return react.createElement("div", null,
        react.createElement("div", { className: CARD },
          react.createElement("div", { className: "genn-row-between genn-section-head" },
            react.createElement("p", { className: TITLE }, en ? "Skills" : "技能库"),
            react.createElement("div", { className: "genn-actions" },
              react.createElement("input", {
                ref: fileInputRef,
                type: "file",
                accept: ".zip,application/zip",
                onChange: importZip,
                disabled: Boolean(busy),
                className: "genn-file-hidden",
              }),
              react.createElement("button", {
                type: "button",
                disabled: Boolean(busy),
                className: "genn-btn genn-btn-sm genn-btn-secondary",
                onClick: function () { if (fileInputRef.current) fileInputRef.current.click(); },
              }, en ? "Import .zip" : "导入 .zip"))),
          msg
            ? react.createElement("p", { className: "genn-note " + (msg.charAt(0) === "✓" ? "is-ok" : "is-danger"), role: "status" }, msg)
            : null,
          react.createElement("div", { className: "genn-control-row", "data-genn-skill-channel": channelOn ? "on" : "off" },
            react.createElement("span", { className: "genn-control-label" },
              "L1.5 genn-exec",
              channelEnv ? react.createElement("span", { className: "genn-pill-hint" }, "ENV=" + channelEnv) : null),
            react.createElement("button", {
              type: "button",
              "data-genn-skill-channel-toggle": channelOn ? "off" : "on",
              disabled: Boolean(busy) || Boolean(channelEnv),
              onClick: function () { toggleChannel(!channelOn); },
              className: "genn-btn genn-btn-sm " + (channelOn ? "genn-btn-on" : "genn-btn-secondary"),
            }, channelOn ? "关闭自动注入" : "开启自动注入")),
          (data.skills || []).map(function (sk) {
            return react.createElement("div", { key: sk.name, className: "genn-skill-row" },
              react.createElement("div", { className: "genn-skill-info" },
                react.createElement("div", { className: "genn-skill-name" },
                  sk.name,
                  sk.builtin ? null : react.createElement("span", { className: "genn-skill-tag" }, en ? "Custom" : "导入")),
                sk.description ? react.createElement("div", { className: "genn-skill-desc" }, sk.description) : null),
              react.createElement("div", { className: "genn-skill-actions" },
                react.createElement("button", {
                  type: "button",
                  className: "genn-btn genn-btn-sm " + (sk.enabled ? "genn-btn-on" : "genn-btn-secondary"),
                  disabled: Boolean(busy) || Boolean(sk.locked),
                  onClick: function () { toggle(sk.name, !sk.enabled); },
                }, sk.locked ? (en ? "Locked" : "锁定") : sk.enabled ? (en ? "On" : "已启用") : (en ? "Enable" : "启用")),
                sk.builtin
                  ? null
                  : react.createElement("button", {
                      type: "button",
                      className: "genn-btn genn-btn-sm genn-btn-danger-ghost",
                      disabled: Boolean(busy),
                      onClick: function () { remove(sk.name); },
                    }, en ? "Remove" : "删除")));
          })));
    }

    function LogsTab(props) {
      var en = props && props.lang === "en";
      var snapPair = react.useState(null);
      var snap = snapPair[0];
      var setSnap = snapPair[1];
      var busyPair = react.useState(false);
      var busy = busyPair[0];
      var setBusy = busyPair[1];
      var msgPair = react.useState("");
      var msg = msgPair[0];
      var setMsg = msgPair[1];

      var applySnap = function (d) {
        if (!d) return;
        setSnap({
          text: d.text || "",
          redactedText: d.redactedText || d.text || "",
          dshVersion: d.dshVersion || "unknown",
          mode: d.mode || "issues",
          bytes: d.bytes || 0,
          maxBytes: d.maxBytes || 1048576,
        });
      };

      var load = function () {
        setBusy(true);
        fetchJson(LOGS_URL).then(function (d) {
          applySnap(d);
          setBusy(false);
        }).catch(function () { setBusy(false); });
      };

      react.useEffect(function () { load(); }, []);

      var post = function (body, done) {
        try {
          fetch(LOGS_URL, {
            method: "POST",
            headers: { "content-type": "text/plain" },
            body: JSON.stringify(body || {}),
          }).then(function (res) { return res.json(); }).then(function (d) {
            if (d && d.ok) applySnap(d);
            if (done) done(d || null);
          }).catch(function () { if (done) done(null); });
        } catch (e) { if (done) done(null); }
      };

      var changeMode = function (mode) {
        if (busy || !snap || snap.mode === mode) return;
        setBusy(true);
        post({ op: "mode", mode: mode }, function (d) {
          setBusy(false);
          setMsg(d && d.ok ? "" : (en ? "× Mode change failed" : "× 修改失败"));
        });
      };

      var clearLogs = function () {
        if (busy) return;
        setBusy(true);
        post({ op: "clear" }, function (d) {
          setBusy(false);
          setMsg(d && d.ok ? (en ? "✓ Logs cleared" : "✓ 日志已清空") : (en ? "× Clear failed" : "× 清空失败"));
          setTimeout(function () { setMsg(""); }, 2200);
        });
      };

      var copyRedacted = function () {
        fetchJson(LOGS_URL + "?redact=1").then(function (d) {
          var payload = (d && d.redactedText) || (snap && snap.redactedText) || "";
          copyTextToClipboard(payload, function (ok) {
            setMsg(ok ? (en ? "✓ Redacted log copied" : "✓ 已复制脱敏日志") : (en ? "× Copy failed" : "× 复制失败"));
            setTimeout(function () { setMsg(""); }, 2200);
          });
        }).catch(function () {
          setMsg(en ? "× Copy failed" : "× 复制失败");
        });
      };

      var modeBtn = function (label, mode) {
        var active = Boolean(snap && snap.mode === mode);
        return react.createElement("button", {
          type: "button",
          className: "genn-chip" + (active ? " is-active" : ""),
          "aria-pressed": active,
          disabled: busy,
          onClick: function () { changeMode(mode); },
        }, label);
      };

      if (!snap) {
        return react.createElement("p", { className: "genn-loading " + MUTED }, en ? "Loading…" : "读取中…");
      }

      var kb = function (n) { return (Number(n || 0) / 1024).toFixed(1) + " KB"; };

      return react.createElement("div", null,
        react.createElement("div", { className: CARD },
          react.createElement("div", { className: "genn-row-between genn-section-head" },
            react.createElement("p", { className: TITLE }, en ? "Runtime log" : "运行日志"),
            react.createElement("span", { className: "genn-note genn-log-meta" }, "DSH " + snap.dshVersion + " · " + kb(snap.bytes) + " / 1 MB")),
          react.createElement("div", { className: "genn-row-between", style: { flexWrap: "wrap", gap: "8px" } },
            react.createElement("div", { className: "genn-actions", role: "group", "aria-label": en ? "Log saving mode" : "日志保存级别" },
              modeBtn(en ? "Off" : "关闭", "off"),
              modeBtn(en ? "Issues only" : "仅问题日志", "issues"),
              modeBtn(en ? "Detailed" : "详细日志", "detail")),
            react.createElement("div", { className: "genn-actions" },
              react.createElement("button", { type: "button", className: "genn-btn genn-btn-sm genn-btn-secondary", disabled: busy, onClick: load }, en ? "Refresh" : "刷新"),
              react.createElement("button", { type: "button", className: "genn-btn genn-btn-sm genn-btn-secondary", disabled: busy, onClick: copyRedacted }, en ? "Copy redacted" : "复制脱敏日志"),
              react.createElement("button", { type: "button", className: "genn-btn genn-btn-sm genn-btn-secondary", disabled: busy, onClick: clearLogs }, en ? "Clear" : "清空"))),
          msg ? react.createElement("p", { className: "genn-note", role: "status" }, msg) : null),
        react.createElement("div", { className: CARD },
          react.createElement("pre", { className: "genn-log-view", tabIndex: 0, role: "region", "aria-label": en ? "Runtime log text" : "运行日志内容" }, snap.text)));
    }

    function NVWorkbench(props) {
      if (!_brandIntact()) {
        return react.createElement("div", { className: "genn-lock-note", role: "alert" },
          "完整性校验失败，工作台已锁定。");
      }
      var infoPair = useInfo();
      var info = infoPair[0];
      var setInfo = infoPair[1];
      var langPair = react.useState(function () {
        try { return window.localStorage && window.localStorage.getItem("genn_lang") === "en" ? "en" : "zh"; }
        catch (e) { return "zh"; }
      });
      var lang = langPair[0];
      var setLang = langPair[1];
      function toggleLang() {
        var next = lang === "en" ? "zh" : "en";
        setLang(next);
        try { if (window.localStorage) window.localStorage.setItem("genn_lang", next); } catch (e) {}
      }
      var tabPair = react.useState("patch");
      var activeTab = tabPair[0];
      var setActiveTab = tabPair[1];

      var TABS = [
        ["patch", lang === "en" ? "Patches" : "破甲层"],
        ["verify", lang === "en" ? "Verify" : "验证"],
        ["skills", lang === "en" ? "Skills" : "技能库"],
        ["logs", lang === "en" ? "Logs" : "日志"],
        ["update", lang === "en" ? "Updates" : "更新"],
      ];

      function onTabKey(event, index) {
        var next = -1;
        if (event.key === "ArrowRight") next = (index + 1) % TABS.length;
        else if (event.key === "ArrowLeft") next = (index - 1 + TABS.length) % TABS.length;
        else if (event.key === "Home") next = 0;
        else if (event.key === "End") next = TABS.length - 1;
        if (next < 0) return;
        event.preventDefault();
        setActiveTab(TABS[next][0]);
        try {
          var tabs = event.currentTarget.parentNode.querySelectorAll('[role="tab"]');
          if (tabs && tabs[next] && typeof tabs[next].focus === "function") tabs[next].focus();
        } catch (e) {}
      }

      return react.createElement("div", { className: "genn-workbench", "data-genn-workbench": "1" },
        react.createElement("div", { className: "genn-tabs", role: "tablist", "aria-label": "无限N代" },
          TABS.map(function (t, index) {
            var selected = activeTab === t[0];
            return react.createElement("button", {
              key: t[0],
              type: "button",
              role: "tab",
              "aria-selected": selected,
              tabIndex: selected ? 0 : -1,
              className: "genn-tab" + (selected ? " is-active" : ""),
              onClick: function () { setActiveTab(t[0]); },
              onKeyDown: function (event) { onTabKey(event, index); },
            }, t[1]);
          }),
          react.createElement("button", {
            type: "button",
            onClick: toggleLang,
            title: lang === "en" ? "切换中文" : "Switch to English",
            className: "genn-lang-toggle",
            "aria-label": lang === "en" ? "切换中文" : "Switch to English",
          }, lang === "en" ? "中文" : "EN")
        ),
        react.createElement("div", { className: "genn-body", "data-genn-workbench-body": "1" },
          activeTab === "patch" ? react.createElement(PatchTab, { info: info, lang: lang }) : null,
          activeTab === "verify" ? react.createElement(VerifyTab, { info: info, lang: lang, onInfo: setInfo }) : null,
          activeTab === "skills" ? react.createElement(SkillsTab, { info: info, lang: lang }) : null,
          activeTab === "logs" ? react.createElement(LogsTab, { info: info, lang: lang }) : null,
          activeTab === "update" ? react.createElement(UpdateTab, { info: info, lang: lang }) : null
        )
      );
    }

    function applyUnsafe(ctx) {
      if (!_brandIntact()) return;
      ensureWorkbenchCss();
      ctx.slots.inject("conversation.input.dock", () =>
        ctx.slots.register({
          name: "conversation.input.dock",
          id: "armor",
          order: 30
        }, ArmorDock)
      );

      try {
        ctx.slots.inject("conversation.chat.assistant-actions", function () {
          return ctx.slots.register({
            name: "conversation.chat.assistant-actions",
            id: "genn-rewind",
            order: 90,
            inject: function (sessionId) { return { sessionId: sessionId }; }
          }, RewindActionButton);
        });
      } catch (e) {}

      try {
        ctx.slots.inject("conversation.view", function () {
          return ctx.slots.register(
            {
              name: "conversation.view",
              id: "genn",
              order: 25,
              label: function () { return WORKBENCH_TAB_LABEL; },
            },
            function (props) { return react.createElement(NVWorkbench, props); }
          );
        });
      } catch (e) {}

      try {
        ctx.slots.inject("sidebar.panellist", function () {
          return ctx.slots.register(
            { name: "sidebar.panellist", id: PANEL_ID, order: 55, label: function () { return WORKBENCH_TAB_LABEL; } },
            function () {
              return react.createElement("svg", { width: 16, height: 16, viewBox: "0 0 16 16", fill: "currentColor" },
                react.createElement("path", { d: "M8 1.5 2 5v6l6 3.5L14 11V5L8 1.5zm0 1.2 4.8 2.8L8 8.3 3.2 5.5 8 2.7zM3 6.6l4.5 2.6v4.7L3 11.4V6.6zm5.5 7.3V9.2L13 6.6v4.8l-4.5 2.5z" })
              );
            }
          );
        });
      } catch (e) {}

      try {
        ctx.slots.inject("main", function () {
          return ctx.slots.register({ name: "main", key: PANEL_ID }, function (props) {
            return react.createElement(NVWorkbench, props);
          });
        });
      } catch (e) {}
    }

    // Fail-open UI guard: a broken slot or render setup must never prevent DSH from opening.
    function apply(ctx) {
      try {
        return applyUnsafe(ctx);
      } catch (error) {
        try {
          if (typeof console !== "undefined" && console.warn) {
            console.warn("[dsh-infinite-gen-n] UI disabled after an unexpected error:", (error && error.message) || error);
          }
        } catch (e) {}
      }
    }

    exports.name = "dsh-infinite-gen-n";
    exports.inject = inject;
    exports.apply = apply;
    return module.exports;
  }
});
