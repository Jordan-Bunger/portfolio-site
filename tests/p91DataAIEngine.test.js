import test from 'node:test';
import assert from 'node:assert/strict';

import {
  DATA_AI_GROUPS,
  DATA_AI_TIERS,
  getAllDataAITopics,
  getDataAIGroupById,
  getDataAITopicById,
  getLiveDataAITopics,
} from '../src/data/dataAI/manifest.js';
import {
  buildDataAITopicHyperedges,
  getRelatedPortalsForGroup,
  getRelatedPortalsForTopic,
  rankNextDataAITopics,
} from '../src/data/dataAI/relatedHypergraph.js';
import {
  buildDataAISoundproofSpec,
  evaluateTopicChallenge,
  getDefaultTopicParams,
  validateDataAITopicModule,
} from '../src/data/dataAI/engineSchema.js';
import { loadDataAITopicModule } from '../src/data/dataAI/groups/loader.js';
import {
  DATA_AI_NON_EN_LOCALES,
  loadDataAIGroupLocalePack,
  resolveLocalizedTopic,
} from '../src/data/dataAI/locales/loader.js';
import { dataAIMastery } from '../src/data/dataAI/masteryStore.js';
import { transposeSoundproofSpec } from '../src/math/structureRegistry.js';
import {
  buildCanonicalUrl,
  parseCanonicalQueryString,
} from '../src/services/deepLinkRouter.js';
import { resolveBreadcrumbState } from '../src/math/siteHierarchy.js';
import { resolveSceneHarmony } from '../src/math/ambientHarmony.js';
import { compileNaturalLanguagePrompt } from '../src/math/nlNavigator.js';
import { LOCALE_MESSAGES } from '../src/data/locales/index.js';
import fs from 'node:fs';

test('P9.1 Manifest defines 14 domain groups × 6 topics = 84 unique topics with well-separated 3D hub positions', () => {
  assert.equal(DATA_AI_GROUPS.length, 14);
  const allTopics = getAllDataAITopics();
  assert.equal(allTopics.length, 84);

  const seenGroups = new Set();
  const seenTopicKeys = new Set();
  for (const g of DATA_AI_GROUPS) {
    assert.ok(!seenGroups.has(g.id), `Duplicate group id: ${g.id}`);
    seenGroups.add(g.id);
    assert.equal(g.topics.length, 6, `Group ${g.id} must have 6 topics`);
    assert.ok([1, 2, 3].includes(g.wave));
    assert.equal(g.hubPosition.length, 3);
    for (const t of g.topics) {
      const key = `${t.groupId}/${t.id}`;
      assert.ok(!seenTopicKeys.has(key), `Duplicate topic key: ${key}`);
      seenTopicKeys.add(key);
      assert.ok(DATA_AI_TIERS.includes(t.primaryTier));
    }
  }

  // Pairwise 3D hub node separation check
  for (let i = 0; i < DATA_AI_GROUPS.length; i += 1) {
    for (let j = i + 1; j < DATA_AI_GROUPS.length; j += 1) {
      const a = DATA_AI_GROUPS[i].hubPosition;
      const b = DATA_AI_GROUPS[j].hubPosition;
      const dist = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
      assert.ok(dist > 0.75, `Hub nodes ${DATA_AI_GROUPS[i].id} & ${DATA_AI_GROUPS[j].id} too close: ${dist}`);
    }
  }

  const live = getLiveDataAITopics();
  assert.ok(live.length >= 3, 'Wave 0+ ships at least the 3 flagship topics');
});

test('P9.1 Related-Topics Hypergraph connects prerequisites, siblings, applied topics, and /structures links', () => {
  const hyperedges = buildDataAITopicHyperedges();
  assert.ok(hyperedges.length >= 18);

  for (const t of getLiveDataAITopics()) {
    const portals = getRelatedPortalsForTopic(t.groupId, t.id, { maxPortals: 6 });
    assert.ok(portals.length >= 4, `Expected >= 4 portals for ${t.id}`);
    assert.ok(
      portals.some((p) => p.isStructureLink && p.query.startsWith('/structures?type=')),
      `Expected /structures math foundation link for ${t.id}`
    );
    const groupPortals = getRelatedPortalsForGroup(t.groupId);
    assert.ok(groupPortals.length >= 2);
  }

  const next = rankNextDataAITopics({
    groupId: 'sql-query-internals',
    topicId: 'joins-execution-plans',
    topK: 3,
  });
  assert.equal(next.length, 3);
  assert.ok(next.every((n) => n.query.startsWith('/data-ai/')));
});

