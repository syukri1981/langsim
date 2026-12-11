"use client";

import dynamic from "next/dynamic";

const GraphFlow = dynamic(() => import("./GraphFlow"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full items-center justify-center text-xs text-slate-600">
      booting graph topology…
    </div>
  ),
});

export default GraphFlow;
