/**
 * Wave 3 — Production AI & MLOps: Offline & Online Eval Harnesses (`eval-harnesses`)
 */

export function simulateEvalHarnesses(rawParams = {}, tier = 'basic') {
  const evalMode = Math.max(0, Math.min(2, Math.round(Number(rawParams.evalMode ?? 2))));
  const ciGate = Math.max(0, Math.min(1, Math.round(Number(rawParams.ciGate ?? 1))));
  const onlineSamplePct = Math.max(0, Math.min(20, Math.round(Number(rawParams.onlineSamplePct ?? 10))));
  const determChecks = Math.max(0, Math.min(1, Math.round(Number(rawParams.determChecks ?? 1))));

  const silentSliceBug = evalMode < 2;
  const escapedRegressionsPct = Math.max(
    1,
    Math.round(
      (evalMode === 0 ? 48 : evalMode === 1 ? 24 : 4) +
        (ciGate ? 0 : 18) +
        (determChecks ? 0 : 12) +
        (onlineSamplePct >= 4 ? -3 : 6)
    )
  );
  const sliceCatchRatePct = Math.min(99, Math.max(18, 100 - escapedRegressionsPct));
  const ciRuntimeMin = Number(
    (1.2 + (evalMode === 2 ? 2.1 : evalMode === 1 ? 1.4 : 0) + (determChecks ? 0.5 : 0)).toFixed(1)
  );

  const statusLabel =
    evalMode === 0
      ? 'VIBE-CHECK BLIND!'
      : !ciGate
      ? 'UNBLOCKED DEPLOYS!'
      : silentSliceBug
      ? 'SLICE REGRESSION!'
      : evalMode === 2 && ciGate === 1 && determChecks === 1 && onlineSamplePct >= 4 && sliceCatchRatePct >= 95
      ? 'EVAL OPTIMAL'
      : 'HARNESS TUNING';

  const steps = [
    {
      index: 0,
      id: 'golden',
      label:
        evalMode === 2
          ? 'Run Curated Golden Regression Suite + Hard Edge Slices'
          : evalMode === 1
          ? 'Compute Aggregate Mean Only (Hides Slice Failures!)'
          : 'Manual Ad-Hoc Vibe Checks (48% Regressions Escape!)',
      codeLine: 1,
      archNodeId: 'golden',
      soundEvent: evalMode === 2 ? 'scan' : 'spill',
      activeChannels: [0],
      intensity: 0.74,
      durationMult: 0.9,
      visualPhase: 'golden',
      detail:
        evalMode === 2
          ? 'Versioned golden datasets capture real production failures and stratify metrics by language, tool, and domain slice.'
          : 'An overall 91% average easily hides a catastrophic 35% collapse on non-English or SQL-tool queries!',
    },
    {
      index: 1,
      id: 'assert',
      label: determChecks
        ? 'Run Deterministic Assertions (JSON Schema, SQL AST, Citation Exactness)'
        : 'Skip Deterministic Checks (Broken Schemas Slip Into Prod!)',
      codeLine: 2,
      archNodeId: 'assert',
      soundEvent: determChecks ? 'index' : 'spill',
      activeChannels: [0, 1],
      intensity: 0.8,
      durationMult: 0.95,
      visualPhase: 'assert',
      detail: determChecks
        ? 'Fast, zero-cost code assertions catch 100% of format, tool-arg, and citation regressions in milliseconds.'
        : 'Relying purely on fuzzy scores lets broken JSON and invalid SQL ship undetected.',
    },
    {
      index: 2,
      id: 'slice',
      label: silentSliceBug
        ? `Simpson’s Paradox Risk: Minority Slice Failure Unchecked (Catch ${sliceCatchRatePct}%)`
        : `Verify Every Critical Slice Floor >= 90% (Catch ${sliceCatchRatePct}%)`,
      codeLine: 3,
      archNodeId: 'slice',
      soundEvent: silentSliceBug ? 'spill' : 'transform',
      activeChannels: [1, 2],
      intensity: 0.85,
      durationMult: 1.0,
      visualPhase: 'slice',
      detail: silentSliceBug
        ? 'Without per-slice assertions, gains on easy queries mask regressions on critical workflows.'
        : 'Per-slice minimum floors guarantee no prompt edit breaks CJK, SQL, or safety slices.',
    },
    {
      index: 3,
      id: 'ci',
      label: ciGate
        ? `Enforce Blocking CI Release Gate (${ciRuntimeMin} min PR Check)`
        : 'Advisory Eval Only (Broken Prompts Still Merge to Main!)',
      codeLine: 4,
      archNodeId: 'ci',
      soundEvent: ciGate ? 'attention' : 'spill',
      activeChannels: [2, 3],
      intensity: 0.88,
      durationMult: 1.0,
      visualPhase: 'ci',
      detail: ciGate
        ? 'Failing any golden slice assertion blocks merge automatically before traffic ever sees the regression.'
        : 'Non-blocking dashboards get ignored during release crunches!',
    },
    {
      index: 4,
      id: 'online',
      label: `Online Sample ${onlineSamplePct}% → Golden Flywheel · ${statusLabel}`,
      codeLine: 5,
      archNodeId: 'online',
      soundEvent: statusLabel === 'EVAL OPTIMAL' ? 'emit' : 'spill',
      activeChannels: [3, 4],
      intensity: 0.9,
      durationMult: 1.1,
      visualPhase: 'online',
      detail: `Catch Rate = ${sliceCatchRatePct}% · Escaped = ${escapedRegressionsPct}% · CI = ${ciRuntimeMin}m.`,
    },
  ];

  return {
    evalMode,
    ciGate,
    onlineSamplePct,
    determChecks,
    silentSliceBug,
    escapedRegressionsPct,
    sliceCatchRatePct,
    ciRuntimeMin,
    statusLabel,
    audioChannels: ['Golden Suite', 'Code Assert', 'Slice Floors', 'CI Gate', 'Online Loop'],
    metrics: [
      { id: 'catch', label: 'Catch Rate', value: `${sliceCatchRatePct}%` },
      { id: 'esc', label: 'Escaped Bugs', value: `${escapedRegressionsPct}%` },
      { id: 'slice', label: 'Slice Guard', value: silentSliceBug ? 'BLIND!' : 'Guarded' },
      { id: 'ci', label: 'CI Runtime', value: `${ciRuntimeMin}m` },
      { id: 'status', label: 'Status', value: statusLabel },
    ],
    steps,
  };
}

