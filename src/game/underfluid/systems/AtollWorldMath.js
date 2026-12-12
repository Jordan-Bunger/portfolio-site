/**
 * AtollWorldMath — Pure-JS Continuous Vertical Tri-Biome World Geometry & Forces
 *
 * Unifies the existing Underfluid Basin (y <= WATER_SURFACE_Y) with:
 *   - LAND BIOME (Atoll volcanic ring, Central Sanctuary shore, Caldera Ridge Stronghold)
 *   - AIR BIOME  (Floating Sky Spires, Wind-Shear Rings, Thermal Updraft Columns)
 *
 * Pure JS (zero Three.js DOM dependencies) so terrain sampling, biome detection,
 * and environmental force fields are deterministic and unit-testable.
 */

import { LEVEL1_LANDMARKS, LEVEL2_TOPOLOGY } from '../data/levelTopology.js';
import {
  LEVEL1_DUNGEON_GRAPH,
  LEVEL2_DUNGEON_GRAPH,
  findNearestChamber,
} from '../data/dungeonGraph.js';

export const WATER_SURFACE_Y = 14.5;
export const AIR_BIOME_Y = 30.0;
export const WORLD_CEILING_Y = 88.0;
export const WORLD_FLOOR_Y = -6.2;
export const ZONE2_FLOOR_Y = -25.0;
export const ZONE2_GATE_Z = LEVEL2_TOPOLOGY.gateZ;

export const WORLD_BOUNDS = Object.freeze({
  minX: -96.0,
  maxX: 96.0,
  minZ: -764.0,
  maxZ: 54.0,
});

export const ZONE2_LANDMARKS = Object.freeze({
  chasmGate: { x: 0, y: -1.5, z: LEVEL2_TOPOLOGY.gateZ, name: 'CATHEDRAL RIFT GATE' },
  chasmEntrance: LEVEL2_TOPOLOGY.chasmEntrance,
  chasmCheckpoint: LEVEL2_TOPOLOGY.chasmCheckpoint,
  chasmShortcut: LEVEL2_TOPOLOGY.chasmShortcut,
  arbitralSanctum: LEVEL2_TOPOLOGY.arbitralSanctum,
});

export function isInZone2(z) {
  return z < ZONE2_GATE_Z;
}

/**
 * Returns the seabed floor Y at a given Z coordinate:
 * Zone 1 Basin stays at WORLD_FLOOR_Y (-6.2), while Zone 2 descends smoothly
 * down an abyssal trench ramp (z: -316 .. -528) to ZONE2_FLOOR_Y (-25.0)!
 */
export function getZoneFloorY(z) {
  if (z >= LEVEL2_TOPOLOGY.rampStartZ) return WORLD_FLOOR_Y;
  if (z <= LEVEL2_TOPOLOGY.rampEndZ) return ZONE2_FLOOR_Y;
  const span = LEVEL2_TOPOLOGY.rampStartZ - LEVEL2_TOPOLOGY.rampEndZ;
  const t = (LEVEL2_TOPOLOGY.rampStartZ - z) / span;
  const smooth = t * t * (3 - 2 * t);
  return WORLD_FLOOR_Y + (ZONE2_FLOOR_Y - WORLD_FLOOR_Y) * smooth;
}

/**
 * Sheltered Bioluminescent Sanctuary Tunnel carved beneath the South Atoll edge.
 * Players spawn safely inside facing north (-Z) toward the open Attunement Shallows.
 * Enemies cannot aggro, enter, or fire projectiles inside this zone.
 */
export const SANCTUARY_TUNNEL = Object.freeze({
  centerX: 0,
  halfWidth: 5.5,
  minY: -5.4,
  maxY: 3.6,
  minZ: 14.5, // Safe-zone barrier arch threshold
  maxZ: 30.0, // Back sanctuary alcove
});

export const SANCTUARY_SPAWN_POS = Object.freeze({
  x: 0,
  y: -1.6,
  z: 25.5,
});

export function isInSanctuarySafeZone(x, y, z) {
  return (
    Math.abs(x - SANCTUARY_TUNNEL.centerX) <= SANCTUARY_TUNNEL.halfWidth + 0.5 &&
    y >= SANCTUARY_TUNNEL.minY - 1.0 &&
    y <= SANCTUARY_TUNNEL.maxY + 0.8 &&
    z >= SANCTUARY_TUNNEL.minZ &&
    z <= SANCTUARY_TUNNEL.maxZ + 1.2
  );
}

/**
 * Major Landmarks & Strongholds across all 3 Biomes.
 */
