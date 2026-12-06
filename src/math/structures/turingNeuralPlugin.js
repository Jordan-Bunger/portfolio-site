/**
 * P8.6 Wave 2 Pure-JS Plugin: Turing Machines & Neural Computation Graphs
 * (Zero Three.js / DOM dependencies — 100% Node unit-testable)
 *
 * Supports:
 *   - 3-State 2-Symbol Busy Beaver BB(3) (Lin–Rado Σ(3)=6 champion: 14 steps, 6 ones, full spacetime trace)
 *   - Binary Incrementer Turing Machine (arbitrary binary input + carry propagation + overflow)
 *   - Binary Palindrome Recognizer Turing Machine (exact ACCEPT / REJECT trace)
 *   - 2-Layer MLP (2 → 3 → 1) XOR Forward + Reverse-Mode Backprop Graph (η = 0.8, 7×7 decision surface)
 *   - Transformer Self-Attention Head softmax(Q Kᵀ / (√d_k · T)) V with Shannon attention entropy
 *   - Reverse-Mode Scalar Autodiff DAG f(x, y) = sin(x·y) + x² − y with exact chain-rule adjoints
 */

import { normalizeSoundproofSpec } from '../structureRegistry.js';

export const TURING_NEURAL_PLUGIN_ID = 'turing-neural';

function clampInt(v, lo, hi, fallback) {
  const x = Math.round(Number(v));
  if (!Number.isFinite(x)) return fallback;
  return Math.max(lo, Math.min(hi, x));
}

function clampFloat(v, lo, hi, fallback) {
  const x = Number(v);
  if (!Number.isFinite(x)) return fallback;
  return Math.max(lo, Math.min(hi, x));
}

function sigmoid(z) {
  if (z >= 0) {
    const e = Math.exp(-z);
    return 1 / (1 + e);
  }
  const e = Math.exp(z);
  return e / (1 + e);
}

// ============================================================================
// 1. Deterministic Step-Through Turing Machine Simulator
// ============================================================================

const TM_MACHINES = {
  'tm-busy-beaver-3': {
    id: 'tm-busy-beaver-3',
    title: 'Busy Beaver BB(3) · Lin–Rado Σ(3) = 6 Champion',
    blank: '0',
    startState: 'A',
    haltStates: new Set(['HALT']),
    defaultInput: '',
    maxCap: 60,
    stateList: ['A', 'B', 'C', 'HALT'],
    // Exact Lin–Rado 3-state 2-symbol Σ(3)=6 Busy Beaver table:
    // A0→1RB, A1→1RH, B0→0RC, B1→1RB, C0→1LC, C1→1LA
    transitions: {
      A: {
        '0': { write: '1', dir: 1, next: 'B' },
        '1': { write: '1', dir: 1, next: 'HALT' },
      },
      B: {
        '0': { write: '0', dir: 1, next: 'C' },
        '1': { write: '1', dir: 1, next: 'B' },
      },
      C: {
        '0': { write: '1', dir: -1, next: 'C' },
        '1': { write: '1', dir: -1, next: 'A' },
      },
    },
  },
  'tm-binary-inc': {
    id: 'tm-binary-inc',
    title: 'Binary Incrementer Turing Machine (+1)',
    blank: '_',
    startState: 'SCAN_R',
    haltStates: new Set(['HALT']),
    defaultInput: '10111',
    maxCap: 120,
    stateList: ['SCAN_R', 'CARRY', 'HALT'],
    transitions: {
      SCAN_R: {
        '0': { write: '0', dir: 1, next: 'SCAN_R' },
        '1': { write: '1', dir: 1, next: 'SCAN_R' },
        _: { write: '_', dir: -1, next: 'CARRY' },
      },
      CARRY: {
        '1': { write: '0', dir: -1, next: 'CARRY' },
        '0': { write: '1', dir: -1, next: 'HALT' },
        _: { write: '1', dir: 1, next: 'HALT' },
      },
    },
  },
  'tm-palindrome': {
    id: 'tm-palindrome',
    title: 'Binary Palindrome Recognizer TM',
    blank: '_',
    startState: 'START',
    haltStates: new Set(['ACCEPT', 'REJECT']),
    defaultInput: '10101',
    maxCap: 200,
    stateList: ['START', 'FIND_R0', 'MATCH_0', 'FIND_R1', 'MATCH_1', 'RETURN_L', 'ACCEPT', 'REJECT'],
    transitions: {
      START: {
        '0': { write: '_', dir: 1, next: 'FIND_R0' },
        '1': { write: '_', dir: 1, next: 'FIND_R1' },
        _: { write: '_', dir: 1, next: 'ACCEPT' },
      },
      FIND_R0: {
        '0': { write: '0', dir: 1, next: 'FIND_R0' },
        '1': { write: '1', dir: 1, next: 'FIND_R0' },
        _: { write: '_', dir: -1, next: 'MATCH_0' },
      },
      MATCH_0: {
        '0': { write: '_', dir: -1, next: 'RETURN_L' },
        _: { write: '_', dir: 1, next: 'ACCEPT' },
        '1': { write: '1', dir: -1, next: 'REJECT' },
      },
      FIND_R1: {
        '0': { write: '0', dir: 1, next: 'FIND_R1' },
        '1': { write: '1', dir: 1, next: 'FIND_R1' },
        _: { write: '_', dir: -1, next: 'MATCH_1' },
      },
      MATCH_1: {
        '1': { write: '_', dir: -1, next: 'RETURN_L' },
        _: { write: '_', dir: 1, next: 'ACCEPT' },
        '0': { write: '0', dir: -1, next: 'REJECT' },
      },
      RETURN_L: {
        '0': { write: '0', dir: -1, next: 'RETURN_L' },
        '1': { write: '1', dir: -1, next: 'RETURN_L' },
        _: { write: '_', dir: 1, next: 'START' },
      },
    },
  },
};

function snapshotTape(tapeMap, blank, minIdx, maxIdx) {
  const cells = [];
  for (let p = minIdx; p <= maxIdx; p += 1) {
    cells.push({ pos: p, sym: tapeMap.get(p) ?? blank });
  }
  return cells;
}