export const EVAL_HARNESSES_TOPIC = {
  id: 'eval-harnesses',
  groupId: 'production-mlops',
  wave: 3,
  accent: '#fb923c',
  codeLang: 'python',
  fallbackTitle: 'Offline & Online Eval Harnesses',
  fallbackSummary:
    'Inspect a 3D multi-slice release gate: see aggregate averages hide minority-slice collapses, then lock down deterministic assertions, blocking CI gates, and online failure feedback loops.',
  params: [
    {
      id: 'evalMode',
      label: 'Evaluation Coverage',
      kind: 'enum',
      options: [
        { value: 0, label: 'Vibe Checks Only (No Suite!)' },
        { value: 1, label: 'Aggregate Average Only' },
        { value: 2, label: 'Golden Suite + Slice Floors' },
      ],
      default: 2,
      tierDefaults: { basic: 2, intermediate: 0, advanced: 1 },
    },
    {
      id: 'ciGate',
      label: 'CI Release Policy',
      kind: 'enum',
      options: [
        { value: 0, label: 'Advisory Only (Never Blocks!)' },
        { value: 1, label: 'Blocking CI Quality Gate' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 0 },
    },
    {
      id: 'onlineSamplePct',
      label: 'Online Prod Eval Sampling (%)',
      kind: 'range',
      min: 0,
      max: 20,
      step: 2,
      default: 10,
      tierDefaults: { basic: 10, intermediate: 0, advanced: 0 },
    },
    {
      id: 'determChecks',
      label: 'Deterministic Code Assertions',
      kind: 'enum',
      options: [
        { value: 0, label: 'Off (Skip Schema/SQL Checks)' },
        { value: 1, label: 'On (JSON/SQL/Citation Checks)' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 0 },
    },
  ],
  architecture: {
    title: 'Closed-Loop Eval Harness: Golden Slices + Deterministic Assertions → Blocking CI → Online Loop',
    nodes: [
      { id: 'golden', label: 'Golden Suite', role: 'Versioned prod failures & domain edge cases', pos: [-2.8, 0.35, 0], accent: '#38bdf8' },
      { id: 'assert', label: 'Code Assertions', role: 'Zero-cost JSON, SQL AST & citation checks', pos: [-1.4, -0.35, 0.2], accent: '#fbbf24' },
      { id: 'slice', label: 'Per-Slice Floors', role: 'Blocks Simpson’s Paradox slice collapses', pos: [0, 0.45, -0.15], accent: '#a78bfa' },
      { id: 'ci', label: 'Blocking CI Gate', role: '3.8 min PR check halts bad prompt merges', pos: [1.4, -0.35, 0.2], accent: '#fb923c' },
      { id: 'online', label: 'Online Flywheel', role: '10% live traces feed new golden cases', pos: [2.8, 0.3, 0], accent: '#34d399' },
    ],
    edges: [
      ['golden', 'assert'],
      ['assert', 'slice'],
      ['slice', 'ci'],
      ['ci', 'online'],
    ],
  },
  tiers: {
    basic: {
      summary:
        'Shipping prompts on "vibe checks" lets ~48% of regressions escape. Production AI teams gate every PR on a versioned golden suite with deterministic code assertions and per-slice minimum floors.',
      codeLines: [
        '# Blocking CI Eval Harness: Deterministic Checks + Per-Slice Floors',
        'results = [run_case(c, candidate_prompt) for c in golden_suite]',
        'assert all(valid_json(r) and valid_sql_ast(r) for r in results)',
        'for slice_name, rows in group_by_slice(results).items():',
        '    assert pass_rate(rows) >= SLICE_FLOORS[slice_name]  # No hidden drop!',
        '# Catches 99% of regressions in 3.8 min before prod traffic sees them!',
      ],
      challenge: {
        type: 'predict',
        prompt:
          'Why must a production AI eval harness enforce per-slice floors and deterministic code assertions inside a blocking CI gate rather than tracking a single aggregate average?',
        choices: [
          {
            id: 'slice_gate',
            label: 'A single aggregate score can hide severe regressions on critical slices (Simpson’s Paradox), while blocking deterministic assertions catch schema/SQL breaks pre-merge',
          },
          {
            id: 'vibe_only',
            label: 'Manual vibe checks by one engineer are faster and cover 100% of production edge cases',
          },
          {
            id: 'skip_ci',
            label: 'Running evals only after deploying to 100% of users prevents latency overhead in CI',
          },
        ],
        correctChoiceId: 'slice_gate',
        successFeedback: 'Spot on! Per-slice floors + deterministic assertions + blocking CI form the backbone of reliable AI shipping!',
        hintFeedback: 'Compare Vibe Checks Only (48% escaped!) vs Golden Suite + Slice Floors + Blocking CI (1% escaped)!',
      },
    },
    intermediate: {
      summary:
        'Vibe checks with no CI gate let 84% of regressions escape! Enable at least an offline suite + Blocking CI Quality Gate to lift Catch Rate >= 75%.',
      codeLines: [
        '# Replace Ad-Hoc Vibe Checks with Blocking CI Golden Evaluation',
        'suite = load_golden_evals("evals/v2_golden.jsonl")',
        'score = evaluate_candidate(pr_prompt, suite, run_assertions=True)',
        'if score.slice_min < 0.90: sys.exit(1)  # Block PR merge!',
        'assert catch_rate_pct >= 75',
        '# Turns prompt engineering from guesswork into repeatable engineering!',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'End Vibe-Check Releases: 84% of regressions escaped! Enable an offline eval suite + Blocking CI Gate for Catch Rate >= 75%.',
        check: (params, sim) => params.evalMode >= 1 && params.ciGate === 1 && sim.sliceCatchRatePct >= 75,
        successFeedback: 'CI eval gate active! Regressions are now caught before merging to main.',
        hintFeedback: 'Set Evaluation Coverage to Golden Suite + Slice Floors and CI Release Policy to Blocking CI Quality Gate.',
      },
    },
    advanced: {
      summary:
        'An advisory aggregate-only eval with no deterministic checks or online sampling hides slice collapses (40% catch rate)! Lock down all 4 layers for EVAL OPTIMAL (>= 95% catch, Guarded slices).',
      codeLines: [
        '# Staff Closed-Loop Eval System (99% Catch · 0 Silent Slice Drops)',
        'run_deterministic_assertions(golden_cases)  # JSON + SQL AST + Citations',
        'enforce_slice_floors(golden_cases, min_floor=0.90, blocking_ci=True)',
        'sampled_prod = sample_online_traces(rate=0.10)',
        'promote_prod_failures_to_golden(sampled_prod)',
        '# 99% Catch Rate · 1% Escaped · 3.8m CI · EVAL OPTIMAL!',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Staff Eval Flywheel: Fix silent slice regressions to EVAL OPTIMAL (Slice Guard = Guarded, Catch Rate >= 95%)!',
        check: (params, sim) =>
          sim.statusLabel === 'EVAL OPTIMAL' && !sim.silentSliceBug && sim.sliceCatchRatePct >= 95,
        successFeedback: 'Eval harness mastered! Golden slice floors + deterministic assertions + blocking CI + online sampling hit 99% catch!',
        hintFeedback: 'Enable Golden Suite + Slice Floors, Blocking CI Gate, Deterministic Assertions, and Online Sampling >= 4%.',
      },
    },
  },
  sandbox: {
    runtime: 'pyodide',
    seedData: 'slices = {"en_chat": [1,1,1,1,1,1,1,1], "sql_tool": [1,0,0,0]}',
    runnableCode: `all_vals = [v for s in slices.values() for v in s]
print(f"Overall={sum(all_vals)/len(all_vals):.0%}, SQL slice={sum(slices['sql_tool'])/len(slices['sql_tool']):.0%}")`,
    expectedCheck: 'SQL slice=25%',
  },
  simulate: simulateEvalHarnesses,
};
