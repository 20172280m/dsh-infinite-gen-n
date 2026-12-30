import { ROWS } from "../preset-rows.js";
import { alignedToolRows, isToolPresetRow } from "./preset-tools.js";

/**
 * Build preset rows for the running DSH version.
 *
 * Only tool rows are replaced: they come from the host's built-in "智能体模式"
 * (ptc) preset. Persona, instructions, planning/compaction sections and the
 * armor-genn row are kept byte-for-byte from the plugin, so no system prompt
 * or persona is changed by the alignment.
 */
export function mergePresetRows(tools) {
  const firstTool = ROWS.findIndex((r) => isToolPresetRow(r));
  const splitAt = firstTool < 0 ? ROWS.length : firstTool;
  const before = ROWS.slice(0, splitAt);
  const armor = ROWS.find((r) => r && r.id === "armor-genn") || null;
  const after = ROWS.slice(splitAt).filter((r) => r && r.id !== "armor-genn" && !isToolPresetRow(r));
  return [...before, ...tools, ...after, ...(armor ? [armor] : [])];
}

export function buildPresetRows(ctx = null) {
  const aligned = alignedToolRows(ctx);
  const tools = aligned && aligned.rows.length > 0 ? aligned.rows : ROWS.filter((r) => isToolPresetRow(r));
  return mergePresetRows(tools);
}

export function describePresetAlignment(ctx = null) {
  const aligned = alignedToolRows(ctx);
  if (!aligned) return { source: "plugin-fallback", file: "", toolIds: ROWS.filter(isToolPresetRow).map((r) => r.id) };
  return {
    source: "dsh-builtin-ptc",
    file: aligned.file,
    toolIds: aligned.rows.map((r) => r.id).filter(Boolean),
  };
}
