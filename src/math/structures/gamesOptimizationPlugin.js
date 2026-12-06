/**
 * P8.6 Wave 2 Pure-JS Plugin (Pack 8): Game Theory & LP Optimization Polytopes
 * (Zero Three.js / DOM dependencies — 100% Node unit-testable)
 *
 * Presets:
 *   1. nash-bimatrix     — Normal-Form 2×2 Bimatrix Games & Nash Equilibria
 *   2. rps-replicator    — Rock–Paper–Scissors Replicator Dynamics on Δ² (RK4)
 *   3. minimax-game-tree — Extensive-Form Game Tree & Alpha–Beta Pruning
 *   4. lp-simplex-3d     — 3D LP Feasible Polytope & Exact Simplex Vertex Pivots
 *   5. lp-primal-dual    — Primal–Dual LP Strong Duality & Complementary Slackness
 */

import { normalizeSoundproofSpec } from '../structureRegistry.js';

export const GAMES_OPTIMIZATION_PLUGIN_ID = 'games-optimization';

function clampNum(v, lo, hi, fallback) {
  const x = Number(v);
  if (!Number.isFinite(x)) return fallback;
  return Math.max(lo, Math.min(hi, x));
}

function clampInt(v, lo, hi, fallback) {
  return Math.round(clampNum(v, lo, hi, fallback));
}

function round4(v) {
  return Math.round(v * 10000) / 10000;
}

// ============================================================================
// 1. Normal-Form 2×2 Bimatrix Games & Exact Nash Equilibrium Solver
// ============================================================================

const BIMATRIX_GAMES = {
  prisoners: {
    id: 'prisoners',
    title: "Prisoner's Dilemma",
    subtitle: 'Dominant-strategy defect equilibrium vs. Pareto-optimal cooperation',
    rowStrategies: ['Cooperate (C)', 'Defect (D)'],
    colStrategies: ['Cooperate (C)', 'Defect (D)'],
    A: [
      [3, 0],
      [5, 1],
    ],
    B: [
      [3, 5],
      [0, 1],
    ],
  },
  pennies: {
    id: 'pennies',
    title: 'Matching Pennies (Zero-Sum)',
    subtitle: 'Strictly competitive game with a unique interior mixed Nash equilibrium',
    rowStrategies: ['Heads (H)', 'Tails (T)'],
    colStrategies: ['Heads (H)', 'Tails (T)'],
    A: [
      [1, -1],
      [-1, 1],
    ],
    B: [
      [-1, 1],
      [1, -1],
    ],
  },
  bos: {
    id: 'bos',
    title: 'Battle of the Sexes (Coordination)',
    subtitle: 'Two asymmetric pure coordination equilibria plus one interior mixed saddle',
    rowStrategies: ['Opera (O)', 'Football (F)'],
    colStrategies: ['Opera (O)', 'Football (F)'],
    A: [
      [3, 0],
      [0, 2],
    ],
    B: [
      [2, 0],
      [0, 3],
    ],
  },
  'hawk-dove': {
    id: 'hawk-dove',
    title: 'Hawk–Dove (Anti-Coordination / Chicken)',
    subtitle: 'Two asymmetric pure equilibria and a symmetric evolutionary mixed equilibrium',
    rowStrategies: ['Hawk (H)', 'Dove (D)'],
    colStrategies: ['Hawk (H)', 'Dove (D)'],
    A: [
      [-1, 4],
      [0, 2],
    ],
    B: [
      [-1, 0],
      [4, 2],
    ],
  },
};

function expectedPayoff2x2(M, p, q) {
  return (
    p * q * M[0][0] +
    p * (1 - q) * M[0][1] +
    (1 - p) * q * M[1][0] +
    (1 - p) * (1 - q) * M[1][1]
  );
}

export function solve2x2BimatrixNash(gameId = 'prisoners') {
  const spec = BIMATRIX_GAMES[gameId] || BIMATRIX_GAMES.prisoners;
  const { A, B, rowStrategies, colStrategies } = spec;
  const EPS = 1e-9;

  // 1. Pure Nash equilibria
  const pureEquilibria = [];
  for (let i = 0; i < 2; i += 1) {
    for (let j = 0; j < 2; j += 1) {
      const p1Best = A[i][j] >= A[1 - i][j] - EPS;
      const p2Best = B[i][j] >= B[i][1 - j] - EPS;
      if (p1Best && p2Best) {
        const p = i === 0 ? 1 : 0;
        const q = j === 0 ? 1 : 0;
        const brGap1 = Math.max(0, A[1 - i][j] - A[i][j]);
        const brGap2 = Math.max(0, B[i][1 - j] - B[i][j]);
        pureEquilibria.push({
          type: 'pure',
          row: i,
          col: j,
          p,
          q,
          label: `(${rowStrategies[i].split(' ')[0]}, ${colStrategies[j].split(' ')[0]})`,
          payoff1: A[i][j],
          payoff2: B[i][j],
          bestResponseGap: Math.max(brGap1, brGap2),
          strict: A[i][j] > A[1 - i][j] + EPS && B[i][j] > B[i][1 - j] + EPS,
        });
      }
    }
  }

  // 2. Interior mixed Nash equilibrium via indifference equations
  // P1 indifferent given q: A[0][0]q + A[0][1](1-q) = A[1][0]q + A[1][1](1-q)
  const denomQ = A[0][0] - A[0][1] - A[1][0] + A[1][1];
  const denomP = B[0][0] - B[1][0] - B[0][1] + B[1][1];
  let mixedEquilibrium = null;

  if (Math.abs(denomQ) > EPS && Math.abs(denomP) > EPS) {
    const q = (A[1][1] - A[0][1]) / denomQ;
    const p = (B[1][1] - B[1][0]) / denomP;
    if (p > EPS && p < 1 - EPS && q > EPS && q < 1 - EPS) {
      const u1 = expectedPayoff2x2(A, p, q);
      const u2 = expectedPayoff2x2(B, p, q);
      const u1Pure0 = expectedPayoff2x2(A, 1, q);
      const u1Pure1 = expectedPayoff2x2(A, 0, q);
      const u2Pure0 = expectedPayoff2x2(B, p, 1);
      const u2Pure1 = expectedPayoff2x2(B, p, 0);
      const brGap1 = Math.max(0, Math.max(u1Pure0, u1Pure1) - u1);
      const brGap2 = Math.max(0, Math.max(u2Pure0, u2Pure1) - u2);
      if (brGap1 <= 1e-7 && brGap2 <= 1e-7) {
        mixedEquilibrium = {
          type: 'mixed',
          p: round4(p),
          q: round4(q),
          pExact: p,
          qExact: q,
          label: `p=(${round4(p)}, ${round4(1 - p)}), q=(${round4(q)}, ${round4(1 - q)})`,
          payoff1: round4(u1),
          payoff2: round4(u2),
          bestResponseGap: Math.max(brGap1, brGap2),
        };
      }
    }
  }

  // 3. Pareto optimal cells
  const cells = [];
  const paretoCells = [];
  for (let i = 0; i < 2; i += 1) {
    for (let j = 0; j < 2; j += 1) {
      let dominated = false;
      for (let ii = 0; ii < 2; ii += 1) {
        for (let jj = 0; jj < 2; jj += 1) {
          if (ii === i && jj === j) continue;
          if (
            A[ii][jj] >= A[i][j] - EPS &&
            B[ii][jj] >= B[i][j] - EPS &&
            (A[ii][jj] > A[i][j] + EPS || B[ii][jj] > B[i][j] + EPS)
          ) {
            dominated = true;
          }
        }
      }
      const isPureNash = pureEquilibria.some((e) => e.row === i && e.col === j);
      const cell = {
        row: i,
        col: j,
        rowLabel: rowStrategies[i],
        colLabel: colStrategies[j],
        payoff1: A[i][j],
        payoff2: B[i][j],
        isPureNash,
        isParetoOptimal: !dominated,
      };
      cells.push(cell);
      if (!dominated) paretoCells.push(cell);
    }
  }

  const equilibria = [...pureEquilibria, ...(mixedEquilibrium ? [mixedEquilibrium] : [])];
  const isZeroSum = cells.every((c) => Math.abs(c.payoff1 + c.payoff2) < EPS);
  const maxBestResponseGap = equilibria.reduce((m, e) => Math.max(m, e.bestResponseGap), 0);

  return {
    mode: 'nash-bimatrix',
    gameId: spec.id,
    title: spec.title,
    subtitle: spec.subtitle,
    rowStrategies,
    colStrategies,
    A,
    B,
    cells,
    pureEquilibria,
    mixedEquilibrium,
    equilibria,
    paretoCells,
    isZeroSum,
    bestResponseVerified: equilibria.length > 0 && maxBestResponseGap < 1e-7,
    maxBestResponseGap,
  };
}

