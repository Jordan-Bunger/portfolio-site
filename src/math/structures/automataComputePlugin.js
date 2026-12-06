/**
 * P8.6 Wave 1 Pure-JS Plugin: Computational Models & Automata
 * (Zero Three.js / DOM dependencies — 100% Node unit-testable)
 *
 * Supports:
 *   - Interactive Step-Through Finite Automata (DFA & NFA with live input string acceptance trace)
 *   - Petri Nets with live enabled-transition detection, interactive token firing & P-invariants
 *   - Single & 2-Qubit Bloch Sphere + Quantum Gate Circuits (H, X, Y, Z, T, CNOT)
 *     with exact complex statevector simulation, Bloch coordinates (⟨X⟩, ⟨Y⟩, ⟨Z⟩),
 *     measurement probabilities, and Von Neumann entanglement entropy S(ρ_A).
 */

import { normalizeSoundproofSpec } from '../structureRegistry.js';

export const AUTOMATA_COMPUTE_PLUGIN_ID = 'automata-compute';

function clampInt(v, lo, hi, fallback) {
  const x = Math.round(Number(v));
  if (!Number.isFinite(x)) return fallback;
  return Math.max(lo, Math.min(hi, x));
}

// ============================================================================
// 1. Finite Automata (DFA / NFA) Step-Through Simulator
// ============================================================================

const AUTOMATA_SPECS = {
  'dfa-div3': {
    title: 'DFA · Binary Divisible by 3',
    kind: 'DFA',
    alphabet: ['0', '1'],
    defaultInput: '110110',
    startStates: [0],
    acceptStates: [0],
    states: [
      { id: 0, label: 'q₀ (≡0)', pos: [0, 1.05, 0] },
      { id: 1, label: 'q₁ (≡1)', pos: [1.18, -0.78, 0.15] },
      { id: 2, label: 'q₂ (≡2)', pos: [-1.18, -0.78, -0.15] },
    ],
    transitions: [
      { from: 0, to: 0, symbol: '0' },
      { from: 0, to: 1, symbol: '1' },
      { from: 1, to: 2, symbol: '0' },
      { from: 1, to: 0, symbol: '1' },
      { from: 2, to: 1, symbol: '0' },
      { from: 2, to: 2, symbol: '1' },
    ],
  },
  'nfa-ends-101': {
    title: 'NFA · Binary Strings Ending in "101"',
    kind: 'NFA',
    alphabet: ['0', '1'],
    defaultInput: '01101',
    startStates: [0],
    acceptStates: [3],
    states: [
      { id: 0, label: 'q₀ (start)', pos: [-1.55, 0.15, 0.1] },
      { id: 1, label: 'q₁ (1)', pos: [-0.52, 0.65, -0.1] },
      { id: 2, label: 'q₂ (10)', pos: [0.55, -0.35, 0.18] },
      { id: 3, label: 'q₃ (101)', pos: [1.55, 0.25, -0.1] },
    ],
    transitions: [
      { from: 0, to: 0, symbol: '0' },
      { from: 0, to: 0, symbol: '1' },
      { from: 0, to: 1, symbol: '1' },
      { from: 1, to: 2, symbol: '0' },
      { from: 2, to: 3, symbol: '1' },
    ],
  },
  'dfa-even-parity': {
    title: 'DFA · Even 0s & Even 1s Parity',
    kind: 'DFA',
    alphabet: ['0', '1'],
    defaultInput: '100110',
    startStates: [0],
    acceptStates: [0],
    states: [
      { id: 0, label: 'EE (acc)', pos: [-0.95, 0.95, 0.15] },
      { id: 1, label: 'OE', pos: [0.95, 0.95, -0.15] },
      { id: 2, label: 'OO', pos: [0.95, -0.95, 0.15] },
      { id: 3, label: 'EO', pos: [-0.95, -0.95, -0.15] },
    ],
    transitions: [
      { from: 0, to: 1, symbol: '0' },
      { from: 1, to: 0, symbol: '0' },
      { from: 3, to: 2, symbol: '0' },
      { from: 2, to: 3, symbol: '0' },
      { from: 0, to: 3, symbol: '1' },
      { from: 3, to: 0, symbol: '1' },
      { from: 1, to: 2, symbol: '1' },
      { from: 2, to: 1, symbol: '1' },
    ],
  },
};

