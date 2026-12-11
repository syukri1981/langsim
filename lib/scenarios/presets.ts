import type { ChangeType, ScenarioPreset, ScenarioId } from "@/lib/types";

export interface CustomTicketInput {
  key: string;
  summary: string;
  description: string;
  requestedBy: string;
  changeType: ChangeType | "AUTO";
}

/** Build a runtime scenario from the Custom Jira Ticket modal. */
export function buildCustomPreset(input: CustomTicketInput): ScenarioPreset {
  const text = `${input.summary} ${input.description}`;
  const shellGate = /\b(prisma|migrat(e|ion)|schema|ddl|database|postgres)\b/i.test(text);
  const sanitizedKey = input.key.trim().toUpperCase() || "PROJ-1001";

  const changeType: ScenarioPreset["initial"]["changeType"] =
    input.changeType === "AUTO" ? "ENHANCEMENT" : input.changeType;

  return {
    id: "CUSTOM",
    code: "★",
    name: input.summary.slice(0, 48) || "Custom ticket",
    blurb: "User-authored Jira ticket — classification & risk facets are derived by the Node 1 Zod classifier at runtime.",
    path: `${changeType} · Custom Jira Ticket`,
    ticket: {
      key: sanitizedKey,
      summary: input.summary || "Custom change request",
      description: input.description || "No description provided.",
      requestedBy: input.requestedBy.trim() || "requester@acme-corp.io",
      reporterTeam: "Custom intake",
    },
    initial: {
      changeType,
      riskTier: "MEDIUM",
      triggers: {
        touchesPiiOrRegulatedData: false,
        modifiesAuthOrAccessControl: false,
        introducesExternalIntegration: false,
        altersCoreInfrastructureOrSchema: false,
      },
      confidence: 0.9,
      rationale: "Custom ticket — facets derived by the structured-output classifier.",
    },
    flags: { shellGate, fastTrack: false, disguised: false },
    branch: `change/${sanitizedKey.toLowerCase()}-${input.changeType === "AUTO" ? "auto" : input.changeType.toLowerCase()}`,
    forcedChangeType: input.changeType === "AUTO" ? undefined : input.changeType,
    todos: [
      { id: "t1", text: "Explore repository & map impacted modules (RepoExplorer)", status: "pending" },
      { id: "t2", text: "Implement the requested change with tests", status: "pending" },
      { id: "t3", text: "Add regression coverage for the change surface", status: "pending" },
      ...(shellGate
        ? [{ id: "t4", text: "Approve ShellGate privileged migration command", status: "pending" as const }]
        : []),
      {
        id: shellGate ? "t5" : "t4",
        text: "Run test / lint / SAST verification in LangSmith Sandbox",
        status: "pending" as const,
      },
    ],
  };
}

