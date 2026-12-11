"use client";

import { useState } from "react";
import { Rocket, Ticket, X, Zap } from "lucide-react";
import { SCENARIOS, buildCustomPreset } from "@/lib/scenarios/presets";
import type { ChangeType, ScenarioPreset } from "@/lib/types";

interface Props {
  open: boolean;
  onClose: () => void;
  onLaunch: (preset: ScenarioPreset) => void;
}

export default function ScenarioModal({ open, onClose, onLaunch }: Props) {
  const [key, setKey] = useState("PROJ-1001");
  const [summary, setSummary] = useState("");
  const [description, setDescription] = useState("");
  const [requestedBy, setRequestedBy] = useState("requester@acme-corp.io");
  const [changeType, setChangeType] = useState<ChangeType | "AUTO">("AUTO");

  if (!open) return null;

  const canLaunch = summary.trim().length > 3;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-6">
      <div className="absolute inset-0 bg-black/65 backdrop-blur-sm" onClick={onClose} />
      <div className="relative flex max-h-[88vh] w-full max-w-4xl animate-slide-up flex-col overflow-hidden rounded-xl border border-panel-border bg-panel-raised shadow-2xl shadow-black/70">
        <div className="flex items-center gap-3 border-b border-panel-border px-5 py-3.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-md bg-orange-500/15 text-orange-400">
            <Ticket size={16} />
          </div>
          <div>
            <h2 className="text-sm font-bold text-white">Scenario Launcher</h2>
            <p className="text-[11px] text-slate-500">
              Pick a pre-built governance scenario or author a custom Jira ticket
            </p>
          </div>
          <div className="flex-1" />
          <button onClick={onClose} className="rounded p-1 text-slate-500 hover:bg-panel-hover hover:text-white">
            <X size={16} />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-5">
          <div className="grid grid-cols-2 gap-3">
            {SCENARIOS.map((s) => (
              <button
                key={s.id}
                onClick={() => onLaunch(s)}
                className="group rounded-lg border border-panel-border bg-panel p-3.5 text-left transition hover:border-orange-500/60 hover:bg-panel-hover"
              >
                <div className="flex items-center gap-2">
                  <span className="flex h-6 w-6 items-center justify-center rounded bg-orange-500/15 text-[11px] font-black text-orange-300">
                    {s.code}
                  </span>
                  <span className="text-[13px] font-bold text-slate-100 group-hover:text-white">
                    {s.name}
                  </span>
                  <div className="flex-1" />
                  <Zap size={12} className={s.flags.fastTrack ? "text-orange-400" : "text-slate-700"} />
                </div>
                <div className="mt-1.5 font-mono text-[10px] text-sky-400/90">{s.path}</div>
                <p className="mt-1.5 text-[11px] leading-snug text-slate-500">{s.blurb}</p>
                <div className="mt-2 flex flex-wrap gap-1">
                  <span className="badge border border-panel-border text-slate-500">{s.ticket.key}</span>
                  {s.flags.shellGate && (
                    <span className="badge border border-violet-500/40 bg-violet-500/10 text-violet-300">
                      ShellGate
                    </span>
                  )}
                  {s.flags.disguised && (
                    <span className="badge border border-rose-500/40 bg-rose-500/10 text-rose-300">
                      scope escalation
                    </span>
                  )}
                  {!s.flags.fastTrack && (
                    <span className="badge border border-emerald-500/40 bg-emerald-500/10 text-emerald-300">
                      4 HITL gates
                    </span>
                  )}
                </div>
              </button>
            ))}
          </div>

          {/* custom ticket */}
          <div className="mt-5 rounded-lg border border-sky-500/30 bg-sky-500/[0.05] p-4">
            <div className="flex items-center gap-2">
              <Ticket size={13} className="text-sky-400" />
              <h3 className="text-xs font-bold uppercase tracking-widest text-sky-300">
                Custom Jira Ticket
              </h3>
              <div className="flex-1" />
              <span className="text-[10px] text-slate-500">
                Node 1 Zod classifier derives changeType &amp; risk facets from your text
              </span>
            </div>

            <div className="mt-3 grid grid-cols-3 gap-3">
              <label className="col-span-1 block">
                <span className="text-[10px] font-semibold uppercase text-slate-500">Key</span>
                <input
                  value={key}
                  onChange={(e) => setKey(e.target.value)}
                  className="mt-1 w-full rounded-md border border-panel-border bg-black/40 px-2.5 py-2 font-mono text-xs text-slate-200 outline-none focus:border-sky-500/60"
                />
              </label>
              <label className="col-span-2 block">
                <span className="text-[10px] font-semibold uppercase text-slate-500">Summary</span>
                <input
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  placeholder="e.g. Add webhook receiver for partner notifications"
                  className="mt-1 w-full rounded-md border border-panel-border bg-black/40 px-2.5 py-2 text-xs text-slate-200 outline-none placeholder:text-slate-700 focus:border-sky-500/60"
                />
              </label>
              <label className="col-span-2 block">
                <span className="text-[10px] font-semibold uppercase text-slate-500">Description</span>
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={4}
                  placeholder="Describe the change… mention auth, PII, webhooks, prisma migrations etc. to exercise the risk triggers & ScopeGuard."
                  className="mt-1 w-full resize-none rounded-md border border-panel-border bg-black/40 px-2.5 py-2 text-xs leading-relaxed text-slate-200 outline-none placeholder:text-slate-700 focus:border-sky-500/60"
                />
              </label>
              <div className="col-span-1 flex flex-col gap-3">
                <label className="block">
                  <span className="text-[10px] font-semibold uppercase text-slate-500">Change type</span>
                  <select
                    value={changeType}
                    onChange={(e) => setChangeType(e.target.value as ChangeType | "AUTO")}
                    className="mt-1 w-full rounded-md border border-panel-border bg-black/40 px-2 py-2 text-xs text-slate-200 outline-none focus:border-sky-500/60"
                  >
                    <option value="AUTO">AUTO (classifier decides)</option>
                    <option value="NEW_APP">NEW_APP</option>
                    <option value="ENHANCEMENT">ENHANCEMENT</option>
                    <option value="BUG_FIX">BUG_FIX</option>
                    <option value="EMERGENCY_HOTFIX">EMERGENCY_HOTFIX</option>
                  </select>
                </label>
                <label className="block">
                  <span className="text-[10px] font-semibold uppercase text-slate-500">Requested by</span>
                  <input
                    value={requestedBy}
                    onChange={(e) => setRequestedBy(e.target.value)}
                    className="mt-1 w-full rounded-md border border-panel-border bg-black/40 px-2.5 py-2 font-mono text-[11px] text-slate-200 outline-none focus:border-sky-500/60"
                  />
                </label>
              </div>
            </div>

            <div className="mt-3 flex items-center gap-3">
              <button
                disabled={!canLaunch}
                onClick={() =>
                  onLaunch(buildCustomPreset({ key, summary, description, requestedBy, changeType }))
                }
                className="flex items-center gap-2 rounded-md bg-sky-500 px-4 py-2 text-xs font-bold text-black transition hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Rocket size={13} /> Launch custom run
              </button>
              {!canLaunch && (
                <span className="text-[10.5px] text-slate-600">summary is required</span>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
