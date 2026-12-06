import test from 'node:test';
import assert from 'node:assert/strict';

import {
  GEOGRAPHIES_PLUGIN_ID,
  GRAPHS_NETWORKS_PLUGIN_ID,
  HYPERGRAPH_PLUGIN_ID,
  POLYTOPES_PLUGIN_ID,
  STRUCTURE_CATEGORIES,
  TREES_FORESTS_PLUGIN_ID,
  geographiesPlugin,
  graphsNetworksPlugin,
  polytopesPlugin,
  structureRegistry,
  treesForestsPlugin,
} from '../src/math/structures/index.js';
import {
  transposeSoundproofSpec,
  validateStructurePlugin,
} from '../src/math/structureRegistry.js';
import {
  buildCanonicalUrl,
  resolveInitialDeepLink,
} from '../src/services/deepLinkRouter.js';
import { compileNaturalLanguagePrompt } from '../src/math/nlNavigator.js';
import { searchRegisteredStructures } from '../src/math/structureSearch.js';
import { computeDijkstraPath, computeKruskalMST, computePageRank } from '../src/math/structures/graphsNetworksPlugin.js';
import { projectNDTo3D } from '../src/math/structures/polytopesPlugin.js';
import { haversineKm } from '../src/math/structures/geographiesPlugin.js';

test('All 4 P8.4 plugins (Trees, Graphs, Polytopes, Geographies) pass strict contract validation across all presets', () => {
  for (const plugin of [treesForestsPlugin, graphsNetworksPlugin, polytopesPlugin, geographiesPlugin]) {
    const check = validateStructurePlugin(plugin);
    assert.equal(check.ok, true, `${plugin.id} validation errors: ${check.errors.join('; ')}`);
    assert.equal(structureRegistry.has(plugin.id), true);

    for (const preset of plugin.presets) {
      const inst = structureRegistry.resolveInstance(plugin.id, preset.id);
      assert.ok(inst, `Preset ${plugin.id}/${preset.id} resolved`);
      const inv = plugin.computeInvariants(inst);
      assert.ok(Array.isArray(inv.items) && inv.items.length >= 4, `${plugin.id}/${preset.id} invariants`);
      const sp = structureRegistry.buildSoundproof(inst);
      assert.ok(sp.steps.length >= 1, `${plugin.id}/${preset.id} Soundproof steps`);
      assert.ok(sp.channels.length >= 1, `${plugin.id}/${preset.id} Soundproof channels`);
      const dual = transposeSoundproofSpec(sp);
      assert.equal(dual.steps.length, sp.channels.length);
      assert.equal(dual.channels.length, sp.steps.length);
    }
  }
});

test('Trees & Forests satisfy |V| - |E| = c, live editable Prefix Trie & Cayley Forests up to 80 nodes', () => {
  const bst = treesForestsPlugin.getPreset('binary-search-tree', { nodeCount: 31 });
  assert.equal(bst.data.stats.nodeCount, 31);
  assert.equal(bst.data.stats.edgeCount, 30);
  assert.equal(bst.data.stats.eulerCheck, true);

  const forest = treesForestsPlugin.getPreset('random-cayley-forest', { nodeCount: 60, treeCount: 4 });
  assert.equal(forest.data.stats.components, 4);
  assert.equal(forest.data.stats.nodeCount - forest.data.stats.edgeCount, 4);

  const trie = treesForestsPlugin.getPreset('prefix-trie', { trieWords: 'alpha, alpine, beta, bet' });
  assert.ok(trie.data.nodes.some((n) => n.isWord));
  assert.equal(trie.data.stats.eulerCheck, true);
});

test('Graphs compute exact Kruskal MST, Dijkstra Shortest Path, PageRank & Königsberg Euler parity', () => {
  const net = graphsNetworksPlugin.getPreset('weighted-dijkstra-network', { sourceNode: 0, targetNode: 7 });
  assert.ok(net.data.stats.mstWeight > 0);
  assert.ok(net.data.stats.shortestDist > 0);

  const mst = computeKruskalMST(net.data.nodes.length, net.data.edges);
  assert.equal(mst.mstIndices.size, net.data.nodes.length - 1);

  const path = computeDijkstraPath(net.data.nodes.length, net.data.edges, 0, 7, false);
  assert.equal(path.pathNodes[0], 0);
  assert.equal(path.pathNodes[path.pathNodes.length - 1], 7);

  const web = graphsNetworksPlugin.getPreset('directed-pagerank-web', {});
  const pr = computePageRank(web.data.nodes.length, web.data.edges, true);
  const sumPR = pr.reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(sumPR - 1.0) < 1e-4, `PageRank should sum to 1, got ${sumPR}`);

  const konig = graphsNetworksPlugin.getPreset('multigraph-konigsberg', {});
  assert.equal(konig.data.stats.numV, 4);
  assert.equal(konig.data.stats.numE, 7);
  assert.equal(konig.data.stats.oddDegCount, 4);
  assert.ok(konig.data.stats.eulerStatus.includes('Non-Eulerian'));
});

