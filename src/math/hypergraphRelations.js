/**
 * Combinatorial Hypergraph Relation & Subhypergraph Kinship Engine
 *
 * Computes exact, non-intrusive structural relationships across T_0 hypergraphs:
 *  1. Exact ±1 and ±2 Vertex Deletion Kinship (edge-preserving Venn-region Hasse poset)
 *  2. Exact 2-ary (Binary) Directed Pairwise Relation Graph Isomorphism Class (D / O / S< / S>)
 *  3. Exact 3-ary (Tertiary / Higher-Order) Intersection Nerve Complex Signature N(H)
 *  4. Private-Stripped Overlap Core equivalence (differs only by degree-1 private vertices)
 *  5. Dual-Pair (H ↔ H*) & Self-Dual (H ≅ H*) Symmetry Mapping
 */

import {
  HYPERGRAPH_CATALOG,
  canonicalSignature,
  findCatalogBySignature,
} from './hypergraphs.js';

export const OVERLAY_MODES = [
  {
    id: 'off',
    label: 'Off',
    shortLabel: 'Off',
    description: 'Clean 3D Cartesian grid with no overlay geometry.',
  },
  {
    id: 'kinship',
    label: '±1 Vertex',
    shortLabel: '±1 V',
    description: 'Directed Hasse arcs linking hypergraphs differing by 1 (or 2) Venn-region vertices.',
  },
  {
    id: 'binary',
    label: '2-ary Profile',
    shortLabel: '2-ary',
    description: 'Links hypergraphs sharing the exact canonical directed pairwise relation graph (D/O/S).',
  },
  {
    id: 'tertiary',
    label: '3-ary Nerve',
    shortLabel: '3-ary',
    description: 'Links hypergraphs sharing the exact 3-way intersection & nerve complex topology N(H).',
  },
  {
    id: 'duals',
    label: 'Duals H↔H*',
    shortLabel: 'H↔H*',
    description: 'Links transpose dual pairs (H ↔ H*) and crowns self-dual fixed points.',
  },
];

const PERMS_BY_M = {
  0: [[]],
  1: [[0]],
  2: [
    [0, 1],
    [1, 0],
  ],
  3: [
    [0, 1, 2],
    [0, 2, 1],
    [1, 0, 2],
    [1, 2, 0],
    [2, 0, 1],
    [2, 1, 0],
  ],
};

// High-contrast, distinct palette for equivalence rings & ribbons
const GROUP_PALETTE = [
  { css: '#38bdf8', hex: 0x38bdf8 }, // sky
  { css: '#f472b6', hex: 0xf472b6 }, // pink
  { css: '#fbbf24', hex: 0xfbbf24 }, // amber
  { css: '#34d399', hex: 0x34d399 }, // emerald
  { css: '#c084fc', hex: 0xc084fc }, // violet
  { css: '#fb923c', hex: 0xfb923c }, // orange
  { css: '#22d3ee', hex: 0x22d3ee }, // cyan
  { css: '#ff2a5f', hex: 0xff2a5f }, // crimson
  { css: '#a3e635', hex: 0xa3e635 }, // lime
  { css: '#818cf8', hex: 0x818cf8 }, // indigo
  { css: '#facc15', hex: 0xfacc15 }, // yellow
  { css: '#2dd4bf', hex: 0x2dd4bf }, // teal
  { css: '#e879f9', hex: 0xe879f9 }, // fuchsia
  { css: '#94a3b8', hex: 0x94a3b8 }, // slate
];

function getPairRelationCode(rowA, rowB) {
  let aOnly = false;
  let bOnly = false;
  let both = false;
  for (let c = 0; c < rowA.length; c += 1) {
    const a = rowA[c] === 1;
    const b = rowB[c] === 1;
    if (a && b) both = true;
    else if (a) aOnly = true;
    else if (b) bOnly = true;
  }
  if (!both) return 'D';
  if (!aOnly && bOnly) return '<'; // A strict subset of B
  if (aOnly && !bOnly) return '>'; // B strict subset of A
  return 'O'; // proper overlap
}

