/**
 * Static presentation metadata for the interactive topology visualizer
 * (xyflow/react). Node/edge ids match the StateGraph node ids exactly, so
 * simulator status updates light up the right elements.
 */

import type { EdgeStatus, LayerId, NodeStatus } from "@/lib/types";

export type NodeKind = "agent" | "gate" | "subgraph" | "cluster" | "terminal" | "router";

export interface GraphNodeMeta {
  id: string;
  label: string;
  sublabel: string;
  layer: LayerId;
  kind: NodeKind;
  group: "parent" | "coding";
  /** absolute position for the parent graph, relative for cluster children */
  pos: { x: number; y: number };
  width: number;
  description: string;
  icon: "scan" | "user-check" | "network" | "shield-check" | "git-commit" | "bot" | "search" | "code" | "terminal" | "test" | "radar" | "git-pull" | "package" | "check-circle" | "rocket";
  /** cluster parent for children */
  parentId?: string;
}

export const CLUSTER_ID = "codingAssistant";

export const GRAPH_NODES: GraphNodeMeta[] = [
  {
    id: "triage",
    label: "Node 1 · Scope & Risk Triage",
    sublabel: "LangChain structured-output classifier",
    layer: "layer1",
    kind: "agent",
    group: "parent",
    pos: { x: 150, y: 0 },
    width: 320,
    icon: "scan",
    description:
      "Evaluates classifiedChangeType, riskTier and the four boolean riskTriggers via a Zod-validated LangChain classifier.",
  },
  {
    id: "gate1",
    label: "HITL Gate 1 · App Owner",
    sublabel: "interrupt() → Command({ resume })",
    layer: "layer2",
    kind: "gate",
    group: "parent",
    pos: { x: 150, y: 150 },
    width: 320,
    icon: "user-check",
    description:
      "App Owner confirms or overrides the classified path. Pauses the graph with interrupt({ gate: 'GATE_1' }).",
  },
  {
    id: "archReview",
    label: "Node 2 · Architecture & Threat Review",
    sublabel: "DeepAgents: Privacy · Security · Infra",
    layer: "layer3",
    kind: "agent",
    group: "parent",
    pos: { x: 150, y: 300 },
    width: 320,
    icon: "network",
    description:
      "Parallel sub-agents produce the Compliance Gap Report and draft ADR-0042. Re-entered on remediation loops and ScopeGuard escalations.",
  },
  {
    id: "gate2",
    label: "HITL Gate 2 · InfoSec & Architect",
    sublabel: "APPROVE · REQUEST_REMEDIATION · GRANT_EXCEPTION",
    layer: "layer2",
    kind: "gate",
    group: "parent",
    pos: { x: 150, y: 450 },
    width: 320,
    icon: "shield-check",
    description:
      "Enterprise Architect & InfoSec review the ADR and gap report. Remediation loops increment revisionCount and re-run Node 2.",
  },
  {
    id: "commitAdr",
    label: "Node 2c · Commit Approved ADR",
    sublabel: "git commit → /docs/adr/ADR-0042.md",
    layer: "layer2",
    kind: "router",
    group: "parent",
    pos: { x: 150, y: 600 },
    width: 320,
    icon: "git-commit",
    description:
      "Persists the accepted ADR into the virtual filesystem artifact viewer and links its commit SHA into state.",
  },
  {
    id: CLUSTER_ID,
    label: "Delegated Coding Assistant Subgraph",
    sublabel: "deepagents · nested StateGraph with its own interrupt()",
    layer: "layer3",
    kind: "cluster",
    group: "parent",
    pos: { x: 60, y: 740 },
    width: 640,
    icon: "bot",
    description:
      "Embedded subgraph: Lead Coding Orchestrator → RepoExplorer → Implementation Coder → ShellGate → Verifier → ScopeGuard.",
  },
  {
    id: "sgOrchestrator",
    label: "Lead Coding Orchestrator",
    sublabel: "deepagents write_todos",
    layer: "layer3",
    kind: "subgraph",
    group: "coding",
    parentId: CLUSTER_ID,
    pos: { x: 30, y: 74 },
    width: 560,
    icon: "bot",
    description: "Creates and tracks the visible write_todos checklist in state.coding.todos.",
  },
  {
    id: "sgRepoExplorer",
    label: "RepoExplorer",
    sublabel: "AST & dependency map → compressed context",
    layer: "layer3",
    kind: "subgraph",
    group: "coding",
    parentId: CLUSTER_ID,
    pos: { x: 30, y: 184 },
    width: 560,
    icon: "search",
    description: "Scans the repository topology and returns a compressed context summary for the coder.",
  },
  {
    id: "sgCoder",
    label: "Implementation Coder",
    sublabel: "unified diff + unit tests per ADR-0042",
    layer: "layer3",
    kind: "subgraph",
    group: "coding",
    parentId: CLUSTER_ID,
    pos: { x: 30, y: 294 },
    width: 560,
    icon: "code",
    description:
      "Generates the syntax-highlighted unified diff. Re-entered by the self-healing loop and Gate 3 rework.",
  },
  {
    id: "sgShellGate",
    label: "ShellGate · nested interrupt()",
    sublabel: "LangSmith Sandboxes command interception",
    layer: "layer2",
    kind: "gate",
    group: "coding",
    parentId: CLUSTER_ID,
    pos: { x: 30, y: 404 },
    width: 560,
    icon: "terminal",
    description:
      "Intercepts privileged commands (e.g. npx prisma migrate dev) and raises a nested interrupt() until ALLOW_ONCE.",
  },
  {
    id: "sgVerifier",
    label: "Test · Lint · SAST Verifier",
    sublabel: "LangSmith Sandboxes + self-healing reflection",
    layer: "layer3",
    kind: "subgraph",
    group: "coding",
    parentId: CLUSTER_ID,
    pos: { x: 30, y: 514 },
    width: 560,
    icon: "test",
    description:
      "Runs tests/lint/SAST; on first failure the stack trace is fed back to the Implementation Coder (attempt #2).",
  },
  {
    id: "sgScopeGuard",
    label: "Dynamic ScopeGuard",
    sublabel: "diff inspection → backward escalation edge",
    layer: "layer2",
    kind: "subgraph",
    group: "coding",
    parentId: CLUSTER_ID,
    pos: { x: 30, y: 624 },
    width: 560,
    icon: "radar",
    description:
      "Inspects the generated diff; unreviewed auth/egress/PII hits route backward to Node 2 for retroactive governance.",
  },
  {
    id: "gate3",
    label: "HITL Gate 3 · Tech Lead PR Review",
    sublabel: "diff · SAST report · test logs",
    layer: "layer2",
    kind: "gate",
    group: "parent",
    pos: { x: 150, y: 1560 },
    width: 320,
    icon: "git-pull",
    description:
      "Tech Lead & Security Champion inspect the verified diff before merge. REQUEST_CHANGES loops back into the subgraph.",
  },
  {
    id: "evidence",
    label: "Node 4 · Release Evidence Packager",
    sublabel: "DeepAgents → ServiceNow CHG0094812",
    layer: "layer3",
    kind: "agent",
    group: "parent",
    pos: { x: 150, y: 1710 },
    width: 320,
    icon: "package",
    description:
      "Compiles SDD summary, ADR link, PR SHA, Gate 1–4 approvers and the LangSmith audit trace into a ServiceNow CR.",
  },
  {
    id: "gate4",
    label: "HITL Gate 4 · CAB",
    sublabel: "evidence pack review → deploy approval",
    layer: "layer2",
    kind: "gate",
    group: "parent",
    pos: { x: 150, y: 1860 },
    width: 320,
    icon: "check-circle",
    description: "Change Advisory Board reviews the complete Evidence Pack and approves production deployment.",
  },
  {
    id: "deploy",
    label: "Production Deployment",
    sublabel: "canary 10% → 100%",
    layer: "layer2",
    kind: "terminal",
    group: "parent",
    pos: { x: 150, y: 2010 },
    width: 320,
    icon: "rocket",
    description: "ArgoCD canary rollout; CHG0094812 closed and the run is finalized in LangSmith.",
  },
];

