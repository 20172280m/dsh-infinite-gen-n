import { PATCHES, CODE_PATCHES, ENGINE_PATCHES } from "./base-patches.js";
import { NEW_TOOL_PATCHES_A } from "./tool-patches-a.js";
import { NEW_TOOL_PATCHES_B } from "./tool-patches-b.js";
import { DEEP_041_PATCHES } from "./deep-041.js";

export * from "./constants.js";
export const NEW_TOOL_PATCHES = [...NEW_TOOL_PATCHES_A, ...NEW_TOOL_PATCHES_B];
export const ALL_PATCHES = [...PATCHES, ...CODE_PATCHES, ...ENGINE_PATCHES, ...NEW_TOOL_PATCHES, ...DEEP_041_PATCHES];
