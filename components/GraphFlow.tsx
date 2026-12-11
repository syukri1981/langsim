"use client";

import { memo, useMemo, useState, type CSSProperties } from "react";
import {
  Background,
  BackgroundVariant,
  Controls,
  Handle,
  MiniMap,
  Position,
  ReactFlow,
  type Edge,
  type EdgeProps,
  type Node,
  type NodeProps,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import {
  Bot,
  CheckCircle2,
  Circle,
  GitCommitHorizontal,
  GitPullRequest,
  Network,
  Package,
  Radar,
  Rocket,
  ScanSearch,
  Search,
  ShieldCheck,
  SquareTerminal,
  TestTube2,
  UserCheck,
  XCircle,
} from "lucide-react";
import type { Simulator } from "@/lib/engine/simulator";
import {
  GRAPH_EDGES,
  GRAPH_NODES,
  type GraphNodeMeta,
  type NodeKind,
} from "@/lib/graph/definition";
import { LAYERS, type EdgeStatus, type LayerId, type NodeStatus } from "@/lib/types";

export interface SdlcNodeData extends Record<string, unknown> {
  meta: GraphNodeMeta;
  status: NodeStatus;
  selected?: boolean;
}

const ICONS = {
  scan: ScanSearch,
  "user-check": UserCheck,
  network: Network,
  "shield-check": ShieldCheck,
  "git-commit": GitCommitHorizontal,
  bot: Bot,
  search: Search,
  code: GitPullRequest,
  terminal: SquareTerminal,
  test: TestTube2,
  radar: Radar,
  "git-pull": GitPullRequest,
  package: Package,
  "check-circle": CheckCircle2,
  rocket: Rocket,
} as const;

const STATUS_RING: Record<NodeStatus, string> = {
  idle: "border-slate-700/80 bg-slate-900/60",
  active: "border-cyan-400/90 bg-cyan-500/10 shadow-[0_0_0_3px_rgba(34,211,238,0.12)]",
  done: "border-emerald-500/60 bg-emerald-500/[0.07]",
  waiting: "border-orange-500 bg-orange-500/10 animate-pulse-ring",
  skipped: "border-dashed border-slate-700/60 bg-slate-900/30 opacity-45",
};

const STATUS_TEXT: Record<NodeStatus, string> = {
  idle: "text-slate-400",
  active: "text-cyan-100",
  done: "text-slate-200",
  waiting: "text-orange-100",
  skipped: "text-slate-500 line-through decoration-slate-600",
};

const KIND_ACCENT: Record<NodeKind, string> = {
  agent: "from-blue-500/20 to-transparent",
  gate: "from-amber-500/25 to-transparent",
  subgraph: "from-fuchsia-500/20 to-transparent",
  cluster: "from-violet-500/10 to-transparent",
  router: "from-emerald-500/20 to-transparent",
  terminal: "from-sky-500/20 to-transparent",
};

function StatusGlyph({ status }: { status: NodeStatus }) {
  if (status === "done") return <CheckCircle2 size={12} className="text-emerald-400" />;
  if (status === "active")
    return <span className="h-2 w-2 animate-blink rounded-full bg-cyan-300" />;
  if (status === "waiting")
    return <span className="h-2 w-2 animate-blink rounded-full bg-orange-400" />;
  if (status === "skipped") return <XCircle size={12} className="text-slate-600" />;
  return <Circle size={11} className="text-slate-600" />;
}

const SdlcNode = memo(function SdlcNode({ data }: NodeProps) {
  const { meta, status } = data as SdlcNodeData;
  const Icon = ICONS[meta.icon];
  const layer = LAYERS[meta.layer as LayerId];
  const isGate = meta.kind === "gate";
  const isCluster = meta.kind === "cluster";

  return (
    <div
      className={`relative rounded-lg border ${STATUS_RING[status]} backdrop-blur-sm ${
        isCluster ? "h-full w-full border-dashed !bg-transparent" : ""
      }`}
      style={isCluster ? { minWidth: meta.width } : { width: meta.width }}
    >
      {isCluster ? (
        <div className="absolute -top-3 left-3 flex items-center gap-1.5 rounded-full border border-violet-500/40 bg-[#0d1117] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-violet-300">
          <Bot size={11} /> {meta.label}
          <span className="font-normal normal-case text-violet-400/70">nested subgraph</span>
        </div>
      ) : (
        <div className={`flex gap-2.5 rounded-lg bg-gradient-to-r ${KIND_ACCENT[meta.kind]}`}>
          <div
            className={`flex w-9 shrink-0 items-center justify-center rounded-l-lg ${
              isGate ? "bg-amber-500/10 text-amber-300" : "bg-white/[0.03] text-slate-300"
            }`}
          >
            <Icon size={15} />
          </div>
          <div className="min-w-0 flex-1 py-1.5 pr-2">
            <div className="flex items-center gap-1.5">
              <span className={`truncate text-[11.5px] font-bold ${STATUS_TEXT[status]}`}>
                {meta.label}
              </span>
              <span className="ml-auto flex items-center gap-1">
                <StatusGlyph status={status} />
              </span>
            </div>
            <div className="mt-0.5 flex items-center gap-1.5">
              <span className={`badge border ${layer.border} ${layer.bg} ${layer.text}`}>
                {layer.short}
              </span>
              <span className="truncate text-[9.5px] text-slate-500">{meta.sublabel}</span>
            </div>
          </div>
        </div>
      )}

      {isCluster && (
        <div className="pointer-events-none absolute inset-0 flex flex-col">
          <div className="h-px w-full bg-gradient-to-r from-transparent via-violet-500/40 to-transparent" />
        </div>
      )}

      {status === "waiting" && (
        <div className="absolute -right-2.5 -top-2.5 flex items-center gap-1 rounded-full border border-orange-400 bg-orange-500 px-2 py-0.5 text-[9px] font-black uppercase tracking-wider text-black shadow-lg shadow-orange-500/30">
          interrupt()
        </div>
      )}

      <Handle type="target" position={Position.Top} className="!bg-slate-500" />
      <Handle type="source" position={Position.Bottom} className="!bg-slate-500" />
    </div>
  );
});

function edgeStyle(status: EdgeStatus, kind: string): CSSProperties {
  const base: CSSProperties = { strokeWidth: 1.8 };
  if (status === "active") return { ...base, stroke: "#f97316" };
  if (status === "done") return { ...base, stroke: "#34d399" };
  if (status === "skipped")
    return { ...base, stroke: "#39434f", strokeDasharray: "5 5", opacity: 0.55 };
  return {
    ...base,
    stroke: kind === "normal" ? "#39434f" : "#4b5563",
    strokeDasharray: kind === "normal" ? undefined : "5 5",
    opacity: 0.75,
  };
}

const SdlcEdge = memo(function SdlcEdge(props: EdgeProps) {
  const status = (props.data?.status as EdgeStatus) ?? "idle";
  const kind = (props.data?.kind as string) ?? "normal";
  const style = edgeStyle(status, kind);
  const label = props.label as string | undefined;
  const showLabel = Boolean(label) && (status !== "idle" || kind !== "normal");

  return (
    <>
      <path
        id={props.id}
        className="react-flow__edge-path"
        style={style}
        markerEnd={props.markerEnd}
      />
      {showLabel && (
        <g transform={`translate(${(props.sourceX + props.targetX) / 2}, ${(props.sourceY + props.targetY) / 2})`}>
          <rect
            x={-label!.length * 2.9 - 6}
            y={-8}
            width={label!.length * 5.8 + 12}
            height={15}
            rx={7}
            fill="#0d1117"
            stroke={style.stroke}
            strokeWidth={0.8}
            opacity={0.95}
          />
          <text
            textAnchor="middle"
            y={3}
            style={{ fontSize: 8.5, fill: style.stroke, fontWeight: 600 }}
          >
            {label}
          </text>
        </g>
      )}
    </>
  );
});

const nodeTypes = { sdlc: SdlcNode, cluster: SdlcNode };
const edgeTypes = { sdlc: SdlcEdge };

interface Props {
  sim: Simulator;
  version: number;
  selectedNodeId: string | null;
  onSelectNode: (id: string | null) => void;
}

export default function GraphFlow({ sim, version, selectedNodeId, onSelectNode }: Props) {
  void version;
  const [legendOpen, setLegendOpen] = useState(false);

  const { nodes, edges } = useMemo(() => {
    const nodes: Node[] = GRAPH_NODES.map((meta) => {
      const status = sim.nodeStatus[meta.id] ?? "idle";
      const isCluster = meta.kind === "cluster";
      const node: Node = {
        id: meta.id,
        type: isCluster ? "cluster" : "sdlc",
        position: meta.pos,
        data: { meta, status } satisfies SdlcNodeData,
        draggable: false,
        selectable: true,
        zIndex: isCluster ? 0 : 1,
        ...(isCluster
          ? { style: { width: meta.width, height: 760, pointerEvents: "none" } }
          : meta.parentId
            ? { parentId: meta.parentId, extent: "parent" as const }
            : {}),
      };
      return node;
    });

    const edges: Edge[] = GRAPH_EDGES.map((e) => ({
      id: e.id,
      source: e.source,
      target: e.target,
      type: "sdlc",
      data: { status: sim.edgeStatus[e.id] ?? "idle", kind: e.kind },
      animated: (sim.edgeStatus[e.id] ?? "idle") === "active",
      markerEnd: { type: "arrowclosed" as const, color: "#64748b" },
      label: e.label,
      zIndex: 2,
    }));

    return { nodes, edges };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sim, version, sim.nodeStatus, sim.edgeStatus]);

  const done = Object.values(sim.nodeStatus).filter((s) => s === "done").length;
  const skipped = Object.values(sim.nodeStatus).filter((s) => s === "skipped").length;

  return (
    <div className="relative h-full">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onNodeClick={(_, n) => onSelectNode(n.id)}
        onPaneClick={() => onSelectNode(null)}
        fitView
        fitViewOptions={{ padding: 0.12, maxZoom: 1 }}
        minZoom={0.12}
        maxZoom={1.4}
        nodesDraggable={false}
        nodesConnectable={false}
        proOptions={{ hideAttribution: true }}
        colorMode="dark"
      >
        <Background variant={BackgroundVariant.Dots} gap={22} size={1} color="#1a212b" />
        <Controls showInteractive={false} position="bottom-right" />
        <MiniMap
          pannable
          zoomable
          position="bottom-left"
          className="!bottom-2 !left-2 !h-24 !w-32 !bg-panel-raised"
          maskColor="rgba(8,9,12,0.75)"
          nodeColor={(n) => {
            const s = (n.data as SdlcNodeData)?.status;
            if (s === "active") return "#22d3ee";
            if (s === "done") return "#34d399";
            if (s === "waiting") return "#f97316";
            if (s === "skipped") return "#313a45";
            return "#475569";
          }}
        />
      </ReactFlow>

      {/* top stats */}
      <div className="pointer-events-none absolute left-3 top-2 flex items-center gap-2 text-[10px]">
        <span className="rounded border border-panel-border bg-panel/90 px-1.5 py-0.5 font-mono text-slate-400">
          {done}/{GRAPH_NODES.length} nodes
        </span>
        <span className="rounded border border-panel-border bg-panel/90 px-1.5 py-0.5 font-mono text-slate-500">
          {skipped} skipped
        </span>
        <span className="rounded border border-panel-border bg-panel/90 px-1.5 py-0.5 font-mono text-emerald-400/80">
          {done}✓
        </span>
      </div>

      {/* legend */}
      <div className="absolute bottom-2 left-1/2 z-10 w-[300px] -translate-x-1/2">
        <button
          onClick={() => setLegendOpen((v) => !v)}
          className="flex w-full items-center justify-between rounded-t-md border border-b-0 border-panel-border bg-panel-raised/95 px-3 py-1.5 text-[10px] font-bold uppercase tracking-widest text-slate-400 backdrop-blur transition hover:text-slate-200"
        >
          Stack Architecture Legend
          <span className="text-orange-400">{legendOpen ? "▾" : "▴"}</span>
        </button>
        {legendOpen && (
          <div className="max-h-56 overflow-y-auto rounded-b-md border border-panel-border bg-panel-raised/95 p-2.5 backdrop-blur">
            {(Object.keys(LAYERS) as LayerId[]).map((k) => {
              const l = LAYERS[k];
              return (
                <div key={k} className="mb-2 last:mb-0">
                  <div className="flex items-center gap-1.5">
                    <span className={`h-2 w-2 rounded-full ${l.dot}`} />
                    <span className={`text-[10.5px] font-bold ${l.text}`}>{l.label}</span>
                    <span className="font-mono text-[9px] text-slate-600">{l.pkg}</span>
                  </div>
                  <p className="mt-0.5 pl-3.5 text-[10px] leading-snug text-slate-500">
                    {l.description}
                  </p>
                </div>
              );
            })}
            <div className="mt-2 border-t border-panel-border pt-2 text-[10px] text-slate-500">
              <span className="text-orange-400">■</span> orange pulse = interrupt() paused ·{" "}
              <span className="text-emerald-400">■</span> green edge = traversed ·{" "}
              <span className="text-slate-500">▨</span> dashed = skipped fast-track
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
