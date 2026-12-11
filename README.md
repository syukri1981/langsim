# LangChain Unified SDLC Governance & Delegated Coding Simulator

An interactive single-page simulator of an **Enterprise IT SDLC Compliance & Delegated Multi-Agent
Coding workflow**, built on the **4-layer LangChain TypeScript architecture**:

| Layer | Package | Role in this app |
| --- | --- | --- |
| Layer 1 | `langchain` + `@langchain/core` | Zod-validated structured-output classifier for Scope & Risk Triage |
| Layer 2 | `@langchain/langgraph` | `StateGraph`, `interrupt()`, `Command({ resume })`, `MemorySaver` checkpoints & time-travel |
| Layer 3 | `deepagents` | Privacy / Security / Infra review sub-agents, Lead Coding Orchestrator (`write_todos`), RepoExplorer / Coder / Verifier |
| Cross-cutting | `langsmith` | Nested run-tree spans with latency, token accounting and an immutable audit URL |

The whole workflow runs as a **self-contained client-side state machine** modeled directly on
`@langchain/langgraph` semantics — deterministic, zero-configuration, works out of the box — with an
optional toggle to a **live, fully customizable AI endpoint** (Gemini REST or any OpenAI-compatible
`/chat/completions` base URL + API key + model) that augments agent reasoning and gracefully falls
back to the simulation on any failure.

## UI

- **Left — Graph Topology (xyflow/react):** live node/edge highlighting — active, completed,
  skipped fast-track edges, and pulsing orange `interrupt()` badges on paused gates, plus a
  collapsible **Stack Architecture Legend**.
- **Center — Live Execution Stream & HITL Action Card:** streaming agent/tool/sandbox logs, and a
  prominent modal whenever `interrupt()` fires showing the **exact JSON payload**, a required
  *Reviewer Notes / Rationale* field and buttons that dispatch `Command({ resume })`.
- **Right — Inspector tabs:**
  1. **LangGraph State & Checkpoints** — live JSON tree of `SdlcGraphState` + `MemorySaver`
     checkpoint history with **time-travel** (view snapshot, rewind & replay).
  2. **Virtual Filesystem & Artifacts** — generated Markdown **ADR-0042**, **Compliance Gap
     Report**, scoped **code diff** (syntax highlighted), **ServiceNow CR** (`CHG0094812`),
     evidence pack and test/SAST logs.
  3. **LangSmith Trace Tree** — nested parent→subgraph→sub-agent spans with simulated latency,
     token usage and copyable audit-trail URL.

The **4-layer stack architecture** is rendered as a **Mermaid** diagram (header → *Architecture*).

## Scenarios

| # | Scenario | Path exercised |
| --- | --- | --- |
| A | New Customer Portal (`NEW_APP`) | Full governance: Gate 1 → DeepAgents SDD review + ADR → Gate 2 → auto-commit ADR → coding subgraph → Gate 3 → evidence → Gate 4 |
| B | Invoice UI formatting fix (`BUG_FIX`) | Fast-track: triage finds zero PII/Auth/Infra triggers → bypasses Node 2 & Gate 2 → coding subgraph → Gate 3 → Gate 4 |
| C | Disguised auth bug fix | Starts fast-track; `ScopeGuard` detects `authMiddleware.ts` edits + a new external webhook in the diff → dynamic escalation backward to Node 2 (retroactive ADR + Gate 2) |
| D | Prisma DB schema migration (`ENHANCEMENT`) | Nested subgraph `ShellGate interrupt()` intercepts `npx prisma migrate dev` → `ALLOW_ONCE` before the self-healing test loop |
| ★ | **Custom Jira ticket** | Author your own ticket — the Node 1 Zod classifier derives change type & risk facets from the text (mention auth/PII/webhooks/prisma to trigger the facets) |

Every gate supports the real decision set: `CONFIRM / OVERRIDE / REJECT`, `APPROVE /
REQUEST_REMEDIATION / GRANT_EXCEPTION`, `ALLOW_ONCE / DENY`, `APPROVE_MERGE / REQUEST_CHANGES`,
`CAB_APPROVE / CAB_REJECT`.

## Controls

`Play / Pause` · `Step` (steps through nested subgraph nodes one at a time) · `1x / 2x` speed ·
`Reset` · **Self-heal** toggle (when armed, verifier pass #1 fails with a realistic TS error, the
stack trace is fed back to the Implementation Coder, the diff is patched and pass #2 is green) ·
**AI Endpoint** settings (simulation vs. live).

## Run

```bash
npm install
npm run dev     # http://localhost:3000
```

Production build: `npm run build && npm start`.

## Headless test harnesses

```bash
npx tsx scripts/simulate.ts   # drives all 4 scenarios to completion, auto-approving gates
npx tsx scripts/branches.ts   # branch coverage: remediation loop, rework, shell deny,
                              # override/reject, self-heal off, CAB reject, time-travel
```

## Layout

```
app/                    Next.js app router shell (globals.css, layout, page)
components/             AppShell, Header, GraphFlow (xyflow), ExecutionStream,
                        HitlDrawer, RightPanel + tabs, modals (scenario / settings / mermaid)
lib/engine/graph.ts     StateGraph · interrupt() · Command · MemorySaver · CompiledStateGraph
lib/engine/simulator.ts runtime: playback, logs, artifacts, spans, checkpoints, time-travel
lib/engine/ai.ts        optional live endpoint bridge (Gemini / OpenAI-compatible)
lib/graph/nodes.ts      parent graph nodes + embedded Coding Assistant subgraph
lib/graph/definition.ts topology metadata for the visualizer
lib/scenarios/presets.ts 4 presets + custom-ticket builder
lib/artifacts/content.ts ADR / gap report / diffs / test / SAST / ServiceNow generators
scripts/                headless engine harnesses
```
