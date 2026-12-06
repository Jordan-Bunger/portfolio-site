import test from 'node:test';
import assert from 'node:assert/strict';

import {
  SOUNDPROOF_IR_SCHEMA,
  STRUCTURE_CATEGORIES,
  STRUCTURE_SUITE_SCHEMA,
  StructureRegistry,
  normalizeSoundproofSpec,
  soundproofSpecToIncidenceMatrix,
  transposeSoundproofSpec,
  validateStructurePlugin,
} from '../src/math/structureRegistry.js';
import {
  adjacencyToIncidence,
  exportStructureToAdjacencyCSV,
  exportStructureToCSV,
  exportStructureToEnvelopeJSON,
  exportStructureToIncidenceWord,
  incidenceToAdjacency,
  parseUniversalStructureImport,
} from '../src/math/structureInterop.js';
import {
  HYPERGRAPH_PLUGIN_ID,
  hypergraphPlugin,
} from '../src/math/structures/hypergraphPlugin.js';
import {
  ROADMAP_STRUCTURE_PACKS,
  structureRegistry,
} from '../src/math/structures/index.js';
import { areIsomorphic } from '../src/math/hypergraphs.js';
import {
  buildCanonicalUrl,
  parseCanonicalQueryString,
  resolveInitialDeepLink,
} from '../src/services/deepLinkRouter.js';
import { resolveBreadcrumbState } from '../src/math/siteHierarchy.js';
import { resolveSceneHarmony } from '../src/math/ambientHarmony.js';
import { compileNaturalLanguagePrompt } from '../src/math/nlNavigator.js';

/**
 * Pure-JS Reference Canary Plugin (used to verify pluggability, custom Soundproof IR,
 * direct/multi-hop conversion, and canonical exchange interop for P8.2–P8.4 packs).
 */
function createReferenceGraphPlugin(id = 'canary-graph', category = 'graphs-geometry') {
  return {
    id,
    name: 'Canary Weighted Graph',
    shortName: 'Canary Graph',
    category,
    status: 'live',
    accent: '#c084fc',
    symbol: '◈',
    summary: 'Reference graph plugin for P8.1 registry & interop contract tests.',
    presets: [
      { id: 'tri-3', name: 'Triangle K₃' },
      { id: 'path-3', name: 'Path P₃' },
    ],
    createDefault() {
      return this.getPreset('path-3');
    },
    getPreset(presetId) {
      if (presetId === 'tri-3') {
        return {
          id: 'tri-3',
          structureId: id,
          presetId: 'tri-3',
          name: 'Triangle K₃',
          source: 'preset',
          data: {
            nodes: ['A', 'B', 'C'],
            adjacency: [
              [0, 1, 1],
              [1, 0, 1],
              [1, 1, 0],
            ],
          },
        };
      }
      return {
        id: 'path-3',
        structureId: id,
        presetId: 'path-3',
        name: 'Path P₃',
        source: 'preset',
        data: {
          nodes: ['A', 'B', 'C'],
          adjacency: [
            [0, 1, 0],
            [1, 0, 1],
            [0, 1, 0],
          ],
        },
      };
    },
    computeInvariants(instance) {
      const adj = instance.data.adjacency || [];
      let edgeCount = 0;
      for (let i = 0; i < adj.length; i += 1) {
        for (let j = i + 1; j < adj.length; j += 1) {
          if (adj[i][j] > 0) edgeCount += 1;
        }
      }
      return {
        summary: `${adj.length} nodes · ${edgeCount} edges`,
        items: [
          { key: 'nodes', label: 'Nodes |V|', value: String(adj.length) },
          { key: 'edges', label: 'Edges |E|', value: String(edgeCount) },
        ],
      };
    },
    toSoundproofSpec(instance) {
      const inc = adjacencyToIncidence(instance.data.adjacency);
      return {
        structureId: id,
        instanceId: instance.id,
        title: instance.name,
        axisTimeLabel: 'Graph Edges',
        axisPitchLabel: 'Graph Nodes (Just Ratios)',
        channels: (instance.data.nodes || []).map((n, idx) => ({
          index: idx,
          label: n,
          freqRatio: [1, 5 / 4, 3 / 2, 7 / 4][idx % 4],
        })),
        steps: inc.map((row, rIdx) => ({
          index: rIdx,
          label: `e${rIdx + 1}`,
          durationMult: rIdx % 2 === 0 ? 1 : 0.75,
          voices: row
            .map((v, cIdx) => (v ? { channel: cIdx, weight: 0.9 } : null))
            .filter(Boolean),
        })),
      };
    },
    toCanonicalExchange(instance) {
      const adj = instance.data.adjacency || [];
      return {
        name: instance.name,
        structureId: id,
        adjacencyMatrix: adj,
        incidenceMatrix: adjacencyToIncidence(adj),
        colLabels: instance.data.nodes || [],
        rowLabels: adjacencyToIncidence(adj).map((_, i) => `e${i + 1}`),
      };
    },
    fromCanonicalExchange(exchange) {
      const adj =
        Array.isArray(exchange?.adjacencyMatrix) && exchange.adjacencyMatrix.length > 0
          ? exchange.adjacencyMatrix
          : incidenceToAdjacency(exchange?.incidenceMatrix || [], { binary: true });
      const nodes =
        exchange?.colLabels?.length === adj.length
          ? exchange.colLabels
          : Array.from({ length: adj.length }, (_, i) => `v${i + 1}`);
      return {
        id: `conv-${id}`,
        structureId: id,
        name: exchange?.name || 'Converted Graph',
        source: 'converted',
        data: { nodes, adjacency: adj },
      };
    },
  };
}