function extractOutputString(tapeMap, blank) {
  const nonBlankKeys = [];
  for (const [k, v] of tapeMap.entries()) {
    if (v !== blank) nonBlankKeys.push(k);
  }
  if (nonBlankKeys.length === 0) return '';
  nonBlankKeys.sort((a, b) => a - b);
  const lo = nonBlankKeys[0];
  const hi = nonBlankKeys[nonBlankKeys.length - 1];
  let out = '';
  for (let p = lo; p <= hi; p += 1) {
    out += tapeMap.get(p) ?? blank;
  }
  return out;
}

export function simulateTuringMachine(machineId = 'tm-busy-beaver-3', rawTapeInput, maxStepRaw = null) {
  const spec = TM_MACHINES[machineId] || TM_MACHINES['tm-busy-beaver-3'];
  const cleanInput =
    spec.id === 'tm-busy-beaver-3'
      ? ''
      : String(rawTapeInput ?? spec.defaultInput)
          .replace(/[^01]/g, '')
          .slice(0, 12);

  const tape = new Map();
  for (let i = 0; i < cleanInput.length; i += 1) {
    tape.set(i, cleanInput[i]);
  }

  let head = 0;
  let state = spec.startState;
  let minVisited = Math.min(0, cleanInput.length > 0 ? 0 : -1);
  let maxVisited = Math.max(cleanInput.length - 1, 2);

  const rawTrace = [
    {
      step: 0,
      state,
      head,
      readSym: tape.get(head) ?? spec.blank,
      ruleText: 'INIT',
      tapeSnapshot: new Map(tape),
    },
  ];

  let stepCount = 0;
  while (!spec.haltStates.has(state) && stepCount < spec.maxCap) {
    const readSym = tape.get(head) ?? spec.blank;
    const rule = spec.transitions[state]?.[readSym];
    if (!rule) break;
    tape.set(head, rule.write);
    const prevState = state;
    head += rule.dir;
    state = rule.next;
    stepCount += 1;
    if (head < minVisited) minVisited = head;
    if (head > maxVisited) maxVisited = head;

    rawTrace.push({
      step: stepCount,
      state,
      head,
      readSym: tape.get(head) ?? spec.blank,
      ruleText: `${prevState},${readSym}→${rule.write}${rule.dir > 0 ? 'R' : 'L'}${rule.next}`,
      tapeSnapshot: new Map(tape),
    });
  }

  const totalSteps = rawTrace.length - 1;
  const halted = spec.haltStates.has(state);
  const padMin = minVisited - 1;
  const padMax = maxVisited + 1;

  const history = rawTrace.map((frame) => {
    let ones = 0;
    for (const v of frame.tapeSnapshot.values()) {
      if (v === '1') ones += 1;
    }
    return {
      step: frame.step,
      state: frame.state,
      head: frame.head,
      readSym: frame.readSym,
      ruleText: frame.ruleText,
      onesCount: ones,
      cells: snapshotTape(frame.tapeSnapshot, spec.blank, padMin, padMax),
    };
  });

  const stepIndex =
    maxStepRaw === null || maxStepRaw === undefined || maxStepRaw === ''
      ? totalSteps
      : clampInt(maxStepRaw, 0, totalSteps, totalSteps);

  const activeFrame = history[stepIndex] || history[history.length - 1];
  const finalFrame = history[history.length - 1];
  const finalOutput = extractOutputString(rawTrace[rawTrace.length - 1].tapeSnapshot, spec.blank);
  const currentOutput = extractOutputString(rawTrace[stepIndex].tapeSnapshot, spec.blank);

  const verdict =
    spec.id === 'tm-palindrome'
      ? finalFrame.state === 'ACCEPT'
        ? 'ACCEPT'
        : 'REJECT'
      : halted
        ? 'HALT'
        : 'RUNNING';

  return {
    mode: 'turing-machine',
    machineId: spec.id,
    title: spec.title,
    blank: spec.blank,
    input: cleanInput,
    stateList: spec.stateList,
    stepIndex,
    totalSteps,
    halted,
    verdict,
    currentState: activeFrame.state,
    finalState: finalFrame.state,
    headPos: activeFrame.head,
    tapeMin: padMin,
    tapeMax: padMax,
    tapeWidth: padMax - padMin + 1,
    activeCells: activeFrame.cells,
    onesCount: finalFrame.onesCount,
    currentOnesCount: activeFrame.onesCount,
    outputTape: finalOutput,
    currentOutputTape: currentOutput,
    history,
  };
}

// ============================================================================
// 2. 2-Layer MLP (2 → 3 → 1) XOR Forward + Reverse-Mode Backprop
// ============================================================================

const XOR_DATASET = [
  { x1: 0, x2: 0, y: 0 },
  { x1: 0, x2: 1, y: 1 },
  { x1: 1, x2: 0, y: 1 },
  { x1: 1, x2: 1, y: 0 },
];

function forwardXorSample(W1, b1, W2, b2, x1, x2) {
  const z1 = [0, 0, 0];
  const h = [0, 0, 0];
  for (let j = 0; j < 3; j += 1) {
    z1[j] = b1[j] + W1[j][0] * x1 + W1[j][1] * x2;
    h[j] = sigmoid(z1[j]);
  }
  const z2 = b2 + W2[0] * h[0] + W2[1] * h[1] + W2[2] * h[2];
  const yHat = sigmoid(z2);
  return { z1, h, z2, yHat };
}