export interface GraphEdgeMeta {
  id: string;
  source: string;
  target: string;
  label?: string;
  kind: "normal" | "fasttrack" | "loop" | "escalation";
  /** animation style for the traversed edge */
  animated?: boolean;
}

export const GRAPH_EDGES: GraphEdgeMeta[] = [
  { id: "e_triage_gate1", source: "triage", target: "gate1", label: "full governance", kind: "normal" },
  {
    id: "e_triage_coding",
    source: "triage",
    target: CLUSTER_ID,
    label: "fast-track · skips Node 2 & Gate 2",
    kind: "fasttrack",
  },
  { id: "e_gate1_arch", source: "gate1", target: "archReview", label: "confirmed", kind: "normal" },
  { id: "e_arch_gate2", source: "archReview", target: "gate2", label: "ADR-0042 draft", kind: "normal" },
  {
    id: "e_gate2_arch",
    source: "gate2",
    target: "archReview",
    label: "REQUEST_REMEDIATION ↺",
    kind: "loop",
  },
  {
    id: "e_gate2_commit",
    source: "gate2",
    target: "commitAdr",
    label: "APPROVE / EXCEPTION",
    kind: "normal",
  },
  { id: "e_commit_coding", source: "commitAdr", target: CLUSTER_ID, label: "ADR committed", kind: "normal" },
  { id: "e_sg1_sg2", source: "sgOrchestrator", target: "sgRepoExplorer", kind: "normal" },
  { id: "e_sg2_sg3", source: "sgRepoExplorer", target: "sgCoder", kind: "normal" },
  { id: "e_sg3_sg4", source: "sgCoder", target: "sgShellGate", kind: "normal" },
  { id: "e_sg4_sg5", source: "sgShellGate", target: "sgVerifier", kind: "normal" },
  {
    id: "e_sg5_sg3",
    source: "sgVerifier",
    target: "sgCoder",
    label: "self-heal ↺",
    kind: "loop",
  },
  { id: "e_sg5_sg6", source: "sgVerifier", target: "sgScopeGuard", label: "green", kind: "normal" },
  {
    id: "e_sg6_arch",
    source: "sgScopeGuard",
    target: "archReview",
    label: "ScopeGuard escalation ↺",
    kind: "escalation",
  },
  {
    id: "e_coding_gate3",
    source: CLUSTER_ID,
    target: "gate3",
    label: "verified diff",
    kind: "normal",
  },
  { id: "e_gate3_coding", source: "gate3", target: CLUSTER_ID, label: "REQUEST_CHANGES ↺", kind: "loop" },
  { id: "e_gate3_evidence", source: "gate3", target: "evidence", label: "merged", kind: "normal" },
  { id: "e_evidence_gate4", source: "evidence", target: "gate4", label: "CHG0094812", kind: "normal" },
  { id: "e_gate4_deploy", source: "gate4", target: "deploy", label: "CAB approved", kind: "normal" },
];

export type NodeStatusMap = Record<string, NodeStatus>;
export type EdgeStatusMap = Record<string, EdgeStatus>;

export function initialNodeStatuses(): NodeStatusMap {
  const map: NodeStatusMap = {};
  for (const n of GRAPH_NODES) map[n.id] = "idle";
  return map;
}

export function initialEdgeStatuses(): EdgeStatusMap {
  const map: EdgeStatusMap = {};
  for (const e of GRAPH_EDGES) map[e.id] = "idle";
  return map;
}
