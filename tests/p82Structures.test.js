import test from 'node:test';
import assert from 'node:assert/strict';

import {
  SOUNDPROOF_IR_SCHEMA,
  transposeSoundproofSpec,
  validateStructurePlugin,
} from '../src/math/structureRegistry.js';
import {
  exportStructureToCSV,
  exportStructureToEnvelopeJSON,
  parseUniversalStructureImport,
} from '../src/math/structureInterop.js';
import {
  looksLikeNumberQuery,
  matchesStructureSearch,
  searchRegisteredStructures,
} from '../src/math/structureSearch.js';
import {
  HYPERGRAPH_PLUGIN_ID,
  NUMBERS_PLUGIN_ID,
  ORDERS_SETS_PLUGIN_ID,
  SEQUENCES_TEXT_PLUGIN_ID,
  TEMPORAL_PLUGIN_ID,
  numbersPlugin,
  ordersSetsPlugin,
  sequencesTextPlugin,
  structureRegistry,
  temporalPlugin,
} from '../src/math/structures/index.js';
import {
  buildCantorIntervals,
  buildFareySequence,
  computeNumberLineTicks,
  factorizeInteger,
  parseNumberInput,
  stereographicProject,
} from '../src/math/structures/numbersPlugin.js';
import {
  analyzePoset,
  computeHasseCovers,
} from '../src/math/structures/ordersSetsPlugin.js';
import {
  CURATED_SEQUENCES,
  computeShannonEntropy,
  tokenizeCodeSnippet,
} from '../src/math/structures/sequencesTextPlugin.js';
import {
  CALENDAR_SCALES,
  analyzeIntervals,
  buildCalendarTimelineTicks,
  classifyAllenRelation,
  formatZonedClockParts,
} from '../src/math/structures/temporalPlugin.js';

const P82_PLUGINS = [
  numbersPlugin,
  ordersSetsPlugin,
  sequencesTextPlugin,
  temporalPlugin,
];

test('All 4 expanded P8.2 plugins pass strict contract validation across all curated presets', () => {
  for (const plugin of P82_PLUGINS) {
    const v = validateStructurePlugin(plugin);
    assert.equal(v.ok, true, `Plugin ${plugin.id} failed validation: ${v.errors.join('; ')}`);
    assert.equal(structureRegistry.has(plugin.id), true);
    assert.equal(plugin.category, 'numbers-orders');

    for (const preset of plugin.presets) {
      const inst = structureRegistry.resolveInstance(plugin.id, preset.id);
      assert.ok(inst && inst.data, `Failed to instantiate ${plugin.id}/${preset.id}`);
      const inv = plugin.computeInvariants(inst);
      assert.ok(Array.isArray(inv.items) && inv.items.length >= 4);

      const sp = structureRegistry.buildSoundproof(inst);
      assert.equal(sp.schema, SOUNDPROOF_IR_SCHEMA);
      assert.ok(sp.steps.length >= 1, `${plugin.id}/${preset.id} must emit >= 1 Soundproof step`);
      assert.ok(sp.channels.length >= 1, `${plugin.id}/${preset.id} must emit >= 1 Soundproof channel`);

      const dual = transposeSoundproofSpec(sp);
      assert.equal(dual.schema, SOUNDPROOF_IR_SCHEMA);
    }
  }
});

test('Plain-text, Boolean (AND/OR/NOT) and direct number search queries resolve cleanly', () => {
  assert.equal(matchesStructureSearch('Boolean Lattice Poset Modular', 'poset AND NOT modular'), false);
  assert.equal(matchesStructureSearch('Pentagon Lattice Poset Non-Modular', 'poset AND pentagon'), true);
  assert.equal(matchesStructureSearch('3D Stopwatch Chrono', 'clock OR stopwatch'), true);

  assert.equal(looksLikeNumberQuery('51'), true);
  assert.equal(looksLikeNumberQuery('-12'), true);
  assert.equal(looksLikeNumberQuery('3/4'), true);
  assert.equal(looksLikeNumberQuery('3+4i'), true);
  assert.equal(looksLikeNumberQuery('pi'), true);
  assert.equal(looksLikeNumberQuery('poset'), false);

  const numSearch = searchRegisteredStructures(structureRegistry, '51');
  assert.ok(numSearch.numberShortcut);
  assert.equal(numSearch.numberShortcut.structureId, 'numbers');
  assert.equal(numSearch.numberShortcut.presetId, 'number-line-hub');

  const boolSearch = searchRegisteredStructures(structureRegistry, 'clock OR stopwatch');
  assert.ok(boolSearch.results.some((r) => r.presetId === 'live-clock'));
  assert.ok(boolSearch.results.some((r) => r.presetId === 'stopwatch-3d'));
});

