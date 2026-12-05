/**
 * Shared Pure-JS Hypergraph Puzzle Constellation Manifest & Persistence Store
 * (Zero DOM / WebGL dependencies — 100% unit-testable in Node)
 *
 * Shared by:
 *  - `src/ui/HypergraphHUD.js` (interactive matrix/audio reconstruction puzzle)
 *  - `src/scenes/PuzzleHubScene.js` & `src/ui/PuzzleHubHUD.js` (3D constellation hub)
 *  - `src/scenes/GamesScene.js` & `src/ui/GamesHUD.js` (live progress readout)
 *  - `src/services/achievements.js` (Constellation Architect progression)
 */

import { getHypergraphById } from '../math/hypergraphs.js';
import { fitPCAEllipsoid } from '../math/hypergraphLayout3D.js';

export const PUZZLE_STORAGE_KEY = 'portfolio_hypergraph_puzzles_v1';

export const PUZZLE_TIERS = Object.freeze([
  {
    id: 'tier-foundations',
    shortLabel: 'Tier I · 0–1E',
    name: 'Tier I · Foundations',
    subtitle: 'Empty & Singleton primitives',
    colorHex: 0x38bdf8,
    accent: '#38bdf8',
    members: ['e0-empty', 'e1-singleton'],
  },
  {
    id: 'tier-binary',
    shortLabel: 'Tier II · 2E',
    name: 'Tier II · Binary Relations',
    subtitle: 'Disjoint, Overlapping & Subsetting pairs',
    colorHex: 0x22d3ee,
    accent: '#22d3ee',
    members: ['e2-disjoint', 'e2-overlapping', 'e2-subsetting'],
  },
  {
    id: 'tier-structures',
    shortLabel: 'Tier III · 3E',
    name: 'Tier III · 3-Edge Structures',
    subtitle: 'Wrapped pairs, nested chains, stars & paths',
    colorHex: 0x34d399,
    accent: '#34d399',
    members: ['e3-01', 'e3-02', 'e3-10', 'e3-18'],
  },
  {
    id: 'tier-extremal',
    shortLabel: 'Tier IV · Extremal',
    name: 'Tier IV · Extremal & Venn Mastery',
    subtitle: 'Non-Helly hollow cores & Complete 3-Venn',
    colorHex: 0xf43f5e,
    accent: '#f43f5e',
    members: ['e3-03', 'e3-27', 'e3-29'],
  },
]);

