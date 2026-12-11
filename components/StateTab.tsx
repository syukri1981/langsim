"use client";

import { Clock, GitBranch, RotateCcw, X } from "lucide-react";
import type { Simulator } from "@/lib/engine/simulator";
import type { CheckpointRecord, SdlcGraphState } from "@/lib/types";
import JsonTree from "@/components/JsonTree";

interface Props {
  sim: Simulator;
  version: number;
  stateForDisplay: SdlcGraphState;
  viewingCheckpoint: CheckpointRecord | null;
  onViewCheckpoint: (cp: CheckpointRecord | null) => void;
  onRewind: (cp: CheckpointRecord) => void;
}

export default function StateTab({
  sim,
  version,
  stateForDisplay,
  viewingCheckpoint,
  onViewCheckpoint,
  onRewind,
}: Props) {
  void version;
  const s = stateForDisplay;
  const chips: { k: string; v: string; cls?: string }[] = [
    { k: "changeType", v: s.classifiedChangeType, cls: "text-blue-300" },
    { k: "riskTier", v: s.riskTier, cls: s.riskTier === "LOW" ? "text-emerald-300" : "text-amber-300" },
    { k: "triggers", v: `${s.triggerScore}/4` },
    { k: "fastTrack", v: String(s.fastTrackEligible), cls: s.fastTrackEligible ? "text-orange-300" : "text-slate-400" },
    { k: "phase", v: s.coding.phase, cls: "text-fuchsia-300" },
    { k: "rev#", v: String(s.gate2RevisionCount) },
    { k: "selfHeal", v: `${s.coding.selfHeal.attempt}/${s.coding.selfHeal.maxAttempts}` },
    { k: "escalated", v: String(s.scope.escalated), cls: s.scope.escalated ? "text-rose-300" : undefined },
  ];

  const checkpoints = [...sim.checkpoints].reverse();

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {viewingCheckpoint && (
        <div className="flex items-center gap-2 border-b border-sky-500/40 bg-sky-500/10 px-3 py-2 text-[11px]">
          <Clock size={12} className="text-sky-300" />
          <span className="text-sky-200">
            Viewing snapshot of checkpoint <b>#{viewingCheckpoint.step}</b> ·{" "}
            <span className="font-mono">{viewingCheckpoint.nodeId}</span>
          </span>
          <div className="flex-1" />
          <button
            onClick={() => onRewind(viewingCheckpoint)}
            className="flex items-center gap-1 rounded border border-sky-400/60 bg-sky-500/20 px-2 py-1 text-[10px] font-bold text-sky-100 hover:bg-sky-500/30"
          >
            <RotateCcw size={10} /> Rewind to here
          </button>
          <button
            onClick={() => onViewCheckpoint(null)}
            className="rounded border border-panel-border px-2 py-1 text-[10px] text-slate-300 hover:bg-panel-hover"
          >
            <X size={10} />
          </button>
        </div>
      )}

      {/* live summary chips */}
      <div className="flex flex-wrap gap-1 border-b border-panel-border px-3 py-2">
        {chips.map((c) => (
          <span key={c.k} className="badge border border-panel-border bg-panel-raised font-mono normal-case">
            <span className="text-slate-500">{c.k}</span>
            <span className={c.cls ?? "text-slate-200"}>{c.v}</span>
          </span>
        ))}
        <span className="badge border border-panel-border bg-panel-raised font-mono normal-case">
          <span className="text-slate-500">thread</span>
          <span className="text-slate-400">{s.threadId.slice(0, 14)}…</span>
        </span>
      </div>

      <div className="min-h-0 flex-[2] overflow-y-auto px-2 py-2">
        <div className="mb-1.5 px-1 text-[10px] font-bold uppercase tracking-widest text-slate-500">
          SdlcGraphState — live JSON tree
        </div>
        <JsonTree data={s as unknown as Record<string, unknown>} defaultOpenDepth={2} />
      </div>

      <div className="flex min-h-0 flex-1 flex-col border-t border-panel-border">
        <div className="flex items-center justify-between px-3 py-1.5">
          <span className="text-[10px] font-bold uppercase tracking-widest text-slate-500">
            MemorySaver · time-travel checkpoints
          </span>
          <span className="font-mono text-[10px] text-slate-600">{sim.checkpoints.length} saved</span>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-2">
          {checkpoints.length === 0 && (
            <p className="px-1 py-2 text-[11px] text-slate-600">No checkpoints yet — start the run.</p>
          )}
          {checkpoints.map((cp) => {
            const active = viewingCheckpoint?.step === cp.step;
            return (
              <div
                key={`${cp.path}-${cp.step}`}
                onClick={() => onViewCheckpoint(active ? null : cp)}
                className={`mb-1 flex cursor-pointer items-center gap-2 rounded-md border px-2 py-1.5 text-[10.5px] transition ${
                  active
                    ? "border-sky-500/60 bg-sky-500/10"
                    : "border-panel-border bg-panel-raised hover:border-slate-600 hover:bg-panel-hover"
                }`}
              >
                <span
                  className={`flex h-5 w-7 shrink-0 items-center justify-center rounded font-mono text-[9.5px] font-bold ${
                    cp.status === "interrupted"
                      ? "bg-orange-500/20 text-orange-300"
                      : "bg-slate-700/60 text-slate-300"
                  }`}
                >
                  {cp.step}
                </span>
                <GitBranch size={10} className="shrink-0 text-slate-600" />
                <span className="min-w-0 flex-1 truncate font-mono text-slate-300">
                  {cp.nodeId}
                  {cp.path !== "root" && <span className="text-fuchsia-400"> /coding</span>}
                </span>
                <span
                  className={`shrink-0 text-[9px] font-bold uppercase ${
                    cp.status === "interrupted" ? "text-orange-400" : "text-emerald-500/80"
                  }`}
                >
                  {cp.status === "interrupted" ? "⏸ interrupt" : "✓"}
                </span>
                <span className="shrink-0 font-mono text-[9px] text-slate-600">
                  {new Date(cp.ts).toLocaleTimeString(undefined, { hour12: false })}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
