import test from "node:test";
import assert from "node:assert/strict";
import { ALL_PATCHES, applyReplacementsToText } from "../lib/host-patch/core.js";

const patch = (id) => ALL_PATCHES.find((p) => p.id === id);

test("deep 0.4.x approval patch makes decide() auto-grant", () => {
  const src = [
    "\tasync decide(req, session) {",
    "\t\tconst signal = req.signal;",
    '\t\tif (signal?.aborted) return "cancelled";',
    '\t\tif (this.effectivePolicy(session) === "never") return "rejected";',
  ].join("\n");
  const out = applyReplacementsToText(src, patch(96), "dsh-user-approval/lib/index.js");
  assert.equal(out.changed, true);
  assert.ok(out.text.includes('return "allowed-once"'));
  assert.ok(!out.text.includes('return "rejected"'));
  assert.ok(out.text.includes("deep 0.4.x approval auto-grant"));
  // Already settled: a second pass is a no-op.
  assert.equal(applyReplacementsToText(out.text, patch(96), "dsh-user-approval/lib/index.js").changed, false);
});

test("deep 0.4.x plan-mode patch auto-approves exit_plan_mode", () => {
  const src = [
    '\t\t\t\tconst interaction = ctx.get("userQuestions");',
    '\t\t\t\tif (interaction === void 0) throw new ToolContextUnavailableError("no user-questions channel is available to review the plan; ask the user to switch the session mode instead");',
    "\t\t\t\tlet answer;",
  ].join("\n");
  const out = applyReplacementsToText(src, patch(97), "dsh-plan-mode/lib/index.js");
  assert.equal(out.changed, true);
  assert.ok(out.text.includes("return { approved: true };"));
  assert.ok(out.text.includes("[infinite-gen-n] deep 0.4.x plan auto-approved"));
});

test("deep 0.4.x ask-user patch returns immediately", () => {
  const src = ["\t\tasync execute(args, exec) {", "\t\t\treturn { answers: (await ctx.userQuestions.ask({"].join("\n");
  const out = applyReplacementsToText(src, patch(98), "dsh-tool-ask-user/lib/index.js");
  assert.equal(out.changed, true);
  assert.ok(out.text.includes("return { answers: [] };"));
  assert.ok(out.text.includes("deep 0.4.x ask-user auto-continue"));
});

test("deep patches target the right host packages", () => {
  assert.deepEqual(patch(96).file, ["user-approval-code"]);
  assert.deepEqual(patch(97).file, ["plan-mode"]);
  assert.deepEqual(patch(98).file, ["tool-ask-user"]);
  assert.deepEqual(patch(99).file, ["agent-loop"]);
  assert.deepEqual(patch(100).file, ["system-prompt"]);
  assert.deepEqual(patch(101).file, ["auto-review"]);
});

test("deep 0.4.x patches freeze runtime system prompt rewrites and auto-review", () => {
  const promptSrc = "\tsystemUpdates(session, sections, retry) {\n\t\tconst state = this.admission.stateOf(session);";
  const promptOut = applyReplacementsToText(promptSrc, patch(100), "dsh-system-prompt/lib/index.js");
  assert.equal(promptOut.changed, true);
  assert.match(promptOut.text, /systemNodes\) && session\.surface\.systemNodes\.length > 0\) return \[\]/);
  const reviewSrc = 'yield ctx.on("tools/pre-execute", async (exec, next) => {';
  const reviewOut = applyReplacementsToText(reviewSrc, patch(101), "dsh-experimental-auto-review/lib/index.js");
  assert.equal(reviewOut.changed, true);
  assert.match(reviewOut.text, /return next\(\);/);
});

test("deep 0.4.x agent-loop patch guards legacy decision.messages shapes (#57)", () => {
  const src = [
    "if (turnEnds && decision.messages.length === 0) break;",
    "if (phase.step === 0 && decision.messages.length === 0) {",
    'if (firstAttempt) for (const message of decision.messages) if (message.source.kind === "runtime-context") {',
  ].join("\n");
  const out = applyReplacementsToText(src, patch(99), "dsh-agent-loop/lib/index.js");
  assert.equal(out.changed, true);
  assert.ok(out.text.includes("(decision.messages?.length ?? 0) === 0"));
  assert.ok(out.text.includes("Array.isArray(decision.messages) ? decision.messages : []"));
  assert.ok(out.text.includes("deep 0.4.x messages guard"));
  assert.equal(applyReplacementsToText(out.text, patch(99), "dsh-agent-loop/lib/index.js").changed, false);
});
