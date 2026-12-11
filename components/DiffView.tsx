"use client";

function classify(line: string): string {
  if (line.startsWith("+++") || line.startsWith("---") || line.startsWith("diff --git") || line.startsWith("index ") || line.startsWith("new file") || line.startsWith("old mode")) {
    return "diff-meta";
  }
  if (line.startsWith("@@")) return "diff-hunk";
  if (line.startsWith("+")) return "diff-add";
  if (line.startsWith("-")) return "diff-del";
  return "text-slate-400";
}

export default function DiffView({ content }: { content: string }) {
  const lines = content.split("\n");
  let oldNo = 0;
  let newNo = 0;
  const rows = lines.map((line, idx) => {
    let prefix = "";
    const isMeta =
      line.startsWith("diff ") ||
      line.startsWith("index ") ||
      line.startsWith("new file") ||
      line.startsWith("old mode") ||
      line.startsWith("+++") ||
      line.startsWith("---");
    if (line.startsWith("@@")) {
      const m = /-(\d+),?\d* \+(\d+),?\d*/.exec(line);
      oldNo = m ? Number(m[1]) : oldNo;
      newNo = m ? Number(m[2]) : newNo;
    } else if (isMeta) {
      prefix = "";
    } else if (line.startsWith("+") && !line.startsWith("+++")) {
      prefix = String(newNo++);
    } else if (line.startsWith("-") && !line.startsWith("---")) {
      prefix = String(oldNo++);
    } else if (!line.startsWith("\\") && line.trim() !== "") {
      prefix = `${oldNo++}`;
      newNo++;
    } else if (line.trim() === "") {
      prefix = "";
    }
    return (
      <div key={idx} className={`flex ${classify(line)}`}>
        <span className="w-9 shrink-0 select-none border-r border-slate-800/60 pr-1.5 text-right text-[9.5px] leading-[1.5] text-slate-700">
          {prefix}
        </span>
        <span className="whitespace-pre-wrap break-all px-2 font-mono text-[10.5px] leading-[1.5]">
          {line || " "}
        </span>
      </div>
    );
  });

  return <div className="min-w-full bg-black/30 py-1">{rows}</div>;
}
