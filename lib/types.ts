/**
 * Core domain types for the LangChain Unified SDLC Governance Simulator.
 * Everything the graph state machine, HITL gates, artifacts and telemetry share.
 */

/* ------------------------------------------------------------------ */
/* Stack layers (educational badges)                                    */
/* ------------------------------------------------------------------ */

export type LayerId = "layer1" | "layer2" | "layer3" | "langsmith";

export interface LayerMeta {
  id: LayerId;
  label: string;
  short: string;
  pkg: string;
  dot: string;
  text: string;
  bg: string;
  border: string;
  description: string;
}

export const LAYERS: Record<LayerId, LayerMeta> = {
  layer1: {
    id: "layer1",
    label: "Layer 1: LangChain",
    short: "L1",
    pkg: "langchain + @langchain/core",
    dot: "bg-blue-400",
    text: "text-blue-300",
    bg: "bg-blue-500/10",
    border: "border-blue-500/40",
    description:
      "Runnable primitives, Zod structured-output classifiers, prompts, output parsers and tool abstractions used by the Scope & Risk Triage classifier.",
  },
  layer2: {
    id: "layer2",
    label: "Layer 2: LangGraph",
    short: "L2",
    pkg: "@langchain/langgraph",
    dot: "bg-violet-400",
    text: "text-violet-300",
    bg: "bg-violet-500/10",
    border: "border-violet-500/40",
    description:
      "StateGraph nodes & conditional edges, interrupt() / Command({ resume }) human-in-the-loop checkpoints and the MemorySaver thread checkpointer powering time-travel.",
  },
  layer3: {
    id: "layer3",
    label: "Layer 3: DeepAgents",
    short: "L3",
    pkg: "deepagents",
    dot: "bg-fuchsia-400",
    text: "text-fuchsia-300",
    bg: "bg-fuchsia-500/10",
    border: "border-fuchsia-500/40",
    description:
      "Plan-capable multi-agent workers: Privacy / Security / Infra reviewer sub-agents, the Lead Coding Orchestrator with write_todos, and the specialist RepoExplorer, Coder and Verifier agents.",
  },
  langsmith: {
    id: "langsmith",
    label: "Cross-Cutting: LangSmith",
    short: "LS",
    pkg: "langsmith",
    dot: "bg-cyan-400",
    text: "text-cyan-300",
    bg: "bg-cyan-500/10",
    border: "border-cyan-500/40",
    description:
      "Nested run tree tracing every parent node, subgraph span and sub-agent call with simulated latency, token accounting and an immutable audit-trail URL for the Evidence Pack.",
  },
};

/* ------------------------------------------------------------------ */
/* SDLC domain enums                                                    */
/* ------------------------------------------------------------------ */

export type ChangeType =
  | "NEW_APP"
  | "ENHANCEMENT"
  | "BUG_FIX"
  | "EMERGENCY_HOTFIX";

export type RiskTier = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";

export interface RiskTriggers {
  touchesPiiOrRegulatedData: boolean;
  modifiesAuthOrAccessControl: boolean;
  introducesExternalIntegration: boolean;
  altersCoreInfrastructureOrSchema: boolean;
}

export const RISK_TRIGGER_KEYS: (keyof RiskTriggers)[] = [
  "touchesPiiOrRegulatedData",
  "modifiesAuthOrAccessControl",
  "introducesExternalIntegration",
  "altersCoreInfrastructureOrSchema",
];

export interface JiraTicket {
  key: string;
  summary: string;
  description: string;
  requestedBy: string;
  reporterTeam: string;
}

/* ------------------------------------------------------------------ */
/* Gates & HITL                                                         */
/* ------------------------------------------------------------------ */

export type GateId = "GATE_1" | "GATE_2" | "GATE_3" | "GATE_4" | "SHELL_GATE";

export interface GateRecord {
  gate: GateId;
  decision: string;
  decisionLabel: string;
  reviewer: string;
  notes: string;
  at: number;
}

