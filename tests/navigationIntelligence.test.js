import test from 'node:test';
import assert from 'node:assert/strict';

import {
  NAV_NODES,
  NAV_HYPEREDGES,
  buildHypergraphTransitionMatrix,
  computeHypergraphPPR,
  resolveCurrentNavNodeId,
  rankNextDestinations,
} from '../src/math/navigationHypergraph.js';
import {
  PERSONA_TOURS,
  HUNTER_GOALS,
  compileNaturalLanguagePrompt,
} from '../src/math/nlNavigator.js';
import { runCounterexampleHuntSync } from '../src/services/tourAgent.js';
import { getHypergraphById, createHypergraphRecord } from '../src/math/hypergraphs.js';

test('Zhou–Huang–Schölkopf hypergraph transition matrix is strictly row-stochastic', () => {
  const P = buildHypergraphTransitionMatrix();
  assert.equal(P.length, NAV_NODES.length);
  assert.ok(NAV_HYPEREDGES.length >= 6);

  for (let u = 0; u < P.length; u += 1) {
    let rowSum = 0;
    for (let v = 0; v < P[u].length; v += 1) {
      assert.ok(P[u][v] >= 0, `Negative entry at (${u}, ${v})`);
      if (u === v) assert.equal(P[u][v], 0, 'No self-loops in hypergraph transition matrix');
      rowSum += P[u][v];
    }
    assert.ok(
      Math.abs(rowSum - 1.0) < 1e-9,
      `Row ${u} (${NAV_NODES[u].id}) sums to ${rowSum}, expected 1.0`
    );
  }
});

test('Personalized Hypergraph PageRank converges to a valid positive probability distribution', () => {
  const restart = new Float64Array(NAV_NODES.length);
  restart[0] = 1; // Home
  const ppr = computeHypergraphPPR(restart);

  let total = 0;
  for (let i = 0; i < ppr.length; i += 1) {
    assert.ok(ppr[i] > 0, `Node ${NAV_NODES[i].id} should be reachable with positive PPR`);
    total += ppr[i];
  }
  assert.ok(Math.abs(total - 1.0) < 1e-6, `PPR distribution sums to ${total}`);
  assert.ok(ppr[0] > 0.25, 'Restart seed node retains highest stationary mass');
});

test('Contextual ranking on Home excludes base portals and surfaces deep Workbench trails', () => {
  const picks = rankNextDestinations({ currentScene: 'Home', limit: 3 });
  assert.equal(picks.length, 3);
  const ids = picks.map((p) => p.id);
  for (const baseId of ['home', 'about', 'contact', 'visitors', 'hypergraphs']) {
    assert.ok(!ids.includes(baseId), `Home signposts should not duplicate base portal '${baseId}'`);
  }
  assert.ok(
    ids.includes('proof-berge') || ids.includes('conj-frankl'),
    `Expected deep Workbench trails on Home, got: ${ids.join(', ')}`
  );
});

test('Contextual triggers boost Berge–Gilmore for Non-Helly Triangle and GYO for uploaded DBs', () => {
  const tri = getHypergraphById('e3-03'); // Non-Helly Triangle
  const nonHellyPicks = rankNextDestinations({
    currentScene: 'Hypergraphs',
    currentSnapshot: { hypergraphId: 'e3-03' },
    currentHypergraph: tri,
    limit: 3,
  });
  assert.equal(resolveCurrentNavNodeId('Hypergraphs', { hypergraphId: 'e3-03' }), 'hg-non-helly');
  assert.ok(
    nonHellyPicks.some((p) => p.id === 'proof-berge' || p.id === 'gallery-non-helly'),
    `Expected Berge–Gilmore or Non-Helly Gallery for e3-03, got: ${nonHellyPicks.map((p) => p.id).join(', ')}`
  );

  const dbRec = createHypergraphRecord({
    id: 'db-sample',
    name: 'Uploaded DB',
    matrix: [
      [1, 1, 0],
      [0, 1, 1],
    ],
    source: 'database',
    canonicalize: false,
  });
  const dbPicks = rankNextDestinations({
    currentScene: 'Hypergraphs',
    currentHypergraph: dbRec,
    limit: 3,
  });
  assert.ok(
    dbPicks.some((p) => p.id === 'proof-gyo'),
    `Expected GYO Acyclicity Proof for uploaded DB, got: ${dbPicks.map((p) => p.id).join(', ')}`
  );
});