export function runXorBackprop(x1Raw = 1, x2Raw = 0, trainStepsRaw = 0) {
  const x1 = Number(x1Raw) ? 1 : 0;
  const x2 = Number(x2Raw) ? 1 : 0;
  const trainSteps = clampInt(trainStepsRaw, 0, 40, 0);
  const lr = 0.8;

  // Deterministic well-conditioned asymmetric initial weights in the XOR saddle basin
  const W1 = [
    [2.1, 2.1],
    [-2.0, -2.0],
    [1.3, -1.5],
  ];
  const b1 = [-0.85, 2.55, 0.2];
  const W2 = [1.85, 1.85, -0.65];
  let b2 = -2.45;

  const computeMse = () => {
    let sumSq = 0;
    for (const s of XOR_DATASET) {
      const { yHat } = forwardXorSample(W1, b1, W2, b2, s.x1, s.x2);
      const err = yHat - s.y;
      sumSq += err * err;
    }
    return sumSq / XOR_DATASET.length;
  };

  const mseHistory = [Number(computeMse().toFixed(6))];

  for (let step = 0; step < trainSteps; step += 1) {
    const dW1 = [
      [0, 0],
      [0, 0],
      [0, 0],
    ];
    const db1 = [0, 0, 0];
    const dW2 = [0, 0, 0];
    let db2 = 0;

    for (const s of XOR_DATASET) {
      const { h, yHat } = forwardXorSample(W1, b1, W2, b2, s.x1, s.x2);
      // Exact gradient of 0.5 * Σ (yHat - y)^2 (proportional to MSE)
      const dOut = (yHat - s.y) * yHat * (1 - yHat);
      db2 += dOut;
      for (let j = 0; j < 3; j += 1) {
        dW2[j] += dOut * h[j];
        const dHid = dOut * W2[j] * h[j] * (1 - h[j]);
        db1[j] += dHid;
        dW1[j][0] += dHid * s.x1;
        dW1[j][1] += dHid * s.x2;
      }
    }

    b2 -= lr * db2;
    for (let j = 0; j < 3; j += 1) {
      W2[j] -= lr * dW2[j];
      b1[j] -= lr * db1[j];
      W1[j][0] -= lr * dW1[j][0];
      W1[j][1] -= lr * dW1[j][1];
    }

    mseHistory.push(Number(computeMse().toFixed(6)));
  }

  // Evaluate active sample (x1, x2) forward + backward gradients
  const target = x1 ^ x2;
  const activeFwd = forwardXorSample(W1, b1, W2, b2, x1, x2);
  const dOutActive = (activeFwd.yHat - target) * activeFwd.yHat * (1 - activeFwd.yHat);
  const gradW2 = activeFwd.h.map((hj) => Number((dOutActive * hj).toFixed(5)));
  const gradHidden = activeFwd.h.map((hj, j) => Number((dOutActive * W2[j] * hj * (1 - hj)).toFixed(5)));
  const gradW1 = gradHidden.map((dh) => [Number((dh * x1).toFixed(5)), Number((dh * x2).toFixed(5))]);

  // Predictions on all 4 truth-table rows
  const predictions = XOR_DATASET.map((s) => {
    const f = forwardXorSample(W1, b1, W2, b2, s.x1, s.x2);
    return {
      x1: s.x1,
      x2: s.x2,
      target: s.y,
      pred: Number(f.yHat.toFixed(4)),
      correct: (f.yHat >= 0.5 ? 1 : 0) === s.y,
    };
  });

  // 7×7 sampled XOR decision surface on [0, 1]²
  const gridN = 7;
  const decisionSurface = [];
  for (let r = 0; r < gridN; r += 1) {
    const row = [];
    const u2 = r / (gridN - 1);
    for (let c = 0; c < gridN; c += 1) {
      const u1 = c / (gridN - 1);
      const { yHat } = forwardXorSample(W1, b1, W2, b2, u1, u2);
      row.push(Number(yHat.toFixed(4)));
    }
    decisionSurface.push(row);
  }

  const mse = mseHistory[mseHistory.length - 1];
  const initialMse = mseHistory[0];
  const accuracy = predictions.filter((p) => p.correct).length / predictions.length;

  return {
    mode: 'nn-xor',
    title: `MLP (2→3→1) XOR Backprop · Step ${trainSteps}`,
    x1,
    x2,
    target,
    trainSteps,
    learningRate: lr,
    mse,
    initialMse,
    mseHistory,
    accuracy,
    output: Number(activeFwd.yHat.toFixed(4)),
    hiddenActivations: activeFwd.h.map((v) => Number(v.toFixed(4))),
    W1: W1.map((row) => row.map((v) => Number(v.toFixed(4)))),
    b1: b1.map((v) => Number(v.toFixed(4))),
    W2: W2.map((v) => Number(v.toFixed(4))),
    b2: Number(b2.toFixed(4)),
    gradW1,
    gradW2,
    gradHidden,
    gradOut: Number(dOutActive.toFixed(5)),
    predictions,
    decisionSurface,
  };
}

// ============================================================================
// 3. Transformer Self-Attention Head: softmax(Q Kᵀ / (√d_k · T)) V
// ============================================================================

const ATTN_TOKENS = ['Query', 'Math', 'Graph', 'Sound'];
const ATTN_Q = [
  [1.4, 0.3, 0.2, 0.9],
  [0.2, 1.5, 0.9, 0.1],
  [0.3, 1.1, 1.4, 0.4],
  [0.9, 0.1, 0.5, 1.5],
];
const ATTN_K = [
  [1.3, 0.4, 0.2, 0.8],
  [0.1, 1.6, 0.8, 0.2],
  [0.4, 1.0, 1.5, 0.3],
  [0.8, 0.2, 0.4, 1.6],
];
const ATTN_V = [
  [1.0, 0.2, 0.1, 0.6],
  [0.2, 1.0, 0.7, 0.1],
  [0.1, 0.6, 1.0, 0.3],
  [0.5, 0.1, 0.2, 1.0],
];

