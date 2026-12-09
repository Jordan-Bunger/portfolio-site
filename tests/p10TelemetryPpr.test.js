import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SCENES,
  SCENE_CLUSTERS,
  VisitorStreamService,
  sanitizeSubRoute,
} from '../src/services/visitorStream.js';
import {
  NAV_NODES,
  buildHypergraphTransitionMatrix,
  rankNextDestinations,
} from '../src/math/navigationHypergraph.js';

test('P10.3: visitorStream covers all 21 public scenes across 4 disjoint clusters', () => {
  assert.ok(SCENES.length >= 21, `Expected >=21 public scenes, got ${SCENES.length}`);
  const clusterScenes = SCENE_CLUSTERS.flatMap((c) => c.scenes);
  assert.equal(new Set(clusterScenes).size, clusterScenes.length, 'Clusters must be disjoint');
  for (const sc of SCENES) {
    assert.ok(clusterScenes.includes(sc), `Scene ${sc} missing from SCENE_CLUSTERS`);
  }
});

test('P10.3: sanitizeSubRoute enforces strict zero-PII allowlist and rejects emails/traversal', () => {
  assert.equal(
    sanitizeSubRoute('/data-ai/sql-query-internals/joins-execution-plans'),
    '/data-ai/sql-query-internals/joins-execution-plans'
  );
  assert.equal(sanitizeSubRoute('/structures?type=graphs'), '/structures?type=graphs');
  assert.equal(sanitizeSubRoute('user@example.com'), null);
  assert.equal(sanitizeSubRoute('/data-ai/../secret'), null);
  assert.equal(sanitizeSubRoute('has spaces here'), null);
  assert.equal(sanitizeSubRoute(''), null);
});

test('P10.3: VisitorStreamService records full-site transitions, sub_routes & topSubRoutes roll-ups', () => {
  const svc = new VisitorStreamService({ useLiveStream: false });
  const ev = svc.recordLocalEvent('Home', 'DataAITopic', 'scene_enter', {
    subRoute: '/data-ai/sql-query-internals/joins-execution-plans',
  });
  assert.equal(ev.from_scene, 'Home');
  assert.equal(ev.to_scene, 'DataAITopic');
  assert.equal(ev.sub_route, '/data-ai/sql-query-internals/joins-execution-plans');

  const matrix = svc.getTransitionMatrix();
  assert.equal(matrix.get('Home')?.get('DataAITopic'), 1);

  const telemetry = svc.getTelemetry();
  assert.ok(Array.isArray(telemetry.topSubRoutes));
  assert.ok(
    telemetry.topSubRoutes.some(
      (r) => r.sub_route === '/data-ai/sql-query-internals/joins-execution-plans'
    )
  );
});

test('P10.3: NavigationHypergraph transition matrix stays row-stochastic & blends granular sub-route crowd traffic', () => {
  const P = buildHypergraphTransitionMatrix();
  assert.equal(P.length, NAV_NODES.length);
  for (let i = 0; i < P.length; i += 1) {
    let sum = 0;
    for (let j = 0; j < P[i].length; j += 1) sum += P[i][j];
    assert.ok(Math.abs(sum - 1.0) < 1e-6, `Row ${i} (${NAV_NODES[i].id}) sum=${sum} !== 1`);
  }

  const crowd = new Map([['Visitors', new Map([['Structures', 10], ['DataAIGroup', 8]])]]);
  const subRoutes = [
    { sub_route: '/structures?type=polytopes', count: 25 },
    { sub_route: '/data-ai/streaming-pipelines', count: 20 },
  ];
  const ranked = rankNextDestinations({
    currentScene: 'Visitors',
    crowdTransitions: crowd,
    crowdSubRoutes: subRoutes,
    limit: 5,
  });

  assert.equal(ranked.length, 5);
  assert.ok(
    ranked.some((r) => r.id === 'struct-polytopes' || r.id === 'data-ai-streaming'),
    'Granular Structure/Data & AI nodes should surface with live sub-route crowd boost'
  );
});
