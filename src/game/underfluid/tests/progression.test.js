import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ProgressionStore,
  SKILL_NODES,
  SYNERGY_HYPEREDGES,
  getDepthModifiers,
} from '../systems/ProgressionStore.js';
import { decodeXenoSubtitle } from '../audio/xenolangAudio.js';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

test('ProgressionStore initializes 16 nodes, 5 Synergy Hyperedges, and Level-0 baseline', () => {
  const storage = createMemoryStorage();
  const store = new ProgressionStore({ storage });

  assert.equal(SKILL_NODES.length, 16);
  assert.equal(SYNERGY_HYPEREDGES.length, 5);
  assert.equal(store.isUnlocked('genesis'), true);
  assert.equal(store.getActiveSynergies().length, 0);

  const base = store.computeDerivedStats();
  assert.equal(base.maxIntegrity, 100);
  assert.equal(base.maxCharge, 100);
  assert.equal(base.xenoglossRank, 0);
  assert.equal(base.unlockedCount, 0);
});

test('Unlocking adjacent Tier-1 spokes ignites Synergy Hyperedge and Free Respec refunds 100%', () => {
  const storage = createMemoryStorage();
  const store = new ProgressionStore({ storage });

  store.addShards(500);
  const r1 = store.unlockNode('lattice_1');
  assert.equal(r1.unlocked, true);
  assert.equal(r1.newlyLitSynergies.length, 0);

  const r2 = store.unlockNode('piezo_1');
  assert.equal(r2.unlocked, true);
  assert.equal(r2.newlyLitSynergies.length, 1);
  assert.equal(r2.newlyLitSynergies[0].id, 'syn_piezo_aegis');

  const upgraded = store.computeDerivedStats();
  assert.equal(upgraded.maxIntegrity, 128);
  assert.equal(upgraded.maxCharge, 125);
  assert.equal(upgraded.synergyPiezoAegis, true);

  // Standardized Level-0 Any% baseline ignores upgrades without mutating profile!
  const level0 = store.computeDerivedStats(true);
  assert.equal(level0.maxIntegrity, 100);
  assert.equal(level0.synergyPiezoAegis, false);
  assert.equal(store.state.unlockedNodes.length, 3);

  // Free Respec refunds 100% of spent Shards
  const respec = store.respec();
  assert.equal(respec.refundedShards, 220);
  assert.equal(store.state.shards, 500);
  assert.deepEqual(store.state.unlockedNodes, ['genesis']);
});

test('Boss Core gating & Endless Depth progression work and persist across reloads', () => {
  const storage = createMemoryStorage();
  const store = new ProgressionStore({ storage });

  store.addShards(2000);
  store.unlockNode('xenogloss_1');
  store.unlockNode('xenogloss_2');

  // Keystone blocked without Boss Core
  const blocked = store.canUnlock('xenogloss_3');
  assert.equal(blocked.ok, false);
  assert.equal(blocked.reason, 'insufficient-cores');

  // Defeating Vex-Khar at Depth I awards Boss Core and unlocks Depth II
  const defeat = store.recordBossDefeat(1);
  assert.equal(defeat.bossCores, 1);
  assert.equal(defeat.deepestDepthCleared, 1);
  assert.equal(defeat.nextUnlockedDepth, 2);

  const r3 = store.unlockNode('xenogloss_3');
  assert.equal(r3.unlocked, true);
  assert.equal(store.computeDerivedStats().xenoglossRank, 3);
  assert.equal(store.computeDerivedStats().counterResonanceEnabled, true);

  // Depth II modifiers scale HP, damage, telegraph speed, and shard rewards
  const d2 = getDepthModifiers(2);
  assert.equal(d2.label, 'DEPTH II');
  assert.ok(d2.integrityScale > 1.3);
  assert.ok(d2.shardScale > 1.7);
  assert.ok(d2.telegraphScale < 1.0);

  // Persists cleanly across new ProgressionStore instance
  const reloaded = new ProgressionStore({ storage });
  assert.equal(reloaded.isUnlocked('xenogloss_3'), true);
  assert.equal(reloaded.state.deepestDepthCleared, 1);
  assert.equal(reloaded.state.nexusUnlocked, true);
});

test('4-stage XENOGLOSS decoder transforms subtitles progressively from Rank 0 to Rank 3', () => {
  const sample = {
    speciesId: 'boss',
    speaker: 'VEX-KHAR',
    glyphs: '⯌⫵⟐',
    phonetic: 'tʼχaːn—zʼɪːl!',
    verb: 'SWEEP',
    intent: 'PIEZO-LANCE SWEEP',
    tacticalHint: 'Dive under or Piezo-Deflect beam',
    deepLore: 'Sovereign beam forged from abyssal quartz.',
    isTelegraph: true,
  };

  const r0 = decodeXenoSubtitle(sample, 0);
  assert.equal(r0.intent, '');
  assert.equal(r0.tacticalHint, '');
  assert.equal(r0.counterResonanceCue, false);

  const r1 = decodeXenoSubtitle(sample, 1);
  assert.equal(r1.intent, '[··· SWEEP]');
  assert.equal(r1.tacticalHint, '');

  const r2 = decodeXenoSubtitle(sample, 2);
  assert.equal(r2.intent, 'PIEZO-LANCE SWEEP');
  assert.equal(r2.tacticalHint, 'Dive under or Piezo-Deflect beam');
  assert.equal(r2.deepLore, '');
  assert.equal(r2.counterResonanceCue, false);

  const r3 = decodeXenoSubtitle(sample, 3);
  assert.equal(r3.intent, 'PIEZO-LANCE SWEEP');
  assert.equal(r3.deepLore, 'Sovereign beam forged from abyssal quartz.');
  assert.equal(r3.counterResonanceCue, true);
});