export function runAttentionHead(temperatureRaw = 1.0) {
  const temperature = clampFloat(temperatureRaw, 0.25, 2.5, 1.0);
  const n = ATTN_TOKENS.length;
  const dk = ATTN_Q[0].length;
  const invScale = 1 / (Math.sqrt(dk) * temperature);

  const logits = [];
  const weights = [];
  const rowSums = [];
  const entropies = [];

  for (let i = 0; i < n; i += 1) {
    const rowLogits = [];
    let maxL = -Infinity;
    for (let j = 0; j < n; j += 1) {
      let dot = 0;
      for (let d = 0; d < dk; d += 1) dot += ATTN_Q[i][d] * ATTN_K[j][d];
      const scaled = dot * invScale;
      rowLogits.push(Number(scaled.toFixed(4)));
      if (scaled > maxL) maxL = scaled;
    }
    logits.push(rowLogits);

    const exps = rowLogits.map((v) => Math.exp(v - maxL));
    const sumE = exps.reduce((a, b) => a + b, 0);
    const probs = exps.map((e) => e / sumE);
    const rSum = probs.reduce((a, b) => a + b, 0);
    rowSums.push(Number(rSum.toFixed(6)));

    let H = 0;
    for (const p of probs) {
      if (p > 1e-12) H -= p * Math.log2(p);
    }
    entropies.push(Number(H.toFixed(4)));
    weights.push(probs.map((p) => Number(p.toFixed(6))));
  }

  // Context outputs O = W · V
  const outputs = Array.from({ length: n }, (_, i) =>
    Array.from({ length: dk }, (_, d) => {
      let acc = 0;
      for (let j = 0; j < n; j += 1) acc += weights[i][j] * ATTN_V[j][d];
      return Number(acc.toFixed(4));
    })
  );

  const meanEntropy = Number((entropies.reduce((a, b) => a + b, 0) / n).toFixed(4));

  return {
    mode: 'nn-attention',
    title: `Self-Attention Head (T = ${temperature.toFixed(2)}, d_k = ${dk})`,
    tokens: ATTN_TOKENS,
    dk,
    temperature,
    logits,
    weights,
    rowSums,
    entropies,
    meanEntropy,
    maxEntropy: Math.log2(n),
    outputs,
  };
}

// ============================================================================
// 4. Reverse-Mode Scalar Autodiff DAG: f(x, y) = sin(x·y) + x² − y
// ============================================================================

export function runAutodiffScalar(xRaw = 1.2, yRaw = 0.8) {
  const x = clampFloat(xRaw, -2.5, 2.5, 1.2);
  const y = clampFloat(yRaw, -2.5, 2.5, 0.8);

  // Forward pass in topological order
  const v1 = x * y;
  const v2 = Math.sin(v1);
  const v3 = x * x;
  const v4 = v2 + v3;
  const out = v4 - y;

  // Reverse-mode chain-rule adjoint accumulation (starting from ∂out/∂out = 1)
  const adj = [0, 0, 0, 0, 0, 0, 1];
  // Node 6: out = v4 - y
  const d6_v4 = 1;
  const d6_y = -1;
  adj[5] += adj[6] * d6_v4;
  adj[1] += adj[6] * d6_y;

  // Node 5: v4 = v2 + v3
  const d5_v2 = 1;
  const d5_v3 = 1;
  adj[3] += adj[5] * d5_v2;
  adj[4] += adj[5] * d5_v3;

  // Node 4: v3 = x²
  const d4_x = 2 * x;
  adj[0] += adj[4] * d4_x;

  // Node 3: v2 = sin(v1)
  const d3_v1 = Math.cos(v1);
  adj[2] += adj[3] * d3_v1;

  // Node 2: v1 = x * y
  const d2_x = y;
  const d2_y = x;
  adj[0] += adj[2] * d2_x;
  adj[1] += adj[2] * d2_y;

  const nodes = [
    { id: 0, name: 'x', op: 'input', formula: 'x', primal: x, adjoint: adj[0], pos: [-1.55, 0.72, 0.15] },
    { id: 1, name: 'y', op: 'input', formula: 'y', primal: y, adjoint: adj[1], pos: [-1.55, -0.72, -0.15] },
    { id: 2, name: 'v1', op: 'mul', formula: 'x·y', primal: v1, adjoint: adj[2], pos: [-0.65, -0.12, 0.2] },
    { id: 3, name: 'v2', op: 'sin', formula: 'sin(v1)', primal: v2, adjoint: adj[3], pos: [0.15, -0.15, 0.25] },
    { id: 4, name: 'v3', op: 'sq', formula: 'x²', primal: v3, adjoint: adj[4], pos: [-0.25, 0.92, -0.1] },
    { id: 5, name: 'v4', op: 'add', formula: 'v2+v3', primal: v4, adjoint: adj[5], pos: [0.85, 0.45, 0.08] },
    { id: 6, name: 'out', op: 'sub', formula: 'v4−y', primal: out, adjoint: adj[6], pos: [1.58, -0.05, 0] },
  ];

  const edges = [
    { from: 0, to: 2, localDeriv: d2_x, gradFlow: adj[2] * d2_x },
    { from: 1, to: 2, localDeriv: d2_y, gradFlow: adj[2] * d2_y },
    { from: 2, to: 3, localDeriv: d3_v1, gradFlow: adj[3] * d3_v1 },
    { from: 0, to: 4, localDeriv: d4_x, gradFlow: adj[4] * d4_x },
    { from: 3, to: 5, localDeriv: d5_v2, gradFlow: adj[5] * d5_v2 },
    { from: 4, to: 5, localDeriv: d5_v3, gradFlow: adj[5] * d5_v3 },
    { from: 5, to: 6, localDeriv: d6_v4, gradFlow: adj[6] * d6_v4 },
    { from: 1, to: 6, localDeriv: d6_y, gradFlow: adj[6] * d6_y },
  ];

  return {
    mode: 'nn-autodiff',
    title: `Autodiff DAG · f(${x.toFixed(1)}, ${y.toFixed(1)}) = ${out.toFixed(3)}`,
    formula: 'f(x, y) = sin(x·y) + x² − y',
    x,
    y,
    output: out,
    dfdx: adj[0],
    dfdy: adj[1],
    nodes,
    edges,
  };
}

// ============================================================================
// Plugin Instance Factory & Definition
// ============================================================================

