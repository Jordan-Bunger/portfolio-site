/**
 * telemetryExport.js — Pure-JS Gameplay & Economy Telemetry Report Builder (JSON / CSV)
 *
 * Computes expected value (EV) of Rare+ drop probability under our weighted loot tables
 * with Bad-Luck Protection (Pity Cap = 4) using exact Markov-chain steady-state math,
 * and formats a recruiter-ready zero-PII JSON or CSV analytics export!
 */

import { ENEMY_LOOT_TABLES, LOOT_PITY_THRESHOLD } from '../systems/RpgEvolutionSystem.js';

/**
 * Computes exact base & pity-adjusted Rare+ drop rate (Markov chain EV) for a zone loot table.
 */
export function computeLootTableExpectedRareRate(zone = 1) {
  const table =
    zone >= 2
      ? ENEMY_LOOT_TABLES.weightedStandard.zone2
      : ENEMY_LOOT_TABLES.weightedStandard.zone1;
  const totalWeight = table.reduce((s, e) => s + e.weight, 0) || 1;
  const rareWeight = table.filter((e) => e.rarity !== 'common').reduce((s, e) => s + e.weight, 0);
  const pBase = rareWeight / totalWeight;
  const q = 1 - pBase;

  // Expected rolls until a Rare+ drop with hard pity cap K = LOOT_PITY_THRESHOLD:
  // E[N] = sum_{i=0}^{K-1} q^i = (1 - q^K) / (1 - q)  (when pBase > 0)
  let expectedRolls = LOOT_PITY_THRESHOLD;
  if (pBase > 0.0001) {
    expectedRolls = (1 - Math.pow(q, LOOT_PITY_THRESHOLD)) / pBase;
  }
  const effectiveRate = 1 / Math.max(1, expectedRolls);
  return {
    baseRarePct: Math.round(pBase * 1000) / 10,
    pityAdjustedRarePct: Math.round(effectiveRate * 1000) / 10,
    pityThreshold: LOOT_PITY_THRESHOLD,
  };
}

/**
 * Builds a clean, zero-PII structured telemetry & economy balance report.
 */
export function buildTelemetryExportReport({
  sessionStats = {},
  progressionState = {},
  botSnap = null,
  codexStats = {},
  objectivesSummary = {},
  kafkaEvents = 0,
  rollingDps = 0,
  parryRate = 0,
} = {}) {
  const lootStats = progressionState.lootStats || {
    totalRolls: 0,
    rareDrops: 0,
    pityTriggers: 0,
    worldPickups: 0,
  };
  const evZ1 = computeLootTableExpectedRareRate(1);
  const evZ2 = computeLootTableExpectedRareRate(2);
  const actualRarePct =
    lootStats.totalRolls > 0
      ? Math.round((lootStats.rareDrops / lootStats.totalRolls) * 1000) / 10
      : 0;

  return {
    schemaVersion: 'silicate-underfluid-telemetry-v1.0',
    exportedAt: new Date().toISOString(),
    piiNotice: 'Zero PII collected. Gameplay & balance telemetry only.',
    profile: {
      currentDepth: progressionState.currentDepth || 1,
      deepestDepthCleared: progressionState.deepestDepthCleared || 0,
      playtimeSec: Math.round(progressionState.playtimeSec || 0),
      shards: progressionState.shards || 0,
      bossCores: progressionState.bossCores || 0,
      vexKharDefeated: Boolean(progressionState.vexKharDefeated),
      khorVexisDefeated: Boolean(progressionState.khorVexisDefeated),
      unlockedDrones: progressionState.unlockedDrones || [],
      discoveredZones: progressionState.discoveredZones || [],
    },
    combat: {
      rollingDps10s: Number(rollingDps || 0),
      parries: Number(sessionStats.parries || 0),
      parryAttempts: Number(sessionStats.parryAttempts || 0),
      parryRatePct: Number(parryRate || 0),
      iframeDodges: Number(sessionStats.dodges || 0),
      hostilesFractured: Number(sessionStats.kills || 0),
      bossesDefeated: Number(sessionStats.bossKills || 0),
      pilotMode: botSnap?.mode || 'human',
      tasElapsedSec: botSnap?.mode === 'tas' ? Number((botSnap.tasElapsed || 0).toFixed(2)) : null,
      tasSplits: Array.isArray(botSnap?.splits) ? botSnap.splits : [],
    },
    economyAndLoot: {
      totalDropRolls: lootStats.totalRolls,
      rareOrBetterDrops: lootStats.rareDrops,
      actualRareRatePct: actualRarePct,
      expectedZone1RarePctWithPity: evZ1.pityAdjustedRarePct,
      expectedZone2RarePctWithPity: evZ2.pityAdjustedRarePct,
      pityCapThreshold: LOOT_PITY_THRESHOLD,
      pityTriggers: lootStats.pityTriggers,
      currentPityCounter: progressionState.lootPityCount || 0,
      worldRelicsRecovered: lootStats.worldPickups,
      hiddenCachesClaimed: (progressionState.claimedCaches || []).length,
      deterministicMilestonesClaimed: (progressionState.claimedMilestones || []).length,
    },
    progressionCoverage: {
      codexDiscovered: codexStats.discovered || 0,
      codexMastered: codexStats.mastered || 0,
      codexTotal: codexStats.total || 0,
      objectivesCompleted: objectivesSummary.completedCount || 0,
      objectivesTotal: objectivesSummary.totalCount || 0,
    },
    streamingPipeline: {
      kafkaDemoEventsRecorded: Number(kafkaEvents || 0),
    },
  };
}

/**
 * Flattens a telemetry report into RFC-4180 CSV rows (metric,category,value) for spreadsheets/BI tools.
 */
export function telemetryReportToCsv(report) {
  const rows = [['category', 'metric', 'value']];
  const pushSection = (cat, obj) => {
    for (const [k, v] of Object.entries(obj || {})) {
      const val = Array.isArray(v) ? v.join('|') : v === null || v === undefined ? '' : String(v);
      const safe = val.includes(',') || val.includes('"') ? `"${val.replace(/"/g, '""')}"` : val;
      rows.push([cat, k, safe]);
    }
  };
  pushSection('meta', {
    schemaVersion: report.schemaVersion,
    exportedAt: report.exportedAt,
  });
  pushSection('profile', report.profile);
  pushSection('combat', { ...report.combat, tasSplits: (report.combat?.tasSplits || []).length });
  pushSection('economyAndLoot', report.economyAndLoot);
  pushSection('progressionCoverage', report.progressionCoverage);
  pushSection('streamingPipeline', report.streamingPipeline);
  return rows.map((r) => r.join(',')).join('\n');
}