test('P9.1 All 3 flagship lazy group modules validate, simulate deterministically across 3 tiers, and evaluate Predict/Fix challenges', async () => {
  const flagships = [
    ['sql-query-internals', 'joins-execution-plans'],
    ['transformers-attention', 'scaled-dot-product-attention'],
    ['retrieval-rag', 'hybrid-rag-pipeline'],
  ];

  for (const [gId, tId] of flagships) {
    const topic = await loadDataAITopicModule(gId, tId);
    assert.ok(topic, `Failed to lazy-load ${gId}/${tId}`);

    const validation = validateDataAITopicModule(topic);
    assert.equal(validation.valid, true, `Schema errors for ${tId}: ${validation.errors.join('; ')}`);

    for (const tier of DATA_AI_TIERS) {
      const defaults = getDefaultTopicParams(topic, tier);
      const sim = topic.simulate(defaults, tier);
      assert.ok(Array.isArray(sim.steps) && sim.steps.length >= 5);
      assert.ok(Array.isArray(sim.metrics) && sim.metrics.length >= 4);

      // Canonical Soundproof IR bridge + 90-degree transpose check
      const sp = buildDataAISoundproofSpec(topic, sim, { tier });
      assert.ok(sp.incidenceMatrix.length >= 5);
      const transposed = transposeSoundproofSpec(sp);
      assert.equal(transposed.incidenceMatrix.length, sp.incidenceMatrix[0].length);
    }
  }

  // Verify real domain physics in simulators + Predict/Fix evaluations
  const sqlTopic = await loadDataAITopicModule('sql-query-internals', 'joins-execution-plans');
  const spilledSim = sqlTopic.simulate({ joinAlgo: 1, leftRows: 20, rightRows: 20, workMemMb: 8 }, 'advanced');
  assert.equal(spilledSim.spilled, true);
  const fixedSqlParams = { joinAlgo: 1, leftRows: 20, rightRows: 20, selectivity: 0.4, workMemMb: 32 };
  const fixedSqlSim = sqlTopic.simulate(fixedSqlParams, 'advanced');
  assert.equal(fixedSqlSim.spilled, false);
  assert.equal(
    evaluateTopicChallenge(sqlTopic.tiers.advanced.challenge, { params: fixedSqlParams, simResult: fixedSqlSim }).correct,
    true
  );

  const attnTopic = await loadDataAITopicModule('transformers-attention', 'scaled-dot-product-attention');
  const unscaled = attnTopic.simulate({ dK: 64, numHeads: 4, temperature: 0.5, causalMask: 1, applyScale: 0 }, 'advanced');
  assert.equal(unscaled.applyScale, false);
  const scaledGood = { dK: 16, numHeads: 4, temperature: 1.0, causalMask: 1, applyScale: 1 };
  const scaledSim = attnTopic.simulate(scaledGood, 'advanced');
  assert.equal(
    evaluateTopicChallenge(attnTopic.tiers.advanced.challenge, { params: scaledGood, simResult: scaledSim }).correct,
    true
  );

  const ragTopic = await loadDataAITopicModule('retrieval-rag', 'hybrid-rag-pipeline');
  const ragGood = { alpha: 0.55, rrfK: 60, topK: 4, efSearch: 48, rerankOn: 1 };
  const ragSim = ragTopic.simulate(ragGood, 'advanced');
  assert.equal(ragSim.recallAtK, 1.0);
  assert.equal(ragSim.precisionAtK, 1.0);
  assert.equal(
    evaluateTopicChallenge(ragTopic.tiers.advanced.challenge, { params: ragGood, simResult: ragSim }).correct,
    true
  );
});

test('P9.1 Lazy per-(group, locale) packs provide 100% 8-locale parity for all 3 flagship topics', async () => {
  const flagships = [
    ['sql-query-internals', 'joins-execution-plans'],
    ['transformers-attention', 'scaled-dot-product-attention'],
    ['retrieval-rag', 'hybrid-rag-pipeline'],
  ];

  for (const [gId, tId] of flagships) {
    const baseTopic = await loadDataAITopicModule(gId, tId);
    for (const locale of DATA_AI_NON_EN_LOCALES) {
      const pack = await loadDataAIGroupLocalePack(gId, locale);
      assert.ok(pack && pack[tId], `Missing locale pack ${gId}/${locale} for ${tId}`);

      const localized = resolveLocalizedTopic(baseTopic, pack);
      assert.ok(localized.title && localized.title !== baseTopic.fallbackTitle || locale === 'en');
      assert.ok(localized.summary && localized.summary.length > 20);
      assert.equal(localized.params.length, baseTopic.params.length);
      assert.equal(localized.architecture.nodes.length, baseTopic.architecture.nodes.length);

      for (const tier of DATA_AI_TIERS) {
        const baseT = baseTopic.tiers[tier];
        const locT = localized.tiers[tier];
        assert.ok(locT.summary && locT.summary.length > 20, `Empty ${locale} summary in ${tId}:${tier}`);
        assert.equal(locT.codeLines.length, baseT.codeLines.length, `codeLines length mismatch ${locale}:${tId}:${tier}`);
        assert.ok(locT.challenge.prompt && locT.challenge.prompt.length > 12);
        assert.ok(locT.challenge.successFeedback && locT.challenge.hintFeedback);
      }
    }
  }
});

