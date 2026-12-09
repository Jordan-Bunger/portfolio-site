/**
 * Wave 3 — Production AI & MLOps: LLM-as-a-Judge & Rubric Calibration (`llm-as-a-judge`)
 */

export function simulateLlmAsJudge(rawParams = {}, tier = 'basic') {
  const rubricDesign = Math.max(0, Math.min(1, Math.round(Number(rawParams.rubricDesign ?? 1))));
  const posSwap = Math.max(0, Math.min(1, Math.round(Number(rawParams.posSwap ?? 1))));
  const cotFirst = Math.max(0, Math.min(1, Math.round(Number(rawParams.cotFirst ?? 1))));
  const humanCalib = Math.max(0, Math.min(1, Math.round(Number(rawParams.humanCalib ?? 1))));

  const cohenKappa = Number(
    Math.min(
      0.91,
      Math.max(
        0.22,
        0.24 + (rubricDesign ? 0.22 : 0) + (posSwap ? 0.16 : 0) + (cotFirst ? 0.14 : 0) + (humanCalib ? 0.15 : 0)
      )
    ).toFixed(2)
  );
  const positionBiasPct = posSwap ? 2 : 34;
  const verbosityBiasPct = rubricDesign && cotFirst ? 4 : 29;

  const statusLabel = !posSwap
    ? 'POSITION BIASED!'
    : !rubricDesign
    ? 'NOISY RUBRIC!'
    : !humanCalib
    ? 'UNCALIBRATED!'
    : cohenKappa >= 0.85 && positionBiasPct <= 5 && verbosityBiasPct <= 6
    ? 'JUDGE CALIBRATED'
    : 'RUBRIC TUNING';

  const steps = [
    {
      index: 0,
      id: 'rubric',
      label: rubricDesign
        ? 'Load Anchored Binary / 3-Point Rubric (Explicit Pass/Fail Criteria)'
        : 'Prompt Vague 1–10 Rating Scale (High Variance & Verbosity Bias!)',
      codeLine: 1,
      archNodeId: 'rubric',
      soundEvent: rubricDesign ? 'scan' : 'spill',
      activeChannels: [0],
      intensity: 0.74,
      durationMult: 0.9,
      visualPhase: 'rubric',
      detail: rubricDesign
        ? 'Concrete 0/1/2 behavioral anchors dramatically reduce inter-run variance compared to arbitrary 1–10 scores.'
        : 'LLMs treat 1–10 scales inconsistently and reward longer verbose answers by +29%!',
    },
    {
      index: 1,
      id: 'swap',
      label: posSwap
        ? `Evaluate Both (A, B) & Swapped (B, A) Orders (Pos Bias = ${positionBiasPct}%)`
        : `Single Fixed (A, B) Order (34% Position Bias Toward Slot A!)`,
      codeLine: 2,
      archNodeId: 'swap',
      soundEvent: posSwap ? 'index' : 'spill',
      activeChannels: [0, 1],
      intensity: posSwap ? 0.8 : 0.96,
      durationMult: 0.95,
      visualPhase: 'swap',
      detail: posSwap
        ? 'Swapping candidate positions and declaring a Tie on inconsistent flips neutralizes primacy/recency bias.'
        : 'Judges systematically favor whichever response appears first in the prompt!',
    },
    {
      index: 2,
      id: 'cot',
      label: cotFirst
        ? 'Generate Structured Critique BEFORE Emitting Final Verdict Token'
        : 'Emit Numeric Score First (Post-Hoc Rationalization!)',
      codeLine: 3,
      archNodeId: 'cot',
      soundEvent: cotFirst ? 'transform' : 'spill',
      activeChannels: [1, 2],
      intensity: 0.84,
      durationMult: 1.0,
      visualPhase: 'cot',
      detail: cotFirst
        ? 'Forcing evidence extraction before the JSON verdict field raises judge accuracy & human agreement.'
        : 'Once the first token commits to a score, autoregressive decoding only justifies its snap judgment.',
    },
    {
      index: 3,
      id: 'calib',
      label: humanCalib
        ? `Calibrate Judge Against 200 Expert Human Labels (Cohen κ = ${cohenKappa})`
        : `Uncalibrated Judge (Unknown Human Alignment · κ = ${cohenKappa})`,
      codeLine: 4,
      archNodeId: 'calib',
      soundEvent: humanCalib ? 'attention' : 'spill',
      activeChannels: [2, 3],
      intensity: 0.88,
      durationMult: 1.0,
      visualPhase: 'calib',
      detail: humanCalib
        ? 'Measuring Cohen’s κ against SMEs proves the automated judge tracks real human judgment (κ >= 0.80).'
        : 'Never trust an uncalibrated LLM judge — it can silently diverge from your domain experts!',
    },
    {
      index: 4,
      id: 'eval',
      label: `Judge Calibration: ${statusLabel} (Cohen κ = ${cohenKappa})`,
      codeLine: 5,
      archNodeId: 'eval',
      soundEvent: statusLabel === 'JUDGE CALIBRATED' ? 'emit' : 'spill',
      activeChannels: [3, 4],
      intensity: 0.9,
      durationMult: 1.1,
      visualPhase: 'eval',
      detail: `Cohen κ = ${cohenKappa} · Position Bias = ${positionBiasPct}% · Verbosity Bias = ${verbosityBiasPct}%.`,
    },
  ];

  return {
    rubricDesign,
    posSwap,
    cotFirst,
    humanCalib,
    cohenKappa,
    positionBiasPct,
    verbosityBiasPct,
    statusLabel,
    audioChannels: ['Anchored Rubric', 'Position Swap', 'CoT-First', 'Human κ', 'Verdict Gate'],
    metrics: [
      { id: 'kap', label: 'Cohen κ', value: `${cohenKappa}` },
      { id: 'pos', label: 'Pos Bias', value: `${positionBiasPct}%` },
      { id: 'verb', label: 'Verbosity Bias', value: `${verbosityBiasPct}%` },
      { id: 'cal', label: 'Human Calib', value: humanCalib ? '200 SMEs' : 'None!' },
      { id: 'status', label: 'Status', value: statusLabel },
    ],
    steps,
  };
}

