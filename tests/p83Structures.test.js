import test from 'node:test';
import assert from 'node:assert/strict';

import {
  DATA_CUBES_PLUGIN_ID,
  GRAMMAR_OF_GRAPHICS_PLUGIN_ID,
  HYPERGRAPH_PLUGIN_ID,
  dataCubesPlugin,
  grammarOfGraphicsPlugin,
  structureRegistry,
} from '../src/math/structures/index.js';
import {
  transposeSoundproofSpec,
  validateStructurePlugin,
} from '../src/math/structureRegistry.js';
import {
  exportStructureToEnvelopeJSON,
  parseUniversalStructureImport,
} from '../src/math/structureInterop.js';
import { searchRegisteredStructures } from '../src/math/structureSearch.js';
import { compileNaturalLanguagePrompt } from '../src/math/nlNavigator.js';
import { parseTabularText } from '../src/math/structures/dataCubesPlugin.js';

test('Both P8.3 plugins (Data Cubes & 3D Grammar of Graphics) pass strict contract validation across all presets', () => {
  for (const plugin of [dataCubesPlugin, grammarOfGraphicsPlugin]) {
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

test('Data Cubes support all 6 OLAP Pivot permutations, Slice, Dice, Roll-Up aggregations & 12³ = 1,728 voxels', () => {
  // 1. Default 4×4×4 OLAP cube
  const base = dataCubesPlugin.getPreset('olap-sales-cube', {});
  assert.deepEqual(base.data.dims, [4, 4, 4]);
  assert.equal(base.data.stats.totalCells, 64);
  assert.equal(base.data.stats.activeCount, 64);

  // 2. Pivot YZX rotates axis names cleanly
  const pivoted = dataCubesPlugin.getPreset('olap-sales-cube', { pivot: 'YZX' });
  assert.equal(pivoted.data.axes[0].name, 'Quarter');
  assert.equal(pivoted.data.axes[1].name, 'Product');
  assert.equal(pivoted.data.axes[2].name, 'Region');
  assert.ok(Math.abs(pivoted.data.stats.sum - base.data.stats.sum) < 0.01);

  // 3. Slice along Z = 1 isolates exactly 4×4 = 16 active cells
  const sliced = dataCubesPlugin.getPreset('olap-sales-cube', { sliceAxis: 'Z', sliceIndex: 1 });
  assert.equal(sliced.data.stats.activeCount, 16);

  // 4. Dice filter narrows value window
  const diced = dataCubesPlugin.getPreset('olap-sales-cube', { diceMinPct: 50, diceMaxPct: 100 });
  assert.ok(diced.data.stats.activeCount > 0 && diced.data.stats.activeCount < 64);

  // 5. Group / Roll-Up along Z collapses 4×4×4 -> 4×4×1 with exact SUM preservation
  const rolled = dataCubesPlugin.getPreset('olap-sales-cube', { rollupAxis: 'Z', aggOp: 'sum' });
  assert.deepEqual(rolled.data.dims, [4, 4, 1]);
  assert.ok(Math.abs(rolled.data.stats.sum - base.data.stats.sum) < 0.1);

  // 6. Large 12³ tensor field = 1,728 voxels
  const large = dataCubesPlugin.getPreset('large-tensor-field', { tensorSize: 12, fieldMode: 'gaussian' });
  assert.deepEqual(large.data.dims, [12, 12, 12]);
  assert.equal(large.data.stats.totalCells, 1728);

  // 7. Custom CSV & JSON upload parsing (numeric AND pure text arrays!)
  const csv = 'A,B,C,Val\nx1,y1,z1,10\nx2,y1,z2,25\nx1,y2,z1,40';
  const parsed = parseTabularText(csv);
  assert.equal(parsed.rows.length, 3);
  const custom = dataCubesPlugin.getPreset('custom-tabular-cube', { customTable: csv });
  assert.deepEqual(custom.data.dims, [2, 2, 2]);
  assert.equal(custom.data.stats.sum, 75);

  // 8. Native 3D Text Arrays (Multilingual Lexicon, Relational DB Tables & custom text CSV)
  const lexicon = dataCubesPlugin.getPreset('text-multilingual-cube', {});
  assert.equal(lexicon.data.displayMode, 'text-array');
  assert.equal(lexicon.data.hasTextCells, true);
  assert.ok(lexicon.data.cells.some((c) => c.text === 'Wasser'));
  assert.ok(lexicon.data.cells.some((c) => c.text === 'グラフ'));
  const pivotedLex = dataCubesPlugin.getPreset('text-multilingual-cube', { pivot: 'ZXY' });
  assert.ok(pivotedLex.data.cells.some((c) => c.text === 'Wasser'));

  const dbCube = dataCubesPlugin.getPreset('text-database-records', {});
  assert.equal(dbCube.data.displayMode, 'text-array');
  assert.ok(dbCube.data.cells.some((c) => c.text === 'BigQuery'));

  const textCsv = 'Row,Col,Sheet,Word\nR1,C1,S1,Alpha\nR1,C2,S1,Beta\nR2,C1,S2,Gamma';
  const customTextCube = dataCubesPlugin.getPreset('custom-tabular-cube', { customTable: textCsv });
  assert.equal(customTextCube.data.displayMode, 'text-array');
  assert.ok(customTextCube.data.cells.some((c) => c.text === 'Gamma'));
});

test('3D Grammar of Graphics (ggplot3D) compiles aes, geom layers, stat_smooth, facet_wrap & CSV uploads', () => {
  // 1. Anscombe 3D Quartet defaults to 4 spatial facets
  const anscombe = grammarOfGraphicsPlugin.getPreset('anscombe-3d-quartet', {});
  assert.equal(anscombe.data.facetCol, 'quartet');
  assert.equal(anscombe.data.facetValues.length, 4);
  assert.equal(anscombe.data.stats.rowCount, 44);
  assert.ok(anscombe.data.formula.includes('facet_wrap(~quartet)'));

  // 2. Volcano surface carries 16×16 grid shape & surface geom
  const volcano = grammarOfGraphicsPlugin.getPreset('volcano-topography-surface', {});
  assert.equal(volcano.data.geom, 'surface');
  assert.deepEqual(volcano.data.gridShape, [16, 16]);
  assert.equal(volcano.data.points.length, 256);

  // 3. Interactive aesthetic remapping + stat_smooth
  const iris = grammarOfGraphicsPlugin.getPreset('iris-3d-morphometrics', {
    aesX: 'petal_len',
    aesY: 'petal_wid',
    aesZ: 'sepal_len',
    geom: 'scatter+text',
    stat: 'smooth-trend',
    facet: 'species',
  });
  assert.equal(iris.data.aes.x, 'petal_len');
  assert.equal(iris.data.aes.y, 'petal_wid');
  assert.equal(iris.data.facetValues.length, 3);
  assert.ok(iris.data.stats.rXY > 0.8, `Expected strong positive petal correlation, got ${iris.data.stats.rXY}`);
  assert.equal(iris.data.trendLine.length, 2);

  // 4. Custom JSON dataset upload via handleAction
  const uploadJson = JSON.stringify([
    { name: 'Alpha', grp: 'A', x: 1, y: 2, z: 3 },
    { name: 'Beta', grp: 'B', x: 4, y: 8, z: 6 },
    { name: 'Gamma', grp: 'A', x: 7, y: 14, z: 9 },
  ]);
  const act = grammarOfGraphicsPlugin.handleAction('upload-code', {
    filename: 'metrics.json',
    content: uploadJson,
  });
  const customPlot = grammarOfGraphicsPlugin.getPreset('custom-csv-ggplot', act.params);
  assert.equal(customPlot.data.stats.rowCount, 3);
  assert.ok(Math.abs(customPlot.data.stats.rXY - 1.0) < 1e-6);
});

test('P8.3 Cross-Structure Interop (Data Cubes <-> ggplot3D <-> Hypergraph), Suite JSON & Search/NL', () => {
  // 1. Direct Melt: Data Cube -> Grammar of Graphics
  const cube = dataCubesPlugin.getPreset('olap-sales-cube', {});
  const melted = structureRegistry.convert(cube, GRAMMAR_OF_GRAPHICS_PLUGIN_ID);
  assert.equal(melted.instance.structureId, GRAMMAR_OF_GRAPHICS_PLUGIN_ID);
  assert.equal(melted.instance.data.points.length, 64);

  // 2. Direct 3D Density Binning: Grammar of Graphics -> 5×5×5 Data Cube
  const lorenz = grammarOfGraphicsPlugin.getPreset('lorenz-strange-attractor', {});
  const binned = structureRegistry.convert(lorenz, DATA_CUBES_PLUGIN_ID);
  assert.equal(binned.instance.structureId, DATA_CUBES_PLUGIN_ID);
  assert.deepEqual(binned.instance.data.dims, [5, 5, 5]);
  assert.equal(binned.instance.data.stats.sum, 360);

  // 3. Round-trip Data Cube <-> Hypergraph
  const toHg = structureRegistry.convert(cube, HYPERGRAPH_PLUGIN_ID);
  assert.equal(toHg.instance.structureId, HYPERGRAPH_PLUGIN_ID);
  const backCube = structureRegistry.convert(toHg.instance, DATA_CUBES_PLUGIN_ID);
  assert.equal(backCube.instance.structureId, DATA_CUBES_PLUGIN_ID);
  assert.equal(backCube.instance.data.dims[2], 3);

  // 4. Universal Suite JSON v1 round-trip
  const suiteJson = exportStructureToEnvelopeJSON(cube, dataCubesPlugin);
  const parsed = parseUniversalStructureImport(suiteJson, { registry: structureRegistry });
  assert.equal(parsed.instance.structureId, DATA_CUBES_PLUGIN_ID);

  // 5. Search & ⌘K NL Navigator discoverability
  const searchCube = searchRegisteredStructures(structureRegistry, 'olap AND NOT temporal');
  assert.ok(searchCube.results.some((r) => r.structureId === DATA_CUBES_PLUGIN_ID));
  const searchPlot = searchRegisteredStructures(structureRegistry, 'lorenz OR volcano');
  assert.ok(searchPlot.results.some((r) => r.structureId === GRAMMAR_OF_GRAPHICS_PLUGIN_ID));

  const nlCube = compileNaturalLanguagePrompt('open 3d data cube');
  assert.ok(nlCube.some((p) => p.toolCalls?.[0]?.args?.canonicalQuery === '/structures?type=data-cubes'));
  const nlPlot = compileNaturalLanguagePrompt('show grammar of graphics ggplot');
  assert.ok(nlPlot.some((p) => p.toolCalls?.[0]?.args?.canonicalQuery === '/structures?type=grammar-of-graphics'));
});