export interface ResumeAction {
  id: string;
  label: string;
  description: string;
  variant: "primary" | "danger" | "secondary" | "success";
  /** value handed back to interrupt() through Command({ resume }) */
  resume: unknown;
  /** optional dropdown rendered inside the HITL card (value merged into resume) */
  selectKey?: string;
  options?: { value: string; label: string }[];
}

/**
 * The exact object passed to `interrupt({...})` — rendered verbatim in the
 * HITL Action Card so users see precisely what LangGraph pauses on.
 */
export interface InterruptPayload {
  interrupt: "interrupt()";
  gate: GateId;
  title: string;
  node: string;
  subgraph?: string;
  threadId: string;
  checkpointStep: number;
  payload: Record<string, unknown>;
  actions: ResumeAction[];
  requiresNotes: boolean;
}

export class Command<R = unknown> {
  readonly resume?: R;
  constructor(resume?: R) {
    this.resume = resume;
  }
}

/* ------------------------------------------------------------------ */
/* Coding subgraph state                                                */
/* ------------------------------------------------------------------ */

export type CodingPhase =
  | "pending"
  | "orchestrator"
  | "repo_explorer"
  | "implementation"
  | "shell_gate"
  | "verification"
  | "scope_guard"
  | "tech_lead_gate"
  | "complete"
  | "escalated";

export interface TodoItem {
  id: string;
  text: string;
  status: "pending" | "in_progress" | "completed";
}

export interface TestReport {
  runner: string;
  passed: number;
  failed: number;
  skipped: number;
  durationMs: number;
  failures: string[];
  log: string;
}

export interface SastReport {
  scanner: string;
  critical: number;
  high: number;
  medium: number;
  low: number;
  findings: string[];
  verdict: "PASS" | "FAIL";
}

export interface SelfHealState {
  enabled: boolean;
  attempt: number;
  maxAttempts: number;
  failure?: string;
  patched: boolean;
  active: boolean;
}

/* ------------------------------------------------------------------ */
/* Evidence / release                                                   */
/* ------------------------------------------------------------------ */

export interface AdrCommit {
  path: string;
  sha: string;
  branch: string;
  committedAt: number;
}

export interface ExceptionRecord {
  rationale: string;
  grantedBy: string;
  at: number;
}

export interface ServiceNowCR {
  number: string;
  type: string;
  shortDescription: string;
  risk: string;
  justification: string;
  implementationPlan: string;
  backoutPlan: string;
  testPlan: string;
  cabApproval: string;
  state: string;
  openedBy: string;
  changeOwner: string;
  linkedAdr: string;
  prSha: string;
  evidenceTraceUrl: string;
  approvals: Record<string, string>;
}

export interface EvidencePack {
  sddSummary: string;
  adrLink: string;
  prSha: string;
  gateApprovals: Record<string, string>;
  traceUrl: string;
  changeRequest: ServiceNowCR;
}

/* ------------------------------------------------------------------ */
/* SdlcGraphState — the single state object threaded through StateGraph  */
/* ------------------------------------------------------------------ */

export interface SdlcGraphState {
  scenarioId: ScenarioId;
  threadId: string;
  runId: string;
  startedAt: number;
  ticket: JiraTicket;
  /** interrupt() payloads already shown this run — keeps re-entry idempotent */
  shownInterrupts: string[];

  /* Node 1 — triage */
  classifiedChangeType: ChangeType;
  classificationConfidence: number;
  classificationRationale: string;
  riskTier: RiskTier;
  riskTriggers: RiskTriggers;
  triggerScore: number;
  fastTrackEligible: boolean;
  pathOverridden: boolean;

  /* gates */
  gates: Partial<Record<"GATE_1" | "GATE_2" | "GATE_3" | "GATE_4", GateRecord>>;
  gate2RevisionCount: number;

  /* Node 2 — architecture & threat review */
  architecture: {
    gapReport?: string;
    adrDraft?: string;
    adrCommit?: AdrCommit;
    exception?: ExceptionRecord;
    reviewRound: number;
    subAgentsRun: string[];
  };

  /* dynamic scope guard */
  scope: {
    escalated: boolean;
    cleared: boolean;
    escalationReason?: string;
    guardedHits: string[];
  };

