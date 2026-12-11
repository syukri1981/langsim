/**
 * A faithful, self-contained client-side model of the @langchain/langgraph
 * execution primitives used by this simulator:
 *
 *   - StateGraph  : addNode / addEdge / addConditionalEdges / compile()
 *   - interrupt() : pauses the run, checkpoints state, bubbles to the UI
 *   - Command({ resume }) : feeds a human decision back into interrupt()
 *   - MemorySaver : per-thread checkpoint log enabling time-travel replay
 *
 * The engine is deterministic-first so the whole SDLC workflow runs offline;
 * an optional live LLM endpoint can augment node reasoning (see lib/engine/ai.ts).
 */

import type {
  CheckpointRecord,
  InterruptPayload,
  LogEntry,
  ArtifactFile,
  NodeStatus,
  EdgeStatus,
  TraceSpan,
} from "@/lib/types";
import { Command } from "@/lib/types";

export { Command };
export const END = "__end__";

/** Thrown by interrupt(); caught by the runner, which checkpoints and pauses. */
export class InterruptSignal extends Error {
  readonly payload: InterruptPayload;
  constructor(payload: InterruptPayload) {
    super("interrupt()");
    this.name = "InterruptSignal";
    this.payload = payload;
  }
}

/** Thrown when the single-step budget is exhausted mid-subgraph. */
export class HaltSignal extends Error {
  constructor() {
    super("halt");
    this.name = "HaltSignal";
  }
}

export interface SpanMeta {
  name: string;
  node: string;
  layer: TraceSpan["layer"];
  subgraph?: string;
  attributes?: Record<string, string | number | boolean>;
}

/** Everything a node function is allowed to touch. Implemented by Simulator. */
export interface NodeCtx {
  readonly threadId: string;
  /** current graph step (checkpoint counter) */
  step(): number;
  /** speed-aware, pause-aware sleep */
  sleep(ms: number): Promise<void>;
  log(entry: Omit<LogEntry, "id" | "ts" | "step">): void;
  artifact(file: Omit<ArtifactFile, "ts" | "step" | "updatedAt"> & { updatedAt?: number }): void;
  status(nodeId: string, status: NodeStatus): void;
  edge(edgeId: string, status: EdgeStatus): void;
  /** LangGraph interrupt(): throws on first hit, returns resume value after Command({resume}). */
  interrupt(payload: InterruptPayload): Promise<unknown>;
  /**
   * Nested LangSmith span — children automatically parent to the open span.
   * `key` makes the span re-entrant: a paused/resumed node continues its span,
   * while a halted (stepped) node keeps the span open until it completes.
   */
  span<T>(meta: SpanMeta, fn: () => Promise<T>, key?: string): Promise<T>;
  /** Optional live model call; falls back to the deterministic simulation. */
  ai(prompt: string, opts?: { system?: string; purpose: string; fallback: string }): Promise<string>;
  /** Inject the value from Command({ resume }) before re-entering a node. */
  setResume(value: unknown): void;
  /** Runtime knobs (self-healing loop toggle, speed, live mode …). */
  config: { selfHeal: boolean; liveAi: boolean };
  /** single-step budget shared by the parent graph and nested subgraphs */
  budget: { has(): boolean; consume(): void };
}

export type NodeFn<S> = (state: S, ctx: NodeCtx) => Promise<S | void>;

interface EdgeDef<S> {
  from: string;
  to: string;
  label?: string;
  kind: "plain" | "conditional";
  router?: (state: S) => string;
  labels?: Record<string, string>;
}

/**
 * StateGraph — node/edge registry that compiles into a runnable graph.
 * A single active pointer models the (mostly linear, occasionally looping)
 * governance workflow; conditional edges implement fast-track bypasses and
 * the dynamic ScopeGuard escalation back-edge.
 */
export class StateGraph<S extends object> {
  private nodes = new Map<string, NodeFn<S>>();
  private edges: EdgeDef<S>[] = [];
  private entryId: string | null = null;

  addNode(id: string, fn: NodeFn<S>, opts?: { entry?: boolean }): this {
    this.nodes.set(id, fn);
    if (opts?.entry || this.entryId === null) this.entryId = id;
    return this;
  }

  get entry(): string | null {
    return this.entryId;
  }

  fn(id: string): NodeFn<S> | undefined {
    return this.nodes.get(id);
  }

  addEdge(from: string, to: string, label?: string): this {
    this.edges.push({ from, to, label, kind: "plain" });
    return this;
  }

  addConditionalEdges(
    from: string,
    router: (state: S) => string,
    labels: Record<string, string> = {},
  ): this {
    this.edges.push({ from, to: "", label: "", kind: "conditional", router, labels });
    return this;
  }

  get nodeIds(): string[] {
    return [...this.nodes.keys()];
  }

  outgoing(from: string): EdgeDef<S>[] {
    return this.edges.filter((e) => e.from === from);
  }

  resolve(from: string, state: S): { to: string; edge: EdgeDef<S> | undefined } {
    const outs = this.outgoing(from);
    const plain = outs.find((e) => e.kind === "plain");
    if (outs.length === 0) return { to: END, edge: undefined };
    const cond = outs.find((e) => e.kind === "conditional");
    if (cond?.router) {
      const target = cond.router(state);
      return { to: target, edge: cond };
    }
    return { to: plain?.to ?? END, edge: plain };
  }

