"use client";

import { useEffect, useState } from "react";
import { CloudCog, KeyRound, Save, X } from "lucide-react";
import { DEFAULT_AI_SETTINGS, type AiSettings } from "@/lib/engine/ai";

interface Props {
  open: boolean;
  settings: AiSettings;
  onSave: (s: AiSettings) => void;
  onClose: () => void;
}

const field =
  "mt-1 w-full rounded-md border border-panel-border bg-black/40 px-2.5 py-2 font-mono text-xs text-slate-200 outline-none focus:border-sky-500/60 placeholder:text-slate-700";

export default function SettingsModal({ open, settings, onSave, onClose }: Props) {
  const [draft, setDraft] = useState<AiSettings>(settings);

  useEffect(() => {
    if (open) setDraft(settings);
  }, [open, settings]);

  if (!open) return null;

  const set = <K extends keyof AiSettings>(k: K, v: AiSettings[K]) =>
    setDraft((d) => ({ ...d, [k]: v }));

  const patchProvider = (p: AiSettings["provider"]) =>
    setDraft((d) => ({
      ...d,
      provider: p,
      endpoint:
        p === "gemini"
          ? "https://generativelanguage.googleapis.com/v1beta"
          : "https://api.openai.com/v1",
      model: p === "gemini" ? "gemini-2.0-flash" : "gpt-4o-mini",
    }));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-6">
      <div className="absolute inset-0 bg-black/65 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-xl animate-slide-up rounded-xl border border-panel-border bg-panel-raised shadow-2xl shadow-black/70">
        <div className="flex items-center gap-3 border-b border-panel-border px-5 py-3.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-md bg-sky-500/15 text-sky-400">
            <CloudCog size={16} />
          </div>
          <div>
            <h2 className="text-sm font-bold text-white">AI API Endpoint</h2>
            <p className="text-[11px] text-slate-500">
              Optional live reasoning for agent &amp; sub-agent nodes — deterministic simulation is the default
            </p>
          </div>
          <div className="flex-1" />
          <button onClick={onClose} className="rounded p-1 text-slate-500 hover:bg-panel-hover hover:text-white">
            <X size={16} />
          </button>
        </div>

        <div className="space-y-4 p-5">
          {/* mode */}
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                ["simulation", "Deterministic simulation", "Zero config · realistic offline run"],
                ["live", "Live LLM endpoint", "Augments triage, review & evidence nodes"],
              ] as [AiSettings["mode"], string, string][]
            ).map(([m, label, desc]) => (
              <button
                key={m}
                onClick={() => set("mode", m)}
                className={`rounded-lg border p-3 text-left transition ${
                  draft.mode === m
                    ? "border-sky-500/70 bg-sky-500/10"
                    : "border-panel-border bg-panel hover:border-slate-600"
                }`}
              >
                <span className="block text-xs font-bold text-slate-100">{label}</span>
                <span className="mt-0.5 block text-[10px] text-slate-500">{desc}</span>
              </button>
            ))}
          </div>

          {draft.mode === "live" && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="text-[10px] font-semibold uppercase text-slate-500">Provider format</span>
                  <select
                    value={draft.provider}
                    onChange={(e) => patchProvider(e.target.value as AiSettings["provider"])}
                    className={field}
                  >
                    <option value="gemini">Gemini (generativelanguage REST)</option>
                    <option value="openai">OpenAI-compatible (/chat/completions)</option>
                  </select>
                </label>
                <label className="block">
                  <span className="text-[10px] font-semibold uppercase text-slate-500">Model</span>
                  <input
                    value={draft.model}
                    onChange={(e) => set("model", e.target.value)}
                    className={field}
                  />
                </label>
              </div>

              <label className="block">
                <span className="text-[10px] font-semibold uppercase text-slate-500">
                  Base endpoint (customizable)
                </span>
                <input
                  value={draft.endpoint}
                  onChange={(e) => set("endpoint", e.target.value)}
                  placeholder="https://generativelanguage.googleapis.com/v1beta"
                  className={field}
                />
              </label>

              <label className="block">
                <span className="text-[10px] font-semibold uppercase text-slate-500">
                  <KeyRound size={10} className="mr-1 inline" />
                  API key (stored locally in your browser only)
                </span>
                <input
                  type="password"
                  value={draft.apiKey}
                  onChange={(e) => set("apiKey", e.target.value)}
                  placeholder="AIza… / sk-…"
                  className={field}
                />
              </label>

              <label className="block">
                <span className="flex items-center justify-between text-[10px] font-semibold uppercase text-slate-500">
                  Temperature <span className="font-mono text-sky-300">{draft.temperature}</span>
                </span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={draft.temperature}
                  onChange={(e) => set("temperature", Number(e.target.value))}
                  className="mt-2 w-full accent-sky-500"
                />
              </label>

              <p className="rounded border border-amber-500/30 bg-amber-500/[0.07] p-2.5 text-[10.5px] leading-relaxed text-amber-200/90">
                Any failure (bad key, CORS, quota) falls back to the deterministic simulation with a
                warning in the execution stream — the workflow never breaks.
              </p>
            </>
          )}

          <div className="flex items-center justify-between border-t border-panel-border pt-4">
            <button
              onClick={() => setDraft({ ...DEFAULT_AI_SETTINGS, mode: draft.mode })}
              className="text-[11px] text-slate-500 underline-offset-2 hover:text-slate-300 hover:underline"
            >
              reset to defaults
            </button>
            <button
              onClick={() => onSave(draft)}
              className="flex items-center gap-2 rounded-md bg-sky-500 px-4 py-2 text-xs font-bold text-black transition hover:bg-sky-400"
            >
              <Save size={13} /> Save &amp; apply
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