export function simulateAutomaton(specId, rawInput, stepIndexRaw = null) {
  const spec = AUTOMATA_SPECS[specId] || AUTOMATA_SPECS['dfa-div3'];
  const allowed = new Set(spec.alphabet);
  const input = String(rawInput ?? spec.defaultInput)
    .split('')
    .filter((ch) => allowed.has(ch))
    .join('');

  const history = [
    {
      step: 0,
      symbol: null,
      activeStates: [...spec.startStates],
      firedEdges: [],
    },
  ];

  let current = new Set(spec.startStates);
  for (let i = 0; i < input.length; i += 1) {
    const sym = input[i];
    const next = new Set();
    const firedEdges = [];
    spec.transitions.forEach((tr, idx) => {
      if (current.has(tr.from) && tr.symbol === sym) {
        next.add(tr.to);
        firedEdges.push(idx);
      }
    });
    current = next;
    history.push({
      step: i + 1,
      symbol: sym,
      activeStates: [...current].sort((a, b) => a - b),
      firedEdges,
    });
  }

  const maxStep = input.length;
  const stepIndex =
    stepIndexRaw === null || stepIndexRaw === undefined || stepIndexRaw === ''
      ? maxStep
      : clampInt(stepIndexRaw, 0, maxStep, maxStep);
  const frame = history[stepIndex] || history[history.length - 1];
  const finalFrame = history[history.length - 1];
  const acceptSet = new Set(spec.acceptStates);
  const finalAccepted = finalFrame.activeStates.some((s) => acceptSet.has(s));
  const currentAccepted = frame.activeStates.some((s) => acceptSet.has(s));

  return {
    mode: 'automaton',
    specId,
    kind: spec.kind,
    title: spec.title,
    alphabet: spec.alphabet,
    states: spec.states,
    transitions: spec.transitions,
    startStates: spec.startStates,
    acceptStates: spec.acceptStates,
    input,
    stepIndex,
    maxStep,
    history,
    activeStates: frame.activeStates,
    firedEdges: frame.firedEdges,
    currentAccepted,
    finalAccepted,
    statusLabel:
      stepIndex < maxStep
        ? `STEP ${stepIndex}/${maxStep}`
        : finalAccepted
          ? 'ACCEPTED ✓'
          : 'REJECTED ✕',
  };
}

// ============================================================================
// 2. Petri Net Token-Firing Engine
// ============================================================================

const PETRI_SPECS = {
  'petri-producer-consumer': {
    title: 'Petri Net · Producer–Consumer Buffer',
    places: [
      { id: 0, label: 'P0 Ready', pos: [-1.45, 0.72, 0.1], initial: 2 },
      { id: 1, label: 'P1 Buffer', pos: [0, 0.85, 0.25], initial: 1 },
      { id: 2, label: 'P2 FreeSlot', pos: [0, -0.85, -0.25], initial: 2 },
      { id: 3, label: 'P3 Consumed', pos: [1.45, -0.55, 0.1], initial: 1 },
    ],
    transitions: [
      {
        id: 0,
        label: 'T0 Produce',
        pos: [-0.78, 0.0, 0.2],
        inputs: [{ place: 0, weight: 1 }, { place: 2, weight: 1 }],
        outputs: [{ place: 1, weight: 1 }, { place: 0, weight: 1 }],
      },
      {
        id: 1,
        label: 'T1 Consume',
        pos: [0.82, 0.12, -0.15],
        inputs: [{ place: 1, weight: 1 }],
        outputs: [{ place: 2, weight: 1 }, { place: 3, weight: 1 }],
      },
      {
        id: 2,
        label: 'T2 Recycle',
        pos: [0.05, -0.1, 0.65],
        inputs: [{ place: 3, weight: 1 }],
        outputs: [{ place: 0, weight: 0 }],
      },
    ],
    pInvariantNote: 'M(Buffer) + M(FreeSlot) = 3 (Bounded capacity)',
    pInvariantCheck: (m) => m[1] + m[2],
  },
  'petri-mutex': {
    title: 'Petri Net · Mutual Exclusion Semaphore',
    places: [
      { id: 0, label: 'P0 Idle-A', pos: [-1.45, 0.9, 0.1], initial: 1 },
      { id: 1, label: 'P1 Crit-A', pos: [-1.35, -0.9, 0.1], initial: 0 },
      { id: 2, label: 'P2 Mutex', pos: [0, 0, 0.2], initial: 1 },
      { id: 3, label: 'P3 Idle-B', pos: [1.45, 0.9, -0.1], initial: 1 },
      { id: 4, label: 'P4 Crit-B', pos: [1.35, -0.9, -0.1], initial: 0 },
    ],
    transitions: [
      { id: 0, label: 'T0 Lock-A', pos: [-0.75, 0.28, 0.15], inputs: [{ place: 0, weight: 1 }, { place: 2, weight: 1 }], outputs: [{ place: 1, weight: 1 }] },
      { id: 1, label: 'T1 Free-A', pos: [-0.75, -0.45, -0.15], inputs: [{ place: 1, weight: 1 }], outputs: [{ place: 0, weight: 1 }, { place: 2, weight: 1 }] },
      { id: 2, label: 'T2 Lock-B', pos: [0.75, 0.28, -0.15], inputs: [{ place: 3, weight: 1 }, { place: 2, weight: 1 }], outputs: [{ place: 4, weight: 1 }] },
      { id: 3, label: 'T3 Free-B', pos: [0.75, -0.45, 0.15], inputs: [{ place: 4, weight: 1 }], outputs: [{ place: 3, weight: 1 }, { place: 2, weight: 1 }] },
    ],
    pInvariantNote: 'M(Crit-A) + M(Crit-B) + M(Mutex) = 1 (Safety)',
    pInvariantCheck: (m) => m[1] + m[4] + m[2],
  },
};

