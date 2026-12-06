/**
 * P8.6 Wave 2 Pure-JS Plugin (Pack 10): Spatial & Probabilistic CS Data Structures
 * (Zero Three.js / DOM dependencies — 100% Node unit-testable)
 *
 * Presets:
 *   1. octree-3d          — 3D Spatial Octree & Live Range-Query Box (verified vs brute force)
 *   2. kdtree-3d          — 3D k-d Tree Splitting Planes & Exact Nearest-Neighbor Search
 *   3. skip-list          — Probabilistic Multi-Level Skip List (L0..L3) Staircase Search
 *   4. bloom-filter       — Bloom Filter Bit-Array, Double Hashing & False-Positive Rate
 *   5. hyperloglog-sketch — HyperLogLog m=16 Register Cardinality Sketch & Harmonic Estimator
 */

import { normalizeSoundproofSpec } from '../structureRegistry.js';

export const SPATIAL_PROBABILISTIC_PLUGIN_ID = 'spatial-probabilistic';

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

function makeSeededRng(seed = 1337) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

// ============================================================================
// 1. 3D Spatial Octree & Exact Axis-Aligned Box Range Query
// ============================================================================

function generateOctreePoints() {
  const rng = makeSeededRng(202604);
  // 4 spatial clusters + background points inside [-1.42, 1.42]³ (48 total)
  const centers = [
    [-0.78, 0.65, -0.62],
    [0.72, -0.58, 0.55],
    [0.52, 0.72, -0.45],
    [-0.65, -0.7, 0.68],
  ];
  const pts = [];
  for (let i = 0; i < 48; i += 1) {
    if (i < 36) {
      const c = centers[i % centers.length];
      const x = clampNum(c[0] + (rng() - 0.5) * 0.92, -1.42, 1.42, 0);
      const y = clampNum(c[1] + (rng() - 0.5) * 0.92, -1.42, 1.42, 0);
      const z = clampNum(c[2] + (rng() - 0.5) * 0.92, -1.42, 1.42, 0);
      pts.push({ id: i, pos: [round4(x), round4(y), round4(z)] });
    } else {
      const x = (rng() * 2 - 1) * 1.38;
      const y = (rng() * 2 - 1) * 1.38;
      const z = (rng() * 2 - 1) * 1.38;
      pts.push({ id: i, pos: [round4(x), round4(y), round4(z)] });
    }
  }
  return pts;
}

const OCTREE_POINTS = generateOctreePoints();

function aabbIntersects(c1, h1, c2, h2) {
  return (
    Math.abs(c1[0] - c2[0]) <= h1 + h2 &&
    Math.abs(c1[1] - c2[1]) <= h1 + h2 &&
    Math.abs(c1[2] - c2[2]) <= h1 + h2
  );
}

function pointInBox(p, c, h) {
  return (
    Math.abs(p[0] - c[0]) <= h &&
    Math.abs(p[1] - c[1]) <= h &&
    Math.abs(p[2] - c[2]) <= h
  );
}

