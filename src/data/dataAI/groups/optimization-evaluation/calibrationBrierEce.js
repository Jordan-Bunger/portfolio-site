/**
 * Wave 2 · Group 7 · Topic 5: Probability Calibration & ECE
 * (`optimization-evaluation/calibration-brier-ece`)
 * Pure-JS deterministic simulator for overconfident neural logits, Reliability Diagrams,
 * Expected Calibration Error (ECE), Brier Score, Temperature Scaling vs Isotonic Regression.
 */

const CAL_METHODS = ['Uncalibrated Logits', 'Temperature Scaling (z / T)', 'Isotonic Regression'];

export function simulateCalibration(rawParams = {}, tier = 'basic') {
  const calMethod = Math.max(0, Math.min(2, Math.round(Number(rawParams.calMethod ?? 1))));
  const temperatureT = Math.max(0.5, Math.min(3.0, Number(rawParams.temperatureT ?? 2.0)));
  const calibSamples = Math.max(100, Math.min(2000, Math.round(Number(rawParams.calibSamples ?? 1000))));
  const overconfident = Math.max(0, Math.min(1, Math.round(Number(rawParams.overconfident ?? 1))));

  // Ideal temperature for overconfident deep net is ~2.0 (1.0 when already well-calibrated)
  const idealT = overconfident === 1 ? 2.0 : 1.0;

  let ecePct;
  let accPreservedPct = 100;
  let overfitCal = false;

  if (calMethod === 0) {
    ecePct = overconfident === 1 ? 14.8 : 2.1;
  } else if (calMethod === 1) {
    // Temperature scaling: 1 scalar parameter! Never overfits even on 100 samples, preserves argmax 100%!
    ecePct = Number(Math.max(1.1, Math.min(18.0, 1.3 + Math.abs(temperatureT - idealT) * 7.8)).toFixed(1));
    accPreservedPct = 100;
  } else {
    // Isotonic regression: non-parametric step function — shines at N >= 1000, overfits badly at N < 300!
    overfitCal = calibSamples < 300;
    ecePct = overfitCal ? 8.4 : Number((1.6 + (calibSamples < 600 ? 1.5 : 0)).toFixed(1));
    accPreservedPct = overfitCal ? 95 : 99;
  }

  const brier = Number(Math.min(0.32, Math.max(0.08, 0.095 + ecePct * 0.0085)).toFixed(3));
  const calStatus =
    ecePct <= 2.5 && brier <= 0.12 && !overfitCal
      ? 'CALIBRATED'
      : overfitCal
        ? 'ISO OVERFIT!'
        : 'MISCALIBRATED';

  const steps = [
    {
      index: 0,
      id: 'inspect-logits',
      label: overconfident
        ? 'Raw Neural Logits Overconfident (95% Conf @ 78% Acc!)'
        : 'Moderately Calibrated Logits',
      codeLine: 1,
      archNodeId: 'logits',
      soundEvent: overconfident && calMethod === 0 ? 'spill' : 'scan',
      activeChannels: [0],
      intensity: 0.7,
      durationMult: 0.9,
      visualPhase: 'logits',
      detail: overconfident
        ? 'Modern deep networks minimize cross-entropy by inflating logit norms long after accuracy plateaus!'
        : 'Logit confidence roughly tracks empirical accuracy.',
    },
    {
      index: 1,
      id: 'reliability-bin',
      label: `Bin Reliability Diagram · ECE = ${ecePct}%`,
      codeLine: 2,
      archNodeId: 'bins',
      soundEvent: ecePct > 5 ? 'spill' : 'transform',
      activeChannels: [0, 1],
      intensity: 0.8,
      durationMult: 1.0,
      visualPhase: 'bins',
      detail: `ECE = Σ (|Bₘ|/n)|acc(Bₘ) − conf(Bₘ)| measures vertical gap from the perfect 45° diagonal.`,
    },
    {
      index: 2,
      id: 'apply-calibrator',
      label:
        calMethod === 1
          ? `Temperature Scaling: σ(z / ${temperatureT.toFixed(1)}) (1 Param · Exact Argmax!)`
          : calMethod === 2
            ? overfitCal
              ? `Isotonic Regression Overfit on Small N=${calibSamples}!`
              : `Isotonic Step Calibration (N=${calibSamples})`
            : 'No Post-Hoc Calibration Applied!',
      codeLine: 3,
      archNodeId: 'calibrator',
      soundEvent: overfitCal || calMethod === 0 ? 'spill' : 'index',
      activeChannels: overfitCal || calMethod === 0 ? [1, 2, 4] : [1, 2],
      intensity: overfitCal ? 0.94 : 0.82,
      durationMult: 1.0,
      visualPhase: 'calibrate',
      detail:
        calMethod === 1
          ? `Dividing logits by T=${temperatureT.toFixed(1)} softens peaky probabilities while preserving 100% of Top-1 predictions!`
          : calMethod === 2
            ? overfitCal
              ? `Non-parametric isotonic steps memorized the ${calibSamples}-row calibration set (ECE 8.4%)!`
              : 'Piecewise monotonic mapping fits arbitrary calibration curves given >= 1000 validation rows.'
            : 'Raw softmax scores cannot be trusted as true probabilities in risk decisions.',
    },
    {
      index: 3,
      id: 'brier-score',
      label: `Brier Score = ${brier} · Top-1 Kept ${accPreservedPct}%`,
      codeLine: 4,
      archNodeId: 'brier',
      soundEvent: brier <= 0.12 ? 'join' : 'spill',
      activeChannels: [2, 3],
      intensity: 0.82,
      durationMult: 1.0,
      visualPhase: 'brier',
      detail: `Proper scoring rule Brier = (1/N)Σ(pᵢ − yᵢ)² rewards both sharpness and honest probability calibration.`,
    },
    {
      index: 4,
      id: 'emit-cal',
      label: `ECE ${ecePct}% · Brier ${brier} (${calStatus})`,
      codeLine: 5,
      archNodeId: 'eval',
      soundEvent: calStatus === 'CALIBRATED' ? 'emit' : 'spill',
      activeChannels: [2, 3, 4],
      intensity: 0.85,
      durationMult: 1.0,
      visualPhase: 'emit',
      detail: `Method: ${CAL_METHODS[calMethod]} · Holdout N=${calibSamples} · Status: ${calStatus}.`,
    },
  ];

  return {
    calMethod,
    calMethodName: CAL_METHODS[calMethod],
    temperatureT,
    calibSamples,
    overconfident,
    idealT,
    ecePct,
    accPreservedPct,
    overfitCal,
    brier,
    calStatus,
    audioChannels: ['Raw Logits', 'Reliability Bin', 'Temp / Iso', 'Brier Score', 'Calib Gate'],
    metrics: [
      { id: 'ece', label: 'ECE', value: `${ecePct}%` },
      { id: 'brier', label: 'Brier', value: String(brier) },
      { id: 'acc', label: 'Top-1 Kept', value: `${accPreservedPct}%` },
      { id: 'temp', label: 'Temp T', value: calMethod === 1 ? temperatureT.toFixed(1) : 'N/A' },
      { id: 'stat', label: 'Status', value: calStatus },
    ],
    steps,
  };
}

