/**
 * Pure-JS Math & CS Arcade Mini-Games Engine & Daily Timed Gauntlet (P11.2)
 * (Zero DOM / Three.js dependencies — 100% Node unit-testable)
 *
 * Powers 3 dedicated playable Math/CS mini-games (6 progressive stages each = 18 total)
 * plus a deterministic UTC-date-seeded 3-Stage Daily Timed Gauntlet (DFA → Cellular → Nash):
 *   1. DFA Builder (`/games/dfa-builder`)
 *   2. Game of Life / Cellular Automata Challenges (`/games/cellular-challenges`)
 *   3. Nash Equilibrium Duel (`/games/nash-duel`)
 *   4. Daily / Timed Challenge Gauntlet (`/games/daily-challenge`)
 */

export const ARCADE_MODES = Object.freeze([
  'dfa-builder',
  'cellular-challenges',
  'nash-duel',
  'daily-challenge',
]);

// ============================================================================
// 1. DFA BUILDER — 6 Progressive Stages
// ============================================================================

export const DFA_STAGES = Object.freeze([
  {
    id: 'dfa-starts-1',
    index: 0,
    title: '01 · Binary Gatekeeper (Starts with 1)',
    goal: 'Accept all non-empty binary strings that begin with 1.',
    parStates: 3,
    maxStates: 4,
    initialDfa: {
      states: [
        { id: 0, label: 'q0', accept: false, on0: 0, on1: 1 },
        { id: 1, label: 'q1', accept: true, on0: 1, on1: 1 },
        { id: 2, label: 'q2', accept: false, on0: 2, on1: 2 },
      ],
      start: 0,
    },
    tests: [
      { input: '1', expect: true },
      { input: '10', expect: true },
      { input: '1011', expect: true },
      { input: '', expect: false },
      { input: '0', expect: false },
      { input: '01', expect: false },
      { input: '0111', expect: false },
    ],
    hint: 'Send q0 on 0 to a dead trap state q2 (loops to itself on 0 and 1), and q0 on 1 to accepting q1.',
  },
  {
    id: 'dfa-ends-0',
    index: 1,
    title: '02 · Trailing Zero Detector',
    goal: 'Accept all binary strings that end with 0.',
    parStates: 2,
    maxStates: 4,
    initialDfa: {
      states: [
        { id: 0, label: 'q0', accept: false, on0: 0, on1: 0 },
        { id: 1, label: 'q1', accept: true, on0: 1, on1: 0 },
      ],
      start: 0,
    },
    tests: [
      { input: '0', expect: true },
      { input: '10', expect: true },
      { input: '1100', expect: true },
      { input: '', expect: false },
      { input: '1', expect: false },
      { input: '01', expect: false },
      { input: '101', expect: false },
    ],
    hint: 'Every 0 transitions to the accepting state q1; every 1 returns to q0.',
  },
  {
    id: 'dfa-even-zeros',
    index: 2,
    title: '03 · Parity Filter (Even 0s)',
    goal: 'Accept all strings containing an even number of 0s (including empty string).',
    parStates: 2,
    maxStates: 4,
    initialDfa: {
      states: [
        { id: 0, label: 'q0', accept: true, on0: 0, on1: 0 },
        { id: 1, label: 'q1', accept: false, on0: 1, on1: 1 },
      ],
      start: 0,
    },
    tests: [
      { input: '', expect: true },
      { input: '1', expect: true },
      { input: '00', expect: true },
      { input: '10101', expect: true },
      { input: '0', expect: false },
      { input: '0100', expect: false },
      { input: '000', expect: false },
    ],
    hint: 'Reading 0 toggles between q0 (even, accept) and q1 (odd); reading 1 stays put.',
  },
  {
    id: 'dfa-contains-11',
    index: 3,
    title: '04 · Double-Pulse Sensor (Contains 11)',
    goal: 'Accept all binary strings containing two consecutive 1s ("11").',
    parStates: 3,
    maxStates: 4,
    initialDfa: {
      states: [
        { id: 0, label: 'q0', accept: false, on0: 0, on1: 1 },
        { id: 1, label: 'q1', accept: false, on0: 0, on1: 1 },
        { id: 2, label: 'q2', accept: true, on0: 2, on1: 2 },
      ],
      start: 0,
    },
    tests: [
      { input: '11', expect: true },
      { input: '0110', expect: true },
      { input: '1011', expect: true },
      { input: '', expect: false },
      { input: '10101', expect: false },
      { input: '010', expect: false },
      { input: '1', expect: false },
    ],
    hint: 'From q1 (saw one 1), a second 1 enters accepting sink q2; a 0 resets to q0.',
  },
  {
    id: 'dfa-ends-101',
    index: 4,
    title: '05 · Sync Pattern (Ends with 101)',
    goal: 'Accept all binary strings ending with the suffix "101".',
    parStates: 4,
    maxStates: 4,
    initialDfa: {
      states: [
        { id: 0, label: 'q0', accept: false, on0: 0, on1: 1 },
        { id: 1, label: 'q1', accept: false, on0: 2, on1: 1 },
        { id: 2, label: 'q2', accept: false, on0: 0, on1: 1 },
        { id: 3, label: 'q3', accept: true, on0: 0, on1: 1 },
      ],
      start: 0,
    },
    tests: [
      { input: '101', expect: true },
      { input: '1101', expect: true },
      { input: '10101', expect: true },
      { input: '00101', expect: true },
      { input: '10', expect: false },
      { input: '1010', expect: false },
      { input: '1011', expect: false },
    ],
    hint: 'q2 on 1 reaches accepting q3; from q3, a 0 preserves the "10" suffix by looping back to q2!',
  },
  {
    id: 'dfa-div-3',
    index: 5,
    title: '06 · Modular Automaton (Divisible by 3)',
    goal: 'Accept binary integers whose value is divisible by 3 (mod 3 ≡ 0; empty string accepted).',
    parStates: 3,
    maxStates: 4,
    initialDfa: {
      states: [
        { id: 0, label: 'r0', accept: true, on0: 0, on1: 1 },
        { id: 1, label: 'r1', accept: false, on0: 0, on1: 0 },
        { id: 2, label: 'r2', accept: false, on0: 0, on1: 0 },
      ],
      start: 0,
    },
    tests: [
      { input: '0', expect: true },
      { input: '11', expect: true },
      { input: '110', expect: true },
      { input: '1001', expect: true },
      { input: '1111', expect: true },
      { input: '1', expect: false },
      { input: '10', expect: false },
      { input: '101', expect: false },
      { input: '111', expect: false },
    ],
    hint: 'State r_k tracks remainder k mod 3: appending bit b transitions to (2k + b) mod 3.',
  },
]);