export const PUZZLE_STAGES = Object.freeze([
  // Tier I — Foundations (0E–1E)
  {
    id: 'e0-empty',
    stageNumber: 1,
    tierId: 'tier-foundations',
    shortTitle: 'Empty (∅)',
    family: 'Zero-Edge Primitive',
    difficulty: 1,
    hint: 'Zero hyperedges and zero vertices — verify the null base case.',
    position: [-4.35, -0.55, 0.25],
    accent: '#38bdf8',
  },
  {
    id: 'e1-singleton',
    stageNumber: 2,
    tierId: 'tier-foundations',
    shortTitle: 'Singleton',
    family: 'Unit Hyperedge',
    difficulty: 1,
    hint: 'One hyperedge containing a single vertex: a 1×1 pulse.',
    position: [-3.25, 0.72, -0.25],
    accent: '#38bdf8',
  },

  // Tier II — Binary Relations (2E)
  {
    id: 'e2-disjoint',
    stageNumber: 3,
    tierId: 'tier-binary',
    shortTitle: 'Disjoint Pair',
    family: 'Disjoint (D)',
    difficulty: 2,
    hint: 'Two hyperedges sharing zero vertices — distinct pitches across rows.',
    position: [-1.75, -1.05, 0.55],
    accent: '#22d3ee',
  },
  {
    id: 'e2-overlapping',
    stageNumber: 4,
    tierId: 'tier-binary',
    shortTitle: 'Overlapping Pair',
    family: 'Overlapping (O)',
    difficulty: 2,
    hint: 'Two hyperedges sharing a central bridge vertex while each keeps a unique outer vertex.',
    position: [-1.25, 0.28, -0.35],
    accent: '#22d3ee',
  },
  {
    id: 'e2-subsetting',
    stageNumber: 5,
    tierId: 'tier-binary',
    shortTitle: 'Subsetting Pair',
    family: 'Subsetting (S)',
    difficulty: 2,
    hint: 'One hyperedge sits strictly inside another (non-Sperner containment).',
    position: [-0.88, 1.55, 0.35],
    accent: '#22d3ee',
  },

  // Tier III — 3-Edge Structures (3E · 2V–4V)
  {
    id: 'e3-01',
    stageNumber: 6,
    tierId: 'tier-structures',
    shortTitle: 'Wrapped Disjoint',
    family: '3E · 2V Cover',
    difficulty: 3,
    hint: 'Two disjoint singletons enclosed together by a 3rd spanning hyperedge.',
    position: [0.82, -1.25, -0.35],
    accent: '#34d399',
  },
  {
    id: 'e3-02',
    stageNumber: 7,
    tierId: 'tier-structures',
    shortTitle: 'Nested 3-Chain',
    family: 'Self-Dual Chain',
    difficulty: 3,
    hint: 'Strictly nested tower of cardinalities 1 ⊂ 2 ⊂ 3 — self-dual under transpose.',
    position: [1.25, 0.08, 0.62],
    accent: '#34d399',
  },
  {
    id: 'e3-10',
    stageNumber: 8,
    tierId: 'tier-structures',
    shortTitle: '3-Star Sunflower',
    family: 'Helly · Sperner · Linear',
    difficulty: 3,
    hint: 'All three petals share one common core vertex plus one private petal vertex each.',
    position: [1.72, 1.42, -0.22],
    accent: '#34d399',
  },
  {
    id: 'e3-18',
    stageNumber: 9,
    tierId: 'tier-structures',
    shortTitle: 'Linear 3-Path',
    family: 'Connected Linear Path',
    difficulty: 4,
    hint: 'Three 2-vertex edges chained end-to-end across 4 vertices with zero triple overlap.',
    position: [2.35, -0.35, -0.78],
    accent: '#34d399',
  },

  // Tier IV — Extremal & Venn Mastery (3E · Hollow & Complete)
  {
    id: 'e3-03',
    stageNumber: 10,
    tierId: 'tier-extremal',
    shortTitle: 'Non-Helly Triangle',
    family: 'Non-Helly · Self-Dual',
    difficulty: 4,
    hint: 'Every pair of edges overlaps, yet no single vertex belongs to all three (hollow core).',
    position: [3.55, -0.95, 0.45],
    accent: '#f43f5e',
  },
  {
    id: 'e3-27',
    stageNumber: 11,
    tierId: 'tier-extremal',
    shortTitle: '3-Venn Hollow Core',
    family: 'Non-Helly · 6V Crown',
    difficulty: 5,
    hint: 'Three exclusive outer vertices plus three pairwise bridges — still missing the center!',
    position: [3.92, 0.48, -0.32],
    accent: '#fb7185',
  },
  {
    id: 'e3-29',
    stageNumber: 12,
    tierId: 'tier-extremal',
    shortTitle: 'Complete 3-Venn',
    family: 'All 7 Venn Regions',
    difficulty: 5,
    hint: 'All 7 non-empty Boolean intersections populated across 3 hyperedges (|Aut(H)| = 6).',
    position: [4.48, 1.68, 0.38],
    accent: '#fbbf24',
  },
]);

export const PUZZLE_LADDER_IDS = Object.freeze(PUZZLE_STAGES.map((s) => s.id));

const STAGE_BY_ID = new Map(PUZZLE_STAGES.map((s) => [s.id, s]));
const STAGE_INDEX_BY_ID = new Map(PUZZLE_STAGES.map((s, idx) => [s.id, idx]));
const TIER_BY_ID = new Map(PUZZLE_TIERS.map((t) => [t.id, t]));

export function getPuzzleStageById(id) {
  if (!id) return null;
  return STAGE_BY_ID.get(String(id)) || null;
}

export function getPuzzleStageIndex(id) {
  if (!id) return -1;
  const idx = STAGE_INDEX_BY_ID.get(String(id));
  return idx === undefined ? -1 : idx;
}

export function getPuzzleTierById(tierId) {
  if (!tierId) return null;
  return TIER_BY_ID.get(String(tierId)) || null;
}

export function normalizePuzzleTierFilter(tierId) {
  const clean = String(tierId || '').trim().toLowerCase();
  if (TIER_BY_ID.has(clean)) return clean;
  return 'all';
}

export function getEnrichedPuzzleStages() {
  return PUZZLE_STAGES.map((stage) => {
    const hg = getHypergraphById(stage.id);
    const tier = TIER_BY_ID.get(stage.tierId) || PUZZLE_TIERS[0];
    return {
      ...stage,
      tierName: tier.name,
      tierShortLabel: tier.shortLabel,
      hypergraph: hg,
      numEdges: hg?.numEdges ?? 0,
      numVertices: hg?.numVertices ?? 0,
      word: hg?.word ?? '∅',
      name: hg?.name ?? stage.shortTitle,
    };
  });
}

/**
 * Computes PCA-oriented 3D ellipsoid envelopes for all 4 puzzle complexity tiers.
 */
export function computePuzzleTierEnvelopes(padding = 0.72) {
  return PUZZLE_TIERS.map((tier, idx) => {
    const pts = tier.members
      .map((id) => STAGE_BY_ID.get(id)?.position)
      .filter((p) => Array.isArray(p) && p.length === 3);
    const shape = fitPCAEllipsoid(pts, idx, padding);
    return {
      ...tier,
      shape: {
        ...shape,
        colorHex: tier.colorHex,
      },
    };
  });
}