test('P9.1 3-level canonical URLs, Breadcrumbs, Ambient Harmony, Mastery Store & ⌘K NL Navigator integrate cleanly', () => {
  // 1. Canonical URL round-trips
  assert.equal(buildCanonicalUrl('DataAIHub', { waveFilter: 2 }), '/data-ai?wave=2');
  const parsedHub = parseCanonicalQueryString('/data-ai?wave=2');
  assert.equal(parsedHub.sceneName, 'DataAIHub');
  assert.equal(parsedHub.wave, '2');

  const grpUrl = buildCanonicalUrl('DataAIGroup', { groupId: 'transformers-attention', tierFilter: 'advanced' });
  assert.equal(grpUrl, '/data-ai/transformers-attention?tier=advanced');
  const parsedGrp = parseCanonicalQueryString(grpUrl);
  assert.equal(parsedGrp.sceneName, 'DataAIGroup');
  assert.equal(parsedGrp.group, 'transformers-attention');
  assert.equal(parsedGrp.tier, 'advanced');

  const topicUrl = buildCanonicalUrl('DataAITopic', {
    groupId: 'retrieval-rag',
    topicId: 'hybrid-rag-pipeline',
    tier: 'intermediate',
    viewMode: 'arch',
    stepIndex: 3,
    tab: 'challenge',
  });
  assert.equal(topicUrl, '/data-ai/retrieval-rag/hybrid-rag-pipeline?tier=intermediate&mode=arch&step=4&tab=challenge');
  const parsedTopic = parseCanonicalQueryString(topicUrl);
  assert.equal(parsedTopic.sceneName, 'DataAITopic');
  assert.equal(parsedTopic.group, 'retrieval-rag');
  assert.equal(parsedTopic.topic, 'hybrid-rag-pipeline');
  assert.equal(parsedTopic.mode, 'arch');
  assert.equal(parsedTopic.step, 3);
  assert.equal(parsedTopic.tab, 'challenge');

  // 2. Breadcrumbs & Ambient Harmony
  const crumbs = resolveBreadcrumbState('DataAITopic', {
    groupId: 'sql-query-internals',
    topicId: 'joins-execution-plans',
    tier: 'advanced',
  });
  assert.equal(crumbs.path[0].id, 'home');
  assert.ok(crumbs.path.some((p) => p.id === 'dataAI'));
  assert.ok(crumbs.hyperedges.some((h) => h.id === 'trail-data-ai'));

  for (const sc of ['DataAIHub', 'DataAIGroup', 'DataAITopic']) {
    const h = resolveSceneHarmony({ sceneName: sc, aestheticId: 'midnight' });
    assert.ok(h && h.padFrequencies.length === 5);
  }

  // 3. Mastery store tracking
  dataAIMastery.reset();
  const { newlySolved, snapshot } = dataAIMastery.recordTierSolved(
    'sql-query-internals',
    'joins-execution-plans',
    'basic'
  );
  assert.equal(newlySolved, true);
  assert.equal(snapshot.masteredCount, 1);
  dataAIMastery.reset();

  // 4. ⌘K NL Navigator prompts
  const p1 = compileNaturalLanguagePrompt('open data and ai encyclopedia');
  assert.equal(p1[0].toolCalls[0].args.canonicalQuery, '/data-ai');
  const p2 = compileNaturalLanguagePrompt('show me scaled dot product attention');
  assert.equal(p2[0].toolCalls[0].args.canonicalQuery, '/data-ai/transformers-attention/scaled-dot-product-attention');
  const p3 = compileNaturalLanguagePrompt('explain hybrid rag pipeline');
  assert.equal(p3[0].toolCalls[0].args.canonicalQuery, '/data-ai/retrieval-rag/hybrid-rag-pipeline');

  // 5. HomeCube PROJECTS hyperedge label includes Data & AI across all 8 locales
  for (const [code, dict] of Object.entries(LOCALE_MESSAGES)) {
    const portalLabel = dict['portal.dataAI'];
    const clusterLabel = dict['portal.clusterProjects'];
    assert.ok(
      clusterLabel && portalLabel && clusterLabel.includes(portalLabel),
      `Locale ${code} portal.clusterProjects must include ${portalLabel} (got: ${clusterLabel})`
    );
  }

  // 6. All 3 Data & AI scenes implement SceneManager's onClick() & resize() contracts
  for (const file of [
    'src/scenes/DataAIHubScene.js',
    'src/scenes/DataAIGroupScene.js',
    'src/scenes/DataAITopicScene.js',
  ]) {
    const src = fs.readFileSync(file, 'utf8');
    assert.ok(src.includes('onClick(raycaster'), `${file} must implement onClick(raycaster, navigate)`);
    assert.ok(src.includes('resize(width, height)'), `${file} must implement resize(width, height)`);
  }
});