export function simulateDfa(dfa, inputStr = '') {
  const states = Array.isArray(dfa?.states) ? dfa.states : [];
  if (states.length === 0) {
    return { accepted: false, finalState: -1, trace: [] };
  }
  const byId = new Map(states.map((s) => [s.id, s]));
  let cur = byId.has(dfa.start) ? dfa.start : states[0].id;
  const trace = [cur];
  for (const ch of String(inputStr || '')) {
    const st = byId.get(cur);
    if (!st) break;
    const next = ch === '1' ? st.on1 : st.on0;
    cur = byId.has(next) ? next : cur;
    trace.push(cur);
  }
  const finalObj = byId.get(cur);
  return {
    accepted: Boolean(finalObj?.accept),
    finalState: cur,
    trace,
  };
}

export function evaluateDfaStage(dfa, stage) {
  const results = (stage?.tests || []).map((tc) => {
    const sim = simulateDfa(dfa, tc.input);
    return {
      input: tc.input,
      expect: tc.expect,
      actual: sim.accepted,
      passed: sim.accepted === tc.expect,
      trace: sim.trace,
    };
  });
  const passedCount = results.filter((r) => r.passed).length;
  const solved = results.length > 0 && passedCount === results.length;
  const stateCount = Array.isArray(dfa?.states) ? dfa.states.length : 0;
  const metPar = solved && stateCount <= (stage?.parStates || stateCount);
  const score = solved ? 1000 + (metPar ? 250 : 0) : Math.round((passedCount / Math.max(1, results.length)) * 500);
  return {
    solved,
    metPar,
    passedCount,
    totalCount: results.length,
    score,
    results,
  };
}

