/**
 * Wave 3 — Agents & Tool Use: Planning, Reflection & Self-Correction (`planning-reflection`)
 */

export function simulatePlanningReflection(rawParams = {}, tier = 'basic') {
  const planArch = Math.max(0, Math.min(2, Math.round(Number(rawParams.planArch ?? 2))));
  const verifierType = Math.max(0, Math.min(1, Math.round(Number(rawParams.verifierType ?? 1))));
  const maxReflect = Math.max(0, Math.min(6, Math.round(Number(rawParams.maxReflect ?? 2))));

  const sycophancyTrap = planArch === 2 && verifierType === 0;
  const infiniteLoopRisk = planArch === 2 && maxReflect >= 5;

  let solveRatePct;
  if (planArch === 0) {
    solveRatePct = 54;
  } else if (planArch === 1) {
    solveRatePct = verifierType ? 82 : 76;
  } else {
    if (verifierType === 0) {
      // Pure LLM self-critique degrades after 1 reflection due to sycophancy!
      solveRatePct = maxReflect === 0 ? 76 : Math.max(60, 72 - maxReflect * 2);
    } else {
      solveRatePct = maxReflect === 0 ? 82 : Math.min(96, 86 + Math.min(3, maxReflect) * 4.5);
      solveRatePct = Math.round(solveRatePct);
    }
  }

  const costMultX = Number(
    (1.0 + (planArch >= 1 ? 0.35 : 0) + (planArch === 2 ? maxReflect * 0.45 : 0)).toFixed(2)
  );

  const statusLabel =
    planArch === 0
      ? 'GREEDY MYOPIC!'
      : sycophancyTrap
      ? 'SYCOPHANCY TRAP!'
      : infiniteLoopRisk
      ? 'REFLECTION SPIRAL!'
      : planArch === 2 && verifierType === 1 && maxReflect >= 1 && maxReflect <= 3 && solveRatePct >= 92 && costMultX <= 2.8
      ? 'VERIFIED OPTIMAL'
      : 'PLANNING TUNED';

  const steps = [
    {
      index: 0,
      id: 'plan',
      label: planArch === 0 ? 'Skip Decomposition (Greedy One-Shot!)' : 'Decompose Complex Goal → Explicit Plan DAG',
      codeLine: 1,
      archNodeId: 'plan',
      soundEvent: planArch === 0 ? 'spill' : 'scan',
      activeChannels: [0],
      intensity: 0.72,
      durationMult: 0.9,
      visualPhase: 'plan',
      detail:
        planArch === 0
          ? 'Jumping straight into execution misses upstream dependencies (54% solve rate!).'
          : 'Explicit sub-task DAG exposes parallel steps and milestone checkpoints.',
    },
    {
      index: 1,
      id: 'exec',
      label: 'Execute Milestone Sub-Tasks & Emit Candidate Patch',
      codeLine: 2,
      archNodeId: 'exec',
      soundEvent: 'transform',
      activeChannels: [0, 1],
      intensity: 0.8,
      durationMult: 0.95,
      visualPhase: 'exec',
      detail: 'Sub-task execution generates code, SQL, or structured plan artifacts.',
    },
    {
      index: 2,
      id: 'verify',
      label: verifierType ? 'Run External Ground-Truth Verifier (Unit Tests / Compiler)' : 'LLM SELF-CRITIQUE ONLY: Sycophancy & False Edits!',
      codeLine: 3,
      archNodeId: 'verify',
      soundEvent: verifierType ? 'index' : 'spill',
      activeChannels: [1, 2],
      intensity: verifierType ? 0.86 : 0.95,
      durationMult: 1.0,
      visualPhase: 'verify',
      detail: verifierType
        ? 'Deterministic stack traces & test failures give exact ground-truth feedback!'
        : 'Without an external oracle, LLM self-critique frequently breaks already-correct answers!',
    },
    {
      index: 3,
      id: 'reflect',
      label: planArch === 2 ? `Bounded Reflection Retries (Max = ${maxReflect} · Cost ${costMultX}×)` : 'No Reflection Loop',
      codeLine: 4,
      archNodeId: 'reflect',
      soundEvent: infiniteLoopRisk ? 'spill' : 'attention',
      activeChannels: [2, 3],
      intensity: 0.85,
      durationMult: 1.0,
      visualPhase: 'reflect',
      detail: infiniteLoopRisk
        ? `${maxReflect} retries spiral cost to ${costMultX}× with diminishing returns — cap at 2–3!`
        : `Targeted retries guided by verifier traces lift solve rate to ${solveRatePct}%.`,
    },
    {
      index: 4,
      id: 'eval',
      label: `Planner Status: ${statusLabel} (Solve ${solveRatePct}%)`,
      codeLine: 5,
      archNodeId: 'eval',
      soundEvent: statusLabel === 'VERIFIED OPTIMAL' ? 'emit' : 'spill',
      activeChannels: [3, 4],
      intensity: 0.9,
      durationMult: 1.1,
      visualPhase: 'eval',
      detail: `Solve Rate = ${solveRatePct}% · Cost = ${costMultX}× · External Oracle = ${verifierType ? 'YES' : 'NO'}.`,
    },
  ];

  return {
    planArch,
    verifierType,
    maxReflect,
    sycophancyTrap,
    infiniteLoopRisk,
    solveRatePct,
    costMultX,
    statusLabel,
    audioChannels: ['Plan DAG', 'Execute', 'Oracle Test', 'Reflect Cap', 'Solve Gate'],
    metrics: [
      { id: 'solve', label: 'Solve Rate', value: `${solveRatePct}%` },
      { id: 'cost', label: 'Cost Mult', value: `${costMultX}×` },
      { id: 'oracle', label: 'Verifier', value: verifierType ? 'External' : 'Self-Only!' },
      { id: 'cap', label: 'Retry Cap', value: `${maxReflect}` },
      { id: 'status', label: 'Status', value: statusLabel },
    ],
    steps,
  };
}