function classifyBinaryLabel(m, counts, canonMatrixStr) {
  if (m === 0) {
    return {
      shortLabel: '0E · Empty',
      label: '0-Edge · Empty (No Pairs)',
      description: 'No hyperedges or pairwise relations.',
    };
  }
  if (m === 1) {
    return {
      shortLabel: '1E · Single',
      label: '1-Edge · Singleton (No Pairs)',
      description: 'Single hyperedge; vacuous pairwise relation graph.',
    };
  }
  if (m === 2) {
    if (counts.D === 1) {
      return {
        shortLabel: '2E · (D)',
        label: '2-Edge · Disjoint Pair (D)',
        description: 'Two mutually disjoint hyperedges.',
      };
    }
    if (counts.O === 1) {
      return {
        shortLabel: '2E · (O)',
        label: '2-Edge · Overlapping Pair (O)',
        description: 'Two properly overlapping hyperedges.',
      };
    }
    return {
      shortLabel: '2E · (S)',
      label: '2-Edge · Nested Pair (e₁ ⊂ e₂)',
      description: 'Strict containment between two hyperedges.',
    };
  }

  // m === 3: exact directed relation graph isomorphism labels
  const multiset = `${'D'.repeat(counts.D)}${'O'.repeat(counts.O)}${'S'.repeat(counts.S)}`;
  if (multiset === 'DDD') {
    return {
      shortLabel: '3E · (D,D,D)',
      label: '3-Edge · All Disjoint (D,D,D)',
      description: 'All 3 hyperedge pairs are mutually disjoint.',
    };
  }
  if (multiset === 'OOO') {
    return {
      shortLabel: '3E · (O,O,O)',
      label: '3-Edge · All Overlapping (O,O,O)',
      description: 'Every pair of hyperedges properly overlaps.',
    };
  }
  if (multiset === 'SSS') {
    return {
      shortLabel: '3E · (S,S,S) Chain',
      label: '3-Edge · Nested 3-Chain (e₁ ⊂ e₂ ⊂ e₃)',
      description: 'Total containment chain across all 3 hyperedges.',
    };
  }
  if (multiset === 'DDO') {
    return {
      shortLabel: '3E · (D,D,O)',
      label: '3-Edge · 1 Overlap + Isolated (D,D,O)',
      description: 'One overlapping pair plus a third disjoint hyperedge.',
    };
  }
  if (multiset === 'DOO') {
    return {
      shortLabel: '3E · (D,O,O)',
      label: '3-Edge · Overlap 2-Path (D,O,O)',
      description: 'Two overlapping pairs bridged by a middle edge; outer pair disjoint.',
    };
  }
  if (multiset === 'DDS') {
    return {
      shortLabel: '3E · (D,D,S)',
      label: '3-Edge · Nested Pair + Isolated (D,D,S)',
      description: 'One strict subset pair plus an isolated disjoint hyperedge.',
    };
  }
  if (multiset === 'DSS') {
    return {
      shortLabel: '3E · (D,S,S) Twins',
      label: '3-Edge · Disjoint Twins Inside Outer (e₁,e₂ ⊂ e₃)',
      description: 'Two disjoint inner hyperedges both contained inside an outer hyperedge.',
    };
  }
  if (multiset === 'OOS') {
    return {
      shortLabel: '3E · (O,O,S)',
      label: '3-Edge · Subset + 2 Overlaps (O,O,S)',
      description: 'One strict containment pair, both properly overlapping the third edge.',
    };
  }
  if (multiset === 'DOS') {
    return {
      shortLabel: '3E · (D,O,S)',
      label: '3-Edge · Mixed D+O+S Triad',
      description: 'One nested pair (e₁⊂e₂) with e₃ disjoint from e₁ and overlapping e₂.',
    };
  }
  if (multiset === 'OSS') {
    // Distinguish the two non-isomorphic directed (O,S,S) orientations:
    //  1) Two overlapping edges inside one outer container (out-degrees of '<' are [1,1,0])
    //  2) One common inner core inside two overlapping edges (out-degrees of '<' are [2,0,0])
    // Check max count of '<' in any single row of canonMatrixStr (rows separated by '/')
    const rows = canonMatrixStr.split('/');
    const maxSubsetOf = Math.max(
      ...rows.map((r) => (r.match(/</g) || []).length)
    );
    if (maxSubsetOf === 2) {
      return {
        shortLabel: '3E · (O,S,S) Core',
        label: '3-Edge · Common Core Inside 2 Overlaps (e₁ ⊂ e₂,e₃)',
        description: 'One inner hyperedge contained inside both of two overlapping edges.',
      };
    }
    return {
      shortLabel: '3E · (O,S,S) Outer',
      label: '3-Edge · 2 Overlaps Inside Outer (e₁,e₂ ⊂ e₃)',
      description: 'Two overlapping hyperedges both contained inside a common outer container.',
    };
  }

  return {
    shortLabel: `${m}E · (${multiset})`,
    label: `${m}-Edge · Relation Profile (${multiset})`,
    description: 'Exact directed pairwise hyperedge relation graph.',
  };
}

/**
 * Computes exact canonical 2-ary (binary) directed pairwise relation graph class.
 */
