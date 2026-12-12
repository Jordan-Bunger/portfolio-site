/**
 * objectivesCatalog.js — Pure-JS Hybrid "Diegetic Souls + Expedition Field Log" Objectives
 *
 * Keeps default gameplay HUD clean and atmospheric while giving curious players and
 * reviewers a structured Expedition Log inside the Unified Hub (+ optional 1-line HUD pin).
 */

import { HIDDEN_RESONANCE_CACHES, WORLD_RELIC_PICKUPS } from './levelTopology.js';

export const PRIMARY_OBJECTIVES = Object.freeze([
  {
    id: 'obj-main-attune',
    chapter: 'ACT I · PART 1',
    title: 'Breach the Luminous Kelp Gorge',
    hint: 'Follow the glowing cyan floor seam north past the Shallows toward the Mid-Trench Monolith.',
    lore: 'The ancient basin currents pull north toward a resonant spire singing through the sunlit haze.',
    check: (ctx) =>
      Boolean(
        ctx.vexKharDefeated ||
          ctx.midTrenchShortcutUnlocked ||
          ctx.checkpointZone === 'mid_trench' ||
          ctx.checkpointZone === 'chasm_entry' ||
          ctx.checkpointZone === 'chasm_rest' ||
          ctx.discoveredZones.has('canyon') ||
          ctx.discoveredZones.has('cathedral')
      ),
  },
  {
    id: 'obj-main-vex-khar',
    chapter: 'ACT I · CLIMAX',
    title: 'Silence Vex-Khar, the Piezo-Conduit',
    hint: 'Ascend Thermal Canyon, traverse the crimson Resonance Veil, and shatter the Cathedral Sovereign.',
    lore: 'Behind the opaque crimson veil, a two-phase crystalline leviathan guards the rift to the deep chasm.',
    check: (ctx) => Boolean(ctx.vexKharDefeated),
  },
  {
    id: 'obj-main-chasm',
    chapter: 'ACT II · PART 1',
    title: 'Descend the Fracture Chasm',
    hint: 'Cross the unsealed northern Rift Gate, survive the Abyssal Drop, and light the Chasm Rest Monolith.',
    lore: 'Beyond Vex-Khar’s cathedral, tectonic fault seams plunge 440m into violet abyssal pressure.',
    check: (ctx) =>
      Boolean(
        ctx.khorVexisDefeated ||
          ctx.chasmShortcutUnlocked ||
          ctx.checkpointZone === 'chasm_rest' ||
          ctx.discoveredZones.has('chasm_rest') ||
          ctx.discoveredZones.has('arbitral_sanctum')
      ),
  },
  {
    id: 'obj-main-khor-vexis',
    chapter: 'ACT II · FINALE',
    title: 'Vanquish Khor-Vexis, the Abyssal Arbiter',
    hint: 'Cross the Arbitral Colonnade Bridge, breach the Sanctum Veil, and defeat the 3-phase Arbiter.',
    lore: 'Entombed beneath precursor husks, the dual-bladed judge tests every parry, dodge, and squad synergy.',
    check: (ctx) => Boolean(ctx.khorVexisDefeated),
  },
]);