function buildTuringNeuralInstance(presetId, params = {}) {
  if (presetId === 'tm-busy-beaver-3' || presetId === 'tm-binary-inc' || presetId === 'tm-palindrome') {
    const spec = TM_MACHINES[presetId];
    const tapeInput =
      params.tapeInput !== undefined && params.tapeInput !== '' ? params.tapeInput : spec.defaultInput;
    const stepArg =
      params.stepIndex !== undefined && params.stepIndex !== '' && params.stepIndex !== null
        ? params.stepIndex
        : null;
    const data = simulateTuringMachine(presetId, tapeInput, stepArg);
    return {
      id: `${TURING_NEURAL_PLUGIN_ID}-${presetId}`,
      structureId: TURING_NEURAL_PLUGIN_ID,
      presetId,
      name: data.title,
      source: 'preset',
      data,
    };
  }

  if (presetId === 'nn-xor-backprop') {
    const x1 = params.x1 !== undefined && params.x1 !== '' ? Number(params.x1) : 1;
    const x2 = params.x2 !== undefined && params.x2 !== '' ? Number(params.x2) : 0;
    const trainSteps = clampInt(params.trainSteps ?? 0, 0, 40, 0);
    const data = runXorBackprop(x1, x2, trainSteps);
    return {
      id: `${TURING_NEURAL_PLUGIN_ID}-${presetId}`,
      structureId: TURING_NEURAL_PLUGIN_ID,
      presetId,
      name: data.title,
      source: 'preset',
      data,
    };
  }

  if (presetId === 'nn-attention-head') {
    const temp = clampFloat(params.temperature ?? 1.0, 0.25, 2.5, 1.0);
    const data = runAttentionHead(temp);
    return {
      id: `${TURING_NEURAL_PLUGIN_ID}-${presetId}`,
      structureId: TURING_NEURAL_PLUGIN_ID,
      presetId,
      name: data.title,
      source: 'preset',
      data,
    };
  }

  if (presetId === 'nn-autodiff-dag') {
    const x = clampFloat(params.varX ?? 1.2, -2.5, 2.5, 1.2);
    const y = clampFloat(params.varY ?? 0.8, -2.5, 2.5, 0.8);
    const data = runAutodiffScalar(x, y);
    return {
      id: `${TURING_NEURAL_PLUGIN_ID}-${presetId}`,
      structureId: TURING_NEURAL_PLUGIN_ID,
      presetId,
      name: data.title,
      source: 'preset',
      data,
    };
  }

  return buildTuringNeuralInstance('tm-busy-beaver-3', params);
}

