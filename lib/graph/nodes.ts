/**
 * Node functions for the parent SDLC governance StateGraph and the embedded
 * Delegated Coding Assistant subgraph. Every node mirrors the corresponding
 * LangChain / LangGraph / DeepAgents layer and emits LangSmith-traced spans.
 */

import {
  END,
  HaltSignal,
  InterruptSignal,
  StateGraph,
  type CompiledStateGraph,
  type NodeCtx,
} from "@/lib/engine/graph";
import { classifyForPreset, countTriggers } from "@/lib/classifier";
import {
  buildAdr,
  buildDiff,
  buildEvidencePackMd,
  buildGapReport,
  buildSastReport,
  buildServiceNowCr,
  buildTestReport,
  diffStat,
  hashHex,
  shortSha,
  touchedFiles,
} from "@/lib/artifacts/content";
import { type LayerId, type SdlcGraphState, type ScenarioPreset } from "@/lib/types";

const GATE_REVIEWERS: Record<string, string> = {
  GATE_1: "app.owner@acme-corp.io · A. Nurhayati",
  GATE_2: "enterprise.architect@acme-corp.io · M. Rahman + infosec@acme-corp.io · S. Wibowo",
  GATE_3: "tech.lead@acme-corp.io · D. Kurniawan + security.champion@acme-corp.io",
  GATE_4: "cab.chair@acme-corp.io · R. Santoso",
};

const DECISION_LABELS: Record<string, string> = {
  CONFIRM_PATH: "Confirmed classified path",
  OVERRIDE: "Change type overridden by App Owner",
  REJECT: "Ticket rejected — run terminated",
  APPROVE: "Approved",
  REQUEST_REMEDIATION: "Remediation requested — review re-run",
  GRANT_EXCEPTION: "Risk exception granted",
  ALLOW_ONCE: "Shell command approved (ALLOW_ONCE)",
  DENY: "Shell command denied",
  APPROVE_MERGE: "PR approved & merged",
  REQUEST_CHANGES: "Changes requested — back to Implementation Coder",
  CAB_APPROVE: "CAB approved for production deployment",
  CAB_REJECT: "CAB rejected — deployment halted",
};

export interface GraphBundle {
  parent: StateGraph<SdlcGraphState>;
  coding: StateGraph<SdlcGraphState>;
  /** the simulator compiles the subgraph first, then attaches it here */
  attach: (coding: CompiledStateGraph<SdlcGraphState>) => void;
}

