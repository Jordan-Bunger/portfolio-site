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
import { NavigatorToolRuntime } from '../src/services/navigatorTools.js';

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
    { input: 'open 3d site atlas', expectedTool: 'navigate', matchArg: '?scene=atlas' },
    { input: 'show future roadmap', expectedTool: 'navigate', matchArg: '?scene=atlas&filter=future' },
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

test('NavigatorToolRuntime defaults to Cloud Run Live Agent and falls back gracefully offline', async () => {
  const runtime = new NavigatorToolRuntime();
  assert.equal(runtime.mode, 'live');

  const visited = [];
  const fakeVisitors = { sceneName: 'Visitors' };
  const fakeAbout = { sceneName: 'About' };
  runtime.bind({
    sceneManager: {
      activeScene: { sceneName: 'Home' },
      navigateTo(target) {
        visited.push(target.sceneName);
        this.activeScene = target;
      },
    },
    sceneRegistry: {
      Home: { sceneName: 'Home' },
      Visitors: fakeVisitors,
      About: fakeAbout,
    },
  });

  // Unconfigured VITE_AGENT_API_URL -> seamless Local Symbolic fallback
  runtime.setAgentApiUrlOverride('');
  const fallbackRes = await runtime.runPrompt('Fly to Visitors');
  assert.equal(fallbackRes.ok, true);
  assert.equal(fallbackRes.fallback, true);
  assert.equal(fallbackRes.provider, 'local');
  assert.equal(fallbackRes.navigated, true);
  assert.deepEqual(visited, ['Visitors']);

  // Configured Cloud Run endpoint -> executes /chat, stores SQL trace, runs client_actions, maintains 6-msg history
  runtime.setAgentApiUrlOverride('https://portfolio-agent.example.run.app');
  const origFetch = globalThis.fetch;
  let capturedBody = null;
  globalThis.fetch = async (url, init) => {
    assert.equal(url, 'https://portfolio-agent.example.run.app/chat');
    capturedBody = JSON.parse(init.body);
    return {
      ok: true,
      status: 200,
      async json() {
        return {
          ok: true,
          answer: 'BigQuery logged 84 events across 19 sessions in the last 7 days.',
          model: 'gemini-2.5-flash',
          latency_ms: 215,
          tool_traces: [
            {
              tool: 'query_bigquery_stats',
              kind: 'server',
              ok: true,
              args: { metric: 'summary', days: 7 },
              sql: 'SELECT COUNT(*) FROM `hyperspace-393119.portfolio_analytics.clickstream_events` WHERE DATE(timestamp) >= DATE_SUB(CURRENT_DATE(), INTERVAL 7 DAY) LIMIT 1',
              row_count: 1,
              bytes_billed: 10485760,
              latency_ms: 92,
              summary: 'Returned 1 row(s) in 92ms.',
            },
          ],
          client_actions: [{ name: 'navigate', args: { canonicalQuery: '?scene=about' } }],
        };
      },
    };
  };

  try {
    const liveRes = await runtime.runPrompt('Summarize live BigQuery traffic');
    assert.equal(liveRes.ok, true);
    assert.equal(liveRes.provider, 'live');
    assert.equal(liveRes.keepOpen, true);
    assert.equal(liveRes.navigated, true);
    assert.equal(capturedBody.current_scene, 'Visitors');
    assert.ok(liveRes.toolTraces.some((t) => t.tool === 'query_bigquery_stats' && t.sql));
    assert.ok(liveRes.toolTraces.some((t) => t.tool === 'navigate' && t.kind === 'client'));
    assert.equal(visited[visited.length - 1], 'About');
    assert.equal(runtime.getChatHistory().length, 2);
  } finally {
    globalThis.fetch = origFetch;
  }
});