  /* embedded coding subgraph */
  coding: {
    phase: CodingPhase;
    exit?: "escalate" | "complete";
    branch: string;
    prSha?: string;
    todos: TodoItem[];
    contextSummary?: string;
    diff?: string;
    filesTouched: string[];
    tests?: TestReport;
    sast?: SastReport;
    selfHeal: SelfHealState;
    shellApproved?: boolean;
    techLeadNotes?: string;
    /** 1 = initial, 2 = self-heal patch, 3 = Gate 3 rework */
    diffVersion: number;
    /** incremented every Gate 3 REQUEST_CHANGES */
    reworkCount: number;
  };

  /* release & CAB */
  evidence?: EvidencePack;
  deployment?: {
    approvedBy: string;
    environment: string;
    deployedAt: number;
    releaseTag: string;
  };
}

/* ------------------------------------------------------------------ */
/* Scenarios                                                            */
/* ------------------------------------------------------------------ */

export type ScenarioId =
  | "NEW_APP"
  | "BUG_FIX"
  | "DISGUISED_AUTH"
  | "PRISMA_MIGRATION"
  | "CUSTOM";

export interface ScenarioFlags {
  /** enables the nested ShellGate interrupt() inside the coding subgraph */
  shellGate: boolean;
  /** expected fast-track (triage jumps straight to the coding subgraph) */
  fastTrack: boolean;
  /** ticket looks innocent but the diff will trip ScopeGuard */
  disguised: boolean;
}

export interface ScenarioPreset {
  id: ScenarioId;
  code: string;
  name: string;
  blurb: string;
  path: string;
  ticket: JiraTicket;
  initial: {
    changeType: ChangeType;
    riskTier: RiskTier;
    triggers: RiskTriggers;
    confidence: number;
    rationale: string;
  };
  flags: ScenarioFlags;
  todos: TodoItem[];
  branch: string;
  /** when the custom-ticket author pins an explicit change type */
  forcedChangeType?: ChangeType;
}

/* ------------------------------------------------------------------ */
/* Telemetry: logs, artifacts, traces, checkpoints                      */
/* ------------------------------------------------------------------ */

export type LogLevel =
  | "system"
  | "info"
  | "agent"
  | "tool"
  | "success"
  | "warn"
  | "error"
  | "hitl";

export interface LogEntry {
  id: string;
  step: number;
  ts: number;
  level: LogLevel;
  node: string;
  subgraph?: string;
  layer: LayerId;
  message: string;
}

export type ArtifactKind = "markdown" | "diff" | "json" | "log" | "text";

export interface ArtifactFile {
  path: string;
  kind: ArtifactKind;
  node: string;
  step: number;
  updatedAt: number;
  description: string;
  content: string;
}

export type NodeStatus = "idle" | "active" | "done" | "waiting" | "skipped";
export type EdgeStatus = "idle" | "active" | "done" | "skipped";

export interface TraceSpan {
  id: string;
  parentId: string | null;
  name: string;
  layer: LayerId;
  node: string;
  subgraph?: string;
  status: "running" | "success" | "error" | "interrupted";
  step: number;
  startedAt: number;
  durationMs: number;
  tokens: { input: number; output: number };
  attributes: Record<string, string | number | boolean>;
}

export interface CheckpointRecord {
  threadId: string;
  step: number;
  /** graph path: "root" or "root/coding_assistant" */
  path: string;
  nodeId: string;
  status: "completed" | "interrupted";
  ts: number;
  state: SdlcGraphState;
  /** pointer of the graph that owns this checkpoint at save time */
  parentCurrent: string | null;
  subCurrent: string | null;
  /** where the owning graph resumes when replaying this checkpoint */
  nextCurrent: string | null;
  pendingInterrupt?: InterruptPayload;
}

export type SimStatus =
  | "idle"
  | "running"
  | "waiting_human"
  | "paused"
  | "done";

export interface AiSettings {
  mode: "simulation" | "live";
  provider: "gemini" | "openai";
  endpoint: string;
  apiKey: string;
  model: string;
  temperature: number;
}