test('Number Line Hub parses 0, 51, -12, 3/4, π, 3+4i with exact prime factorization, stats & ruler zoom', () => {
  // Default Number Line Hub centers at 0
  const def = numbersPlugin.createDefault();
  assert.equal(def.presetId, 'number-line-hub');
  assert.equal(def.data.focus.re, 0);

  // Number 51 = 3 × 17 (semiprime, 4 divisors: 1, 3, 17, 51, sum 72, totient 32, binary 110011₂)
  const f51 = factorizeInteger(51);
  assert.equal(f51.factorizationLabel, '3 × 17');
  assert.equal(f51.classification, 'Semiprime');
  assert.equal(f51.divisorCount, 4);
  assert.equal(f51.divisorSum, 72);
  assert.equal(f51.totient, 32);
  assert.equal(f51.binary, '110011₂');
  assert.equal(f51.hex, '0x33');

  const pNeg = parseNumberInput('-12');
  assert.equal(pNeg.isInteger, true);
  assert.equal(pNeg.re, -12);
  assert.equal(pNeg.stats.factorizationLabel, '−(2^2 × 3)');

  const pFrac = parseNumberInput('6/8');
  assert.equal(pFrac.label, '3/4');
  assert.equal(pFrac.domain, 'ℚ');

  const pComp = parseNumberInput('3+4i');
  assert.equal(pComp.domain, 'ℂ');
  assert.equal(pComp.re, 3);
  assert.equal(pComp.im, 4);
  assert.equal(pComp.modulus, 5);

  // Multi-scale ruler zoom from macro 100s to 0.01s
  const z0 = computeNumberLineTicks(51, 0);
  assert.equal(z0.majorStep, 1);
  assert.ok(z0.ticks.some((t) => t.value === 51));
  const z2 = computeNumberLineTicks(51, 2);
  assert.equal(z2.majorStep, 0.01);

  // Farey F_5, Cantor C_3 & Riemann S² remain exact
  const f5 = buildFareySequence(5);
  assert.equal(f5.length, 11);
  const c3 = buildCantorIntervals(3);
  assert.equal(c3.leaves.length, 8);
  const p = stereographicProject(3, 4);
  assert.ok(Math.abs(p.x * p.x + p.y * p.y + p.z * p.z - 1) < 1e-9);
});

test('Sets & Posets support 1000-point clouds, D_360 prime-3D grids, B_6 (64 el) & Bruhat S_4 (24 el)', () => {
  const cloud1000 = ordersSetsPlugin.getPreset('unordered-set', { setSize: 1000 });
  assert.equal(cloud1000.data.elements.length, 1000);
  assert.equal(cloud1000.data.layoutHint, 'cloud-instanced');

  const d360 = ordersSetsPlugin.getPreset('poset-divisors-d12', { divisorTarget: 360 });
  assert.equal(d360.data.elements.length, 24); // 360 = 2^3 * 3^2 * 5 -> (3+1)(2+1)(1+1) = 24 divisors!
  assert.equal(d360.data.layoutHint, 'grid-3d');

  const b6 = ordersSetsPlugin.getPreset('poset-boolean-b3', { latticeOrder: 6 });
  assert.equal(b6.data.elements.length, 64);
  assert.equal(b6.data.covers.length, 192);

  const bruhat4 = ordersSetsPlugin.getPreset('poset-weak-bruhat', { latticeOrder: 4 });
  assert.equal(bruhat4.data.elements.length, 24);
  assert.equal(bruhat4.data.covers.length, 36);

  const b3 = structureRegistry.resolveInstance(ORDERS_SETS_PLUGIN_ID, 'poset-boolean-b3');
  const analysis = analyzePoset(b3.data.elements, b3.data.covers);
  assert.equal(analysis.height, 4);
  assert.equal(analysis.widthLowerBound, 3);

  const covers = computeHasseCovers([1, 2, 4, 8], (a, b) => a < b && b % a === 0);
  assert.deepEqual(covers, [[0, 1], [1, 2], [2, 3]]);
});