export function computeBinaryRelationProfile(hg) {
  const m = hg.numEdges;
  const mat = hg.matrix || [];
  const rel = Array.from({ length: m }, (_, i) =>
    Array.from({ length: m }, (_, j) => (i === j ? '.' : getPairRelationCode(mat[i], mat[j])))
  );

  const counts = { D: 0, O: 0, S: 0 };
  for (let i = 0; i < m; i += 1) {
    for (let j = i + 1; j < m; j += 1) {
      const code = rel[i][j];
      if (code === 'D') counts.D += 1;
      else if (code === 'O') counts.O += 1;
      else counts.S += 1;
    }
  }

  const perms = PERMS_BY_M[m] || [Array.from({ length: m }, (_, i) => i)];
  let best = null;
  for (const p of perms) {
    const str = p
      .map((ri) => p.map((rj) => rel[ri][rj]).join(''))
      .join('/');
    if (best === null || str < best) best = str;
  }

  const key = `bin:${m}:${best}`;
  const info = classifyBinaryLabel(m, counts, best);
  return {
    key,
    numEdges: m,
    counts,
    canonMatrixStr: best,
    ...info,
  };
}

/**
 * Computes exact canonical 3-ary (higher-order) Nerve Complex N(H) intersection profile.
 * Separates Filled 3-Core (Δ², Helly) vs Hollow 3-Cycle (∂Δ², Non-Helly), 2-Path, etc.
 */
export function computeTertiaryNerveProfile(hg) {
  const m = hg.numEdges;
  const mat = hg.matrix || [];
  const numV = hg.numVertices;

  let meetingPairs = 0;
  for (let i = 0; i < m; i += 1) {
    for (let j = i + 1; j < m; j += 1) {
      let meets = false;
      for (let c = 0; c < numV; c += 1) {
        if (mat[i][c] && mat[j][c]) {
          meets = true;
          break;
        }
      }
      if (meets) meetingPairs += 1;
    }
  }

  let hasTripleCore = false;
  if (m === 3) {
    for (let c = 0; c < numV; c += 1) {
      if (mat[0][c] && mat[1][c] && mat[2][c]) {
        hasTripleCore = true;
        break;
      }
    }
  }

  if (m === 0) {
    return {
      key: 'nerve:0:empty',
      shortLabel: 'Nerve: ∅',
      label: '0-Edge · Empty Nerve (∅)',
      description: 'Empty simplicial nerve.',
      hasTripleCore: false,
      meetingPairs: 0,
    };
  }
  if (m === 1) {
    return {
      key: 'nerve:1:pt',
      shortLabel: 'Nerve: Δ⁰',
      label: '1-Edge · Single Vertex Nerve (Δ⁰)',
      description: 'Single hyperedge 0-simplex.',
      hasTripleCore: false,
      meetingPairs: 0,
    };
  }
  if (m === 2) {
    if (meetingPairs === 1) {
      return {
        key: 'nerve:2:k2',
        shortLabel: 'Nerve: Δ¹ (Meet)',
        label: '2-Edge · Intersecting Nerve (Δ¹)',
        description: 'Both hyperedges intersect (e₁ ∩ e₂ ≠ ∅).',
        hasTripleCore: false,
        meetingPairs: 1,
      };
    }
    return {
      key: 'nerve:2:2k1',
      shortLabel: 'Nerve: 2·Δ⁰',
      label: '2-Edge · Disjoint Nerve (2·Δ⁰)',
      description: 'Two disconnected 0-simplices (e₁ ∩ e₂ = ∅).',
      hasTripleCore: false,
      meetingPairs: 0,
    };
  }

  // m >= 4 higher-order Nerve Complex N(H) classification (e.g. bounded n = 4 slices)
  if (m >= 4) {
    let tripleCount = 0;
    for (let i = 0; i < m; i += 1) {
      for (let j = i + 1; j < m; j += 1) {
        for (let k = j + 1; k < m; k += 1) {
          for (let c = 0; c < numV; c += 1) {
            if (mat[i][c] && mat[j][c] && mat[k][c]) {
              tripleCount += 1;
              break;
            }
          }
        }
      }
    }
    const isHelly = hg.properties?.isHelly !== false;
    return {
      key: `nerve:${m}:${meetingPairs}:${tripleCount}:${isHelly ? 'H' : 'NH'}`,
      shortLabel: `${m}E · ${isHelly ? 'Helly' : 'Non-Helly'} (${tripleCount} Δ²)`,
      label: `${m}-Edge Nerve (${meetingPairs} pairs · ${tripleCount} filled 3-cores)`,
      description: isHelly
        ? 'Pairwise-intersecting subfamilies have non-empty common cores.'
        : 'Contains a pairwise-intersecting subfamily with empty total intersection.',
      hasTripleCore: tripleCount > 0,
      meetingPairs,
    };
  }

  // m === 3 exact Nerve Complex N(H) classification
  if (meetingPairs === 3 && hasTripleCore) {
    return {
      key: 'nerve:3:delta2',
      shortLabel: '3-Core (Δ² Helly)',
      label: '3-Edge · Filled 3-Core (Δ² Simplex)',
      description: 'All 3 edges intersect in a common triple core (e₁ ∩ e₂ ∩ e₃ ≠ ∅).',
      hasTripleCore: true,
      meetingPairs: 3,
    };
  }
  if (meetingPairs === 3 && !hasTripleCore) {
    return {
      key: 'nerve:3:hollow-cycle',
      shortLabel: 'Hollow 3-Cycle (Non-Helly)',
      label: '3-Edge · Hollow 3-Cycle (∂Δ² Non-Helly)',
      description: 'Every pair meets, yet the 3-way intersection e₁ ∩ e₂ ∩ e₃ is empty!',
      hasTripleCore: false,
      meetingPairs: 3,
    };
  }
  if (meetingPairs === 2) {
    return {
      key: 'nerve:3:path',
      shortLabel: 'Nerve: 2-Path (P₃)',
      label: '3-Edge · Intersecting 2-Path (P₃)',
      description: 'Two pairwise intersections bridged by a middle edge; no 3-way core.',
      hasTripleCore: false,
      meetingPairs: 2,
    };
  }
  if (meetingPairs === 1) {
    return {
      key: 'nerve:3:k2-k1',
      shortLabel: 'Nerve: K₂ + K₁',
      label: '3-Edge · Single Pair + Isolated (K₂ + K₁)',
      description: 'One intersecting pair and one isolated hyperedge.',
      hasTripleCore: false,
      meetingPairs: 1,
    };
  }
  return {
    key: 'nerve:3:3k1',
    shortLabel: 'Nerve: 3·Δ⁰',
    label: '3-Edge · 3 Disjoint Simplices (3·Δ⁰)',
    description: 'No pairwise or 3-way intersections.',
    hasTripleCore: false,
    meetingPairs: 0,
  };
}

