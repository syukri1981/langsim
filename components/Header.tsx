"use client";

import { useEffect, useRef, useState } from "react";
import {
  ChevronDown,
  Cpu,
  Gauge,
  Layers,
  Pause,
  Play,
  RotateCcw,
  Settings2,
  SkipForward,
  Sparkles,
  SquareStack,
} from "lucide-react";
import type { Simulator } from "@/lib/engine/simulator";
import { SCENARIOS } from "@/lib/scenarios/presets";

interface Props {
  sim: Simulator;
  version: number;
  onOpenScenario: () => void;
  onQuickScenario: (id: string) => void;
  onOpenSettings: () => void;
  onOpenArchitecture: () => void;
}

export default function Header({
  sim,
  version,
  onOpenScenario,
  onQuickScenario,
  onOpenSettings,
  onOpenArchitecture,
}: Props) {
  void version;
  const [scenarioMenu, setScenarioMenu] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!scenarioMenu) return;
    const onDoc = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setScenarioMenu(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [scenarioMenu]);

  const status = sim.status;
  const statusMeta = {
    idle: { label: "IDLE", cls: "border-slate-600 text-slate-400" },
    running: { label: "RUNNING", cls: "border-emerald-500/50 text-emerald-300" },
    paused: { label: "PAUSED", cls: "border-amber-500/50 text-amber-300" },
    waiting_human: { label: "⏸ interrupt()", cls: "border-orange-500/70 text-orange-300 bg-orange-500/10 animate-pulse-ring" },
    done: { label: "COMPLETE", cls: "border-sky-500/50 text-sky-300" },
  }[status];

  const btn =
    "flex h-8 items-center gap-1.5 rounded-md border border-panel-border bg-panel-raised px-2.5 text-xs font-medium text-slate-300 transition hover:bg-panel-hover hover:text-white disabled:cursor-not-allowed disabled:opacity-40";

  return (
    <header className="flex h-14 shrink-0 items-center gap-3 border-b border-panel-border bg-panel px-4">
      {/* brand */}
      <div className="flex min-w-0 items-center gap-2.5">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-gradient-to-br from-orange-500/90 to-fuchsia-600/80 text-white shadow-lg shadow-orange-500/10">
          <Layers size={17} />
        </div>
        <div className="min-w-0 leading-tight">
          <h1 className="truncate text-[13px] font-bold tracking-tight text-white">
            LangChain Unified SDLC Governance &amp; Delegated Coding Simulator
          </h1>
          <p className="truncate text-[10px] text-slate-500">
            langchain · @langchain/langgraph · deepagents · langsmith — enterprise IT SDLC compliance workflow
          </p>
        </div>
      </div>

      <div className="mx-1 h-7 w-px bg-panel-border" />

      {/* scenario launcher */}
      <div className="relative" ref={menuRef}>
        <button className={btn} onClick={() => setScenarioMenu((v) => !v)}>
          <SquareStack size={13} className="text-orange-400" />
          <span className="max-w-[230px] truncate">
            {sim.preset.code ? `${sim.preset.code}. ` : ""}
            {sim.preset.name}
          </span>
          <ChevronDown size={12} className="opacity-60" />
        </button>
        {scenarioMenu && (
          <div className="absolute left-0 top-10 z-50 w-[380px] animate-slide-up rounded-lg border border-panel-border bg-panel-raised p-1.5 shadow-2xl shadow-black/60">
            <div className="px-2 py-1.5 text-[10px] font-bold uppercase tracking-widest text-slate-500">
              Scenario presets
            </div>
            {SCENARIOS.map((s) => (
              <button
                key={s.id}
                onClick={() => {
                  setScenarioMenu(false);
                  if (s.id !== sim.preset.id) onQuickScenario(s.id);
                }}
                className="flex w-full items-start gap-2.5 rounded-md px-2 py-2 text-left transition hover:bg-panel-hover"
              >
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded bg-orange-500/15 text-[10px] font-bold text-orange-300">
                  {s.code}
                </span>
                <span className="min-w-0">
                  <span className="block text-xs font-semibold text-slate-200">{s.name}</span>
                  <span className="block truncate text-[10px] text-slate-500">{s.path}</span>
                </span>
              </button>
            ))}
            <div className="my-1 border-t border-panel-border" />
            <button
              onClick={() => {
                setScenarioMenu(false);
                onOpenScenario();
              }}
              className="flex w-full items-center gap-2 rounded-md px-2 py-2 text-left text-xs font-semibold text-sky-300 transition hover:bg-panel-hover"
            >
              <Cpu size={13} /> Custom Jira Ticket… (opens launcher)
            </button>
          </div>
        )}
      </div>

      {/* playback controls */}
      <div className="flex items-center gap-1.5">
        <button
          className={btn}
          onClick={() => (sim.status === "running" ? sim.pause() : sim.play())}
          disabled={status === "waiting_human" || status === "done"}
          title={sim.status === "running" ? "Pause" : "Play"}
        >
          {sim.status === "running" ? <Pause size={13} /> : <Play size={13} />}
          {sim.status === "running" ? "Pause" : "Play"}
        </button>
        <button
          className={btn}
          onClick={() => sim.step()}
          disabled={status === "waiting_human" || status === "done" || status === "running"}
          title="Step forward one node"
        >
          <SkipForward size={13} />
          Step
        </button>
        <button
          className={btn}
          onClick={() => sim.setSpeed(sim.speed === 1 ? 2 : 1)}
          title="Simulation speed"
        >
          <Gauge size={13} className="text-slate-500" />
          {sim.speed}x
        </button>
        <button className={btn} onClick={() => sim.reset()} title="Reset run">
          <RotateCcw size={13} />
          Reset
        </button>
      </div>

      {/* self-heal toggle */}
      <button
        className={btn}
        onClick={() => sim.setSelfHeal(!sim.config.selfHeal)}
        title="Toggle the verifier self-healing reflection loop"
      >
        <Sparkles size={13} className={sim.config.selfHeal ? "text-fuchsia-400" : "text-slate-600"} />
        Self-heal
        <span
          className={`ml-1 inline-flex h-3.5 w-6 items-center rounded-full px-0.5 transition ${
            sim.config.selfHeal ? "bg-fuchsia-500/80" : "bg-slate-600"
          }`}
        >
          <span
            className={`h-2.5 w-2.5 rounded-full bg-white transition-transform ${
              sim.config.selfHeal ? "translate-x-2.5" : ""
            }`}
          />
        </span>
      </button>

      <div className="flex-1" />

      {/* status pill */}
      <span className={`badge h-7 px-2.5 text-[11px] ${statusMeta.cls}`}>
        {status === "running" && (
          <span className="h-1.5 w-1.5 animate-blink rounded-full bg-emerald-400" />
        )}
        {statusMeta.label}
      </span>

      {/* thread info */}
      <span className="hidden font-mono text-[10px] text-slate-600 xl:inline">
        {sim.threadId}
      </span>

      <div className="mx-1 h-7 w-px bg-panel-border" />

      <button className={btn} onClick={onOpenArchitecture} title="4-layer stack architecture (Mermaid)">
        <Layers size={13} className="text-violet-400" />
        Architecture
      </button>
      <button className={btn} onClick={onOpenSettings} title="Customize the AI API endpoint">
        <Settings2 size={13} className="text-sky-400" />
        AI Endpoint
        <span
          className={`h-1.5 w-1.5 rounded-full ${
            sim.aiSettings.mode === "live" && sim.aiSettings.apiKey ? "bg-emerald-400" : "bg-slate-600"
          }`}
        />
      </button>
    </header>
  );
}
