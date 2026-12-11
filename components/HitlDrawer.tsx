"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Ban, CheckCircle2, Play, ShieldAlert, X } from "lucide-react";
import type { Simulator } from "@/lib/engine/simulator";
import { Command, type ResumeAction } from "@/lib/types";

interface Props {
  sim: Simulator;
  version: number;
}

const VARIANT: Record<ResumeAction["variant"], string> = {
  success: "border-emerald-500/70 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25",
  primary: "border-orange-500/70 bg-orange-500/15 text-orange-100 hover:bg-orange-500/25",
  danger: "border-rose-500/70 bg-rose-500/15 text-rose-200 hover:bg-rose-500/25",
  secondary: "border-slate-600 bg-slate-700/40 text-slate-200 hover:bg-slate-700/70",
};

const GATE_ICON: Record<string, typeof ShieldAlert> = {
  GATE_1: CheckCircle2,
  GATE_2: ShieldAlert,
  GATE_3: ShieldAlert,
  GATE_4: ShieldAlert,
  SHELL_GATE: Ban,
};

export default function HitlDrawer({ sim, version }: Props) {
  void version;
  const payload = sim.pendingInterrupt;
  const [notes, setNotes] = useState("");
  const [selections, setSelections] = useState<Record<string, string>>({});

  useEffect(() => {
    setNotes("");
    setSelections({});
  }, [payload?.checkpointStep, payload?.gate]);

  const json = useMemo(
    () => (payload ? JSON.stringify(payload, null, 2) : ""),
    [payload],
  );

  if (!payload) return null;
  const Icon = GATE_ICON[payload.gate] ?? ShieldAlert;
  const canSubmit = notes.trim().length > 0;

  const dispatch = (action: ResumeAction) => {
    let resume = action.resume;
    if (action.selectKey && action.options) {
      const chosen = selections[action.id] ?? action.options[0].value;
      resume = { ...(resume as Record<string, unknown>), [action.selectKey]: chosen };
    }
    sim.resume(new Command(resume), notes.trim());
  };

  return (
    <div className="pointer-events-none absolute inset-0 z-40 flex items-center justify-center p-6">
      <div className="pointer-events-auto absolute inset-0 bg-black/55 backdrop-blur-[2px]" />
      <div className="pointer-events-auto relative flex max-h-full w-full max-w-2xl animate-slide-up flex-col overflow-hidden rounded-xl border-2 border-orange-500/70 bg-[#12100c] shadow-[0_0_60px_rgba(249,115,22,0.22)]">
        {/* header */}
        <div className="flex items-center gap-3 border-b border-orange-500/30 bg-orange-500/10 px-4 py-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-orange-500 text-black animate-pulse-ring">
            <Icon size={18} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="rounded bg-orange-500 px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider text-black">
                {payload.gate}
              </span>
              <h3 className="truncate text-sm font-bold text-orange-100">{payload.title}</h3>
            </div>
            <p className="mt-0.5 font-mono text-[10px] text-orange-300/70">
              thread {payload.threadId} · checkpoint #{payload.checkpointStep} · node{" "}
              <span className="text-orange-200">{payload.node}</span>
              {payload.subgraph ? ` / ${payload.subgraph}` : ""}
            </p>
          </div>
          <span className="badge border border-orange-400/60 bg-orange-500/20 text-orange-200">
            status: waiting_human
          </span>
        </div>

        <div className="grid min-h-0 flex-1 grid-cols-2 gap-0 overflow-hidden">
          {/* left: exact interrupt payload */}
          <div className="flex min-h-0 flex-col border-r border-orange-500/20">
            <div className="flex items-center gap-1.5 px-3 py-2 text-[10px] font-bold uppercase tracking-widest text-orange-300/80">
              <AlertTriangle size={11} /> exact interrupt(&#123;…&#125;) payload
            </div>
            <pre className="min-h-0 flex-1 overflow-auto px-3 pb-3 font-mono text-[10.5px] leading-relaxed text-emerald-200/90">
              {json}
            </pre>
          </div>

          {/* right: reviewer notes + actions */}
          <div className="flex min-h-0 flex-col overflow-y-auto p-3">
            <label className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
              Reviewer Notes / Rationale <span className="text-rose-400">*required</span>
            </label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={5}
              placeholder="Document why you are approving / rejecting… (persisted into state.gates.*.notes and the evidence pack)"
              className="mt-1.5 w-full resize-none rounded-md border border-panel-border bg-black/40 p-2.5 text-xs text-slate-200 outline-none transition placeholder:text-slate-600 focus:border-orange-500/70"
            />
            <div className="mt-1 text-right font-mono text-[9px] text-slate-600">
              {notes.trim().length} chars
            </div>

            <div className="mt-2.5 text-[10px] font-bold uppercase tracking-widest text-slate-400">
              Dispatch Command(&#123; resume &#125;)
            </div>
            <div className="mt-1.5 flex flex-col gap-2">
              {payload.actions.map((a) => (
                <div key={a.id}>
                  {a.selectKey && a.options && (
                    <select
                      value={
                        selections[a.id] ??
                        ((a.resume as Record<string, unknown> | undefined)?.[a.selectKey] as string | undefined) ??
                        a.options[0].value
                      }
                      onChange={(e) => setSelections((s) => ({ ...s, [a.id]: e.target.value }))}
                      className="mb-1 w-full rounded-md border border-panel-border bg-black/40 px-2 py-1.5 font-mono text-[11px] text-slate-200 outline-none focus:border-orange-500/60"
                    >
                      {a.options.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  )}
                  <button
                    disabled={!canSubmit}
                    onClick={() => dispatch(a)}
                    className={`flex w-full items-start gap-2 rounded-md border px-3 py-2 text-left transition disabled:cursor-not-allowed disabled:opacity-35 ${VARIANT[a.variant]}`}
                  >
                    <Play size={12} className="mt-0.5 shrink-0" />
                    <span className="min-w-0">
                      <span className="block font-mono text-[11.5px] font-bold">
                        {a.label}
                        {a.selectKey ? " (…)" : ""}
                      </span>
                      <span className="block text-[10px] leading-snug opacity-75">
                        {a.description}
                      </span>
                    </span>
                  </button>
                </div>
              ))}
            </div>

            {!canSubmit && (
              <p className="mt-2 text-[10px] text-amber-300/80">
                interrupt() stays paused until a rationale is provided — the graph only unpauses via
                Command(&#123; resume &#125;).
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-orange-500/20 bg-black/30 px-4 py-2 font-mono text-[10px] text-slate-500">
          <span>
            checkpointed by MemorySaver · resume re-enters node{" "}
            <span className="text-orange-300">{payload.node}</span> with the value below interrupt()
          </span>
          <X size={11} className="text-slate-700" />
        </div>
      </div>
    </div>
  );
}
