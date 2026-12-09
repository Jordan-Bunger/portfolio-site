import test from 'node:test';
import assert from 'node:assert/strict';

import {
  DATA_AI_TIERS,
  getDataAIGroupById,
} from '../src/data/dataAI/manifest.js';
import { loadDataAIGroupModule } from '../src/data/dataAI/groups/loader.js';
import {
  DATA_AI_NON_EN_LOCALES,
  loadDataAIGroupLocalePack,
  resolveLocalizedTopic,
} from '../src/data/dataAI/locales/loader.js';
import {
  buildDataAISoundproofSpec,
  evaluateTopicChallenge,
  getDefaultTopicParams,
  validateDataAITopicModule,
} from '../src/data/dataAI/engineSchema.js';
import { transposeSoundproofSpec } from '../src/math/structureRegistry.js';
import { compileNaturalLanguagePrompt } from '../src/math/nlNavigator.js';

const EXPECTED_MODELING_TOPICS = [
  'star-vs-snowflake-schemas',
  'slowly-changing-dimensions',
  'fact-granularity-conformed',
  'medallion-lakehouse',
  'iceberg-delta-snapshots',
  'data-vault-tradeoffs',
];

test('P9.2b data-modeling-warehousing group is 6/6 LIVE with valid schemas, simulators, Soundproof IR & 3-tier challenges', async () => {
  const group = getDataAIGroupById('data-modeling-warehousing');
  assert.ok(group);
  assert.equal(group.status, 'live');
  assert.equal(group.liveCount, 6);
  assert.equal(group.totalCount, 6);

  const topics = await loadDataAIGroupModule('data-modeling-warehousing');
  assert.ok(topics);

  for (const id of EXPECTED_MODELING_TOPICS) {
    const topic = topics[id];
    assert.ok(topic, `Missing data-modeling-warehousing topic: ${id}`);
    const v = validateDataAITopicModule(topic);
    assert.equal(v.valid, true, `Schema errors for ${id}: ${v.errors.join('; ')}`);
    assert.equal(topic.sandbox?.runtime, 'duckdb');

    for (const tier of DATA_AI_TIERS) {
      const defaults = getDefaultTopicParams(topic, tier);
      const sim = topic.simulate(defaults, tier);
      assert.ok(Array.isArray(sim.steps) && sim.steps.length >= 5);
      assert.ok(Array.isArray(sim.metrics) && sim.metrics.length >= 5);

      const sp = buildDataAISoundproofSpec(topic, sim, { tier });
      assert.ok(sp.incidenceMatrix.length >= 5);
      const tr = transposeSoundproofSpec(sp);
      assert.equal(tr.incidenceMatrix.length, sp.incidenceMatrix[0].length);
    }
  }
});

test('P9.2b All 6 Data Modeling & Warehousing simulators model accurate domain physics and pass Predict/Fix challenges', async () => {
  const topics = await loadDataAIGroupModule('data-modeling-warehousing');

  // 1. Star vs Snowflake: Star + INT64 surrogate keys beats 3NF Snowflake + natural keys
  const star = topics['star-vs-snowflake-schemas'];
  const badStar = star.simulate({ schemaType: 1, snowflakeDepth: 3, useSurrogateKeys: 0, factMillions: 120, dimScale: 4 }, 'advanced');
  const goodStarParams = { schemaType: 0, snowflakeDepth: 2, useSurrogateKeys: 1, factMillions: 120, dimScale: 4 };
  const goodStar = star.simulate(goodStarParams, 'advanced');
  assert.ok(goodStar.queryMs < badStar.queryMs);
  assert.equal(goodStar.joinHops, 4);
  assert.equal(evaluateTopicChallenge(star.tiers.advanced.challenge, { params: goodStarParams, simResult: goodStar }).correct, true);

  // 2. SCD 1–6: Type 1 leaks history; Type 4 Mini-Dim preserves 100% PIT with <= 1.5x storage
  const scd = topics['slowly-changing-dimensions'];
  const badScd = scd.simulate({ scdType: 0, pitJoinEnabled: 0, historyChanges: 4, rapidAttrChurn: 4 }, 'intermediate');
  assert.ok(badScd.leakedFacts >= 3);
  const type6Params = { scdType: 4, pitJoinEnabled: 1, historyChanges: 4, rapidAttrChurn: 2 };
  assert.equal(
    evaluateTopicChallenge(scd.tiers.intermediate.challenge, { params: type6Params, simResult: scd.simulate(type6Params, 'intermediate') }).correct,
    true
  );
  const type4Params = { scdType: 3, pitJoinEnabled: 1, historyChanges: 4, rapidAttrChurn: 4 };
  assert.equal(
    evaluateTopicChallenge(scd.tiers.advanced.challenge, { params: type4Params, simResult: scd.simulate(type4Params, 'advanced') }).correct,
    true
  );

  // 3. Fact Granularity & Conformed Dims: Direct join inflates header + semi-additive balance trap
  const fact = topics['fact-granularity-conformed'];
  const badFact = fact.simulate({ factType: 1, grainMatch: 0, semiAdditiveSafe: 0, linesPerOrder: 5, snapshotDays: 7 }, 'advanced');
  assert.equal(badFact.revenueInflationPct, 400);
  assert.equal(badFact.balanceErrorPct, 600);
  const goodFactParams = { factType: 1, grainMatch: 1, semiAdditiveSafe: 1, linesPerOrder: 5, snapshotDays: 7 };
  assert.equal(
    evaluateTopicChallenge(fact.tiers.advanced.challenge, { params: goodFactParams, simResult: fact.simulate(goodFactParams, 'advanced') }).correct,
    true
  );

  // 4. Medallion Lakehouse: Quarantine + Incremental MERGE + OPTIMIZE meets SLA
  const med = topics['medallion-lakehouse'];
  const badMed = med.simulate({ incrementalMode: 0, quarantineGate: 0, compactionOn: 0, badRecordPct: 14, numSources: 5 }, 'advanced');
  assert.equal(badMed.slaMet, false);
  const goodMedParams = { incrementalMode: 1, quarantineGate: 1, compactionOn: 1, badRecordPct: 14, numSources: 5 };
  assert.equal(
    evaluateTopicChallenge(med.tiers.advanced.challenge, { params: goodMedParams, simResult: med.simulate(goodMedParams, 'advanced') }).correct,
    true
  );

  // 5. Iceberg & Delta Snapshots: CoW high write amp vs MoR + compaction maintenance
  const ice = topics['iceberg-delta-snapshots'];
  const badIce = ice.simulate({ writeMode: 0, updatePct: 4, concurrentWriters: 4, compactionLag: 1, timeTravelSnap: 4 }, 'intermediate');
  assert.ok(badIce.writeAmpX > 5);
  const morFixed = { writeMode: 1, updatePct: 4, concurrentWriters: 4, compactionLag: 0, timeTravelSnap: 2 };
  assert.equal(
    evaluateTopicChallenge(ice.tiers.intermediate.challenge, { params: morFixed, simResult: ice.simulate(morFixed, 'intermediate') }).correct,
    true
  );
  assert.equal(
    evaluateTopicChallenge(ice.tiers.advanced.challenge, { params: morFixed, simResult: ice.simulate(morFixed, 'advanced') }).correct,
    true
  );

  // 6. Data Vault Tradeoffs: Raw Vault BI bottleneck vs Vault + PIT/Bridge Marts
  const dv = topics['data-vault-tradeoffs'];
  const rawVault = dv.simulate({ vaultPattern: 0, sourceSystems: 5, schemaDriftFreq: 3, auditRequired: 1 }, 'intermediate');
  assert.ok(rawVault.queryJoins >= 15);
  const pitVaultParams = { vaultPattern: 1, sourceSystems: 6, schemaDriftFreq: 5, auditRequired: 1 };
  assert.equal(
    evaluateTopicChallenge(dv.tiers.advanced.challenge, { params: pitVaultParams, simResult: dv.simulate(pitVaultParams, 'advanced') }).correct,
    true
  );
});