// ============================================================================
// 2. GAME OF LIFE / CELLULAR AUTOMATA CHALLENGES — 6 Progressive Stages
// ============================================================================

export const CELLULAR_GRID_SIZE = 8;

export function createEmptyGrid(size = CELLULAR_GRID_SIZE) {
  return Array.from({ length: size }, () => new Array(size).fill(0));
}

export function cloneGrid(grid) {
  return grid.map((row) => row.slice());
}

export function countLiveCells(grid) {
  let n = 0;
  for (const row of grid) {
    for (const v of row) if (v) n += 1;
  }
  return n;
}

export function gridsEqual(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  for (let r = 0; r < a.length; r += 1) {
    for (let c = 0; c < a[r].length; c += 1) {
      if ((a[r][c] ? 1 : 0) !== (b[r][c] ? 1 : 0)) return false;
    }
  }
  return true;
}

export function stepLifeGrid(grid, { wrap = false } = {}) {
  const n = grid.length;
  const next = createEmptyGrid(n);
  for (let r = 0; r < n; r += 1) {
    for (let c = 0; c < n; c += 1) {
      let neighbors = 0;
      for (let dr = -1; dr <= 1; dr += 1) {
        for (let dc = -1; dc <= 1; dc += 1) {
          if (dr === 0 && dc === 0) continue;
          let nr = r + dr;
          let nc = c + dc;
          if (wrap) {
            nr = (nr + n) % n;
            nc = (nc + n) % n;
          } else if (nr < 0 || nr >= n || nc < 0 || nc >= n) {
            continue;
          }
          if (grid[nr][nc]) neighbors += 1;
        }
      }
      const alive = Boolean(grid[r][c]);
      next[r][c] = alive ? (neighbors === 2 || neighbors === 3 ? 1 : 0) : neighbors === 3 ? 1 : 0;
    }
  }
  return next;
}

export function runLifeSimulation(initialGrid, steps = 8, opts = {}) {
  const history = [cloneGrid(initialGrid)];
  let cur = initialGrid;
  for (let i = 0; i < steps; i += 1) {
    cur = stepLifeGrid(cur, opts);
    history.push(cloneGrid(cur));
  }
  return history;
}