export const turingNeuralPlugin = {
  id: TURING_NEURAL_PLUGIN_ID,
  name: 'Turing Machines & Neural Computation Graphs',
  shortName: 'Turing & Neural',
  category: 'analysis-compute',
  version: '1.0.0',
  status: 'live',
  accent: '#a855f7',
  symbol: '⊤',
  summary:
    'Step-through Turing machines (Busy Beaver BB(3), Binary Inc, Palindrome) & reverse-mode Backprop / Attention DAGs.',
  presets: [
    {
      id: 'tm-busy-beaver-3',
      name: 'Busy Beaver BB(3) · 3-State 2-Symbol TM',
      description: 'Lin–Rado Σ(3)=6 champion halting in 14 steps with 6 ones & 3D spacetime curtain.',
    },
    {
      id: 'tm-binary-inc',
      name: 'Binary Incrementer Turing Machine (+1)',
      description: 'Scans right, propagates binary carry left, halts with incremented tape.',
    },
    {
      id: 'tm-palindrome',
      name: 'Binary Palindrome Recognizer TM',
      description: 'Matches outer symbols symmetrically and halts in ACCEPT or REJECT.',
    },
    {
      id: 'nn-xor-backprop',
      name: 'MLP (2→3→1) XOR Forward + Backprop Graph',
      description: 'Exact sigmoid forward pass, analytic backprop (η=0.8) & 7×7 XOR decision surface.',
    },
    {
      id: 'nn-attention-head',
      name: 'Transformer Self-Attention Head (softmax QKᵀ/√d)',
      description: '4-token scaled dot-product attention with temperature & Shannon entropy.',
    },
    {
      id: 'nn-autodiff-dag',
      name: 'Reverse-Mode Scalar Autodiff DAG (sin(xy)+x²−y)',
      description: 'Topological primal evaluation & exact reverse-mode chain-rule adjoints.',
    },
  ],
  resetParamsOnPresetChange: ['stepIndex', 'tapeInput', 'x1', 'x2', 'trainSteps', 'temperature', 'varX', 'varY'],
  paramSchema: [],

  getParamSchema(instance) {
    const d = instance?.data;
    const presetId = instance?.presetId || 'tm-busy-beaver-3';

    if (d?.mode === 'turing-machine') {
      const schema = [];
      if (presetId !== 'tm-busy-beaver-3') {
        schema.push({
          id: 'tapeInput',
          label: 'Initial Binary Tape (0/1)',
          type: 'text',
          defaultValue: d.input || (presetId === 'tm-binary-inc' ? '10111' : '10101'),
          placeholder: presetId === 'tm-binary-inc' ? '10111' : '10101',
        });
      }
      schema.push({
        id: 'stepIndex',
        label: 'Execution Step',
        type: 'range',
        min: 0,
        max: Math.max(1, d.totalSteps),
        step: 1,
        defaultValue: d.totalSteps,
      });
      schema.push({
        id: 'tmControls',
        label: 'Turing Machine Controls',
        type: 'actions',
        buttons: [
          { label: '← Step -1', action: 'tm-step-prev' },
          { label: 'Step +1 →', action: 'tm-step-next', active: true },
          { label: '⏭ Run Halt', action: 'tm-run' },
          { label: '⏮ Reset', action: 'tm-reset' },
        ],
      });
      return schema;
    }

    if (presetId === 'nn-xor-backprop') {
      return [
        {
          id: 'x1',
          label: 'Input x₁',
          type: 'select',
          defaultValue: '1',
          half: true,
          options: [
            { value: '0', label: '0' },
            { value: '1', label: '1' },
          ],
        },
        {
          id: 'x2',
          label: 'Input x₂',
          type: 'select',
          defaultValue: '0',
          half: true,
          options: [
            { value: '0', label: '0' },
            { value: '1', label: '1' },
          ],
        },
        {
          id: 'trainSteps',
          label: 'Backprop Epochs (η=0.8)',
          type: 'range',
          min: 0,
          max: 40,
          step: 1,
          defaultValue: 0,
        },
        {
          id: 'nnControls',
          label: 'Gradient Descent Training',
          type: 'actions',
          buttons: [
            { label: '⚡ Train +5', action: 'nn-train', arg: '5', active: true },
            { label: '🚀 Train +20', action: 'nn-train', arg: '20' },
            { label: '⏮ Reset', action: 'nn-reset' },
          ],
        },
      ];
    }

    if (presetId === 'nn-attention-head') {
      return [
        {
          id: 'temperature',
          label: 'Softmax Temperature T',
          type: 'range',
          min: 0.25,
          max: 2.5,
          step: 0.05,
          defaultValue: 1.0,
          format: (v) => Number(v).toFixed(2),
        },
      ];
    }

    return [
      {
        id: 'varX',
        label: 'Input x',
        type: 'range',
        min: -2.5,
        max: 2.5,
        step: 0.1,
        defaultValue: 1.2,
        half: true,
        format: (v) => Number(v).toFixed(1),
      },
      {
        id: 'varY',
        label: 'Input y',
        type: 'range',
        min: -2.5,
        max: 2.5,
        step: 0.1,
        defaultValue: 0.8,
        half: true,
        format: (v) => Number(v).toFixed(1),
      },
    ];
  },

  getLiveReadout(instance) {
    const d = instance?.data;
    if (!d) return null;

    if (d.mode === 'turing-machine') {
      return {
        primary: `State ${d.currentState} · Step ${d.stepIndex}/${d.totalSteps}`,
        secondary: `Head @ ${d.headPos} · Tape "${d.currentOutputTape || '0'}" · 1s = ${d.currentOnesCount}`,
        extra: `Final: ${d.verdict} (${d.totalSteps} steps, out "${d.outputTape || 'ε'}")`,
      };
    }

    if (d.mode === 'nn-xor') {
      return {
        primary: `ŷ(${d.x1},${d.x2}) = ${d.output.toFixed(3)} (target ${d.target})`,
        secondary: `MSE = ${d.mse.toFixed(4)} (start ${d.initialMse.toFixed(4)}) · Acc ${(d.accuracy * 100).toFixed(0)}%`,
        extra: `Epochs: ${d.trainSteps} · ∂L/∂z_out = ${d.gradOut.toFixed(4)}`,
      };
    }

    if (d.mode === 'nn-attention') {
      const topRow = d.weights[0].map((w, j) => `${d.tokens[j]}:${(w * 100).toFixed(0)}%`).join(' ');
      return {
        primary: `Mean Entropy H = ${d.meanEntropy.toFixed(3)} / ${d.maxEntropy.toFixed(1)} bits`,
        secondary: `Query→ ${topRow}`,
        extra: `Temperature T = ${d.temperature.toFixed(2)} · Row sums = 1.000`,
      };
    }

    return {
      primary: `f(${d.x.toFixed(1)}, ${d.y.toFixed(1)}) = ${d.output.toFixed(4)}`,
      secondary: `∂f/∂x = ${d.dfdx.toFixed(4)} · ∂f/∂y = ${d.dfdy.toFixed(4)}`,
      extra: d.formula,
    };
  },

  handleAction(action, arg, { instance, params } = {}) {
    const d = instance?.data;
    if (!d) return null;

    if (action === 'tm-step-prev') {
      const prev = Math.max(0, (d.stepIndex ?? 0) - 1);
      return { params: { stepIndex: prev }, playChime: 329.63 };
    }
    if (action === 'tm-step-next') {
      const next = Math.min(d.totalSteps ?? 0, (d.stepIndex ?? 0) + 1);
      return { params: { stepIndex: next }, playChime: 440 };
    }
    if (action === 'tm-run') {
      return { params: { stepIndex: d.totalSteps ?? 0 }, playChime: 587.33 };
    }
    if (action === 'tm-reset') {
      return { params: { stepIndex: 0 }, playChime: 261.63 };
    }

    if (action === 'nn-train') {
      const delta = clampInt(arg || 5, 1, 40, 5);
      const cur = clampInt(params?.trainSteps ?? d.trainSteps ?? 0, 0, 40, 0);
      return { params: { trainSteps: Math.min(40, cur + delta) }, playChime: 523.25 };
    }
    if (action === 'nn-reset') {
      return { params: { trainSteps: 0 }, playChime: 261.63 };
    }

    return null;
  },

  exportFormats: [
    { id: 'suite-json', label: 'Suite JSON (v1)', ext: 'json', mime: 'application/json;charset=utf-8' },
    { id: 'csv', label: 'Trace / Weights CSV', ext: 'csv', mime: 'text/csv;charset=utf-8' },
    { id: 'adjacency-csv', label: 'Computation DAG CSV', ext: 'csv', mime: 'text/csv;charset=utf-8' },
  ],

  createDefault(params = {}) {
    return this.getPreset('tm-busy-beaver-3', params);
  },

  getPreset(presetId, params = {}) {
    return buildTuringNeuralInstance(presetId || 'tm-busy-beaver-3', params || {});
  },

  computeInvariants(instance) {
    const d = instance?.data;
    if (!d) return { summary: 'No compute data', items: [] };

    if (d.mode === 'turing-machine') {
      return {
        summary: `${d.verdict} · ${d.totalSteps} steps · 1s=${d.onesCount}`,
        items: [
          {
            key: 'verdict',
            label: 'Halting Verdict',
            value: d.verdict,
            badge:
              d.machineId === 'tm-busy-beaver-3'
                ? 'Lin–Rado Σ(3)=6 (14 steps)'
                : d.machineId === 'tm-binary-inc'
                  ? `${d.input} → ${d.outputTape}`
                  : `Input "${d.input}"`,
            tone: d.verdict === 'REJECT' ? 'warn' : 'good',
          },
          {
            key: 'steps',
            label: 'Steps & Head Pos',
            value: `${d.stepIndex} / ${d.totalSteps}`,
            badge: `Head @ cell ${d.headPos} · State ${d.currentState}`,
            tone: 'info',
          },
          {
            key: 'ones',
            label: 'Written 1s (Σ)',
            value: String(d.onesCount),
            badge: `At current step: ${d.currentOnesCount} ones`,
            tone: 'accent',
          },
          {
            key: 'space',
            label: 'Tape Span',
            value: `${d.tapeWidth} cells`,
            badge: `[${d.tapeMin} .. ${d.tapeMax}] · ${d.stateList.length} states`,
          },
        ],
      };
    }

    if (d.mode === 'nn-xor') {
      return {
        summary: `XOR MLP · MSE=${d.mse.toFixed(4)} · Acc=${(d.accuracy * 100).toFixed(0)}%`,
        items: [
          {
            key: 'mse',
            label: 'Batch MSE Loss',
            value: d.mse.toFixed(4),
            badge: `Start ${d.initialMse.toFixed(4)} · η=${d.learningRate}`,
            tone: d.mse < 0.05 ? 'good' : 'warn',
          },
          {
            key: 'pred',
            label: `Active ŷ(${d.x1},${d.x2})`,
            value: d.output.toFixed(4),
            badge: `Target ${d.target} · Acc ${(d.accuracy * 100).toFixed(0)}%`,
            tone: (d.output >= 0.5 ? 1 : 0) === d.target ? 'good' : 'warn',
          },
          {
            key: 'grad',
            label: 'Backprop Gradient',
            value: `∂L/∂z = ${d.gradOut.toFixed(4)}`,
            badge: `‖∇W₂‖ = ${Math.hypot(...d.gradW2).toFixed(4)}`,
            tone: 'accent',
          },
          {
            key: 'arch',
            label: 'Topology',
            value: '2 → 3 → 1 MLP',
            badge: '13 trainable params (9W + 4b)',
            tone: 'info',
          },
        ],
      };
    }

    if (d.mode === 'nn-attention') {
      const rowOk = d.rowSums.every((s) => Math.abs(s - 1) < 1e-4);
      return {
        summary: `Self-Attention · T=${d.temperature.toFixed(2)} · H=${d.meanEntropy.toFixed(3)} bits`,
        items: [
          {
            key: 'softmax',
            label: 'Row Softmax Sum',
            value: rowOk ? '1.000 ✓' : 'Drift',
            badge: `4×4 matrix · d_k = ${d.dk}`,
            tone: rowOk ? 'good' : 'warn',
          },
          {
            key: 'entropy',
            label: 'Mean Entropy H',
            value: `${d.meanEntropy.toFixed(3)} bits`,
            badge: `Max log₂(4) = ${d.maxEntropy.toFixed(1)} bits`,
            tone: 'accent',
          },
          {
            key: 'temp',
            label: 'Temperature T',
            value: d.temperature.toFixed(2),
            badge: d.temperature < 0.7 ? 'Sharp focus' : d.temperature > 1.5 ? 'Diffuse uniform' : 'Balanced',
            tone: 'info',
          },
          {
            key: 'tokens',
            label: 'Token Context',
            value: d.tokens.join(' · '),
            badge: `Scaled QKᵀ / (√${d.dk}·T)`,
          },
        ],
      };
    }

    return {
      summary: `f=${d.output.toFixed(3)} · ∇f=(${d.dfdx.toFixed(3)}, ${d.dfdy.toFixed(3)})`,
      items: [
        {
          key: 'primal',
          label: 'Forward Output f(x,y)',
          value: d.output.toFixed(4),
          badge: `x=${d.x.toFixed(1)}, y=${d.y.toFixed(1)}`,
          tone: 'good',
        },
        {
          key: 'dfdx',
          label: 'Adjoint ∂f/∂x',
          value: d.dfdx.toFixed(5),
          badge: 'y·cos(xy) + 2x',
          tone: 'accent',
        },
        {
          key: 'dfdy',
          label: 'Adjoint ∂f/∂y',
          value: d.dfdy.toFixed(5),
          badge: 'x·cos(xy) − 1',
          tone: 'accent',
        },
        {
          key: 'dag',
          label: 'Computation DAG',
          value: `${d.nodes.length} nodes · ${d.edges.length} edges`,
          badge: '1 reverse sweep = full ∇f',
          tone: 'info',
        },
      ],
    };
  },

  toSoundproofSpec(instance) {
    const d = instance?.data;

    if (d?.mode === 'turing-machine') {
      const channels = Array.from({ length: d.tapeWidth }, (_, idx) => ({
        index: idx,
        label: `c${d.tapeMin + idx}`,
        pitchIndex: idx,
      }));
      const visHistory = d.history.slice(0, 24);
      const steps = visHistory.map((frame, idx) => {
        const voices = [];
        frame.cells.forEach((cell, cIdx) => {
          if (cell.sym === '1') {
            voices.push({
              channel: cIdx,
              weight: cell.pos === frame.head ? 1.25 : 0.78,
              label: '1',
            });
          } else if (cell.pos === frame.head) {
            voices.push({ channel: cIdx, weight: 0.55, label: frame.state });
          }
        });
        if (voices.length === 0) voices.push({ channel: 0, weight: 0.25, label: frame.state });
        return {
          index: idx,
          label: `t${frame.step}:${frame.state}`,
          durationMult: 1,
          voices,
        };
      });
      return normalizeSoundproofSpec({
        structureId: TURING_NEURAL_PLUGIN_ID,
        instanceId: instance.id,
        title: `${d.title} · Spacetime Curtain`,
        axisTimeLabel: 'Computation Steps t',
        axisPitchLabel: 'Tape Cell Position',
        dualityTheorem:
          '90° transpose swaps Turing spacetime steps with single-cell symbol histories (causal time ↔ spatial memory).',
        channels,
        steps,
      });
    }

    if (d?.mode === 'nn-xor') {
      const channels = [
        { index: 0, label: 'x₁', pitchIndex: 0 },
        { index: 1, label: 'x₂', pitchIndex: 1 },
        { index: 2, label: 'h₀', pitchIndex: 2 },
        { index: 3, label: 'h₁', pitchIndex: 3 },
        { index: 4, label: 'h₂', pitchIndex: 4 },
        { index: 5, label: 'ŷ', pitchIndex: 5 },
      ];
      const steps = d.predictions.map((p, idx) => {
        const fwd = forwardXorSample(d.W1, d.b1, d.W2, d.b2, p.x1, p.x2);
        const voices = [];
        if (p.x1) voices.push({ channel: 0, weight: 0.9 });
        if (p.x2) voices.push({ channel: 1, weight: 0.9 });
        fwd.h.forEach((hv, j) => {
          if (hv > 0.2) voices.push({ channel: 2 + j, weight: Math.max(0.3, hv) });
        });
        voices.push({ channel: 5, weight: Math.max(0.35, fwd.yHat) });
        return {
          index: idx,
          label: `(${p.x1},${p.x2})→${p.target}`,
          durationMult: 1,
          voices,
        };
      });
      return normalizeSoundproofSpec({
        structureId: TURING_NEURAL_PLUGIN_ID,
        instanceId: instance.id,
        title: `${d.title} · XOR Activations`,
        axisTimeLabel: 'XOR Truth Samples',
        axisPitchLabel: 'Network Neurons',
        dualityTheorem:
          '90° transpose swaps sample activations with per-neuron receptive fields (forward pass ↔ backprop adjoint dual).',
        channels,
        steps,
      });
    }

    if (d?.mode === 'nn-attention') {
      const channels = d.tokens.map((tok, idx) => ({ index: idx, label: `K:${tok}`, pitchIndex: idx }));
      const steps = d.tokens.map((tok, i) => ({
        index: i,
        label: `Q:${tok}`,
        durationMult: 1,
        voices: d.weights[i]
          .map((w, j) => (w > 0.08 ? { channel: j, weight: Math.min(1.4, w * 1.6), label: `${(w * 100).toFixed(0)}%` } : null))
          .filter(Boolean),
      }));
      return normalizeSoundproofSpec({
        structureId: TURING_NEURAL_PLUGIN_ID,
        instanceId: instance.id,
        title: `${d.title} · Attention Matrix`,
        axisTimeLabel: 'Query Tokens Q',
        axisPitchLabel: 'Key/Value Tokens K,V',
        dualityTheorem:
          '90° transpose exchanges outgoing Query attention with incoming Key influence (row-stochastic vs column attribution).',
        channels,
        steps,
      });
    }

    // Autodiff DAG
    const channels = d.nodes.map((nd, idx) => ({ index: idx, label: nd.name, pitchIndex: idx }));
    const steps = [
      ...d.nodes.map((nd, idx) => ({
        index: idx,
        label: `fwd:${nd.name}`,
        durationMult: 1,
        voices: [
          {
            channel: idx,
            weight: Math.min(1.3, 0.45 + Math.abs(nd.primal) * 0.25),
            label: nd.primal.toFixed(2),
          },
        ],
      })),
      ...d.nodes
        .slice()
        .reverse()
        .map((nd, rIdx) => ({
          index: d.nodes.length + rIdx,
          label: `adj:${nd.name}`,
          durationMult: 0.9,
          voices: [
            {
              channel: nd.id,
              weight: Math.min(1.3, 0.45 + Math.abs(nd.adjoint) * 0.25),
              label: nd.adjoint.toFixed(2),
            },
          ],
        })),
    ];
    return normalizeSoundproofSpec({
      structureId: TURING_NEURAL_PLUGIN_ID,
      instanceId: instance.id,
      title: `${d.title} · Forward & Reverse Sweep`,
      axisTimeLabel: 'Forward → Reverse Sweeps',
      axisPitchLabel: 'DAG Operator Nodes',
      dualityTheorem:
        '90° transpose links tangent forward-mode JVP with cotangent reverse-mode VJP (adjoint transpose J ↔ Jᵀ).',
      channels,
      steps,
    });
  },

  toCanonicalExchange(instance) {
    const d = instance?.data;

    if (d?.mode === 'nn-autodiff') {
      const n = d.nodes.length;
      const adj = Array.from({ length: n }, () => new Array(n).fill(0));
      const inc = d.edges.map((e) => {
        adj[e.from][e.to] = 1;
        const row = new Array(n).fill(0);
        row[e.from] = 1;
        row[e.to] = 1;
        return row;
      });
      return {
        name: d.title,
        structureId: TURING_NEURAL_PLUGIN_ID,
        incidenceMatrix: inc,
        adjacencyMatrix: adj,
        colLabels: d.nodes.map((nd) => nd.name),
        rowLabels: d.edges.map((e) => `${d.nodes[e.from].name}→${d.nodes[e.to].name}`),
        payload: { presetId: instance.presetId, varX: d.x, varY: d.y },
      };
    }

    const sp = this.toSoundproofSpec(instance);
    return {
      name: instance.name,
      structureId: TURING_NEURAL_PLUGIN_ID,
      incidenceMatrix: sp.incidenceMatrix,
      colLabels: sp.channels.map((c) => c.label),
      rowLabels: sp.steps.map((s) => s.label),
      payload: {
        presetId: instance.presetId,
        tapeInput: d?.input,
        stepIndex: d?.stepIndex,
        trainSteps: d?.trainSteps,
        temperature: d?.temperature,
      },
    };
  },

  fromCanonicalExchange(exchange) {
    const p = exchange?.payload || {};
    if (p.presetId) {
      return this.getPreset(p.presetId, {
        tapeInput: p.tapeInput,
        stepIndex: p.stepIndex,
        trainSteps: p.trainSteps,
        temperature: p.temperature,
        varX: p.varX,
        varY: p.varY,
      });
    }
    return this.getPreset('tm-busy-beaver-3', {});
  },
};
