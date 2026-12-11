"use client";

import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { LAYERS, type LayerId } from "@/lib/types";

interface Props {
  open: boolean;
  onClose: () => void;
}

const DIAGRAM = `flowchart TB
  subgraph L1["Layer 1 · langchain + @langchain/core"]
    direction LR
    A1["StructuredOutputClassifier<br/>Zod: ClassificationSchema"]
    A2["Prompt templates + output parsers"]
    A3["TicketSchema validation"]
    A1 --- A2 --- A3
  end

  subgraph L2["Layer 2 · @langchain/langgraph"]
    direction LR
    B1["StateGraph&lt;br/&gt;nodes · conditional edges"]
    B2["interrupt() pause / checkpoint"]
    B3["Command resume → re-enter node"]
    B4["MemorySaver · time-travel"]
    B1 --- B2 --- B3 --- B4
  end

  subgraph L3["Layer 3 · deepagents"]
    direction LR
    C1["Privacy / Security / Infra<br/>review sub-agents"]
    C2["Lead Coding Orchestrator<br/>write_todos"]
    C3["RepoExplorer · Coder · Verifier<br/>+ ScopeGuard"]
    C1 --- C2 --- C3
  end

  subgraph LS["Cross-cutting · langsmith"]
    direction LR
    D1["Nested run tree spans"]
    D2["Latency + token telemetry"]
    D3["Immutable audit URL<br/>→ Evidence Pack"]
    D1 --- D2 --- D3
  end

  A1 -->|"classifiedChangeType<br/>riskTier · triggers"| B1
  B1 -->|"build track"| C2
  B2 -->|"Gate 1-4 + ShellGate"| D1
  C1 -->|"findings → ADR draft"| D1
  C3 -->|"verified diff · SAST"| D1
  D1 --> D3
  D3 -->|"CHG0094812 evidence"| B1

  classDef l1 fill:#0d1a2e,stroke:#3b82f6,stroke-width:1px,color:#bfdbfe
  classDef l2 fill:#161033,stroke:#8b5cf6,stroke-width:1px,color:#ddd6fe
  classDef l3 fill:#221035,stroke:#d946ef,stroke-width:1px,color:#f5d0fe
  classDef ls fill:#082026,stroke:#22d3ee,stroke-width:1px,color:#a5f3fc
  class L1 l1
  class L2 l2
  class L3 l3
  class LS ls
`;

export default function ArchitectureModal({ open, onClose }: Props) {
  const [svg, setSvg] = useState<string>("");
  const [error, setError] = useState<string>("");
  const renderedRef = useRef(false);

  useEffect(() => {
    if (!open || renderedRef.current) return;
    let cancelled = false;
    (async () => {
      try {
        const mermaid = (await import("mermaid")).default;
        mermaid.initialize({
          startOnLoad: false,
          theme: "dark",
          securityLevel: "loose",
          fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
          themeVariables: {
            background: "#0d1117",
            primaryColor: "#11161d",
            primaryTextColor: "#e6edf3",
            lineColor: "#64748b",
            fontSize: "12px",
          },
          flowchart: { curve: "basis", htmlLabels: true, nodeSpacing: 26, rankSpacing: 44 },
        });
        const { svg: rendered } = await mermaid.render("langsim-arch-diagram", DIAGRAM);
        if (!cancelled) {
          setSvg(rendered);
          renderedRef.current = true;
        }
      } catch (e) {
        if (!cancelled) setError((e as Error).message);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-6">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />
      <div className="relative flex max-h-[90vh] w-full max-w-6xl animate-slide-up flex-col overflow-hidden rounded-xl border border-violet-500/40 bg-panel-raised shadow-2xl shadow-black/70">
        <div className="flex items-center gap-3 border-b border-panel-border px-5 py-3.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-md bg-violet-500/15 text-violet-300">
            <span className="text-[13px] font-black">4L</span>
          </div>
          <div>
            <h2 className="text-sm font-bold text-white">
              Stack Architecture — LangChain TypeScript (Mermaid)
            </h2>
            <p className="text-[11px] text-slate-500">
              How the four layers map onto the SDLC governance workflow
            </p>
          </div>
          <div className="flex-1" />
          <button onClick={onClose} className="rounded p-1 text-slate-500 hover:bg-panel-hover hover:text-white">
            <X size={16} />
          </button>
        </div>

        <div className="grid min-h-0 flex-1 grid-cols-[1fr_260px]">
          <div className="min-h-0 overflow-auto bg-[#0a0c10] p-4">
            {error && (
              <p className="rounded border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
                mermaid render failed: {error}
              </p>
            )}
            {!error && !svg && (
              <p className="p-6 text-center text-xs text-slate-600">rendering diagram…</p>
            )}
            {svg && (
              <div
                className="flex justify-center [&_svg]:h-auto [&_svg]:max-w-full"
                dangerouslySetInnerHTML={{ __html: svg }}
              />
            )}
          </div>

          <aside className="min-h-0 overflow-y-auto border-l border-panel-border p-3.5">
            <div className="mb-2 text-[10px] font-bold uppercase tracking-widest text-slate-500">
              Layer legend
            </div>
            {(Object.keys(LAYERS) as LayerId[]).map((k) => {
              const l = LAYERS[k];
              return (
                <div key={k} className="mb-3 rounded-lg border border-panel-border bg-panel p-2.5">
                  <div className="flex items-center gap-1.5">
                    <span className={`h-2.5 w-2.5 rounded-full ${l.dot}`} />
                    <span className={`text-[11px] font-bold ${l.text}`}>{l.label}</span>
                  </div>
                  <div className="mt-1 font-mono text-[9.5px] text-slate-600">{l.pkg}</div>
                  <p className="mt-1.5 text-[10.5px] leading-relaxed text-slate-500">
                    {l.description}
                  </p>
                </div>
              );
            })}
            <div className="rounded-lg border border-orange-500/40 bg-orange-500/[0.07] p-2.5 text-[10.5px] leading-relaxed text-orange-200/90">
              HITL gates are <b>LangGraph interrupts</b>: each pause checkpoints state into
              MemorySaver and the UI resumes the exact node via{" "}
              <code className="rounded bg-black/40 px-1">Command(&#123; resume &#125;)</code>.
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
