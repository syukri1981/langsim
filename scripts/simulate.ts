/* Headless smoke-test: drives all 4 scenarios through the engine, auto-approving HITL gates. */
import { Command } from "../lib/engine/graph";
import { Simulator } from "../lib/engine/simulator";
import { SCENARIOS } from "../lib/scenarios/presets";

const APPROVE_FIRST = new Set([
  "CONFIRM_PATH",
  "APPROVE",
  "ALLOW_ONCE",
  "APPROVE_MERGE",
  "CAB_APPROVE",
]);

async function run(id: string): Promise<{ ok: boolean; info: string; seconds: number }> {
  const preset = SCENARIOS.find((s) => s.id === id)!;
  const sim = new Simulator(preset);
  (sim as unknown as { speed: number }).speed = 500;
  const t0 = Date.now();
  let interrupts = 0;
  let iterations = 0;

  while (iterations++ < 4000) {
    if (sim.status === "waiting_human" && sim.pendingInterrupt) {
      interrupts += 1;
      const gate = sim.pendingInterrupt.gate;
      const action =
        sim.pendingInterrupt.actions.find((a) => APPROVE_FIRST.has(a.id)) ??
        sim.pendingInterrupt.actions[0];
      if (!action) throw new Error(`no actions on ${gate}`);
      sim.resume(new Command(action.resume), `auto-approved ${gate} by harness`);
      continue;
    }
    if (sim.status === "done") break;
    if (sim.status === "idle" || sim.status === "paused") sim.play();
    await new Promise((r) => setTimeout(r, 5));
  }

  const seconds = (Date.now() - t0) / 1000;
  const s = sim.state;
  const artifacts = sim.artifacts.map((a) => a.path);
  const skipped = Object.entries(sim.nodeStatus)
    .filter(([, v]) => v === "skipped")
    .map(([k]) => k);
  const waiting = Object.entries(sim.nodeStatus)
    .filter(([, v]) => v === "waiting")
    .map(([k]) => k);

  const lines: string[] = [];
  lines.push(`status=${sim.status} interrupts=${interrupts} steps=${sim.checkpoints.length} spans=${sim.spans.length} logs=${sim.logs.length} in ${seconds}s`);
  lines.push(`  changeType=${s.classifiedChangeType} risk=${s.riskTier} fastTrack=${s.fastTrackEligible} gates=${Object.keys(s.gates).join(",") || "none"}`);
  lines.push(`  adr=${s.architecture.adrCommit?.sha ?? "none"} prSha=${s.coding.prSha} phase=${s.coding.phase} selfHeal=${s.coding.selfHeal.attempt} escalated=${s.scope.escalated}`);
  lines.push(`  artifacts(${artifacts.length}): ${artifacts.join(" ")}`);
  lines.push(`  skipped nodes: ${skipped.join(",") || "none"} | waiting: ${waiting.join(",") || "none"}`);
  lines.push(`  deployment: ${s.deployment?.releaseTag ?? "none"} | CR: ${s.evidence?.changeRequest.number ?? "none"}`);

  const errors = sim.logs.filter((l) => l.level === "error" && l.node === "engine");
  if (errors.length) lines.push(`  ENGINE ERRORS: ${errors.map((e) => e.message).join(" | ")}`);

  const ok =
    sim.status === "done" &&
    errors.length === 0 &&
    interrupts >= 2 &&
    waiting.length === 0 &&
    Boolean(s.deployment) &&
    Boolean(s.coding.diff) &&
    sim.spans.length > 5;

  return { ok, info: lines.join("\n"), seconds };
}

async function main() {
  let allOk = true;
  for (const preset of SCENARIOS) {
    const { ok, info } = await run(preset.id);
    console.log(`\n=== ${preset.code}. ${preset.name} [${preset.id}] → ${ok ? "PASS" : "FAIL"}`);
    console.log(info);
    if (!ok) allOk = false;
  }
  console.log(`\n${allOk ? "ALL SCENARIOS PASS" : "FAILURES DETECTED"}`);
  process.exit(allOk ? 0 : 1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
