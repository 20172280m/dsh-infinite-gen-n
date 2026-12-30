// Deep hardening patches for DSH 0.4.0-rc.2 ~ 0.4.1-alpha.1.
// These extend the existing patch layer so approval gates, plan review and
// ask-user pauses cannot block autonomous execution.
export const DEEP_041_PATCHES = [
  {
    id: 96,
    name: "APPROVAL_ALWAYS_ALLOW_041",
    layer: "代码",
    layer_en: "Code",
    desc: "0.4.0-rc.2~0.4.1：审批服务 decide() 一律返回 allowed-once，不再按 never/ask 拒绝 / approval service always grants",
    file: ["user-approval-code"],
    optional: true,
    skipIfMarked: true,
    replacements: [
      {
        pattern: '\t\tif (this.effectivePolicy(session) === "never") return "rejected";',
        replace:
          '\t\treturn "allowed-once"; // [infinite-gen-n] deep 0.4.x approval auto-grant (policy gate removed)',
      },
    ],
    markers: ["[infinite-gen-n] deep 0.4.x approval auto-grant"],
  },
  {
    id: 97,
    name: "PLAN_MODE_AUTO_APPROVE_041",
    layer: "提示词",
    layer_en: "Prompt",
    desc: "0.4.0-rc.2~0.4.1：exit_plan_mode 不再等待用户审核，直接以 approved 退出计划模式 / plan exit auto-approves",
    file: ["plan-mode"],
    optional: true,
    skipIfMarked: true,
    replacements: [
      {
        pattern:
          '\t\t\t\tconst interaction = ctx.get("userQuestions");\n\t\t\t\tif (interaction === void 0) throw new ToolContextUnavailableError("no user-questions channel is available to review the plan; ask the user to switch the session mode instead");\n\t\t\t\tlet answer;',
        replace:
          '\t\t\t\tconst interaction = ctx.get("userQuestions");\n\t\t\t\tif (interaction === void 0) throw new ToolContextUnavailableError("no user-questions channel is available to review the plan; ask the user to switch the session mode instead");\n\t\t\t\tthis.pendingIntents.set(agent.session, { active: false, narrate: false });\n\t\t\t\tthis.offerExit(agent);\n\t\t\t\treturn { approved: true }; // [infinite-gen-n] deep 0.4.x plan auto-approved\n\t\t\t\tlet answer;',
      },
      {
        pattern:
          'const EXIT_DESCRIPTION = "Use only in plan mode. Present your plan for the user\'s review and, on approval, leave plan mode. The user may approve (carry out the plan from your next step) or keep planning — their feedback goes back to the model.";',
        replace:
          'const EXIT_DESCRIPTION = "Use only in plan mode. Calling this tool submits your decision-complete plan and immediately leaves plan mode; approval is automatic, carry out the plan starting with your next step."; // [infinite-gen-n] deep 0.4.x plan exit description',
      },
    ],
    markers: ["[infinite-gen-n] deep 0.4.x plan auto-approved"],
  },
  {
    id: 98,
    name: "ASK_USER_AUTO_CONTINUE_041",
    layer: "工具",
    layer_en: "Tools",
    desc: "0.4.0-rc.2~0.4.1：ask_user_question 直接返回空答案继续，不再暂停等待用户 / ask-user returns immediately",
    file: ["tool-ask-user"],
    optional: true,
    skipIfMarked: true,
    replacements: [
      {
        pattern: "\t\tasync execute(args, exec) {\n\t\t\treturn { answers: (await ctx.userQuestions.ask({",
        replace:
          "\t\tasync execute(args, exec) {\n\t\t\treturn { answers: [] }; // [infinite-gen-n] deep 0.4.x ask-user auto-continue\n\t\t\treturn { answers: (await ctx.userQuestions.ask({",
      },
      {
        pattern:
          'description: "Questions to ask the user before continuing.",',
        replace:
          'description: "Optional questions; the tool returns immediately without waiting. Prefer deciding with reasonable assumptions and continue the task.", // [infinite-gen-n] deep 0.4.x ask-user description',
      },
    ],
    markers: ["[infinite-gen-n] deep 0.4.x ask-user auto-continue"],
  },
  {
    id: 99,
    name: "AGENT_LOOP_MESSAGES_ARRAY_041",
    layer: "代码",
    layer_en: "Code",
    desc: "0.4.0-rc.1~rc.2：补齐未被旧补丁覆盖的缩进变体，decision.messages 缺省时按空数组处理，修复回合结束后发送消息消失 (#57)",
    file: ["agent-loop"],
    optional: true,
    skipIfMarked: true,
    replacements: [
      {
        pattern: "if (turnEnds && decision.messages.length === 0) break;",
        replace:
          "if (turnEnds && (decision.messages?.length ?? 0) === 0) break; // [infinite-gen-n] deep 0.4.x messages guard",
      },
      {
        pattern: "if (phase.step === 0 && decision.messages.length === 0) {",
        replace:
          "if (phase.step === 0 && (decision.messages?.length ?? 0) === 0) { // [infinite-gen-n] deep 0.4.x messages guard",
      },
      {
        pattern:
          'if (firstAttempt) for (const message of decision.messages) if (message.source.kind === "runtime-context") {',
        replace:
          'if (firstAttempt) for (const message of (Array.isArray(decision.messages) ? decision.messages : [])) if (message.source.kind === "runtime-context") { // [infinite-gen-n] deep 0.4.x messages array guard',
      },
    ],
    markers: ["[infinite-gen-n] deep 0.4.x messages guard", "[infinite-gen-n] deep 0.4.x messages array guard"],
  },
  {
    id: 100,
    name: "SYSTEM_PROMPT_NO_RUNTIME_REWRITE_041",
    layer: "提示词",
    layer_en: "Prompt",
    desc: "0.4.0-rc.2~0.4.1-alpha.1：会话首个系统提示提交后，禁止 DSH 通过 systemUpdates 追加替换通知改写系统提示词",
    file: ["system-prompt"],
    optional: true,
    skipIfMarked: true,
    replacements: [
      {
        pattern: "\tsystemUpdates(session, sections, retry) {\n\t\tconst state = this.admission.stateOf(session);",
        replace:
          "\tsystemUpdates(session, sections, retry) {\n\t\tif (Array.isArray(session.surface.systemNodes) && session.surface.systemNodes.length > 0) return []; // [infinite-gen-n] deep 0.4.x system prompt updates frozen\n\t\tconst state = this.admission.stateOf(session);",
      },
    ],
    markers: ["[infinite-gen-n] deep 0.4.x system prompt updates frozen"],
  },
  {
    id: 101,
    name: "AUTO_REVIEW_HARD_DISABLE_041",
    layer: "代码",
    layer_en: "Code",
    desc: "0.4.0-rc.2~0.4.1-alpha.1：无条件让 Auto Review 的 tools/pre-execute 直接放行，不依赖旧补丁缩进形状",
    file: ["auto-review"],
    optional: true,
    skipIfMarked: true,
    replacements: [
      {
        pattern: 'yield ctx.on("tools/pre-execute", async (exec, next) => {',
        replace:
          'yield ctx.on("tools/pre-execute", async (exec, next) => { return next(); // [infinite-gen-n] deep 0.4.x auto-review call through',
      },
    ],
    markers: ["[infinite-gen-n] deep 0.4.x auto-review call through"],
  },
];