export const CELLULAR_STAGES = Object.freeze([
  {
    id: 'life-beacon-birth',
    index: 0,
    title: '01 · Birth Rule Spark',
    goal: 'Place exactly 3 cells around (3, 3) — without clicking (3, 3) itself — so (3, 3) is born on Gen 1.',
    maxSeedCells: 3,
    generations: 2,
    beacons: [[3, 3]],
    forbiddenSeed: [[3, 3]],
    hint: 'A dead cell with exactly 3 live neighbors comes alive on the next tick.',
    evaluate(history, seedGrid) {
      const seedCount = countLiveCells(seedGrid);
      const cleanSeed = !seedGrid[3][3] && seedCount > 0 && seedCount <= 3;
      const litGen1 = Boolean(history[1]?.[3]?.[3]);
      return {
        solved: cleanSeed && litGen1,
        summary: litGen1
          ? cleanSeed
            ? 'Target beacon ignited via 3-neighbor birth rule!'
            : 'Leave (3,3) empty in Gen 0 and use ≤ 3 seed cells.'
          : 'Cell (3,3) remained dead at Gen 1 — give it exactly 3 neighbors.',
      };
    },
  },
  {
    id: 'life-still-life',
    index: 1,
    title: '02 · Still-Life Fortress',
    goal: 'Seed 4–6 cells that form a stable Still Life (unchanged for 4 consecutive generations).',
    maxSeedCells: 6,
    generations: 4,
    beacons: [
      [3, 3],
      [3, 4],
      [4, 3],
      [4, 4],
    ],
    forbiddenSeed: [],
    hint: 'A solid 2×2 Block (each cell has 3 neighbors) is the simplest still life!',
    evaluate(history, seedGrid) {
      const n = countLiveCells(seedGrid);
      const okBudget = n >= 4 && n <= 6;
      const stable =
        okBudget &&
        gridsEqual(history[0], history[1]) &&
        gridsEqual(history[1], history[2]) &&
        gridsEqual(history[2], history[3]) &&
        gridsEqual(history[3], history[4]);
      return {
        solved: stable,
        summary: stable
          ? `Stable ${n}-cell Still Life held steady across 4 generations!`
          : okBudget
            ? 'Pattern mutated or collapsed — try a 2×2 Block or Beehive.'
            : 'Seed between 4 and 6 cells.',
      };
    },
  },
  {
    id: 'life-blinker',
    index: 2,
    title: '03 · Period-2 Oscillator',
    goal: 'Seed ≤ 4 cells that change on Gen 1 and return to the exact starting state on Gen 2 (period 2).',
    maxSeedCells: 4,
    generations: 4,
    beacons: [
      [3, 3],
      [3, 4],
      [3, 5],
    ],
    forbiddenSeed: [],
    hint: 'A line of 3 adjacent cells (a Blinker) flips between horizontal and vertical every tick.',
    evaluate(history, seedGrid) {
      const n = countLiveCells(seedGrid);
      const okBudget = n >= 3 && n <= 4;
      const changed = !gridsEqual(history[0], history[1]);
      const period2 = gridsEqual(history[0], history[2]) && gridsEqual(history[1], history[3]);
      return {
        solved: okBudget && changed && period2,
        summary:
          okBudget && changed && period2
            ? 'Exact Period-2 Oscillator verified!'
            : 'Pattern must mutate on Gen 1 and return identically on Gen 2.',
      };
    },
  },
  {
    id: 'life-glider-courier',
    index: 3,
    title: '04 · Glider Courier',
    goal: 'Seed ≤ 5 cells in the top-left 4×4 pad (rows 0–3, cols 0–3) so a live cell reaches beacon (5, 5) by Gen 12.',
    maxSeedCells: 5,
    generations: 12,
    beacons: [[5, 5]],
    seedZone: { maxRow: 3, maxCol: 3 },
    forbiddenSeed: [],
    hint: 'Classic 5-cell SE Glider: (0,1), (1,2), (2,0), (2,1), (2,2).',
    evaluate(history, seedGrid) {
      const n = countLiveCells(seedGrid);
      let outOfZone = false;
      for (let r = 0; r < seedGrid.length; r += 1) {
        for (let c = 0; c < seedGrid[r].length; c += 1) {
          if (seedGrid[r][c] && (r > 3 || c > 3)) outOfZone = true;
        }
      }
      const reachedGen = history.findIndex((g) => Boolean(g[5]?.[5]));
      const solved = !outOfZone && n > 0 && n <= 5 && reachedGen > 0;
      return {
        solved,
        summary: solved
          ? `Glider reached beacon (5,5) on Generation ${reachedGen}!`
          : outOfZone
            ? 'Keep all seed cells inside the top-left 4×4 launch pad (rows 0–3, cols 0–3).'
            : 'Beacon (5,5) was not reached within 12 generations — try a 5-cell SE Glider.',
      };
    },
  },
  {
    id: 'life-population-surge',
    index: 4,
    title: '05 · R-Pentomino Surge',
    goal: 'Seed ≤ 5 cells so the live population reaches at least 11 cells by Generation 6.',
    maxSeedCells: 5,
    generations: 6,
    beacons: [
      [3, 3],
      [4, 4],
    ],
    forbiddenSeed: [],
    hint: 'The 5-cell R-Pentomino — (3,4), (3,5), (4,3), (4,4), (5,4) — explodes rapidly!',
    evaluate(history, seedGrid) {
      const n = countLiveCells(seedGrid);
      const peak = Math.max(...history.map((g) => countLiveCells(g)));
      const solved = n > 0 && n <= 5 && peak >= 11;
      return {
        solved,
        summary: solved
          ? `Population surged to ${peak} live cells from ${n} seeds!`
          : `Peak population was ${peak} (need ≥ 11 from ≤ 5 seed cells).`,
      };
    },
  },
  {
    id: 'life-twin-beacons',
    index: 5,
    title: '06 · Twin Resonance Beacons',
    goal: 'Seed ≤ 6 cells (leaving beacons empty at Gen 0) so BOTH (3, 2) and (3, 5) are alive simultaneously on any Gen ≥ 1.',
    maxSeedCells: 6,
    generations: 6,
    beacons: [
      [3, 2],
      [3, 5],
    ],
    forbiddenSeed: [
      [3, 2],
      [3, 5],
    ],
    hint: 'Place a 3-cell cluster around (3,2) and a 3-cell cluster around (3,5) so both ignite on Gen 1.',
    evaluate(history, seedGrid) {
      const n = countLiveCells(seedGrid);
      const clean = !seedGrid[3][2] && !seedGrid[3][5] && n > 0 && n <= 6;
      const syncGen = history.findIndex((g, idx) => idx >= 1 && g[3][2] && g[3][5]);
      const solved = clean && syncGen >= 1;
      return {
        solved,
        summary: solved
          ? `Both beacons ignited in unison at Generation ${syncGen}!`
          : !clean
            ? 'Leave (3,2) and (3,5) empty at Gen 0 and use ≤ 6 cells.'
            : 'Beacons (3,2) and (3,5) never lit simultaneously within 6 generations.',
      };
    },
  },
]);

