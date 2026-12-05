import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ATLAS_FILTER_MODES,
  SITE_ATLAS_HYPEREDGES,
  SITE_ATLAS_NODES,
  computeAtlasHyperedgeEnvelopes,
  filterAtlasNodes,
  getAtlasHyperedgesForNode,
  getAtlasNodeById,
  getAtlasStats,
  normalizeAtlasFilter,
} from '../src/data/siteAtlas.js';
import {
  buildCanonicalQueryString,
  parseCanonicalQueryString,
} from '../src/services/deepLinkRouter.js';

const VALID_STATUSES = new Set(['shipped', 'active', 'planned', 'backlog']);

test('Site Atlas manifest has unique IDs, valid statuses, crisp 2-line docs, and well-separated 3D positions', () => {
  assert.ok(SITE_ATLAS_NODES.length >= 12, 'Expected comprehensive site atlas nodes');
  const seenIds = new Set();

  for (const node of SITE_ATLAS_NODES) {
    assert.ok(node.id && !seenIds.has(node.id), `Duplicate or missing node id: ${node.id}`);
    seenIds.add(node.id);

    assert.ok(VALID_STATUSES.has(node.status), `Invalid status '${node.status}' for ${node.id}`);
    assert.ok(node.title && node.shortLabel, `Missing title/shortLabel for ${node.id}`);
    assert.ok(
      typeof node.whatItDoes === 'string' && node.whatItDoes.length >= 20,
      `Missing whatItDoes for ${node.id}`
    );
    assert.ok(
      typeof node.howToInteract === 'string' && node.howToInteract.length >= 20,
      `Missing howToInteract for ${node.id}`
    );
    assert.ok(
      Array.isArray(node.position) &&
        node.position.length === 3 &&
        node.position.every((n) => Number.isFinite(n)),
      `Invalid 3D position for ${node.id}`
    );

    // Every non-null, non-empty canonicalQuery must parse cleanly through deepLinkRouter
    if (node.canonicalQuery !== null && node.canonicalQuery !== '') {
      const parsed = parseCanonicalQueryString(node.canonicalQuery);
      assert.ok(
        parsed && parsed.sceneName,
        `Invalid canonicalQuery '${node.canonicalQuery}' on ${node.id}`
      );
    }
  }

  // Ensure no two atlas nodes collide in 3D space
  let minDist = Infinity;
  for (let i = 0; i < SITE_ATLAS_NODES.length; i += 1) {
    for (let j = i + 1; j < SITE_ATLAS_NODES.length; j += 1) {
      const a = SITE_ATLAS_NODES[i].position;
      const b = SITE_ATLAS_NODES[j].position;
      const d = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
      if (d < minDist) minDist = d;
    }
  }
  assert.ok(minDist >= 0.85, `Atlas nodes too close in 3D space: minDist=${minDist.toFixed(3)}`);
});

test('Site Atlas semantic hyperedges reference valid nodes and produce finite PCA 3D envelopes', () => {
  assert.ok(SITE_ATLAS_HYPEREDGES.length >= 4);
  const envelopes = computeAtlasHyperedgeEnvelopes(0.64);
  assert.equal(envelopes.length, SITE_ATLAS_HYPEREDGES.length);

  for (const env of envelopes) {
    assert.ok(env.members.length >= 2, `Hyperedge ${env.id} should contain >= 2 members`);
    for (const memberId of env.members) {
      assert.ok(getAtlasNodeById(memberId), `Hyperedge ${env.id} references unknown node '${memberId}'`);
    }
    assert.ok(env.shape.center.every((v) => Number.isFinite(v)));
    assert.ok(env.shape.radii.every((r) => Number.isFinite(r) && r > 0.3));
  }

  // Every node should belong to at least one semantic hyperedge
  for (const node of SITE_ATLAS_NODES) {
    const parentEdges = getAtlasHyperedgesForNode(node.id);
    assert.ok(parentEdges.length >= 1, `Node ${node.id} is orphaned from semantic hyperedges`);
  }
});

test('Site Atlas filter buckets (All · Shipped · Active · Future) and stats partition cleanly', () => {
  assert.deepEqual(
    ATLAS_FILTER_MODES.map((m) => m.id),
    ['all', 'shipped', 'active', 'future']
  );

  const stats = getAtlasStats();
  const all = filterAtlasNodes('all');
  const shipped = filterAtlasNodes('shipped');
  const active = filterAtlasNodes('active');
  const future = filterAtlasNodes('future');

  assert.equal(all.length, stats.all);
  assert.equal(shipped.length, stats.shipped);
  assert.equal(active.length, stats.active);
  assert.equal(future.length, stats.future);
  assert.equal(shipped.length + active.length + future.length, all.length);
  assert.ok(shipped.length > 0 && active.length > 0 && future.length > 0);
  assert.ok(future.every((n) => n.status === 'planned' || n.status === 'backlog'));
  assert.equal(normalizeAtlasFilter('invalid'), 'all');
});

test('SiteAtlas 1:1 canonical URL (?scene=atlas&filter=&node=) round-trips cleanly', () => {
  const baseUrl = buildCanonicalQueryString('SiteAtlas', { filter: 'all', nodeId: null });
  assert.equal(baseUrl, '?scene=atlas');
  const parsedBase = parseCanonicalQueryString(baseUrl);
  assert.equal(parsedBase.sceneName, 'SiteAtlas');
  assert.equal(parsedBase.filter, null);
  assert.equal(parsedBase.node, null);

  const focusedUrl = buildCanonicalQueryString('SiteAtlas', {
    filter: 'shipped',
    nodeId: 'visitors-pipeline',
  });
  const parsedFocused = parseCanonicalQueryString(focusedUrl);
  assert.equal(parsedFocused.sceneName, 'SiteAtlas');
  assert.equal(parsedFocused.filter, 'shipped');
  assert.equal(parsedFocused.node, 'visitors-pipeline');
});