// ============================================================================
// 2. Rock–Paper–Scissors Replicator Dynamics on Δ² (Exact RK4)
// ============================================================================

function replicatorRHS(x, A) {
  const Ax = [
    A[0][0] * x[0] + A[0][1] * x[1] + A[0][2] * x[2],
    A[1][0] * x[0] + A[1][1] * x[1] + A[1][2] * x[2],
    A[2][0] * x[0] + A[2][1] * x[1] + A[2][2] * x[2],
  ];
  const avg = x[0] * Ax[0] + x[1] * Ax[1] + x[2] * Ax[2];
  return [
    x[0] * (Ax[0] - avg),
    x[1] * (Ax[1] - avg),
    x[2] * (Ax[2] - avg),
  ];
}

// Equilateral triangle vertices for Δ² in XZ plane
const SIMPLEX_CORNERS = [
  [0, 0, -1.35], // Rock (top/back apex)
  [-1.38, 0, 1.04], // Paper (front-left)
  [1.38, 0, 1.04], // Scissors (front-right)
];

function barycentricTo3D(x, heightScale = 0.72) {
  const px =
    x[0] * SIMPLEX_CORNERS[0][0] +
    x[1] * SIMPLEX_CORNERS[1][0] +
    x[2] * SIMPLEX_CORNERS[2][0];
  const pz =
    x[0] * SIMPLEX_CORNERS[0][2] +
    x[1] * SIMPLEX_CORNERS[1][2] +
    x[2] * SIMPLEX_CORNERS[2][2];
  // Lyapunov potential V(x) = 27 * x1 * x2 * x3 in [0, 1] gives graceful 3D relief
  const lyapunov = 27 * x[0] * x[1] * x[2];
  return [px, (lyapunov - 0.35) * heightScale, pz];
}

export function integrateReplicatorRPS(skewRaw = 0.0) {
  const skew = round4(clampNum(skewRaw, -0.4, 0.4, 0.0));
  // With A = [[-s, -1, 1], [1, -s, -1], [-1, 1, -s]]:
  // d/dt ln(x1*x2*x3) = s * (3*(x1^2+x2^2+x3^2) - 1)
  // s > 0 => inward spiral to Nash (1/3, 1/3, 1/3)
  // s = 0 => closed Hamiltonian center cycles
  // s < 0 => outward spiral toward heteroclinic boundary
  const A = [
    [-skew, -1, 1],
    [1, -skew, -1],
    [-1, 1, -skew],
  ];

  const dt = 0.03;
  const steps = 260;
  const seeds = [
    [0.54, 0.3, 0.16],
    [0.24, 0.56, 0.2],
  ];

  let maxSumError = 0;
  let minComponent = Infinity;

  const trajectories = seeds.map((seed, trajIdx) => {
    let x = [...seed];
    const samples = [];
    for (let i = 0; i <= steps; i += 1) {
      const sum = x[0] + x[1] + x[2];
      maxSumError = Math.max(maxSumError, Math.abs(sum - 1));
      minComponent = Math.min(minComponent, x[0], x[1], x[2]);
      const pos3D = barycentricTo3D(x);
      const lyapunov = 27 * x[0] * x[1] * x[2];
      samples.push({
        t: round4(i * dt),
        x: [x[0], x[1], x[2]],
        pos: pos3D,
        lyapunov: round4(lyapunov),
      });

      if (i < steps) {
        const k1 = replicatorRHS(x, A);
        const x2 = [x[0] + 0.5 * dt * k1[0], x[1] + 0.5 * dt * k1[1], x[2] + 0.5 * dt * k1[2]];
        const k2 = replicatorRHS(x2, A);
        const x3 = [x[0] + 0.5 * dt * k2[0], x[1] + 0.5 * dt * k2[1], x[2] + 0.5 * dt * k2[2]];
        const k3 = replicatorRHS(x3, A);
        const x4 = [x[0] + dt * k3[0], x[1] + dt * k3[1], x[2] + dt * k3[2]];
        const k4 = replicatorRHS(x4, A);
        x = [
          x[0] + (dt / 6) * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]),
          x[1] + (dt / 6) * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]),
          x[2] + (dt / 6) * (k1[2] + 2 * k2[2] + 2 * k3[2] + k4[2]),
        ];
      }
    }
    return { id: trajIdx, seed, samples };
  });

  const primary = trajectories[0].samples;
  const startV = primary[0].lyapunov;
  const endV = primary[primary.length - 1].lyapunov;
  const regime =
    Math.abs(skew) < 1e-6
      ? 'Closed Center Orbits (Hamiltonian)'
      : skew > 0
        ? 'Asymptotically Stable Inward Spiral'
        : 'Unstable Outward Heteroclinic Spiral';

  return {
    mode: 'rps-replicator',
    title: `RPS Replicator Dynamics on Δ² (skew = ${skew >= 0 ? '+' : ''}${skew})`,
    payoffSkew: skew,
    payoffMatrix: A,
    strategies: ['Rock (R)', 'Paper (P)', 'Scissors (S)'],
    corners: SIMPLEX_CORNERS,
    equilibrium: [1 / 3, 1 / 3, 1 / 3],
    equilibriumPos: barycentricTo3D([1 / 3, 1 / 3, 1 / 3]),
    trajectories,
    regime,
    startLyapunov: startV,
    endLyapunov: endV,
    maxSimplexSumError: maxSumError,
    minSimplexCoord: minComponent,
    simplexInvariantHold: maxSumError < 1e-9 && minComponent > 0,
  };
}

// ============================================================================
// 3. Extensive-Form Game Tree: Exact Minimax vs Alpha–Beta Pruning
// ============================================================================

const TREE_PRESETS = {
  'classic-3ply': {
    id: 'classic-3ply',
    title: 'Classic 3-Ply Zero-Sum Game Tree',
    leaves: [3, 5, 6, 9, 1, 2, 0, -1, 4, 7, 2, 8],
  },
  'adversarial-3ply': {
    id: 'adversarial-3ply',
    title: 'Adversarial Cutoff 3-Ply Game Tree',
    leaves: [8, 2, 9, 1, 3, 7, 10, 4, 6, 5, 11, 0],
  },
};

