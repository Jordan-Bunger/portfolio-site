/**
 * worldMapManifest.js — Pure-JS Extensible 3D Global World Map Manifest
 *
 * Add future Zones 3, 4, 5 by simply appending entries to WORLD_MAP_REGIONS
 * and WORLD_MAP_LINKS; WorldMapModal automatically renders them in miniature 3D
 * with fog-of-war discovery, milestone tracking, and live player/boss/corpse beacons.
 */

import { LEVEL1_LANDMARKS, LEVEL2_TOPOLOGY } from './levelTopology.js';

export const WORLD_MAP_SCALE = 0.017; // World meters -> Miniature 3D Map units (fits full 777m Vertical Slice cleanly!)

export const WORLD_MAP_REGIONS = Object.freeze([
  {
    id: 'sanctuary',
    name: 'SANCTUARY TUNNEL',
    zoneLabel: 'LEVEL 1 · SAFE ENTRY',
    desc: 'Sheltered bioluminescent grotto beneath the South Atoll. Enemies cannot enter.',
    worldPos: [0, -1.6, 23.0],
    fastTravelPos: [0, -1.6, 25.5],
    size: [20, 10, 24],
    shape: 'box',
    colorHex: 0x34d399,
    accent: '#34d399',
    alwaysDiscovered: true,
  },
  {
    id: 'shallows',
    name: 'SHALLOWS & KELP CAVERNS',
    zoneLabel: 'LEVEL 1 · SUNLIT CAVES',
    desc: 'Attunement Shallows Grotto, curving East Kelp Fork Cavern & elevated Sunlight Relic Alcove.',
    worldPos: [20, -1.0, -56.0],
    fastTravelPos: [0, -1.6, 13.5],
    size: [36, 12, 136],
    shape: 'box',
    colorHex: 0x22d3ee,
    accent: '#22d3ee',
    alwaysDiscovered: true,
  },
  {
    id: 'canyon',
    name: 'MID-TRENCH & THERMAL VAULTS',
    zoneLabel: 'LEVEL 1 · KEY GATE & CAVES',
    desc: 'Mid-Trench Hub, Sunken Keystone Vault (-10.5m), Harmonic Piezo Gate, Cracked Quartz Secret Loop & Sentinel Vault.',
    worldPos: [-12, 0.0, -182.0],
    fastTravelPos: [
      LEVEL1_LANDMARKS.midTrenchCheckpoint.x,
      LEVEL1_LANDMARKS.midTrenchCheckpoint.y + 0.8,
      LEVEL1_LANDMARKS.midTrenchCheckpoint.z + 3.5,
    ],
    size: [34, 14, 130],
    shape: 'box',
    colorHex: 0x38bdf8,
    accent: '#38bdf8',
  },
  {
    id: 'cathedral',
    name: 'ABYSSAL CATHEDRAL',
    zoneLabel: 'LEVEL 1 · BOSS ARENA',
    desc: 'Colosseum of VEX-KHAR, THE PIEZO-CONDUIT. Defeating it shatters the Level 2 Rift Seal.',
    worldPos: [
      LEVEL1_LANDMARKS.vexKharArenaCenter.x,
      LEVEL1_LANDMARKS.vexKharArenaCenter.y,
      LEVEL1_LANDMARKS.vexKharArenaCenter.z,
    ],
    fastTravelPos: [0, 0.5, LEVEL1_LANDMARKS.vexKharVeilZ + 6.5],
    size: [46, 18, 46],
    shape: 'cylinder',
    colorHex: 0xf43f5e,
    accent: '#f43f5e',
    bossId: 'boss-vex-khar',
  },
  {
    id: 'land',
    act: 3,
    name: 'VOLCANIC ATOLL LAND',
    zoneLabel: 'ACT III · SURFACE BIOME',
    desc: 'Atoll Sanctuary Forge, Caldera Ridge Stronghold & Aether-Khar Convergence Terrace.',
    worldPos: [-12, 18.5, 8.0],
    fastTravelPos: [0, 17.8, 25.5],
    size: [46, 8, 42],
    shape: 'ring',
    colorHex: 0xf97316,
    accent: '#f97316',
  },
  {
    id: 'air',
    act: 3,
    name: 'STRATOSPHERE SKY SPIRES',
    zoneLabel: 'ACT III · AERIAL BIOME',
    desc: 'Floating crystalline Sky Platforms, wind-shear rings & Tempest Spire Stronghold.',
    worldPos: [14, 46.0, -18.0],
    fastTravelPos: [20, 51.0, -18.0],
    size: [34, 8, 30],
    shape: 'octa',
    colorHex: 0x818cf8,
    accent: '#818cf8',
  },
  {
    id: 'chasm',
    name: 'THE FRACTURE CHASM',
    zoneLabel: 'LEVEL 2 · TWIN-FAULT CAVES',
    desc: 'Deep obsidian labyrinth with Twin-Fault Crossroads, West Sniper Gallery & East Sunken Pit Resonance Pylons.',
    worldPos: [16, -14.0, -430.0],
    fastTravelPos: [
      LEVEL2_TOPOLOGY.chasmEntrance.x,
      LEVEL2_TOPOLOGY.chasmEntrance.y,
      LEVEL2_TOPOLOGY.chasmEntrance.z,
    ],
    size: [28, 18, 224],
    shape: 'box',
    colorHex: 0xa855f7,
    accent: '#a855f7',
  },
  {
    id: 'chasm_rest',
    name: 'CHASM REST CHECKPOINT',
    zoneLabel: 'LEVEL 2 · SAFE VAULT',
    desc: 'Mid-level Rest Vault unlocking SIPHON-03, Droste Shortcut & a secret Cracked Obsidian Seam flank.',
    worldPos: [
      LEVEL2_TOPOLOGY.chasmCheckpoint.x,
      LEVEL2_TOPOLOGY.chasmCheckpoint.y,
      LEVEL2_TOPOLOGY.chasmCheckpoint.z,
    ],
    fastTravelPos: [
      LEVEL2_TOPOLOGY.chasmCheckpoint.x,
      LEVEL2_TOPOLOGY.chasmCheckpoint.y + 0.5,
      LEVEL2_TOPOLOGY.chasmCheckpoint.z + 4.0,
    ],
    size: [34, 14, 34],
    shape: 'cylinder',
    colorHex: 0x5eead4,
    accent: '#5eead4',
  },
  {
    id: 'arbitral_sanctum',
    name: 'THE ARBITRAL SANCTUM',
    zoneLabel: 'LEVEL 2 · FINAL BOSS',
    desc: 'Winding Arbitral Colonnade, Gatekeeper Vault & enclosed Sanctum of KHOR-VEXIS, THE ABYSSAL ARBITER.',
    worldPos: [
      LEVEL2_TOPOLOGY.arbitralSanctum.x,
      LEVEL2_TOPOLOGY.arbitralSanctum.y,
      LEVEL2_TOPOLOGY.arbitralSanctum.z,
    ],
    fastTravelPos: [0, -21.0, LEVEL2_TOPOLOGY.khorVexisVeilZ + 7.5],
    size: [52, 20, 52],
    shape: 'cylinder',
    colorHex: 0xfbbf24,
    accent: '#fbbf24',
    bossId: 'boss-khor-vexis',
  },
]);