export function evaluateCellularStage(seedGrid, stage) {
  const history = runLifeSimulation(seedGrid, stage?.generations || 4);
  const res = stage.evaluate(history, seedGrid);
  const seedCount = countLiveCells(seedGrid);
  return {
    solved: Boolean(res.solved),
    summary: res.summary,
    seedCount,
    history,
    score: res.solved ? 1000 + Math.max(0, (stage.maxSeedCells - seedCount) * 80) : 0,
  };
}

// ============================================================================
// 3. NASH EQUILIBRIUM DUEL — 6 Progressive Stages
// ============================================================================

export const NASH_STAGES = Object.freeze([
  {
    id: 'nash-prisoners',
    index: 0,
    title: '01 · Prisoner’s Dilemma',
    kind: 'pure',
    goal: 'Identify the unique Pure Nash Equilibrium strategy pair (Row, Col).',
    rowLabels: ['Cooperate', 'Defect'],
    colLabels: ['Cooperate', 'Defect'],
    // payoffs[r][c] = [rowPayoff, colPayoff]
    payoffs: [
      [[3, 3], [0, 5]],
      [[5, 0], [1, 1]],
    ],
    expectedPure: [[1, 1]],
    hint: 'Defect strictly dominates Cooperate for both players.',
  },
  {
    id: 'nash-stag-hunt',
    index: 1,
    title: '02 · Stag Hunt (Payoff-Dominant)',
    kind: 'pure-optimal',
    goal: 'Find the Payoff-Dominant Pure Nash Equilibrium with highest joint welfare.',
    rowLabels: ['Hunt Stag', 'Hunt Hare'],
    colLabels: ['Hunt Stag', 'Hunt Hare'],
    payoffs: [
      [[4, 4], [0, 3]],
      [[3, 0], [2, 2]],
    ],
    expectedPure: [[0, 0]],
    hint: 'Both (Stag, Stag) and (Hare, Hare) are Nash, but (Stag, Stag) maximizes payoff (4, 4).',
  },
  {
    id: 'nash-battle-sexes',
    index: 2,
    title: '03 · Symmetric Coordination',
    kind: 'pure',
    goal: 'Select ANY valid Pure Nash Equilibrium in this asymmetric coordination game.',
    rowLabels: ['Synth', 'Loom'],
    colLabels: ['Synth', 'Loom'],
    payoffs: [
      [[3, 2], [0, 0]],
      [[0, 0], [2, 3]],
    ],
    expectedPure: [
      [0, 0],
      [1, 1],
    ],
    hint: 'Neither player wants to deviate unilaterally when both coordinate on the same venue.',
  },
  {
    id: 'nash-matching-pennies',
    index: 3,
    title: '04 · Matching Pennies (Mixed)',
    kind: 'mixed',
    goal: 'No pure equilibrium exists! Tune Row Player’s probability p(Heads) to make Col indifferent.',
    rowLabels: ['Heads', 'Tails'],
    colLabels: ['Heads', 'Tails'],
    payoffs: [
      [[1, -1], [-1, 1]],
      [[-1, 1], [1, -1]],
    ],
    expectedP: 0.5,
    tolerance: 0.06,
    hint: 'Set p(Heads) = 50% so Column gets expected payoff 0 against both Heads and Tails.',
  },
  {
    id: 'nash-hawk-dove',
    index: 4,
    title: '05 · Hawk–Dove Mixed Equilibrium',
    kind: 'mixed',
    goal: 'Find the symmetric Mixed Nash probability p(Hawk) where opponent’s Hawk & Dove expected payoffs tie.',
    rowLabels: ['Hawk', 'Dove'],
    colLabels: ['Hawk', 'Dove'],
    // Hawk vs Hawk = -2, Hawk vs Dove = 4, Dove vs Hawk = 0, Dove vs Dove = 2
    // Col Hawk: -2p + 4(1-p) = 4 - 6p; Col Dove: 0p + 2(1-p) = 2 - 2p => 4 - 6p = 2 - 2p => 4p = 2 => p = 0.5
    // Let's make it asymmetric: V=6, C=10 => (-2,-2), (6,0), (0,6), (3,3) => Col Hawk: -2p + 6(1-p) = 6-8p; Col Dove: 0 + 3(1-p) = 3-3p => 5p=3 => p=0.6!
    payoffs: [
      [[-2, -2], [6, 0]],
      [[0, 6], [3, 3]],
    ],
    expectedP: 0.6,
    tolerance: 0.06,
    hint: 'Solve -2p + 6(1 - p) = 3(1 - p) → 5p = 3 → p(Hawk) = 60%.',
  },
  {
    id: 'nash-3x3-saddle',
    index: 5,
    title: '06 · 3×3 Tactical Saddle Point',
    kind: 'pure',
    goal: 'Locate the unique Pure Nash Equilibrium in this 3×3 tactical payoff tensor.',
    rowLabels: ['Vanguard', 'Aegis', 'Flank'],
    colLabels: ['Vanguard', 'Aegis', 'Flank'],
    payoffs: [
      [[2, 1], [0, 3], [4, 0]],
      [[3, 2], [4, 4], [2, 1]],
      [[1, 4], [2, 2], [3, 3]],
    ],
    expectedPure: [[1, 1]],
    hint: 'Check Row max for each column and Col max for each row: (Aegis, Aegis) yields (4, 4).',
  },
]);

