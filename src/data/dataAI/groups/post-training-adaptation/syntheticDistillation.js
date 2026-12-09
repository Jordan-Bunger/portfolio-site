/**
 * Wave 3 — Post-Training & Adaptation: Synthetic Data & Distillation (`synthetic-distillation`)
 */

export function simulateSyntheticDistillation(rawParams = {}, tier = 'basic') {
  const distillSource = Math.max(0, Math.min(2, Math.round(Number(rawParams.distillSource ?? 2))));
  const diversityDedupe = Math.max(0, Math.min(1, Math.round(Number(rawParams.diversityDedupe ?? 1))));
  const decontamCheck = Math.max(0, Math.min(1, Math.round(Number(rawParams.decontamCheck ?? 1))));
  const studentSizeB = Math.max(0, Math.min(2, Math.round(Number(rawParams.studentSizeB ?? 1))));

  const modelCollapse = distillSource === 0 && diversityDedupe === 0;
  const benchLeakPct = decontamCheck ? 0 : 28;
  const costSpeedupX = [18.0, 9.5, 5.2][studentSizeB];

  const studentRetainPct = modelCollapse
    ? 46
    : Math.min(
        97,
        Math.max(
          45,
          Math.round(
            (distillSource === 0 ? 58 : distillSource === 1 ? 76 : 84) +
              (diversityDedupe ? 8 : -8) +
              (studentSizeB === 0 ? -4 : studentSizeB === 1 ? 3 : 5)
          )
        )
      );

  const statusLabel = modelCollapse
    ? 'MODEL COLLAPSE!'
    : !decontamCheck
    ? 'BENCHMARK LEAK!'
    : !diversityDedupe
    ? 'LOW DIVERSITY!'
    : distillSource === 2 && diversityDedupe === 1 && decontamCheck === 1 && studentRetainPct >= 93
    ? 'DISTILL OPTIMAL'
    : 'PIPELINE TUNING';

  const steps = [
    {
      index: 0,
      id: 'teacher',
      label:
        distillSource === 2
          ? 'Generate Teacher Logits + Verified Reasoning Trajectories'
          : distillSource === 1
          ? 'Run Teacher Rejection Sampling (Best-of-N Verified Outputs)'
          : 'Train Recursively on Unfiltered Self-Generated Outputs (Collapse!)',
      codeLine: 1,
      archNodeId: 'teacher',
      soundEvent: distillSource === 0 ? 'spill' : 'scan',
      activeChannels: [0],
      intensity: 0.74,
      durationMult: 0.9,
      visualPhase: 'teacher',
      detail:
        distillSource === 2
          ? 'Combining soft teacher logit KL with verified CoT traces transfers dark knowledge cleanly into small students.'
          : distillSource === 1
          ? 'Rejection sampling keeps only teacher trajectories that pass deterministic checks.'
          : 'Iterative self-training without grounding truncates distribution tails into irreversible Model Collapse!',
    },
    {
      index: 1,
      id: 'filter',
      label:
        distillSource === 0
          ? 'No Ground-Truth Filter (Errors Amplify Every Generation!)'
          : 'Apply Verifier & Reward Rejection Gate (Keep Verified Traces)',
      codeLine: 2,
      archNodeId: 'filter',
      soundEvent: distillSource === 0 ? 'spill' : 'index',
      activeChannels: [0, 1],
      intensity: 0.8,
      durationMult: 0.95,
      visualPhase: 'filter',
      detail:
        distillSource === 0
          ? 'Hallucinations compound exponentially across recursive synthetic generations.'
          : 'Execution/unit-test verification guarantees synthetic training targets are factually sound.',
    },
    {
      index: 2,
      id: 'dedupe',
      label: diversityDedupe ? 'MinHash + Semantic Deduplication (Preserves Tail Entropy)' : 'No Deduplication (Repetitive Mode Collapse!)',
      codeLine: 3,
      archNodeId: 'dedupe',
      soundEvent: diversityDedupe ? 'transform' : 'spill',
      activeChannels: [1, 2],
      intensity: 0.84,
      durationMult: 1.0,
      visualPhase: 'dedupe',
      detail: diversityDedupe
        ? 'Semantic clustering + MinHash strips near-duplicate templates so the student covers rare edge cases.'
        : 'Unfiltered synthetic dumps repeat a few high-probability phrasings and shrink vocabulary entropy!',
    },
    {
      index: 3,
      id: 'decontam',
      label: decontamCheck ? 'Run 13-Gram Benchmark Decontamination (0% Leakage)' : 'Skip Decontamination (28% Test-Set Contamination!)',
      codeLine: 4,
      archNodeId: 'decontam',
      soundEvent: decontamCheck ? 'attention' : 'spill',
      activeChannels: [2, 3],
      intensity: 0.86,
      durationMult: 1.0,
      visualPhase: 'decontam',
      detail: decontamCheck
        ? 'N-gram + embedding decontamination verifies evaluation gains reflect genuine generalization.'
        : 'Synthetic teachers can regurgitate eval benchmarks, producing fake inflated scores!',
    },
    {
      index: 4,
      id: 'student',
      label: `Distilled Student: ${studentRetainPct}% Teacher · ${costSpeedupX}× Faster · ${statusLabel}`,
      codeLine: 5,
      archNodeId: 'student',
      soundEvent: statusLabel === 'DISTILL OPTIMAL' ? 'emit' : 'spill',
      activeChannels: [3, 4],
      intensity: 0.9,
      durationMult: 1.1,
      visualPhase: 'student',
      detail: `Teacher Retain = ${studentRetainPct}% · Speedup = ${costSpeedupX}× · Bench Leak = ${benchLeakPct}%.`,
    },
  ];

  return {
    distillSource,
    diversityDedupe,
    decontamCheck,
    studentSizeB,
    modelCollapse,
    benchLeakPct,
    costSpeedupX,
    studentRetainPct,
    statusLabel,
    audioChannels: ['Teacher Trace', 'Verifier Gate', 'MinHash Dedupe', 'Decontam 13g', 'Student Core'],
    metrics: [
      { id: 'ret', label: 'Teacher Retain', value: `${studentRetainPct}%` },
      { id: 'spd', label: 'Cost Speedup', value: `${costSpeedupX}×` },
      { id: 'leak', label: 'Bench Leak', value: `${benchLeakPct}%` },
      { id: 'col', label: 'Collapse', value: modelCollapse ? 'COLLAPSE!' : 'Healthy' },
      { id: 'status', label: 'Status', value: statusLabel },
    ],
    steps,
  };
}