export const LLM_AS_JUDGE_TOPIC = {
  id: 'llm-as-a-judge',
  groupId: 'production-mlops',
  wave: 3,
  accent: '#fb923c',
  codeLang: 'python',
  fallbackTitle: 'LLM-as-a-Judge & Rubric Calibration',
  fallbackSummary:
    'Balance a 3D pairwise A/B judicial scale: eliminate 34% position bias via order swapping, enforce CoT-before-verdict anchored rubrics, and calibrate Cohen’s κ >= 0.85 against human SMEs.',
  params: [
    {
      id: 'rubricDesign',
      label: 'Rubric Granularity',
      kind: 'enum',
      options: [
        { value: 0, label: 'Vague 1–10 Scale (Noisy!)' },
        { value: 1, label: 'Anchored Binary / 3-Point' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 0 },
    },
    {
      id: 'posSwap',
      label: 'Pairwise Order Debiasing',
      kind: 'enum',
      options: [
        { value: 0, label: 'Fixed A/B (34% Pos Bias!)' },
        { value: 1, label: 'Swapped A/B + Tie Gate' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 0 },
    },
    {
      id: 'cotFirst',
      label: 'Reasoning Order',
      kind: 'enum',
      options: [
        { value: 0, label: 'Score Before Critique' },
        { value: 1, label: 'CoT Critique Before Score' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 0 },
    },
    {
      id: 'humanCalib',
      label: 'Human SME Calibration',
      kind: 'enum',
      options: [
        { value: 0, label: 'Uncalibrated (No Human Set)' },
        { value: 1, label: 'Calibrated vs 200 SME Labels' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 1, advanced: 0 },
    },
  ],
  architecture: {
    title: 'Calibrated LLM-as-a-Judge: Anchored Rubric + Position Swap + CoT-First → Cohen κ >= 0.85',
    nodes: [
      { id: 'rubric', label: 'Anchored Rubric', role: 'Concrete Pass/Fail criteria cut verbosity bias', pos: [-2.8, 0.35, 0], accent: '#38bdf8' },
      { id: 'swap', label: 'A/B Position Swap', role: 'Runs (A,B) & (B,A) — drops pos bias 34%→2%', pos: [-1.4, -0.35, 0.2], accent: '#fbbf24' },
      { id: 'cot', label: 'CoT-Before-Score', role: 'Cites rubric evidence prior to verdict JSON', pos: [0, 0.45, -0.15], accent: '#a78bfa' },
      { id: 'calib', label: '200 SME Calibration', role: 'Audits agreement via Cohen’s κ >= 0.85', pos: [1.4, -0.35, 0.2], accent: '#fb923c' },
      { id: 'eval', label: 'κ = 0.91 Judge', role: 'Scalable, trustworthy automated evaluation', pos: [2.8, 0.3, 0], accent: '#34d399' },
    ],
    edges: [
      ['rubric', 'swap'],
      ['swap', 'cot'],
      ['cot', 'calib'],
      ['calib', 'eval'],
    ],
  },
  tiers: {
    basic: {
      summary:
        'Naive LLM judges suffer 34% position bias and 29% verbosity bias. Reliable judges pair anchored binary/3-point rubrics, A/B position swapping, CoT-before-verdict schemas, and Cohen’s κ human calibration.',
      codeLines: [
        '# Debiased Pairwise LLM-as-a-Judge with Position Swap & CoT-First',
        'class JudgeOut(BaseModel): critique: str; winner: Literal["A","B","TIE"]',
        'v1 = judge(rubric, cand_a, cand_b, schema=JudgeOut).winner',
        'v2 = flip(judge(rubric, cand_b, cand_a, schema=JudgeOut).winner)',
        'final = v1 if v1 == v2 else "TIE"  # Neutralizes 34% position bias!',
        'assert cohen_kappa(judge_preds, human_200) >= 0.85  # κ = 0.91!',
      ],
      challenge: {
        type: 'predict',
        prompt:
          'How do production teams make LLM-as-a-Judge evaluations trustworthy instead of noisy, biased scores?',
        choices: [
          {
            id: 'debias_kappa',
            label: 'Use concrete anchored rubrics, swap A/B candidate order, require critique before score, and validate Cohen’s κ against human labels',
          },
          {
            id: 'scale_100',
            label: 'Ask the judge for a floating-point score from 0.00 to 100.00 with zero rubric instructions',
          },
          {
            id: 'same_model',
            label: 'Always let the exact same model grade its own answers without human calibration',
          },
        ],
        correctChoiceId: 'debias_kappa',
        successFeedback: 'Bullseye! Anchored rubrics + position swapping + CoT-first + human κ calibration lift agreement to 0.91!',
        hintFeedback: 'Compare Fixed A/B (34% Pos Bias!) vs Swapped A/B + Anchored Rubric (2% Bias, κ = 0.91)!',
      },
    },
    intermediate: {
      summary:
        'A vague 1–10 rubric with fixed A/B order stalls at κ = 0.39 and 34% position bias! Enable Anchored Rubric and Swapped A/B + Tie Gate to reach κ >= 0.72 and Pos Bias <= 5%.',
      codeLines: [
        '# Cure 34% Position Bias & Low Human Agreement (κ = 0.39 -> 0.77+)',
        'rubric = load_anchored_3pt_rubric("accuracy_groundedness_v2")',
        'verdict = pairwise_swap_judge(cand_a, cand_b, rubric=rubric)',
        'assert position_bias_pct <= 5 and cohen_kappa >= 0.72',
        '# Cuts position bias 34% -> 2% immediately!',
        'print(f"Calibrated κ={cohen_kappa}, PosBias={position_bias_pct}%")',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Eliminate Position Bias: Fixed 1–10 grading hit κ = 0.39 & 34% bias! Achieve Cohen κ >= 0.72 and Pos Bias <= 5%.',
        check: (params, sim) => sim.cohenKappa >= 0.72 && sim.positionBiasPct <= 5,
        successFeedback: 'Judge debiased! Position swapping + anchored rubric lifted Cohen κ past 0.75 with 2% bias.',
        hintFeedback: 'Enable Anchored Binary / 3-Point Rubric and Swapped A/B + Tie Gate.',
      },
    },
    advanced: {
      summary:
        'An uncalibrated 1–10 fixed-order score-first judge collapses to κ = 0.24 (near random)! Enable all 4 calibration pillars to reach JUDGE CALIBRATED (κ >= 0.85, Pos Bias <= 5%).',
      codeLines: [
        '# Staff Calibrated Judge Pipeline (κ = 0.91 · 2% Pos · 4% Verbosity)',
        'judge = PairwiseJudge(rubric="anchored_3pt", cot_first=True, swap=True)',
        'kappa = compute_cohen_kappa(judge.run(sme_200), sme_200.labels)',
        'assert kappa >= 0.85 and pos_bias_pct <= 5 and verbosity_bias <= 6',
        '# Ready to gate nightly regression & online quality monitoring!',
        'assert status == "JUDGE CALIBRATED"',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Staff Judge Calibration: Upgrade κ = 0.24 noisy judge to JUDGE CALIBRATED (Cohen κ >= 0.85, Pos Bias <= 5%)!',
        check: (params, sim) =>
          sim.statusLabel === 'JUDGE CALIBRATED' && sim.cohenKappa >= 0.85 && sim.positionBiasPct <= 5,
        successFeedback: 'LLM-as-a-Judge mastered! All 4 debiasing pillars achieved κ = 0.91 with <= 4% bias!',
        hintFeedback: 'Enable Anchored Rubric, Swapped A/B + Tie Gate, CoT Critique Before Score, and 200 SME Calibration.',
      },
    },
  },
  sandbox: {
    runtime: 'pyodide',
    seedData: 'p_o, p_e = 0.95, 0.50  # observed vs chance agreement',
    runnableCode: `kappa = (p_o - p_e) / (1 - p_e)
print(f"Cohen kappa={kappa:.2f} (strong human alignment={kappa >= 0.85})")`,
    expectedCheck: 'Cohen kappa=0.90',
  },
  simulate: simulateLlmAsJudge,
};