/**
 * Isolated floating pocket realm shown cleanly suspended beside the Overworld on the 3D Map.
 */
export const NEXUS_MAP_REGION = Object.freeze({
  id: 'nexus',
  name: 'THE CRYSTALLINE NEXUS',
  zoneLabel: 'POCKET REALM · SAFE HUB',
  desc: 'Suspended silicate sanctuary hosting the 3D Skill Lattice, Sparring Dummy, Resonant Archivist & Boss Echo Conduit.',
  worldPos: [148, 52, -165],
  size: [56, 42, 56],
  shape: 'octa',
  colorHex: 0x5eead4,
  accent: '#5eead4',
  isPocketRealm: true,
});

export function getWorldMapRegions({ includeAct3 = true, includeNexus = true } = {}) {
  const base = includeAct3
    ? WORLD_MAP_REGIONS
    : WORLD_MAP_REGIONS.filter((r) => r.act !== 3);
  return includeNexus ? [...base, NEXUS_MAP_REGION] : [...base];
}

export const WORLD_MAP_LINKS = Object.freeze([
  { from: 'sanctuary', to: 'shallows', kind: 'path' },
  { from: 'shallows', to: 'canyon', kind: 'path' },
  { from: 'canyon', to: 'cathedral', kind: 'path' },
  { from: 'shallows', to: 'land', kind: 'vertical' },
  { from: 'land', to: 'air', kind: 'vertical' },
  { from: 'cathedral', to: 'chasm', kind: 'seal' },
  { from: 'chasm', to: 'chasm_rest', kind: 'path' },
  { from: 'chasm_rest', to: 'arbitral_sanctum', kind: 'path' },
  { from: 'chasm_rest', to: 'sanctuary', kind: 'shortcut' },
  { from: 'sanctuary', to: 'nexus', kind: 'conduit' },
]);

export function computeWorldMilestones(state = {}, { includeAct3 = true } = {}) {
  const drones = Array.isArray(state.unlockedDrones) ? state.unlockedDrones : [];
  const discovered = new Set(state.discoveredZones || ['sanctuary', 'shallows']);
  const list = [
    {
      id: 'ms-bulwark',
      label: 'Unlock BULWARK-01 Drone (Attune Monolith / Clear Shallows)',
      done: drones.includes('bulwark'),
    },
    {
      id: 'ms-vexkhar',
      label: 'Vanquish VEX-KHAR (Unseals Zone 2 + Unlocks STRIKER-02)',
      done: Boolean(state.vexKharDefeated || state.zone2Unlocked || (state.bossDefeats || 0) > 0),
    },
    {
      id: 'ms-chasm',
      label: 'Light Chasm Rest Monolith in Zone 2 (Unlocks SIPHON-03 + Shortcut)',
      done: discovered.has('chasm_rest') || drones.includes('siphon'),
    },
    {
      id: 'ms-khorvexis',
      label: 'Vanquish KHOR-VEXIS (The Arbitral Sanctum)',
      done: Boolean(state.khorVexisDefeated),
    },
  ];
  if (includeAct3) {
    list.push({
      id: 'ms-apex',
      label: 'Vanquish AETHER-KHAR (Tri-Biome Sovereign)',
      done: Boolean(state.rpg?.apexDefeated),
    });
  }
  return list;
}