export function isPetriTransitionEnabled(marking, transition) {
  return transition.inputs.every((arc) => (marking[arc.place] ?? 0) >= arc.weight);
}

export function firePetriTransition(marking, transition) {
  if (!isPetriTransitionEnabled(marking, transition)) return null;
  const next = [...marking];
  for (const arc of transition.inputs) next[arc.place] -= arc.weight;
  for (const arc of transition.outputs) next[arc.place] += arc.weight;
  return next;
}

export function simulatePetriNet(specId, fireStepsRaw = 0) {
  const spec = PETRI_SPECS[specId] || PETRI_SPECS['petri-producer-consumer'];
  const fireSteps = clampInt(fireStepsRaw, 0, 40, 0);
  let marking = spec.places.map((p) => p.initial);
  const firedTrace = [];
  let lastFired = -1;

  for (let s = 0; s < fireSteps; s += 1) {
    // Round-robin enabled transition selection for deterministic live animation
    const nT = spec.transitions.length;
    let chosen = -1;
    for (let offset = 1; offset <= nT; offset += 1) {
      const idx = (lastFired + offset + nT) % nT;
      if (isPetriTransitionEnabled(marking, spec.transitions[idx])) {
        chosen = idx;
        break;
      }
    }
    if (chosen === -1) break;
    marking = firePetriTransition(marking, spec.transitions[chosen]);
    lastFired = chosen;
    firedTrace.push(chosen);
  }

  const enabledTransitions = spec.transitions
    .filter((tr) => isPetriTransitionEnabled(marking, tr))
    .map((tr) => tr.id);

  return {
    mode: 'petri',
    specId,
    title: spec.title,
    places: spec.places.map((p, i) => ({ ...p, tokens: marking[i] })),
    transitions: spec.transitions.map((tr) => ({
      ...tr,
      enabled: enabledTransitions.includes(tr.id),
      justFired: tr.id === lastFired,
    })),
    marking,
    fireSteps,
    firedTrace,
    lastFired,
    enabledTransitions,
    totalTokens: marking.reduce((a, b) => a + b, 0),
    pInvariantValue: spec.pInvariantCheck(marking),
    pInvariantNote: spec.pInvariantNote,
    deadlocked: enabledTransitions.length === 0,
  };
}

// ============================================================================
// 3. Exact Complex Statevector Quantum Circuit & Bloch Sphere Simulator
// ============================================================================

const INV_SQRT2 = 1 / Math.SQRT2;

function cMul([ar, ai], [br, bi]) {
  return [ar * br - ai * bi, ar * bi + ai * br];
}

function cAdd([ar, ai], [br, bi]) {
  return [ar + br, ai + bi];
}

function cAbsSq([r, i]) {
  return r * r + i * i;
}

const SINGLE_GATES = {
  H: [
    [[INV_SQRT2, 0], [INV_SQRT2, 0]],
    [[INV_SQRT2, 0], [-INV_SQRT2, 0]],
  ],
  X: [
    [[0, 0], [1, 0]],
    [[1, 0], [0, 0]],
  ],
  Y: [
    [[0, 0], [0, -1]],
    [[0, 1], [0, 0]],
  ],
  Z: [
    [[1, 0], [0, 0]],
    [[0, 0], [-1, 0]],
  ],
  T: [
    [[1, 0], [0, 0]],
    [[0, 0], [INV_SQRT2, INV_SQRT2]],
  ],
};

function applySingleQubitGate(state, numQubits, targetQubit, gateMatrix) {
  const dim = 1 << numQubits;
  const next = Array.from({ length: dim }, () => [0, 0]);
  const bit = 1 << (numQubits - 1 - targetQubit);
  for (let i = 0; i < dim; i += 1) {
    if ((i & bit) !== 0) continue;
    const j = i | bit;
    const a0 = state[i];
    const a1 = state[j];
    next[i] = cAdd(cMul(gateMatrix[0][0], a0), cMul(gateMatrix[0][1], a1));
    next[j] = cAdd(cMul(gateMatrix[1][0], a0), cMul(gateMatrix[1][1], a1));
  }
  return next;
}

