"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Activity, Filter, Terminal } from "lucide-react";
import type { Simulator } from "@/lib/engine/simulator";
import { LAYERS, type LayerId, type LogLevel } from "@/lib/types";

const LEVEL_STYLE: Record<LogLevel, { dot: string; text: string }> = {
  system: { dot: "bg-violet-400", text: "text-violet-200" },
  info: { dot: "bg-slate-500", text: "text-slate-300" },
  agent: { dot: "bg-fuchsia-400", text: "text-fuchsia-200" },
  tool: { dot: "bg-sky-400", text: "text-sky-100" },
  success: { dot: "bg-emerald-400", text: "text-emerald-200" },
  warn: { dot: "bg-amber-400", text: "text-amber-200" },
  error: { dot: "bg-rose-500", text: "text-rose-200" },
  hitl: { dot: "bg-orange-500", text: "text-orange-200 font-semibold" },
};

type FilterKey = "all" | "hitl" | "errors";

interface Props {
  sim: Simulator;
  version: number;
}

export default function ExecutionStream({ sim, version }: Props) {
  void version;
  const [filter, setFilter] = useState<FilterKey>("all");
  const bottomRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [autoScroll, setAutoScroll] = useState(true);

  const logs = useMemo(() => {
    if (filter === "hitl") return sim.logs.filter((l) => l.level === "hitl");
    if (filter === "errors") return sim.logs.filter((l) => l.level === "error" || l.level === "warn");
    return sim.logs;
  }, [sim.logs, filter, version]);

  useEffect(() => {
    if (!autoScroll) return;
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [logs.length, autoScroll]);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 48;
    setAutoScroll(atBottom);
  };

  const activeNode = Object.entries(sim.nodeStatus).find(([, s]) => s === "active")?.[0];
  const waitingNode = Object.entries(sim.nodeStatus).find(([, s]) => s === "waiting")?.[0];

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center gap-2 border-b border-panel-border px-3 py-2">
        <Terminal size={13} className="text-emerald-400" />
        <h2 className="text-[11px] font-bold uppercase tracking-widest text-slate-400">
          Live Execution Stream
        </h2>
        <span className="font-mono text-[10px] text-slate-600">
          {sim.logs.length} events · step {sim.checkpoints.length ? sim.checkpoints[sim.checkpoints.length - 1].step : 0}
        </span>

        <div className="mx-2 flex items-center gap-1 rounded-md border border-panel-border bg-panel-raised p-0.5">
          <Filter size={10} className="ml-1.5 text-slate-600" />
          {(
            [
              ["all", "All"],
              ["hitl", "HITL"],
              ["errors", "Warn/Err"],
            ] as [FilterKey, string][]
          ).map(([k, label]) => (
            <button
              key={k}
              onClick={() => setFilter(k)}
              className={`rounded px-2 py-0.5 text-[10px] font-semibold transition ${
                filter === k ? "bg-slate-700/80 text-white" : "text-slate-500 hover:text-slate-300"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex-1" />

        {waitingNode ? (
          <span className="badge animate-pulse-ring border border-orange-500/70 bg-orange-500/10 text-orange-300">
            ⏸ {waitingNode} awaiting Command({"{ resume }"})
          </span>
        ) : activeNode ? (
          <span className="badge border border-cyan-500/50 bg-cyan-500/10 text-cyan-300">
            <Activity size={10} /> {activeNode}
          </span>
        ) : (
          <span className="badge border border-panel-border text-slate-500">
            {sim.status === "done" ? "run complete" : "engine idle"}
          </span>
        )}
      </div>

      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="min-h-0 flex-1 overflow-y-auto px-3 py-2 font-mono text-[11.5px] leading-[1.55]"
      >
        {logs.map((l) => {
          const st = LEVEL_STYLE[l.level];
          const layer = LAYERS[l.layer as LayerId];
          const t = new Date(l.ts);
          const stamp = `${String(t.getHours()).padStart(2, "0")}:${String(t.getMinutes()).padStart(2, "0")}:${String(t.getSeconds()).padStart(2, "0")}.${String(t.getMilliseconds()).padStart(3, "0")}`;
          return (
            <div
              key={l.id}
              className={`group flex gap-2 rounded px-1.5 py-[3px] transition hover:bg-white/[0.03] ${
                l.level === "hitl" ? "bg-orange-500/[0.06]" : ""
              }`}
            >
              <span className="shrink-0 select-none text-[10px] text-slate-700">{stamp}</span>
              <span className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${st.dot}`} />
              <span className="shrink-0 select-none text-[9px] uppercase tracking-wider text-slate-600 w-[86px] truncate">
                {l.node}
                {l.subgraph ? " ·sg" : ""}
              </span>
              <span className={`shrink-0 select-none text-[9px] font-bold ${layer.text} w-6`}>
                {layer.short}
              </span>
              <span className={`min-w-0 whitespace-pre-wrap break-words ${st.text}`}>{l.message}</span>
            </div>
          );
        })}
        {!autoScroll && (
          <button
            onClick={() => {
              setAutoScroll(true);
              bottomRef.current?.scrollIntoView({ behavior: "smooth" });
            }}
            className="sticky bottom-1 left-1/2 -translate-x-1/2 rounded-full border border-orange-500/60 bg-orange-500/20 px-3 py-1 text-[10px] font-bold text-orange-200 backdrop-blur"
          >
            ↓ jump to latest
          </button>
        )}
        <div ref={bottomRef} />
      </div>
    </div>
  );
}