export const ATOLL_LANDMARKS = Object.freeze({
  sanctuaryBeacon: {
    id: 'sanctuary-beacon',
    name: 'ATOLL SANCTUARY BEACON',
    biome: 'land',
    x: 0,
    y: 16.4,
    z: 31.0,
    radius: 5.5,
  },
  strongholdFluid: {
    id: 'stronghold-fluid',
    name: 'ABYSSAL VENT STRONGHOLD',
    biome: 'fluid',
    x: 24.0,
    y: -2.2,
    z: -12.0,
    radius: 7.5,
    essenceType: 'hydro',
    catalystType: 'abyssal_pearl',
  },
  strongholdLand: {
    id: 'stronghold-land',
    name: 'CALDERA RIDGE STRONGHOLD',
    biome: 'land',
    x: -34.0,
    y: 22.8,
    z: -8.0,
    radius: 8.5,
    essenceType: 'lithic',
    catalystType: 'caldera_shard',
  },
  strongholdAir: {
    id: 'stronghold-air',
    name: 'SKY SPIRE STRONGHOLD',
    biome: 'air',
    x: 26.0,
    y: 48.0,
    z: -24.0,
    radius: 9.0,
    essenceType: 'aero',
    catalystType: 'tempest_crystal',
  },
  apexArena: {
    id: 'apex-arena',
    name: 'TRI-BIOME CONVERGENCE',
    biome: 'fluid',
    x: 34.0,
    y: 6.0,
    z: 18.0,
    landPos: { x: 34.0, y: 20.5, z: 18.0 },
    airPos: { x: 34.0, y: 46.0, z: 18.0 },
    radius: 18.0,
  },
});

/**
 * Land Island Pads & Volcanic Terraces rising smoothly out of the fluid basin.
 * Positioned around the perimeter of the central underfluid basin so the original
 * Shallows / Thermal Canyon / Abyssal Cathedral route remains completely unobstructed!
 */
export const ATOLL_ISLANDS = Object.freeze([
  // South Sanctuary Atoll (easy breach ramp from Attunement Shallows!)
  { id: 'south-sanctuary', x: 0, z: 32.0, radius: 14.5, peakY: 16.4, flatTop: 0.62 },
  // East Shoreline Terrace (bridges Sanctuary -> Apex Convergence)
  { id: 'east-terrace', x: 34.0, z: 18.0, radius: 15.0, peakY: 19.2, flatTop: 0.56 },
  // West Caldera Ridge (Stronghold 02 — high volcanic plateau)
  { id: 'west-caldera', x: -34.0, z: -8.0, radius: 16.5, peakY: 22.4, flatTop: 0.52 },
  // Southwest Volcanic Causeway (links South Sanctuary <-> West Caldera)
  { id: 'sw-causeway', x: -24.0, z: 16.0, radius: 11.5, peakY: 18.2, flatTop: 0.55 },
  // Northwest Basalt Crag (launch cliff for gliding toward Sky Spire)
  { id: 'nw-crag', x: -28.0, z: -34.0, radius: 12.0, peakY: 25.0, flatTop: 0.45 },
  // Northeast Volcanic Arch Base (launch thermal to Sky Spire)
  { id: 'ne-arch', x: 32.0, z: -26.0, radius: 12.5, peakY: 21.0, flatTop: 0.5 },
]);

/**
 * Floating Crystalline Sky Platforms in the Air Biome (y = 34 .. 62).
 */
export const SKY_PLATFORMS = Object.freeze([
  { id: 'sky-step-south', x: 0, y: 36.0, z: 26.0, radius: 7.2, thickness: 2.2 },
  { id: 'sky-step-west', x: -24.0, y: 41.0, z: -12.0, radius: 7.5, thickness: 2.4 },
  { id: 'sky-spire-main', x: 26.0, y: 46.5, z: -24.0, radius: 11.5, thickness: 3.0 },
  { id: 'sky-ring-north', x: 0.0, y: 54.0, z: -38.0, radius: 8.5, thickness: 2.4 },
  { id: 'sky-crown-east', x: 34.0, y: 43.0, z: 18.0, radius: 9.0, thickness: 2.5 },
]);

/**
 * Massive Tri-Biome Thermal Geysers & Wind-Shear Updraft Columns that connect
 * Fluid -> Land -> Air seamlessly!
 */
export const TRI_BIOME_UPDRAFTS = Object.freeze([
  // South Sanctuary Geyser (launches from Sanctuary shore up to South Sky Step)
  { id: 'thermal-south', x: 8.5, z: 26.0, radius: 3.8, minY: 13.0, maxY: 44.0, strength: 30.0, biome: 'air' },
  // West Caldera Geyser (launches from Caldera Ridge to West Sky Step)
  { id: 'thermal-west', x: -26.0, z: -10.0, radius: 4.0, minY: 18.0, maxY: 50.0, strength: 32.0, biome: 'air' },
  // Northeast Sky-Spire Plume (launches from NE Arch directly to Sky Spire Stronghold)
  { id: 'thermal-ne', x: 29.0, z: -24.0, radius: 4.2, minY: 14.0, maxY: 56.0, strength: 34.0, biome: 'air' },
  // East Convergence Plume (connects Fluid -> Land -> Sky during Apex Boss fight!)
  { id: 'thermal-east', x: 34.0, z: 6.0, radius: 4.2, minY: -5.0, maxY: 52.0, strength: 31.0, biome: 'air' },
  // Central Basin Breach Plume (positioned just east of Sanctuary Tunnel mouth for easy Land ascent)
  { id: 'thermal-breach', x: 10.5, z: 14.2, radius: 3.6, minY: -6.0, maxY: 22.0, strength: 26.0, biome: 'fluid' },
]);

