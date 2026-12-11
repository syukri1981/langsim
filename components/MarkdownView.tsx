"use client";

import { type ReactNode } from "react";

function inline(text: string, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const re = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) nodes.push(text.slice(last, m.index));
    const tok = m[0];
    const key = `${keyPrefix}-${i++}`;
    if (tok.startsWith("**")) nodes.push(<strong key={key} className="font-semibold text-white">{tok.slice(2, -2)}</strong>);
    else if (tok.startsWith("`")) nodes.push(<code key={key}>{tok.slice(1, -1)}</code>);
    else if (tok.startsWith("[")) {
      const mm = /\[([^\]]+)\]\(([^)]+)\)/.exec(tok);
      nodes.push(
        <a key={key} href={mm?.[2]} target="_blank" rel="noreferrer" className="text-sky-400 underline">
          {mm?.[1]}
        </a>,
      );
    } else nodes.push(<em key={key}>{tok.slice(1, -1)}</em>);
    last = m.index + tok.length;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}

export default function MarkdownView({ content }: { content: string }) {
  const lines = content.split("\n");
  const out: ReactNode[] = [];
  let i = 0;
  let key = 0;

  while (i < lines.length) {
    const line = lines[i];

    if (line.startsWith("```")) {
      const buf: string[] = [];
      i++;
      while (i < lines.length && !lines[i].startsWith("```")) buf.push(lines[i++]);
      i++;
      out.push(<pre key={key++}><code>{buf.join("\n")}</code></pre>);
      continue;
    }

    if (/^\|.*\|$/.test(line.trim()) && i + 1 < lines.length && /^\|[\s|:-]+\|$/.test(lines[i + 1].trim())) {
      const header = line;
      const rows: string[] = [];
      i += 2;
      while (i < lines.length && /^\|.*\|$/.test(lines[i].trim())) rows.push(lines[i++]);
      const cells = (l: string) => l.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
      out.push(
        <table key={key++}>
          <thead>
            <tr>{cells(header).map((c, xi) => <th key={xi}>{inline(c, `h${key}-${xi}`)}</th>)}</tr>
          </thead>
          <tbody>
            {rows.map((r, ri) => (
              <tr key={ri}>{cells(r).map((c, xi) => <td key={xi}>{inline(c, `b${key}-${ri}-${xi}`)}</td>)}</tr>
            ))}
          </tbody>
        </table>,
      );
      continue;
    }

    if (line.startsWith("# ")) { out.push(<h1 key={key++}>{inline(line.slice(2), `k${key}`)}</h1>); i++; continue; }
    if (line.startsWith("## ")) { out.push(<h2 key={key++}>{inline(line.slice(3), `k${key}`)}</h2>); i++; continue; }
    if (line.startsWith("### ")) { out.push(<h3 key={key++}>{inline(line.slice(4), `k${key}`)}</h3>); i++; continue; }
    if (line.startsWith("> ")) { out.push(<blockquote key={key++}>{inline(line.slice(2), `k${key}`)}</blockquote>); i++; continue; }
    if (/^(---|___|\*\*\*)\s*$/.test(line)) { out.push(<hr key={key++} />); i++; continue; }

    if (/^\s*[-*] /.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*] /.test(lines[i])) items.push(lines[i++].replace(/^\s*[-*] /, ""));
      out.push(
        <ul key={key++}>
          {items.map((it, xi) => <li key={xi}>{inline(it, `u${key}-${xi}`)}</li>)}
        </ul>,
      );
      continue;
    }

    if (/^\s*\d+\. /.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+\. /.test(lines[i])) items.push(lines[i++].replace(/^\s*\d+\. /, ""));
      out.push(
        <ol key={key++}>
          {items.map((it, xi) => <li key={xi}>{inline(it, `o${key}-${xi}`)}</li>)}
        </ol>,
      );
      continue;
    }

    if (line.trim() === "") { i++; continue; }

    const para: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== "" &&
      !/^(#|>|```|\s*[-*] |\s*\d+\. |\|)/.test(lines[i])
    ) para.push(lines[i++]);
    out.push(<p key={key++}>{inline(para.join(" "), `p${key}`)}</p>);
  }

  return <div className="md-body px-3 py-2">{out}</div>;
}