export const OPTIONAL_DIRECTIVES = Object.freeze([
  {
    id: 'obj-opt-drones',
    title: 'Awaken the Three Squad Constructs',
    clue: 'Deploy Bulwark-01 (Shallows), Striker-02 (Vex-Khar), and Siphon-03 (Chasm Rest Monolith).',
    rewardLabel: '+180 Shards · Squad Link Core',
    rewardShards: 180,
    rewardCoreId: 'core_aegis_link',
    target: 3,
    progress: (ctx) => Math.min(3, ctx.unlockedDrones.length),
  },
  {
    id: 'obj-opt-relics',
    title: 'Recover the 4 World Relic Pickups',
    clue: 'Inspect tall sapphire & violet rarity beams tucked in high arches, spires, and chasm ledges.',
    rewardLabel: '+220 Shards · Caldera Kinetic Core',
    rewardShards: 220,
    rewardCoreId: 'core_kinetic_surge',
    target: WORLD_RELIC_PICKUPS.length,
    progress: (ctx) => Math.min(WORLD_RELIC_PICKUPS.length, ctx.claimedRelics.length),
  },
  {
    id: 'obj-opt-caches',
    title: 'Uncover the 4 Sunken Resonance Caches',
    clue: 'Ride thermal updrafts and inspect off-axis coves across Level 1 and Level 2.',
    rewardLabel: '+240 Shards',
    rewardShards: 240,
    rewardCoreId: null,
    target: HIDDEN_RESONANCE_CACHES.length,
    progress: (ctx) => Math.min(HIDDEN_RESONANCE_CACHES.length, ctx.claimedCaches.length),
  },
  {
    id: 'obj-opt-shortcuts',
    title: 'Link Both Droste Loop Shortcuts',
    clue: 'Activate the Mid-Trench and Chasm Rest Droste conduits to loop seamlessly back to Sanctuary.',
    rewardLabel: '+160 Shards',
    rewardShards: 160,
    rewardCoreId: null,
    target: 2,
    progress: (ctx) =>
      (ctx.midTrenchShortcutUnlocked ? 1 : 0) + (ctx.chasmShortcutUnlocked ? 1 : 0),
  },
  {
    id: 'obj-opt-codex',
    title: 'Master 5 Field Codex Specimens',
    clue: 'Defeat distinct hostile species or sovereigns to decrypt their biometric dossiers.',
    rewardLabel: '+150 Shards · Hydro-Lens Core',
    rewardShards: 150,
    rewardCoreId: 'core_hydro_lens',
    target: 5,
    progress: (ctx) => Math.min(5, ctx.codexMastered),
  },
  {
    id: 'obj-opt-xenogloss',
    title: 'Decipher Xenogloss to Rank II',
    clue: 'Invest in the Xenogloss spoke inside the Crystalline Nexus 3D Skill Lattice.',
    rewardLabel: '+200 Shards',
    rewardShards: 200,
    rewardCoreId: null,
    target: 2,
    progress: (ctx) => Math.min(2, ctx.xenoglossRank),
  },
]);

export function evaluateObjectives(state = {}, { codexMastered = 0, xenoglossRank = 0 } = {}) {
  const ctx = {
    discoveredZones: new Set(state.discoveredZones || []),
    checkpointZone: state.checkpointZone || 'sanctuary',
    vexKharDefeated: Boolean(state.vexKharDefeated),
    khorVexisDefeated: Boolean(state.khorVexisDefeated),
    midTrenchShortcutUnlocked: Boolean(state.midTrenchShortcutUnlocked),
    chasmShortcutUnlocked: Boolean(state.chasmShortcutUnlocked),
    unlockedDrones: Array.isArray(state.unlockedDrones) ? state.unlockedDrones : [],
    claimedCaches: Array.isArray(state.claimedCaches) ? state.claimedCaches : [],
    claimedRelics: Array.isArray(state.claimedRelics) ? state.claimedRelics : [],
    claimedObjectiveRewards: new Set(
      Array.isArray(state.claimedObjectiveRewards) ? state.claimedObjectiveRewards : []
    ),
    codexMastered: Math.max(0, Number(codexMastered || 0)),
    xenoglossRank: Math.max(0, Number(xenoglossRank || 0)),
  };

  let activePrimary = null;
  const primary = PRIMARY_OBJECTIVES.map((obj) => {
    const done = Boolean(obj.check(ctx));
    let status = done ? 'done' : 'locked';
    if (!done && !activePrimary) {
      status = 'active';
      activePrimary = obj;
    }
    return {
      ...obj,
      done,
      status,
    };
  });

  const optional = OPTIONAL_DIRECTIVES.map((dir) => {
    const cur = dir.progress(ctx);
    const done = cur >= dir.target;
    const claimed = ctx.claimedObjectiveRewards.has(dir.id);
    return {
      ...dir,
      current: cur,
      done,
      claimed,
      claimable: done && !claimed,
    };
  });

  const completedCount =
    primary.filter((p) => p.done).length + optional.filter((o) => o.done).length;
  const totalCount = primary.length + optional.length;
  const claimableCount = optional.filter((o) => o.claimable).length;

  const activePin = activePrimary
    ? {
        title: `${activePrimary.chapter} · ${activePrimary.title}`,
        hint: activePrimary.hint,
      }
    : {
        title: 'VERTICAL SLICE COMPLETE · ENDLESS DEPTH',
        hint: 'Claim remaining Field Directives or enter Endless Depth (NG+) via the Crystalline Nexus.',
      };

  return {
    primary,
    optional,
    activePin,
    completedCount,
    totalCount,
    claimableCount,
  };
}
