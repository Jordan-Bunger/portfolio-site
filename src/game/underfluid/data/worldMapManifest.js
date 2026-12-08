/**
 * worldMapManifest.js — Pure-JS Extensible 3D Global World Map Manifest
 *
 * Add future Zones 3, 4, 5 by simply appending entries to WORLD_MAP_REGIONS
 * and WORLD_MAP_LINKS; WorldMapModal automatically renders them in miniature 3D
 * with fog-of-war discovery, milestone tracking, and live player/boss/corpse beacons.
 */

export const WORLD_MAP_SCALE = 0.045; // World meters -> Miniature 3D Map units

export const WORLD_MAP_REGIONS = Object.freeze([
  {
    id: 'sanctuary',
    name: 'SANCTUARY TUNNEL',
    zoneLabel: 'ZONE 1 · SAFE ENTRY',
    desc: 'Sheltered bioluminescent grotto beneath the South Atoll. Enemies cannot enter.',
    worldPos: [0, -1.6, 23.0],
    size: [11, 6, 15],
    shape: 'box',
    colorHex: 0x34d399,
    accent: '#34d399',
    alwaysDiscovered: true,
  },
  {
    id: 'shallows',
    name: 'ATTUNEMENT SHALLOWS',
    zoneLabel: 'ZONE 1 · OPEN BASIN',
    desc: 'Sunlit underfluid bowl with Droste Portal, Resonant Monolith & Shard Stalkers.',
    worldPos: [0, -2.5, 2.0],
    size: [30, 8, 22],
    shape: 'cylinder',
    colorHex: 0x22d3ee,
    accent: '#22d3ee',
    alwaysDiscovered: true,
  },
  {
    id: 'canyon',
    name: 'THERMAL CANYON',
    zoneLabel: 'ZONE 1 · ELEVATED SANCTUARY',
    desc: 'Hydrothermal updraft columns, Basalt Sentinel ridge & Prism Weaver artillery.',
    worldPos: [0, 0.5, -16.0],
    size: [22, 10, 18],
    shape: 'box',
    colorHex: 0x38bdf8,
    accent: '#38bdf8',
  },
  {
    id: 'cathedral',
    name: 'ABYSSAL CATHEDRAL',
    zoneLabel: 'ZONE 1 · BOSS ARENA',
    desc: 'Colosseum of VEX-KHAR, THE PIEZO-CONDUIT. Defeating it shatters the Zone 2 Rift Seal.',
    worldPos: [0, -1.5, -44.0],
    size: [38, 12, 38],
    shape: 'cylinder',
    colorHex: 0xf43f5e,
    accent: '#f43f5e',
    bossId: 'boss-vex-khar',
  },
  {
    id: 'land',
    name: 'VOLCANIC ATOLL LAND',
    zoneLabel: 'ZONE 1 · SURFACE BIOME',
    desc: 'Atoll Sanctuary Forge, Caldera Ridge Stronghold & Aether-Khar Convergence Terrace.',
    worldPos: [-12, 18.5, 8.0],
    size: [46, 5, 42],
    shape: 'ring',
    colorHex: 0xf97316,
    accent: '#f97316',
  },
  {
    id: 'air',
    name: 'STRATOSPHERE SKY SPIRES',
    zoneLabel: 'ZONE 1 · AERIAL BIOME',
    desc: 'Floating crystalline Sky Platforms, wind-shear rings & Tempest Spire Stronghold.',
    worldPos: [14, 46.0, -18.0],
    size: [34, 6, 30],
    shape: 'octa',
    colorHex: 0x818cf8,
    accent: '#818cf8',
  },
  {
    id: 'chasm',
    name: 'THE FRACTURE CHASM',
    zoneLabel: 'ZONE 2 · DEEP TRENCH',
    desc: 'Winding S-curve obsidian gorge plunging 25m deep into pressurized violet vents.',
    worldPos: [0, -13.0, -108.0],
    size: [18, 14, 82],
    shape: 'box',
    colorHex: 0xa855f7,
    accent: '#a855f7',
  },
  {
    id: 'chasm_rest',
    name: 'CHASM REST CHECKPOINT',
    zoneLabel: 'ZONE 2 · SAFE MONOLITH',
    desc: 'Mid-level Rest Beacon unlocking SIPHON-03 and a Droste Shortcut back to Sanctuary.',
    worldPos: [0, -18.5, -158.0],
    size: [22, 9, 18],
    shape: 'cylinder',
    colorHex: 0x5eead4,
    accent: '#5eead4',
  },
  {
    id: 'arbitral_sanctum',
    name: 'THE ARBITRAL SANCTUM',
    zoneLabel: 'ZONE 2 · FINAL BOSS',
    desc: 'Lethal arena of KHOR-VEXIS, THE ABYSSAL ARBITER at the base of the Fracture Chasm.',
    worldPos: [0, -16.5, -228.0],
    size: [44, 16, 44],
    shape: 'cylinder',
    colorHex: 0xfbbf24,
    accent: '#fbbf24',
    bossId: 'boss-khor-vexis',
  },
]);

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
]);

export function computeWorldMilestones(state = {}) {
  const drones = Array.isArray(state.unlockedDrones) ? state.unlockedDrones : [];
  const discovered = new Set(state.discoveredZones || ['sanctuary', 'shallows']);
  return [
    {
      id: 'ms-bulwark',
      label: 'Unlock BULWARK-01 Drone (Attune Monolith / Clear Shallows)',
      done: drones.includes('bulwark'),
    },
    {
      id: 'ms-vexkhar',
      label: 'Vanquish VEX-KHAR (Unseals Zone 2 + Unlocks STRIKER-02)',
      done: Boolean(state.zone2Unlocked || (state.bossDefeats || 0) > 0),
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
    {
      id: 'ms-apex',
      label: 'Vanquish AETHER-KHAR (Tri-Biome Sovereign)',
      done: Boolean(state.rpg?.apexDefeated),
    },
  ];
}