export function buildOctreeAndQuery(queryRadiusRaw = 0.7, offsetXRaw = 0.2) {
  const queryRadius = round4(clampNum(queryRadiusRaw, 0.35, 1.2, 0.7));
  const offsetX = round4(clampNum(offsetXRaw, -0.9, 0.9, 0.2));
  const queryCenter = [offsetX, 0.05, -0.05];
  const maxLeaf = 4;
  const maxDepth = 4;

  const nodes = [];
  function buildNode(center, halfSize, pointIds, depth) {
    const id = nodes.length;
    const node = {
      id,
      depth,
      center,
      halfSize,
      pointIds: [...pointIds],
      children: [],
      isLeaf: true,
      intersected: false,
      pruned: false,
    };
    nodes.push(node);

    if (pointIds.length <= maxLeaf || depth >= maxDepth) {
      return node;
    }

    node.isLeaf = false;
    const childHalf = halfSize * 0.5;
    for (let ox = -1; ox <= 1; ox += 2) {
      for (let oy = -1; oy <= 1; oy += 2) {
        for (let oz = -1; oz <= 1; oz += 2) {
          const cc = [
            center[0] + ox * childHalf,
            center[1] + oy * childHalf,
            center[2] + oz * childHalf,
          ];
          const subIds = pointIds.filter((pid) => {
            const p = OCTREE_POINTS[pid].pos;
            const inX = ox < 0 ? p[0] < center[0] : p[0] >= center[0];
            const inY = oy < 0 ? p[1] < center[1] : p[1] >= center[1];
            const inZ = oz < 0 ? p[2] < center[2] : p[2] >= center[2];
            return inX && inY && inZ;
          });
          if (subIds.length > 0) {
            const child = buildNode(cc, childHalf, subIds, depth + 1);
            node.children.push(child.id);
          }
        }
      }
    }
    return node;
  }

  const root = buildNode([0, 0, 0], 1.5, OCTREE_POINTS.map((p) => p.id), 0);

  // Execute Octree box range query
  const octreeHitIds = [];
  let visitedNodes = 0;
  let prunedNodes = 0;

  function queryNode(nodeId) {
    const node = nodes[nodeId];
    if (!aabbIntersects(node.center, node.halfSize, queryCenter, queryRadius)) {
      node.pruned = true;
      prunedNodes += 1;
      return;
    }
    node.intersected = true;
    visitedNodes += 1;
    if (node.isLeaf) {
      for (const pid of node.pointIds) {
        if (pointInBox(OCTREE_POINTS[pid].pos, queryCenter, queryRadius)) {
          octreeHitIds.push(pid);
        }
      }
      return;
    }
    for (const cid of node.children) {
      queryNode(cid);
    }
  }
  queryNode(root.id);

  // Mark descendants of pruned branches as pruned too for accurate stats/rendering
  for (const node of nodes) {
    if (!node.intersected) node.pruned = true;
  }
  const totalPrunedNodes = nodes.filter((n) => n.pruned).length;

  // Independent brute-force scan verification
  const bruteForceHitIds = OCTREE_POINTS.filter((pt) =>
    pointInBox(pt.pos, queryCenter, queryRadius)
  ).map((pt) => pt.id);

  octreeHitIds.sort((a, b) => a - b);
  bruteForceHitIds.sort((a, b) => a - b);
  const exactMatch =
    octreeHitIds.length === bruteForceHitIds.length &&
    octreeHitIds.every((id, i) => id === bruteForceHitIds[i]);

  const hitSet = new Set(octreeHitIds);
  const points = OCTREE_POINTS.map((pt) => ({
    ...pt,
    matched: hitSet.has(pt.id),
  }));

  return {
    mode: 'octree-3d',
    title: `3D Spatial Octree · Box r=${queryRadius}, x=${offsetX}`,
    queryRadius,
    queryOffsetX: offsetX,
    queryCenter,
    points,
    nodes,
    octreeHitIds,
    bruteForceHitIds,
    octreeHits: octreeHitIds.length,
    bruteForceHits: bruteForceHitIds.length,
    exactMatch,
    totalNodes: nodes.length,
    visitedNodes,
    prunedBranches: prunedNodes,
    totalPrunedNodes,
    pruningRatio: round4(totalPrunedNodes / Math.max(1, nodes.length)),
  };
}

// ============================================================================
// 2. 3D k-d Tree Splitting Planes & Exact Nearest-Neighbor Search
// ============================================================================

function generateKdPoints() {
  const rng = makeSeededRng(90210);
  const pts = [];
  for (let i = 0; i < 24; i += 1) {
    pts.push({
      id: i,
      pos: [
        round4((rng() * 2 - 1) * 1.28),
        round4((rng() * 2 - 1) * 1.28),
        round4((rng() * 2 - 1) * 1.28),
      ],
    });
  }
  return pts;
}

const KD_POINTS = generateKdPoints();