test('Plugin contract validation enforces required fields and rejects malformed adapters', () => {
  const valid = validateStructurePlugin(hypergraphPlugin);
  assert.equal(valid.ok, true, `Flagship hypergraph plugin failed validation: ${valid.errors.join(', ')}`);

  const bad = validateStructurePlugin({
    id: 'Invalid ID!',
    name: '',
    category: 'nonexistent',
    presets: [],
  });
  assert.equal(bad.ok, false);
  assert.ok(bad.errors.length >= 5);

  const reg = new StructureRegistry();
  assert.throws(() => reg.register({ id: 'broken' }), /Invalid structure plugin/);
});

test('Flagship T₀ Hypergraph plugin registers cleanly with presets, invariants, Soundproof IR & exports', () => {
  assert.equal(structureRegistry.has(HYPERGRAPH_PLUGIN_ID), true);
  assert.equal(structureRegistry.getDefault()?.id, HYPERGRAPH_PLUGIN_ID);
  assert.equal(STRUCTURE_CATEGORIES.length, 8);
  assert.equal(ROADMAP_STRUCTURE_PACKS.length, 3);

  const def = structureRegistry.resolveInstance(HYPERGRAPH_PLUGIN_ID);
  assert.equal(def.id, 'e2-overlapping');
  assert.equal(def.structureId, HYPERGRAPH_PLUGIN_ID);

  // Verify every curated preset instantiates, computes invariants, and produces valid Soundproof IR
  for (const preset of hypergraphPlugin.presets) {
    const inst = structureRegistry.resolveInstance(HYPERGRAPH_PLUGIN_ID, preset.id);
    assert.ok(inst && inst.data, `Preset ${preset.id} failed to resolve`);
    const inv = hypergraphPlugin.computeInvariants(inst);
    assert.ok(Array.isArray(inv.items) && inv.items.length >= 5);

    const sp = structureRegistry.buildSoundproof(inst);
    assert.equal(sp.schema, SOUNDPROOF_IR_SCHEMA);
    assert.equal(sp.transposable, true);
    assert.ok(sp.steps.length === inst.data.numEdges);
    assert.ok(sp.channels.length === inst.data.numVertices);
    assert.ok(sp.dualSpec, `Preset ${preset.id} should attach dual H* Soundproof IR`);
  }

  // Native serialization smoke checks
  const fano = structureRegistry.resolveInstance(HYPERGRAPH_PLUGIN_ID, 'bench-fano');
  assert.ok(hypergraphPlugin.serialize(fano, 'hmetis').includes('7 7'));
  assert.ok(hypergraphPlugin.serialize(fano, 'latex-tikz').includes('\\begin{tikzpicture}'));
  assert.ok(hypergraphPlugin.serialize(fano, 'sage-hypernetx').includes('import hypernetx as hnx'));
});

test('Generalized Soundproof IR supports arbitrary ratios, weights, durations & exact 90° transpose', () => {
  const customSpec = normalizeSoundproofSpec({
    structureId: 'numbers-demo',
    instanceId: 'harmonic-triad',
    title: 'Harmonic Triad',
    axisTimeLabel: 'Rhythmic Slices',
    axisPitchLabel: 'Just Ratios',
    channels: [
      { index: 0, label: '1/1', freqRatio: 1 },
      { index: 1, label: '5/4', freqRatio: 1.25 },
      { index: 2, label: '3/2', freqRatio: 1.5 },
    ],
    steps: [
      { index: 0, label: 's1', durationMult: 1.5, voices: [{ channel: 0, weight: 1 }, { channel: 1, weight: 0.8 }] },
      { index: 1, label: 's2', durationMult: 0.5, voices: [{ channel: 1, weight: 1 }, { channel: 2, weight: 0.7 }] },
    ],
  });

  assert.equal(customSpec.schema, SOUNDPROOF_IR_SCHEMA);
  assert.deepEqual(soundproofSpecToIncidenceMatrix(customSpec), [
    [1, 1, 0],
    [0, 1, 1],
  ]);

  const transposed = transposeSoundproofSpec(customSpec);
  assert.equal(transposed.axisTimeLabel, 'Just Ratios');
  assert.equal(transposed.axisPitchLabel, 'Rhythmic Slices');
  assert.deepEqual(soundproofSpecToIncidenceMatrix(transposed), [
    [1, 0],
    [1, 1],
    [0, 1],
  ]);

  // Double transpose returns to the exact original incidence matrix!
  const doubleTransposed = transposeSoundproofSpec(transposed);
  assert.deepEqual(
    soundproofSpecToIncidenceMatrix(doubleTransposed),
    soundproofSpecToIncidenceMatrix(customSpec)
  );
});