export const PLANNING_REFLECTION_TOPIC = {
  id: 'planning-reflection',
  groupId: 'agents-tool-use',
  wave: 3,
  accent: '#fb7185',
  codeLang: 'python',
  fallbackTitle: 'Planning, Reflection & Self-Correction',
  fallbackSummary:
    'Trace a 3D Plan-and-Execute DAG branching into an external Verifier Oracle: see why pure LLM self-critique fails via sycophancy, and cap reflection retries at 2–3.',
  params: [
    {
      id: 'planArch',
      label: 'Planning Architecture',
      kind: 'enum',
      options: [
        { value: 0, label: 'Greedy Single-Pass (54%)' },
        { value: 1, label: 'Plan-and-Execute DAG' },
        { value: 2, label: 'Plan + Verifier Reflection' },
      ],
      default: 2,
      tierDefaults: { basic: 2, intermediate: 0, advanced: 2 },
    },
    {
      id: 'verifierType',
      label: 'Feedback Oracle',
      kind: 'enum',
      options: [
        { value: 0, label: 'LLM Self-Critique (Sycophantic!)' },
        { value: 1, label: 'External Tests / Compiler Oracle' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 0 },
    },
    {
      id: 'maxReflect',
      label: 'Max Reflection Retries',
      kind: 'range',
      min: 0,
      max: 6,
      step: 1,
      default: 2,
      tierDefaults: { basic: 2, intermediate: 2, advanced: 6 },
    },
  ],
  architecture: {
    title: 'Plan-and-Execute DAG with Deterministic Verifier-Guided Reflection',
    nodes: [
      { id: 'plan', label: 'Task Plan DAG', role: 'Breaks goal into ordered verifiable steps', pos: [-2.6, 0.5, 0], accent: '#38bdf8' },
      { id: 'exec', label: 'Step Executor', role: 'Generates candidate patch / query / output', pos: [-1.25, -0.3, 0.4], accent: '#fb7185' },
      { id: 'verify', label: 'External Test Oracle', role: 'Unit tests / linter provide ground truth', pos: [0.05, 0.45, -0.3], accent: '#fbbf24' },
      { id: 'reflect', label: 'Bounded Retry (<=3)', role: 'Fixes exact traceback without cost spiral', pos: [1.35, -0.25, 0.35], accent: '#a78bfa' },
      { id: 'eval', label: '95% Verified Output', role: 'High accuracy at <= 2.3× inference cost', pos: [2.65, 0.4, 0], accent: '#34d399' },
    ],
    edges: [
      ['plan', 'exec'],
      ['exec', 'verify'],
      ['verify', 'reflect'],
      ['reflect', 'eval'],
    ],
  },
  tiers: {
    basic: {
      summary:
        'Complex tasks fail in a greedy single pass. Plan-and-Execute builds an explicit DAG, while external deterministic verifiers (unit tests, compilers) enable genuine self-correction.',
      codeLines: [
        '# Verifier-Guided Plan-and-Execute with Bounded Retries (<= 3)',
        'plan = planner.decompose(goal)',
        'for attempt in range(max_reflect + 1):',
        '    patch = executor.run(plan, prev_errors=errors)',
        '    ok, errors = run_external_unit_tests(patch)  # Ground-truth oracle!',
        '    if ok: return patch  # 95% solve rate at ~2.25x cost!',
      ],
      challenge: {
        type: 'predict',
        prompt:
          'Why does reflection paired with an external verifier (unit tests, SQL engine, compiler) vastly outperform pure LLM self-critique?',
        choices: [
          { id: 'ext_oracle', label: 'External deterministic verifiers (unit tests, compilers, SQL engines) provide ground-truth error signals, whereas pure LLM self-critique suffers from sycophancy and false corrections' },
          { id: 'zero_tokens', label: 'External verifiers eliminate all LLM token generation' },
          { id: 'more_loops', label: 'Pure LLM self-critique cannot run more than 1 turn' },
        ],
        correctChoiceId: 'ext_oracle',
        successFeedback: 'Spot on! Without grounded external feedback, LLMs often hallucinate flaws into correct solutions!',
        hintFeedback: 'Switch Feedback Oracle between LLM Self-Critique (SYCOPHANCY TRAP!) and External Tests Oracle!',
      },
    },
    intermediate: {
      summary:
        'Greedy Single-Pass stalls at 54% solve rate! Upgrade to Plan + Verifier Reflection backed by an External Tests Oracle to cross 85% solve rate.',
      codeLines: [
        '# Replace Greedy Single-Pass with External-Oracle Reflection',
        'subtasks = generate_dag_plan(task)',
        'candidate = execute_subtasks(subtasks)',
        'passed, trace = pytest_sandbox.verify(candidate)',
        'if not passed: candidate = repair_from_trace(candidate, trace)',
        '# Lifts complex SWE / Data task solve rate from 54% -> 95%!',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Beat Greedy Myopia: Single-Pass stalled at 54%! Achieve Solve Rate >= 85% with zero Sycophancy Trap.',
        check: (params, sim) => sim.solveRatePct >= 85 && !sim.sycophancyTrap,
        successFeedback: 'Verified planning active! Plan DAG + External Oracle lifted solve rate past 85%.',
        hintFeedback: 'Choose Plan + Verifier Reflection, select External Tests / Compiler Oracle, and Max Retries >= 1.',
      },
    },
    advanced: {
      summary:
        'LLM Self-Critique with 6 retries hits BOTH Sycophancy Trap (60% solve!) and Reflection Spiral (4.05× cost!). Switch to External Oracle and cap retries at 2–3.',
      codeLines: [
        '# Staff Bounded Verifier-Guided Reflection (Cap = 2–3 Retries)',
        'MAX_REFLECT = 2  # Sweet spot before diminishing returns!',
        'for step in range(MAX_REFLECT + 1):',
        '    out = execute_plan(dag, feedback=oracle_trace)',
        '    ok, oracle_trace = external_oracle.check(out)',
        '    if ok: return out  # 95% solve · 2.25x cost · Zero spiral!',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Staff Reflection Tuning: Cure Sycophancy Trap & 4.05× Cost Spiral to VERIFIED OPTIMAL (Solve >= 92%, Cost <= 2.8×, Retry Cap 1–3)!',
        check: (params, sim) =>
          sim.planArch === 2 &&
          sim.verifierType === 1 &&
          sim.maxReflect >= 1 &&
          sim.maxReflect <= 3 &&
          !sim.sycophancyTrap &&
          !sim.infiniteLoopRisk &&
          sim.solveRatePct >= 92 &&
          sim.costMultX <= 2.8 &&
          sim.statusLabel === 'VERIFIED OPTIMAL',
        successFeedback: 'Verified reflection optimal! External Oracle + bounded 2–3 retries achieved 95% solve at <= 2.7× cost.',
        hintFeedback: 'Keep Plan + Verifier Reflection; switch Oracle to External Tests and lower Max Retries to 2 or 3.',
      },
    },
  },
  sandbox: {
    runtime: 'pyodide',
    seedData: 'attempts = [(False, "ZeroDivisionError"), (True, "OK")]',
    runnableCode: `for i, (ok, msg) in enumerate(attempts, 1):
    if ok:
        print(f"Oracle passed on attempt {i}: {msg}"); break`,
    expectedCheck: 'Oracle passed on attempt 2',
  },
  simulate: simulatePlanningReflection,
};

export default PLANNING_REFLECTION_TOPIC;