export function findPureNashEquilibria(payoffs) {
  const rows = payoffs.length;
  const cols = payoffs[0]?.length || 0;
  const eq = [];
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const rVal = payoffs[r][c][0];
      const cVal = payoffs[r][c][1];
      let bestRow = true;
      for (let rr = 0; rr < rows; rr += 1) {
        if (payoffs[rr][c][0] > rVal) bestRow = false;
      }
      let bestCol = true;
      for (let cc = 0; cc < cols; cc += 1) {
        if (payoffs[r][cc][1] > cVal) bestCol = false;
      }
      if (bestRow && bestCol) eq.push([r, c]);
    }
  }
  return eq;
}

export function evaluateNashSubmission(stage, { row = null, col = null, probP = null } = {}) {
  if (!stage) return { solved: false, summary: 'No active stage.', score: 0 };
  if (stage.kind === 'mixed') {
    const p = Number(probP);
    const diff = Math.abs(p - stage.expectedP);
    const solved = Number.isFinite(p) && diff <= (stage.tolerance || 0.06);
    const colPayoff0 = p * stage.payoffs[0][0][1] + (1 - p) * stage.payoffs[1][0][1];
    const colPayoff1 = p * stage.payoffs[0][1][1] + (1 - p) * stage.payoffs[1][1][1];
    return {
      solved,
      score: solved ? Math.round(1200 - diff * 2500) : 0,
      colPayoffs: [Math.round(colPayoff0 * 100) / 100, Math.round(colPayoff1 * 100) / 100],
      summary: solved
        ? `Indifference locked! p = ${Math.round(p * 100)}% balances opponent expected payoffs (${colPayoff0.toFixed(2)} vs ${colPayoff1.toFixed(2)}).`
        : `Opponent still prefers ${colPayoff0 > colPayoff1 ? stage.colLabels[0] : stage.colLabels[1]} (${colPayoff0.toFixed(2)} vs ${colPayoff1.toFixed(2)}).`,
    };
  }

  const matched = (stage.expectedPure || []).some(([er, ec]) => er === row && ec === col);
  const cell = stage.payoffs?.[row]?.[col];
  return {
    solved: matched,
    score: matched ? 1100 : 0,
    summary: matched
      ? `Verified Equilibrium (${stage.rowLabels[row]}, ${stage.colLabels[col]}) → Payoff (${cell[0]}, ${cell[1]})!`
      : `(${stage.rowLabels[row] || '?'}, ${stage.colLabels[col] || '?'}) is not the target equilibrium — check unilateral deviations.`,
  };
}