function applyCNOT(state, numQubits, controlQubit = 0, targetQubit = 1) {
  if (numQubits < 2) return state;
  const dim = 1 << numQubits;
  const next = state.map((c) => [...c]);
  const cBit = 1 << (numQubits - 1 - controlQubit);
  const tBit = 1 << (numQubits - 1 - targetQubit);
  for (let i = 0; i < dim; i += 1) {
    if ((i & cBit) !== 0 && (i & tBit) === 0) {
      const j = i | tBit;
      const tmp = next[i];
      next[i] = next[j];
      next[j] = tmp;
    }
  }
  return next;
}

/**
 * Computes reduced single-qubit density matrix ρ_q and Bloch vector (⟨X⟩, ⟨Y⟩, ⟨Z⟩)
 * plus purity Tr(ρ²) and Von Neumann entanglement entropy S(ρ) in bits.
 */
function computeQubitBloch(state, numQubits, qubitIndex) {
  const dim = 1 << numQubits;
  const bit = 1 << (numQubits - 1 - qubitIndex);
  let rho00 = 0;
  let rho11 = 0;
  let rho01Re = 0;
  let rho01Im = 0;

  for (let i = 0; i < dim; i += 1) {
    if ((i & bit) !== 0) continue;
    const j = i | bit;
    const [a0r, a0i] = state[i];
    const [a1r, a1i] = state[j];
    rho00 += a0r * a0r + a0i * a0i;
    rho11 += a1r * a1r + a1i * a1i;
    // ρ01 = Σ a0 * conj(a1)
    rho01Re += a0r * a1r + a0i * a1i;
    rho01Im += a0i * a1r - a0r * a1i;
  }

  const bx = 2 * rho01Re;
  const by = -2 * rho01Im;
  const bz = rho00 - rho11;
  const rLen = Math.min(1, Math.hypot(bx, by, bz));
  const purity = 0.5 * (1 + rLen * rLen);

  // Eigenvalues of 2×2 reduced density matrix are (1 ± r)/2
  const lam1 = Math.max(0, 0.5 * (1 + rLen));
  const lam2 = Math.max(0, 0.5 * (1 - rLen));
  const hTerm = (x) => (x > 1e-12 ? -x * Math.log2(x) : 0);
  const entropyBits = hTerm(lam1) + hTerm(lam2);

  return {
    qubit: qubitIndex,
    bloch: [Number(bx.toFixed(4)), Number(by.toFixed(4)), Number(bz.toFixed(4))],
    radius: Number(rLen.toFixed(4)),
    p0: Number(rho00.toFixed(4)),
    p1: Number(rho11.toFixed(4)),
    purity: Number(purity.toFixed(4)),
    entropyBits: Number(entropyBits.toFixed(4)),
  };
}

export function parseGateSequence(rawSeq, numQubits = 1) {
  const tokens = String(rawSeq || '')
    .toUpperCase()
    .split(/[\s,;→>-]+/)
    .map((t) => t.trim())
    .filter(Boolean);
  const gates = [];
  for (const tok of tokens) {
    if (tok === 'CNOT' || tok === 'CX') {
      if (numQubits >= 2) gates.push({ gate: 'CNOT', target: 1, control: 0, label: 'CNOT' });
      continue;
    }
    const m = tok.match(/^([HXYZT])([01])?$/);
    if (m) {
      const gate = m[1];
      const target = m[2] !== undefined ? Math.min(numQubits - 1, Number(m[2])) : 0;
      gates.push({ gate, target, label: numQubits > 1 ? `${gate}${target}` : gate });
    }
  }
  return gates;
}

export function simulateQuantumCircuit(numQubitsRaw = 1, rawGateSeq = 'H, T') {
  const numQubits = numQubitsRaw >= 2 ? 2 : 1;
  const dim = 1 << numQubits;
  const gates = parseGateSequence(rawGateSeq, numQubits);

  let state = Array.from({ length: dim }, (_, i) => (i === 0 ? [1, 0] : [0, 0]));
  const trace = [{ step: 0, label: '|0⟩', probs: state.map(cAbsSq) }];

  gates.forEach((g, idx) => {
    if (g.gate === 'CNOT') {
      state = applyCNOT(state, numQubits, g.control ?? 0, g.target ?? 1);
    } else if (SINGLE_GATES[g.gate]) {
      state = applySingleQubitGate(state, numQubits, g.target, SINGLE_GATES[g.gate]);
    }
    trace.push({
      step: idx + 1,
      label: g.label,
      probs: state.map((c) => Number(cAbsSq(c).toFixed(4))),
    });
  });

  const basisLabels = numQubits === 1 ? ['|0⟩', '|1⟩'] : ['|00⟩', '|01⟩', '|10⟩', '|11⟩'];
  const probabilities = state.map((c, idx) => ({
    basis: basisLabels[idx],
    prob: Number(cAbsSq(c).toFixed(4)),
    re: Number(c[0].toFixed(4)),
    im: Number(c[1].toFixed(4)),
    phase: Number(Math.atan2(c[1], c[0]).toFixed(4)),
  }));

  const qubits = Array.from({ length: numQubits }, (_, q) => computeQubitBloch(state, numQubits, q));
  const entanglementEntropy = numQubits === 2 ? qubits[0].entropyBits : 0;

  return {
    mode: 'quantum',
    numQubits,
    gateSequence: gates.map((g) => g.label).join(' '),
    gates,
    state,
    probabilities,
    qubits,
    entanglementEntropy,
    trace,
  };
}