export function solveMinimaxAlphaBeta(treePreset = 'classic-3ply') {
  const spec = TREE_PRESETS[treePreset] || TREE_PRESETS['classic-3ply'];
  const leaves = spec.leaves;

  // Build 3-ply tree: Root(MAX, 0) -> 3 MIN nodes -> 2 MAX nodes each -> 2 leaves each (12 leaves)
  const nodes = [];
  const edges = [];

  const addNode = (id, depth, role, parentId, label, leafVal = null) => {
    const node = {
      id,
      depth,
      role, // 'MAX' | 'MIN' | 'LEAF'
      parentId,
      children: [],
      label,
      leafVal,
      minimaxVal: leafVal,
      alphaBetaVal: null,
      visitedByAlphaBeta: false,
      pruned: false,
      onSPE: false,
      bestChildId: null,
      pos: [0, 0, 0],
    };
    nodes.push(node);
    if (parentId !== null) {
      nodes[parentId].children.push(id);
      edges.push({ from: parentId, to: id, pruned: false, onSPE: false });
    }
    return id;
  };

  const rootId = addNode(0, 0, 'MAX', null, 'MAX₀');
  const d1Labels = ['L', 'M', 'R'];
  let leafCursor = 0;

  for (let i = 0; i < 3; i += 1) {
    const minId = addNode(nodes.length, 1, 'MIN', rootId, `MIN_${d1Labels[i]}`);
    for (let j = 0; j < 2; j += 1) {
      const max2Id = addNode(nodes.length, 2, 'MAX', minId, `MAX_${d1Labels[i]}${j + 1}`);
      for (let k = 0; k < 2; k += 1) {
        const val = leaves[leafCursor];
        addNode(nodes.length, 3, 'LEAF', max2Id, `${val}`, val);
        leafCursor += 1;
      }
    }
  }

  // Assign balanced 3D coordinates (layered vertical tree with slight Z fanning)
  const yLevels = [1.32, 0.44, -0.44, -1.32];
  const leafNodes = nodes.filter((n) => n.role === 'LEAF');
  leafNodes.forEach((ln, idx) => {
    const t = idx / (leafNodes.length - 1);
    const x = (t * 2 - 1) * 1.95;
    const z = Math.sin((t - 0.5) * Math.PI) * 0.42;
    ln.pos = [x, yLevels[3], z];
  });
  for (let depth = 2; depth >= 0; depth -= 1) {
    for (const node of nodes.filter((n) => n.depth === depth)) {
      const xs = node.children.map((cid) => nodes[cid].pos[0]);
      const zs = node.children.map((cid) => nodes[cid].pos[2]);
      const avgX = xs.reduce((s, v) => s + v, 0) / xs.length;
      const avgZ = zs.reduce((s, v) => s + v, 0) / zs.length;
      node.pos = [avgX, yLevels[depth], avgZ * 0.65];
    }
  }

  // 1. Exact full Minimax evaluation
  function runMinimax(nodeId) {
    const node = nodes[nodeId];
    if (node.role === 'LEAF') {
      node.minimaxVal = node.leafVal;
      return node.leafVal;
    }
    let best = node.role === 'MAX' ? -Infinity : Infinity;
    let bestChild = node.children[0];
    for (const cid of node.children) {
      const v = runMinimax(cid);
      if (node.role === 'MAX' ? v > best : v < best) {
        best = v;
        bestChild = cid;
      }
    }
    node.minimaxVal = best;
    node.bestChildId = bestChild;
    return best;
  }

  const minimaxValue = runMinimax(rootId);

  // Mark Subgame Perfect Equilibrium (SPE) path
  const spePath = [];
  let curr = rootId;
  while (curr !== null && curr !== undefined) {
    nodes[curr].onSPE = true;
    spePath.push(curr);
    curr = nodes[curr].bestChildId;
  }

  // 2. Exact Alpha–Beta Pruning evaluation
  let abEvaluatedLeaves = 0;
  function runAlphaBeta(nodeId, alpha, beta) {
    const node = nodes[nodeId];
    node.visitedByAlphaBeta = true;
    if (node.role === 'LEAF') {
      abEvaluatedLeaves += 1;
      node.alphaBetaVal = node.leafVal;
      return node.leafVal;
    }
    if (node.role === 'MAX') {
      let v = -Infinity;
      for (const cid of node.children) {
        v = Math.max(v, runAlphaBeta(cid, alpha, beta));
        alpha = Math.max(alpha, v);
        if (alpha >= beta) break; // Beta cutoff!
      }
      node.alphaBetaVal = v;
      return v;
    }
    let v = Infinity;
    for (const cid of node.children) {
      v = Math.min(v, runAlphaBeta(cid, alpha, beta));
      beta = Math.min(beta, v);
      if (beta <= alpha) break; // Alpha cutoff!
    }
    node.alphaBetaVal = v;
    return v;
  }

  const alphaBetaValue = runAlphaBeta(rootId, -Infinity, Infinity);

  for (const node of nodes) {
    node.pruned = !node.visitedByAlphaBeta;
  }
  for (const edge of edges) {
    edge.pruned = nodes[edge.to].pruned;
    edge.onSPE = nodes[edge.from].onSPE && nodes[edge.to].onSPE;
  }

  const prunedLeaves = leafNodes.filter((n) => n.pruned).length;
  const prunedNodes = nodes.filter((n) => n.pruned).length;

  return {
    mode: 'minimax-game-tree',
    treePreset: spec.id,
    title: spec.title,
    nodes,
    edges,
    minimaxValue,
    alphaBetaValue,
    exactEquivalence: minimaxValue === alphaBetaValue,
    spePath,
    speLabels: spePath.map((id) => nodes[id].label),
    totalLeaves: leafNodes.length,
    evaluatedLeaves: abEvaluatedLeaves,
    prunedLeaves,
    prunedNodes,
    totalNodes: nodes.length,
  };
}

// ============================================================================
// 4. 3D LP Feasible Polytope & Exact Simplex Vertex Pivots
// ============================================================================

function solve3x3(M, rhs) {
  // Gaussian elimination with partial pivoting
  const A = [
    [M[0][0], M[0][1], M[0][2], rhs[0]],
    [M[1][0], M[1][1], M[1][2], rhs[1]],
    [M[2][0], M[2][1], M[2][2], rhs[2]],
  ];
  for (let col = 0; col < 3; col += 1) {
    let pivot = col;
    for (let r = col + 1; r < 3; r += 1) {
      if (Math.abs(A[r][col]) > Math.abs(A[pivot][col])) pivot = r;
    }
    if (Math.abs(A[pivot][col]) < 1e-10) return null;
    if (pivot !== col) {
      const tmp = A[col];
      A[col] = A[pivot];
      A[pivot] = tmp;
    }
    const diag = A[col][col];
    for (let j = col; j < 4; j += 1) A[col][j] /= diag;
    for (let r = 0; r < 3; r += 1) {
      if (r === col) continue;
      const factor = A[r][col];
      for (let j = col; j < 4; j += 1) A[r][j] -= factor * A[col][j];
    }
  }
  return [A[0][3], A[1][3], A[2][3]];
}

// Bounded 3D convex feasible polytope: A x <= b
const LP3D_CONSTRAINTS = [
  { id: 'x>=0', name: 'x₁ ≥ 0', a: [-1, 0, 0], b: 0 },
  { id: 'y>=0', name: 'x₂ ≥ 0', a: [0, -1, 0], b: 0 },
  { id: 'z>=0', name: 'x₃ ≥ 0', a: [0, 0, -1], b: 0 },
  { id: 'x<=2', name: 'x₁ ≤ 2', a: [1, 0, 0], b: 2.0 },
  { id: 'y<=2', name: 'x₂ ≤ 2', a: [0, 1, 0], b: 2.0 },
  { id: 'z<=2', name: 'x₃ ≤ 2', a: [0, 0, 1], b: 2.0 },
  { id: 'cut1', name: 'x₁ + x₂ + x₃ ≤ 4.2', a: [1, 1, 1], b: 4.2 },
  { id: 'cut2', name: 'x₁ + 0.5x₂ + x₃ ≤ 3.5', a: [1, 0.5, 1], b: 3.5 },
];