  compile(opts: CompileOpts<S>): CompiledStateGraph<S> {
    return new CompiledStateGraph<S>(this, opts);
  }
}

/**
 * MemorySaver — thread-scoped checkpoint log. Each completed node and each
 * interrupt() appends a snapshot; the UI renders these as the time-travel
 * history and can rewind the whole simulation to any point.
 */
export class MemorySaver {
  private threads = new Map<string, CheckpointRecord[]>();

  put(cp: CheckpointRecord): void {
    const list = this.threads.get(cp.threadId) ?? [];
    list.push(cp);
    this.threads.set(cp.threadId, list);
  }

  list(threadId: string): CheckpointRecord[] {
    return this.threads.get(threadId) ?? [];
  }

  clear(threadId: string): void {
    this.threads.delete(threadId);
  }

  all(): CheckpointRecord[] {
    return [...this.threads.values()].flat();
  }
}

interface CompileOpts<S> {
  threadId: () => string;
  onCheckpoint: (cp: CheckpointRecord) => void;
  onNodeStatus: (id: string, s: NodeStatus) => void;
  onInterrupt?: (nodeId: string, payload: InterruptPayload) => void;
  onTransition?: (from: string, to: string) => void;
}

/**
 * CompiledStateGraph — runs nodes sequentially, persists checkpoints through
 * MemorySaver and pauses (status "waiting") whenever a node raises
 * interrupt(). Re-invoking run() after Command({ resume }) re-enters the
 * exact node that paused, exactly like langgraph's checkpointer resume.
 */
export class CompiledStateGraph<S extends object> {
  current: string | null = null;
  private resumeValue: unknown;
  private resumeArmed = false;

  constructor(
    private readonly graph: StateGraph<S>,
    private readonly opts: CompileOpts<S>,
  ) {}

  reset(): void {
    this.current = null;
    this.resumeValue = undefined;
    this.resumeArmed = false;
  }

  /** Used when a nested run must rewind (ScopeGuard escalation re-entry). */
  rewindTo(nodeId: string): void {
    this.current = nodeId;
    this.resumeValue = undefined;
    this.resumeArmed = false;
  }

  armResume(value: unknown): void {
    this.resumeValue = value;
    this.resumeArmed = true;
  }

  private takeResume(): { armed: boolean; value: unknown } {
    if (this.resumeArmed) {
      this.resumeArmed = false;
      return { armed: true, value: this.resumeValue };
    }
    return { armed: false, value: undefined };
  }

  save(
    state: S,
    nodeId: string,
    status: CheckpointRecord["status"],
    path: string,
    subCurrent: string | null,
    pendingInterrupt?: InterruptPayload,
  ): CheckpointRecord {
    let nextCurrent: string | null = nodeId;
    if (status === "completed") {
      nextCurrent = this.graph.resolve(nodeId, state).to;
    }
    const cp: CheckpointRecord = {
      threadId: this.opts.threadId(),
      step: 0,
      path,
      nodeId,
      status,
      ts: Date.now(),
      state: structuredClone(state) as unknown as CheckpointRecord["state"],
      parentCurrent: this.current,
      subCurrent,
      nextCurrent,
      pendingInterrupt,
    };
    this.opts.onCheckpoint(cp);
    return cp;
  }

  /**
   * Drive the graph forward until it either finishes (status "done") or a
   * node calls interrupt() (status "waiting").
   */
  async run(
    state: S,
    ctx: NodeCtx,
    opts: { path?: string } = {},
  ): Promise<{
    state: S;
    waiting: boolean;
    halted: boolean;
    interrupt?: InterruptPayload;
  }> {
    const path = opts.path ?? "root";
    if (this.current === null) {
      this.current = this.graph.entry ?? END;
    }

    for (;;) {
      const nodeId = this.current;
      if (nodeId === END || nodeId === null) return { state, waiting: false, halted: false };
      if (!ctx.budget.has()) return { state, waiting: false, halted: true };

      const fn = this.graph.fn(nodeId);
      if (!fn) throw new Error(`StateGraph: unknown node "${nodeId}"`);

      this.opts.onNodeStatus(nodeId, "active");
      const { armed, value } = this.takeResume();
      if (armed) ctx.setResume(value);

      try {
        const out = await fn(state, ctx);
        if (out) state = out;
        ctx.budget.consume();
        this.opts.onNodeStatus(nodeId, "done");
        this.save(state, nodeId, "completed", path, null);
        const { to } = this.graph.resolve(nodeId, state);
        this.current = to;
        this.opts.onTransition?.(nodeId, to);
      } catch (err) {
        if (err instanceof InterruptSignal) {
          this.opts.onNodeStatus(nodeId, "waiting");
          this.save(state, nodeId, "interrupted", path, null, err.payload);
          this.opts.onInterrupt?.(nodeId, err.payload);
          return { state, waiting: true, halted: false, interrupt: err.payload };
        }
        if (err instanceof HaltSignal) {
          // mid-node halt (stepped subgraph): keep node active, no checkpoint
          return { state, waiting: false, halted: true };
        }
        this.opts.onNodeStatus(nodeId, "idle");
        throw err;
      }
    }
  }
}
