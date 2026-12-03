/**
 * Hypergraph Property Galleries & 3D (D / O / S) Relation Cube Catalog
 *
 * Single source of truth for:
 * - All 8 vertices of the 3-bit (Disjoint, Overlapping, Subsetting) relation cube
 * - Every combinatorial property gallery (n = 0, 1, 2, 3) with exact algorithm metadata
 * - Centered 3D Cartesian lattice layout math for arbitrary member counts
 */

import { HYPERGRAPH_CATALOG, PROPERTY_ALGORITHMS } from './hypergraphs.js';

export const RELATION_CUBE_VERTICES = [
  {
    id: 'cube-000',
    bits: '000',
    coords: [0, 0, 0],
    label: 'None (000)',
    shortLabel: '∅ (000)',
    accent: '#94a3b8',
    accentHex: 0x94a3b8,
    description: 'No pairwise hyperedge relations present (0-edge & 1-edge base cases).',
  },
  {
    id: 'cube-100',
    bits: '100',
    coords: [1, 0, 0],
    label: 'D — Disjoint Only (100)',
    shortLabel: 'D (100)',
    accent: '#ff2a5f',
    accentHex: 0xff2a5f,
    description: 'All hyperedge pairs are mutually disjoint (eᵢ ∩ eⱼ = ∅).',
  },
  {
    id: 'cube-010',
    bits: '010',
    coords: [0, 1, 0],
    label: 'O — Overlapping Only (010)',
    shortLabel: 'O (010)',
    accent: '#00b4ff',
    accentHex: 0x00b4ff,
    description: 'Every pair of hyperedges properly overlaps without containment or disjointness.',
  },
  {
    id: 'cube-001',
    bits: '001',
    coords: [0, 0, 1],
    label: 'S — Subsetting Only (001)',
    shortLabel: 'S (001)',
    accent: '#fbbf24',
    accentHex: 0xfbbf24,
    description: 'Strict nested containment chains where every pair satisfies eᵢ ⊂ eⱼ or eⱼ ⊂ eᵢ.',
  },
  {
    id: 'cube-110',
    bits: '110',
    coords: [1, 1, 0],
    label: 'D+O — Disjoint & Overlapping (110)',
    shortLabel: 'D+O (110)',
    accent: '#c084fc',
    accentHex: 0xc084fc,
    description: 'Sperner antichains exhibiting both disjoint and overlapping pairs.',
  },
  {
    id: 'cube-101',
    bits: '101',
    coords: [1, 0, 1],
    label: 'D+S — Disjoint & Subsetting (101)',
    shortLabel: 'D+S (101)',
    accent: '#fb923c',
    accentHex: 0xfb923c,
    description: 'Laminar / hierarchical families with disjoint and nested hyperedges, no partial overlaps.',
  },
  {
    id: 'cube-011',
    bits: '011',
    coords: [0, 1, 1],
    label: 'O+S — Overlapping & Subsetting (011)',
    shortLabel: 'O+S (011)',
    accent: '#34d399',
    accentHex: 0x34d399,
    description: 'Intersecting families combining proper overlaps and strict containment.',
  },
  {
    id: 'cube-111',
    bits: '111',
    coords: [1, 1, 1],
    label: 'D+O+S — Full Relation Cube (111)',
    shortLabel: 'D+O+S (111)',
    accent: '#f472b6',
    accentHex: 0xf472b6,
    description: 'Exhibits all three binary hyperedge relations simultaneously: Disjoint, Overlapping, and Subsetting.',
  },
].map((v) => ({
  ...v,
  members: HYPERGRAPH_CATALOG.filter((h) => h.properties.cubeClass.bits === v.bits),
}));

export const RELATION_CUBE_FACES = [
  {
    id: 'face-D',
    axis: 'D',
    label: 'D = 1 (Contains Disjoint Pair)',
    accentHex: 0xff2a5f,
    accent: '#ff2a5f',
    bitsList: ['100', '110', '101', '111'],
  },
  {
    id: 'face-O',
    axis: 'O',
    label: 'O = 1 (Contains Overlapping Pair)',
    accentHex: 0x00b4ff,
    accent: '#00b4ff',
    bitsList: ['010', '110', '011', '111'],
  },
  {
    id: 'face-S',
    axis: 'S',
    label: 'S = 1 (Contains Subsetting Pair)',
    accentHex: 0xfbbf24,
    accent: '#fbbf24',
    bitsList: ['001', '101', '011', '111'],
  },
];