function dot3(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function build3DPolytopeTopology() {
  const EPS = 1e-7;
  const rawVerts = [];
  const nC = LP3D_CONSTRAINTS.length;

  for (let i = 0; i < nC; i += 1) {
    for (let j = i + 1; j < nC; j += 1) {
      for (let k = j + 1; k < nC; k += 1) {
        const pt = solve3x3(
          [LP3D_CONSTRAINTS[i].a, LP3D_CONSTRAINTS[j].a, LP3D_CONSTRAINTS[k].a],
          [LP3D_CONSTRAINTS[i].b, LP3D_CONSTRAINTS[j].b, LP3D_CONSTRAINTS[k].b]
        );
        if (!pt) continue;
        let feasible = true;
        for (const c of LP3D_CONSTRAINTS) {
          if (dot3(c.a, pt) > c.b + EPS) {
            feasible = false;
            break;
          }
        }
        if (!feasible) continue;
        // Deduplicate
        const dup = rawVerts.some(
          (v) => Math.hypot(v[0] - pt[0], v[1] - pt[1], v[2] - pt[2]) < 1e-5
        );
        if (!dup) rawVerts.push(pt);
      }
    }
  }

  const vertices = rawVerts.map((pt, idx) => {
    const tight = [];
    LP3D_CONSTRAINTS.forEach((c, ci) => {
      if (Math.abs(dot3(c.a, pt) - c.b) < 1e-5) tight.push(ci);
    });
    return {
      index: idx,
      coord: [round4(pt[0]), round4(pt[1]), round4(pt[2])],
      // Map [0, 2]³ cleanly into centered 3D scene coords [-1.1, 1.1]³
      pos: [pt[0] - 1.0, pt[1] - 1.0, pt[2] - 1.0],
      tightConstraints: tight,
      neighbors: [],
    };
  });

  // Two vertices share an edge iff they share >= 2 tight constraint planes (non-parallel)
  const edges = [];
  for (let i = 0; i < vertices.length; i += 1) {
    for (let j = i + 1; j < vertices.length; j += 1) {
      const shared = vertices[i].tightConstraints.filter((ci) =>
        vertices[j].tightConstraints.includes(ci)
      );
      if (shared.length >= 2) {
        // Verify no third vertex lies strictly on the segment (i, j)
        const pA = vertices[i].coord;
        const pB = vertices[j].coord;
        const dx = pB[0] - pA[0];
        const dy = pB[1] - pA[1];
        const dz = pB[2] - pA[2];
        const len2 = dx * dx + dy * dy + dz * dz;
        let blocked = false;
        for (let k = 0; k < vertices.length; k += 1) {
          if (k === i || k === j) continue;
          const pC = vertices[k].coord;
          const t = ((pC[0] - pA[0]) * dx + (pC[1] - pA[1]) * dy + (pC[2] - pA[2]) * dz) / len2;
          if (t > 1e-4 && t < 1 - 1e-4) {
            const dist = Math.hypot(
              pA[0] + t * dx - pC[0],
              pA[1] + t * dy - pC[1],
              pA[2] + t * dz - pC[2]
            );
            if (dist < 1e-4) {
              blocked = true;
              break;
            }
          }
        }
        if (!blocked) {
          edges.push([i, j]);
          vertices[i].neighbors.push(j);
          vertices[j].neighbors.push(i);
        }
      }
    }
  }

  // Build ordered polygonal faces for each constraint plane with >= 3 tight vertices
  const faces = [];
  LP3D_CONSTRAINTS.forEach((c, ci) => {
    const faceVerts = vertices.filter((v) => v.tightConstraints.includes(ci));
    if (faceVerts.length < 3) return;
    const cx = faceVerts.reduce((s, v) => s + v.pos[0], 0) / faceVerts.length;
    const cy = faceVerts.reduce((s, v) => s + v.pos[1], 0) / faceVerts.length;
    const cz = faceVerts.reduce((s, v) => s + v.pos[2], 0) / faceVerts.length;
    const nLen = Math.hypot(c.a[0], c.a[1], c.a[2]) || 1;
    const n = [c.a[0] / nLen, c.a[1] / nLen, c.a[2] / nLen];
    // Orthonormal basis (u, v) on plane
    const ref = Math.abs(n[0]) < 0.8 ? [1, 0, 0] : [0, 1, 0];
    const ux = n[1] * ref[2] - n[2] * ref[1];
    const uy = n[2] * ref[0] - n[0] * ref[2];
    const uz = n[0] * ref[1] - n[1] * ref[0];
    const uLen = Math.hypot(ux, uy, uz) || 1;
    const u = [ux / uLen, uy / uLen, uz / uLen];
    const v = [
      n[1] * u[2] - n[2] * u[1],
      n[2] * u[0] - n[0] * u[2],
      n[0] * u[1] - n[1] * u[0],
    ];
    const ordered = [...faceVerts].sort((a, b) => {
      const da = [a.pos[0] - cx, a.pos[1] - cy, a.pos[2] - cz];
      const db = [b.pos[0] - cx, b.pos[1] - cy, b.pos[2] - cz];
      return Math.atan2(dot3(da, v), dot3(da, u)) - Math.atan2(dot3(db, v), dot3(db, u));
    });
    faces.push({
      constraintIndex: ci,
      constraintName: c.name,
      normal: n,
      vertexIndices: ordered.map((ov) => ov.index),
    });
  });

  return { vertices, edges, faces };
}

const CACHED_POLYTOPE_3D = build3DPolytopeTopology();

export function solveSimplex3D(objAngleDegRaw = 35, pivotStepRaw = 4) {
  const objAngle = clampNum(objAngleDegRaw, 0, 360, 35);
  const rad = (objAngle * Math.PI) / 180;
  // Positive-biased rotating objective so origin (0,0,0) pivots cleanly along edges to a far vertex
  const c = [
    round4(0.85 + 0.75 * Math.cos(rad)),
    round4(0.85 + 0.55 * Math.sin(rad * 1.5)),
    round4(0.85 + 0.75 * Math.sin(rad)),
  ];

  const { vertices, edges, faces } = CACHED_POLYTOPE_3D;

  // Start Simplex at origin vertex (0,0,0)
  let startIdx = vertices.findIndex(
    (v) => v.coord[0] < 1e-4 && v.coord[1] < 1e-4 && v.coord[2] < 1e-4
  );
  if (startIdx < 0) startIdx = 0;

  // Steepest-edge Simplex vertex pivot path
  const pivotPath = [startIdx];
  let curr = startIdx;
  for (let iter = 0; iter < 12; iter += 1) {
    const currVal = dot3(c, vertices[curr].coord);
    let bestNext = -1;
    let bestVal = currVal + 1e-7;
    for (const nb of vertices[curr].neighbors) {
      const val = dot3(c, vertices[nb].coord);
      if (val > bestVal) {
        bestVal = val;
        bestNext = nb;
      }
    }
    if (bestNext < 0) break;
    pivotPath.push(bestNext);
    curr = bestNext;
  }

  const optimalVertexIdx = pivotPath[pivotPath.length - 1];
  const optimalValue = dot3(c, vertices[optimalVertexIdx].coord);

  // Independently verify global optimality across ALL polytope vertices
  let globalMaxVal = -Infinity;
  for (const v of vertices) {
    const val = dot3(c, v.coord);
    if (val > globalMaxVal) globalMaxVal = val;
  }

  const maxPivot = Math.max(0, pivotPath.length - 1);
  const clampedStep = clampInt(pivotStepRaw, 0, maxPivot, maxPivot);
  const currentVertexIdx = pivotPath[clampedStep];
  const currentVertex = vertices[currentVertexIdx];
  const currentValue = dot3(c, currentVertex.coord);

  return {
    mode: 'lp-simplex-3d',
    title: `3D LP Simplex Polytope · θ = ${Math.round(objAngle)}°`,
    objAngle,
    objective: c,
    constraints: LP3D_CONSTRAINTS,
    vertices,
    edges,
    faces,
    pivotPath,
    pivotStep: clampedStep,
    maxPivot,
    currentVertexIdx,
    currentCoord: currentVertex.coord,
    currentPos: currentVertex.pos,
    currentValue: round4(currentValue),
    activeConstraints: currentVertex.tightConstraints.map((ci) => LP3D_CONSTRAINTS[ci].name),
    optimalVertexIdx,
    optimalCoord: vertices[optimalVertexIdx].coord,
    optimalPos: vertices[optimalVertexIdx].pos,
    optimalValue: round4(optimalValue),
    isAtOptimal: currentVertexIdx === optimalVertexIdx,
    globalOptimalityVerified: Math.abs(optimalValue - globalMaxVal) < 1e-6,
  };
}

// ============================================================================
// 5. Primal–Dual LP Strong Duality & Complementary Slackness Solver
// ============================================================================

const PRIMAL_DUAL_PRESETS = {
  'resource-alloc': {
    id: 'resource-alloc',
    title: 'Resource Allocation Primal ↔ Shadow-Price Dual',
    primalVars: ['x₁ (Units A)', 'x₂ (Units B)'],
    dualVars: ['y₁ (Material)', 'y₂ (Machine)', 'y₃ (Labor)'],
    // Maximize c^T x s.t. A x <= b, x >= 0
    c: [5, 4],
    A: [
      [6, 4],
      [1, 2],
      [1, 1],
    ],
    b: [24, 6, 5],
  },
  'diet-blend': {
    id: 'diet-blend',
    title: 'Production Blend Primal ↔ Marginal-Cost Dual',
    primalVars: ['x₁ (Batch P)', 'x₂ (Batch Q)'],
    dualVars: ['y₁ (Line 1)', 'y₂ (Line 2)', 'y₃ (Assembly)'],
    c: [3, 5],
    A: [
      [1, 0],
      [0, 2],
      [3, 2],
    ],
    b: [4, 12, 18],
  },
};

function solve2x2Linear(a11, a12, b1, a21, a22, b2) {
  const det = a11 * a22 - a12 * a21;
  if (Math.abs(det) < 1e-10) return null;
  return [(b1 * a22 - a12 * b2) / det, (a11 * b2 - b1 * a21) / det];
}

export function solvePrimalDualLP(lpPreset = 'resource-alloc') {
  const spec = PRIMAL_DUAL_PRESETS[lpPreset] || PRIMAL_DUAL_PRESETS['resource-alloc'];
  const { c, A, b } = spec;
  const EPS = 1e-7;

  // --- Solve Primal: max c^T x s.t. A x <= b, x >= 0 (2D exact vertex enumeration) ---
  const primalLines = [
    { a: [-1, 0], b: 0 },
    { a: [0, -1], b: 0 },
    ...A.map((row, i) => ({ a: row, b: b[i] })),
  ];
  const primalVerts = [];
  for (let i = 0; i < primalLines.length; i += 1) {
    for (let j = i + 1; j < primalLines.length; j += 1) {
      const pt = solve2x2Linear(
        primalLines[i].a[0],
        primalLines[i].a[1],
        primalLines[i].b,
        primalLines[j].a[0],
        primalLines[j].a[1],
        primalLines[j].b
      );
      if (!pt) continue;
      const ok = primalLines.every((L) => L.a[0] * pt[0] + L.a[1] * pt[1] <= L.b + EPS);
      if (!ok) continue;
      if (!primalVerts.some((v) => Math.hypot(v[0] - pt[0], v[1] - pt[1]) < 1e-5)) {
        primalVerts.push(pt);
      }
    }
  }
  // Order primal polygon CCW around centroid
  const pcx = primalVerts.reduce((s, v) => s + v[0], 0) / Math.max(1, primalVerts.length);
  const pcy = primalVerts.reduce((s, v) => s + v[1], 0) / Math.max(1, primalVerts.length);
  primalVerts.sort((u, v) => Math.atan2(u[1] - pcy, u[0] - pcx) - Math.atan2(v[1] - pcy, v[0] - pcx));

  let xStar = primalVerts[0] || [0, 0];
  let primalOpt = -Infinity;
  for (const v of primalVerts) {
    const val = c[0] * v[0] + c[1] * v[1];
    if (val > primalOpt) {
      primalOpt = val;
      xStar = v;
    }
  }

  // --- Solve Dual independently: min b^T y s.t. A^T y >= c, y >= 0 (3D exact vertex enumeration) ---
  // Inequalities as M y >= rhs:
  const dualPlanes = [
    { a: [1, 0, 0], b: 0 }, // y1 >= 0
    { a: [0, 1, 0], b: 0 }, // y2 >= 0
    { a: [0, 0, 1], b: 0 }, // y3 >= 0
    { a: [A[0][0], A[1][0], A[2][0]], b: c[0] }, // (A^T y)_1 >= c_1
    { a: [A[0][1], A[1][1], A[2][1]], b: c[1] }, // (A^T y)_2 >= c_2
  ];
  const dualVerts = [];
  for (let i = 0; i < dualPlanes.length; i += 1) {
    for (let j = i + 1; j < dualPlanes.length; j += 1) {
      for (let k = j + 1; k < dualPlanes.length; k += 1) {
        const pt = solve3x3(
          [dualPlanes[i].a, dualPlanes[j].a, dualPlanes[k].a],
          [dualPlanes[i].b, dualPlanes[j].b, dualPlanes[k].b]
        );
        if (!pt) continue;
        const ok = dualPlanes.every((P) => dot3(P.a, pt) >= P.b - EPS);
        if (!ok) continue;
        if (
          !dualVerts.some((v) => Math.hypot(v[0] - pt[0], v[1] - pt[1], v[2] - pt[2]) < 1e-5)
        ) {
          dualVerts.push(pt);
        }
      }
    }
  }

  let yStar = dualVerts[0] || [0, 0, 0];
  let dualOpt = Infinity;
  for (const v of dualVerts) {
    const val = dot3(b, v);
    if (val < dualOpt) {
      dualOpt = val;
      yStar = v;
    }
  }

  // Verify Strong Duality & Complementary Slackness
  const primalSlacks = A.map((row, i) => b[i] - (row[0] * xStar[0] + row[1] * xStar[1]));
  const dualSurpluses = [0, 1].map(
    (j) => A[0][j] * yStar[0] + A[1][j] * yStar[1] + A[2][j] * yStar[2] - c[j]
  );
  const csPrimalTerms = primalSlacks.map((s, i) => Math.abs(s * yStar[i]));
  const csDualTerms = dualSurpluses.map((s, j) => Math.abs(s * xStar[j]));
  const complementarySlacknessMax = Math.max(...csPrimalTerms, ...csDualTerms);
  const dualityGap = Math.abs(primalOpt - dualOpt);

  return {
    mode: 'lp-primal-dual',
    lpPreset: spec.id,
    title: spec.title,
    primalVars: spec.primalVars,
    dualVars: spec.dualVars,
    c,
    A,
    b,
    primalPolygon: primalVerts.map((v) => [round4(v[0]), round4(v[1])]),
    dualVertices: dualVerts.map((v) => [round4(v[0]), round4(v[1]), round4(v[2])]),
    xStar: xStar.map(round4),
    yStar: yStar.map(round4),
    primalOpt: round4(primalOpt),
    dualOpt: round4(dualOpt),
    dualityGap,
    strongDualityVerified: dualityGap < 1e-6,
    primalSlacks: primalSlacks.map(round4),
    dualSurpluses: dualSurpluses.map(round4),
    complementarySlacknessMax,
    complementarySlacknessVerified: complementarySlacknessMax < 1e-6,
  };
}

// ============================================================================
// Plugin Instance Factory & Contract
// ============================================================================

function buildGamesInstance(presetId, params = {}) {
  const pid = presetId || 'nash-bimatrix';
  if (pid === 'nash-bimatrix') {
    const gameId = params.gameId || 'prisoners';
    const data = solve2x2BimatrixNash(gameId);
    return {
      id: `${GAMES_OPTIMIZATION_PLUGIN_ID}-nash-${data.gameId}`,
      structureId: GAMES_OPTIMIZATION_PLUGIN_ID,
      presetId: 'nash-bimatrix',
      name: `2×2 Bimatrix · ${data.title}`,
      source: 'preset',
      data,
    };
  }
  if (pid === 'rps-replicator') {
    const skew = clampNum(params.payoffSkew ?? 0.0, -0.4, 0.4, 0.0);
    const data = integrateReplicatorRPS(skew);
    return {
      id: `${GAMES_OPTIMIZATION_PLUGIN_ID}-rps-${data.payoffSkew}`,
      structureId: GAMES_OPTIMIZATION_PLUGIN_ID,
      presetId: 'rps-replicator',
      name: data.title,
      source: 'preset',
      data,
    };
  }
  if (pid === 'minimax-game-tree') {
    const treePreset = params.treePreset || 'classic-3ply';
    const data = solveMinimaxAlphaBeta(treePreset);
    return {
      id: `${GAMES_OPTIMIZATION_PLUGIN_ID}-minimax-${data.treePreset}`,
      structureId: GAMES_OPTIMIZATION_PLUGIN_ID,
      presetId: 'minimax-game-tree',
      name: data.title,
      source: 'preset',
      data,
    };
  }
  if (pid === 'lp-simplex-3d') {
    const objAngle = clampNum(params.objAngle ?? 35, 0, 360, 35);
    const pivotStep = clampInt(params.pivotStep ?? 4, 0, 4, 4);
    const data = solveSimplex3D(objAngle, pivotStep);
    return {
      id: `${GAMES_OPTIMIZATION_PLUGIN_ID}-simplex-${Math.round(objAngle)}-s${data.pivotStep}`,
      structureId: GAMES_OPTIMIZATION_PLUGIN_ID,
      presetId: 'lp-simplex-3d',
      name: data.title,
      source: 'preset',
      data,
    };
  }
  const lpPreset = params.lpPreset || 'resource-alloc';
  const data = solvePrimalDualLP(lpPreset);
  return {
    id: `${GAMES_OPTIMIZATION_PLUGIN_ID}-dual-${data.lpPreset}`,
    structureId: GAMES_OPTIMIZATION_PLUGIN_ID,
    presetId: 'lp-primal-dual',
    name: data.title,
    source: 'preset',
    data,
  };
}

export const gamesOptimizationPlugin = {
  id: GAMES_OPTIMIZATION_PLUGIN_ID,
  name: 'Game Theory & LP Optimization Polytopes',
  shortName: 'Games & LP',
  category: 'combinatorics-designs',
  version: '1.0.0',
  phase: 'P8.6',
  status: 'live',
  accent: '#eab308',
  symbol: '⚖',
  summary:
    'Nash equilibria, RPS replicator dynamics on Δ², Minimax/Alpha–Beta trees & 3D LP Simplex primal–dual polytopes.',

  presets: [
    {
      id: 'nash-bimatrix',
      name: 'Normal-Form 2×2 Bimatrix Games & Nash Equilibria',
      description: 'Exact pure & mixed Nash equilibria, best-response inequalities & Pareto frontier.',
    },
    {
      id: 'rps-replicator',
      name: 'Rock–Paper–Scissors Replicator Dynamics on Δ²',
      description: 'RK4 integration on the 2-simplex Δ² showing center cycles, inward & outward spirals.',
    },
    {
      id: 'minimax-game-tree',
      name: 'Extensive-Form Game Tree & Alpha–Beta Pruning',
      description: 'Exact Minimax vs Alpha–Beta pruned search tree with Subgame Perfect Equilibrium path.',
    },
    {
      id: 'lp-simplex-3d',
      name: '3D LP Feasible Polytope & Simplex Pivots',
      description: 'Bounded 3D convex polytope with sweeping objective hyperplane & Simplex vertex pivots.',
    },
    {
      id: 'lp-primal-dual',
      name: 'Primal–Dual LP Strong Duality',
      description: 'Exact primal & dual LP optima verifying Strong Duality cᵀx* = bᵀy* & complementary slackness.',
    },
  ],

  paramSchema: [
    {
      id: 'gameId',
      label: '2×2 Bimatrix Game',
      type: 'select',
      defaultValue: 'prisoners',
      options: [
        { value: 'prisoners', label: "Prisoner's Dilemma" },
        { value: 'pennies', label: 'Matching Pennies (Zero-Sum)' },
        { value: 'bos', label: 'Battle of the Sexes' },
        { value: 'hawk-dove', label: 'Hawk–Dove (Chicken)' },
      ],
    },
  ],

  getParamSchema(instance) {
    const mode = instance?.data?.mode || 'nash-bimatrix';
    if (mode === 'nash-bimatrix') {
      return [
        {
          id: 'gameId',
          label: '2×2 Bimatrix Game',
          type: 'select',
          defaultValue: instance?.data?.gameId || 'prisoners',
          options: [
            { value: 'prisoners', label: "Prisoner's Dilemma" },
            { value: 'pennies', label: 'Matching Pennies (Zero-Sum)' },
            { value: 'bos', label: 'Battle of the Sexes' },
            { value: 'hawk-dove', label: 'Hawk–Dove (Chicken)' },
          ],
        },
      ];
    }
    if (mode === 'rps-replicator') {
      return [
        {
          id: 'payoffSkew',
          label: 'Payoff Skew s (Spiral Regime)',
          type: 'range',
          min: -0.4,
          max: 0.4,
          step: 0.1,
          defaultValue: 0.0,
          format: (v) => `${Number(v) >= 0 ? '+' : ''}${Number(v).toFixed(1)}`,
        },
      ];
    }
    if (mode === 'minimax-game-tree') {
      return [
        {
          id: 'treePreset',
          label: 'Extensive-Form Tree',
          type: 'select',
          defaultValue: instance?.data?.treePreset || 'classic-3ply',
          options: [
            { value: 'classic-3ply', label: 'Classic 3-Ply Tree (12 leaves)' },
            { value: 'adversarial-3ply', label: 'Adversarial Cutoff 3-Ply Tree' },
          ],
        },
      ];
    }
    if (mode === 'lp-simplex-3d') {
      return [
        {
          id: 'objAngle',
          label: 'Objective Direction θ°',
          type: 'range',
          min: 0,
          max: 360,
          step: 15,
          defaultValue: 35,
          half: true,
          format: (v) => `${Math.round(Number(v))}°`,
        },
        {
          id: 'pivotStep',
          label: 'Simplex Pivot Step',
          type: 'range',
          min: 0,
          max: 4,
          step: 1,
          defaultValue: 4,
          half: true,
        },
        {
          id: 'simplexActions',
          label: 'Simplex Pivot Controls',
          type: 'actions',
          buttons: [
            { label: 'Next Pivot →', action: 'simplex-next' },
            { label: 'Jump Optimal ★', action: 'simplex-optimal' },
            { label: 'Reset (0,0,0)', action: 'simplex-reset' },
          ],
        },
      ];
    }
    return [
      {
        id: 'lpPreset',
        label: 'Primal–Dual LP Program',
        type: 'select',
        defaultValue: instance?.data?.lpPreset || 'resource-alloc',
        options: [
          { value: 'resource-alloc', label: 'Resource Allocation (z*=w*=21)' },
          { value: 'diet-blend', label: 'Production Blend (z*=w*=36)' },
        ],
      },
    ];
  },

  handleAction(action, _arg, { instance } = {}) {
    const d = instance?.data;
    if (!d || d.mode !== 'lp-simplex-3d') return null;
    if (action === 'simplex-next') {
      const next = Math.min(d.maxPivot ?? 4, (d.pivotStep ?? 0) + 1);
      return { params: { pivotStep: next }, playChime: 440 };
    }
    if (action === 'simplex-optimal') {
      return { params: { pivotStep: d.maxPivot ?? 4 }, playChime: 587.33 };
    }
    if (action === 'simplex-reset') {
      return { params: { pivotStep: 0 }, playChime: 293.66 };
    }
    return null;
  },

  exportFormats: [
    { id: 'suite-json', label: 'Suite JSON (v1)', ext: 'json', mime: 'application/json;charset=utf-8' },
    { id: 'csv', label: 'Optimization Table CSV', ext: 'csv', mime: 'text/csv;charset=utf-8' },
  ],

  createDefault(params = {}) {
    return this.getPreset('nash-bimatrix', params);
  },

  getPreset(presetId, params = {}) {
    return buildGamesInstance(presetId || 'nash-bimatrix', params || {});
  },

  computeInvariants(instance) {
    const d = instance?.data;
    if (!d) return { summary: 'No game/LP data', items: [] };

    if (d.mode === 'nash-bimatrix') {
      const neDesc = d.equilibria.map((e) => e.label).join(' · ') || 'None';
      return {
        summary: `${d.equilibria.length} Nash eq. (${d.pureEquilibria.length} pure, ${d.mixedEquilibrium ? 1 : 0} mixed) · ${d.paretoCells.length} Pareto cells`,
        items: [
          {
            key: 'nash',
            label: 'Nash Equilibria',
            value: `${d.equilibria.length} found`,
            badge: d.bestResponseVerified ? 'BR Verified' : 'Check',
            tone: d.bestResponseVerified ? 'good' : 'warn',
            detail: neDesc,
          },
          {
            key: 'mixed',
            label: 'Mixed Equilibrium',
            value: d.mixedEquilibrium
              ? `p=${d.mixedEquilibrium.p}, q=${d.mixedEquilibrium.q}`
              : 'Pure Only',
            badge: d.mixedEquilibrium
              ? `E[u]=(${d.mixedEquilibrium.payoff1}, ${d.mixedEquilibrium.payoff2})`
              : 'Strict Dominance',
            tone: 'info',
          },
          {
            key: 'pareto',
            label: 'Pareto Frontier',
            value: `${d.paretoCells.length} / 4 cells`,
            badge: d.isZeroSum ? 'Zero-Sum' : 'Non-Zero-Sum',
            tone: 'accent',
          },
          {
            key: 'gap',
            label: 'Max Best-Response Gap',
            value: d.maxBestResponseGap.toExponential(1),
            badge: 'Exact NE Proof',
            tone: 'good',
          },
        ],
      };
    }

    if (d.mode === 'rps-replicator') {
      return {
        summary: `${d.regime} · Σxᵢ = 1 (err ${d.maxSimplexSumError.toExponential(1)})`,
        items: [
          {
            key: 'regime',
            label: 'Dynamical Regime',
            value: d.regime,
            badge: `skew = ${d.payoffSkew}`,
            tone: d.payoffSkew >= 0 ? 'good' : 'warn',
          },
          {
            key: 'simplex',
            label: 'Simplex Invariant Δ²',
            value: d.simplexInvariantHold ? 'Σxᵢ = 1, xᵢ > 0' : 'Boundary drift',
            badge: `err ${d.maxSimplexSumError.toExponential(1)}`,
            tone: d.simplexInvariantHold ? 'good' : 'warn',
          },
          {
            key: 'lyapunov',
            label: 'Lyapunov 27·x₁x₂x₃',
            value: `${d.startLyapunov} → ${d.endLyapunov}`,
            badge: 'Equilibrium (⅓, ⅓, ⅓)',
            tone: 'info',
          },
          {
            key: 'rk4',
            label: 'RK4 Trajectory Samples',
            value: `${d.trajectories[0].samples.length} × ${d.trajectories.length}`,
            badge: 'Exact ODE Flow',
            tone: 'accent',
          },
        ],
      };
    }

    if (d.mode === 'minimax-game-tree') {
      return {
        summary: `Minimax = αβ = ${d.minimaxValue} · Pruned ${d.prunedLeaves}/${d.totalLeaves} leaves`,
        items: [
          {
            key: 'value',
            label: 'Root Value (Minimax = αβ)',
            value: `${d.minimaxValue} = ${d.alphaBetaValue}`,
            badge: d.exactEquivalence ? 'Exact Match' : 'Mismatch',
            tone: d.exactEquivalence ? 'good' : 'warn',
          },
          {
            key: 'pruned',
            label: 'Alpha–Beta Cutoffs',
            value: `${d.prunedLeaves} / ${d.totalLeaves} leaves`,
            badge: `${Math.round((d.prunedLeaves / d.totalLeaves) * 100)}% pruned`,
            tone: 'accent',
          },
          {
            key: 'spe',
            label: 'SPE Equilibrium Path',
            value: d.speLabels.join(' → '),
            badge: 'Subgame Perfect',
            tone: 'info',
          },
          {
            key: 'nodes',
            label: 'Tree Size',
            value: `${d.totalNodes} nodes`,
            badge: `${d.evaluatedLeaves} leaves eval`,
          },
        ],
      };
    }

    if (d.mode === 'lp-simplex-3d') {
      return {
        summary: `Step ${d.pivotStep}/${d.maxPivot} · cᵀx = ${d.currentValue} (opt ${d.optimalValue})`,
        items: [
          {
            key: 'obj',
            label: 'Objective Value cᵀx',
            value: `${d.currentValue} / ${d.optimalValue}`,
            badge: d.isAtOptimal ? 'Global Optimum ★' : `Pivot ${d.pivotStep}/${d.maxPivot}`,
            tone: d.isAtOptimal ? 'good' : 'accent',
          },
          {
            key: 'vertex',
            label: 'Current Vertex x',
            value: `(${d.currentCoord.join(', ')})`,
            badge: `${d.activeConstraints.length} tight planes`,
            tone: 'info',
          },
          {
            key: 'polytope',
            label: 'Feasible Polytope',
            value: `V=${d.vertices.length}, E=${d.edges.length}, F=${d.faces.length}`,
            badge: `χ = ${d.vertices.length - d.edges.length + d.faces.length}`,
            tone: 'good',
          },
          {
            key: 'tight',
            label: 'Active Constraints',
            value: d.activeConstraints.slice(0, 3).join(' · '),
            badge: d.globalOptimalityVerified ? 'Optimal Proof' : 'Verify',
          },
        ],
      };
    }

    return {
      summary: `Strong Duality cᵀx* = ${d.primalOpt} = bᵀy* = ${d.dualOpt} · Gap ${d.dualityGap.toExponential(1)}`,
      items: [
        {
          key: 'duality',
          label: 'Strong Duality cᵀx* = bᵀy*',
          value: `${d.primalOpt} = ${d.dualOpt}`,
          badge: d.strongDualityVerified ? 'Gap < 10⁻⁶' : 'Gap',
          tone: d.strongDualityVerified ? 'good' : 'warn',
        },
        {
          key: 'primal',
          label: 'Primal Optimum x*',
          value: `(${d.xStar.join(', ')})`,
          badge: `Slacks: (${d.primalSlacks.join(', ')})`,
          tone: 'info',
        },
        {
          key: 'dual',
          label: 'Dual Shadow Prices y*',
          value: `(${d.yStar.join(', ')})`,
          badge: `Surplus: (${d.dualSurpluses.join(', ')})`,
          tone: 'accent',
        },
        {
          key: 'cs',
          label: 'Complementary Slackness',
          value: d.complementarySlacknessMax.toExponential(1),
          badge: d.complementarySlacknessVerified ? 'Exact KKT' : 'Check',
          tone: d.complementarySlacknessVerified ? 'good' : 'warn',
        },
      ],
    };
  },

  toSoundproofSpec(instance) {
    const d = instance?.data;
    if (d?.mode === 'nash-bimatrix') {
      const channels = [
        { index: 0, label: 'P1·s0', pitchIndex: 0, freqRatio: 1 },
        { index: 1, label: 'P1·s1', pitchIndex: 1, freqRatio: 5 / 4 },
        { index: 2, label: 'P2·s0', pitchIndex: 2, freqRatio: 3 / 2 },
        { index: 3, label: 'P2·s1', pitchIndex: 3, freqRatio: 15 / 8 },
      ];
      const steps = d.cells.map((c, idx) => ({
        index: idx,
        label: `(${c.row},${c.col})${c.isPureNash ? '★' : ''}`,
        durationMult: c.isPureNash ? 1.35 : 0.9,
        voices: [
          { channel: c.row, weight: Math.max(0.35, Math.min(1.2, (c.payoff1 + 3) / 6)) },
          { channel: 2 + c.col, weight: Math.max(0.35, Math.min(1.2, (c.payoff2 + 3) / 6)) },
        ],
      }));
      return normalizeSoundproofSpec({
        structureId: GAMES_OPTIMIZATION_PLUGIN_ID,
        instanceId: instance.id,
        title: `${instance.name} · Equilibrium Soundproof`,
        axisTimeLabel: 'Strategy Profiles (i, j)',
        axisPitchLabel: 'Player 1 & Player 2 Payoff Voices',
        dualityTheorem: 'Swapping row and column players transposes the bimatrix payoff game (A, B) ↔ (Bᵀ, Aᵀ).',
        channels,
        steps,
      });
    }

    if (d?.mode === 'rps-replicator') {
      const channels = [
        { index: 0, label: 'Rock', pitchIndex: 0, freqRatio: 1 },
        { index: 1, label: 'Paper', pitchIndex: 1, freqRatio: 5 / 4 },
        { index: 2, label: 'Scissors', pitchIndex: 2, freqRatio: 3 / 2 },
      ];
      const traj = d.trajectories[0]?.samples || [];
      const count = 8;
      const steps = Array.from({ length: count }, (_, s) => {
        const pt = traj[Math.floor((s / count) * (traj.length - 1))] || { x: [1 / 3, 1 / 3, 1 / 3] };
        return {
          index: s,
          label: `t${s + 1}`,
          durationMult: 1,
          voices: pt.x.map((xi, ch) => ({ channel: ch, weight: Math.max(0.25, xi * 1.6) })),
        };
      });
      return normalizeSoundproofSpec({
        structureId: GAMES_OPTIMIZATION_PLUGIN_ID,
        instanceId: instance.id,
        title: `${instance.name} · Simplex Flow Soundproof`,
        axisTimeLabel: 'Replicator Time Samples',
        axisPitchLabel: 'Simplex Population Shares (R, P, S)',
        dualityTheorem: 'Cyclic permutation R → P → S → R preserves the replicator Hamiltonian.',
        channels,
        steps,
      });
    }

    if (d?.mode === 'minimax-game-tree') {
      const channels = [
        { index: 0, label: 'Ply 0 MAX', pitchIndex: 0, freqRatio: 1 },
        { index: 1, label: 'Ply 1 MIN', pitchIndex: 1, freqRatio: 6 / 5 },
        { index: 2, label: 'Ply 2 MAX', pitchIndex: 2, freqRatio: 3 / 2 },
        { index: 3, label: 'Leaf Util', pitchIndex: 3, freqRatio: 2 },
      ];
      const evalNodes = d.nodes.filter((n) => !n.pruned).slice(0, 10);
      const steps = evalNodes.map((n, idx) => ({
        index: idx,
        label: n.label,
        durationMult: n.onSPE ? 1.25 : 0.85,
        voices: [
          { channel: n.depth, weight: n.onSPE ? 1.15 : 0.7 },
          ...(n.onSPE ? [{ channel: 3, weight: 0.9 }] : []),
        ],
      }));
      return normalizeSoundproofSpec({
        structureId: GAMES_OPTIMIZATION_PLUGIN_ID,
        instanceId: instance.id,
        title: `${instance.name} · Minimax Soundproof`,
        axisTimeLabel: 'Alpha–Beta Search Order',
        axisPitchLabel: 'Game Tree Plies (MAX ↔ MIN)',
        dualityTheorem: 'Negamax duality flips MAX(v) ↔ −MIN(−v) at every alternating ply.',
        channels,
        steps,
      });
    }

    // LP Simplex 3D or Primal-Dual LP
    const channels = [
      { index: 0, label: 'x₁ / y₁', pitchIndex: 0, freqRatio: 1 },
      { index: 1, label: 'x₂ / y₂', pitchIndex: 1, freqRatio: 5 / 4 },
      { index: 2, label: 'x₃ / y₃', pitchIndex: 2, freqRatio: 3 / 2 },
      { index: 3, label: 'Opt cᵀx', pitchIndex: 3, freqRatio: 2 },
    ];
    const stepList =
      d?.mode === 'lp-simplex-3d'
        ? d.pivotPath.map((vIdx, idx) => {
            const v = d.vertices[vIdx];
            return {
              index: idx,
              label: `v${idx}`,
              durationMult: idx === d.pivotPath.length - 1 ? 1.4 : 1,
              voices: [
                { channel: 0, weight: Math.max(0.25, v.coord[0] * 0.5) },
                { channel: 1, weight: Math.max(0.25, v.coord[1] * 0.5) },
                { channel: 2, weight: Math.max(0.25, v.coord[2] * 0.5) },
                { channel: 3, weight: 0.7 + 0.3 * (idx / Math.max(1, d.pivotPath.length - 1)) },
              ],
            };
          })
        : [
            { index: 0, label: 'Primal x*', durationMult: 1.2, voices: [{ channel: 0, weight: 0.95 }, { channel: 1, weight: 0.85 }, { channel: 3, weight: 1.0 }] },
            { index: 1, label: 'Constraints', durationMult: 1, voices: [{ channel: 0, weight: 0.7 }, { channel: 2, weight: 0.8 }] },
            { index: 2, label: 'Dual y*', durationMult: 1.2, voices: [{ channel: 0, weight: 0.85 }, { channel: 1, weight: 0.75 }, { channel: 2, weight: 0.6 }] },
            { index: 3, label: 'cᵀx*=bᵀy*', durationMult: 1.4, voices: [{ channel: 0, weight: 1 }, { channel: 1, weight: 1 }, { channel: 3, weight: 1.1 }] },
          ];
    return normalizeSoundproofSpec({
      structureId: GAMES_OPTIMIZATION_PLUGIN_ID,
      instanceId: instance.id,
      title: `${instance.name} · LP Duality Soundproof`,
      axisTimeLabel: d?.mode === 'lp-simplex-3d' ? 'Simplex Vertex Pivots' : 'Primal ↔ Dual Stages',
      axisPitchLabel: 'Decision & Shadow-Price Coordinates',
      dualityTheorem: 'Strong LP Duality equates the primal maximum max cᵀx with the dual minimum min bᵀy.',
      channels,
      steps: stepList,
    });
  },

  toCanonicalExchange(instance) {
    const d = instance?.data;
    const sp = this.toSoundproofSpec(instance);
    const tableRows = [];
    if (d?.mode === 'nash-bimatrix') {
      for (const c of d.cells) {
        tableRows.push({
          row: c.rowLabel,
          col: c.colLabel,
          payoff1: c.payoff1,
          payoff2: c.payoff2,
          pureNash: c.isPureNash,
          pareto: c.isParetoOptimal,
        });
      }
    } else if (d?.mode === 'rps-replicator') {
      const pts = d.trajectories[0]?.samples || [];
      for (let i = 0; i < pts.length; i += 10) {
        tableRows.push({ t: pts[i].t, rock: round4(pts[i].x[0]), paper: round4(pts[i].x[1]), scissors: round4(pts[i].x[2]) });
      }
    } else if (d?.mode === 'minimax-game-tree') {
      for (const n of d.nodes) {
        tableRows.push({ id: n.id, label: n.label, role: n.role, minimax: n.minimaxVal, pruned: n.pruned, spe: n.onSPE });
      }
    } else if (d?.mode === 'lp-simplex-3d') {
      for (const v of d.vertices) {
        tableRows.push({ vertex: v.index, x1: v.coord[0], x2: v.coord[1], x3: v.coord[2] });
      }
    } else if (d?.mode === 'lp-primal-dual') {
      tableRows.push({
        primalOpt: d.primalOpt,
        dualOpt: d.dualOpt,
        dualityGap: d.dualityGap,
        xStar: d.xStar.join(','),
        yStar: d.yStar.join(','),
      });
    }
    return {
      name: instance.name,
      structureId: GAMES_OPTIMIZATION_PLUGIN_ID,
      incidenceMatrix: sp.incidenceMatrix,
      colLabels: sp.channels.map((c) => c.label),
      rowLabels: sp.steps.map((s) => s.label),
      tableRows,
      payload: { presetId: instance.presetId, mode: d?.mode },
    };
  },

  fromCanonicalExchange(exchange) {
    const preset = exchange?.payload?.presetId;
    if (preset && this.presets.some((p) => p.id === preset)) {
      return this.getPreset(preset);
    }
    const cols = exchange?.colLabels?.length || 4;
    if (cols === 3) return this.getPreset('rps-replicator', { payoffSkew: 0.1 });
    return this.getPreset('lp-simplex-3d', { objAngle: (cols * 35) % 360, pivotStep: 4 });
  },
};
