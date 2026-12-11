"use client";

import { Activity, Files, GitBranch } from "lucide-react";
import type { Simulator } from "@/lib/engine/simulator";
import type { CheckpointRecord, SdlcGraphState } from "@/lib/types";
import type { RightTab } from "@/components/AppShell";
import StateTab from "@/components/StateTab";
import ArtifactsTab from "@/components/ArtifactsTab";
import TracesTab from "@/components/TracesTab";

interface Props {
  sim: Simulator;
  version: number;
  tab: RightTab;
  onTab: (t: RightTab) => void;
  stateForDisplay: SdlcGraphState;
  viewingCheckpoint: CheckpointRecord | null;
  onViewCheckpoint: (cp: CheckpointRecord | null) => void;
  onRewind: (cp: CheckpointRecord) => void;
  selectedArtifact: string | null;
  onSelectArtifact: (path: string | null) => void;
}

export default function RightPanel({
  sim,
  version,
  tab,
  onTab,
  stateForDisplay,
  viewingCheckpoint,
  onViewCheckpoint,
  onRewind,
  selectedArtifact,
  onSelectArtifact,
}: Props) {
  const tabs: { id: RightTab; label: string; icon: typeof Activity; badge?: string }[] = [
    { id: "state", label: "State & Checkpoints", icon: GitBranch, badge: String(sim.checkpoints.length) },
    { id: "files", label: "Filesystem", icon: Files, badge: String(sim.artifacts.length) },
    { id: "traces", label: "LangSmith Traces", icon: Activity, badge: String(sim.spans.length) },
  ];

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex shrink-0 border-b border-panel-border">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => onTab(t.id)}
              className={`tab-btn flex-1 justify-center ${active
                ? "border-orange-500 text-orange-300"
                : "border-transparent text-slate-500 hover:text-slate-300"
              }`}
            >
              <Icon size={12} />
              <span className="hidden xl:inline">{t.label}</span>
              <span className="xl:hidden">{t.label.split(" ")[0]}</span>
              <span className="rounded bg-slate-800 px-1 font-mono text-[9px] text-slate-400">
                {t.badge}
              </span>
            </button>
          );
        })}
      </div>

      {tab === "state" && (
        <StateTab
          sim={sim}
          version={version}
          stateForDisplay={stateForDisplay}
          viewingCheckpoint={viewingCheckpoint}
          onViewCheckpoint={onViewCheckpoint}
          onRewind={onRewind}
        />
      )}
      {tab === "files" && (
        <ArtifactsTab
          sim={sim}
          version={version}
          selectedArtifact={selectedArtifact}
          onSelectArtifact={onSelectArtifact}
        />
      )}
      {tab === "traces" && <TracesTab sim={sim} version={version} />}
    </div>
  );
}