export const CALIBRATION_TOPIC = {
  id: 'calibration-brier-ece',
  groupId: 'optimization-evaluation',
  wave: 2,
  accent: '#a78bfa',
  codeLang: 'python',
  fallbackTitle: 'Probability Calibration & ECE',
  fallbackSummary:
    'Snap a 3D Reliability Diagram back onto the 45° perfection diagonal, crush Expected Calibration Error (ECE) & Brier Score, and compare 1-parameter Temperature Scaling against Isotonic Regression.',
  params: [
    {
      id: 'calMethod',
      label: 'Calibration Method',
      kind: 'enum',
      options: [
        { value: 0, label: 'Uncalibrated (Raw Softmax)' },
        { value: 1, label: 'Temperature Scaling (z/T)' },
        { value: 2, label: 'Isotonic Regression' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 2 },
    },
    {
      id: 'temperatureT',
      label: 'Temperature T',
      kind: 'range',
      min: 0.6,
      max: 3.0,
      step: 0.2,
      default: 2.0,
      tierDefaults: { basic: 2.0, intermediate: 1.0, advanced: 1.0 },
    },
    {
      id: 'calibSamples',
      label: 'Calibration Holdout N',
      kind: 'range',
      min: 100,
      max: 2000,
      step: 100,
      default: 1000,
      tierDefaults: { basic: 1000, intermediate: 1000, advanced: 100 },
    },
    {
      id: 'overconfident',
      label: 'Model Sharpness',
      kind: 'enum',
      options: [
        { value: 0, label: 'Well-Behaved' },
        { value: 1, label: 'Overconfident Deep Net' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 1, advanced: 1 },
    },
  ],
  architecture: {
    title: 'Post-Hoc Temperature Scaling, Reliability Diagram & Brier Calibration',
    nodes: [
      { id: 'logits', label: 'Raw Deep Logits', role: 'Overconfident uncalibrated softmax scores', pos: [-2.6, 0.55, 0], accent: '#38bdf8' },
      { id: 'bins', label: 'Reliability Bins', role: 'Compare predicted conf vs empirical acc', pos: [-1.3, 0.1, 0.45], accent: '#a78bfa' },
      { id: 'calibrator', label: 'Temp Scaler (z/T)', role: 'Single scalar T preserves Top-1 rank', pos: [0, -0.2, 0], accent: '#818cf8' },
      { id: 'brier', label: 'ECE & Brier Meter', role: 'Proper scoring rule verification', pos: [1.35, 0.15, -0.4], accent: '#fbbf24' },
      { id: 'eval', label: 'Calibrated Probs', role: 'Trustworthy probabilities for risk / Bayes τ', pos: [2.6, 0.55, 0], accent: '#34d399' },
    ],
    edges: [
      ['logits', 'bins'],
      ['bins', 'calibrator'],
      ['calibrator', 'brier'],
      ['brier', 'eval'],
    ],
  },
  tiers: {
    basic: {
      summary:
        'A model is calibrated when predictions of 80% confidence are right 80% of the time. Deep networks are routinely overconfident; post-hoc Temperature Scaling (σ(z / T)) aligns probabilities with reality.',
      codeLines: [
        '# Fit single scalar Temperature T on validation NLL (PyTorch)',
        'T = torch.nn.Parameter(torch.ones(1) * 1.5)',
        'opt = torch.optim.LBFGS([T], lr=0.05, max_iter=50)',
        'def closure(): opt.zero_grad(); loss = F.cross_entropy(logits / T, y); loss.backward(); return loss',
        'opt.step(closure)',
        'cal_probs = torch.softmax(test_logits / T.detach(), dim=-1)  # Argmax unchanged!',
      ],
      challenge: {
        type: 'predict',
        prompt:
          'What unique mathematical property makes Temperature Scaling (logits / T) the go-to calibration method for deep neural networks and LLMs?',
        choices: [
          { id: 'rank', label: 'Dividing all logits by scalar T > 0 is strictly monotonic, softening overconfident probabilities while preserving 100% of Top-1 argmax predictions' },
          { id: 'retrain', label: 'Temperature Scaling retrains all neural network weights from scratch' },
          { id: 'binary', label: 'Temperature Scaling only works on decision trees, not neural nets' },
        ],
        correctChoiceId: 'rank',
        successFeedback: 'Spot on! Temperature Scaling needs just 1 scalar parameter T, resists overfitting on small holdouts, and never changes Top-1 accuracy.',
        hintFeedback: 'Switch Calibration Method to Temperature Scaling and check Top-1 Kept = 100%!',
      },
    },
    intermediate: {
      summary:
        'An overconfident network sits far below the 45° reliability diagonal (ECE = 14.8%, Brier = 0.22). Apply Temperature Scaling and tune T near 2.0 to pull bars onto the diagonal.',
      codeLines: [
        '# Measure Expected Calibration Error (ECE) & Brier Score before vs after',
        'from sklearn.metrics import brier_score_loss',
        'raw_brier = brier_score_loss(y_val, raw_probs)',
        'cal_probs = sigmoid(val_logits / best_T)',
        'cal_brier = brier_score_loss(y_val, cal_probs)',
        'print(f"Brier improved: {raw_brier:.3f} -> {cal_brier:.3f}")',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Cure Overconfidence: Raw Softmax has ECE = 14.8% and Brier = 0.221! Calibrate the Overconfident Deep Net to hit ECE <= 2.5% and Brier <= 0.12.',
        check: (params, sim) =>
          sim.overconfident === 1 && sim.ecePct <= 2.5 && sim.brier <= 0.12 && sim.calStatus === 'CALIBRATED',
        successFeedback: 'Crisply calibrated! Temperature Scaling snapped the reliability bars right onto the 45° diagonal.',
        hintFeedback: 'Select Temperature Scaling (z/T) and tune Temperature T around 1.8–2.2.',
      },
    },
    advanced: {
      summary:
        'On a tiny 100-row calibration holdout, flexible Isotonic Regression overfits the step curve (ECE = 8.4%) and even hurts Top-1 accuracy! Single-parameter Temperature Scaling stays rock-solid.',
      codeLines: [
        '# Small holdout N=100: Temperature Scaling beats Isotonic (zero overfit!)',
        'assert len(y_cal) < 300, "Isotonic overfits small calibration sets!"',
        'best_T = minimize_scalar(lambda t: nll(val_logits / t, y_cal), bounds=(0.5, 5.0)).x',
        'cal_probs = sigmoid(test_logits / best_T)',
        'assert (cal_probs.argmax(-1) == raw_logits.argmax(-1)).all()',
        'print(f"1-param T={best_T:.2f} -> ECE < 2% even on N=100!")',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Staff Small-Holdout Calibration: With only N = 100 Holdout rows, Isotonic overfits (ISO OVERFIT!)! Achieve CALIBRATED with ECE <= 2.0% and Top-1 Kept = 100%!',
        check: (params, sim) =>
          sim.calibSamples <= 100 &&
          sim.overconfident === 1 &&
          sim.calMethod === 1 &&
          sim.ecePct <= 2.0 &&
          sim.accPreservedPct === 100 &&
          sim.calStatus === 'CALIBRATED',
        successFeedback: 'Low-sample calibration mastery! 1-parameter Temperature Scaling achieved <= 2.0% ECE with 100% Top-1 preservation on just 100 samples.',
        hintFeedback: 'Keep Calibration Holdout N = 100; switch to Temperature Scaling (z/T) and set Temperature T = 2.0.',
      },
    },
  },
  sandbox: {
    runtime: 'pyodide',
    seedData: `import math; logits = [3.6, -2.8, 2.2]; T = 2.0`,
    runnableCode: `raw = [round(1/(1+math.exp(-z)), 3) for z in logits]
cal = [round(1/(1+math.exp(-z/T)), 3) for z in logits]
print({'raw_overconfident': raw, 'temp_scaled_T2': cal})`,
    expectedCheck: 'temp_scaled_T2',
  },
  simulate: simulateCalibration,
};