/**
 * Strips all degree-1 (private) columns and canonicalizes the remaining overlap skeleton.
 * Two hypergraphs with the same numEdges and same overlapCoreSig are literally identical
 * up to adding/removing private (degree-1) vertices!
 */
function computeOverlapCoreSignature(hg) {
  const m = hg.numEdges;
  const mat = hg.matrix || [];
  if (m === 0) return 'core:0:empty';
  const numV = hg.numVertices;
  const keepCols = [];
  for (let c = 0; c < numV; c += 1) {
    let deg = 0;
    for (let r = 0; r < m; r += 1) {
      if (mat[r][c]) deg += 1;
    }
    if (deg >= 2) keepCols.push(c);
  }
  if (keepCols.length === 0) {
    return `core:${m}:none`;
  }
  const sub = mat.map((row) => keepCols.map((c) => row[c]));
  return `core:${m}:${canonicalSignature(sub).signature}`;
}

function classifyColumnRegion(matrix, colIdx) {
  const rows = [];
  for (let r = 0; r < matrix.length; r += 1) {
    if (matrix[r][colIdx]) rows.push(r + 1);
  }
  const deg = rows.length;
  if (deg === 1) {
    return {
      degree: 1,
      kind: 'private',
      short: `private v ∈ e${rows[0]}`,
      label: `private region (deg 1, only in e${rows[0]})`,
    };
  }
  if (deg === 2) {
    return {
      degree: 2,
      kind: 'pairwise',
      short: `2-way e${rows[0]}∩e${rows[1]}`,
      label: `2-edge overlap (deg 2, e${rows[0]}∩e${rows[1]})`,
    };
  }
  if (deg === 3) {
    return {
      degree: 3,
      kind: 'triple',
      short: 'triple core e₁∩e₂∩e₃',
      label: 'triple core (deg 3, e₁∩e₂∩e₃)',
    };
  }
  return {
    degree: deg,
    kind: 'higher',
    short: `deg-${deg} core`,
    label: `degree-${deg} Venn atom`,
  };
}

/**
 * Tests whether removing `dropCols` from `matrix` preserves all |E| hyperedges as
 * non-empty, pairwise-distinct sets (strict edge-preserving T_0 vertex deletion).
 */
function deleteColumnsEdgePreserving(matrix, dropColSet) {
  const m = matrix.length;
  if (m === 0) return null;
  const numV = matrix[0].length;
  const keepCols = [];
  for (let c = 0; c < numV; c += 1) {
    if (!dropColSet.has(c)) keepCols.push(c);
  }
  if (keepCols.length === 0) return null;

  const sub = [];
  const rowSet = new Set();
  for (let r = 0; r < m; r += 1) {
    let anyOne = false;
    let bits = '';
    const row = new Array(keepCols.length);
    for (let k = 0; k < keepCols.length; k += 1) {
      const v = matrix[r][keepCols[k]];
      row[k] = v;
      if (v) anyOne = true;
      bits += v ? '1' : '0';
    }
    if (!anyOne) return null; // an edge vanished
    if (rowSet.has(bits)) return null; // two edges merged (multi-edge collapse)
    rowSet.add(bits);
    sub.push(row);
  }
  return sub;
}

