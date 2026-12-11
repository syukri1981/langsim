"use client";

import { useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";

interface Props {
  data: unknown;
  label?: string;
  depth?: number;
  defaultOpenDepth?: number;
  root?: boolean;
}

function isArray(v: unknown): v is unknown[] {
  return Array.isArray(v);
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function primitiveLabel(v: unknown): { text: string; cls: string } {
  if (v === null) return { text: "null", cls: "text-slate-500" };
  switch (typeof v) {
    case "string":
      return { text: JSON.stringify(v), cls: "text-emerald-300" };
    case "number":
      return { text: String(v), cls: "text-amber-300" };
    case "boolean":
      return { text: String(v), cls: "text-sky-300" };
    default:
      return { text: String(v), cls: "text-slate-400" };
  }
}

export default function JsonTree({ data, label, depth = 0, defaultOpenDepth = 2, root = true }: Props) {
  const [open, setOpen] = useState(depth < defaultOpenDepth);

  if (!isObject(data) && !isArray(data)) {
    const p = primitiveLabel(data);
    return (
      <div className="flex gap-1.5 font-mono text-[11px] leading-5" style={{ paddingLeft: depth * 12 }}>
        {label !== undefined && <span className="text-violet-300">{label}:</span>}
        <span className={p.cls}>{p.text}</span>
      </div>
    );
  }

  const entries: [string, unknown][] = isArray(data)
    ? data.map((v, i) => [String(i), v])
    : Object.entries(data as Record<string, unknown>);
  const openBrace = isArray(data) ? "[" : "{";
  const closeBrace = isArray(data) ? "]" : "}";

  return (
    <div className="font-mono text-[11px] leading-5" style={{ paddingLeft: depth * 12 }}>
      <button
        className="flex items-center gap-1 text-slate-300 hover:text-white"
        onClick={() => setOpen((v) => !v)}
      >
        {open ? <ChevronDown size={11} className="text-slate-500" /> : <ChevronRight size={11} className="text-slate-500" />}
        {label !== undefined && <span className="text-violet-300">{label}</span>}
        <span className="text-slate-500">{openBrace}</span>
        {!open && (
          <>
            <span className="text-slate-600">
              {entries.length} {isArray(data) ? "items" : "keys"}
            </span>
            <span className="text-slate-500">{closeBrace}</span>
          </>
        )}
      </button>
      {open && (
        <>
          <div className="border-l border-slate-800/80 pl-1">
            {entries.map(([k, v]) => (
              <JsonTree
                key={k}
                data={v}
                label={k}
                depth={depth + 1}
                defaultOpenDepth={defaultOpenDepth}
                root={false}
              />
            ))}
          </div>
          <span className="text-slate-500" style={{ paddingLeft: depth * 12 }}>
            {closeBrace}
          </span>
        </>
      )}
      {root && !open && null}
    </div>
  );
}