function buildPropertyGalleries() {
  const cubeGalleries = RELATION_CUBE_VERTICES.map((v) => ({
    id: v.id,
    group: 'Relation Cube (D/O/S)',
    title: `Cube Class · ${v.label}`,
    shortLabel: v.shortLabel,
    accent: v.accent,
    algorithm: PROPERTY_ALGORITHMS.cubeClass.algorithm,
    description: v.description,
    members: v.members,
  }));

  const propGalleries = [
    {
      id: 'self-dual',
      group: 'Combinatorial Properties',
      title: 'Self-Dual Hypergraphs (M ≅ Mᵀ)',
      shortLabel: 'Self-Dual',
      accent: '#f472b6',
      algorithm: PROPERTY_ALGORITHMS.selfDual.algorithm,
      description: 'Hypergraphs isomorphic to their own transpose dual H* under row/column permutation.',
      members: HYPERGRAPH_CATALOG.filter((h) => h.properties.isSelfDual),
    },
    {
      id: 'connected',
      group: 'Combinatorial Properties',
      title: 'Connected Hypergraphs',
      shortLabel: 'Connected',
      accent: '#38bdf8',
      algorithm: PROPERTY_ALGORITHMS.connected.algorithm,
      description: 'Every vertex and hyperedge forms a single connected component in the bipartite incidence graph.',
      members: HYPERGRAPH_CATALOG.filter((h) => h.properties.isConnected),
    },
    {
      id: 'disconnected',
      group: 'Combinatorial Properties',
      title: 'Disconnected / Empty Hypergraphs',
      shortLabel: 'Disconnected',
      accent: '#94a3b8',
      algorithm: PROPERTY_ALGORITHMS.connected.algorithm,
      description: 'Hypergraphs with 0 or ≥ 2 disconnected incidence components.',
      members: HYPERGRAPH_CATALOG.filter((h) => !h.properties.isConnected),
    },
    {
      id: 'sperner',
      group: 'Combinatorial Properties',
      title: 'Sperner Families (Antichains)',
      shortLabel: 'Sperner',
      accent: '#34d399',
      algorithm: PROPERTY_ALGORITHMS.sperner.algorithm,
      description: 'No hyperedge is a subset of any other distinct hyperedge (S = 0 face of the cube).',
      members: HYPERGRAPH_CATALOG.filter((h) => h.properties.isSperner),
    },
    {
      id: 'non-sperner',
      group: 'Combinatorial Properties',
      title: 'Non-Sperner (Containing Subsets)',
      shortLabel: 'Non-Sperner',
      accent: '#fbbf24',
      algorithm: PROPERTY_ALGORITHMS.sperner.algorithm,
      description: 'Contains at least one proper hyperedge containment eᵢ ⊂ eⱼ (S = 1 face of the cube).',
      members: HYPERGRAPH_CATALOG.filter((h) => !h.properties.isSperner),
    },
    {
      id: 'linear',
      group: 'Combinatorial Properties',
      title: 'Linear Hypergraphs (|eᵢ ∩ eⱼ| ≤ 1)',
      shortLabel: 'Linear',
      accent: '#00b4ff',
      algorithm: PROPERTY_ALGORITHMS.linear.algorithm,
      description: 'Every pair of distinct hyperedges intersects in at most one vertex.',
      members: HYPERGRAPH_CATALOG.filter((h) => h.properties.isLinear),
    },
    {
      id: 'non-linear',
      group: 'Combinatorial Properties',
      title: 'Non-Linear Hypergraphs (|eᵢ ∩ eⱼ| ≥ 2)',
      shortLabel: 'Non-Linear',
      accent: '#ff2a5f',
      algorithm: PROPERTY_ALGORITHMS.linear.algorithm,
      description: 'At least one pair of distinct hyperedges shares 2 or more vertices.',
      members: HYPERGRAPH_CATALOG.filter((h) => !h.properties.isLinear),
    },
    {
      id: 'uniform',
      group: 'Combinatorial Properties',
      title: 'Uniform Hypergraphs',
      shortLabel: 'Uniform',
      accent: '#a78bfa',
      algorithm: PROPERTY_ALGORITHMS.uniform.algorithm,
      description: 'All hyperedges share the exact same cardinality k.',
      members: HYPERGRAPH_CATALOG.filter((h) => h.properties.isUniform),
    },
    {
      id: 'helly',
      group: 'Combinatorial Properties',
      title: 'Helly Hypergraphs',
      shortLabel: 'Helly',
      accent: '#22d3ee',
      algorithm: PROPERTY_ALGORITHMS.helly.algorithm,
      description: 'Every pairwise-intersecting subfamily shares a non-empty common vertex intersection.',
      members: HYPERGRAPH_CATALOG.filter((h) => h.properties.isHelly),
    },
    {
      id: 'non-helly',
      group: 'Combinatorial Properties',
      title: 'Non-Helly Counterexamples',
      shortLabel: 'Non-Helly',
      accent: '#fb7185',
      algorithm: PROPERTY_ALGORITHMS.helly.algorithm,
      description: 'Pairwise-intersecting hyperedges with an empty triple intersection (hollow core).',
      members: HYPERGRAPH_CATALOG.filter((h) => !h.properties.isHelly),
    },
  ];

  const sliceGalleries = [
    {
      id: 'all-catalog',
      group: 'Catalog Slices (n = 0..3)',
      title: 'Complete T₀ Catalog (n = 0, 1, 2, 3)',
      shortLabel: 'All 34',
      accent: '#38bdf8',
      algorithm: 'Exhaustive Non-Isomorphic T₀ Enumeration (1 + 1 + 3 + 29)',
      description: 'Every non-isomorphic T₀ non-multihypergraph up to 3 hyperedges arranged in a 3D lattice.',
      members: HYPERGRAPH_CATALOG,
    },
    ...[0, 1, 2, 3].map((n) => ({
      id: `edges-${n}`,
      group: 'Catalog Slices (n = 0..3)',
      title: `${n}-Edge T₀ Hypergraphs`,
      shortLabel: `${n}-Edge`,
      accent: n === 3 ? '#fbbf24' : n === 2 ? '#00b4ff' : '#ff2a5f',
      algorithm: PROPERTY_ALGORITHMS.sameE.algorithm,
      description: `All unique non-isomorphic T₀ hypergraphs with exactly ${n} hyperedge${n === 1 ? '' : 's'}.`,
      members: HYPERGRAPH_CATALOG.filter((h) => h.numEdges === n),
    })),
  ];

  return [...cubeGalleries, ...propGalleries, ...sliceGalleries];
}