// ============================================================================
// Plugin Definition
// ============================================================================

function buildAutomataInstance(presetId, params = {}) {
  if (presetId === 'quantum-bloch-1q' || presetId === 'quantum-bell-2q') {
    const numQubits = presetId === 'quantum-bell-2q' ? 2 : 1;
    const defaultSeq = numQubits === 2 ? 'H0 CNOT' : 'H T';
    const seq = params.gateSequence !== undefined && params.gateSequence !== '' ? params.gateSequence : defaultSeq;
    const data = simulateQuantumCircuit(numQubits, seq);
    return {
      id: `${AUTOMATA_COMPUTE_PLUGIN_ID}-${presetId}`,
      structureId: AUTOMATA_COMPUTE_PLUGIN_ID,
      presetId,
      name:
        numQubits === 2
          ? `2-Qubit Quantum Circuit (${data.gateSequence || '|00⟩'})`
          : `Bloch Sphere Qubit (${data.gateSequence || '|0⟩'})`,
      source: 'preset',
      data,
    };
  }

  if (presetId === 'petri-producer-consumer' || presetId === 'petri-mutex') {
    const fireSteps = clampInt(params.petriSteps ?? 0, 0, 40, 0);
    const data = simulatePetriNet(presetId, fireSteps);
    return {
      id: `${AUTOMATA_COMPUTE_PLUGIN_ID}-${presetId}`,
      structureId: AUTOMATA_COMPUTE_PLUGIN_ID,
      presetId,
      name: data.title,
      source: 'preset',
      data,
    };
  }

  const specId = AUTOMATA_SPECS[presetId] ? presetId : 'dfa-div3';
  const spec = AUTOMATA_SPECS[specId];
  const inputStr = params.inputString !== undefined && params.inputString !== '' ? params.inputString : spec.defaultInput;
  const stepIdx = params.stepIndex !== undefined && params.stepIndex !== '' ? params.stepIndex : null;
  const data = simulateAutomaton(specId, inputStr, stepIdx);
  return {
    id: `${AUTOMATA_COMPUTE_PLUGIN_ID}-${specId}`,
    structureId: AUTOMATA_COMPUTE_PLUGIN_ID,
    presetId: specId,
    name: data.title,
    source: 'preset',
    data,
  };
}