// =========================================================================
// Persistent Solved-State Store (safe in both browser & Node unit tests)
// =========================================================================

function hasBrowserStorage() {
  try {
    return typeof window !== 'undefined' && Boolean(window.localStorage);
  } catch {
    return false;
  }
}

function defaultState() {
  return {
    solvedIds: [],
    strictSolvedIds: [],
    lastStageId: null,
  };
}

function loadPersistedState() {
  if (!hasBrowserStorage()) return defaultState();
  try {
    const raw = window.localStorage.getItem(PUZZLE_STORAGE_KEY);
    if (!raw) return defaultState();
    const parsed = JSON.parse(raw);
    const solvedIds = Array.isArray(parsed?.solvedIds)
      ? parsed.solvedIds.filter((id) => STAGE_BY_ID.has(id))
      : [];
    const strictSolvedIds = Array.isArray(parsed?.strictSolvedIds)
      ? parsed.strictSolvedIds.filter((id) => STAGE_BY_ID.has(id))
      : [];
    const lastStageId = STAGE_BY_ID.has(parsed?.lastStageId) ? parsed.lastStageId : null;
    return {
      solvedIds: Array.from(new Set([...solvedIds, ...strictSolvedIds])),
      strictSolvedIds: Array.from(new Set(strictSolvedIds)),
      lastStageId,
    };
  } catch {
    return defaultState();
  }
}

function persistState(state) {
  if (!hasBrowserStorage()) return;
  try {
    window.localStorage.setItem(PUZZLE_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore private-mode / quota errors
  }
}

class PuzzleProgressStore {
  constructor() {
    this._state = loadPersistedState();
    this._listeners = new Set();
  }

  subscribe(fn) {
    if (typeof fn !== 'function') return () => {};
    this._listeners.add(fn);
    return () => this._listeners.delete(fn);
  }

  _notify() {
    const snap = this.getSnapshot();
    for (const fn of this._listeners) {
      try {
        fn(snap);
      } catch {
        // Ignore subscriber UI errors
      }
    }
  }

  markSolved(stageId, { strict = false } = {}) {
    if (!STAGE_BY_ID.has(stageId)) return false;
    let changed = false;
    if (!this._state.solvedIds.includes(stageId)) {
      this._state.solvedIds.push(stageId);
      changed = true;
    }
    if (strict && !this._state.strictSolvedIds.includes(stageId)) {
      this._state.strictSolvedIds.push(stageId);
      changed = true;
    }
    if (this._state.lastStageId !== stageId) {
      this._state.lastStageId = stageId;
      changed = true;
    }
    if (changed) {
      persistState(this._state);
      this._notify();
    }
    return changed;
  }

  setLastStage(stageId) {
    if (!STAGE_BY_ID.has(stageId)) return;
    if (this._state.lastStageId === stageId) return;
    this._state.lastStageId = stageId;
    persistState(this._state);
    this._notify();
  }

  isSolved(stageId) {
    return this._state.solvedIds.includes(stageId);
  }

  isStrictSolved(stageId) {
    return this._state.strictSolvedIds.includes(stageId);
  }

  getNextUnsolvedStage() {
    for (const stage of PUZZLE_STAGES) {
      if (!this._state.solvedIds.includes(stage.id)) return stage;
    }
    return PUZZLE_STAGES[PUZZLE_STAGES.length - 1];
  }

  getSnapshot() {
    const solvedSet = new Set(this._state.solvedIds);
    const strictSet = new Set(this._state.strictSolvedIds);
    const total = PUZZLE_STAGES.length;
    const solvedCount = solvedSet.size;
    const strictCount = strictSet.size;
    const nextUnsolved = this.getNextUnsolvedStage();

    return {
      solvedIds: [...this._state.solvedIds],
      strictSolvedIds: [...this._state.strictSolvedIds],
      solvedSet,
      strictSet,
      solvedCount,
      strictCount,
      total,
      percent: Math.round((solvedCount / Math.max(total, 1)) * 100),
      lastStageId: this._state.lastStageId,
      nextUnsolvedId: nextUnsolved?.id || PUZZLE_STAGES[0].id,
    };
  }

  reset() {
    this._state = defaultState();
    persistState(this._state);
    this._notify();
  }
}

export const puzzleProgress = new PuzzleProgressStore();

export function subscribePuzzleProgress(fn) {
  return puzzleProgress.subscribe(fn);
}

export function markPuzzleSolved(stageId, options = {}) {
  return puzzleProgress.markSolved(stageId, options);
}

export function isPuzzleSolved(stageId) {
  return puzzleProgress.isSolved(stageId);
}

export function isPuzzleStrictSolved(stageId) {
  return puzzleProgress.isStrictSolved(stageId);
}

export function getPuzzleProgressSnapshot() {
  return puzzleProgress.getSnapshot();
}

export function resetPuzzleProgress() {
  return puzzleProgress.reset();
}