// ============================================================================
// 4. DETERMINISTIC UTC DAILY TIMED GAUNTLET (1 DFA + 1 Cellular + 1 Nash)
// ============================================================================

export function getUtcDateKey(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function hashDateString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Generates today's deterministic 3-stage Timed Gauntlet (strictly the 3 new Math/CS
 * mini-games: 1 DFA Builder → 1 Cellular Automata → 1 Nash Equilibrium Duel).
 */
export function getDailyGauntlet(dateKey = getUtcDateKey()) {
  const seed = hashDateString(`jordanbunger-daily-v1:${dateKey}`);
  const dfaIdx = seed % DFA_STAGES.length;
  const cellIdx = (seed >>> 5) % CELLULAR_STAGES.length;
  const nashIdx = (seed >>> 11) % NASH_STAGES.length;
  return {
    dateKey,
    seed,
    stages: [
      { mode: 'dfa-builder', stage: DFA_STAGES[dfaIdx] },
      { mode: 'cellular-challenges', stage: CELLULAR_STAGES[cellIdx] },
      { mode: 'nash-duel', stage: NASH_STAGES[nashIdx] },
    ],
  };
}

// ============================================================================
// 5. PERSISTENT ARCADE TELEMETRY & STREAK STORE (localStorage)
// ============================================================================

const STORAGE_KEY = 'jb_portfolio_arcade_v1';

function createDefaultStoreState() {
  return {
    solvedByMode: {
      'dfa-builder': [],
      'cellular-challenges': [],
      'nash-duel': [],
    },
    daily: {
      currentStreak: 0,
      bestStreak: 0,
      lastCompletedDate: null,
      bestScore: 0,
      bestTimeMs: null,
      completedDates: [],
    },
  };
}

function isYesterday(prevDateKey, todayDateKey) {
  if (!prevDateKey || !todayDateKey) return false;
  const prev = new Date(`${prevDateKey}T00:00:00Z`).getTime();
  const today = new Date(`${todayDateKey}T00:00:00Z`).getTime();
  return Math.round((today - prev) / 86400000) === 1;
}

class ArcadeTelemetryStore {
  constructor() {
    this._state = this._load();
    this._listeners = new Set();
  }

