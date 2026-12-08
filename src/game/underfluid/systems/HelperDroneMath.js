/**
 * HelperDroneMath — Pure-JS Helper Drone Blueprints, Tactical Stances,
 * Hit Interception & Downed Field-Repair Simulation (zero Three.js dependency).
 */

export const DRONE_STANCES = Object.freeze([
  { id: 'vanguard', label: 'VANGUARD', desc: 'Aggressive focus-fire on locked target', color: '#fb7185' },
  { id: 'aegis', label: 'AEGIS', desc: 'Tight defensive orbit · Bulwark intercepts hits', color: '#34d399' },
  { id: 'flank', label: 'FLANK', desc: 'Wide tactical spread · Bonus weak-point damage', color: '#fbbf24' },
  { id: 'recall', label: 'RECALL', desc: 'Cease fire · Rapid shield & hull regeneration', color: '#38bdf8' },
]);

export const DRONE_BLUEPRINTS = Object.freeze({
  bulwark: {
    id: 'bulwark',
    name: 'BULWARK-01',
    role: 'DEFENSE',
    specialty: 'Directional Aegis Shield & Taunt',
    comboName: 'FORTRESS DOME',
    baseMaxHp: 140,
    baseMaxShield: 65,
    basePower: 14,
    colorHex: 0x34d399,
    accent: '#34d399',
  },
  striker: {
    id: 'striker',
    name: 'STRIKER-02',
    role: 'OFFENSE',
    specialty: 'Flank Bio-Plasma & Weak-Point Burst',
    comboName: 'CROSSFIRE BARRAGE',
    baseMaxHp: 90,
    baseMaxShield: 35,
    basePower: 22,
    colorHex: 0x38bdf8,
    accent: '#38bdf8',
  },
  siphon: {
    id: 'siphon',
    name: 'SIPHON-03',
    role: 'SUPPORT',
    specialty: 'Restorative Tether & Energy Overcharge',
    comboName: 'BIO-OVERCHARGE PULSE',
    baseMaxHp: 105,
    baseMaxShield: 45,
    basePower: 12,
    colorHex: 0x5eead4,
    accent: '#5eead4',
  },
});

export function createDroneUnitState(id, tier = 1, powerMult = 1.0) {
  const bp = DRONE_BLUEPRINTS[id];
  const tierScale = 1 + (Math.max(1, tier) - 1) * 0.25;
  const maxHp = Math.round(bp.baseMaxHp * tierScale * (0.9 + powerMult * 0.1));
  const maxShield = Math.round(bp.baseMaxShield * tierScale * powerMult);
  return {
    id: bp.id,
    name: bp.name,
    role: bp.role,
    specialty: bp.specialty,
    comboName: bp.comboName,
    tier: Math.max(1, tier),
    hp: maxHp,
    maxHp,
    shield: maxShield,
    maxShield,
    power: Math.round(bp.basePower * tierScale * powerMult),
    downed: false,
    fireCooldown: 0,
    shieldRegenDelay: 0,
    hitFlash: 0,
    colorHex: bp.colorHex,
    accent: bp.accent,
  };
}

export function applySquadHitInterception(drones, incomingDamage, stance = 'vanguard', fortressTimer = 0) {
  if (fortressTimer > 0) {
    return {
      playerDamage: Math.max(1, Math.round(incomingDamage * 0.15)),
      interceptedBy: 'bulwark',
      absorbed: Math.round(incomingDamage * 0.85),
      reflected: true,
      droneDowned: false,
    };
  }

  const bulwark = drones.find((d) => d.id === 'bulwark' && !d.downed);
  if (!bulwark) {
    return {
      playerDamage: incomingDamage,
      interceptedBy: null,
      absorbed: 0,
      reflected: false,
      droneDowned: false,
    };
  }

  const ratio = stance === 'aegis' ? 0.6 : stance === 'recall' ? 0.2 : 0.35;
  const absorbed = Math.max(1, Math.round(incomingDamage * ratio));
  const playerDamage = Math.max(1, incomingDamage - absorbed);

  let rem = absorbed;
  if (bulwark.shield > 0) {
    const shAbsorb = Math.min(bulwark.shield, rem);
    bulwark.shield -= shAbsorb;
    rem -= shAbsorb;
  }
  if (rem > 0) {
    bulwark.hp = Math.max(0, bulwark.hp - rem);
  }
  bulwark.shieldRegenDelay = 3.2;
  bulwark.hitFlash = 1.0;

  let droneDowned = false;
  if (bulwark.hp <= 0) {
    bulwark.downed = true;
    droneDowned = true;
  }

  return {
    playerDamage,
    interceptedBy: 'bulwark',
    absorbed,
    reflected: false,
    droneDowned,
  };
}

export function fieldRepairDrone(drone, healFraction = 0.6) {
  if (!drone || !drone.downed) return false;
  drone.downed = false;
  drone.hp = Math.max(1, Math.round(drone.maxHp * healFraction));
  drone.shield = Math.round(drone.maxShield * 0.5);
  drone.shieldRegenDelay = 0;
  return true;
}