function buildCatalogRelationIndex() {
  const byId = new Map();
  const binaryColorMap = new Map();
  const tertiaryColorMap = new Map();

  const assignColor = (map, key) => {
    if (!map.has(key)) {
      map.set(key, GROUP_PALETTE[map.size % GROUP_PALETTE.length]);
    }
    return map.get(key);
  };

  for (const hg of HYPERGRAPH_CATALOG) {
    const binary = computeBinaryRelationProfile(hg);
    const binColor = assignColor(binaryColorMap, binary.key);
    binary.color = binColor.css;
    binary.colorHex = binColor.hex;

    const tertiary = computeTertiaryNerveProfile(hg);
    const tertColor = assignColor(tertiaryColorMap, tertiary.key);
    tertiary.color = tertColor.css;
    tertiary.colorHex = tertColor.hex;

    const overlapCoreSig = computeOverlapCoreSignature(hg);

    let privateCount = 0;
    let pairwiseCount = 0;
    let tripleCount = 0;
    for (let c = 0; c < hg.numVertices; c += 1) {
      let deg = 0;
      for (let r = 0; r < hg.numEdges; r += 1) {
        if (hg.matrix[r][c]) deg += 1;
      }
      if (deg === 1) privateCount += 1;
      else if (deg === 2) pairwiseCount += 1;
      else if (deg >= 3) tripleCount += 1;
    }

    byId.set(hg.id, {
      id: hg.id,
      hg,
      binary,
      tertiary,
      overlapCoreSig,
      privateCount,
      pairwiseCount,
      tripleCount,
      parents1: [],
      children1: [],
      parents2: [],
      children2: [],
      dualCatalogId: hg.dual?.catalogId || null,
      isSelfDual: Boolean(hg.properties?.isSelfDual),
    });
  }

  // Exact ±1 vertex deletion (edge-preserving Hasse covers)
  const kinshipEdges1 = [];
  const edge1Map = new Map(); // "childId->parentId" -> edge obj

  for (const parent of HYPERGRAPH_CATALOG) {
    const m = parent.numEdges;
    const v = parent.numVertices;
    if (m === 0 || v <= 1) continue;

    for (let c = 0; c < v; c += 1) {
      const sub = deleteColumnsEdgePreserving(parent.matrix, new Set([c]));
      if (!sub) continue;
      const sig = canonicalSignature(sub).signature;
      const child = findCatalogBySignature(sig);
      if (!child || child.id === parent.id) continue;

      const region = classifyColumnRegion(parent.matrix, c);
      const mapKey = `${child.id}->${parent.id}`;
      let rec = edge1Map.get(mapKey);
      if (!rec) {
        const childInfo = byId.get(child.id);
        const parentInfo = byId.get(parent.id);
        rec = {
          childId: child.id,
          parentId: parent.id,
          step: 1,
          parentDiffCols: [],
          regions: [],
          primaryRegion: region,
          sameBinary: childInfo.binary.key === parentInfo.binary.key,
          sameTertiary: childInfo.tertiary.key === parentInfo.tertiary.key,
        };
        edge1Map.set(mapKey, rec);
        kinshipEdges1.push(rec);
        childInfo.parents1.push(rec);
        parentInfo.children1.push(rec);
      }
      rec.parentDiffCols.push(c);
      rec.regions.push(region);
    }
  }

  // Exact ±2 vertex deletion (edge-preserving 2-step kinship)
  const kinshipEdges2 = [];
  const edge2Map = new Map();

  for (const parent of HYPERGRAPH_CATALOG) {
    const m = parent.numEdges;
    const v = parent.numVertices;
    if (m === 0 || v <= 2) continue;

    for (let c1 = 0; c1 < v; c1 += 1) {
      for (let c2 = c1 + 1; c2 < v; c2 += 1) {
        const sub = deleteColumnsEdgePreserving(parent.matrix, new Set([c1, c2]));
        if (!sub) continue;
        const sig = canonicalSignature(sub).signature;
        const child = findCatalogBySignature(sig);
        if (!child || child.id === parent.id) continue;

        const r1 = classifyColumnRegion(parent.matrix, c1);
        const r2 = classifyColumnRegion(parent.matrix, c2);
        const mapKey = `${child.id}->${parent.id}`;
        let rec = edge2Map.get(mapKey);
        if (!rec) {
          const childInfo = byId.get(child.id);
          const parentInfo = byId.get(parent.id);
          rec = {
            childId: child.id,
            parentId: parent.id,
            step: 2,
            parentDiffCols: [c1, c2],
            regions: [r1, r2],
            sameBinary: childInfo.binary.key === parentInfo.binary.key,
            sameTertiary: childInfo.tertiary.key === parentInfo.tertiary.key,
          };
          edge2Map.set(mapKey, rec);
          kinshipEdges2.push(rec);
          childInfo.parents2.push(rec);
          parentInfo.children2.push(rec);
        }
      }
    }
  }

  return {
    byId,
    kinshipEdges1,
    kinshipEdges2,
    edge1Map,
    edge2Map,
  };
}