export const PROPERTY_GALLERIES = buildPropertyGalleries();
const GALLERY_BY_ID = new Map(PROPERTY_GALLERIES.map((g) => [g.id, g]));

export function getPropertyGalleryById(id) {
  return GALLERY_BY_ID.get(id) || GALLERY_BY_ID.get('cube-010') || PROPERTY_GALLERIES[0];
}

/**
 * Maps a HypergraphHUD property filter key + current hypergraph to the matching 3D Property Gallery ID.
 */
export function resolveGalleryIdForProperty(filterKey, hypergraph) {
  const props = hypergraph?.properties;
  switch (filterKey) {
    case 'cubeClass':
      return `cube-${props?.cubeClass?.bits || '010'}`;
    case 'sameE':
      return `edges-${Math.min(3, Math.max(0, hypergraph?.numEdges ?? 2))}`;
    case 'selfDual':
      return 'self-dual';
    case 'connected':
      return props?.isConnected ? 'connected' : 'disconnected';
    case 'sperner':
      return props?.isSperner ? 'sperner' : 'non-sperner';
    case 'linear':
      return props?.isLinear ? 'linear' : 'non-linear';
    case 'uniform':
      return 'uniform';
    case 'helly':
      return props?.isHelly ? 'helly' : 'non-helly';
    default:
      return 'all-catalog';
  }
}

/**
 * Computes balanced, centered 3D Cartesian lattice coordinates `(cols, rows, layers)`
 * for arranging `count` 3D hypergraph models in a clean 3D grid.
 */
export function computeGrid3DLayout(count, { spacingX = 2.6, spacingY = 2.35, spacingZ = 2.6 } = {}) {
  if (count <= 0) {
    return { dims: [0, 0, 0], positions: [], span: [0, 0, 0] };
  }

  let cols;
  let rows;
  let layers;
  if (count === 1) {
    cols = 1; rows = 1; layers = 1;
  } else if (count <= 3) {
    cols = count; rows = 1; layers = 1;
  } else if (count <= 6) {
    cols = 3; rows = 2; layers = 1;
  } else if (count <= 8) {
    cols = 2; rows = 2; layers = 2;
  } else if (count <= 12) {
    cols = 3; rows = 2; layers = 2;
  } else if (count <= 18) {
    cols = 3; rows = 3; layers = 2;
  } else if (count <= 27) {
    cols = 3; rows = 3; layers = 3;
  } else {
    cols = 4; rows = 3; layers = Math.ceil(count / 12);
  }

  const positions = [];
  for (let idx = 0; idx < count; idx += 1) {
    const layer = Math.floor(idx / (cols * rows));
    const rem = idx % (cols * rows);
    const row = Math.floor(rem / cols);
    const col = rem % cols;

    // Center each occupied row/layer symmetrically
    const x = (col - (cols - 1) / 2) * spacingX;
    const y = ((rows - 1) / 2 - row) * spacingY;
    const z = ((layers - 1) / 2 - layer) * spacingZ;
    positions.push([x, y, z]);
  }

  return {
    dims: [cols, rows, layers],
    positions,
    span: [(cols - 1) * spacingX, (rows - 1) * spacingY, (layers - 1) * spacingZ],
  };
}