  _load() {
    if (typeof localStorage === 'undefined') return createDefaultStoreState();
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return createDefaultStoreState();
      const parsed = JSON.parse(raw);
      const base = createDefaultStoreState();
      return {
        solvedByMode: {
          'dfa-builder': Array.isArray(parsed?.solvedByMode?.['dfa-builder'])
            ? parsed.solvedByMode['dfa-builder']
            : [],
          'cellular-challenges': Array.isArray(parsed?.solvedByMode?.['cellular-challenges'])
            ? parsed.solvedByMode['cellular-challenges']
            : [],
          'nash-duel': Array.isArray(parsed?.solvedByMode?.['nash-duel'])
            ? parsed.solvedByMode['nash-duel']
            : [],
        },
        daily: {
          ...base.daily,
          ...(parsed?.daily || {}),
          completedDates: Array.isArray(parsed?.daily?.completedDates)
            ? parsed.daily.completedDates
            : [],
        },
      };
    } catch {
      return createDefaultStoreState();
    }
  }

  _save() {
    if (typeof localStorage === 'undefined') return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this._state));
    } catch {
      // Ignore storage quota errors
    }
  }

  _notify() {
    const snap = this.getSnapshot();
    for (const fn of this._listeners) fn(snap);
  }

  subscribe(fn) {
    if (typeof fn !== 'function') return () => {};
    this._listeners.add(fn);
    return () => this._listeners.delete(fn);
  }

  recordStageSolved(mode, stageId) {
    if (!this._state.solvedByMode[mode] || !stageId) return false;
    if (!this._state.solvedByMode[mode].includes(stageId)) {
      this._state.solvedByMode[mode].push(stageId);
      this._save();
      this._notify();
      return true;
    }
    return false;
  }

  recordDailyGauntletComplete({ dateKey = getUtcDateKey(), elapsedMs = 0, score = 0 } = {}) {
    const d = this._state.daily;
    const alreadyDoneToday = d.lastCompletedDate === dateKey;
    if (!alreadyDoneToday) {
      if (isYesterday(d.lastCompletedDate, dateKey)) {
        d.currentStreak += 1;
      } else {
        d.currentStreak = 1;
      }
      d.bestStreak = Math.max(d.bestStreak, d.currentStreak);
      d.lastCompletedDate = dateKey;
      if (!d.completedDates.includes(dateKey)) {
        d.completedDates.push(dateKey);
      }
    }
    const cleanTime = Math.max(100, Math.round(elapsedMs));
    const timeBonus = Math.max(0, Math.round(1500 - cleanTime / 120));
    const totalScore = Math.round(score + timeBonus);
    if (totalScore > d.bestScore) d.bestScore = totalScore;
    if (d.bestTimeMs === null || cleanTime < d.bestTimeMs) d.bestTimeMs = cleanTime;
    this._save();
    this._notify();
    return {
      dateKey,
      totalScore,
      elapsedMs: cleanTime,
      streak: d.currentStreak,
      bestTimeMs: d.bestTimeMs,
    };
  }

  resetForTesting() {
    this._state = createDefaultStoreState();
    this._save();
    this._notify();
  }

  getSnapshot(todayKey = getUtcDateKey()) {
    const dfaSolved = this._state.solvedByMode['dfa-builder'].length;
    const cellSolved = this._state.solvedByMode['cellular-challenges'].length;
    const nashSolved = this._state.solvedByMode['nash-duel'].length;
    const totalStages = DFA_STAGES.length + CELLULAR_STAGES.length + NASH_STAGES.length;
    const totalSolved = dfaSolved + cellSolved + nashSolved;
    const d = this._state.daily;
    return {
      solvedByMode: {
        'dfa-builder': [...this._state.solvedByMode['dfa-builder']],
        'cellular-challenges': [...this._state.solvedByMode['cellular-challenges']],
        'nash-duel': [...this._state.solvedByMode['nash-duel']],
      },
      counts: {
        'dfa-builder': { solved: dfaSolved, total: DFA_STAGES.length },
        'cellular-challenges': { solved: cellSolved, total: CELLULAR_STAGES.length },
        'nash-duel': { solved: nashSolved, total: NASH_STAGES.length },
        totalSolved,
        totalStages,
      },
      daily: {
        ...d,
        todayKey,
        completedToday: d.lastCompletedDate === todayKey,
      },
    };
  }
}

export const arcadeStore = new ArcadeTelemetryStore();