export const CATALOG_RELATIONS = buildCatalogRelationIndex();

export function getCatalogRelationMeta(hgId) {
  return CATALOG_RELATIONS.byId.get(hgId) || null;
}

/**
 * Returns pre-indexed relation metadata for catalog hypergraphs, OR computes
 * exact on-the-fly relation metadata for custom / n = 4 slice hypergraphs so
 * 3D Relation Overlays & Pin-and-Diff work uniformly across any gallery!
 */
function getOrComputeRelationMeta(hg) {
  const cached = CATALOG_RELATIONS.byId.get(hg.id);
  if (cached) return cached;

  const binary = computeBinaryRelationProfile(hg);
  const binHash = [...binary.key].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 0);
  const binCol = GROUP_PALETTE[binHash % GROUP_PALETTE.length];
  binary.color = binCol.css;
  binary.colorHex = binCol.hex;

  const tertiary = computeTertiaryNerveProfile(hg);
  const tertHash = [...tertiary.key].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 0);
  const tertCol = GROUP_PALETTE[tertHash % GROUP_PALETTE.length];
  tertiary.color = tertCol.css;
  tertiary.colorHex = tertCol.hex;

  const overlapCoreSig = computeOverlapCoreSignature(hg);
  let privateCount = 0;
  let pairwiseCount = 0;
  let tripleCount = 0;
  for (let c = 0; c < hg.numVertices; c += 1) {
    let deg = 0;
    for (let r = 0; r < hg.numEdges; r += 1) {
      if (hg.matrix[r]?.[c]) deg += 1;
    }
    if (deg === 1) privateCount += 1;
    else if (deg === 2) pairwiseCount += 1;
    else if (deg >= 3) tripleCount += 1;
  }

  return {
    id: hg.id,
    hg,
    binary,
    tertiary,
    overlapCoreSig,
    privateCount,
    pairwiseCount,
    tripleCount,
    parents1: [],
    children1: [],
    parents2: [],
    children2: [],
    dualCatalogId: hg.dual?.catalogId || null,
    dualSignature: hg.dual?.signature || null,
    isSelfDual: Boolean(hg.properties?.isSelfDual),
  };
}

/**
 * Projects exact kinship, 2-ary equivalence bundles, 3-ary nerve bundles, and H↔H* dual
 * pairs onto ANY subset `members` (catalog, Boolean Query Sieve, or bounded n=4 slices).
 */