test('Universal Interop round-trips Suite JSON v1, Labeled Incidence CSV, and Adjacency Matrix CSV', () => {
  const hgInst = structureRegistry.resolveInstance(HYPERGRAPH_PLUGIN_ID, 'e2-overlapping');

  // 1. Suite JSON v1 round-trip
  const envJson = exportStructureToEnvelopeJSON(hgInst, hypergraphPlugin, { includeInvariants: true });
  const envObj = JSON.parse(envJson);
  assert.equal(envObj.schema, STRUCTURE_SUITE_SCHEMA);
  assert.equal(envObj.structureId, HYPERGRAPH_PLUGIN_ID);
  const reimportedJson = parseUniversalStructureImport(envJson, {
    registry: structureRegistry,
    preferredStructureId: HYPERGRAPH_PLUGIN_ID,
  });
  assert.equal(reimportedJson.format, 'Structure Suite JSON (v1)');
  assert.ok(areIsomorphic(reimportedJson.instance.data.matrix, hgInst.data.matrix));

  // 2. Labeled Incidence CSV round-trip
  const incCsv = exportStructureToCSV(hgInst, hypergraphPlugin);
  const reimportedCsv = parseUniversalStructureImport(incCsv, {
    registry: structureRegistry,
    preferredStructureId: HYPERGRAPH_PLUGIN_ID,
  });
  assert.equal(reimportedCsv.format, 'Labeled Incidence CSV');
  assert.ok(areIsomorphic(reimportedCsv.instance.data.matrix, hgInst.data.matrix));

  // 3. 2-Section Adjacency CSV round-trip (exact for 2-uniform simple graph {{1,2},{2,3}})
  const adjCsv = exportStructureToAdjacencyCSV(hgInst, hypergraphPlugin);
  const reimportedAdj = parseUniversalStructureImport(adjCsv, {
    registry: structureRegistry,
    preferredStructureId: HYPERGRAPH_PLUGIN_ID,
  });
  assert.equal(reimportedAdj.format, 'Adjacency Matrix CSV');
  assert.ok(areIsomorphic(reimportedAdj.instance.data.matrix, hgInst.data.matrix));

  // 4. Incidence word matches canonical formal word
  assert.equal(exportStructureToIncidenceWord(hgInst, hypergraphPlugin), '110|011');

  // 5. Pure incidence <-> adjacency helpers
  const adj = incidenceToAdjacency(hgInst.data.matrix);
  assert.deepEqual(adj, [
    [0, 1, 0],
    [1, 0, 1],
    [0, 1, 0],
  ]);
  assert.deepEqual(adjacencyToIncidence(adj), [
    [1, 1, 0],
    [0, 1, 1],
  ]);
});

