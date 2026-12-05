/**
 * Flagship Structure Plugin: T₀ Hypergraphs (P8.1)
 * (Pure JS — zero DOM / Three.js / Web Audio dependencies)
 *
 * Registers the existing T₀ Hypergraph Researcher Workbench engine (`hypergraphs.js`,
 * `hypergraphInvariants.js`, `hypergraphImport.js`, `hypergraphExport.js`, `conjectures.js`)
 * as a first-class plugin inside `structureRegistry` with:
 *   - Curated presets (catalog classics, extremal benchmarks, and TypeDB database)
 *   - Full exact combinatorial invariants + live witness keys
 *   - Canonical Soundproof IR (M ↔ Mᵀ time–pitch duality with exact dual H*)
 *   - Multi-format native & universal interop (JSON, CSV, hMETIS, Bitstring, LaTeX/TikZ, Sage/HyperNetX, Adjacency)
 *   - Deep-link pointers to the full 13-scene Hypergraph Researcher Workbench
 */

import {
  HYPERGRAPH_CATALOG,
  createHypergraphRecord,
  getDefaultHypergraph,
  getHypergraphById,
  normalizeBinaryMatrix,
} from '../hypergraphs.js';
import { CONJECTURE_BENCHMARKS, getBenchmarkById } from '../conjectures.js';
import { getInvariantsForHypergraph } from '../hypergraphInvariants.js';
import { HYPERGRAPH_DB_PRESETS, parseHypergraphDatabase } from '../hypergraphImport.js';
import {
  exportToBitstring,
  exportToHMetis,
  exportToJSON,
  exportToLatexTikZ,
  exportToSageHyperNetX,
} from '../hypergraphExport.js';
import { incidenceToAdjacency, adjacencyToIncidence } from '../structureInterop.js';
import { normalizeSoundproofSpec } from '../structureRegistry.js';

export const HYPERGRAPH_PLUGIN_ID = 'hypergraph';

const CURATED_PRESETS = [
  {
    id: 'e2-overlapping',
    name: 'Overlapping Pair {{1,2},{2,3}}',
    description: 'Signature 2-edge T₀ hypergraph with shared bridge vertex v₂ and self-dual symmetry.',
    tags: ['canonical', '2-edge', 'helly'],
    kind: 'catalog',
  },
  {
    id: 'e3-03',
    name: 'Non-Helly Triangle (3-Cycle)',
    description: 'Pairwise-overlapping hollow core violating the Helly property (β₁ = 1, τ = 2 > ν = 1).',
    tags: ['non-helly', 'extremal', 'counterexample'],
    kind: 'catalog',
  },
  {
    id: 'e3-29',
    name: 'Complete 3-Venn',
    description: 'All 7 non-empty Boolean regions with maximal |Aut(H)| = 6 symmetry orbits.',
    tags: ['venn', 'symmetric', 'self-dual'],
    kind: 'catalog',
  },
  {
    id: 'bench-fano',
    name: 'Fano Plane F₇ (PG(2,2))',
    description: '7-vertex, 7-edge projective plane: ν = 1, τ = 3, ν* = τ* = 7/3, |Aut| = 168, fails Property B.',
    tags: ['projective', 'benchmark', 'non-konig'],
    kind: 'benchmark',
  },
  {
    id: 'bench-pasch',
    name: 'Pasch Configuration',
    description: '3-partite 3-uniform extremal witness achieving exact Ryser tightness τ = (r−1)ν = 2.',
    tags: ['ryser', 'benchmark', '3-uniform'],
    kind: 'benchmark',
  },
  {
    id: 'bench-k43',
    name: 'Complete 3-Uniform K₄⁽³⁾',
    description: 'Tetrahedral 3-uniform hypergraph with non-trivial Nerve sphere homology β = (1,0,1).',
    tags: ['topology', 'benchmark', 'reconstruction'],
    kind: 'benchmark',
  },
  {
    id: 'db-typedb-knowledge',
    name: 'TypeDB Knowledge Hypergraph',
    description: 'Multi-party engineering pipeline database modeled natively as k-ary hyperedges.',
    tags: ['database', 'systems', 'k-ary'],
    kind: 'database',
  },
];

function wrapHypergraphRecord(hg, presetId = null) {
  if (!hg) return null;
  return {
    id: hg.id || presetId || 'e2-overlapping',
    structureId: HYPERGRAPH_PLUGIN_ID,
    presetId: presetId || (CURATED_PRESETS.some((p) => p.id === hg.id) ? hg.id : null),
    name: hg.name || 'Hypergraph',
    source: hg.source || 'catalog',
    data: hg,
    meta: {
      numVertices: hg.numVertices ?? (hg.matrix?.[0]?.length || 0),
      numEdges: hg.numEdges ?? (hg.matrix?.length || 0),
      word: hg.word || '',
      cubeClass: hg.properties?.cubeClass?.bits || null,
    },
  };
}