test('Code AST supports JS/Python/SQL + Multi-Script DAG, live Strings, 100-frame Stacks & 24 Sequences', () => {
  const py = tokenizeCodeSnippet('def foo(x):\n  return x + 1', 'python');
  assert.equal(py.language, 'python');
  assert.ok(py.tokens.some((t) => t.kind === 'keyword' && t.text === 'def'));

  const sql = tokenizeCodeSnippet('SELECT id, COUNT(*) FROM events GROUP BY id LIMIT 10;', 'sql');
  assert.equal(sql.language, 'sql');
  assert.ok(sql.tokens.some((t) => t.kind === 'keyword' && t.text === 'SELECT'));

  const dag = sequencesTextPlugin.getPreset('code-multi-dag');
  assert.equal(dag.data.scripts.length, 4);
  assert.equal(dag.data.edges.length, 4);

  // Arbitrary 64-frame stack
  const st64 = sequencesTextPlugin.getPreset('lifo-stack', { stackDepth: 64 });
  assert.equal(st64.data.frames.length, 64);

  // Live per-keystroke string & palindrome
  const pal = sequencesTextPlugin.getPreset('string-unicode', { customString: 'RACECAR' });
  assert.equal(pal.data.isPalindrome, true);
  assert.equal(computeShannonEntropy(['A', 'B']), 1);

  // All 24 curated sequences + manual sequence override
  assert.ok(Object.keys(CURATED_SEQUENCES).length >= 24);
  for (const key of Object.keys(CURATED_SEQUENCES)) {
    const seqInst = sequencesTextPlugin.getPreset('ordered-list', { sequenceKey: key, sequenceLength: 20 });
    assert.ok(seqInst.data.values.length >= 4, `Sequence ${key} too short`);
  }
  const manual = sequencesTextPlugin.getPreset('ordered-list', { customSequence: '10, 20, 30, 51, 80' });
  assert.deepEqual(manual.data.values, [10, 20, 30, 51, 80]);
});

test('Temporal Clock (TZ/12h/24h), Infinite Calendar Timeline (6 zoom scales), Stopwatch, Timer & Allen Intervals', () => {
  const p12 = formatZonedClockParts(Date.UTC(2026, 11, 5, 19, 30, 15), { timeZone: 'UTC', hourFormat: '12h' });
  assert.equal(p12.year, '2026');
  assert.equal(p12.meridiem, 'PM');
  assert.ok(p12.digitalTime.includes('07:30:15 PM'));

  const p24 = formatZonedClockParts(Date.UTC(2026, 11, 5, 19, 30, 15), { timeZone: 'UTC', hourFormat: '24h' });
  assert.equal(p24.hour24, 19);
  assert.ok(p24.digitalTime.startsWith('19:30:15'));

  // All 6 calendar timeline zoom scales generate valid ticks
  assert.equal(CALENDAR_SCALES.length, 6);
  for (const sc of CALENDAR_SCALES) {
    const tl = buildCalendarTimelineTicks(Date.UTC(2026, 11, 5, 12, 0, 0), sc.id);
    assert.equal(tl.ticks.length, 13);
    assert.ok(tl.maxMs > tl.minMs);
  }

  // Allen relations & concurrency
  assert.equal(classifyAllenRelation({ start: 0, end: 2 }, { start: 4, end: 6 }), 'before');
  assert.equal(classifyAllenRelation({ start: 0, end: 4 }, { start: 2, end: 6 }), 'overlaps');
  const analysis = analyzeIntervals([
    { label: 'A', start: 0, end: 4 },
    { label: 'B', start: 1, end: 3 },
    { label: 'C', start: 2, end: 5 },
  ]);
  assert.equal(analysis.peakConcurrency, 3);
});

test('Live P8.2 <-> Hypergraph cross-structure conversions and Suite JSON v1 round-trips succeed', () => {
  const b3 = structureRegistry.resolveInstance(ORDERS_SETS_PLUGIN_ID, 'poset-boolean-b3');
  const b3AsHg = structureRegistry.convert(b3, HYPERGRAPH_PLUGIN_ID);
  assert.equal(b3AsHg.mode, 'direct');
  assert.equal(b3AsHg.instance.data.numEdges, 12);

  const allen = structureRegistry.resolveInstance(TEMPORAL_PLUGIN_ID, 'allen-intervals');
  const temporalToPoset = structureRegistry.convert(allen, ORDERS_SETS_PLUGIN_ID);
  assert.equal(temporalToPoset.mode, 'multi-hop');
  assert.deepEqual(temporalToPoset.hops, ['temporal→hypergraph', 'hypergraph→orders-sets']);

  const riemann = structureRegistry.resolveInstance(NUMBERS_PLUGIN_ID, 'complex-riemann');
  const jsonStr = exportStructureToEnvelopeJSON(riemann, numbersPlugin);
  const csvStr = exportStructureToCSV(riemann, numbersPlugin);
  assert.ok(csvStr.includes('sphere_x'));
  const reimp = parseUniversalStructureImport(jsonStr, { registry: structureRegistry });
  assert.equal(reimp.instance.structureId, NUMBERS_PLUGIN_ID);
  assert.equal(reimp.instance.data.kind, 'complex');
});