export function buildGalleryRelationGraph(members) {
  const idxById = new Map();
  const idxBySig = new Map();
  const metaByIdx = new Array(members.length);
  let hasNonCatalog = false;

  members.forEach((hg, idx) => {
    idxById.set(hg.id, idx);
    if (hg.signature) idxBySig.set(hg.signature, idx);
    const meta = getOrComputeRelationMeta(hg);
    metaByIdx[idx] = meta;
    if (!CATALOG_RELATIONS.byId.has(hg.id)) hasNonCatalog = true;
  });

  const kinship1 = [];
  const kinship2 = [];

  if (!hasNonCatalog) {
    for (const e of CATALOG_RELATIONS.kinshipEdges1) {
      const childIdx = idxById.get(e.childId);
      const parentIdx = idxById.get(e.parentId);
      if (childIdx !== undefined && parentIdx !== undefined) {
        kinship1.push({ ...e, childIdx, parentIdx });
      }
    }
    for (const e of CATALOG_RELATIONS.kinshipEdges2) {
      const childIdx = idxById.get(e.childId);
      const parentIdx = idxById.get(e.parentId);
      if (childIdx !== undefined && parentIdx !== undefined) {
        kinship2.push({ ...e, childIdx, parentIdx });
      }
    }
  } else {
    // Dynamic ±1 vertex deletion kinship within custom / n=4 slice members
    const seenEdge = new Set();
    members.forEach((parent, parentIdx) => {
      const m = parent.numEdges;
      const v = parent.numVertices;
      if (m === 0 || v <= 1 || m > 6) return;
      for (let c = 0; c < v; c += 1) {
        const sub = deleteColumnsEdgePreserving(parent.matrix, new Set([c]));
        if (!sub) continue;
        const sig = canonicalSignature(sub).signature;
        const childIdx = idxBySig.get(sig);
        if (childIdx === undefined || childIdx === parentIdx) continue;
        const key = `${childIdx}->${parentIdx}`;
        if (seenEdge.has(key)) continue;
        seenEdge.add(key);
        const region = classifyColumnRegion(parent.matrix, c);
        kinship1.push({
          childId: members[childIdx].id,
          parentId: parent.id,
          childIdx,
          parentIdx,
          step: 1,
          parentDiffCols: [c],
          regions: [region],
          primaryRegion: region,
          sameBinary: metaByIdx[childIdx].binary.key === metaByIdx[parentIdx].binary.key,
          sameTertiary: metaByIdx[childIdx].tertiary.key === metaByIdx[parentIdx].tertiary.key,
        });
      }
    });
  }

  // Group cells by exact 2-ary binary profile & 3-ary nerve profile
  const binMap = new Map();
  const tertMap = new Map();

  members.forEach((hg, idx) => {
    const meta = metaByIdx[idx];
    if (!meta) return;

    if (!binMap.has(meta.binary.key)) {
      binMap.set(meta.binary.key, {
        ...meta.binary,
        memberIndices: [],
      });
    }
    binMap.get(meta.binary.key).memberIndices.push(idx);

    if (!tertMap.has(meta.tertiary.key)) {
      tertMap.set(meta.tertiary.key, {
        ...meta.tertiary,
        memberIndices: [],
      });
    }
    tertMap.get(meta.tertiary.key).memberIndices.push(idx);
  });

  const binaryGroups = Array.from(binMap.values()).sort(
    (a, b) => b.memberIndices.length - a.memberIndices.length
  );
  const tertiaryGroups = Array.from(tertMap.values()).sort(
    (a, b) => b.memberIndices.length - a.memberIndices.length
  );

  // Dual pairs present within this gallery
  const dualPairs = [];
  const selfDualIndices = [];
  const seenDualPair = new Set();

  members.forEach((hg, idx) => {
    const meta = metaByIdx[idx];
    if (!meta) return;
    if (meta.isSelfDual) {
      selfDualIndices.push(idx);
      return;
    }
    const otherIdx = meta.dualCatalogId
      ? idxById.get(meta.dualCatalogId)
      : meta.dualSignature
      ? idxBySig.get(meta.dualSignature)
      : undefined;
    if (otherIdx !== undefined && otherIdx !== idx) {
      const pairKey = idx < otherIdx ? `${idx}-${otherIdx}` : `${otherIdx}-${idx}`;
      if (!seenDualPair.has(pairKey)) {
        seenDualPair.add(pairKey);
        dualPairs.push({
          aIdx: Math.min(idx, otherIdx),
          bIdx: Math.max(idx, otherIdx),
        });
      }
    }
  });

  const cellMeta = members.map((hg, idx) => {
    const meta = metaByIdx[idx];
    const dualIdx =
      !meta?.isSelfDual
        ? meta?.dualCatalogId
          ? (idxById.get(meta.dualCatalogId) ?? -1)
          : meta?.dualSignature
          ? (idxBySig.get(meta.dualSignature) ?? -1)
          : -1
        : -1;
    return {
      index: idx,
      id: hg.id,
      binary: meta?.binary || null,
      tertiary: meta?.tertiary || null,
      binaryGroupSize: meta ? binMap.get(meta.binary.key)?.memberIndices.length || 1 : 1,
      tertiaryGroupSize: meta ? tertMap.get(meta.tertiary.key)?.memberIndices.length || 1 : 1,
      isSelfDual: Boolean(meta?.isSelfDual),
      dualIdx,
      overlapCoreSig: meta?.overlapCoreSig || '',
      privateCount: meta?.privateCount || 0,
      pairwiseCount: meta?.pairwiseCount || 0,
      tripleCount: meta?.tripleCount || 0,
    };
  });

  return {
    kinship1,
    kinship2,
    binaryGroups,
    tertiaryGroups,
    dualPairs,
    selfDualIndices,
    cellMeta,
  };
}

/**
 * Exact Pin-and-Diff comparison between pinned reference hypergraph A and target B.
 * Works on both catalog entries and arbitrary n=4 / custom hypergraphs.
 */
