import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ATOLL_LANDMARKS,
  WATER_SURFACE_Y,
  classifyBiome,
  getAtollZoneLabel,
  sampleAtollGroundY,
  sampleEnvironmentForce,
  sampleSkyPlatformSupport,
} from '../systems/AtollWorldMath.js';
import {
  EVOLUTION_TRAITS,
  GEAR_CATALOG,
  SOCKET_CORES,
  computeRpgLoadoutModifiers,
  rollBiomeLootDrop,
} from '../systems/RpgEvolutionSystem.js';
import {
  applySquadHitInterception,
  createDroneUnitState,
  fieldRepairDrone,
} from '../systems/HelperDroneMath.js';
import { ProgressionStore } from '../systems/ProgressionStore.js';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

test('AtollWorldMath classifies Fluid, Land, and Air biomes and supports Sky Platforms', () => {
  // Deep underfluid basin remains fluid
  assert.equal(classifyBiome(0, -1.6, 13.5), 'fluid');
  assert.equal(getAtollZoneLabel(0, -1.6, 13.5, 'fluid'), 'ATTUNEMENT SHALLOWS');

  // South Atoll Sanctuary rises above WATER_SURFACE_Y as Land
  const sanc = ATOLL_LANDMARKS.sanctuaryBeacon;
  const groundY = sampleAtollGroundY(sanc.x, sanc.z);
  assert.ok(groundY > WATER_SURFACE_Y, `Expected sanctuary groundY (${groundY}) > ${WATER_SURFACE_Y}`);
  assert.equal(classifyBiome(sanc.x, groundY + 0.9, sanc.z, { grounded: true }), 'land');
  assert.equal(getAtollZoneLabel(sanc.x, groundY + 0.9, sanc.z, 'land'), 'ATOLL SANCTUARY SHORE');

  // Sky Spire Stronghold sits in Air biome with floating platform support
  const airLm = ATOLL_LANDMARKS.strongholdAir;
  assert.equal(classifyBiome(airLm.x, airLm.y, airLm.z), 'air');
  const skySup = sampleSkyPlatformSupport(airLm.x, 46.8, airLm.z);
  assert.ok(skySup && skySup.platform.id === 'sky-spire-main');

  // Environmental forces produce non-zero current/wind vectors
  const fHydro = sampleEnvironmentForce(14, 2, -10, 1.0);
  assert.ok(fHydro.fx > 2.0);
});