test('Novelty damping and live crowd transition blending shift scores cleanly without negatives', () => {
  const freshPicks = rankNextDestinations({
    currentScene: 'About',
    historyEntries: [],
    limit: 3,
  });

  // Repeatedly visiting Visitors should demote Visitors relative to unseen scenes
  const visitedPicks = rankNextDestinations({
    currentScene: 'About',
    historyEntries: [
      { sceneName: 'Visitors' },
      { sceneName: 'Visitors' },
      { sceneName: 'Visitors' },
    ],
    limit: 3,
  });
  const freshVis = freshPicks.find((p) => p.sceneName === 'Visitors')?.score ?? 0;
  const dampVis = visitedPicks.find((p) => p.sceneName === 'Visitors')?.score ?? 0;
  assert.ok(dampVis < freshVis, `Expected novelty damping (${dampVis} < ${freshVis})`);

  // Crowd transition heavily favoring Contact from About
  const crowd = new Map([['About', new Map([['Contact', 50]])]]);
  const crowdPicks = rankNextDestinations({
    currentScene: 'About',
    crowdTransitions: crowd,
    limit: 3,
  });
  for (const p of crowdPicks) {
    assert.ok(p.score >= 0, 'Scores must be non-negative');
  }
  const contactPick = crowdPicks.find((p) => p.sceneName === 'Contact');
  assert.ok(contactPick && contactPick.crowdProb === 1, 'Crowd probability should reflect Contact=1.0');
});

test('LocalSymbolicAgent compiles diverse natural-language prompts into exact tool calls', () => {
  const cases = [
    { input: '110|011|101', expectedTool: 'navigate', matchArg: '110|011|101' },
    { input: 'NOT Helly AND |Aut(H)| >= 6', expectedTool: 'run_boolean_sieve', matchArg: 'NOT Helly' },
    { input: 'show me non-helly non-linear hypergraphs', expectedTool: 'run_boolean_sieve', matchArg: 'NOT Helly AND NOT Linear' },
    { input: 'play 5:4 lissajous with poisson random mode', expectedTool: 'configure_audio', matchArg: 'lissajous' },
    { input: 'give me a data engineering tour', expectedTool: 'start_guided_tour', matchArg: 'data-engineer' },
    { input: 'start math tour', expectedTool: 'start_guided_tour', matchArg: 'mathematician' },
    { input: 'hunt for a helly unbalanced counterexample', expectedTool: 'hunt_counterexample', matchArg: 'helly-unbalanced' },
    { input: 'hunt non-2-colorable hypergraph', expectedTool: 'hunt_counterexample', matchArg: 'non-2-colorable' },
    { input: 'berge gilmore duality proof', expectedTool: 'navigate', matchArg: 'berge-gilmore' },
    { input: 'live kafka visitor stream', expectedTool: 'navigate', matchArg: 'visitors' },
  ];

  for (const c of cases) {
    const plans = compileNaturalLanguagePrompt(c.input);
    assert.ok(plans.length > 0, `No plan compiled for: "${c.input}"`);
    const top = plans[0];
    const matchingCall = top.toolCalls.find((tc) => tc.name === c.expectedTool);
    assert.ok(
      matchingCall,
      `Expected tool '${c.expectedTool}' for "${c.input}", got [${top.toolCalls.map((t) => t.name).join(', ')}]`
    );
    assert.ok(
      JSON.stringify(matchingCall.args).includes(c.matchArg),
      `Expected args for "${c.input}" to contain '${c.matchArg}', got ${JSON.stringify(matchingCall.args)}`
    );
  }

  assert.equal(PERSONA_TOURS.length, 4);
  assert.equal(HUNTER_GOALS.length, 4);
});

test('Autonomous Counterexample Hunter finds verified extremal specimens for all 4 goals', () => {
  const maxGap = runCounterexampleHuntSync('max-gap');
  assert.ok(maxGap.best && maxGap.best.inv.integralityGap >= 2.0, `Expected gap >= 2.0, got ${maxGap.best?.inv?.integralityGap}`);

  const hellyUnbal = runCounterexampleHuntSync('helly-unbalanced');
  assert.ok(
    hellyUnbal.best && hellyUnbal.best.inv.helly.isHelly && !hellyUnbal.best.inv.balancedness.isBalanced,
    `Expected Helly + non-balanced winner, got ${hellyUnbal.best?.hg?.name}`
  );

  const nonKonig4e = runCounterexampleHuntSync('non-konig-4e');
  assert.ok(
    nonKonig4e.best && nonKonig4e.best.hg.numEdges === 4 && !nonKonig4e.best.inv.isKonig,
    `Expected 4-edge non-Konig winner, got ${nonKonig4e.best?.hg?.name}`
  );

  const non2Col = runCounterexampleHuntSync('non-2-colorable');
  assert.ok(
    non2Col.best &&
      !non2Col.best.inv.weakColoring.hasSingletonEdge &&
      !non2Col.best.inv.weakColoring.hasPropertyB,
    `Expected non-2-colorable winner without singletons, got ${non2Col.best?.hg?.name}`
  );
});
