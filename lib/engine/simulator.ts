/**
 * Simulator — the runtime that drives the compiled StateGraph, implements the
 * NodeCtx surface (logs, artifacts, spans, interrupt(), ai bridge), manages
 * playback (play / pause / step / speed), and serves the LangSmith telemetry
 * + MemorySaver time-travel history to the UI.
 */

import { classifyForPreset, countTriggers } from "@/lib/classifier";
import {
  GRAPH_EDGES,
  initialEdgeStatuses,
  initialNodeStatuses,
  CLUSTER_ID,
} from "@/lib/graph/definition";
import { buildGraphs } from "@/lib/graph/nodes";
import {
  Command,
  HaltSignal,
  InterruptSignal,
  MemorySaver,
  type CompiledStateGraph,
  type NodeCtx,
  type SpanMeta,
} from "@/lib/engine/graph";
import { callModel, DEFAULT_AI_SETTINGS } from "@/lib/engine/ai";
import type {
  AiSettings as AiSettingsType,
  ArtifactFile,
  CheckpointRecord,
  EdgeStatus,
  InterruptPayload,
  LayerId,
  LogLevel,
  LogEntry,
  NodeStatus,
  ScenarioPreset,
  SdlcGraphState,
  SimStatus,
  TraceSpan,
} from "@/lib/types";

export { Command };

class RunAborted extends Error {
  constructor() {
    super("run aborted");
    this.name = "RunAborted";
  }
}