/**
 * Directional Hydro-Currents (underwater) and Wind-Shear Streams (air) that
 * apply physically to player, drones, enemies, and projectiles.
 */
export const ENVIRONMENT_STREAMS = Object.freeze([
  // Underwater current sweeping east toward Abyssal Vent Stronghold
  {
    id: 'hydro-east',
    biome: 'fluid',
    x: 14.0,
    y: 2.0,
    z: -10.0,
    radius: 14.0,
    halfHeight: 8.0,
    dirX: 1.0,
    dirY: 0.05,
    dirZ: -0.25,
    strength: 7.5,
  },
  // High-altitude jetstream circling the Sky Spires
  {
    id: 'jetstream-sky',
    biome: 'air',
    x: 4.0,
    y: 48.0,
    z: -18.0,
    radius: 36.0,
    halfHeight: 14.0,
    swirl: true,
    strength: 6.2,
  },
]);

/**
 * Smooth continuous heightfield for the volcanic Atoll islands rising from the seabed.
 * Returns terrain surface Y at (x, z), or WORLD_FLOOR_Y (-6.2) in open deep water.
 */
export function sampleAtollGroundY(x, z) {
  let maxY = WORLD_FLOOR_Y;

  for (const isl of ATOLL_ISLANDS) {
    const dx = x - isl.x;
    const dz = z - isl.z;
    const dist = Math.hypot(dx, dz);
    if (dist >= isl.radius * 1.45) continue;

    const norm = dist / (isl.radius * 1.45);
    const flatEdge = isl.flatTop * 0.68;
    let t;
    if (norm <= flatEdge) {
      t = 1.0;
    } else {
      const u = Math.min(1, (norm - flatEdge) / (1 - flatEdge));
      // Smooth cubic hermite slope from island plateau down to seabed
      t = 1 - u * u * (3 - 2 * u);
    }

    // Subtle organic volcanic ridge undulation (deterministic trig hash)
    const ridge =
      Math.sin(x * 0.16 + z * 0.11) * 0.55 +
      Math.cos(x * 0.27 - z * 0.21) * 0.35;
    const y = WORLD_FLOOR_Y + (isl.peakY - WORLD_FLOOR_Y) * t + ridge * t * 0.65;
    if (y > maxY) maxY = y;
  }

  return maxY;
}

/**
 * Checks if an entity at (x, y, z) is standing on or immediately above a floating Sky Platform.
 * Returns { platform, topY } or null.
 */
export function sampleSkyPlatformSupport(x, y, z, entityRadius = 0.65) {
  for (const p of SKY_PLATFORMS) {
    const dist = Math.hypot(x - p.x, z - p.z);
    if (dist <= p.radius + entityRadius * 0.4) {
      const topY = p.y;
      if (y >= topY - 1.45 && y <= topY + 1.35) {
        return { platform: p, topY };
      }
    }
  }
  return null;
}

/**
 * Classifies the active biome ('fluid' | 'land' | 'air') for any world coordinate.
 *
 * - Below WATER_SURFACE_Y: always 'fluid'
 * - Above WATER_SURFACE_Y and within grounded height of Atoll land: 'land'
 * - Above AIR_BIOME_Y or soaring > 4.2m above land/water: 'air'
 */
export function classifyBiome(x, y, z, { grounded = false } = {}) {
  if (y < WATER_SURFACE_Y) return 'fluid';
  const groundY = sampleAtollGroundY(x, z);
  const aboveLand = groundY >= WATER_SURFACE_Y - 0.5;
  if (y >= AIR_BIOME_Y) return 'air';
  if (aboveLand && (grounded || y - groundY <= 4.4)) {
    return 'land';
  }
  return y > WATER_SURFACE_Y + 2.8 ? 'air' : aboveLand ? 'land' : 'air';
}

/**
 * Samples environmental current / wind-shear acceleration at (x, y, z).
 * Shared by player, helper drones, enemies, and projectiles.
 */
