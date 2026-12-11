"use client";

import { useMemo, useState } from "react";
import { Check, ChevronDown, ChevronRight, Copy, ExternalLink, Link2 } from "lucide-react";
import type { Simulator } from "@/lib/engine/simulator";
import { LAYERS, type LayerId, type TraceSpan } from "@/lib/types";

interface Props {
  sim: Simulator;
  version: number;
}

const STATUS_DOT: Record<TraceSpan["status"], string> = {
  running: "bg-cyan-400 animate-blink",
  success: "bg-emerald-400",
  error: "bg-rose-500",
  interrupted: "bg-orange-500",
};

function SpanNode({
  span,
  childrenMap,
  depth,
}: {
  span: TraceSpan;
  childrenMap: Map<string | null, TraceSpan[]>;
  depth: number;
}) {
  const [open, setOpen] = useState(true);
  const kids = childrenMap.get(span.id) ?? [];
  const layer = LAYERS[span.layer as LayerId];

  return (
    <div>
      <div
        className="group flex cursor-pointer items-start gap-1.5 rounded px-1.5 py-1 transition hover:bg-white/[0.04]"
        style={{ paddingLeft: depth * 14 + 6 }}
        onClick={() => setOpen((v) => !v)}
      >
        <span className="mt-[3px] shrink-0">
          {kids.length > 0 ? (
            open ? (
              <ChevronDown size={10} className="text-slate-600" />
            ) : (
              <ChevronRight size={10} className="text-slate-600" />
            )
          ) : (
            <span className="inline-block h-1.5 w-1.5 rounded-full bg-slate-700" />
          )}
        </span>
        <span className={`mt-1 h-1.5 w-1.5 shrink-0 rounded-full ${STATUS_DOT[span.status]}`} />
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5">
            <span className="truncate font-mono text-[10.5px] text-slate-200">{span.name}</span>
            <span className={`badge border ${layer.border} ${layer.bg} ${layer.text}`}>{layer.short}</span>
            {span.subgraph && (
              <span className="badge border border-fuchsia-500/40 bg-fuchsia-500/10 text-fuchsia-300">
                subgraph
              </span>
            )}
          </span>
          <span className="mt-0.5 flex items-center gap-2 font-mono text-[9px] text-slate-600">
            <span className="text-sky-400/80">{span.durationMs}ms</span>
            <span>↓{span.tokens.input} ↑{span.tokens.output} tok</span>
            <span className="text-slate-700">{span.id}</span>
          </span>
        </span>
      </div>
      {open && kids.length > 0 && (
        <div className="border-l border-slate-800/70" style={{ marginLeft: depth * 14 + 12 }}>
          {kids.map((k) => (
            <SpanNode key={k.id} span={k} childrenMap={childrenMap} depth={0} />
          ))}
        </div>
      )}
      {open && Object.keys(span.attributes).length > 0 && (
        <div
          className="mb-1 ml-4 rounded border border-panel-border bg-black/30 px-2 py-1 font-mono text-[9.5px] leading-relaxed text-slate-500"
          style={{ marginLeft: depth * 14 + 26 }}
        >
          {Object.entries(span.attributes).map(([k, v]) => (
            <div key={k}>
              <span className="text-violet-400">{k}</span> = {String(v)}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function TracesTab({ sim, version }: Props) {
  void version;
  const [copied, setCopied] = useState(false);
  const traceUrl = sim.getTraceUrl();

  const { roots, childrenMap, totals } = useMemo(() => {
    const childrenMap = new Map<string | null, TraceSpan[]>();
    for (const s of sim.spans) {
      const list = childrenMap.get(s.parentId) ?? [];
      list.push(s);
      childrenMap.set(s.parentId, list);
    }
    const roots = childrenMap.get(null) ?? [];
    const totals = sim.spans.reduce(
      (acc, s) => ({ input: acc.input + s.tokens.input, output: acc.output + s.tokens.output, ms: acc.ms + s.durationMs }),
      { input: 0, output: 0, ms: 0 },
    );
    return { roots, childrenMap, totals };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sim.spans, version]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(traceUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      /* clipboard unavailable */
    }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="border-b border-panel-border px-3 py-2">
        <div className="flex items-center gap-1.5">
          <Link2 size={12} className="text-cyan-400" />
          <span className="text-[10px] font-bold uppercase tracking-widest text-slate-500">
            LangSmith trace tree
          </span>
          <div className="flex-1" />
          <button
            onClick={copy}
            className="flex items-center gap-1 rounded border border-panel-border px-1.5 py-0.5 text-[9.5px] text-slate-400 hover:bg-panel-hover"
          >
            {copied ? <Check size={9} className="text-emerald-400" /> : <Copy size={9} />}
            {copied ? "copied" : "copy url"}
          </button>
          <a
            href={traceUrl}
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-1 rounded border border-panel-border px-1.5 py-0.5 text-[9.5px] text-slate-400 hover:bg-panel-hover"
          >
            <ExternalLink size={9} /> open
          </a>
        </div>
        <p className="mt-1 truncate font-mono text-[9.5px] text-slate-600">{traceUrl}</p>
        <div className="mt-1.5 flex gap-2 font-mono text-[9.5px] text-slate-500">
          <span className="text-cyan-300">{sim.spans.length} spans</span>
          <span>Σ {totals.ms}ms</span>
          <span>
            ↓{totals.input} ↑{totals.output} tokens
          </span>
          <span className="text-slate-600">run {sim.runId}</span>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-1.5 py-2">
        {roots.length === 0 && (
          <p className="px-2 py-2 text-[11px] text-slate-600">
            Spans stream in as nodes execute — nested subgraph spans parent under
            CodingAssistantSubgraph.
          </p>
        )}
        {roots.map((r) => (
          <SpanNode key={r.id} span={r} childrenMap={childrenMap} depth={0} />
        ))}
      </div>
    </div>
  );
}