export const automataComputePlugin = {
  id: AUTOMATA_COMPUTE_PLUGIN_ID,
  name: 'Computational Automata & Quantum',
  shortName: 'Automata & Qubits',
  category: 'analysis-compute',
  phase: 'P8.6',
  status: 'live',
  accent: '#a855f7',
  symbol: '⚙',
  summary:
    'Interactive step-through Finite Automata (DFA/NFA with live string trace), Petri Nets with animated token firing, and Single/2-Qubit Bloch Spheres & Quantum Gate Circuits (H, X, Y, Z, T, CNOT).',
  presets: [
    { id: 'quantum-bloch-1q', name: 'Single-Qubit Bloch Sphere (H, X, Y, Z, T)' },
    { id: 'quantum-bell-2q', name: '2-Qubit Bell Entanglement Circuit (H₀ → CNOT)' },
    { id: 'dfa-div3', name: 'DFA · Binary Divisible by 3 (Step-Through)' },
    { id: 'nfa-ends-101', name: 'NFA · Ends with "101" (Subset Trace)' },
    { id: 'petri-producer-consumer', name: 'Petri Net · Producer–Consumer Buffer' },
    { id: 'petri-mutex', name: 'Petri Net · Mutual Exclusion Semaphore' },
    { id: 'dfa-even-parity', name: 'DFA · Even 0s & Even 1s Parity' },
  ],
  resetParamsOnPresetChange: ['inputString', 'stepIndex', 'petriSteps', 'gateSequence'],
  paramSchema: [],

  getParamSchema(instance) {
    const mode = instance?.data?.mode || 'quantum';
    if (mode === 'automaton') {
      return [
        {
          id: 'inputString',
          label: 'Input Tape String (0/1)',
          type: 'text',
          defaultValue: instance.data.input,
          placeholder: 'e.g. 110110',
        },
        {
          id: 'dfaControls',
          label: 'Step-Through Automaton',
          type: 'actions',
          buttons: [
            { label: '⏮ Reset', action: 'dfa-reset' },
            { label: 'Step →', action: 'dfa-step', active: true },
            { label: '⏭ Run All', action: 'dfa-run' },
          ],
        },
      ];
    }

    if (mode === 'petri') {
      return [
        {
          id: 'petriControls',
          label: 'Petri Token Firing',
          type: 'actions',
          buttons: [
            { label: '🔥 Fire Enabled Transition', action: 'petri-fire', active: true },
            { label: '⏮ Reset Marking', action: 'petri-reset' },
          ],
        },
      ];
    }

    const is2Q = instance?.data?.numQubits === 2;
    const buttons = [
      { label: '+ H', action: 'q-gate', arg: 'H0' },
      { label: '+ X', action: 'q-gate', arg: 'X0' },
      { label: '+ Y', action: 'q-gate', arg: 'Y0' },
      { label: '+ Z', action: 'q-gate', arg: 'Z0' },
      { label: '+ T', action: 'q-gate', arg: 'T0' },
    ];
    if (is2Q) buttons.push({ label: '+ CNOT', action: 'q-gate', arg: 'CNOT', active: true });
    buttons.push({ label: 'Reset |0⟩', action: 'q-reset' });

    return [
      {
        id: 'gateSequence',
        label: 'Quantum Gate Circuit',
        type: 'text',
        defaultValue: instance?.data?.gateSequence || (is2Q ? 'H0 CNOT' : 'H T'),
        placeholder: is2Q ? 'H0 CNOT X1' : 'H T Z',
      },
      {
        id: 'qGates',
        label: 'Append Quantum Gate',
        type: 'actions',
        buttons,
      },
    ];
  },

  getLiveReadout(instance) {
    const d = instance?.data;
    if (!d) return null;
    if (d.mode === 'automaton') {
      const read = d.input.slice(0, d.stepIndex);
      const rem = d.input.slice(d.stepIndex);
      const stLabels = d.activeStates.map((id) => d.states[id]?.label || `q${id}`).join(', ') || '∅';
      return {
        primary: `${d.statusLabel}  [${read}▸${rem}]`,
        secondary: `Active State(s): { ${stLabels} }`,
        extra: `Tape Step ${d.stepIndex} of ${d.maxStep} · ${d.kind}`,
      };
    }
    if (d.mode === 'petri') {
      return {
        primary: `M = (${d.marking.join(', ')})`,
        secondary: `Enabled: ${d.enabledTransitions.length > 0 ? d.enabledTransitions.map((i) => d.transitions[i].label).join(', ') : 'DEADLOCK'}`,
        extra: `Fired ${d.fireSteps}× · ${d.pInvariantNote}`,
      };
    }
    if (d.mode === 'quantum') {
      const q0 = d.qubits[0];
      const topProbs = d.probabilities
        .filter((p) => p.prob > 0.001)
        .map((p) => `${p.basis}:${(p.prob * 100).toFixed(0)}%`)
        .join('  ');
      return {
        primary: topProbs || '|0⟩:100%',
        secondary: `q₀ Bloch (${q0.bloch[0].toFixed(2)}, ${q0.bloch[1].toFixed(2)}, ${q0.bloch[2].toFixed(2)}) · |r|=${q0.radius.toFixed(2)}`,
        extra:
          d.numQubits === 2
            ? `Entanglement S(ρ_A) = ${d.entanglementEntropy.toFixed(3)} bits · ${d.gates.length} gates`
            : `Purity Tr(ρ²) = ${q0.purity.toFixed(3)} · ${d.gates.length} gates`,
      };
    }
    return null;
  },

  handleAction(action, arg, { instance, params } = {}) {
    const d = instance?.data;
    if (!d) return null;

    if (action === 'dfa-reset') {
      return { params: { stepIndex: 0 }, playChime: 293.66 };
    }
    if (action === 'dfa-step') {
      const nextStep = Math.min(d.maxStep ?? 0, (d.stepIndex ?? 0) + 1);
      return { params: { stepIndex: nextStep }, playChime: 440 };
    }
    if (action === 'dfa-run') {
      return { params: { stepIndex: d.maxStep ?? 0 }, playChime: 523.25 };
    }

    if (action === 'petri-fire') {
      return { params: { petriSteps: (d.fireSteps ?? 0) + 1 }, playChime: 392 };
    }
    if (action === 'petri-reset') {
      return { params: { petriSteps: 0 }, playChime: 261.63 };
    }

    if (action === 'q-gate') {
      const cur = (params?.gateSequence ?? d.gateSequence ?? '').trim();
      const nextSeq = cur ? `${cur} ${arg}` : String(arg);
      return { params: { gateSequence: nextSeq }, playChime: 587.33 };
    }
    if (action === 'q-reset') {
      return { params: { gateSequence: '' }, playChime: 261.63 };
    }
    return null;
  },

  exportFormats: [
    { id: 'suite-json', label: 'Suite JSON (v1)', ext: 'json', mime: 'application/json;charset=utf-8' },
    { id: 'csv', label: 'Trace / State CSV', ext: 'csv', mime: 'text/csv;charset=utf-8' },
    { id: 'adjacency-csv', label: 'Transition Graph CSV', ext: 'csv', mime: 'text/csv;charset=utf-8' },
  ],

  createDefault(params = {}) {
    return this.getPreset('quantum-bloch-1q', params);
  },

  getPreset(presetId, params = {}) {
    return buildAutomataInstance(presetId || 'quantum-bloch-1q', params || {});
  },

  computeInvariants(instance) {
    const d = instance?.data;
    if (!d) return { summary: 'No computation data', items: [] };

    if (d.mode === 'automaton') {
      return {
        summary: `${d.kind} · ${d.states.length} states · ${d.statusLabel}`,
        items: [
          {
            key: 'verdict',
            label: 'String Acceptance',
            value: d.finalAccepted ? 'ACCEPTED' : 'REJECTED',
            badge: `Input "${d.input || 'ε'}"`,
            tone: d.finalAccepted ? 'good' : 'warn',
          },
          {
            key: 'model',
            label: 'Automaton Class',
            value: `${d.kind} (Regular)`,
            badge: `Σ = {${d.alphabet.join(', ')}}`,
          },
          {
            key: 'states',
            label: 'States |Q| · δ',
            value: `${d.states.length}Q · ${d.transitions.length}δ`,
            badge: `${d.acceptStates.length} accept state(s)`,
          },
          {
            key: 'active',
            label: 'Active Subset',
            value: `{ ${d.activeStates.map((i) => `q${i}`).join(', ') || '∅'} }`,
            badge: `Step ${d.stepIndex}/${d.maxStep}`,
          },
        ],
      };
    }

    if (d.mode === 'petri') {
      return {
        summary: `Petri Net · M=(${d.marking.join(',')}) · ${d.deadlocked ? 'Deadlocked' : 'Live'}`,
        items: [
          {
            key: 'liveness',
            label: 'Enabled Transitions',
            value: `${d.enabledTransitions.length} / ${d.transitions.length}`,
            badge: d.deadlocked ? 'Deadlock reached' : 'Live & fireable',
            tone: d.deadlocked ? 'warn' : 'good',
          },
          {
            key: 'pinv',
            label: 'P-Invariant Check',
            value: `Sum = ${d.pInvariantValue}`,
            badge: d.pInvariantNote,
            tone: 'good',
          },
          { key: 'tokens', label: 'Total Tokens', value: String(d.totalTokens), badge: `${d.places.length} places` },
          { key: 'fires', label: 'Firing Count', value: `${d.fireSteps} steps`, badge: `${d.transitions.length} transitions` },
        ],
      };
    }

    const q0 = d.qubits[0];
    return {
      summary: `${d.numQubits}Q Circuit · ${d.gates.length} gates · S=${d.entanglementEntropy} bits`,
      items: [
        {
          key: 'bloch',
          label: 'Bloch Vector q₀',
          value: `(${q0.bloch[0].toFixed(2)}, ${q0.bloch[1].toFixed(2)}, ${q0.bloch[2].toFixed(2)})`,
          badge: `|r| = ${q0.radius.toFixed(2)}`,
          tone: 'good',
        },
        {
          key: 'entropy',
          label: 'Entanglement S(ρ_A)',
          value: `${d.entanglementEntropy.toFixed(3)} bits`,
          badge: d.entanglementEntropy > 0.9 ? 'Maximally Entangled (Bell!)' : d.entanglementEntropy > 0.01 ? 'Entangled' : 'Separable / Pure',
          tone: d.entanglementEntropy > 0.5 ? 'warn' : 'good',
        },
        {
          key: 'probs',
          label: 'Measurement P(|0⟩)',
          value: `${(q0.p0 * 100).toFixed(1)}%`,
          badge: `P(|1⟩) = ${(q0.p1 * 100).toFixed(1)}%`,
        },
        {
          key: 'gates',
          label: 'Circuit Depth',
          value: `${d.gates.length} gates`,
          badge: `${d.numQubits} qubit${d.numQubits > 1 ? 's' : ''} (dim ${1 << d.numQubits})`,
        },
      ],
    };
  },

  toSoundproofSpec(instance) {
    const d = instance?.data;
    if (d?.mode === 'automaton') {
      const channels = d.states.map((st, idx) => ({
        index: idx,
        label: st.label,
        pitchIndex: idx,
      }));
      const steps = d.history.map((h, idx) => ({
        index: idx,
        label: h.symbol === null ? 'start' : `in:${h.symbol}`,
        durationMult: 1,
        voices:
          h.activeStates.length > 0
            ? h.activeStates.map((stId) => ({ channel: stId, weight: 1, label: `q${stId}` }))
            : [{ channel: 0, weight: 0.25, label: '∅' }],
      }));
      return normalizeSoundproofSpec({
        structureId: AUTOMATA_COMPUTE_PLUGIN_ID,
        instanceId: instance.id,
        title: `${d.title} · Execution Trace`,
        axisTimeLabel: 'Input Tape Steps',
        axisPitchLabel: 'Automaton States Q',
        dualityTheorem:
          '90° transpose swaps input-tape computation steps with state visitation profiles (forward vs reverse automaton).',
        channels,
        steps,
      });
    }

    if (d?.mode === 'petri') {
      const channels = d.places.map((p, idx) => ({ index: idx, label: p.label, pitchIndex: idx }));
      const steps = d.transitions.map((tr, idx) => {
        const touched = new Set([...tr.inputs.map((a) => a.place), ...tr.outputs.map((a) => a.place)]);
        return {
          index: idx,
          label: tr.label,
          durationMult: tr.enabled ? 1.1 : 0.75,
          voices: [...touched].map((pIdx) => ({ channel: pIdx, weight: tr.enabled ? 1.0 : 0.45 })),
        };
      });
      return normalizeSoundproofSpec({
        structureId: AUTOMATA_COMPUTE_PLUGIN_ID,
        instanceId: instance.id,
        title: `${d.title} · Place–Transition Incidence`,
        axisTimeLabel: 'Petri Transitions T',
        axisPitchLabel: 'Token Places P',
        dualityTheorem:
          '90° transpose exchanges Petri Net Places and Transitions (dual net N* preserves incidence invariants).',
        channels,
        steps,
      });
    }

    const basisLabels = d.probabilities.map((p) => p.basis);
    const channels = basisLabels.map((lbl, idx) => ({
      index: idx,
      label: lbl,
      pitchIndex: idx,
      freqRatio: 1 + idx * 0.25,
    }));
    const steps = d.trace.map((tr, idx) => ({
      index: idx,
      label: tr.label,
      durationMult: 1,
      voices: tr.probs
        .map((prob, ch) => (prob > 0.02 ? { channel: ch, weight: Math.min(1.2, Math.sqrt(prob)) } : null))
        .filter(Boolean),
    }));
    return normalizeSoundproofSpec({
      structureId: AUTOMATA_COMPUTE_PLUGIN_ID,
      instanceId: instance.id,
      title: `${instance.name} · Quantum Amplitude Trace`,
      axisTimeLabel: 'Circuit Gate Layers',
      axisPitchLabel: 'Computational Basis |x⟩',
      dualityTheorem:
        '90° transpose swaps unitary gate layers with basis-state amplitude trajectories (Schrödinger ↔ Heisenberg picture).',
      channels,
      steps,
    });
  },

  toCanonicalExchange(instance) {
    const d = instance?.data;
    if (d?.mode === 'automaton') {
      const n = d.states.length;
      const adj = Array.from({ length: n }, () => new Array(n).fill(0));
      const inc = [];
      for (const tr of d.transitions) {
        adj[tr.from][tr.to] = 1;
        const row = new Array(n).fill(0);
        row[tr.from] = 1;
        row[tr.to] = 1;
        inc.push(row);
      }
      return {
        name: d.title,
        structureId: AUTOMATA_COMPUTE_PLUGIN_ID,
        incidenceMatrix: inc,
        adjacencyMatrix: adj,
        colLabels: d.states.map((s) => s.label),
        rowLabels: d.transitions.map((tr) => `${tr.from}→${tr.to}(${tr.symbol})`),
        payload: { presetId: instance.presetId, mode: 'automaton' },
      };
    }

    if (d?.mode === 'petri') {
      const nP = d.places.length;
      const inc = d.transitions.map((tr) => {
        const row = new Array(nP).fill(0);
        for (const a of tr.inputs) row[a.place] = 1;
        for (const a of tr.outputs) row[a.place] = 1;
        return row;
      });
      return {
        name: d.title,
        structureId: AUTOMATA_COMPUTE_PLUGIN_ID,
        incidenceMatrix: inc,
        colLabels: d.places.map((p) => p.label),
        rowLabels: d.transitions.map((tr) => tr.label),
        payload: { presetId: instance.presetId, mode: 'petri' },
      };
    }

    const sp = this.toSoundproofSpec(instance);
    return {
      name: instance.name,
      structureId: AUTOMATA_COMPUTE_PLUGIN_ID,
      incidenceMatrix: sp.incidenceMatrix,
      colLabels: sp.channels.map((c) => c.label),
      rowLabels: sp.steps.map((s) => s.label),
      payload: { presetId: instance.presetId, mode: 'quantum', gateSequence: d.gateSequence },
    };
  },

  fromCanonicalExchange(exchange) {
    if (exchange?.payload?.presetId) {
      return this.getPreset(exchange.payload.presetId, {});
    }
    return this.getPreset('dfa-div3', {});
  },
};