export function sampleEnvironmentForce(x, y, z, elapsedTime = 0) {
  let fx = 0;
  let fy = 0;
  let fz = 0;

  if (y < WATER_SURFACE_Y) {
    // Organic abyssal ambient current
    fx += Math.sin(elapsedTime * 0.45 + z * 0.08) * 0.35;
    fz += Math.cos(elapsedTime * 0.38 + x * 0.08) * 0.28;
  } else if (y >= AIR_BIOME_Y - 4) {
    // High-altitude breeze
    fx += Math.cos(elapsedTime * 0.65 + y * 0.06) * 0.65;
    fz += Math.sin(elapsedTime * 0.52 + x * 0.05) * 0.55;
  }

  for (const s of ENVIRONMENT_STREAMS) {
    if (Math.abs(y - s.y) > s.halfHeight) continue;
    const dx = x - s.x;
    const dz = z - s.z;
    const dist = Math.hypot(dx, dz);
    if (dist > s.radius) continue;
    const falloff = 1 - dist / s.radius;

    if (s.swirl && dist > 1.5) {
      // Tangential sky jetstream ring
      const tx = -dz / dist;
      const tz = dx / dist;
      fx += tx * s.strength * falloff;
      fz += tz * s.strength * falloff;
    } else if (!s.swirl) {
      fx += (s.dirX || 0) * s.strength * falloff;
      fy += (s.dirY || 0) * s.strength * falloff;
      fz += (s.dirZ || 0) * s.strength * falloff;
    }
  }

  return { fx, fy, fz };
}

/**
 * Returns the nearest Atoll landmark/zone display name for HUD telemetry.
 */
export function getAtollZoneLabel(x, y, z, biome) {
  if (isInSanctuarySafeZone(x, y, z)) return 'SANCTUARY TUNNEL (SAFE)';
  if (z < LEVEL2_TOPOLOGY.khorVexisVeilZ + 1.5) return 'THE ARBITRAL SANCTUM';
  const cp2 = ZONE2_LANDMARKS.chasmCheckpoint;
  if (Math.abs(z - cp2.z) < 18 && Math.abs(x - cp2.x) < 18) return 'CHASM REST CHECKPOINT';
  if (z < ZONE2_GATE_Z) {
    const ch2 = findNearestChamber(x, y, z, LEVEL2_DUNGEON_GRAPH);
    if (ch2) {
      if (ch2.id === 'l2-chasm-entry') return 'THE FRACTURE CHASM (ZONE 2)';
      if (ch2.id === 'l2-chasm-rest') return 'CHASM REST CHECKPOINT';
      if (ch2.id === 'l2-arbitral-sanctum') return 'THE ARBITRAL SANCTUM';
      return ch2.name;
    }
    return 'THE FRACTURE CHASM (ZONE 2)';
  }
  if (biome === 'air') {
    const dSpire = Math.hypot(x - ATOLL_LANDMARKS.strongholdAir.x, z - ATOLL_LANDMARKS.strongholdAir.z);
    if (dSpire < 18) return 'SKY SPIRE STRONGHOLD';
    const dApex = Math.hypot(x - ATOLL_LANDMARKS.apexArena.x, z - ATOLL_LANDMARKS.apexArena.z);
    if (dApex < 20) return 'STRATOSPHERE CONVERGENCE';
    return 'AETHERIAL SKY SPIRES';
  }
  if (biome === 'land') {
    const dSanc = Math.hypot(x - ATOLL_LANDMARKS.sanctuaryBeacon.x, z - ATOLL_LANDMARKS.sanctuaryBeacon.z);
    if (dSanc < 14) return 'ATOLL SANCTUARY SHORE';
    const dCaldera = Math.hypot(x - ATOLL_LANDMARKS.strongholdLand.x, z - ATOLL_LANDMARKS.strongholdLand.z);
    if (dCaldera < 18) return 'CALDERA RIDGE STRONGHOLD';
    const dApex = Math.hypot(x - ATOLL_LANDMARKS.apexArena.x, z - ATOLL_LANDMARKS.apexArena.z);
    if (dApex < 18) return 'EAST VOLCANIC TERRACE';
    return 'SILICATE ATOLL RIM';
  }
  // Underfluid Zone 1 Winding Cave Dungeon Chambers
  if (z < LEVEL1_LANDMARKS.vexKharVeilZ + 1.5) return 'ABYSSAL CATHEDRAL';
  const ch = findNearestChamber(x, y, z, LEVEL1_DUNGEON_GRAPH);
  if (ch) {
    if (ch.id === 'l1-sanctuary-bowl') return 'ATTUNEMENT SHALLOWS';
    if (ch.id === 'l1-mid-hub') return 'MID-TRENCH CHECKPOINT';
    if (ch.id === 'l1-thermal-cavern') return 'THERMAL CANYON';
    if (ch.id === 'l1-kelp-junction') return 'LUMINOUS KELP GORGE';
    return ch.name;
  }
  return 'ATTUNEMENT SHALLOWS';
}