test('Cross-structure conversion graph supports direct, BFS multi-hop & canonical exchange routing', () => {
  const reg = new StructureRegistry();
  reg.register(hypergraphPlugin);
  const graphA = createReferenceGraphPlugin('canary-graph', 'graphs-geometry');
  const cubeB = createReferenceGraphPlugin('canary-cube', 'data-cubes');
  reg.register(graphA);
  reg.register(cubeB);

  const hgInst = reg.resolveInstance(HYPERGRAPH_PLUGIN_ID, 'e2-overlapping');

  // 1. Canonical Exchange fallback before any explicit converter is registered
  assert.equal(reg.canConvert(HYPERGRAPH_PLUGIN_ID, 'canary-graph'), true);
  const viaExchange = reg.convert(hgInst, 'canary-graph');
  assert.equal(viaExchange.mode, 'canonical-exchange');
  assert.equal(viaExchange.instance.structureId, 'canary-graph');
  assert.deepEqual(viaExchange.instance.data.adjacency, [
    [0, 1, 0],
    [1, 0, 1],
    [0, 1, 0],
  ]);

  // 2. Register directed chain: hypergraph -> canary-graph -> canary-cube, verify BFS multi-hop!
  reg.registerConverter(HYPERGRAPH_PLUGIN_ID, 'canary-graph', {
    label: '2-Section Projection',
    lossy: false,
    convert(inst) {
      return graphA.fromCanonicalExchange(hypergraphPlugin.toCanonicalExchange(inst));
    },
  });
  reg.registerConverter('canary-graph', 'canary-cube', {
    label: 'Tensorize Graph',
    lossy: false,
    convert(inst) {
      return cubeB.fromCanonicalExchange(graphA.toCanonicalExchange(inst));
    },
  });

  const multiHop = reg.convert(hgInst, 'canary-cube');
  assert.equal(multiHop.mode, 'multi-hop');
  assert.deepEqual(multiHop.hops, ['hypergraph→canary-graph', 'canary-graph→canary-cube']);
  assert.equal(multiHop.lossy, false);
  assert.equal(multiHop.instance.structureId, 'canary-cube');

  const targets = reg.listConversionTargets(HYPERGRAPH_PLUGIN_ID);
  assert.equal(targets.length, 2);
});

test('Canonical /structures URLs round-trip cleanly while preserving 100% of ?scene=hypergraphs links', () => {
  // Clean default route
  assert.equal(buildCanonicalUrl('Structures', { structureId: 'hypergraph', presetId: 'e2-overlapping', tab: 'inspect' }), '/structures');

  // Rich parametric /structures route
  const richUrl = buildCanonicalUrl('Structures', {
    structureId: 'hypergraph',
    presetId: 'bench-fano',
    tab: 'soundproof',
    witnessKey: 'tau',
  });
  assert.equal(richUrl, '/structures?preset=bench-fano&tab=soundproof&witness=tau');

  const parsed = parseCanonicalQueryString(richUrl);
  assert.equal(parsed?.sceneName, 'Structures');
  assert.equal(parsed?.rawPreset, 'bench-fano');
  assert.equal(parsed?.tab, 'soundproof');
  assert.equal(parsed?.witness, 'tau');

  // Alias ?scene=structures and ?scene=science
  assert.equal(parseCanonicalQueryString('?scene=structures')?.sceneName, 'Structures');
  assert.equal(parseCanonicalQueryString('?scene=science')?.sceneName, 'Structures');

  // Hydration test via resolveInitialDeepLink
  let restoredSnap = null;
  const fakeRegistry = {
    Home: { sceneName: 'Home' },
    Structures: {
      sceneName: 'Structures',
      restoreHistorySnapshot(snap) {
        restoredSnap = snap;
      },
    },
  };
  const resolved = resolveInitialDeepLink(richUrl, fakeRegistry);
  assert.equal(resolved.sceneName, 'Structures');
  assert.equal(restoredSnap?.presetId, 'bench-fano');
  assert.equal(restoredSnap?.tab, 'soundproof');
  assert.equal(restoredSnap?.witnessKey, 'tau');

  // 100% backward compatibility with legacy ?scene=hypergraphs... deep links
  const legacyParsed = parseCanonicalQueryString('?scene=hypergraphs&id=e3-03&witness=tau&dual=1');
  assert.equal(legacyParsed?.sceneName, 'Hypergraphs');
  assert.equal(legacyParsed?.id, 'e3-03');
  assert.equal(legacyParsed?.witness, 'tau');
  assert.equal(legacyParsed?.dual, true);
});

test('Structures scene integrates cleanly with Breadcrumbs, Ambient Harmony & ⌘K NL Navigator', () => {
  const crumbs = resolveBreadcrumbState('Structures', { name: 'Fano Plane F₇' });
  assert.deepEqual(
    crumbs.path.map((p) => p.fallbackLabel),
    ['Home', 'Projects', 'Structures', 'Fano Plane F₇']
  );
  assert.ok(crumbs.hyperedges.some((e) => e.id === 'trail-duality'));

  const hgCrumbs = resolveBreadcrumbState('Hypergraphs');
  assert.deepEqual(
    hgCrumbs.path.map((p) => p.fallbackLabel),
    ['Home', 'Projects', 'Structures', 'Hypergraphs']
  );

  const harmony = resolveSceneHarmony({ sceneName: 'Structures' });
  assert.equal(harmony.sceneName, 'Structures');
  assert.equal(harmony.padFrequencies.length, 5);

  const plans = compileNaturalLanguagePrompt('open data structures suite');
  assert.ok(plans.length > 0);
  assert.equal(plans[0].toolCalls[0].name, 'navigate');
  assert.equal(plans[0].toolCalls[0].args.canonicalQuery, '/structures');
});
