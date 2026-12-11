import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "LangChain Unified SDLC Governance & Delegated Coding Simulator",
  description:
    "Interactive simulator of an Enterprise IT SDLC Compliance & Delegated Multi-Agent Coding workflow built on the 4-layer LangChain TypeScript architecture (langchain + @langchain/core, @langchain/langgraph, deepagents, langsmith) with live HITL interrupt() gates, a nested Coding Assistant subgraph and LangSmith trace telemetry.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#08090c",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className="dark">
      <body className="h-screen overflow-hidden bg-[#08090c] text-slate-200">
        {children}
      </body>
    </html>
  );
}
