/* Branch-coverage harness: exercises every interactive HITL decision path. */
import { Command } from "../lib/engine/graph";
import { Simulator } from "../lib/engine/simulator";
import { SCENARIOS } from "../lib/scenarios/presets";

type Decide = (gate: string, actions: { id: string; label: string; resume: unknown }[]) => { id: string; notes: string };

async function drive(sim: Simulator, decide: Decide, maxIter = 5000): Promise<number> {
  (sim as unknown as { speed: number }).speed = 500;
  let interrupts = 0;
  let i = 0;
  while (i++ < maxIter) {
    if (sim.status === "waiting_human" && sim.pendingInterrupt) {
      interrupts += 1;
      const choice = decide(sim.pendingInterrupt.gate, sim.pendingInterrupt.actions);
      const action = sim.pendingInterrupt.actions.find((a) => a.id === choice.id) ?? sim.pendingInterrupt.actions[0];
      sim.resume(new Command(action.resume), choice.notes);
      continue;
    }
    if (sim.status === "done") break;
    if (sim.status === "idle" || sim.status === "paused") sim.play();
    await new Promise((r) => setTimeout(r, 3));
  }
  if (sim.status !== "done") throw new Error(`run did not finish (status=${sim.status}, iter=${i})`);
  return interrupts;
}

const A = SCENARIOS[0];
const B = SCENARIOS[1];
const D = SCENARIOS[3];

const results: { name: string; ok: boolean; detail: string }[] = [];
const check = (name: string, ok: boolean, detail: string) => results.push({ name, ok, detail });

async function testRemediationAndRework() {
  const sim = new Simulator(A);
  let gate2Calls = 0;
  let gate3Calls = 0;
  await drive(sim, (gate) => {
    if (gate === "GATE_2") {
      gate2Calls += 1;
      return gate2Calls === 1
        ? { id: "remediate", notes: "Add RoPA entry + HMAC details before approval" }
        : { id: "approve", notes: "Round 2 looks good — approve" };
    }
    if (gate === "GATE_3") {
      gate3Calls += 1;
      return gate3Calls === 1
        ? { id: "rework", notes: "Add replay protection tests" }
        : { id: "merge", notes: "LGTM after rework" };
    }
    return { id: "confirm", notes: "confirmed" };
  });
  const s = sim.state;
  check(
    "gate2 remediation loop + gate3 rework",
    s.gate2RevisionCount === 1 &&
      s.coding.reworkCount === 1 &&
      s.architecture.reviewRound === 2 &&
      s.coding.diffVersion === 3 &&
      s.gates.GATE_3?.decision === "APPROVE_MERGE" &&
      gate2Calls === 2,
    `rev=${s.gate2RevisionCount} rounds=${s.architecture.reviewRound} rework=${s.coding.reworkCount} diffV=${s.coding.diffVersion} gate2Calls=${gate2Calls}`,
  );
}

async function testShellDeny() {
  const sim = new Simulator(D);
  await drive(sim, (gate) => {
    if (gate === "SHELL_GATE") return { id: "deny", notes: "DBA unavailable — defer migration" };
    if (gate === "GATE_1") return { id: "confirm", notes: "ok" };
    if (gate === "GATE_2") return { id: "approve", notes: "ok" };
    if (gate === "GATE_3") return { id: "merge", notes: "ok" };
    return { id: "approve", notes: "ok" };
  });
  const s = sim.state;
  const denyLog = sim.logs.some((l) => l.message.includes("DENY recorded"));
  check(
    "shell gate DENY continues run",
    !s.coding.shellApproved && denyLog && s.deployment !== undefined && s.gates.GATE_4?.decision === "CAB_APPROVE",
    `shellApproved=${s.coding.shellApproved} denyLog=${denyLog} deployed=${Boolean(s.deployment)}`,
  );
}

async function testOverrideAndReject() {
  // override path
  const sim1 = new Simulator(A);
  await drive(sim1, (gate) => {
    if (gate === "GATE_1") return { id: "override", notes: "reclassifying as ENHANCEMENT" };
    if (gate === "GATE_2") return { id: "approve", notes: "ok" };
    if (gate === "GATE_3") return { id: "merge", notes: "ok" };
    return { id: "approve", notes: "ok" };
  });
  // the override select defaults to first option (NEW_APP) unless selection passed —
  // resume value carries decision OVERRIDE; changeType defaults to state value at payload build.
  check(
    "gate1 OVERRIDE recorded",
    sim1.state.pathOverridden === true && sim1.state.gates.GATE_1?.decision === "OVERRIDE",
    `overridden=${sim1.state.pathOverridden} decision=${sim1.state.gates.GATE_1?.decision} type=${sim1.state.classifiedChangeType}`,
  );

  // reject path
  const sim2 = new Simulator(A);
  await drive(sim2, (gate) => {
    if (gate === "GATE_1") return { id: "reject", notes: "out of scope for this quarter" };
    return { id: "confirm", notes: "n/a" };
  });
  check(
    "gate1 REJECT terminates run",
    sim2.status === "done" &&
      sim2.state.gates.GATE_1?.decision === "REJECT" &&
      sim2.state.deployment === undefined &&
      Object.keys(sim2.state.gates).length === 1,
    `gates=${Object.keys(sim2.state.gates).join(",")} deployment=${sim2.state.deployment ?? "none"}`,
  );
}

