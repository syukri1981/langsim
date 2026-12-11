"use client";

import { useMemo } from "react";
import { FileCode2, FileJson, FileText, ScrollText } from "lucide-react";
import type { Simulator } from "@/lib/engine/simulator";
import type { ArtifactKind } from "@/lib/types";
import MarkdownView from "@/components/MarkdownView";
import DiffView from "@/components/DiffView";
import JsonTree from "@/components/JsonTree";

interface Props {
  sim: Simulator;
  version: number;
  selectedArtifact: string | null;
  onSelectArtifact: (path: string | null) => void;
}

const KIND_ICON: Record<ArtifactKind, typeof FileText> = {
  markdown: ScrollText,
  diff: FileCode2,
  json: FileJson,
  log: FileText,
  text: FileText,
};

const KIND_COLOR: Record<ArtifactKind, string> = {
  markdown: "text-sky-300",
  diff: "text-emerald-300",
  json: "text-amber-300",
  log: "text-slate-400",
  text: "text-slate-400",
};

export default function ArtifactsTab({ sim, version, selectedArtifact, onSelectArtifact }: Props) {
  void version;
  const files = sim.artifacts;
  const selected = files.find((f) => f.path === selectedArtifact) ?? files[files.length - 1] ?? null;

  const parsedJson = useMemo(() => {
    if (!selected || selected.kind !== "json") return null;
    try {
      return JSON.parse(selected.content) as unknown;
    } catch {
      return null;
    }
  }, [selected]);

  return (
    <div className="flex min-h-0 flex-1">
      {/* file rail */}
      <div className="flex w-[168px] shrink-0 flex-col border-r border-panel-border">
        <div className="border-b border-panel-border px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-widest text-slate-500">
          Virtual FS · {files.length}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-1.5">
          {files.length === 0 && (
            <p className="px-1 py-2 text-[10.5px] leading-snug text-slate-600">
              Artifacts appear here as nodes generate the ADR, gap report, diff and CR.
            </p>
          )}
          {files.map((f) => {
            const Icon = KIND_ICON[f.kind];
            const active = selected?.path === f.path;
            return (
              <button
                key={f.path}
                onClick={() => onSelectArtifact(f.path)}
                className={`mb-1 flex w-full items-start gap-1.5 rounded-md border px-1.5 py-1.5 text-left transition ${
                  active
                    ? "border-orange-500/50 bg-orange-500/10"
                    : "border-transparent hover:border-panel-border hover:bg-panel-hover"
                }`}
              >
                <Icon size={11} className={`mt-0.5 shrink-0 ${KIND_COLOR[f.kind]}`} />
                <span className="min-w-0">
                  <span className="block truncate font-mono text-[10px] text-slate-300">
                    {f.path.split("/").pop()}
                  </span>
                  <span className="block truncate text-[9px] text-slate-600">
                    {f.path.replace(/\/[^/]+$/, "") || "/"}/
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* viewer */}
      <div className="flex min-w-0 flex-1 flex-col">
        {!selected ? (
          <div className="flex flex-1 items-center justify-center p-6 text-center text-[11px] leading-relaxed text-slate-600">
            Select an artifact —
            <br />
            ADR-0042.md, Compliance Gap Report,
            <br />
            scoped diff, ServiceNow CR…
          </div>
        ) : (
          <>
            <div className="flex items-center gap-2 border-b border-panel-border px-3 py-1.5">
              <span className="truncate font-mono text-[10.5px] text-slate-300">{selected.path}</span>
              <span className="badge border border-panel-border text-slate-500">{selected.kind}</span>
              <div className="flex-1" />
              <span className="font-mono text-[9px] text-slate-600">step {selected.step}</span>
            </div>
            <div className="mb-1 px-3 pt-1.5 text-[10px] text-slate-500">{selected.description}</div>
            <div className="min-h-0 flex-1 overflow-y-auto pb-2">
              {selected.kind === "markdown" && <MarkdownView content={selected.content} />}
              {selected.kind === "diff" && <DiffView content={selected.content} />}
              {selected.kind === "json" &&
                (parsedJson ? (
                  <div className="px-3">
                    <JsonTree data={parsedJson} defaultOpenDepth={2} />
                  </div>
                ) : (
                  <pre className="px-3 font-mono text-[10.5px] text-amber-200">{selected.content}</pre>
                ))}
              {(selected.kind === "log" || selected.kind === "text") && (
                <pre className="whitespace-pre-wrap px-3 font-mono text-[10.5px] leading-relaxed text-slate-300">
                  {selected.content}
                </pre>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