function resolveHypergraphPreset(presetId) {
  if (!presetId) return null;

  // 1. Check catalog by ID
  const inCatalog = HYPERGRAPH_CATALOG.find((h) => h.id === presetId);
  if (inCatalog) return wrapHypergraphRecord(inCatalog, inCatalog.id);

  // 2. Check conjecture benchmarks
  const inBench = CONJECTURE_BENCHMARKS.find((b) => b.id === presetId);
  if (inBench) return wrapHypergraphRecord(inBench.record, inBench.id);

  // 3. Check DB presets
  const dbPreset = HYPERGRAPH_DB_PRESETS.find((p) => p.id === presetId);
  if (dbPreset) {
    const parsed = parseHypergraphDatabase(dbPreset.rawText, { nameOverride: dbPreset.name });
    return wrapHypergraphRecord(parsed.rawRecord, dbPreset.id);
  }

  return null;
}

function buildSoundproofForMatrix(hg, { isDual = false } = {}) {
  const m = normalizeBinaryMatrix(isDual ? hg?.dual?.matrix || [] : hg?.matrix || []);
  const numE = m.length;
  const numV = numE > 0 ? m[0].length : 0;
  const rawELabels = hg?.edgeLabels || [];
  const rawVLabels = hg?.vertexLabels || [];

  const rowLabels = isDual
    ? Array.from({ length: numE }, (_, i) => rawVLabels[i] || `v${i + 1}`)
    : Array.from({ length: numE }, (_, i) => rawELabels[i] || `e${i + 1}`);
  const colLabels = isDual
    ? Array.from({ length: numV }, (_, j) => rawELabels[j] || `e${j + 1}`)
    : Array.from({ length: numV }, (_, j) => rawVLabels[j] || `v${j + 1}`);

  const channels = colLabels.map((label, j) => ({
    index: j,
    label,
    pitchIndex: j,
  }));

  const steps = m.map((row, i) => {
    const voices = [];
    for (let j = 0; j < row.length; j += 1) {
      if (row[j]) {
        voices.push({
          channel: j,
          pitchIndex: j,
          weight: 1,
          label: colLabels[j],
        });
      }
    }
    return {
      index: i,
      label: rowLabels[i],
      durationMult: 1,
      voices,
    };
  });

  return {
    structureId: HYPERGRAPH_PLUGIN_ID,
    instanceId: isDual ? `${hg?.id || 'hg'}-dual` : hg?.id || 'hg',
    title: isDual ? `${hg?.name || 'Hypergraph'} (Dual H*)` : hg?.name || 'Hypergraph',
    subtitle: isDual
      ? `Dual H* · ${numE}V-steps × ${numV}E-strings`
      : `Primal H · ${numE}E-steps × ${numV}V-strings`,
    axisTimeLabel: isDual ? 'Vertices as Time Steps (V)' : 'Hyperedges as Time Steps (E)',
    axisPitchLabel: isDual ? 'Hyperedges as Pitch Strings (E)' : 'Vertices as Pitch Strings (V)',
    dualityTheorem:
      'Incidence transpose M ↔ Mᵀ rotates the 3D Acoustic Loom 90°, swapping hyperedge time-steps with vertex pitch-strings.',
    transposable: true,
    channels,
    steps,
    incidenceMatrix: m,
    meta: {
      word: isDual ? hg?.dual?.word || '' : hg?.word || '',
      isDual,
      isSelfDual: Boolean(hg?.properties?.isSelfDual),
    },
  };
}