function delay(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

function hashHex(input: string): string {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

function pseudoTokens(name: string, step: number): { input: number; output: number } {
  const h = hashHex(`${name}:${step}`);
  return {
    input: 240 + (parseInt(h.slice(0, 4), 16) % 1400),
    output: 90 + (parseInt(h.slice(4, 8), 16) % 720),
  };
}

function createInitialState(preset: ScenarioPreset, threadId: string, runId: string): SdlcGraphState {
  const cls = classifyForPreset(preset, preset.ticket);
  return {
    scenarioId: preset.id,
    threadId,
    runId,
    startedAt: Date.now(),
    ticket: { ...preset.ticket },
    shownInterrupts: [],
    classifiedChangeType: cls.classifiedChangeType,
    classificationConfidence: cls.confidence,
    classificationRationale: cls.rationale,
    riskTier: cls.riskTier,
    riskTriggers: { ...cls.riskTriggers },
    triggerScore: countTriggers(cls.riskTriggers),
    fastTrackEligible: false,
    pathOverridden: false,
    gates: {},
    gate2RevisionCount: 0,
    architecture: { reviewRound: 0, subAgentsRun: [] },
    scope: { escalated: false, cleared: false, guardedHits: [] },
    coding: {
      phase: "pending",
      branch: preset.branch,
      todos: [],
      filesTouched: [],
      selfHeal: { enabled: true, attempt: 0, maxAttempts: 3, patched: false, active: false },
      diffVersion: 1,
      reworkCount: 0,
    },
  };
}

interface HistNode {
  node: string;
  status: NodeStatus;
  step: number;
}
interface HistEdge {
  edge: string;
  status: EdgeStatus;
  step: number;
}

export class Simulator {
  preset: ScenarioPreset;
  threadId: string;
  runId: string;

  state: SdlcGraphState;
  memory = new MemorySaver();

  logs: LogEntry[] = [];
  artifacts: ArtifactFile[] = [];
  spans: TraceSpan[] = [];
  checkpoints: CheckpointRecord[] = [];

  nodeStatus: Record<string, NodeStatus> = {};
  edgeStatus: Record<string, EdgeStatus> = {};

  status: SimStatus = "idle";
  playing = false;
  speed: 1 | 2 = 1;
  pendingInterrupt: InterruptPayload | null = null;

  aiSettings: AiSettingsType = { ...DEFAULT_AI_SETTINGS };
  config = { selfHeal: true, liveAi: false };

  version = 0;

  private stepCounter = 0;
  private logSeq = 0;
  private spanSeq = 0;
  private epoch = 0;
  private loopActive = false;
  private stepMode = false;
  private stepBudget: number | null = null;
  private resumeValue: unknown;
  private resumeArmed = false;

  private parentGraph!: CompiledStateGraph<SdlcGraphState>;
  private codingGraph!: CompiledStateGraph<SdlcGraphState>;
  private ctx!: NodeCtx;
  private ctxConfig!: { selfHeal: boolean; liveAi: boolean };

  private spanStack: string[] = [];
  private spanByKey = new Map<string, string>();
  private spanAccum = new Map<string, number>();
  private nodeHist: HistNode[] = [];
  private edgeHist: HistEdge[] = [];
  private lastEdge: string | null = null;

  private listeners = new Set<() => void>();

  constructor(preset: ScenarioPreset) {
    const self = this;
    this.ctxConfig = {
      get selfHeal() {
        return self.config.selfHeal;
      },
      get liveAi() {
        return self.config.liveAi;
      },
    };
    this.preset = preset;
    this.threadId = `thread-${hashHex(preset.id + Date.now().toString(36))}`;
    this.runId = `run-${hashHex(this.threadId + preset.branch).slice(0, 10)}`;
    this.state = createInitialState(preset, this.threadId, this.runId);
    this.initGraphs();
    this.ctx = this.makeCtx();
    this.pushInitialLogs();
  }

  /* ---------------------------------------------------------------- */
  /* subscription                                                      */
  /* ---------------------------------------------------------------- */

  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  getVersion = (): number => this.version;

  private bump(): void {
    this.version += 1;
    this.listeners.forEach((l) => l());
  }

  /* ---------------------------------------------------------------- */
  /* graph construction                                                */
  /* ---------------------------------------------------------------- */

  private initGraphs(): void {
    const bundle = buildGraphs(this.preset);
    this.codingGraph = bundle.coding.compile({
      threadId: () => this.threadId,
      onCheckpoint: (cp) => this.onCheckpoint(cp),
      onNodeStatus: (id, s) => this.onNodeStatus(id, s),
      onInterrupt: (_id, payload) => {
        this.pendingInterrupt = payload;
      },
      onTransition: (from, to) => this.onTransition(from, to),
    });
    bundle.attach(this.codingGraph);
    this.parentGraph = bundle.parent.compile({
      threadId: () => this.threadId,
      onCheckpoint: (cp) => this.onCheckpoint(cp),
      onNodeStatus: (id, s) => this.onNodeStatus(id, s),
      onInterrupt: (_id, payload) => {
        this.pendingInterrupt = payload;
      },
      onTransition: (from, to) => this.onTransition(from, to),
    });
  }

  private onCheckpoint(cp: CheckpointRecord): void {
    cp.step = ++this.stepCounter;
    cp.parentCurrent = this.parentGraph.current;
    cp.subCurrent = this.codingGraph.current;
    this.checkpoints.push(cp);
    this.memory.put(cp);
  }

  private onNodeStatus(id: string, s: NodeStatus): void {
    this.nodeStatus[id] = s;
    this.nodeHist.push({ node: id, status: s, step: this.stepCounter + 1 });
    if (s === "done" && this.lastEdge) {
      this.setEdgeStatus(this.lastEdge, "done");
      this.lastEdge = null;
    }
    this.bump();
  }

  private onTransition(from: string, to: string): void {
    const match = GRAPH_EDGES.find((e) => e.source === from && e.target === to);
    if (match) {
      this.setEdgeStatus(match.id, "active");
      this.lastEdge = match.id;
    }
    for (const e of GRAPH_EDGES) {
      if (e.source === from && e.id !== match?.id && this.edgeStatus[e.id] === "idle") {
        this.setEdgeStatus(e.id, "skipped");
      }
    }
    if (from === "triage" && to === CLUSTER_ID) {
      for (const n of ["gate1", "archReview", "gate2", "commitAdr"]) {
        this.setNodeStatusExternal(n, "skipped");
      }
      for (const e of GRAPH_EDGES) {
        if (["gate1", "archReview", "gate2", "commitAdr"].includes(e.source) && this.edgeStatus[e.id] === "idle") {
          this.setEdgeStatus(e.id, "skipped");
        }
      }
    }
    this.bump();
  }

  private setEdgeStatus(id: string, s: EdgeStatus): void {
    this.edgeStatus[id] = s;
    this.edgeHist.push({ edge: id, status: s, step: this.stepCounter + 1 });
  }

  private setNodeStatusExternal(id: string, s: NodeStatus): void {
    this.onNodeStatus(id, s);
  }

  private setEdgeStatusExternal(id: string, s: EdgeStatus): void {
    this.setEdgeStatus(id, s);
    this.bump();
  }

  /* ---------------------------------------------------------------- */
  /* NodeCtx implementation                                            */
  /* ---------------------------------------------------------------- */

  private makeCtx(): NodeCtx {
    const self = this;
    return {
      threadId: this.threadId,
      step: () => this.stepCounter + 1,
      sleep: (ms) => this.sleep(ms),
      log: (entry) => this.pushLog(entry),
      artifact: (file) => this.pushArtifact(file),
      status: (id, s) => this.setNodeStatusExternal(id, s),
      edge: (id, s) => this.setEdgeStatusExternal(id, s),
      interrupt: (payload) => this.doInterrupt(payload),
      span: (meta, fn, key) => this.span(meta, fn, key),
      ai: (prompt, opts) => this.ai(prompt, opts),
      setResume: (value) => {
        self.resumeValue = value;
        self.resumeArmed = true;
      },
      config: this.ctxConfig,
      budget: {
        has: () => this.stepBudget === null || this.stepBudget > 0,
        consume: () => {
          if (this.stepBudget !== null) this.stepBudget -= 1;
        },
      },
    };
  }

  private async sleep(ms: number): Promise<void> {
    const epoch = this.epoch;
    const total = ms / this.speed;
    let elapsed = 0;
    while (elapsed < total) {
      if (epoch !== this.epoch) throw new RunAborted();
      if (!this.playing) {
        await delay(60);
        continue;
      }
      const slice = Math.min(50, total - elapsed);
      await delay(slice);
      elapsed += slice;
    }
    if (epoch !== this.epoch) throw new RunAborted();
  }

  private async doInterrupt(payload: InterruptPayload): Promise<unknown> {
    if (this.resumeArmed) {
      this.resumeArmed = false;
      const v = this.resumeValue;
      this.resumeValue = undefined;
      return v;
    }
    throw new InterruptSignal(payload);
  }

  private pushLog(entry: Omit<LogEntry, "id" | "ts" | "step">): void {
    this.logs.push({
      ...entry,
      id: `log-${++this.logSeq}`,
      ts: Date.now(),
      step: this.stepCounter + 1,
    });
    if (this.logs.length > 700) this.logs.splice(0, this.logs.length - 700);
    this.bump();
  }

  private pushArtifact(file: Omit<ArtifactFile, "step" | "updatedAt"> & { updatedAt?: number }): void {
    const record: ArtifactFile = {
      ...file,
      step: this.stepCounter + 1,
      updatedAt: file.updatedAt ?? Date.now(),
    };
    const existing = this.artifacts.find((a) => a.path === record.path);
    if (existing) Object.assign(existing, record);
    else this.artifacts.push(record);
    this.bump();
  }

  private async span<T>(meta: SpanMeta, fn: () => Promise<T>, key?: string): Promise<T> {
    let span: TraceSpan | undefined;
    if (key) {
      const existingId = this.spanByKey.get(key);
      if (existingId) {
        const existing = this.spans.find((s) => s.id === existingId);
        if (existing && existing.status === "running") span = existing;
      }
    }
    const parent = this.spanStack[this.spanStack.length - 1] ?? null;
    if (!span) {
      span = {
        id: `span-${++this.spanSeq}`,
        parentId: parent,
        name: meta.name,
        layer: meta.layer,
        node: meta.node,
        subgraph: meta.subgraph,
        status: "running",
        step: this.stepCounter + 1,
        startedAt: Date.now(),
        durationMs: 0,
        tokens: pseudoTokens(meta.name, this.stepCounter),
        attributes: { ...(meta.attributes ?? {}) },
      };
      this.spans.push(span);
      if (key) this.spanByKey.set(key, span.id);
    }
    const spanRef = span;
    this.spanStack.push(spanRef.id);
    const t0 = performance.now();
    const seg = () => Math.round(performance.now() - t0);
    try {
      const result = await fn();
      spanRef.status = "success";
      spanRef.durationMs = (this.spanAccum.get(spanRef.id) ?? 0) + seg();
      this.spanAccum.delete(spanRef.id);
      return result;
    } catch (err) {
      if (err instanceof HaltSignal) {
        this.spanAccum.set(spanRef.id, (this.spanAccum.get(spanRef.id) ?? 0) + seg());
        throw err;
      }
      spanRef.status = err instanceof InterruptSignal ? "interrupted" : "error";
      spanRef.durationMs = (this.spanAccum.get(spanRef.id) ?? 0) + seg();
      this.spanAccum.delete(spanRef.id);
      throw err;
    } finally {
      this.spanStack.pop();
      this.bump();
    }
  }

  private async ai(
    prompt: string,
    opts?: { system?: string; purpose: string; fallback: string },
  ): Promise<string> {
    const settings = this.aiSettings;
    const epoch = this.epoch;
    try {
      const text = await callModel(settings, opts?.system ?? "You are a helpful assistant.", prompt);
      if (epoch !== this.epoch) throw new RunAborted();
      this.pushLog({
        level: "success",
        node: "ai-bridge",
        layer: "langsmith",
        message: `live ${settings.provider} call ok (${settings.model}) → ${text.replace(/\s+/g, " ").slice(0, 140)}`,
      });
      return text;
    } catch (err) {
      if (err instanceof RunAborted || epoch !== this.epoch) throw new RunAborted();
      this.pushLog({
        level: "warn",
        node: "ai-bridge",
        layer: "langsmith",
        message: `live endpoint failed (${(err as Error).message}) → falling back to deterministic simulation`,
      });
      return opts?.fallback ?? "";
    }
  }

  /* ---------------------------------------------------------------- */
  /* playback                                                          */
  /* ---------------------------------------------------------------- */

  private async pump(): Promise<void> {
    if (this.loopActive) return;
    this.loopActive = true;
    try {
      for (;;) {
        if (!this.playing || this.status === "waiting_human" || this.status === "done") break;
        this.status = "running";
        let res: { state: SdlcGraphState; waiting: boolean; halted: boolean; interrupt?: InterruptPayload };
        try {
          res = await this.parentGraph.run(this.state, this.ctx);
        } catch (err) {
          if (err instanceof RunAborted) return;
          this.status = "idle";
          this.pushLog({
            level: "error",
            node: "engine",
            layer: "layer2",
            message: `graph execution error: ${(err as Error).message}`,
          });
          this.playing = false;
          this.bump();
          return;
        }
        this.state = res.state;

        if (res.waiting) {
          this.pendingInterrupt = res.interrupt ?? this.pendingInterrupt;
          this.status = "waiting_human";
          this.playing = false;
          this.bump();
          break;
        }
        if (res.halted) {
          this.status = "paused";
          this.playing = false;
          this.stepMode = false;
          this.stepBudget = null;
          this.bump();
          break;
        }
        if (this.parentGraph.current === "__end__") {
          this.status = "done";
          this.playing = false;
          this.bump();
          break;
        }
        break;
      }
    } finally {
      this.loopActive = false;
    }
  }

  play(): void {
    if (this.status === "waiting_human" || this.status === "done" || this.status === "running") return;
    this.playing = true;
    this.stepMode = false;
    this.stepBudget = null;
    this.status = "running";
    this.bump();
    void this.pump();
  }

  pause(): void {
    if (this.status === "waiting_human" || this.status === "done") return;
    this.playing = false;
    if (this.status === "running") this.status = "paused";
    this.bump();
  }

  step(): void {
    if (this.status === "waiting_human" || this.status === "done" || this.status === "running") return;
    this.stepMode = true;
    this.stepBudget = 1;
    this.playing = true;
    this.status = "running";
    this.bump();
    void this.pump();
  }

  resume(command: Command, notes: string): void {
    if (this.status !== "waiting_human" || !this.pendingInterrupt) return;
    const raw = command.resume;
    let value: unknown;
    if (raw && typeof raw === "object" && !Array.isArray(raw)) {
      value = { ...(raw as Record<string, unknown>), notes };
    } else {
      value = { decision: String(raw ?? "ACK"), notes };
    }
    this.parentGraph.armResume(value);
    this.pendingInterrupt = null;
    this.playing = true;
    this.stepMode = false;
    this.stepBudget = null;
    this.status = "running";
    this.pushLog({
      level: "hitl",
      node: "engine",
      layer: "layer2",
      message: `Command({ resume: ${JSON.stringify(
        raw && typeof raw === "object" ? { ...(raw as Record<string, unknown>), notes: notes.slice(0, 60) + (notes.length > 60 ? "…" : "") } : raw,
      )} }) dispatched → thread ${this.threadId} resumed`,
    });
    this.bump();
    void this.pump();
  }

  setSpeed(speed: 1 | 2): void {
    this.speed = speed;
    this.bump();
  }

  setSelfHeal(enabled: boolean): void {
    this.config.selfHeal = enabled;
    this.state.coding.selfHeal.enabled = enabled;
    this.pushLog({
      level: "system",
      node: "engine",
      layer: "layer3",
      message: `self-healing reflection loop ${enabled ? "ENABLED — first verifier pass will fail and heal" : "DISABLED — strict single-pass verification"}`,
    });
    this.bump();
  }

  setAiSettings(settings: AiSettingsType): void {
    this.aiSettings = settings;
    const live = settings.mode === "live" && settings.apiKey.trim().length > 0;
    this.config.liveAi = live;
    this.pushLog({
      level: "system",
      node: "engine",
      layer: "langsmith",
      message: live
        ? `AI bridge → LIVE ${settings.provider} · ${settings.endpoint} · model=${settings.model}`
        : "AI bridge → deterministic simulation mode (zero configuration)",
    });
    this.bump();
  }

  reset(): void {
    this.epoch += 1;
    this.preset = this.preset;
    this.threadId = `thread-${hashHex(this.preset.id + Date.now().toString(36))}`;
    this.runId = `run-${hashHex(this.threadId + this.preset.branch).slice(0, 10)}`;
    this.state = createInitialState(this.preset, this.threadId, this.runId);
    this.memory.clear(this.threadId);
    this.logs = [];
    this.artifacts = [];
    this.spans = [];
    this.checkpoints = [];
    this.nodeStatus = initialNodeStatuses();
    this.edgeStatus = initialEdgeStatuses();
    this.nodeHist = [];
    this.edgeHist = [];
    this.lastEdge = null;
    this.stepCounter = 0;
    this.logSeq = 0;
    this.spanSeq = 0;
    this.spanStack = [];
    this.spanByKey.clear();
    this.spanAccum.clear();
    this.status = "idle";
    this.playing = false;
    this.stepMode = false;
    this.stepBudget = null;
    this.pendingInterrupt = null;
    this.resumeValue = undefined;
    this.resumeArmed = false;
    this.loopActive = false;
    this.initGraphs();
    this.ctx = this.makeCtx();
    this.pushInitialLogs();
    this.bump();
  }

  /* ---------------------------------------------------------------- */
  /* time-travel                                                       */
  /* ---------------------------------------------------------------- */

  rewindTo(cp: CheckpointRecord): void {
    if (cp.threadId !== this.threadId) return;
    this.epoch += 1;
    this.playing = false;
    this.stepMode = false;
    this.stepBudget = null;
    this.resumeValue = undefined;
    this.resumeArmed = false;

    this.state = structuredClone(cp.state);

    if (cp.path === "root") {
      this.parentGraph.current = cp.nextCurrent;
      if (cp.subCurrent) this.codingGraph.current = cp.subCurrent;
      else this.codingGraph.reset();
    } else {
      this.codingGraph.current = cp.nextCurrent;
      this.parentGraph.current = cp.parentCurrent;
    }

    this.logs = this.logs.filter((l) => l.step <= cp.step);
    this.artifacts = this.artifacts.filter((a) => a.step <= cp.step);
    this.spans = this.spans.filter((s) => s.step <= cp.step);
    this.checkpoints = this.checkpoints.filter((c) => c.step <= cp.step);
    this.nodeHist = this.nodeHist.filter((h) => h.step <= cp.step);
    this.edgeHist = this.edgeHist.filter((h) => h.step <= cp.step);
    this.stepCounter = cp.step;

    this.memory.clear(this.threadId);
    this.checkpoints.forEach((c) => this.memory.put(c));

    this.spanByKey.clear();
    this.spanStack = [];
    this.spanAccum.clear();
    this.lastEdge = null;

    // recompute statuses from surviving history
    const nodes: Record<string, NodeStatus> = initialNodeStatuses();
    for (const h of this.nodeHist) nodes[h.node] = h.status;
    const edges: Record<string, EdgeStatus> = initialEdgeStatuses();
    for (const h of this.edgeHist) edges[h.edge] = h.status;
    this.nodeStatus = nodes;
    this.edgeStatus = edges;

    this.pendingInterrupt = cp.pendingInterrupt ?? null;
    this.status = cp.pendingInterrupt ? "waiting_human" : "paused";

    this.pushLog({
      level: "system",
      node: "engine",
      layer: "layer2",
      message: `⏱ time-travel → rewound to checkpoint #${cp.step} (${cp.path} · ${cp.nodeId} · ${cp.status}); telemetry truncated to step ${cp.step}`,
    });
    this.bump();
  }

  /* ---------------------------------------------------------------- */
  /* helpers                                                           */
  /* ---------------------------------------------------------------- */

  getTraceUrl(): string {
    return `https://smith.langchain.com/projects/sdlc-governance/threads/${this.threadId}/runs/${this.runId}`;
  }

  get spanTree(): TraceSpan[] {
    return this.spans;
  }

  private pushInitialLogs(): void {
    const live = this.config.liveAi;
    this.pushLog({
      level: "system",
      node: "engine",
      layer: "layer2",
      message: `LangChain SDLC Governance Simulator booted · scenario ${this.preset.code}: ${this.preset.name} [${this.preset.path}]`,
    });
    this.pushLog({
      level: "info",
      node: "engine",
      layer: "layer2",
      message: `StateGraph compiled — parent graph: 10 nodes · 6 conditional edges · embedded subgraph CodingAssistant: 6 nodes`,
    });
    this.pushLog({
      level: "info",
      node: "engine",
      layer: "langsmith",
      message: `MemorySaver thread_id=${this.threadId} · checkpointing on · time-travel armed · run=${this.runId}`,
    });
    this.pushLog({
      level: "system",
      node: "engine",
      layer: "layer3",
      message: live
        ? `AI bridge: LIVE mode — endpoint ${this.aiSettings.provider} @ ${this.aiSettings.endpoint} (${this.aiSettings.model})`
        : `AI bridge: deterministic simulation mode (configure a live endpoint in ⚙ AI Endpoint)`,
    });
    this.pushLog({
      level: "info",
      node: "engine",
      layer: "layer3",
      message: `self-healing reflection loop: ${this.config.selfHeal ? "ARMED (verifier pass #1 will fail → patch → pass #2)" : "disabled"}`,
    });
  }
}