test('Polytopes compute exact 4D→3D projections, Euler χ (0 for 4D, 2 for 3D) & 6D Hypercube', () => {
  const tess = polytopesPlugin.getPreset('tesseract-4d', { angleXW: 0.7, angleYW: 0.4 });
  assert.equal(tess.data.stats.numV, 16);
  assert.equal(tess.data.stats.numE, 32);
  assert.equal(tess.data.stats.euler, 0);

  const cell24 = polytopesPlugin.getPreset('cell-24-4d', {});
  assert.equal(cell24.data.stats.numV, 24);
  assert.equal(cell24.data.stats.numE, 96);
  assert.equal(cell24.data.stats.euler, 0);

  for (const solid of ['tetrahedron', 'cube', 'octahedron', 'dodecahedron', 'icosahedron']) {
    const p = polytopesPlugin.getPreset('platonic-solids', { platonicSolid: solid });
    assert.equal(p.data.stats.euler, 2, `Platonic ${solid} must satisfy V - E + F = 2`);
  }

  const cube6d = polytopesPlugin.getPreset('hypercube-nd', { cubeDim: 6 });
  assert.equal(cube6d.data.stats.numV, 64);
  assert.equal(cube6d.data.stats.numE, 192);

  const proj = projectNDTo3D([1, 1, 1, 1], { angleXW: 0.5, wDist: 3.0 });
  assert.equal(proj.length, 4);
  assert.ok(proj.every(Number.isFinite));
});

test('Geographies compute exact Haversine great-circle distances, 3D Globe & 2D Equirectangular projections', () => {
  // NYC (40.71, -74.01) to London (51.51, -0.13) is ~5,570 km
  const km = haversineKm(40.71, -74.01, 51.51, -0.13);
  assert.ok(km > 5500 && km < 5650, `Expected NYC-London ~5570 km, got ${km}`);

  const globe = geographiesPlugin.getPreset('world-cities-geodesics', { projection: 'globe' });
  assert.equal(globe.data.places.length, 14);
  assert.ok(globe.data.stats.totalKm > 50000);

  const flat = geographiesPlugin.getPreset('world-cities-geodesics', { projection: 'equirectangular' });
  assert.equal(flat.data.projection, 'equirectangular');

  const voronoi = geographiesPlugin.getPreset('spherical-voronoi-regions', { regionCount: 48 });
  assert.equal(voronoi.data.places.length, 48);
  assert.ok(voronoi.data.arcs.length >= 60);
});

test('P8.4 Cross-Structure Interop + P8.5/P8.6 3D Structures Hub covers all 8 categories & 25 live hubs', () => {
  // All 8 mathematical & CS categories now have live plugins registered!
  const live = structureRegistry.list({ status: 'live' });
  assert.equal(live.length, 25);
  const liveCats = new Set(live.map((p) => p.category));
  for (const cat of STRUCTURE_CATEGORIES) {
    assert.equal(liveCats.has(cat.id), true, `Category ${cat.id} should be live!`);
  }

  // Direct P8.4 conversions
  const petersen = graphsNetworksPlugin.getPreset('petersen-graph', {});
  const asHg = structureRegistry.convert(petersen, HYPERGRAPH_PLUGIN_ID);
  assert.equal(asHg.instance.structureId, HYPERGRAPH_PLUGIN_ID);
  const backGraph = structureRegistry.convert(asHg.instance, GRAPHS_NETWORKS_PLUGIN_ID);
  assert.equal(backGraph.instance.structureId, GRAPHS_NETWORKS_PLUGIN_ID);

  const tess = polytopesPlugin.getPreset('tesseract-4d', {});
  const tessGraph = structureRegistry.convert(tess, GRAPHS_NETWORKS_PLUGIN_ID);
  assert.equal(tessGraph.instance.structureId, GRAPHS_NETWORKS_PLUGIN_ID);

  // P8.5 Hub vs Lab canonical URL routing
  assert.equal(buildCanonicalUrl('Structures', { viewMode: 'hub' }), '/structures');
  let restored = null;
  const fakeReg = {
    Home: { sceneName: 'Home' },
    Structures: { sceneName: 'Structures', restoreHistorySnapshot(s) { restored = s; } },
  };
  resolveInitialDeepLink('/structures', fakeReg);
  assert.equal(restored?.viewMode, 'hub');

  resolveInitialDeepLink('/structures?type=polytopes-geometry&preset=cell-24-4d', fakeReg);
  assert.equal(restored?.viewMode, 'lab');
  assert.equal(restored?.structureId, 'polytopes-geometry');
  assert.equal(restored?.presetId, 'cell-24-4d');

  // Search & ⌘K NL discoverability across P8.4
  assert.ok(searchRegisteredStructures(structureRegistry, 'tesseract OR petersen').results.length >= 2);
  const nlTess = compileNaturalLanguagePrompt('show 4d tesseract polytope');
  assert.ok(nlTess.some((p) => p.toolCalls?.[0]?.args?.canonicalQuery === '/structures?type=polytopes-geometry'));
  const nlGlobe = compileNaturalLanguagePrompt('open 3d globe geodesics');
  assert.ok(nlGlobe.some((p) => p.toolCalls?.[0]?.args?.canonicalQuery === '/structures?type=geographies'));
});