export const hypergraphPlugin = {
  id: HYPERGRAPH_PLUGIN_ID,
  name: 'T₀ Hypergraphs',
  shortName: 'Hypergraphs',
  category: 'hypergraphs',
  version: '1.0.0',
  status: 'live',
  accent: '#ff2a5f',
  symbol: '⬡',
  summary:
    'Flagship 3D T₀ hypergraph encyclopedia, exact extremal invariants, dual comparison H*, Acoustic Loom M ↔ Mᵀ, and multi-format database engine.',
  presets: CURATED_PRESETS,
  exportFormats: [
    { id: 'suite-json', label: 'Suite JSON (v1)', ext: 'json', mime: 'application/json' },
    { id: 'json', label: 'Hypergraph JSON', ext: 'json', mime: 'application/json' },
    { id: 'csv', label: 'Incidence CSV', ext: 'csv', mime: 'text/csv' },
    { id: 'adjacency-csv', label: '2-Section Adjacency CSV', ext: 'csv', mime: 'text/csv' },
    { id: 'hmetis', label: 'hMETIS (.hgr)', ext: 'hgr', mime: 'text/plain' },
    { id: 'bitstring', label: 'Formal Word {0,1,|}', ext: 'txt', mime: 'text/plain' },
    { id: 'latex-tikz', label: 'LaTeX / TikZ', ext: 'tex', mime: 'text/plain' },
    { id: 'sage-hypernetx', label: 'SageMath / HyperNetX (.py)', ext: 'py', mime: 'text/x-python' },
  ],
  importFormats: ['JSON (Suite v1 / HyperNetX / TypeDB)', 'CSV (Incidence / Adjacency / Edge-List)', 'hMETIS (.hgr)', 'RDF N-Quads', 'Formal Word (110|011)'],
  paramSchema: [
    {
      id: 'layoutMode',
      label: '3D Layout',
      type: 'select',
      defaultValue: 'auto',
      options: [
        { value: 'auto', label: 'Auto (Exact Euler / Force)' },
        { value: 'force-hull-3d', label: '3D PCA Force Hulls' },
        { value: 'levi-3d', label: '3D Bipartite Levi Graph' },
      ],
    },
  ],
  relatedScenes: [
    { sceneName: 'Hypergraphs', label: 'Full T₀ Workbench', canonicalQuery: '?scene=hypergraphs', icon: '⬡' },
    { sceneName: 'SoundProof', label: 'Acoustic Loom (M ↔ Mᵀ)', canonicalQuery: '?scene=soundproof', icon: '♪' },
    { sceneName: 'HypergraphOps', label: 'Operations Algebra', canonicalQuery: '?scene=ops', icon: '⊕' },
    { sceneName: 'RelationCube', label: '(D / O / S) Cube', canonicalQuery: '?scene=cube', icon: '◈' },
    { sceneName: 'PropertyGallery', label: 'Property Grid & Sieve', canonicalQuery: '?gallery=non-helly', icon: '▦' },
    { sceneName: 'Conjectures', label: 'Conjectures Lab', canonicalQuery: '?scene=conjectures', icon: '△' },
    { sceneName: 'VisualProofs', label: 'Visual Proofs Atlas', canonicalQuery: '?scene=proofs', icon: '⊤' },
    { sceneName: 'PuzzleHub', label: '12-Stage Puzzle Hub', canonicalQuery: '/games/puzzles', icon: '◆' },
  ],

  createDefault() {
    return wrapHypergraphRecord(getDefaultHypergraph(), 'e2-overlapping');
  },

  getPreset(presetId) {
    return resolveHypergraphPreset(presetId);
  },

  workbenchQuery(instance) {
    const hg = instance?.data;
    if (!hg) return '?scene=hypergraphs';
    if (hg.source === 'catalog' && hg.id) {
      return `?scene=hypergraphs&id=${encodeURIComponent(hg.id)}`;
    }
    if (hg.word && hg.word.length <= 120) {
      return `?scene=hypergraphs&word=${encodeURIComponent(hg.word)}`;
    }
    return '?scene=hypergraphs';
  },

  computeInvariants(instance) {
    const hg = instance?.data;
    if (!hg) return { summary: '', items: [], raw: null };
    const inv = getInvariantsForHypergraph(hg);
    const props = hg.properties || {};

    const items = [
      {
        key: 'shape',
        label: 'Incidence |V| × |E|',
        value: `${hg.numVertices}V × ${hg.numEdges}E`,
        tone: 'neutral',
        detail: `Canonical word: ${hg.word || '∅'}`,
      },
      {
        key: 'matching-transversal',
        label: 'LP Sandwich (ν ≤ ν* = τ* ≤ τ)',
        value: `${inv.nu} ≤ ${inv.lp.nuStarLabel} ≤ ${inv.tau}`,
        badge: inv.isKonig ? 'Kőnig' : `Gap ${inv.integralityGapLabel}`,
        tone: inv.isKonig ? 'good' : 'warn',
        witnessKey: inv.isKonig ? 'nu' : 'tau',
        detail: inv.isKonig
          ? 'Exact Kőnig–Egerváry equality (ν = τ).'
          : `Integrality gap τ/ν = ${inv.integralityGapLabel}.`,
      },
      {
        key: 'helly-conformal',
        label: 'Helly / Conformal',
        value: `${props.isHelly ? 'Helly' : 'Non-Helly'} · ${inv.conformality.isConformal ? 'Conformal' : 'Non-Conformal'}`,
        tone: props.isHelly ? 'good' : 'accent',
        detail: 'Berge–Gilmore duality: H is Helly ⇔ H* is Conformal.',
      },
      {
        key: 'property-b',
        label: 'Weak Chromatic χ(H)',
        value: `χ = ${inv.weakColoring.value}`,
        badge: inv.weakColoring.hasPropertyB ? 'Property B' : 'Non-2-Colorable',
        tone: inv.weakColoring.hasPropertyB ? 'good' : 'warn',
        witnessKey: 'weakColoring',
        detail: inv.weakColoring.hasPropertyB
          ? 'Admits a valid 2-coloring with no monochromatic edge.'
          : 'No 2-coloring exists (fails Bernstein Property B).',
      },
      {
        key: 'symmetry',
        label: 'Symmetry |Aut(H)|',
        value: `${inv.aut.order ?? 'est.'}`,
        badge: props.isSelfDual ? 'Self-Dual' : null,
        tone: 'info',
        witnessKey: 'aut',
        detail: `${inv.aut.vertexOrbits?.length || 0} vertex orbit(s) under isomorphism group.`,
      },
      {
        key: 'topology',
        label: 'Nerve Homology β',
        value: `(${inv.nerve.betti.join(', ')})`,
        badge: `χ_E = ${inv.nerve.eulerChar}`,
        tone: 'info',
        detail: `GYO α-Acyclic: ${inv.gyo.isAlphaAcyclic ? 'Yes' : 'No'} · VC-dim = ${inv.vc.value}`,
      },
    ];

    return {
      summary: `${hg.numVertices}V · ${hg.numEdges}E · ν=${inv.nu} · τ=${inv.tau} · |Aut|=${inv.aut.order ?? 'est.'}`,
      items,
      raw: inv,
    };
  },

  toSoundproofSpec(instance) {
    const hg = instance?.data;
    const primal = buildSoundproofForMatrix(hg, { isDual: false });
    const dual = hg?.dual ? buildSoundproofForMatrix(hg, { isDual: true }) : null;
    return normalizeSoundproofSpec({
      ...primal,
      dualSpec: dual,
    });
  },

  toCanonicalExchange(instance) {
    const hg = instance?.data || {};
    const m = normalizeBinaryMatrix(hg.matrix || []);
    const numE = m.length;
    const numV = numE > 0 ? m[0].length : 0;
    const rowLabels = hg.edgeLabels || Array.from({ length: numE }, (_, i) => `e${i + 1}`);
    const colLabels = hg.vertexLabels || Array.from({ length: numV }, (_, j) => `v${j + 1}`);
    const adjacencyMatrix = incidenceToAdjacency(m);

    return {
      name: instance.name || hg.name || 'Hypergraph',
      structureId: HYPERGRAPH_PLUGIN_ID,
      incidenceMatrix: m,
      rowLabels,
      colLabels,
      adjacencyMatrix,
      payload: {
        id: hg.id,
        word: hg.word,
        source: hg.source,
      },
    };
  },

  fromCanonicalExchange(exchange, { filename = '' } = {}) {
    let m = normalizeBinaryMatrix(exchange?.incidenceMatrix || []);
    if (m.length === 0 && Array.isArray(exchange?.adjacencyMatrix) && exchange.adjacencyMatrix.length > 0) {
      m = adjacencyToIncidence(exchange.adjacencyMatrix);
    }
    const name =
      exchange?.name ||
      (filename ? filename.replace(/\.[^.]+$/, '') : 'Converted Hypergraph');
    const canCanon = m.length <= 3 && (m[0]?.length || 0) <= 7;
    const hg = createHypergraphRecord({
      id: `conv-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 24) || 'hg'}`,
      name,
      matrix: m,
      source: 'database',
      vertexLabels: exchange?.colLabels || null,
      edgeLabels: exchange?.rowLabels || null,
      canonicalize: canCanon,
    });
    return wrapHypergraphRecord(hg, null);
  },

  serialize(instance, format = 'json') {
    const hg = instance?.data;
    if (!hg) return '';
    switch (format) {
      case 'hmetis':
        return exportToHMetis(hg);
      case 'bitstring':
        return exportToBitstring(hg);
      case 'latex-tikz':
        return exportToLatexTikZ(hg);
      case 'sage-hypernetx':
        return exportToSageHyperNetX(hg);
      case 'json':
      default:
        return exportToJSON(hg, { includeInvariants: true });
    }
  },

  deserialize(rawText, { filename = '', preferT0 = false } = {}) {
    const parsed = parseHypergraphDatabase(rawText, { filename });
    const record = preferT0 ? parsed.t0Record : parsed.rawRecord;
    return {
      format: parsed.stats.format,
      instance: wrapHypergraphRecord(record, null),
      meta: parsed.stats,
    };
  },

  getCatalogEntries() {
    return HYPERGRAPH_CATALOG.map((hg) => wrapHypergraphRecord(hg, hg.id));
  },

  getBenchmarkById(id) {
    const b = getBenchmarkById(id);
    return b ? wrapHypergraphRecord(b.record, b.id) : null;
  },

  getById(id) {
    const preset = resolveHypergraphPreset(id);
    if (preset) return preset;
    return wrapHypergraphRecord(getHypergraphById(id), id);
  },
};