export function compareHypergraphs(hgA, hgB) {
  if (!hgA || !hgB) return null;

  const metaA = getOrComputeRelationMeta(hgA);
  const metaB = getOrComputeRelationMeta(hgB);
  if (!metaA || !metaB) return null;

  const sameSpecimen = hgA.id === hgB.id;
  const deltaV = hgB.numVertices - hgA.numVertices;
  const deltaE = hgB.numEdges - hgA.numEdges;

  const sameBinary = metaA.binary.key === metaB.binary.key;
  const sameTertiary = metaA.tertiary.key === metaB.tertiary.key;
  const sameCubeClass =
    hgA.properties?.cubeClass?.bits === hgB.properties?.cubeClass?.bits;
  const sameOverlapCore =
    hgA.numEdges === hgB.numEdges && metaA.overlapCoreSig === metaB.overlapCoreSig;
  const isDualPair = !sameSpecimen && metaA.dualCatalogId === hgB.id;

  let kinship = {
    type: sameSpecimen ? 'self' : 'none',
    headline: sameSpecimen ? 'Pinned Reference (A)' : `ΔV = ${deltaV >= 0 ? '+' : ''}${deltaV}, ΔE = ${deltaE >= 0 ? '+' : ''}${deltaE}`,
    detail: sameSpecimen
      ? 'Hover any other cell in the 3D grid to compare vertex kinship & arity profiles.'
      : 'Not connected by a 1- or 2-vertex edge-preserving deletion.',
    highlightColsA: [],
    highlightColsB: [],
  };

  if (!sameSpecimen) {
    const aToB1 = CATALOG_RELATIONS.edge1Map.get(`${hgA.id}->${hgB.id}`);
    const bToA1 = CATALOG_RELATIONS.edge1Map.get(`${hgB.id}->${hgA.id}`);
    const aToB2 = CATALOG_RELATIONS.edge2Map.get(`${hgA.id}->${hgB.id}`);
    const bToA2 = CATALOG_RELATIONS.edge2Map.get(`${hgB.id}->${hgA.id}`);

    if (aToB1) {
      kinship = {
        type: 'parent1',
        headline: 'B = A + 1 vertex',
        detail: `Adds ${aToB1.primaryRegion.label}`,
        highlightColsA: [],
        highlightColsB: [aToB1.parentDiffCols[0]],
      };
    } else if (bToA1) {
      kinship = {
        type: 'child1',
        headline: 'B = A − 1 vertex',
        detail: `Removes ${bToA1.primaryRegion.label} from A`,
        highlightColsA: [bToA1.parentDiffCols[0]],
        highlightColsB: [],
      };
    } else if (aToB2) {
      kinship = {
        type: 'parent2',
        headline: 'B = A + 2 vertices',
        detail: `Adds ${aToB2.regions[0].short} & ${aToB2.regions[1].short}`,
        highlightColsA: [],
        highlightColsB: aToB2.parentDiffCols.slice(),
      };
    } else if (bToA2) {
      kinship = {
        type: 'child2',
        headline: 'B = A − 2 vertices',
        detail: `Removes ${bToA2.regions[0].short} & ${bToA2.regions[1].short} from A`,
        highlightColsA: bToA2.parentDiffCols.slice(),
        highlightColsB: [],
      };
    } else if (sameOverlapCore && hgA.numEdges > 0) {
      kinship = {
        type: 'same-core',
        headline: 'Same Overlap Core (Private-Only Diff)',
        detail: `Identical 2- & 3-way core; differs only in private (deg 1) vertices (ΔV = ${deltaV >= 0 ? '+' : ''}${deltaV}).`,
        highlightColsA: [],
        highlightColsB: [],
      };
    }
  }

  let verdict = '';
  if (sameSpecimen) {
    verdict = 'Pinned reference hypergraph A.';
  } else if (kinship.type === 'parent1' || kinship.type === 'child1') {
    verdict = sameOverlapCore
      ? `${kinship.headline} · Same overlap core (differs by 1 private vertex).`
      : sameBinary && sameTertiary
        ? `${kinship.headline} · Exact same 2-ary & 3-ary relations!`
        : `${kinship.headline} (${kinship.detail}).`;
  } else if (kinship.type === 'parent2' || kinship.type === 'child2') {
    verdict = sameOverlapCore
      ? `${kinship.headline} · Same overlap core (differs by 2 private vertices).`
      : `${kinship.headline} (${kinship.detail}).`;
  } else if (isDualPair) {
    verdict = 'Exact transpose dual pair (B ≅ A* via Mᵀ)!';
  } else if (sameOverlapCore) {
    verdict = 'Identical overlap skeleton — differs only by private degree-1 vertices!';
  } else if (sameBinary && sameTertiary) {
    verdict = 'Exact same 2-ary pairwise graph & 3-ary nerve topology.';
  } else if (sameBinary) {
    verdict = `Same 2-ary relation graph (${metaA.binary.shortLabel}), different 3-ary nerve.`;
  } else if (sameTertiary) {
    verdict = `Same 3-ary nerve (${metaA.tertiary.shortLabel}), different 2-ary (D/O/S) relations.`;
  } else {
    verdict = 'Distinct 2-ary & 3-ary relation profiles.';
  }

  return {
    sameSpecimen,
    deltaV,
    deltaE,
    kinship,
    sameBinary,
    binaryA: metaA.binary,
    binaryB: metaB.binary,
    sameTertiary,
    tertiaryA: metaA.tertiary,
    tertiaryB: metaB.tertiary,
    sameCubeClass,
    sameOverlapCore,
    isDualPair,
    verdict,
  };
}
