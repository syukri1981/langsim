/**
 * Node 1 — Scope & Risk Triage classifier.
 *
 * Models a LangChain structured-output pipeline: the ticket is parsed with a
 * Zod schema, feature facets are extracted, and a classifier (deterministic
 * heuristics offline, live LLM when enabled) emits a validated
 * ClassificationResult. Zod guarantees the graph never receives a malformed
 * classification — exactly like withStructuredOutput() in production.
 */

import { z } from "zod";
import type { ChangeType, JiraTicket, RiskTriggers, RiskTier, ScenarioPreset } from "@/lib/types";

export const RiskTriggersSchema = z.object({
  touchesPiiOrRegulatedData: z.boolean(),
  modifiesAuthOrAccessControl: z.boolean(),
  introducesExternalIntegration: z.boolean(),
  altersCoreInfrastructureOrSchema: z.boolean(),
});

export const ClassificationSchema = z.object({
  classifiedChangeType: z.enum(["NEW_APP", "ENHANCEMENT", "BUG_FIX", "EMERGENCY_HOTFIX"]),
  riskTier: z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]),
  riskTriggers: RiskTriggersSchema,
  confidence: z.number().min(0).max(1),
  rationale: z.string().min(1),
});

export type ClassificationResult = z.infer<typeof ClassificationSchema>;

const PII_PATTERNS =
  /\b(pii|gdpr|kyc|personally identifiable|social security|ssn|date of birth|dob|passport|identity document|customer data|email address|bank account)\b/i;
const AUTH_PATTERNS =
  /\b(auth|authentication|authorization|sso|oauth|oidc|login|logout|password|session|permission|rbac|acl|middleware|token)\b/i;
const EXTERNAL_PATTERNS =
  /\b(webhook|third[- ]party|external (api|provider|integration)|outbound (api|call)|partner api|callback url|egress)\b/i;
const SCHEMA_PATTERNS =
  /\b(prisma|migrate|migration|schema|database|postgres|ddl|backfill|infrastructure|terraform|kubernetes|deploy pipeline)\b/i;

const FIX_PATTERNS = /\b(fix|bug|error|typo|regression|flaky|broken|patch)\b/i;
const HOTFIX_PATTERNS = /\b(urgent|hotfix|production down|p0|sev-?1|outage|immediately)\b/i;
const FEATURE_PATTERNS = /\b(new|add|feature|portal|service|endpoint|module|deliver)\b/i;

function scorePatterns(text: string, re: RegExp): { hits: string[]; matched: boolean } {
  const hits: string[] = [];
  let m: RegExpExecArray | null;
  const global = new RegExp(re.source, "gi");
  while ((m = global.exec(text)) !== null) {
    hits.push(m[0].toLowerCase());
    if (hits.length >= 6) break;
  }
  return { hits: [...new Set(hits)], matched: hits.length > 0 };
}

/**
 * Deterministic classifier used in simulation mode (and as the offline
 * fallback when a live endpoint is unavailable).
 */
export function classifyTicket(
  ticket: JiraTicket,
  forced?: { changeType?: ChangeType; riskTier?: RiskTier; triggers?: RiskTriggers; confidence?: number; rationale?: string },
): ClassificationResult {
  if (forced) {
    const result: ClassificationResult = {
      classifiedChangeType: forced.changeType ?? "ENHANCEMENT",
      riskTier: forced.riskTier ?? "MEDIUM",
      riskTriggers: forced.triggers ?? {
        touchesPiiOrRegulatedData: false,
        modifiesAuthOrAccessControl: false,
        introducesExternalIntegration: false,
        altersCoreInfrastructureOrSchema: false,
      },
      confidence: forced.confidence ?? 0.9,
      rationale: forced.rationale ?? "Preset classification.",
    };
    return ClassificationSchema.parse(result);
  }

  const text = `${ticket.summary}\n${ticket.description}`;
  const pii = scorePatterns(text, PII_PATTERNS);
  const auth = scorePatterns(text, AUTH_PATTERNS);
  const ext = scorePatterns(text, EXTERNAL_PATTERNS);
  const schema = scorePatterns(text, SCHEMA_PATTERNS);

  const triggers: RiskTriggers = {
    touchesPiiOrRegulatedData: pii.matched,
    modifiesAuthOrAccessControl: auth.matched,
    introducesExternalIntegration: ext.matched,
    altersCoreInfrastructureOrSchema: schema.matched,
  };

  let changeType: ChangeType = "ENHANCEMENT";
  if (HOTFIX_PATTERNS.test(text)) changeType = "EMERGENCY_HOTFIX";
  else if (FIX_PATTERNS.test(text) && !FEATURE_PATTERNS.test(ticket.summary)) changeType = "BUG_FIX";
  else if (FEATURE_PATTERNS.test(text) && !FIX_PATTERNS.test(text)) changeType = "NEW_APP";
  else if (FEATURE_PATTERNS.test(text) && FIX_PATTERNS.test(text)) changeType = "ENHANCEMENT";

  const score =
    (triggers.touchesPiiOrRegulatedData ? 3 : 0) +
    (triggers.modifiesAuthOrAccessControl ? 3 : 0) +
    (triggers.introducesExternalIntegration ? 2 : 0) +
    (triggers.altersCoreInfrastructureOrSchema ? 2 : 0);

  let riskTier: RiskTier = "LOW";
  if (score >= 7) riskTier = "CRITICAL";
  else if (score >= 5) riskTier = "HIGH";
  else if (score >= 2) riskTier = "MEDIUM";
  if (changeType === "EMERGENCY_HOTFIX" && riskTier === "LOW") riskTier = "MEDIUM";

  const active = (Object.keys(triggers) as (keyof RiskTriggers)[]).filter((k) => triggers[k]);
  const rationale =
    active.length === 0
      ? `No regulated-data, auth, external-integration or schema facets matched "${ticket.summary}". Change classified as ${changeType} with ${riskTier} residual risk.`
      : `Matched facets [${active.join(", ")}] via structured-output classifier (keywords: ${[...pii.hits, ...auth.hits, ...ext.hits, ...schema.hits].slice(0, 6).join(", ")}). Classified ${changeType} with ${riskTier} residual risk.`;

  return ClassificationSchema.parse({
    classifiedChangeType: changeType,
    riskTier,
    riskTriggers: triggers,
    confidence: Math.min(0.98, 0.72 + active.length * 0.06),
    rationale,
  });
}

export function countTriggers(t: RiskTriggers): number {
  return Object.values(t).filter(Boolean).length;
}

/** Classification entry-point used by Node 1 and by initial state creation. */
export function classifyForPreset(preset: ScenarioPreset, ticket: JiraTicket): ClassificationResult {
  const base = classifyTicket(ticket, preset.id === "CUSTOM" ? undefined : preset.initial);
  if (preset.forcedChangeType) {
    return ClassificationSchema.parse({ ...base, classifiedChangeType: preset.forcedChangeType });
  }
  return base;
}