export const SYNTHETIC_DISTILLATION_TOPIC = {
  id: 'synthetic-distillation',
  groupId: 'post-training-adaptation',
  wave: 3,
  accent: '#fbbf24',
  codeLang: 'python',
  fallbackTitle: 'Synthetic Data & Distillation',
  fallbackSummary:
    'Watch a luminous 3D frontier Teacher distill dark knowledge through a Verifier, MinHash Dedupe, and 13-gram Decontamination sieve into a fast Student — without triggering Model Collapse.',
  params: [
    {
      id: 'distillSource',
      label: 'Distillation Signal',
      kind: 'enum',
      options: [
        { value: 0, label: 'Unfiltered Self-Loop (Collapse!)' },
        { value: 1, label: 'Teacher Rejection Sampling' },
        { value: 2, label: 'Teacher Logits + Verifier Filter' },
      ],
      default: 2,
      tierDefaults: { basic: 2, intermediate: 0, advanced: 0 },
    },
    {
      id: 'diversityDedupe',
      label: 'Diversity & Deduplication',
      kind: 'enum',
      options: [
        { value: 0, label: 'Off (Mode Collapse)' },
        { value: 1, label: 'MinHash + Semantic Dedupe' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 0 },
    },
    {
      id: 'decontamCheck',
      label: 'Benchmark Decontamination',
      kind: 'enum',
      options: [
        { value: 0, label: 'Off (28% Test Leak!)' },
        { value: 1, label: '13-Gram Decontamination' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 1, advanced: 0 },
    },
    {
      id: 'studentSizeB',
      label: 'Student Model Size',
      kind: 'enum',
      options: [
        { value: 0, label: '3B Student (18× Faster)' },
        { value: 1, label: '8B Student (9.5× Faster)' },
        { value: 2, label: '14B Student (5.2× Faster)' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 1, advanced: 0 },
    },
  ],
  architecture: {
    title: 'Production Distillation Pipeline: Teacher Logits → Verifier → Dedupe → Decontam → 8B Student',
    nodes: [
      { id: 'teacher', label: 'Frontier Teacher', role: 'Generates soft logits & CoT trajectories', pos: [-2.8, 0.35, 0], accent: '#38bdf8' },
      { id: 'filter', label: 'Verifier Rejection', role: 'Keeps only verified ground-truth traces', pos: [-1.4, -0.35, 0.2], accent: '#fbbf24' },
      { id: 'dedupe', label: 'MinHash + Sem Dedupe', role: 'Prevents tail truncation & mode collapse', pos: [0, 0.45, -0.15], accent: '#a78bfa' },
      { id: 'decontam', label: '13-Gram Decontam', role: 'Guarantees 0% eval benchmark leakage', pos: [1.4, -0.35, 0.2], accent: '#f59e0b' },
      { id: 'student', label: '8B Student (9.5×)', role: 'Retains 95% teacher quality at 1/10 cost', pos: [2.8, 0.3, 0], accent: '#34d399' },
    ],
    edges: [
      ['teacher', 'filter'],
      ['filter', 'dedupe'],
      ['dedupe', 'decontam'],
      ['decontam', 'student'],
    ],
  },
  tiers: {
    basic: {
      summary:
        'Distillation transfers a frontier teacher’s capabilities into a 10× cheaper student by pairing teacher logits/trajectories with strict verification, diversity deduplication, and decontamination.',
      defaultParams: { distillSource: 2, diversityDedupe: 1, decontamCheck: 1, studentSizeB: 1 },
      codeLines: [
        '# Verified Teacher-to-Student Distillation with Dedupe & Decontam',
        'traces = [y for y in teacher.sample(prompts, n=8) if verifier(y)]',
        'clean = minhash_semantic_dedupe(traces, sim_thresh=0.85)',
        'safe = decontaminate_ngrams(clean, eval_suites, n=13)',
        'loss = 0.5 * ce_loss(student, safe) + 0.5 * kl_div(student_logits, teacher_logits)',
        '# 8B Student retains 95% Teacher quality at 9.5x lower serving cost!',
      ],
      challenge: {
        type: 'predict',
        prompt:
          'What prevents synthetic data pipelines from suffering "Model Collapse" (loss of distribution tails and diversity)?',
        choices: [
          {
            id: 'verify_diverse',
            label: 'Grounding synthetic outputs with external verifiers, mixing real/teacher data, and enforcing semantic diversity deduplication',
          },
          {
            id: 'raw_self_loop',
            label: 'Recursively training a model solely on its own unfiltered outputs for 10 generations',
          },
          {
            id: 'skip_decontam',
            label: 'Training directly on the test-set benchmarks without decontamination',
          },
        ],
        correctChoiceId: 'verify_diverse',
        successFeedback: 'Bullseye! Grounded verification + semantic diversity keeps the student’s distribution sharp and healthy!',
        hintFeedback: 'Compare Unfiltered Self-Loop (MODEL COLLAPSE! 46%) vs Teacher Logits + Verifier + Dedupe (95%)!',
      },
    },
    intermediate: {
      summary:
        'Unfiltered recursive self-loops collapse student retention to 46%! Switch to a Teacher distillation source and enable MinHash + Semantic Dedupe to reach >= 86% retention.',
      defaultParams: { distillSource: 0, diversityDedupe: 0, decontamCheck: 1, studentSizeB: 1 },
      codeLines: [
        '# Break Model Collapse: Verified Teacher Sampling + Semantic Dedupe',
        'verified = rejection_sample(teacher, prompts, verifier=exact_oracle)',
        'diverse = semantic_dedupe(verified, minhash_bands=16)',
        'student = finetune_student(base_8b, diverse)',
        'assert not model_collapse and teacher_retain_pct >= 86',
        '# Recovers full distribution tails and boosts retention 46% -> 87%+!',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Cure Model Collapse: Unfiltered self-loop collapsed to 46%! Enable a Teacher source + Deduplication to reach Healthy status and Teacher Retain >= 86%.',
        check: (params, sim) => !sim.modelCollapse && sim.studentRetainPct >= 86,
        successFeedback: 'Model collapse cured! Verified teacher data + deduplication restored healthy tail coverage.',
        hintFeedback: 'Pick Teacher Rejection Sampling or Teacher Logits + Verifier and enable MinHash + Semantic Dedupe.',
      },
    },
    advanced: {
      summary:
        'A 3B unfiltered self-loop with no dedupe or decontamination suffers Model Collapse (46%) AND 28% benchmark leakage! Upgrade to Teacher Logits + Verifier, Dedupe, 13-gram Decontam, and >= 8B Student.',
      defaultParams: { distillSource: 0, diversityDedupe: 0, decontamCheck: 0, studentSizeB: 0 },
      codeLines: [
        '# Staff Distillation Pipeline (Zero Leak · Zero Collapse · 95% Retain)',
        'kd_data = verify_and_dedupe(teacher_logits_and_traces, sim_max=0.85)',
        'kd_data = remove_13gram_overlaps(kd_data, eval_benchmarks)',
        'student = distill_kl_ce(base="8B", dataset=kd_data, temp=2.0)',
        'assert bench_leak_pct == 0 and teacher_retain_pct >= 93',
        '# 95% Teacher Retain · 9.5x Cost Speedup · 0% Bench Leak · DISTILL OPTIMAL!',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Staff Distillation Mastery: Fix collapse + 28% benchmark leak to DISTILL OPTIMAL (Teacher Retain >= 93%, Bench Leak = 0%)!',
        check: (params, sim) =>
          sim.statusLabel === 'DISTILL OPTIMAL' &&
          sim.benchLeakPct === 0 &&
          sim.studentRetainPct >= 93,
        successFeedback: 'Distillation mastered! Verified teacher logits + dedupe + 13-gram decontam hit 95% retention with 0% leak!',
        hintFeedback: 'Enable Teacher Logits + Verifier, MinHash + Semantic Dedupe, 13-Gram Decontam, and pick 8B or 14B Student.',
      },
    },
  },
  sandbox: {
    runtime: 'pyodide',
    seedData: 'traces = ["step1: x=4", "step1: x=4", "step1: y=9", "eval_leak_13gram"]\neval_set = {"eval_leak_13gram"}',
    runnableCode: `clean = [t for t in dict.fromkeys(traces) if t not in eval_set]
print(f"Kept {len(clean)} clean decontaminated traces")`,
    expectedCheck: 'Kept 2 clean',
  },
  simulate: simulateSyntheticDistillation,
};