test('Hybrid Evolution (3 Free Slots), Crafting, Socket Cores, Drone Tiers & 3 Save Slots persist cleanly', () => {
  const storage = createMemoryStorage();
  const store = new ProgressionStore({ storage, saveSlot: 1 });

  assert.equal(EVOLUTION_TRAITS.length, 6);
  assert.ok(GEAR_CATALOG.length >= 10);
  assert.equal(SOCKET_CORES.length, 4);

  // Grant biome essence, catalysts & shards
  store.addShards(1200);
  store.addBiomeLoot({ essenceKey: 'hydro', essenceAmt: 100, catalystKey: 'abyssal_pearl', catalystAmt: 3 });
  store.addBiomeLoot({ essenceKey: 'lithic', essenceAmt: 100, catalystKey: 'caldera_shard', catalystAmt: 3 });
  store.addBiomeLoot({ essenceKey: 'aero', essenceAmt: 100, catalystKey: 'tempest_crystal', catalystAmt: 3 });

  // Unlock & auto-slot 3 cross-biome Hybrid Evolution traits
  assert.equal(store.unlockEvolutionTrait('fluid_pressure_plates').ok, true);
  assert.equal(store.unlockEvolutionTrait('land_strider_limbs').ok, true);
  assert.equal(store.unlockEvolutionTrait('air_ion_pinions').ok, true);
  assert.equal(store.state.rpg.slottedTraits.length, 3);

  // Craft Relic Hull (2 sockets), forge a Core & socket it
  const craftRes = store.craftGearItem('hull_caldera_carapace');
  assert.equal(craftRes.ok, true);
  assert.equal(store.state.rpg.equipped.hull, craftRes.item.uid);

  const coreRes = store.craftSocketCore('core_aegis_link');
  assert.equal(coreRes.ok, true);
  assert.equal(store.socketCoreIntoItem(craftRes.item.uid, 'core_aegis_link').ok, true);

  // Upgrade Bulwark drone from Tier 1 -> Tier 2
  const upRes = store.upgradeDroneTier('bulwark');
  assert.equal(upRes.ok, true);
  assert.equal(upRes.tier, 2);

  // Verify derived stats merge RPG + Hybrid Evolution + True Flight + Rig Attachments
  const stats = store.computeDerivedStats();
  assert.ok(stats.maxIntegrity > 160);
  assert.equal(stats.biomeMods.trueFlightUnlocked, true);
  assert.equal(stats.rigAttachments.pressurePlates, true);
  assert.equal(stats.rigAttachments.striderLimbs, true);
  assert.equal(stats.rigAttachments.ionPinions, true);
  assert.equal(stats.droneTiers.bulwark, 2);
  assert.ok(stats.dronePowerMult >= 1.35);

  // Standardized Any% Level-0 TAS override ignores RPG/Evolution completely!
  const tasBase = store.computeDerivedStats(true);
  assert.equal(tasBase.maxIntegrity, 100);
  assert.equal(tasBase.biomeMods.trueFlightUnlocked, false);

  // Save Slot 2 starts completely independent, and switching back to Slot 1 restores everything
  store.switchSaveSlot(2);
  assert.equal(store.state.shards, 0);
  assert.equal(store.state.rpg.unlockedTraits.length, 0);

  store.switchSaveSlot(1);
  assert.equal(store.state.rpg.unlockedTraits.length, 3);
  assert.equal(store.state.rpg.droneTiers.bulwark, 2);

  // Stronghold loot roller returns biome-aligned rewards + gear drop
  const drop = rollBiomeLootDrop('air', { isStronghold: true });
  assert.equal(drop.essenceKey, 'aero');
  assert.equal(drop.catalystKey, 'tempest_crystal');
  assert.ok(drop.item !== null);
});

test('HelperDroneSquad interception absorbs damage, downs Bulwark at 0 HP, and supports Field Repair', () => {
  const drones = [
    createDroneUnitState('bulwark', 1, 1.0),
    createDroneUnitState('striker', 1, 1.0),
    createDroneUnitState('siphon', 1, 1.0),
  ];

  // Aegis stance absorbs 60% into Bulwark's shield first
  const hit1 = applySquadHitInterception(drones, 50, 'aegis', 0);
  assert.equal(hit1.interceptedBy, 'bulwark');
  assert.equal(hit1.absorbed, 30);
  assert.equal(hit1.playerDamage, 20);
  assert.equal(drones[0].downed, false);
  assert.ok(drones[0].shield < drones[0].maxShield);

  // Fortress Dome absorbs 85% and reflects without damaging Bulwark HP
  const domeHit = applySquadHitInterception(drones, 100, 'vanguard', 3.5);
  assert.equal(domeHit.playerDamage, 15);
  assert.equal(domeHit.reflected, true);

  // Massive lethal damage drops Bulwark to 0 HP -> Downed Beacon state
  const lethal = applySquadHitInterception(drones, 600, 'aegis', 0);
  assert.equal(lethal.droneDowned, true);
  assert.equal(drones[0].downed, true);
  assert.equal(drones[0].hp, 0);

  // Field Repair revives Bulwark back online at 60% HP
  assert.equal(fieldRepairDrone(drones[0], 0.6), true);
  assert.equal(drones[0].downed, false);
  assert.equal(drones[0].hp, Math.round(drones[0].maxHp * 0.6));

  // Sanity check loadout modifier defaults
  const defMods = computeRpgLoadoutModifiers(null);
  assert.equal(defMods.trueFlightUnlocked, false);
});