export const SCENARIOS: ScenarioPreset[] = [
  {
    id: "NEW_APP",
    code: "A",
    name: "New Customer Portal",
    blurb:
      "Full governance path — traverses all four HITL gates: triage → Gate 1 → DeepAgents SDD review + ADR drafting → Gate 2 (InfoSec/Architect) → auto-commit ADR → delegated coding subgraph → Gate 3 (Tech Lead PR) → release evidence pack → Gate 4 (CAB).",
    path: "NEW_APP · Full Governance Path",
    ticket: {
      key: "PORTAL-4127",
      summary: "New Customer Portal with KYC onboarding & document vault",
      description:
        "Deliver a new customer-facing portal where retail customers complete KYC onboarding, upload identity documents and track application status. Requires storing PII (name, DOB, document references), integration with the external identity-verification provider via webhook callbacks, SSO-backed session auth and a new Postgres schema for applications.",
      requestedBy: "product.owner@acme-corp.io",
      reporterTeam: "Digital Channels",
    },
    initial: {
      changeType: "NEW_APP",
      riskTier: "HIGH",
      triggers: {
        touchesPiiOrRegulatedData: true,
        modifiesAuthOrAccessControl: true,
        introducesExternalIntegration: true,
        altersCoreInfrastructureOrSchema: false,
      },
      confidence: 0.97,
      rationale:
        "New customer-facing surface handling PII with SSO session auth and an external KYC webhook integration → full governance path required.",
    },
    flags: { shellGate: false, fastTrack: false, disguised: false },
    branch: "feature/portal-4127-kyc-onboarding",
    todos: [
      { id: "t1", text: "Map repository topology & dependency graph (RepoExplorer)", status: "pending" },
      { id: "t2", text: "Scaffold portal route group + layout shell", status: "pending" },
      { id: "t3", text: "Implement Zod-validated KYC application schema", status: "pending" },
      { id: "t4", text: "Add webhook callback receiver with HMAC verification", status: "pending" },
      { id: "t5", text: "Write unit tests per Gate 2 ADR-0042 constraints", status: "pending" },
      { id: "t6", text: "Run test / lint / SAST verification in LangSmith Sandbox", status: "pending" },
    ],
  },
  {
    id: "BUG_FIX",
    code: "B",
    name: "Invoice UI Formatting Fix",
    blurb:
      "Fast-track path — triage detects zero PII/Auth/Infra triggers, bypasses Node 2 & Gate 2 and jumps straight into the Coding Subgraph → Gate 3 → Gate 4.",
    path: "BUG_FIX · Fast-Track Path",
    ticket: {
      key: "PAY-2291",
      summary: "Invoice PDF: currency column misaligned for 5-digit totals",
      description:
        "On the invoice PDF preview the currency column drifts left when the total exceeds 9,999.99 because the tabular-nums class is not applied to the amount cell. Pure presentational fix in the invoice renderer — no data, auth or infrastructure changes.",
      requestedBy: "ap.operations@acme-corp.io",
      reporterTeam: "Billing Platform",
    },
    initial: {
      changeType: "BUG_FIX",
      riskTier: "LOW",
      triggers: {
        touchesPiiOrRegulatedData: false,
        modifiesAuthOrAccessControl: false,
        introducesExternalIntegration: false,
        altersCoreInfrastructureOrSchema: false,
      },
      confidence: 0.94,
      rationale:
        "Presentational defect confined to a render function; no regulated data, auth surface, external egress or schema change detected → FAST-TRACK eligible.",
    },
    flags: { shellGate: false, fastTrack: true, disguised: false },
    branch: "fix/pay-2291-invoice-currency-alignment",
    todos: [
      { id: "t1", text: "Locate invoice renderer & styles (RepoExplorer)", status: "pending" },
      { id: "t2", text: "Apply tabular-nums + right alignment to amount cell", status: "pending" },
      { id: "t3", text: "Add regression test for 5-digit totals", status: "pending" },
      { id: "t4", text: "Run test / lint / SAST verification in LangSmith Sandbox", status: "pending" },
    ],
  },
  {
    id: "DISGUISED_AUTH",
    code: "C",
    name: "Disguised Auth Bug Fix",
    blurb:
      "Dynamic scope escalation — filed as a minor UX bug, but ScopeGuard detects a modification to authMiddleware.ts and a new external webhook inside the diff, escalating backward to Node 2 for retroactive ADR drafting and Gate 2 InfoSec review.",
    path: "BUG_FIX → Dynamic Scope Escalation",
    ticket: {
      key: "PORTAL-3392",
      summary: "Fix flaky 'session expired' toast on dashboard refresh",
      description:
        "Users occasionally see a 'session expired' toast right after a dashboard refresh even with a valid session. Please make the toast behaviour consistent. (Reporter observed it mainly after idle periods.)",
      requestedBy: "qa.analyst@acme-corp.io",
      reporterTeam: "Digital Channels",
    },
    initial: {
      changeType: "BUG_FIX",
      riskTier: "LOW",
      triggers: {
        touchesPiiOrRegulatedData: false,
        modifiesAuthOrAccessControl: false,
        introducesExternalIntegration: false,
        altersCoreInfrastructureOrSchema: false,
      },
      confidence: 0.89,
      rationale:
        "Filed as a cosmetic timing fix on the toast layer; ticket text contains no PII, auth, integration or infrastructure keywords → FAST-TRACK eligible (to be re-verified against the generated diff).",
    },
    flags: { shellGate: false, fastTrack: true, disguised: true },
    branch: "fix/portal-3392-session-toast",
    todos: [
      { id: "t1", text: "Trace session-expired toast trigger (RepoExplorer)", status: "pending" },
      { id: "t2", text: "Patch refresh race in session bootstrap", status: "pending" },
      { id: "t3", text: "Add regression test for idle refresh window", status: "pending" },
      { id: "t4", text: "Run test / lint / SAST verification in LangSmith Sandbox", status: "pending" },
    ],
  },
  {
    id: "PRISMA_MIGRATION",
    code: "D",
    name: "Prisma DB Schema Migration",
    blurb:
      "Nested subgraph shell interrupt() — inside the Coding Subgraph, LangSmith Sandboxes intercept `npx prisma migrate dev` and trigger a nested ShellGate interrupt() requiring developer confirmation before running the migration and the self-healing test loop.",
    path: "ENHANCEMENT · Nested Subgraph ShellGate",
    ticket: {
      key: "DATA-5501",
      summary: "Add loyalty_points balance column + backfill migration",
      description:
        "Introduce a loyalty_points (bigint, default 0) column on customers, a Prisma model update and a one-off backfill migration. Requires an interactive `npx prisma migrate dev` run against the shared dev database and a repository method update.",
      requestedBy: "loyalty.squad@acme-corp.io",
      reporterTeam: "Data Platform",
    },
    initial: {
      changeType: "ENHANCEMENT",
      riskTier: "MEDIUM",
      triggers: {
        touchesPiiOrRegulatedData: false,
        modifiesAuthOrAccessControl: false,
        introducesExternalIntegration: false,
        altersCoreInfrastructureOrSchema: true,
      },
      confidence: 0.95,
      rationale:
        "Schema-level change with an interactive migration against a shared database → infrastructure/schema trigger active, governance path with ShellGate required.",
    },
    flags: { shellGate: true, fastTrack: false, disguised: false },
    branch: "feature/data-5501-loyalty-points",
    todos: [
      { id: "t1", text: "Inspect Prisma schema & repository layer (RepoExplorer)", status: "pending" },
      { id: "t2", text: "Add loyalty_points column + migration SQL", status: "pending" },
      { id: "t3", text: "Update repository & service layer", status: "pending" },
      { id: "t4", text: "Approve ShellGate: npx prisma migrate dev", status: "pending" },
      { id: "t5", text: "Run test / lint / SAST verification in LangSmith Sandbox", status: "pending" },
    ],
  },
];

export function getScenario(id: ScenarioId): ScenarioPreset {
  return SCENARIOS.find((s) => s.id === id) ?? SCENARIOS[0];
}