async function testSelfHealDisabled() {
  const sim = new Simulator(B);
  sim.setSelfHeal(false);
  await drive(sim, (gate) => {
    if (gate === "GATE_3") return { id: "merge", notes: "ok" };
    return { id: "approve", notes: "ok" };
  });
  const s = sim.state;
  check(
    "self-heal disabled → single green pass",
    s.coding.selfHeal.attempt <= 1 && s.coding.tests?.failed === 0 && s.coding.diffVersion === 1 && s.deployment !== undefined,
    `attempt=${s.coding.selfHeal.attempt} failed=${s.coding.tests?.failed} diffV=${s.coding.diffVersion}`,
  );
}

async function testCabReject() {
  const sim = new Simulator(B);
  await drive(sim, (gate) => {
    if (gate === "GATE_3") return { id: "merge", notes: "ok" };
    if (gate === "GATE_4") return { id: "reject", notes: "freeze window active" };
    return { id: "approve", notes: "ok" };
  });
  check(
    "CAB_REJECT halts deployment",
    sim.state.gates.GATE_4?.decision === "CAB_REJECT" &&
      sim.state.deployment === undefined &&
      sim.status === "done",
    `gate4=${sim.state.gates.GATE_4?.decision} deployment=${sim.state.deployment ?? "none"} status=${sim.status}`,
  );
}

async function testTimeTravel() {
  const sim = new Simulator(A);
  (sim as unknown as { speed: number }).speed = 500;
  // run until Gate 2 is waiting
  let guard = 0;
  while (guard++ < 5000 && !(sim.status === "waiting_human" && sim.pendingInterrupt?.gate === "GATE_2")) {
    if (sim.status === "idle" || sim.status === "paused") sim.play();
    if (sim.status === "waiting_human" && sim.pendingInterrupt) {
      const a = sim.pendingInterrupt.actions[0];
      sim.resume(new Command(a.resume), "auto");
    }
    await new Promise((r) => setTimeout(r, 3));
  }
  const totalLogs = sim.logs.length;
  const totalCps = sim.checkpoints.length;
  const target = sim.checkpoints.find((c) => c.status === "completed" && c.nodeId === "triage");
  if (!target) throw new Error("no triage checkpoint found");
  sim.rewindTo(target);

  const ok =
    sim.status === "paused" &&
    sim.checkpoints.length === 1 &&
    sim.logs.filter((l) => !l.message.includes("time-travel")).every((l) => l.step <= target.step) &&
    sim.state.gates.GATE_2 === undefined &&
    sim.nodeStatus.gate2 === "idle" &&
    totalCps > 3 &&
    totalLogs > 20;

  // resume from rewind: run should re-execute gate1 → archReview → gate2
  sim.play();
  let g2 = 0;
  while (g2++ < 5000 && !(sim.status === "waiting_human" && sim.pendingInterrupt?.gate === "GATE_2")) {
    if (sim.status === "waiting_human" && sim.pendingInterrupt) {
      const a = sim.pendingInterrupt.actions.find((x) => x.id === "approve") ?? sim.pendingInterrupt.actions[0];
      sim.resume(new Command(a.resume), "ok");
    }
    if (sim.status === "paused") sim.play();
    await new Promise((r) => setTimeout(r, 3));
  }
  const replayed = sim.status === "waiting_human" && sim.pendingInterrupt?.gate === "GATE_2";
  check(
    "time-travel rewind + replay",
    ok && replayed,
    `rewound: logsBefore=${totalLogs}→${sim.logs.length} cps=${sim.checkpoints.length} gate2AtRewind=${sim.state.gates.GATE_2 ? "set" : "unset"} replayReachedGate2=${replayed}`,
  );
}

async function main() {
  await testRemediationAndRework();
  await testShellDeny();
  await testOverrideAndReject();
  await testSelfHealDisabled();
  await testCabReject();
  await testTimeTravel();

  let allOk = true;
  for (const r of results) {
    console.log(`${r.ok ? "PASS" : "FAIL"}  ${r.name}\n      ${r.detail}`);
    if (!r.ok) allOk = false;
  }
  console.log(allOk ? "\nALL BRANCH TESTS PASS" : "\nBRANCH FAILURES");
  process.exit(allOk ? 0 : 1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