test('P9.2b All 7 non-EN lazy locale packs have 100% parity across all 6 data-modeling-warehousing topics', async () => {
  const topics = await loadDataAIGroupModule('data-modeling-warehousing');

  for (const locale of DATA_AI_NON_EN_LOCALES) {
    const pack = await loadDataAIGroupLocalePack('data-modeling-warehousing', locale);
    assert.ok(pack, `Missing locale pack ${locale}`);

    for (const id of EXPECTED_MODELING_TOPICS) {
      const base = topics[id];
      assert.ok(pack[id], `Missing ${id} in data-modeling-warehousing/${locale}.js`);
      const loc = resolveLocalizedTopic(base, pack);
      assert.ok(loc.title && loc.summary);
      assert.equal(loc.params.length, base.params.length);
      assert.equal(loc.architecture.nodes.length, base.architecture.nodes.length);

      for (const tier of DATA_AI_TIERS) {
        const bT = base.tiers[tier];
        const lT = loc.tiers[tier];
        assert.ok(lT.summary && lT.summary.length > 15, `Empty ${locale} summary for ${id}:${tier}`);
        assert.equal(lT.codeLines.length, bT.codeLines.length, `codeLines mismatch ${locale}:${id}:${tier}`);
        assert.ok(lT.challenge.prompt && lT.challenge.successFeedback && lT.challenge.hintFeedback);
        if (bT.challenge.type === 'predict') {
          for (const ch of lT.challenge.choices) {
            assert.ok(ch.label && ch.label.length > 8, `Empty choice label in ${locale}:${id}:${tier}`);
          }
        }
      }
    }
  }
});

test('P9.2b ⌘K NL Navigator routes directly to all 6 Data Modeling & Warehousing topics without breaking Data Cubes', () => {
  const checks = [
    ['star vs snowflake schema surrogate keys', '/data-ai/data-modeling-warehousing/star-vs-snowflake-schemas'],
    ['slowly changing dimensions scd 2 mini-dimension', '/data-ai/data-modeling-warehousing/slowly-changing-dimensions'],
    ['fact granularity chasm trap conformed dims', '/data-ai/data-modeling-warehousing/fact-granularity-conformed'],
    ['medallion lakehouse bronze silver gold quarantine', '/data-ai/data-modeling-warehousing/medallion-lakehouse'],
    ['apache iceberg delta lake merge-on-read time travel', '/data-ai/data-modeling-warehousing/iceberg-delta-snapshots'],
    ['data vault hubs links satellites pit table', '/data-ai/data-modeling-warehousing/data-vault-tradeoffs'],
    ['star schema cube', '/structures?type=data-cubes'],
  ];
  for (const [prompt, expectedPath] of checks) {
    const res = compileNaturalLanguagePrompt(prompt);
    assert.equal(res[0].toolCalls[0].args.canonicalQuery, expectedPath, `NL route mismatch for "${prompt}"`);
  }
});