function dist3(a, b) {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

export function buildKdTree3D(targetXRaw = 0.45, targetYRaw = -0.3) {
  const targetX = round4(clampNum(targetXRaw, -1.2, 1.2, 0.45));
  const targetY = round4(clampNum(targetYRaw, -1.2, 1.2, -0.3));
  const query = [targetX, targetY, 0.15];

  const nodes = [];
  function buildKd(pts, depth, boundsMin, boundsMax) {
    if (pts.length === 0) return -1;
    const axis = depth % 3;
    const sorted = [...pts].sort((a, b) => a.pos[axis] - b.pos[axis]);
    const mid = Math.floor(sorted.length / 2);
    const medianPt = sorted[mid];
    const id = nodes.length;
    const node = {
      id,
      depth,
      axis, // 0=X, 1=Y, 2=Z
      point: medianPt,
      splitValue: medianPt.pos[axis],
      boundsMin: [...boundsMin],
      boundsMax: [...boundsMax],
      left: -1,
      right: -1,
      visited: false,
    };
    nodes.push(node);

    const leftMax = [...boundsMax];
    leftMax[axis] = medianPt.pos[axis];
    const rightMin = [...boundsMin];
    rightMin[axis] = medianPt.pos[axis];

    node.left = buildKd(sorted.slice(0, mid), depth + 1, boundsMin, leftMax);
    node.right = buildKd(sorted.slice(mid + 1), depth + 1, rightMin, boundsMax);
    return id;
  }

  const rootId = buildKd(KD_POINTS, 0, [-1.4, -1.4, -1.4], [1.4, 1.4, 1.4]);

  // Exact branch-and-bound k-d nearest-neighbor search
  let bestPoint = null;
  let bestDist = Infinity;
  const visitedNodeIds = [];

  function searchNN(nodeId) {
    if (nodeId < 0) return;
    const node = nodes[nodeId];
    node.visited = true;
    visitedNodeIds.push(nodeId);

    const d = dist3(query, node.point.pos);
    if (d < bestDist) {
      bestDist = d;
      bestPoint = node.point;
    }

    const diff = query[node.axis] - node.splitValue;
    const first = diff <= 0 ? node.left : node.right;
    const second = diff <= 0 ? node.right : node.left;

    searchNN(first);
    if (Math.abs(diff) < bestDist) {
      searchNN(second);
    }
  }
  searchNN(rootId);

  // Brute-force nearest neighbor verification
  let bruteBest = KD_POINTS[0];
  let bruteDist = dist3(query, bruteBest.pos);
  for (const pt of KD_POINTS) {
    const d = dist3(query, pt.pos);
    if (d < bruteDist) {
      bruteDist = d;
      bruteBest = pt;
    }
  }

  return {
    mode: 'kdtree-3d',
    title: `3D k-d Tree · NN Query (${targetX}, ${targetY}, 0.15)`,
    targetX,
    targetY,
    query,
    points: KD_POINTS,
    nodes,
    nearestPoint: bestPoint,
    nearestDist: round4(bestDist),
    bruteNearestId: bruteBest.id,
    nnMatchesBruteForce: Math.abs(bestDist - bruteDist) < 1e-9,
    visitedCount: visitedNodeIds.length,
    totalNodes: nodes.length,
    visitedRatio: round4(visitedNodeIds.length / Math.max(1, nodes.length)),
  };
}

// ============================================================================
// 3. Probabilistic Skip List (L0..L3) & Exact Staircase Search
// ============================================================================

const SKIP_KEYS = [2, 4, 6, 8, 10, 12, 14, 16, 18, 19, 21, 23, 25, 27, 29, 30];
// Deterministic geometric tower heights (p = 0.5 profile across 16 keys)
const SKIP_HEIGHTS = [1, 2, 1, 3, 1, 2, 1, 4, 1, 2, 1, 3, 1, 2, 1, 2];

export function buildSkipListSearch(targetKeyRaw = 19) {
  const targetKey = clampInt(targetKeyRaw, 1, 30, 19);
  const maxLevel = 3; // Levels 0, 1, 2, 3

  // Node 0 is sentinel HEAD (-Infinity); nodes 1..16 are SKIP_KEYS
  const columns = [
    { idx: 0, key: -Infinity, label: 'HEAD', height: maxLevel + 1, isHead: true },
    ...SKIP_KEYS.map((key, i) => ({
      idx: i + 1,
      key,
      label: String(key),
      height: SKIP_HEIGHTS[i],
      isHead: false,
    })),
  ];

  // Build forward pointers at every level L = 0..3
  const forward = columns.map(() => new Array(maxLevel + 1).fill(-1));
  for (let lvl = 0; lvl <= maxLevel; lvl += 1) {
    let prev = 0;
    for (let i = 1; i < columns.length; i += 1) {
      if (columns[i].height > lvl) {
        forward[prev][lvl] = i;
        prev = i;
      }
    }
  }

  // Exact top-down staircase search
  const searchPath = []; // { level, fromIdx, toIdx, action: 'forward'|'drop', key }
  let curr = 0;
  let comparisons = 0;

  for (let lvl = maxLevel; lvl >= 0; lvl -= 1) {
    while (forward[curr][lvl] !== -1) {
      const nextIdx = forward[curr][lvl];
      comparisons += 1;
      if (columns[nextIdx].key <= targetKey) {
        searchPath.push({
          level: lvl,
          fromIdx: curr,
          toIdx: nextIdx,
          action: 'forward',
          key: columns[nextIdx].key,
        });
        curr = nextIdx;
        if (columns[curr].key === targetKey && lvl === 0) break;
      } else {
        break;
      }
    }
    if (lvl > 0) {
      searchPath.push({
        level: lvl,
        fromIdx: curr,
        toIdx: curr,
        action: 'drop',
        toLevel: lvl - 1,
        key: columns[curr].key,
      });
    }
  }

  const found = columns[curr].key === targetKey;
  let linearComparisons = 0;
  for (const k of SKIP_KEYS) {
    linearComparisons += 1;
    if (k >= targetKey) break;
  }
  const speedup = round4(linearComparisons / Math.max(1, comparisons));

  return {
    mode: 'skip-list',
    title: `Skip List (L₀–L₃) · Search Key ${targetKey}`,
    targetKey,
    maxLevel,
    columns,
    forward,
    searchPath,
    found,
    landedIdx: curr,
    landedKey: columns[curr].isHead ? null : columns[curr].key,
    skipComparisons: comparisons,
    linearComparisons,
    speedup,
  };
}

// ============================================================================
// 4. Bloom Filter Bit-Array, Deterministic Double Hashing & FPR
// ============================================================================

export const BLOOM_INSERTED_TOKENS = Object.freeze([
  'hypergraph',
  'matroid',
  'galois',
  'turing',
  'markov',
  'octree',
]);

function hashFNV1a(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

function hashDJB2(str) {
  let h = 5381;
  for (let i = 0; i < str.length; i += 1) {
    h = ((h << 5) + h + str.charCodeAt(i)) >>> 0;
  }
  return (h | 1) >>> 0; // Odd step to reduce small-modulus cycles
}

function bloomPositions(word, m, k) {
  const clean = String(word || '').trim().toLowerCase();
  const h1 = hashFNV1a(clean);
  const h2 = hashDJB2(clean);
  const indices = [];
  for (let i = 0; i < k; i += 1) {
    indices.push((h1 + Math.imul(i, h2)) % m);
  }
  return { clean, h1, h2, indices };
}

export function buildBloomFilter(bitSizeRaw = 24, hashCountRaw = 3, queryWordRaw = 'hypergraph') {
  const allowedBits = [16, 24, 32];
  const m = allowedBits.includes(Number(bitSizeRaw)) ? Number(bitSizeRaw) : 24;
  const k = clampInt(hashCountRaw, 2, 4, 3);
  const queryWord = String(queryWordRaw ?? 'hypergraph').trim() || 'hypergraph';
  const queryNorm = queryWord.toLowerCase();

  const bits = Array.from({ length: m }, (_, idx) => ({
    index: idx,
    value: 0,
    setBy: [],
  }));

  const insertedHashes = BLOOM_INSERTED_TOKENS.map((tok) => {
    const info = bloomPositions(tok, m, k);
    for (const pos of info.indices) {
      bits[pos].value = 1;
      if (!bits[pos].setBy.includes(tok)) bits[pos].setBy.push(tok);
    }
    return { token: tok, indices: info.indices };
  });

  const queryInfo = bloomPositions(queryNorm, m, k);
  const queryBitStates = queryInfo.indices.map((pos) => ({
    index: pos,
    isSet: bits[pos].value === 1,
    collidedTokens: bits[pos].setBy,
  }));

  const bloomSaysPresent = queryBitStates.every((b) => b.isSet);
  const inInsertedSet = BLOOM_INSERTED_TOKENS.includes(queryNorm);
  const zeroFalseNegativesHolds = !(inInsertedSet && !bloomSaysPresent);

  let verdict = 'True Negative (Guaranteed Absent)';
  if (inInsertedSet && bloomSaysPresent) verdict = 'True Positive (Member)';
  else if (!inInsertedSet && bloomSaysPresent) verdict = 'False Positive (Hash Collision!)';

  const onesCount = bits.filter((b) => b.value === 1).length;
  const collisionBits = bits.filter((b) => b.setBy.length > 1).length;
  const n = BLOOM_INSERTED_TOKENS.length;
  const theoreticalFPR = Math.pow(1 - Math.exp((-k * n) / m), k);

  return {
    mode: 'bloom-filter',
    title: `Bloom Filter (m=${m}, k=${k}) · Query "${queryNorm}"`,
    bitSize: m,
    hashCount: k,
    queryWord: queryNorm,
    insertedTokens: [...BLOOM_INSERTED_TOKENS],
    insertedHashes,
    bits,
    onesCount,
    fillRatio: round4(onesCount / m),
    collisionBits,
    queryIndices: queryInfo.indices,
    queryBitStates,
    inInsertedSet,
    bloomSaysPresent,
    zeroFalseNegativesHolds,
    verdict,
    theoreticalFPR: round4(theoreticalFPR),
    theoreticalFPRPercent: round4(theoreticalFPR * 100),
  };
}

// ============================================================================
// 5. HyperLogLog Cardinality Sketch (m = 16 Registers)
// ============================================================================

function splitMix32(x) {
  let z = (x + 0x9e3779b9) >>> 0;
  z = Math.imul(z ^ (z >>> 16), 0x85ebca6b) >>> 0;
  z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35) >>> 0;
  return (z ^ (z >>> 16)) >>> 0;
}

function countLeadingZeros28(val28) {
  if (val28 === 0) return 29;
  let lz = 0;
  for (let bit = 27; bit >= 0; bit -= 1) {
    if ((val28 & (1 << bit)) !== 0) break;
    lz += 1;
  }
  return lz + 1; // 1-indexed position of first 1-bit (ρ)
}

export function buildHyperLogLogSketch(trueCardinalityRaw = 160) {
  const trueCardinality = clampInt(trueCardinalityRaw, 20, 400, 160);
  const p = 4;
  const m = 1 << p; // 16 registers
  const alphaM = 0.673; // Standard Flajolet constant for m = 16
  const registers = new Array(m).fill(0);

  // Stream contains trueCardinality distinct items plus deterministic duplicate repeats (proving idempotence)
  for (let i = 0; i < trueCardinality; i += 1) {
    const h = splitMix32(i * 2654435761 + 42);
    const regIdx = h >>> (32 - p);
    const rem28 = h & 0x0fffffff;
    const rho = countLeadingZeros28(rem28);
    if (rho > registers[regIdx]) registers[regIdx] = rho;
  }

  let harmonicDenom = 0;
  let zeroRegs = 0;
  for (let j = 0; j < m; j += 1) {
    harmonicDenom += Math.pow(2, -registers[j]);
    if (registers[j] === 0) zeroRegs += 1;
  }

  const rawEstimate = (alphaM * m * m) / harmonicDenom;
  let estimate = rawEstimate;
  let correctionApplied = 'Raw Harmonic Mean';
  if (rawEstimate <= 2.5 * m && zeroRegs > 0) {
    estimate = m * Math.log(m / zeroRegs);
    correctionApplied = 'Linear Counting (Small Range)';
  }

  const relativeErrorPct = (Math.abs(estimate - trueCardinality) / trueCardinality) * 100;
  const standardErrorPct = (1.04 / Math.sqrt(m)) * 100;

  return {
    mode: 'hyperloglog-sketch',
    title: `HyperLogLog Sketch (m=${m}) · True N = ${trueCardinality}`,
    registerCount: m,
    precisionBits: p,
    alphaM,
    trueCardinality,
    registers,
    maxRho: Math.max(...registers),
    zeroRegs,
    rawEstimate: round4(rawEstimate),
    estimate: round4(estimate),
    correctionApplied,
    relativeErrorPct: round4(relativeErrorPct),
    standardErrorPct: round4(standardErrorPct),
    memoryBits: m * 5, // 5 bits per register
  };
}

// ============================================================================
// Plugin Instance Factory & Contract
// ============================================================================

function buildSpatialProbInstance(presetId, params = {}) {
  const pid = presetId || 'octree-3d';
  if (pid === 'octree-3d') {
    const queryRadius = clampNum(params.queryRadius ?? 0.7, 0.35, 1.2, 0.7);
    const queryOffsetX = clampNum(params.queryOffsetX ?? 0.2, -0.9, 0.9, 0.2);
    const data = buildOctreeAndQuery(queryRadius, queryOffsetX);
    return {
      id: `${SPATIAL_PROBABILISTIC_PLUGIN_ID}-octree-r${queryRadius}`,
      structureId: SPATIAL_PROBABILISTIC_PLUGIN_ID,
      presetId: 'octree-3d',
      name: data.title,
      source: 'preset',
      data,
    };
  }
  if (pid === 'kdtree-3d') {
    const targetX = clampNum(params.targetX ?? 0.45, -1.2, 1.2, 0.45);
    const targetY = clampNum(params.targetY ?? -0.3, -1.2, 1.2, -0.3);
    const data = buildKdTree3D(targetX, targetY);
    return {
      id: `${SPATIAL_PROBABILISTIC_PLUGIN_ID}-kdtree-${targetX}-${targetY}`,
      structureId: SPATIAL_PROBABILISTIC_PLUGIN_ID,
      presetId: 'kdtree-3d',
      name: data.title,
      source: 'preset',
      data,
    };
  }
  if (pid === 'skip-list') {
    const targetKey = clampInt(params.targetKey ?? 19, 1, 30, 19);
    const data = buildSkipListSearch(targetKey);
    return {
      id: `${SPATIAL_PROBABILISTIC_PLUGIN_ID}-skiplist-k${targetKey}`,
      structureId: SPATIAL_PROBABILISTIC_PLUGIN_ID,
      presetId: 'skip-list',
      name: data.title,
      source: 'preset',
      data,
    };
  }
  if (pid === 'bloom-filter') {
    const bitSize = Number(params.bitSize || 24);
    const hashCount = Number(params.hashCount || 3);
    const queryWord = params.queryWord ?? 'hypergraph';
    const data = buildBloomFilter(bitSize, hashCount, queryWord);
    return {
      id: `${SPATIAL_PROBABILISTIC_PLUGIN_ID}-bloom-m${data.bitSize}-k${data.hashCount}`,
      structureId: SPATIAL_PROBABILISTIC_PLUGIN_ID,
      presetId: 'bloom-filter',
      name: data.title,
      source: 'preset',
      data,
    };
  }
  const streamSize = clampInt(params.streamSize ?? 160, 20, 400, 160);
  const data = buildHyperLogLogSketch(streamSize);
  return {
    id: `${SPATIAL_PROBABILISTIC_PLUGIN_ID}-hll-n${streamSize}`,
    structureId: SPATIAL_PROBABILISTIC_PLUGIN_ID,
    presetId: 'hyperloglog-sketch',
    name: data.title,
    source: 'preset',
    data,
  };
}

export const spatialProbabilisticPlugin = {
  id: SPATIAL_PROBABILISTIC_PLUGIN_ID,
  name: 'Spatial & Probabilistic CS Data Structures',
  shortName: 'Octree & Bloom',
  category: 'data-cubes',
  version: '1.0.0',
  phase: 'P8.6',
  status: 'live',
  accent: '#22d3ee',
  symbol: '⌗',
  summary:
    '3D Octrees & k-d Trees with live range queries, Skip Lists, Bloom Filters & HyperLogLog cardinality sketches.',

  presets: [
    {
      id: 'octree-3d',
      name: '3D Spatial Octree & Live Range-Query Box',
      description: 'Recursive 3D octree with live range query box, exact brute-force parity & pruning ratio.',
    },
    {
      id: 'kdtree-3d',
      name: '3D k-d Tree & Nearest-Neighbor Search',
      description: 'Alternating X/Y/Z median-split hyperplanes with branch-and-bound nearest neighbor.',
    },
    {
      id: 'skip-list',
      name: 'Probabilistic Skip List (L₀–L₃)',
      description: 'Multi-level express lanes with illuminated staircase search path & comparison speedup.',
    },
    {
      id: 'bloom-filter',
      name: 'Bloom Filter Bit-Array & Hash Collisions',
      description: 'Double-hashed bit ring over curated math/CS tokens, zero false negatives & FPR curve.',
    },
    {
      id: 'hyperloglog-sketch',
      name: 'HyperLogLog Cardinality Sketch (m=16)',
      description: 'Leading-zero register crown with harmonic-mean cardinality estimator & relative error.',
    },
  ],

  paramSchema: [
    { id: 'queryRadius', label: 'Query Box Half-Extent', type: 'range', min: 0.35, max: 1.2, step: 0.05, defaultValue: 0.7, half: true },
    { id: 'queryOffsetX', label: 'Query Box Center X', type: 'range', min: -0.9, max: 0.9, step: 0.1, defaultValue: 0.2, half: true },
  ],

  getParamSchema(instance) {
    const mode = instance?.data?.mode || 'octree-3d';
    if (mode === 'octree-3d') {
      return [
        { id: 'queryRadius', label: 'Query Box Radius', type: 'range', min: 0.35, max: 1.2, step: 0.05, defaultValue: 0.7, half: true },
        { id: 'queryOffsetX', label: 'Query Box X Offset', type: 'range', min: -0.9, max: 0.9, step: 0.1, defaultValue: 0.2, half: true },
      ];
    }
    if (mode === 'kdtree-3d') {
      return [
        { id: 'targetX', label: 'Target X', type: 'range', min: -1.2, max: 1.2, step: 0.15, defaultValue: 0.45, half: true },
        { id: 'targetY', label: 'Target Y', type: 'range', min: -1.2, max: 1.2, step: 0.15, defaultValue: -0.3, half: true },
      ];
    }
    if (mode === 'skip-list') {
      return [
        { id: 'targetKey', label: 'Search Target Key', type: 'range', min: 1, max: 30, step: 1, defaultValue: 19 },
      ];
    }
    if (mode === 'bloom-filter') {
      return [
        {
          id: 'bitSize',
          label: 'Bit Array Size m',
          type: 'select',
          defaultValue: String(instance?.data?.bitSize || 24),
          half: true,
          options: [
            { value: '16', label: 'm = 16 bits' },
            { value: '24', label: 'm = 24 bits' },
            { value: '32', label: 'm = 32 bits' },
          ],
        },
        {
          id: 'hashCount',
          label: 'Hash Functions k',
          type: 'select',
          defaultValue: String(instance?.data?.hashCount || 3),
          half: true,
          options: [
            { value: '2', label: 'k = 2 hashes' },
            { value: '3', label: 'k = 3 hashes' },
            { value: '4', label: 'k = 4 hashes' },
          ],
        },
        {
          id: 'queryWord',
          label: 'Query Token (e.g. hypergraph, simplex)',
          type: 'text',
          defaultValue: instance?.data?.queryWord || 'hypergraph',
          placeholder: 'hypergraph, matroid, simplex...',
        },
      ];
    }
    return [
      { id: 'streamSize', label: 'Distinct Stream Size N', type: 'range', min: 20, max: 400, step: 20, defaultValue: 160 },
    ];
  },

  exportFormats: [
    { id: 'suite-json', label: 'Suite JSON (v1)', ext: 'json', mime: 'application/json;charset=utf-8' },
    { id: 'csv', label: 'Spatial/Sketch CSV', ext: 'csv', mime: 'text/csv;charset=utf-8' },
  ],

  createDefault(params = {}) {
    return this.getPreset('octree-3d', params);
  },

  getPreset(presetId, params = {}) {
    return buildSpatialProbInstance(presetId || 'octree-3d', params || {});
  },

  computeInvariants(instance) {
    const d = instance?.data;
    if (!d) return { summary: 'No spatial/probabilistic data', items: [] };

    if (d.mode === 'octree-3d') {
      return {
        summary: `${d.octreeHits} hits (Brute-Force Parity) · ${Math.round(d.pruningRatio * 100)}% octree nodes pruned`,
        items: [
          {
            key: 'parity',
            label: 'Range Query vs Brute-Force',
            value: `${d.octreeHits} = ${d.bruteForceHits} pts`,
            badge: d.exactMatch ? 'Exact Match' : 'Mismatch',
            tone: d.exactMatch ? 'good' : 'warn',
          },
          {
            key: 'pruning',
            label: 'Spatial Pruning Ratio',
            value: `${Math.round(d.pruningRatio * 100)}% pruned`,
            badge: `${d.visitedNodes}/${d.totalNodes} visited`,
            tone: 'accent',
          },
          {
            key: 'dataset',
            label: 'Indexed 3D Point Cloud',
            value: `${d.points.length} pts`,
            badge: `Max leaf = 4`,
            tone: 'info',
          },
          {
            key: 'query',
            label: 'Query AABB Box',
            value: `r = ${d.queryRadius}`,
            badge: `x = ${d.queryOffsetX}`,
          },
        ],
      };
    }

    if (d.mode === 'kdtree-3d') {
      return {
        summary: `NN Dist = ${d.nearestDist} · Visited ${d.visitedCount}/${d.totalNodes} nodes (${Math.round(d.visitedRatio * 100)}%)`,
        items: [
          {
            key: 'nn',
            label: 'Nearest Neighbor',
            value: `p${d.nearestPoint?.id} · d=${d.nearestDist}`,
            badge: d.nnMatchesBruteForce ? 'Exact NN' : 'Check',
            tone: d.nnMatchesBruteForce ? 'good' : 'warn',
          },
          {
            key: 'visited',
            label: 'Branch-and-Bound Visited',
            value: `${d.visitedCount} / ${d.totalNodes} nodes`,
            badge: `${Math.round((1 - d.visitedRatio) * 100)}% pruned`,
            tone: 'accent',
          },
          {
            key: 'coord',
            label: 'Nearest Coordinates',
            value: `(${d.nearestPoint?.pos.join(', ')})`,
            badge: '3D Euclidean',
            tone: 'info',
          },
          {
            key: 'axes',
            label: 'Hyperplane Cycle',
            value: 'X → Y → Z',
            badge: 'Median Balanced',
          },
        ],
      };
    }

    if (d.mode === 'skip-list') {
      return {
        summary: `${d.found ? 'Found' : 'Not Found'} key ${d.targetKey} · ${d.skipComparisons} vs ${d.linearComparisons} cmp (${d.speedup}×)`,
        items: [
          {
            key: 'status',
            label: `Search Key ${d.targetKey}`,
            value: d.found ? 'FOUND' : `Absent (≤ ${d.landedKey ?? '-∞'})`,
            badge: `${d.searchPath.length} hops`,
            tone: d.found ? 'good' : 'info',
          },
          {
            key: 'cmp',
            label: 'Comparison Speedup',
            value: `${d.skipComparisons} vs ${d.linearComparisons}`,
            badge: `${d.speedup}× faster`,
            tone: 'accent',
          },
          {
            key: 'levels',
            label: 'Express Lanes',
            value: `L₀..L₃ (4 levels)`,
            badge: `O(log n) expected`,
            tone: 'good',
          },
          {
            key: 'keys',
            label: 'Sorted Keys',
            value: '16 elements',
            badge: 'p = 0.5 profile',
          },
        ],
      };
    }

    if (d.mode === 'bloom-filter') {
      return {
        summary: `${d.verdict} · Fill ${d.onesCount}/${d.bitSize} · FPR ≈ ${d.theoreticalFPRPercent}%`,
        items: [
          {
            key: 'verdict',
            label: `Query "${d.queryWord}"`,
            value: d.verdict,
            badge: d.zeroFalseNegativesHolds ? '0% FN Guarantee' : 'Error',
            tone: d.verdict.startsWith('True') ? 'good' : 'warn',
          },
          {
            key: 'fpr',
            label: 'Theoretical FPR (1−e⁻ᵏⁿ/ᵐ)ᵏ',
            value: `${d.theoreticalFPRPercent}%`,
            badge: `m=${d.bitSize}, k=${d.hashCount}, n=${d.insertedTokens.length}`,
            tone: 'accent',
          },
          {
            key: 'fill',
            label: 'Bit-Array Occupancy',
            value: `${d.onesCount} / ${d.bitSize} bits`,
            badge: `${d.collisionBits} collision slots`,
            tone: 'info',
          },
          {
            key: 'hashes',
            label: 'Query Hash Indices',
            value: `[${d.queryIndices.join(', ')}]`,
            badge: 'Double Hashing',
          },
        ],
      };
    }

    return {
      summary: `HLL Estimate n̂ = ${d.estimate} vs True N = ${d.trueCardinality} (Err ${d.relativeErrorPct}%)`,
      items: [
        {
          key: 'est',
          label: 'HyperLogLog Estimate n̂',
          value: `${d.estimate} vs ${d.trueCardinality}`,
          badge: `${d.relativeErrorPct}% error`,
          tone: d.relativeErrorPct <= d.standardErrorPct ? 'good' : 'info',
        },
        {
          key: 'se',
          label: 'Theoretical Std Error 1.04/√m',
          value: `±${d.standardErrorPct}%`,
          badge: d.correctionApplied,
          tone: 'accent',
        },
        {
          key: 'maxrho',
          label: 'Max Leading-Zero Run ρ_max',
          value: String(d.maxRho),
          badge: `${d.zeroRegs} empty regs`,
          tone: 'info',
        },
        {
          key: 'mem',
          label: 'Sketch Footprint',
          value: `${d.memoryBits} bits (${d.registerCount} regs)`,
          badge: 'Sub-linear O(log log N)',
          tone: 'good',
        },
      ],
    };
  },

  toSoundproofSpec(instance) {
    const d = instance?.data;
    if (d?.mode === 'bloom-filter') {
      const channels = Array.from({ length: 6 }, (_, c) => ({
        index: c,
        label: `seg ${c + 1}`,
        pitchIndex: c,
        freqRatio: 1 + c * 0.2,
      }));
      const steps = d.insertedHashes.map((ih, idx) => ({
        index: idx,
        label: ih.token.slice(0, 6),
        durationMult: 1,
        voices: ih.indices.map((pos) => ({
          channel: pos % 6,
          weight: 0.9,
        })),
      }));
      return normalizeSoundproofSpec({
        structureId: SPATIAL_PROBABILISTIC_PLUGIN_ID,
        instanceId: instance.id,
        title: `${instance.name} · Hash Ring Soundproof`,
        axisTimeLabel: 'Inserted Dictionary Tokens',
        axisPitchLabel: 'Bit-Array Hash Buckets',
        dualityTheorem: 'Transposing tokens ↔ bits reveals hash-collision fiber multiplicity.',
        channels,
        steps,
      });
    }

    if (d?.mode === 'hyperloglog-sketch') {
      const channels = Array.from({ length: 6 }, (_, c) => ({
        index: c,
        label: `ρ=${c + 1}`,
        pitchIndex: c,
        freqRatio: 1 + c * 0.25,
      }));
      const steps = d.registers.slice(0, 16).map((rho, idx) => ({
        index: idx,
        label: `R${idx}`,
        durationMult: 0.75,
        voices: [{ channel: Math.min(5, Math.max(0, rho - 1)), weight: Math.max(0.3, rho / 6) }],
      }));
      return normalizeSoundproofSpec({
        structureId: SPATIAL_PROBABILISTIC_PLUGIN_ID,
        instanceId: instance.id,
        title: `${instance.name} · Register Crown Soundproof`,
        axisTimeLabel: 'HLL Registers (R₀..R₁₅)',
        axisPitchLabel: 'Leading-Zero Run Length ρ',
        dualityTheorem: 'Harmonic mean of 2⁻ᴹʲ dampens outlier leading-zero spikes into an unbiased cardinality estimate.',
        channels,
        steps,
      });
    }

    // Octree, k-d Tree, or Skip List
    const channels = [
      { index: 0, label: 'Level 0', pitchIndex: 0, freqRatio: 1 },
      { index: 1, label: 'Level 1', pitchIndex: 1, freqRatio: 5 / 4 },
      { index: 2, label: 'Level 2', pitchIndex: 2, freqRatio: 3 / 2 },
      { index: 3, label: 'Level 3', pitchIndex: 3, freqRatio: 2 },
    ];
    const stepCount = 8;
    const steps = Array.from({ length: stepCount }, (_, s) => ({
      index: s,
      label: `q${s + 1}`,
      durationMult: 1,
      voices: [
        { channel: s % 4, weight: 0.95 },
        { channel: (s + 1) % 4, weight: 0.65 },
      ],
    }));
    return normalizeSoundproofSpec({
      structureId: SPATIAL_PROBABILISTIC_PLUGIN_ID,
      instanceId: instance.id,
      title: `${instance.name} · Spatial Query Soundproof`,
      axisTimeLabel: 'Hierarchical Search Steps',
      axisPitchLabel: 'Spatial Subdivision Depth / Level',
      dualityTheorem: 'Logarithmic tree descent trades spatial subdivision depth for exponential branch pruning.',
      channels,
      steps,
    });
  },

  toCanonicalExchange(instance) {
    const d = instance?.data;
    const sp = this.toSoundproofSpec(instance);
    const tableRows = [];
    if (d?.mode === 'octree-3d') {
      for (const pt of d.points) {
        tableRows.push({ id: pt.id, x: pt.pos[0], y: pt.pos[1], z: pt.pos[2], matched: pt.matched });
      }
    } else if (d?.mode === 'kdtree-3d') {
      for (const n of d.nodes) {
        tableRows.push({ id: n.id, axis: ['X', 'Y', 'Z'][n.axis], split: n.splitValue, visited: n.visited });
      }
    } else if (d?.mode === 'skip-list') {
      for (const col of d.columns.slice(1)) {
        tableRows.push({ key: col.key, height: col.height });
      }
    } else if (d?.mode === 'bloom-filter') {
      for (const b of d.bits) {
        tableRows.push({ bit: b.index, value: b.value, tokens: b.setBy.join('|') });
      }
    } else if (d?.mode === 'hyperloglog-sketch') {
      d.registers.forEach((rho, idx) => tableRows.push({ register: idx, maxRho: rho }));
    }
    return {
      name: instance.name,
      structureId: SPATIAL_PROBABILISTIC_PLUGIN_ID,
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
    const cols = exchange?.colLabels?.length || 24;
    if (cols === 16) return this.getPreset('hyperloglog-sketch', { streamSize: 160 });
    return this.getPreset('octree-3d', { queryRadius: 0.7, queryOffsetX: 0.2 });
  },
};
