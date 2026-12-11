"use client";

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import Header from "@/components/Header";
import GraphTopology from "@/components/GraphTopology";
import ExecutionStream from "@/components/ExecutionStream";
import HitlDrawer from "@/components/HitlDrawer";
import RightPanel from "@/components/RightPanel";
import ScenarioModal from "@/components/ScenarioModal";
import SettingsModal from "@/components/SettingsModal";
import ArchitectureModal from "@/components/ArchitectureModal";
import { Simulator } from "@/lib/engine/simulator";
import { loadAiSettings, saveAiSettings } from "@/lib/engine/ai";
import type { CheckpointRecord, ScenarioPreset } from "@/lib/types";
import { getScenario, SCENARIOS } from "@/lib/scenarios/presets";

export type RightTab = "state" | "files" | "traces";

export default function AppShell() {
  const [sim, setSim] = useState(() => new Simulator(getScenario("NEW_APP")));
  const version = useSyncExternalStore(sim.subscribe, sim.getVersion, sim.getVersion);

  const [rightTab, setRightTab] = useState<RightTab>("state");
  const [scenarioOpen, setScenarioOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [archOpen, setArchOpen] = useState(false);
  const [selectedArtifact, setSelectedArtifact] = useState<string | null>(null);
  const [viewingCheckpoint, setViewingCheckpoint] = useState<CheckpointRecord | null>(null);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);

  // auto-play each fresh run (re-armed whenever the scenario/simulator changes)
  useEffect(() => {
    const t = setTimeout(() => sim.play(), 650);
    return () => clearTimeout(t);
  }, [sim]);

  const switchScenario = useCallback(
    (preset: ScenarioPreset) => {
      const next = new Simulator(preset);
      next.setAiSettings(sim.aiSettings);
      next.config.selfHeal = sim.config.selfHeal;
      next.setSelfHeal(sim.config.selfHeal);
      setSim(next);
      setViewingCheckpoint(null);
      setSelectedArtifact(null);
      setSelectedNodeId(null);
      setScenarioOpen(false);
    },
    [sim],
  );

  // restore persisted AI endpoint settings once on mount
  useEffect(() => {
    sim.setAiSettings(loadAiSettings());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const rewoundTo = useCallback(
    (cp: CheckpointRecord) => {
      sim.rewindTo(cp);
      setViewingCheckpoint(null);
    },
    [sim],
  );

  const stateForDisplay = useMemo(
    () => viewingCheckpoint?.state ?? sim.state,
    [viewingCheckpoint, sim, version],
  );

  const hitlOpen = sim.status === "waiting_human" && !!sim.pendingInterrupt;

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-[#08090c] text-slate-200">
      <Header
        sim={sim}
        version={version}
        onOpenScenario={() => setScenarioOpen(true)}
        onQuickScenario={(id) => {
          const preset = SCENARIOS.find((s) => s.id === id);
          if (preset) switchScenario(preset);
        }}
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenArchitecture={() => setArchOpen(true)}
      />

      <main className="flex min-h-0 flex-1">
        {/* Left — graph topology */}
        <section className="flex w-[360px] shrink-0 flex-col border-r border-panel-border bg-panel">
          <div className="flex items-center justify-between border-b border-panel-border px-3 py-2">
            <h2 className="text-[11px] font-bold uppercase tracking-widest text-slate-400">
              Graph Topology
            </h2>
            <span className="badge border border-violet-500/40 bg-violet-500/10 text-violet-300">
              @langchain/langgraph
            </span>
          </div>
          <div className="min-h-0 flex-1">
            <GraphTopology
              sim={sim}
              version={version}
              selectedNodeId={selectedNodeId}
              onSelectNode={setSelectedNodeId}
            />
          </div>
          <div className="border-t border-panel-border px-3 py-2 text-[11px] text-slate-500">
            {selectedNodeId ? (
              <p className="leading-relaxed text-slate-400">
                <span className="font-semibold text-slate-200">{selectedNodeId}</span> —{" "}
                {sim.preset && NODE_DESC[selectedNodeId]}
              </p>
            ) : (
              <p>
                Click a node for details · <span className="text-orange-400">orange pulse</span> =
                interrupt() awaiting human resume
              </p>
            )}
          </div>
        </section>

        {/* Center — execution stream */}
        <section className="relative flex min-w-0 flex-1 flex-col bg-[#0a0c10]">
          <ExecutionStream sim={sim} version={version} />
          {hitlOpen && <HitlDrawer sim={sim} version={version} />}
        </section>

        {/* Right — inspector */}
        <section className="flex w-[440px] shrink-0 flex-col border-l border-panel-border bg-panel">
          <RightPanel
            sim={sim}
            version={version}
            tab={rightTab}
            onTab={setRightTab}
            stateForDisplay={stateForDisplay}
            viewingCheckpoint={viewingCheckpoint}
            onViewCheckpoint={setViewingCheckpoint}
            onRewind={rewoundTo}
            selectedArtifact={selectedArtifact}
            onSelectArtifact={setSelectedArtifact}
          />
        </section>
      </main>

      <ScenarioModal
        open={scenarioOpen}
        onClose={() => setScenarioOpen(false)}
        onLaunch={switchScenario}
      />
      <SettingsModal
        open={settingsOpen}
        settings={sim.aiSettings}
        onSave={(s) => {
          saveAiSettings(s);
          sim.setAiSettings(s);
          setSettingsOpen(false);
        }}
        onClose={() => setSettingsOpen(false)}
      />
      <ArchitectureModal open={archOpen} onClose={() => setArchOpen(false)} />
    </div>
  );
}

const NODE_DESC: Record<string, string> = {
  triage: "Zod-validated LangChain classifier extracts changeType / riskTier / 4 risk triggers.",
  gate1: "interrupt({gate:'GATE_1'}) — App Owner confirms or overrides the classified path.",
  archReview: "DeepAgents Privacy/Security/Infra sub-agents draft the gap report and ADR-0042.",
  gate2: "APPROVE → commit ADR · REQUEST_REMEDIATION → loop to Node 2 · GRANT_EXCEPTION → risk acceptance.",
  commitAdr: "git commit ADR-0042.md into /docs/adr/ and link the SHA into state.",
  codingAssistant: "Embedded subgraph: orchestrator → RepoExplorer → Coder → ShellGate → Verifier → ScopeGuard.",
  sgOrchestrator: "Lead Coding Orchestrator issues the visible write_todos checklist.",
  sgRepoExplorer: "Scans AST & dependency map, returns a compressed context summary.",
  sgCoder: "Generates the syntax-highlighted unified diff + unit tests per ADR-0042.",
  sgShellGate: "LangSmith Sandboxes intercept privileged commands → nested interrupt() until ALLOW_ONCE.",
  sgVerifier: "Test/lint/SAST in sandboxes; first failure feeds the stack trace back to the Coder.",
  sgScopeGuard: "Inspects the diff; unreviewed auth/egress hits escalate backward to Node 2.",
  gate3: "Tech Lead & Security Champion inspect diff, SAST and logs before merge.",
  evidence: "Compiles evidence into ServiceNow CHG0094812 + immutable LangSmith trace URL.",
  gate4: "CAB reviews the evidence pack and approves production deployment.",
  deploy: "ArgoCD canary rollout 10% → 100%; CHG0094812 closed.",
};