export function buildGraphs(preset: ScenarioPreset): GraphBundle {
  const isCustom = preset.id === "CUSTOM";
  const holder: { coding: CompiledStateGraph<SdlcGraphState> | null } = { coding: null };

  /* ---------------------------------------------------------------- */
  /* helpers                                                           */
  /* ---------------------------------------------------------------- */

  const log = (
    ctx: NodeCtx,
    level: Parameters<NodeCtx["log"]>[0]["level"],
    layer: LayerId,
    message: string,
    node: string,
    subgraph?: string,
  ) => ctx.log({ level, layer, message, node, subgraph });

  const sleep = (ctx: NodeCtx, ms: number) => ctx.sleep(ms);

  const todosMarkdown = (state: SdlcGraphState): string => {
    const lines = ["# Delegated Coding TODOs", "", `> write_todos() · branch \`${state.coding.branch}\``, ""];
    state.coding.todos.forEach((t, i) => {
      const box = t.status === "completed" ? "x" : " ";
      lines.push(`- [${box}] **${i + 1}.** ${t.text}`);
    });
    lines.push("");
    return lines.join("\n");
  };

  const syncTodos = (state: SdlcGraphState, ctx: NodeCtx, node: string) => {
    ctx.artifact({
      path: "/workspace/TODOS.md",
      kind: "markdown",
      node,
      description: "Lead Coding Orchestrator write_todos checklist",
      content: todosMarkdown(state),
    });
  };

  const markTodo = (state: SdlcGraphState, ctx: NodeCtx, node: string, index: number, status: "completed" | "in_progress") => {
    const t = state.coding.todos[index];
    if (t) {
      t.status = status;
      syncTodos(state, ctx, node);
      ctx.log({
        level: "tool",
        layer: "layer3",
        node,
        subgraph: "coding_assistant",
        message: `todos → [${index + 1}/${state.coding.todos.length}] ${status === "completed" ? "✓" : "▶"} ${t.text}`,
      });
    }
  };

  /* ---------------------------------------------------------------- */
  /* Node 1 — Scope & Risk Triage                                      */
  /* ---------------------------------------------------------------- */

  const triage = async (state: SdlcGraphState, ctx: NodeCtx) => {
    const node = "triage";
    return ctx.span(
      { name: "Node 1 · Scope & Risk Triage", node, layer: "layer1", attributes: { ticket: state.ticket.key, chain: "StructuredOutputClassifier" } },
      async () => {
        log(ctx, "system", "layer1", "▶ Node 1 — Scope & Risk Triage · langchain AgentExecutor (Layer 1)", node);
        await sleep(ctx, 320);
        log(ctx, "tool", "layer1", `zod.parse(TicketSchema) → valid · ${state.ticket.key} from ${state.ticket.reporterTeam}`, node);
        await sleep(ctx, 420);
        log(ctx, "agent", "layer1", "ClassifierChain.invoke({ summary, description }) → extracting change facets…", node);
        await sleep(ctx, 520);

        const classification = classifyForPreset(preset, state.ticket);

        state.classifiedChangeType = classification.classifiedChangeType;
        state.classificationConfidence = classification.confidence;
        state.classificationRationale = classification.rationale;
        state.riskTier = classification.riskTier;
        state.riskTriggers = classification.riskTriggers;
        state.triggerScore = countTriggers(classification.riskTriggers);
        state.fastTrackEligible =
          classification.classifiedChangeType === "BUG_FIX" &&
          countTriggers(classification.riskTriggers) === 0;

        if (ctx.config.liveAi) {
          const live = await ctx.ai(
            `Classify this SDLC change ticket.\nTicket: ${state.ticket.key} — ${state.ticket.summary}\nDescription: ${state.ticket.description}\n\nReturn one sentence naming the change type and the dominant risk facet.`,
            {
              system: "You are an enterprise change-risk triage classifier. Be terse and concrete.",
              purpose: "Node 1 live classification rationale",
              fallback: classification.rationale,
            },
          );
          log(ctx, "agent", "layer1", `live-model rationale → ${live.replace(/\s+/g, " ").slice(0, 220)}`, node);
        }

        log(
          ctx,
          "success",
          "layer1",
          `structured output validated: classifiedChangeType=${classification.classifiedChangeType} · riskTier=${classification.riskTier} · confidence=${classification.confidence.toFixed(2)}`,
          node,
        );
        await sleep(ctx, 360);
        log(
          ctx,
          "info",
          "layer1",
          `riskTriggers = ${JSON.stringify(state.riskTriggers)} (${state.triggerScore}/4 active)`,
          node,
        );
        await sleep(ctx, 300);

        if (state.fastTrackEligible) {
          log(
            ctx,
            "success",
            "layer1",
            "conditional edge → FAST-TRACK: zero PII/Auth/Infra triggers, bypassing Node 2 & Gate 2 (edges marked skipped)",
            node,
          );
        } else {
          log(
            ctx,
            "warn",
            "layer1",
            `conditional edge → FULL GOVERNANCE: ${state.triggerScore} risk trigger(s) active → Gate 1 (App Owner) required`,
            node,
          );
        }
        await sleep(ctx, 340);
        return state;
      },
    );
  };

  /* ---------------------------------------------------------------- */
  /* HITL Gate 1 — App Owner scope confirmation                        */
  /* ---------------------------------------------------------------- */

  const gate1 = async (state: SdlcGraphState, ctx: NodeCtx) => {
    const node = "gate1";
    if (!state.shownInterrupts.includes("GATE_1")) {
      state.shownInterrupts.push("GATE_1");
      await ctx.span({ name: "HITL Gate 1 · interrupt()", node, layer: "layer2", attributes: { gate: "GATE_1" } }, async () => {
        log(ctx, "hitl", "layer2", "⏸ interrupt({ gate: 'GATE_1' }) → checkpoint persisted to MemorySaver, thread paused", node);
        await sleep(ctx, 420);
        log(ctx, "info", "layer2", "awaiting App Owner: confirm or override the classified path (Command({ resume }) required)", node);
        await sleep(ctx, 260);
      });
    }

    const decision = (await ctx.interrupt({
      interrupt: "interrupt()",
      gate: "GATE_1",
      title: "HITL Gate 1 — App Owner scope confirmation",
      node,
      threadId: ctx.threadId,
      checkpointStep: ctx.step(),
      payload: {
        ticket: state.ticket,
        classification: {
          classifiedChangeType: state.classifiedChangeType,
          riskTier: state.riskTier,
          riskTriggers: state.riskTriggers,
          confidence: state.classificationConfidence,
          rationale: state.classificationRationale,
        },
        recommendedPath: state.fastTrackEligible ? "FAST_TRACK" : "FULL_GOVERNANCE",
      },
      actions: [
        {
          id: "confirm",
          label: "CONFIRM_PATH",
          description: "App Owner accepts the classified change type and risk tier",
          variant: "success",
          resume: { decision: "CONFIRM_PATH" },
        },
        {
          id: "override",
          label: "OVERRIDE_CHANGE_TYPE",
          description: "Override the classifier — pick the authoritative change type",
          variant: "primary",
          selectKey: "changeType",
          options: [
            { value: "NEW_APP", label: "NEW_APP" },
            { value: "ENHANCEMENT", label: "ENHANCEMENT" },
            { value: "BUG_FIX", label: "BUG_FIX" },
            { value: "EMERGENCY_HOTFIX", label: "EMERGENCY_HOTFIX" },
          ],
          resume: { decision: "OVERRIDE", changeType: state.classifiedChangeType },
        },
        {
          id: "reject",
          label: "REJECT_AND_CLOSE",
          description: "Close the ticket — the governance run terminates here",
          variant: "danger",
          resume: { decision: "REJECT" },
        },
      ],
      requiresNotes: true,
    })) as { decision: string; changeType?: string; notes?: string };

    await ctx.span({ name: "Gate 1 · Command({ resume })", node, layer: "layer2", attributes: { decision: decision.decision } }, async () => {
      if (decision.decision === "OVERRIDE" && decision.changeType) {
        state.classifiedChangeType = decision.changeType as SdlcGraphState["classifiedChangeType"];
        state.pathOverridden = true;
        log(ctx, "warn", "layer2", `App Owner overrode classifier → classifiedChangeType = ${decision.changeType}`, node);
        await sleep(ctx, 300);
      }
      state.gates.GATE_1 = {
        gate: "GATE_1",
        decision: decision.decision,
        decisionLabel: DECISION_LABELS[decision.decision] ?? decision.decision,
        reviewer: GATE_REVIEWERS.GATE_1,
        notes: decision.notes ?? "",
        at: Date.now(),
      };
      log(
        ctx,
        decision.decision === "REJECT" ? "error" : "success",
        "layer2",
        decision.decision === "REJECT"
          ? "Gate 1 REJECT_AND_CLOSE → conditional edge routes to END (run terminated)"
          : `Gate 1 ${decision.decision} by ${GATE_REVIEWERS.GATE_1} → edge → Node 2 (Architecture & Threat Review)`,
        node,
      );
      await sleep(ctx, 340);
    });
    return state;
  };

  /* ---------------------------------------------------------------- */
  /* Node 2 — Architecture & Threat Review (DeepAgents sub-agents)      */
  /* ---------------------------------------------------------------- */

  const archReview = async (state: SdlcGraphState, ctx: NodeCtx) => {
    const node = "archReview";
    state.architecture.reviewRound += 1;
    const round = state.architecture.reviewRound;
    const escalated = state.scope.escalated && !state.scope.cleared;

    return ctx.span(
      {
        name: `Node 2 · Architecture & Threat Review (round ${round})`,
        node,
        layer: "layer3",
        attributes: { round, escalated, subAgents: 3 },
      },
      async () => {
        log(
          ctx,
          "system",
          "layer3",
          `▶ Node 2 — Architecture & Threat Review · deepagents plan-and-execute${escalated ? " · RETROACTIVE round after ScopeGuard escalation" : ""}`,
          node,
        );
        await sleep(ctx, 340);
        log(ctx, "agent", "layer3", "fan-out → parallel sub-agents: PrivacyReviewer | SecurityReviewer | InfraReviewer", node);
        await sleep(ctx, 420);

        await ctx.span({ name: "sub-agent · PrivacyReviewer", node, layer: "layer3" }, async () => {
          log(
            ctx,
            "agent",
            "layer3",
            state.riskTriggers.touchesPiiOrRegulatedData
              ? "PrivacyReviewer → data-flow inventory: 3 PII fields (full_name, date_of_birth, document_ref) · GDPR Art. 30 RoPA entry required"
              : "PrivacyReviewer → no regulated personal data in change surface · retention policy unchanged",
            node,
          );
          await sleep(ctx, 560);
        });

        await ctx.span({ name: "sub-agent · SecurityReviewer", node, layer: "layer3" }, async () => {
          log(
            ctx,
            "agent",
            "layer3",
            state.riskTriggers.modifiesAuthOrAccessControl
              ? "SecurityReviewer → STRIDE delta on session bootstrap: 2 findings (deny-by-default RBAC, auth regression suite gate)"
              : state.riskTriggers.introducesExternalIntegration
                ? "SecurityReviewer → outbound webhook threat model: HMAC signing, IP allow-list, replay window"
                : "SecurityReviewer → no auth surface mutation · existing session tests remain authoritative",
            node,
          );
          await sleep(ctx, 560);
        });

        await ctx.span({ name: "sub-agent · InfraReviewer", node, layer: "layer3" }, async () => {
          log(
            ctx,
            "agent",
            "layer3",
            state.riskTriggers.altersCoreInfrastructureOrSchema
              ? "InfraReviewer → interactive DDL against shared dev DB detected → ShellGate + idempotent migration required"
              : "InfraReviewer → no schema/infra mutation · rolling restart only",
            node,
          );
          await sleep(ctx, 520);
        });

        if (ctx.config.liveAi) {
          const summary = await ctx.ai(
            `Summarize in <=2 sentences the architecture risks for ticket ${state.ticket.key} (${state.classifiedChangeType}, risk ${state.riskTier}).`,
            {
              system: "You are a principal enterprise architect writing a concise risk summary.",
              purpose: "Node 2 live architecture summary",
              fallback: `DeepAgents review converged on ${state.triggerScore} active risk facet(s); ADR-0042 required before the build track.`,
            },
          );
          log(ctx, "agent", "layer3", `live-model summary → ${summary.replace(/\s+/g, " ").slice(0, 240)}`, node);
        }

        const gap = buildGapReport(state, preset.id);
        state.architecture.gapReport = gap;
        state.architecture.subAgentsRun = ["PrivacyReviewer", "SecurityReviewer", "InfraReviewer"];
        ctx.artifact({
          path: "/reports/COMPLIANCE-GAP-REPORT.md",
          kind: "markdown",
          node,
          description: "DeepAgents compliance gap report (Privacy / Security / Infra)",
          content: gap,
        });
        log(ctx, "tool", "layer3", `merge_findings() → Compliance Gap Report (${gap.split("GAP-").length - 1} gaps / ${gap.split("OK-").length - 1} controls ok)`, node);
        await sleep(ctx, 420);

        const adr = buildAdr(state, "DRAFT");
        state.architecture.adrDraft = adr;
        ctx.artifact({
          path: "/docs/adr/ADR-0042.md",
          kind: "markdown",
          node,
          description: "ADR-0042 (draft — pending Gate 2)",
          content: adr,
        });
        log(ctx, "success", "layer3", "draft_adr() → ADR-0042.md (status: DRAFT) · queued for Gate 2 review", node);
        await sleep(ctx, 380);
        return state;
      },
    );
  };

  /* ---------------------------------------------------------------- */
  /* HITL Gate 2 — Enterprise Architect & InfoSec                      */
  /* ---------------------------------------------------------------- */

  const gate2 = async (state: SdlcGraphState, ctx: NodeCtx) => {
    const node = "gate2";
    if (!state.shownInterrupts.includes("GATE_2")) {
      state.shownInterrupts.push("GATE_2");
      await ctx.span({ name: "HITL Gate 2 · interrupt()", node, layer: "layer2", attributes: { gate: "GATE_2", round: state.architecture.reviewRound } }, async () => {
        log(ctx, "hitl", "layer2", "⏸ interrupt({ gate: 'GATE_2' }) → checkpoint persisted, thread paused for Enterprise Architect & InfoSec", node);
        await sleep(ctx, 400);
        log(ctx, "info", "layer2", "ADR-0042 + Compliance Gap Report attached to the interrupt payload", node);
        await sleep(ctx, 260);
      });
    }

    const decision = (await ctx.interrupt({
      interrupt: "interrupt()",
      gate: "GATE_2",
      title: "HITL Gate 2 — Enterprise Architect & InfoSec review",
      node,
      threadId: ctx.threadId,
      checkpointStep: ctx.step(),
      payload: {
        adr: { path: "/docs/adr/ADR-0042.md", status: "DRAFT", round: state.architecture.reviewRound },
        gapReport: "/reports/COMPLIANCE-GAP-REPORT.md",
        riskTier: state.riskTier,
        riskTriggers: state.riskTriggers,
        revisionCount: state.gate2RevisionCount,
        escalationContext: state.scope.escalated
          ? { reason: state.scope.escalationReason ?? "scope creep", retroactive: true }
          : null,
      },
      actions: [
        {
          id: "approve",
          label: "APPROVE",
          description: "Accept ADR-0042 → proceed to Node 2c and commit the ADR to /docs/adr/",
          variant: "success",
          resume: { decision: "APPROVE" },
        },
        {
          id: "remediate",
          label: "REQUEST_REMEDIATION",
          description: "Loop back to Node 2, increment revisionCount and re-run the sub-agents",
          variant: "primary",
          resume: { decision: "REQUEST_REMEDIATION" },
        },
        {
          id: "exception",
          label: "GRANT_EXCEPTION",
          description: "Log a risk-acceptance rationale into state and proceed",
          variant: "danger",
          resume: { decision: "GRANT_EXCEPTION" },
        },
      ],
      requiresNotes: true,
    })) as { decision: string; notes?: string };

    await ctx.span({ name: "Gate 2 · Command({ resume })", node, layer: "layer2", attributes: { decision: decision.decision } }, async () => {
      state.gates.GATE_2 = {
        gate: "GATE_2",
        decision: decision.decision,
        decisionLabel: DECISION_LABELS[decision.decision] ?? decision.decision,
        reviewer: GATE_REVIEWERS.GATE_2,
        notes: decision.notes ?? "",
        at: Date.now(),
      };

      if (decision.decision === "REQUEST_REMEDIATION") {
        state.gate2RevisionCount += 1;
        log(
          ctx,
          "warn",
          "layer2",
          `Gate 2 REQUEST_REMEDIATION → revisionCount = ${state.gate2RevisionCount} · conditional edge loops back to Node 2`,
          node,
        );
        await sleep(ctx, 380);
      } else if (decision.decision === "GRANT_EXCEPTION") {
        state.architecture.exception = {
          rationale: decision.notes || "No rationale provided",
          grantedBy: GATE_REVIEWERS.GATE_2,
          at: Date.now(),
        };
        log(ctx, "warn", "layer2", `Gate 2 GRANT_EXCEPTION → risk acceptance persisted in state.architecture.exception`, node);
        await sleep(ctx, 340);
        log(ctx, "success", "layer2", "conditional edge → Node 2c (Commit Approved ADR)", node);
      } else {
        log(ctx, "success", "layer2", `Gate 2 APPROVE by ${GATE_REVIEWERS.GATE_2} → conditional edge → Node 2c (Commit Approved ADR)`, node);
        await sleep(ctx, 340);
      }
    });
    return state;
  };

  /* ---------------------------------------------------------------- */
  /* Node 2c — Commit Approved ADR                                     */
  /* ---------------------------------------------------------------- */

  const commitAdr = async (state: SdlcGraphState, ctx: NodeCtx) => {
    const node = "commitAdr";
    return ctx.span({ name: "Node 2c · Commit Approved ADR", node, layer: "layer2", attributes: { file: "/docs/adr/ADR-0042.md" } }, async () => {
      log(ctx, "system", "layer2", "▶ Node 2c — Commit Approved ADR", node);
      await sleep(ctx, 320);

      const status = state.architecture.exception ? "ACCEPTED_WITH_EXCEPTION" : "ACCEPTED";
      const content = buildAdr(state, status as "ACCEPTED" | "ACCEPTED_WITH_EXCEPTION");
      const sha = shortSha(content + state.threadId + state.architecture.reviewRound);

      state.architecture.adrCommit = {
        path: "/docs/adr/ADR-0042.md",
        sha,
        branch: "main",
        committedAt: Date.now(),
      };
      state.architecture.adrDraft = content;
      if (state.scope.escalated) state.scope.cleared = true;

      ctx.artifact({
        path: "/docs/adr/ADR-0042.md",
        kind: "markdown",
        node,
        description: `ADR-0042 (${status.toLowerCase()})`,
        content,
      });

      log(ctx, "tool", "layer2", `git add docs/adr/ADR-0042.md && git commit -m "ADR-0042: ${status.toLowerCase()} (Gate 2)"`, node);
      await sleep(ctx, 460);
      log(ctx, "success", "layer2", `committed ADR-0042 → ${sha} on main · linked into state.architecture.adrCommit`, node);
      await sleep(ctx, 300);
      if (state.scope.escalated) {
        log(ctx, "success", "layer2", "ScopeGuard escalation satisfied (ADR retroactive) → returning to the Build & Pre-Merge track", node);
        await sleep(ctx, 340);
      }
      return state;
    });
  };

  /* ---------------------------------------------------------------- */
  /* Parent wrapper — embedded Coding Assistant subgraph                */
  /* ---------------------------------------------------------------- */

  const codingAssistant = async (state: SdlcGraphState, ctx: NodeCtx, coding: CompiledStateGraph<SdlcGraphState>) => {
    const node = "codingAssistant";
    const firstEntry = state.coding.phase === "pending";

    state.coding.exit = undefined;

    if (state.coding.reworkCount > 0 && state.coding.phase === "tech_lead_gate") {
      coding.rewindTo("sgCoder");
      log(ctx, "warn", "layer3", "Gate 3 REQUEST_CHANGES → subgraph rewound to Implementation Coder with review feedback", node, "coding_assistant");
      await sleep(ctx, 300);
    } else if (state.scope.escalated && state.scope.cleared && state.coding.phase === "scope_guard") {
      coding.rewindTo("sgScopeGuard");
      log(ctx, "info", "layer3", "post-escalation re-entry → ScopeGuard re-validates the diff against the committed ADR-0042", node, "coding_assistant");
      await sleep(ctx, 300);
    }

    if (firstEntry) {
      state.coding.phase = "orchestrator";
      log(ctx, "system", "layer3", "▶ Entering embedded subgraph: Delegated Coding Assistant (deepagents)", node, "coding_assistant");
      await sleep(ctx, 360);
    } else {
      log(ctx, "info", "layer3", `↩ re-entering subgraph at phase=${state.coding.phase}`, node, "coding_assistant");
      await sleep(ctx, 240);
    }

    const payload = await ctx.span(
      {
        name: "CodingAssistantSubgraph",
        node,
        layer: "layer3",
        subgraph: "coding_assistant",
        attributes: { branch: state.coding.branch, scenario: preset.id },
      },
      async () => {
        const res = await coding.run(state, ctx, { path: "root/coding_assistant" });
        if (res.interrupt) throw new InterruptSignal(res.interrupt);
        if (res.halted) throw new HaltSignal();
        return res;
      },
      "coding-subgraph",
    );

    state = payload.state;
    if (state.coding.exit !== "escalate") {
      state.coding.phase = "complete";
      log(ctx, "success", "layer3", "subgraph complete → verified diff handed to HITL Gate 3", node, "coding_assistant");
      await sleep(ctx, 320);
    }
    return state;
  };

  /* ---------------------------------------------------------------- */
  /* Subgraph: Lead Coding Orchestrator                                */
  /* ---------------------------------------------------------------- */

  const sgOrchestrator = async (state: SdlcGraphState, ctx: NodeCtx) => {
    const node = "sgOrchestrator";
    const sub = "coding_assistant";
    state.coding.phase = "orchestrator";
    return ctx.span({ name: "Lead Coding Orchestrator · write_todos", node, layer: "layer3", subgraph: sub }, async () => {
      log(ctx, "agent", "layer3", "LeadCodingOrchestrator (deepagents) → planning delegated build…", node, sub);
      await sleep(ctx, 380);
      state.coding.todos = preset.todos.map((t) => ({ ...t }));
      log(ctx, "tool", "layer3", `write_todos() → ${state.coding.todos.length} checklist items persisted to state.coding.todos`, node, sub);
      syncTodos(state, ctx, node);
      markTodo(state, ctx, node, 0, "in_progress");
      await sleep(ctx, 420);
      return state;
    });
  };

  /* ---------------------------------------------------------------- */
  /* Subgraph: RepoExplorer                                            */
  /* ---------------------------------------------------------------- */

  const sgRepoExplorer = async (state: SdlcGraphState, ctx: NodeCtx) => {
    const node = "sgRepoExplorer";
    const sub = "coding_assistant";
    state.coding.phase = "repo_explorer";
    return ctx.span({ name: "RepoExplorer · AST & dependency scan", node, layer: "layer3", subgraph: sub }, async () => {
      log(ctx, "agent", "layer3", "RepoExplorer → scanning AST & dependency map…", node, sub);
      await sleep(ctx, 480);
      log(ctx, "tool", "layer3", "build_dependency_graph() → 214 files · 89 module edges · hotspots: src/routes, src/middleware, src/lib", node, sub);
      await sleep(ctx, 440);
      state.coding.contextSummary =
        `Compressed context (1.2k tokens): ${preset.todos.length} todos scoped against branch ${state.coding.branch}; ` +
        `relevant modules identified; ADR constraints injected into the coder system prompt.`;
      log(ctx, "success", "layer3", `context summary compressed → state.coding.contextSummary (${state.coding.contextSummary.length} chars)`, node, sub);
      markTodo(state, ctx, node, 0, "completed");
      if (state.coding.todos[1]) markTodo(state, ctx, node, 1, "in_progress");
      await sleep(ctx, 380);
      return state;
    });
  };

  /* ---------------------------------------------------------------- */
  /* Subgraph: Implementation Coder                                    */
  /* ---------------------------------------------------------------- */

  const sgCoder = async (state: SdlcGraphState, ctx: NodeCtx) => {
    const node = "sgCoder";
    const sub = "coding_assistant";
    state.coding.phase = "implementation";
    return ctx.span({ name: "Implementation Coder · generate patch", node, layer: "layer3", subgraph: sub }, async () => {
      const version: 1 | 2 | 3 = Math.min(
        3,
        1 + (state.coding.selfHeal.attempt >= 2 ? 1 : 0) + (state.coding.reworkCount > 0 ? 1 : 0),
      ) as 1 | 2 | 3;

      if (version === 1) {
        log(ctx, "agent", "layer3", `ImplementationCoder.generate() → writing patch per ADR${state.architecture.adrCommit ? `-0042 @ ${state.architecture.adrCommit.sha}` : " constraints (fast-track: no ADR)"}`, node, sub);
        await sleep(ctx, 520);
      } else if (version === 2) {
        log(ctx, "warn", "layer3", `self-heal reflection: stack trace fed back → ImplementationCoder.patch() (attempt #2)`, node, sub);
        await sleep(ctx, 460);
      } else {
        log(ctx, "warn", "layer3", `Gate 3 review feedback → ImplementationCoder.patch() (diff v3)`, node, sub);
        await sleep(ctx, 460);
      }

      const diff = buildDiff(preset.id, version);
      const stat = diffStat(diff);
      state.coding.diff = diff;
      state.coding.diffVersion = version;
      state.coding.filesTouched = touchedFiles(diff);
      state.coding.prSha = shortSha(`${state.coding.branch}:${version}:${state.runId}`);

      ctx.artifact({
        path: `/pr/${state.coding.branch}.patch`,
        kind: "diff",
        node,
        description: `Scoped code diff (v${version}) · ${stat.files} files, +${stat.added}/−${stat.removed}`,
        content: diff,
      });

      log(ctx, "tool", "layer3", `git diff --stat → ${stat.files} files changed, ${stat.added} insertions(+), ${stat.removed} deletions(-)`, node, sub);
      await sleep(ctx, 400);
      log(ctx, "success", "layer3", `wrote /pr/${state.coding.branch}.patch · prSha=${state.coding.prSha} · diff v${version}`, node, sub);

      // advance todos: everything up to & including implementation
      state.coding.todos.forEach((t, i) => {
        if (i >= 1 && t.status !== "completed" && i <= Math.min(3, state.coding.todos.length - 2)) {
          t.status = "completed";
        }
      });
      syncTodos(state, ctx, node);
      if (version >= 2) markTodo(state, ctx, node, 1, "completed");
      await sleep(ctx, 360);
      return state;
    });
  };

  /* ---------------------------------------------------------------- */
  /* Subgraph: ShellGate (nested interrupt)                            */
  /* ---------------------------------------------------------------- */

  const sgShellGate = async (state: SdlcGraphState, ctx: NodeCtx) => {
    const node = "sgShellGate";
    const sub = "coding_assistant";
    state.coding.phase = "shell_gate";
    const diff = state.coding.diff ?? "";
    const privileged = preset.flags.shellGate || /prisma migrate|db:migrate|terraform apply|kubectl rollout/i.test(diff);

    return ctx.span({ name: "ShellGate · privileged command interception", node, layer: "layer2", subgraph: sub, attributes: { privileged } }, async () => {
      if (!privileged) {
        log(ctx, "info", "layer2", "ShellGate scan → no privileged shell commands in the plan · auto-allow", node, sub);
        await sleep(ctx, 320);
        return state;
      }

      if (state.coding.shellApproved) {
        log(ctx, "success", "layer2", "ShellGate: ALLOW_ONCE already granted → executing `npx prisma migrate dev --name add_loyalty_points`", node, sub);
        await sleep(ctx, 420);
        log(ctx, "tool", "layer2", "Prisma Migrate → migration.sql applied · 2 queries · dev DB synced in 812ms", node, sub);
        await sleep(ctx, 340);
        return state;
      }

      if (!state.shownInterrupts.includes("SHELL_GATE")) {
        state.shownInterrupts.push("SHELL_GATE");
        log(ctx, "warn", "layer2", "LangSmith Sandbox intercepted command → `npx prisma migrate dev --name add_loyalty_points`", node, sub);
        await sleep(ctx, 380);
        log(ctx, "hitl", "layer2", "⏸ nested interrupt({ gate: 'SHELL_GATE' }) inside CodingAssistantSubgraph — thread paused", node, sub);
        await sleep(ctx, 300);
      }

      const decision = (await ctx.interrupt({
        interrupt: "interrupt()",
        gate: "SHELL_GATE",
        title: "Nested ShellGate — privileged command approval",
        node,
        subgraph: "coding_assistant",
        threadId: ctx.threadId,
        checkpointStep: ctx.step(),
        payload: {
          command: "npx prisma migrate dev --name add_loyalty_points",
          cwd: "/workspace/acme-platform",
          sandbox: "langsmith-sandbox://dev-db-proxy",
          sideEffects: ["ALTER TABLE customers ADD COLUMN loyaltyPoints BIGINT NOT NULL DEFAULT 0", "CREATE INDEX idx_customers_loyalty_tier"],
          requestedBy: "delegated-coding-subgraph · Implementation Coder",
        },
        actions: [
          {
            id: "allow",
            label: "ALLOW_ONCE",
            description: "Approve this single execution inside the LangSmith Sandbox",
            variant: "primary",
            resume: { decision: "ALLOW_ONCE" },
          },
          {
            id: "deny",
            label: "DENY_AND_SKIP",
            description: "Skip the migration — tests run against the un-migrated schema",
            variant: "danger",
            resume: { decision: "DENY" },
          },
        ],
        requiresNotes: true,
      })) as { decision: string; notes?: string };

      await ctx.span({ name: "ShellGate · Command({ resume })", node, layer: "layer2", subgraph: sub, attributes: { decision: decision.decision } }, async () => {
        if (decision.decision === "ALLOW_ONCE") {
          state.coding.shellApproved = true;
          log(ctx, "success", "layer2", "ALLOW_ONCE granted → sandbox executes the migration (812ms) · decision persisted in state.coding.shellApproved", node, sub);
          await sleep(ctx, 440);
          log(ctx, "tool", "layer2", "Prisma Migrate → migration.sql applied · dev DB synced · seed script re-run", node, sub);
        } else {
          log(ctx, "warn", "layer2", "DENY recorded → migration deferred, verifier runs against the un-migrated schema (backout-safe)", node, sub);
        }
        await sleep(ctx, 340);
      });
      return state;
    });
  };

  /* ---------------------------------------------------------------- */
  /* Subgraph: Test, Lint & SAST Verifier (+ self-healing loop)        */
  /* ---------------------------------------------------------------- */

  const sgVerifier = async (state: SdlcGraphState, ctx: NodeCtx) => {
    const node = "sgVerifier";
    const sub = "coding_assistant";
    state.coding.phase = "verification";
    const run = state.coding.selfHeal.attempt + 1;
    const willFail = ctx.config.selfHeal && state.coding.selfHeal.attempt === 0;

    return ctx.span(
      { name: `Verifier · test/lint/SAST pass #${run}`, node, layer: "layer3", subgraph: sub, attributes: { attempt: run, selfHeal: ctx.config.selfHeal } },
      async () => {
        log(ctx, "tool", "layer3", `LangSmith Sandbox → pnpm test && pnpm lint && semgrep --config owasp-top-10 (pass #${run})`, node, sub);
        await sleep(ctx, 560);
        log(ctx, "info", "layer3", "sandbox warm · node 20.11 · cache hit on 41/43 spec files", node, sub);
        await sleep(ctx, 480);

        if (willFail) {
          const tests = buildTestReport(preset.id, 1, true);
          const sast = buildSastReport(preset.id, 1);
          state.coding.tests = tests;
          state.coding.sast = sast;
          state.coding.selfHeal.attempt = 1;
          state.coding.selfHeal.active = true;
          state.coding.selfHeal.failure = tests.failures[0] ?? "test failure";

          log(ctx, "error", "layer3", `✗ verification FAILED — ${tests.failed} test failing (TS error in generated patch)`, node, sub);
          await sleep(ctx, 380);
          for (const line of (tests.failures[0] ?? "").split("\n").slice(0, 6)) {
            if (line.trim()) log(ctx, "error", "layer3", `  ${line}`, node, sub);
          }
          await sleep(ctx, 340);
          log(ctx, "warn", "layer3", `SELF_HEAL_REFLECTION: capturing stack trace → routing back to Implementation Coder (max ${state.coding.selfHeal.maxAttempts} attempts)`, node, sub);
          await sleep(ctx, 400);
          return state;
        }

        const tests = buildTestReport(preset.id, run, false);
        const sast = buildSastReport(preset.id, run);
        state.coding.tests = tests;
        state.coding.sast = sast;
        state.coding.selfHeal.active = false;
        state.coding.selfHeal.patched = state.coding.selfHeal.attempt > 0;
        state.coding.selfHeal.attempt = run;

        log(ctx, "success", "layer3", `✓ tests ${tests.passed}/${tests.passed + tests.failed} passed · lint 0 errors · prettier clean`, node, sub);
        await sleep(ctx, 400);
        log(ctx, "success", "layer3", `SAST ${sast.verdict} · critical=${sast.critical} high=${sast.high} medium=${sast.medium} low=${sast.low}`, node, sub);
        await sleep(ctx, 360);
        if (state.coding.selfHeal.patched) {
          log(ctx, "success", "layer3", `self-heal loop converged on attempt #${run} — patched diff re-verified ✓`, node, sub);
          await sleep(ctx, 340);
        }

        state.coding.todos.forEach((t) => {
          if (t.status !== "completed") t.status = "completed";
        });
        syncTodos(state, ctx, node);
        log(ctx, "tool", "layer3", `write_todos() → all ${state.coding.todos.length} items completed`, node, sub);
        await sleep(ctx, 320);
        return state;
      },
    );
  };

  /* ---------------------------------------------------------------- */
  /* Subgraph: Dynamic ScopeGuard                                      */
  /* ---------------------------------------------------------------- */

  const sgScopeGuard = async (state: SdlcGraphState, ctx: NodeCtx) => {
    const node = "sgScopeGuard";
    const sub = "coding_assistant";
    state.coding.phase = "scope_guard";
    const diff = state.coding.diff ?? "";
    const files = state.coding.filesTouched.length ? state.coding.filesTouched : touchedFiles(diff);

    return ctx.span({ name: "ScopeGuard · diff inspection", node, layer: "layer2", subgraph: sub, attributes: { files: files.length } }, async () => {
      log(ctx, "agent", "layer2", `ScopeGuard.inspect(diff) → ${files.length} files · ${diffStat(diff).added} added lines`, node, sub);
      await sleep(ctx, 460);

      const hits: string[] = [];
      if (/authMiddleware|oauth|rbacPolicy|session\.ts|verifySessionToken/i.test(diff)) {
        hits.push("auth/access-control surface: src/middleware/authMiddleware.ts");
      }
      if (/https:\/\/(?!localhost|127\.0\.0\.1)[a-z0-9.-]+\.[a-z]{2,}/i.test(diff)) {
        const url = diff.match(/https:\/\/(?!localhost|127\.0\.0\.1)[a-z0-9.-]+\.[a-z]{2,}\/[^\s"']*/i)?.[0];
        hits.push(`new external egress: ${url ?? "external host"}`);
      }
      if (/prisma migrate|ALTER TABLE|CREATE INDEX/i.test(diff)) {
        hits.push("schema migration DDL");
      }
      if (/\b(dateOfBirth|ssn|documentRef|nationalId)\b/i.test(diff)) {
        hits.push("regulated PII fields in diff");
      }
      state.scope.guardedHits = hits;

      if (hits.length === 0) {
        log(ctx, "success", "layer2", "ScopeGuard → no scope creep detected (diff matches the approved ticket scope)", node, sub);
        state.coding.phase = "tech_lead_gate";
        await sleep(ctx, 360);
        return state;
      }

      for (const h of hits) log(ctx, "info", "layer2", `  ↳ hit: ${h}`, node, sub);
      await sleep(ctx, 340);

      const covered = !!state.gates.GATE_2 || state.scope.cleared;
      if (covered) {
        log(ctx, "success", "layer2", "hits covered by Gate 2 / committed ADR-0042 → allow (no escalation)", node, sub);
        state.coding.phase = "tech_lead_gate";
        await sleep(ctx, 360);
        return state;
      }

      // dynamic backward edge → Node 2
      state.scope.escalated = true;
      state.scope.escalationReason = hits.join("; ");
      state.coding.exit = "escalate";
      state.coding.phase = "scope_guard";

      log(ctx, "warn", "layer2", `⛔ SCOPE ESCALATION — ${hits.length} unreviewed hit(s) outside the fast-track scope`, node, sub);
      await sleep(ctx, 400);
      log(
        ctx,
        "warn",
        "layer2",
        "dynamic conditional edge → routing BACKWARD to Node 2 (retroactive ADR drafting) then Gate 2 InfoSec review",
        node,
        sub,
      );
      await sleep(ctx, 420);
      return state;
    });
  };

  /* ---------------------------------------------------------------- */
  /* HITL Gate 3 — Tech Lead & Security Champion PR review             */
  /* ---------------------------------------------------------------- */

  const gate3 = async (state: SdlcGraphState, ctx: NodeCtx) => {
    const node = "gate3";
    state.coding.phase = "tech_lead_gate";
    const stat = state.coding.diff ? diffStat(state.coding.diff) : { added: 0, removed: 0, files: 0 };

    if (!state.shownInterrupts.includes("GATE_3")) {
      state.shownInterrupts.push("GATE_3");
      await ctx.span({ name: "HITL Gate 3 · interrupt()", node, layer: "layer2", attributes: { gate: "GATE_3" } }, async () => {
        log(ctx, "system", "layer3", "PR opened → review requested from Tech Lead & Security Champion", node);
        await sleep(ctx, 340);
        log(ctx, "hitl", "layer2", "⏸ interrupt({ gate: 'GATE_3' }) → checkpoint persisted, thread paused", node);
        await sleep(ctx, 300);
      });
    }

    const decision = (await ctx.interrupt({
      interrupt: "interrupt()",
      gate: "GATE_3",
      title: "HITL Gate 3 — Tech Lead & Security Champion PR review",
      node,
      threadId: ctx.threadId,
      checkpointStep: ctx.step(),
      payload: {
        pr: { sha: state.coding.prSha, branch: state.coding.branch, diff: `/pr/${state.coding.branch}.patch`, stat: `${stat.files} files, +${stat.added}/−${stat.removed}` },
        verification: {
          tests: state.coding.tests ? `${state.coding.tests.passed} passed / ${state.coding.tests.failed} failed` : "n/a",
          sast: state.coding.sast?.verdict ?? "n/a",
          selfHealAttempts: state.coding.selfHeal.attempt,
        },
        adr: state.architecture.adrCommit?.path ?? "N/A (fast-track)",
        scopeGuardHits: state.scope.guardedHits,
      },
      actions: [
        {
          id: "merge",
          label: "APPROVE_MERGE",
          description: "Approve the verified diff → squash-merge and compile the evidence pack",
          variant: "success",
          resume: { decision: "APPROVE_MERGE" },
        },
        {
          id: "rework",
          label: "REQUEST_CHANGES",
          description: "Send back to the Implementation Coder with your notes (diff v-next)",
          variant: "primary",
          resume: { decision: "REQUEST_CHANGES" },
        },
      ],
      requiresNotes: true,
    })) as { decision: string; notes?: string };

    await ctx.span({ name: "Gate 3 · Command({ resume })", node, layer: "layer2", attributes: { decision: decision.decision } }, async () => {
      state.gates.GATE_3 = {
        gate: "GATE_3",
        decision: decision.decision,
        decisionLabel: DECISION_LABELS[decision.decision] ?? decision.decision,
        reviewer: GATE_REVIEWERS.GATE_3,
        notes: decision.notes ?? "",
        at: Date.now(),
      };
      state.coding.techLeadNotes = decision.notes ?? "";

      if (decision.decision === "REQUEST_CHANGES") {
        state.coding.reworkCount += 1;
        log(ctx, "warn", "layer2", `Gate 3 REQUEST_CHANGES → reworkCount=${state.coding.reworkCount} · conditional edge back into the Coding Assistant subgraph`, node);
        await sleep(ctx, 380);
      } else {
        log(ctx, "success", "layer2", `Gate 3 APPROVE_MERGE → squash-merge into ${state.coding.branch} @ ${state.coding.prSha}`, node);
        await sleep(ctx, 400);
        log(ctx, "tool", "layer2", "github pr merge --squash · branch deleted · checks green", node);
        await sleep(ctx, 340);
      }
    });
    return state;
  };

  /* ---------------------------------------------------------------- */
  /* Node 4 — Release Evidence Packager                                */
  /* ---------------------------------------------------------------- */

  const evidence = async (state: SdlcGraphState, ctx: NodeCtx) => {
    const node = "evidence";
    const traceUrl = `https://smith.langchain.com/projects/sdlc-governance/threads/${state.threadId}/runs/${state.runId}`;

    return ctx.span({ name: "Node 4 · Release Evidence Packager", node, layer: "layer3", attributes: { cr: "CHG0094812" } }, async () => {
      state.coding.phase = "complete";
      log(ctx, "system", "layer3", "▶ Node 4 — Release Evidence Packager · deepagents compiler", node);
      await sleep(ctx, 360);
      log(ctx, "tool", "layer3", "collecting: SDD summary · ADR link · PR diff SHA · Gate 1–4 approver IDs · LangSmith audit trace", node);
      await sleep(ctx, 460);

      const cr = buildServiceNowCr(state, traceUrl);
      state.evidence = {
        sddSummary: `${state.classifiedChangeType} · ${state.riskTier} · ${state.triggerScore}/4 triggers · path=${state.scope.escalated ? "escalated" : state.gates.GATE_1 ? "full" : "fast-track"}`,
        adrLink: state.architecture.adrCommit ? `${state.architecture.adrCommit.path}@${state.architecture.adrCommit.sha}` : "N/A",
        prSha: state.coding.prSha ?? "pending",
        gateApprovals: cr.approvals,
        traceUrl,
        changeRequest: cr,
      };

      if (ctx.config.liveAi) {
        const just = await ctx.ai(
          `Write a one-sentence CAB justification for change ${cr.number}: ${cr.shortDescription} (risk ${cr.risk}).`,
          {
            system: "You are a change manager writing a CAB justification. One sentence, factual.",
            purpose: "Node 4 live CR justification",
            fallback: cr.justification,
          },
        );
        cr.justification = just.replace(/\s+/g, " ").slice(0, 400);
      }

      ctx.artifact({
        path: "/servicenow/CHG0094812.json",
        kind: "json",
        node,
        description: "ServiceNow Change Request CHG0094812",
        content: JSON.stringify(cr, null, 2),
      });
      log(ctx, "tool", "layer3", "ServiceNow → POST /api/now/table/change_request → CHG0094812 created", node);
      await sleep(ctx, 440);

      const pack = buildEvidencePackMd(state, cr);
      ctx.artifact({
        path: "/evidence/EVIDENCE-PACK.md",
        kind: "markdown",
        node,
        description: "Immutable release evidence pack (SDD + approvals + trace URL)",
        content: pack,
      });
      log(ctx, "success", "layer3", `Evidence Pack signed → /evidence/EVIDENCE-PACK.md · audit trace ${traceUrl}`, node);
      await sleep(ctx, 400);
      return state;
    });
  };

  /* ---------------------------------------------------------------- */
  /* HITL Gate 4 — CAB                                                 */
  /* ---------------------------------------------------------------- */

  const gate4 = async (state: SdlcGraphState, ctx: NodeCtx) => {
    const node = "gate4";
    const cr = state.evidence?.changeRequest;

    if (!state.shownInterrupts.includes("GATE_4")) {
      state.shownInterrupts.push("GATE_4");
      await ctx.span({ name: "HITL Gate 4 · interrupt()", node, layer: "layer2", attributes: { gate: "GATE_4" } }, async () => {
        log(ctx, "hitl", "layer2", "⏸ interrupt({ gate: 'GATE_4' }) → checkpoint persisted, thread paused for CAB review", node);
        await sleep(ctx, 420);
        log(ctx, "info", "layer2", "Evidence Pack + CHG0094812 attached to the interrupt payload", node);
        await sleep(ctx, 280);
      });
    }

    const decision = (await ctx.interrupt({
      interrupt: "interrupt()",
      gate: "GATE_4",
      title: "HITL Gate 4 — CAB evidence review & deployment approval",
      node,
      threadId: ctx.threadId,
      checkpointStep: ctx.step(),
      payload: {
        changeRequest: cr ? { number: cr.number, type: cr.type, risk: cr.risk, state: cr.state } : null,
        evidencePack: "/evidence/EVIDENCE-PACK.md",
        approvals: state.evidence?.gateApprovals ?? {},
        auditTrace: state.evidence?.traceUrl ?? "",
        deploymentPlan: cr?.implementationPlan ?? "",
      },
      actions: [
        {
          id: "approve",
          label: "CAB_APPROVE",
          description: "Approve production deployment (canary 10% → 100%)",
          variant: "success",
          resume: { decision: "CAB_APPROVE" },
        },
        {
          id: "reject",
          label: "CAB_REJECT",
          description: "Reject — deployment halted, CR returned to Assess",
          variant: "danger",
          resume: { decision: "CAB_REJECT" },
        },
      ],
      requiresNotes: true,
    })) as { decision: string; notes?: string };

    await ctx.span({ name: "Gate 4 · Command({ resume })", node, layer: "layer2", attributes: { decision: decision.decision } }, async () => {
      state.gates.GATE_4 = {
        gate: "GATE_4",
        decision: decision.decision,
        decisionLabel: DECISION_LABELS[decision.decision] ?? decision.decision,
        reviewer: GATE_REVIEWERS.GATE_4,
        notes: decision.notes ?? "",
        at: Date.now(),
      };
      if (state.evidence?.changeRequest) {
        state.evidence.changeRequest.cabApproval = `${decision.decision} — ${GATE_REVIEWERS.GATE_4}`;
      }
      if (decision.decision === "CAB_REJECT") {
        log(ctx, "error", "layer2", "Gate 4 CAB_REJECT → conditional edge → END (deployment halted, CR → Assess)", node);
      } else {
        log(ctx, "success", "layer2", `Gate 4 CAB_APPROVE by ${GATE_REVIEWERS.GATE_4} → conditional edge → Production Deployment`, node);
      }
      await sleep(ctx, 360);
    });
    return state;
  };

  /* ---------------------------------------------------------------- */
  /* Terminal — Production Deployment                                   */
  /* ---------------------------------------------------------------- */

  const deploy = async (state: SdlcGraphState, ctx: NodeCtx) => {
    const node = "deploy";
    return ctx.span({ name: "Production Deployment · canary rollout", node, layer: "layer2", attributes: { env: "prod" } }, async () => {
      log(ctx, "system", "layer2", "▶ Production Deployment · ArgoCD wave 2", node);
      await sleep(ctx, 400);
      log(ctx, "tool", "layer2", "canary 10% → error budget burn 0.02% → promoting…", node);
      await sleep(ctx, 520);
      log(ctx, "tool", "layer2", "canary 100% · SLO dashboards green · smoke suite passed", node);
      await sleep(ctx, 440);

      state.deployment = {
        approvedBy: GATE_REVIEWERS.GATE_4,
        environment: "production",
        deployedAt: Date.now(),
        releaseTag: `v${new Date(state.startedAt).toISOString().slice(0, 10).replace(/-/g, "")}.${hashHex(state.threadId).slice(0, 4)}`,
      };
      if (state.evidence?.changeRequest) state.evidence.changeRequest.state = "Closed";

      log(ctx, "success", "layer2", `deployed ${state.deployment.releaseTag} to production · CHG0094812 → Closed`, node);
      await sleep(ctx, 400);
      log(ctx, "success", "langsmith", "✅ SDLC governance run complete — 4 layers traced, evidence immutable in LangSmith", node);
      await sleep(ctx, 340);
      return state;
    });
  };

  /* ---------------------------------------------------------------- */
  /* Assemble parent graph                                              */
  /* ---------------------------------------------------------------- */

  const parent = new StateGraph<SdlcGraphState>();
  parent.addNode("triage", triage, { entry: true });
  parent.addNode("gate1", gate1);
  parent.addNode("archReview", archReview);
  parent.addNode("gate2", gate2);
  parent.addNode("commitAdr", commitAdr);
  parent.addNode("codingAssistant", (s, c) => codingAssistant(s, c, holder.coding as CompiledStateGraph<SdlcGraphState>));
  parent.addNode("gate3", gate3);
  parent.addNode("evidence", evidence);
  parent.addNode("gate4", gate4);
  parent.addNode("deploy", deploy);

  parent.addEdge("gate1", "archReview");
  parent.addEdge("archReview", "gate2");
  parent.addEdge("commitAdr", "codingAssistant");
  parent.addEdge("evidence", "gate4");

  parent.addConditionalEdges("triage", (s) => (s.fastTrackEligible ? "codingAssistant" : "gate1"));
  parent.addConditionalEdges("gate1", (s) => (s.gates.GATE_1?.decision === "REJECT" ? END : "archReview"));
  parent.addConditionalEdges("gate2", (s) => (s.gates.GATE_2?.decision === "REQUEST_REMEDIATION" ? "archReview" : "commitAdr"));
  parent.addConditionalEdges(
    "codingAssistant",
    (s) => (s.coding.exit === "escalate" ? "archReview" : "gate3"),
  );
  parent.addConditionalEdges("gate3", (s) => (s.gates.GATE_3?.decision === "REQUEST_CHANGES" ? "codingAssistant" : "evidence"));
  parent.addConditionalEdges("gate4", (s) => (s.gates.GATE_4?.decision === "CAB_APPROVE" ? "deploy" : END));

  /* ---------------------------------------------------------------- */
  /* Assemble coding subgraph                                          */
  /* ---------------------------------------------------------------- */

  const coding = new StateGraph<SdlcGraphState>();
  coding.addNode("sgOrchestrator", sgOrchestrator, { entry: true });
  coding.addNode("sgRepoExplorer", sgRepoExplorer);
  coding.addNode("sgCoder", sgCoder);
  coding.addNode("sgShellGate", sgShellGate);
  coding.addNode("sgVerifier", sgVerifier);
  coding.addNode("sgScopeGuard", sgScopeGuard);

  coding.addEdge("sgOrchestrator", "sgRepoExplorer");
  coding.addEdge("sgRepoExplorer", "sgCoder");
  coding.addEdge("sgCoder", "sgShellGate");
  coding.addEdge("sgShellGate", "sgVerifier");
  coding.addEdge("sgScopeGuard", END);

  coding.addConditionalEdges(
    "sgVerifier",
    (s) => (s.coding.selfHeal.active ? "sgCoder" : "sgScopeGuard"),
  );

  return {
    parent,
    coding,
    attach: (compiled) => {
      holder.coding = compiled;
    },
  };
}
