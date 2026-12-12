/**
 * HelperDroneSquad — 3-Slot Typed Bio-Tech Companion Squad (`Bulwark`, `Striker`, `Siphon`)
 *
 * Each Helper Drone has:
 *  - Independent HP, Shield, Cooldowns, Specialty Role, and Upgrade Tier
 *  - Biome-adaptive 3D traversal (respecting hydro-currents & sky wind-shear)
 *  - 4 Tactical Stances: 'vanguard' | 'aegis' | 'flank' | 'recall'
 *  - Squad Combo Bursts: Fortress Dome (Bulwark), Crossfire Barrage (Striker), Bio-Overcharge (Siphon)
 *  - 0-HP Downed Beacon state that can be physically field-repaired mid-combat!
 */

import * as THREE from 'three';
import { sampleEnvironmentForce } from './AtollWorldMath.js';
import {
  buildEnergyVeinNodes,
  buildSegmentedPlateRing,
  createGlowAccentMaterial,
  createMineralTrimMaterial,
} from '../entities/ProceduralRigParts.js';
import {
  DRONE_BLUEPRINTS,
  DRONE_STANCES,
  applySquadHitInterception,
  createDroneUnitState,
  fieldRepairDrone,
} from './HelperDroneMath.js';

export {
  DRONE_BLUEPRINTS,
  DRONE_STANCES,
  applySquadHitInterception,
  createDroneUnitState,
  fieldRepairDrone,
};

export class HelperDroneSquad {
  constructor(worldScene) {
    this.worldScene = worldScene;
    this.group = new THREE.Group();
    this.stance = 'vanguard'; // 'vanguard' | 'aegis' | 'flank' | 'recall'
    this.comboCooldown = 0;
    this.comboMaxCooldown = 14.0;
    this.fortressDomeTimer = 0;
    this.overchargeTimer = 0;
    this.powerMult = 1.0;
    this.unlockedDroneIds = new Set(); // Starts solo; drones unlock via milestones!

    this.drones = [];
    this.projectiles = [];
    this._projGeo = new THREE.OctahedronGeometry(0.18, 0);

    // Build all 3 typed drones
    const ids = ['bulwark', 'striker', 'siphon'];
    ids.forEach((id, idx) => {
      const state = createDroneUnitState(id, 1, 1.0);
      const rig = this._buildDroneRig(state);
      this.group.add(rig.root);
      this.drones.push({
        ...state,
        slotIndex: idx,
        position: new THREE.Vector3((idx - 1) * 2.5, 0, 14.5),
        velocity: new THREE.Vector3(),
        rig,
      });
    });

    // Shared Bulwark Fortress Dome visual mounted around player when active
    this.fortressMat = new THREE.MeshBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0,
      wireframe: true,
      toneMapped: false,
      depthWrite: false,
    });
    this.fortressMesh = new THREE.Mesh(new THREE.IcosahedronGeometry(2.6, 1), this.fortressMat);
    this.fortressMesh.visible = false;
    this.group.add(this.fortressMesh);

    // Siphon restorative tether line (aqua-mint ally palette)
    const tetherPts = new Float32Array(6);
    this.tetherGeo = new THREE.BufferGeometry();
    this.tetherGeo.setAttribute('position', new THREE.BufferAttribute(tetherPts, 3));
    this.tetherMat = new THREE.LineBasicMaterial({
      color: 0x5eead4,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    this.tetherLine = new THREE.Line(this.tetherGeo, this.tetherMat);
    this.tetherLine.frustumCulled = false;
    this.tetherLine.visible = false;
    this.group.add(this.tetherLine);

    // Subtle friendly formation tether filaments connecting active drones to the player
    this.squadLinks = this.drones.map((d) => {
      const pts = new Float32Array(6);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pts, 3));
      const mat = new THREE.LineBasicMaterial({
        color: d.colorHex,
        transparent: true,
        opacity: 0.24,
        depthWrite: false,
      });
      const line = new THREE.Line(geo, mat);
      line.frustumCulled = false;
      this.group.add(line);
      return { line, geo, mat, pts };
    });

    if (this.worldScene) {
      this.worldScene.add(this.group);
    }
  }

  _buildDroneRig(state) {
    const root = new THREE.Group();

    const bodyMat = createMineralTrimMaterial({
      color: 0x162436,
      emissive: state.colorHex,
      emissiveIntensity: 0.58,
      roughness: 0.26,
      metalness: 0.7,
    });
    const darkTrimMat = createMineralTrimMaterial({
      color: 0x0b1624,
      emissive: state.colorHex,
      emissiveIntensity: 0.22,
      roughness: 0.35,
      metalness: 0.78,
    });
    const glowMat = createGlowAccentMaterial(state.colorHex, 0.9);

    let coreMesh;
    let shieldPlate = null;
    if (state.id === 'bulwark') {
      // Multi-part hexagonal Aegis defense construct (18+ parts)
      coreMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.52, 0.36, 6), bodyMat);
      coreMesh.rotation.x = Math.PI * 0.5;
      const reactorEye = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), glowMat);
      reactorEye.position.z = -0.22;
      root.add(reactorEye);

      const collar = buildSegmentedPlateRing({
        count: 6,
        radius: 0.62,
        plateWidth: 0.3,
        plateHeight: 0.24,
        plateDepth: 0.1,
        tilt: 0.28,
        material: darkTrimMat,
        glowColor: state.colorHex,
      });
      collar.rotation.x = Math.PI * 0.5;
      root.add(collar);

      for (const sx of [-1, 1]) {
        const fin = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.56, 0.42), darkTrimMat);
        fin.position.set(sx * 0.58, 0.22, 0.18);
        fin.rotation.z = -sx * 0.32;
        root.add(fin);
      }

      // Directional glowing Aegis Hex Barrier + frame ring
      shieldPlate = new THREE.Group();
      shieldPlate.position.z = -0.86;
      const barrierDisc = new THREE.Mesh(
        new THREE.CircleGeometry(0.98, 6),
        new THREE.MeshBasicMaterial({
          color: 0x34d399,
          transparent: true,
          opacity: 0.32,
          side: THREE.DoubleSide,
          toneMapped: false,
          depthWrite: false,
        })
      );
      const barrierRim = new THREE.Mesh(new THREE.TorusGeometry(0.98, 0.032, 6, 6), glowMat);
      shieldPlate.add(barrierDisc, barrierRim);
      root.add(shieldPlate);
    } else if (state.id === 'striker') {
      // Swept-wing bio-plasma interceptor (16+ parts)
      coreMesh = new THREE.Mesh(new THREE.ConeGeometry(0.34, 1.18, 5), bodyMat);
      coreMesh.rotation.x = -Math.PI * 0.5;
      const noseSpike = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.48, 4), glowMat);
      noseSpike.rotation.x = -Math.PI * 0.5;
      noseSpike.position.z = -0.76;
      root.add(noseSpike);

      const thruster = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.08, 0.36, 6), glowMat);
      thruster.rotation.x = Math.PI * 0.5;
      thruster.position.z = 0.62;
      root.add(thruster);

      for (const sx of [-1, 1]) {
        const mainWing = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.07, 0.36), bodyMat);
        mainWing.position.set(sx * 0.48, 0.02, 0.14);
        mainWing.rotation.y = -sx * 0.36;
        mainWing.rotation.z = -sx * 0.14;
        root.add(mainWing);

        const wingVein = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.03, 0.06), glowMat);
        wingVein.position.set(sx * 0.48, 0.06, 0.12);
        wingVein.rotation.y = -sx * 0.36;
        root.add(wingVein);

        const canard = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.05, 0.18), darkTrimMat);
        canard.position.set(sx * 0.3, -0.14, -0.22);
        canard.rotation.y = sx * 0.28;
        canard.rotation.z = sx * 0.45;
        root.add(canard);

        const nacelle = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.46, 6), darkTrimMat);
        nacelle.rotation.x = Math.PI * 0.5;
        nacelle.position.set(sx * 0.36, -0.08, 0.06);
        root.add(nacelle);
      }
    } else {
      // Harmonic crystalline restorative prism (18+ parts)
      coreMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.46, 1), bodyMat);
      coreMesh.scale.set(0.88, 1.25, 0.88);
      for (const sy of [-1, 1]) {
        const spire = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.48, 5), darkTrimMat);
        spire.position.y = sy * 0.72;
        if (sy < 0) spire.rotation.x = Math.PI;
        root.add(spire);
      }
      const prismRing = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.032, 8, 32), glowMat);
      root.add(prismRing);
      const crossRing = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.024, 8, 28), glowMat);
      crossRing.rotation.y = Math.PI * 0.5;
      root.add(crossRing);
      const nodes = buildEnergyVeinNodes({ count: 4, radius: 0.68, size: 0.09, color: 0x5eead4 });
      root.add(nodes);
    }
    root.add(coreMesh);

    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(0.68, 0.025, 6, 28),
      new THREE.MeshBasicMaterial({
        color: state.colorHex,
        transparent: true,
        opacity: 0.72,
        toneMapped: false,
      })
    );
    halo.rotation.x = Math.PI * 0.5;
    root.add(halo);

    // Tier 2 & Tier 3 Diegetic Visual Evolution Attachments on Drone Rig!
    const tier2Group = new THREE.Group();
    const t2Mat = new THREE.MeshBasicMaterial({
      color: state.colorHex,
      transparent: true,
      opacity: 0.78,
      toneMapped: false,
    });
    for (const s of [-1, 1]) {
      const fin = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.58, 4), bodyMat);
      fin.position.set(s * 0.62, 0.22, 0.05);
      fin.rotation.z = -s * 0.65;
      tier2Group.add(fin);
    }
    tier2Group.visible = false;
    root.add(tier2Group);

    const tier3Group = new THREE.Group();
    const t3Crown = new THREE.Mesh(new THREE.TorusGeometry(0.86, 0.032, 6, 6), t2Mat);
    t3Crown.rotation.x = Math.PI * 0.35;
    tier3Group.add(t3Crown);
    const t3Crest = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), t2Mat);
    t3Crest.position.set(0, 0.68, 0);
    tier3Group.add(t3Crest);
    tier3Group.visible = false;
    root.add(tier3Group);

    // Downed Field-Repair Beacon ring (visible only when drone HP === 0)
    const beacon = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.58, 0),
      new THREE.MeshBasicMaterial({
        color: 0xf59e0b,
        wireframe: true,
        toneMapped: false,
      })
    );
    beacon.visible = false;
    root.add(beacon);

    root.visible = false; // Hidden until unlocked!
    return { root, coreMesh, bodyMat, shieldPlate, halo, beacon, tier2Group, tier3Group };
  }

  setUnlockedDrones(ids = []) {
    this.unlockedDroneIds = new Set(Array.isArray(ids) ? ids : []);
    for (let i = 0; i < this.drones.length; i += 1) {
      const d = this.drones[i];
      const unlocked = this.unlockedDroneIds.has(d.id);
      d.unlocked = unlocked;
      d.rig.root.visible = unlocked;
      if (this.squadLinks?.[i]) {
        this.squadLinks[i].line.visible = unlocked;
      }
    }
  }

  getUnlockedDrones() {
    return this.drones.filter((d) => this.unlockedDroneIds.has(d.id));
  }

  setStance(stanceId) {
    if (!DRONE_STANCES.some((s) => s.id === stanceId)) return this.stance;
    this.stance = stanceId;
    return this.stance;
  }

  cycleStance() {
    const idx = DRONE_STANCES.findIndex((s) => s.id === this.stance);
    const next = DRONE_STANCES[(idx + 1) % DRONE_STANCES.length];
    this.stance = next.id;
    return next;
  }

  applyLoadoutStats({ dronePowerMult = 1.0, droneTiers = {} } = {}) {
    this.powerMult = Math.max(0.75, dronePowerMult || 1.0);
    for (const d of this.drones) {
      const tier = Math.max(1, droneTiers[d.id] || d.tier || 1);
      const fresh = createDroneUnitState(d.id, tier, this.powerMult);
      const hpRatio = d.maxHp > 0 ? d.hp / d.maxHp : 1;
      d.tier = tier;
      d.maxHp = fresh.maxHp;
      d.maxShield = fresh.maxShield;
      d.power = fresh.power;
      if (!d.downed) {
        d.hp = Math.min(d.maxHp, Math.max(1, Math.round(d.maxHp * hpRatio)));
        d.shield = Math.min(d.maxShield, d.shield);
      }
      // Diegetic scale + Tier 2/3 attachment visual evolution!
      const s = 1 + (tier - 1) * 0.14;
      d.rig.coreMesh.scale.setScalar(s);
      if (d.rig.tier2Group) d.rig.tier2Group.visible = tier >= 2;
      if (d.rig.tier3Group) d.rig.tier3Group.visible = tier >= 3;
    }
  }

  restoreAllFull(playerPos) {
    for (let i = 0; i < this.drones.length; i += 1) {
      const d = this.drones[i];
      d.downed = false;
      d.hp = d.maxHp;
      d.shield = d.maxShield;
      d.shieldRegenDelay = 0;
      d.hitFlash = 0;
      if (playerPos) {
        d.position.copy(playerPos).add(new THREE.Vector3((i - 1) * 2.4, 1.4, 1.8));
        d.velocity.set(0, 0, 0);
      }
    }
  }

  interceptPlayerDamage(incomingDamage) {
    return applySquadHitInterception(
      this.getUnlockedDrones(),
      incomingDamage,
      this.stance,
      this.fortressDomeTimer
    );
  }

  damageRandomActiveDrone(amount, originPos) {
    const active = this.getUnlockedDrones().filter((d) => !d.downed);
    if (active.length === 0) return null;
    // Prefer Bulwark if alive (aggro tank), else nearest to originPos
    active.sort((a, b) => {
      if (a.id === 'bulwark' && this.stance !== 'recall') return -1;
      if (b.id === 'bulwark' && this.stance !== 'recall') return 1;
      if (!originPos) return 0;
      return a.position.distanceToSquared(originPos) - b.position.distanceToSquared(originPos);
    });
    const target = active[0];
    let rem = Math.max(1, Math.round(amount));
    if (target.shield > 0) {
      const sh = Math.min(target.shield, rem);
      target.shield -= sh;
      rem -= sh;
    }
    if (rem > 0) {
      target.hp = Math.max(0, target.hp - rem);
    }
    target.shieldRegenDelay = 3.5;
    target.hitFlash = 1.0;
    if (target.hp <= 0) {
      target.downed = true;
      return { drone: target, downed: true };
    }
    return { drone: target, downed: false };
  }

  getNearestDownedDrone(playerPos, maxDist = 4.2) {
    let best = null;
    let bestDist = maxDist;
    for (const d of this.getUnlockedDrones()) {
      if (!d.downed) continue;
      const dist = d.position.distanceTo(playerPos);
      if (dist <= bestDist) {
        bestDist = dist;
        best = d;
      }
    }
    return best;
  }

  tryFieldRepairNearest(playerPos) {
    const downed = this.getNearestDownedDrone(playerPos, 4.4);
    if (!downed) return null;
    fieldRepairDrone(downed, 0.6);
    return downed;
  }

  /**
   * Triggers the Squad Combo Burst corresponding to the active stance / living drones!
   */
  triggerSquadCombo({ player, playerPos, targets, lockedTarget, onHitEnemy, onBanner, audio }) {
    if (this.comboCooldown > 0) return null;
    const living = this.getUnlockedDrones().filter((d) => !d.downed);
    if (living.length === 0) return null;

    this.comboCooldown = this.comboMaxCooldown;
    const primaryTarget =
      lockedTarget?.alive
        ? lockedTarget
        : targets.find((t) => t?.alive && t.position.distanceTo(playerPos) < 28) || null;

    // Choose combo priority based on stance (or fallback to living drone)
    const hasBulwark = living.some((d) => d.id === 'bulwark');
    const hasStriker = living.some((d) => d.id === 'striker');
    const hasSiphon = living.some((d) => d.id === 'siphon');

    if ((this.stance === 'aegis' && hasBulwark) || (!primaryTarget && hasBulwark && this.stance !== 'recall')) {
      // BULWARK COMBO: FORTRESS DOME (5s 85% damage shield + AoE knockback)
      this.fortressDomeTimer = 5.0;
      const bulwark = this.drones.find((d) => d.id === 'bulwark');
      if (bulwark) bulwark.shield = bulwark.maxShield;
      for (const e of targets) {
        if (!e?.alive) continue;
        const toE = e.position.clone().sub(playerPos);
        const dist = toE.length();
        if (dist < 10.5 && dist > 0.01) {
          toE.normalize();
          e.takeDamage?.(Math.round(24 * this.powerMult), toE, { heavy: true });
          e.enterStagger?.(1.6);
        }
      }
      audio?.playParry?.();
      onBanner?.('BULWARK COMBO · FORTRESS DOME DEPLOYED!');
      return 'fortress-dome';
    }

    if ((this.stance === 'recall' && hasSiphon) || (player.integrity < player.maxIntegrity * 0.55 && hasSiphon)) {
      // SIPHON COMBO: BIO-OVERCHARGE PULSE (Heal player + all active drones + full charge!)
      this.overchargeTimer = 4.5;
      player.healIntegrity(Math.round(player.maxIntegrity * 0.32));
      player.refundCharge(player.maxCharge);
      for (const d of living) {
        d.hp = Math.min(d.maxHp, d.hp + Math.round(d.maxHp * 0.38));
        d.shield = d.maxShield;
      }
      audio?.playAttune?.();
      onBanner?.('SIPHON COMBO · BIO-OVERCHARGE PULSE!');
      return 'bio-overcharge';
    }

    if (hasStriker && primaryTarget) {
      // STRIKER COMBO: CROSSFIRE BARRAGE (6 synchronized high-velocity plasma bolts)
      const striker = this.drones.find((d) => d.id === 'striker');
      for (let i = 0; i < 6; i += 1) {
        const offset = new THREE.Vector3(
          Math.cos((i / 6) * Math.PI * 2) * 0.85,
          Math.sin((i / 6) * Math.PI * 2) * 0.65,
          0
        );
        this._spawnDroneBolt(
          striker.position.clone().add(offset),
          primaryTarget,
          Math.round(striker.power * 0.72),
          0xfb7185,
          true
        );
      }
      audio?.playPiezoStrike?.(true);
      onBanner?.('STRIKER COMBO · CROSSFIRE BARRAGE!');
      return 'crossfire-barrage';
    }

    // Universal fallback: Overcharge + Mini-Salvo
    player.refundCharge(45);
    if (primaryTarget && living[0]) {
      this._spawnDroneBolt(living[0].position, primaryTarget, Math.round(24 * this.powerMult), living[0].colorHex, true);
    }
    onBanner?.('SQUAD OVERCLOCK ACTIVATED!');
    return 'squad-overclock';
  }

  _spawnDroneBolt(origin, target, damage, colorHex, isCombo = false) {
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      toneMapped: false,
    });
    const mesh = new THREE.Mesh(this._projGeo, mat);
    mesh.position.copy(origin);
    if (isCombo) mesh.scale.setScalar(1.45);
    this.group.add(mesh);

    const dir = target.position.clone().sub(origin).normalize();
    this.projectiles.push({
      mesh,
      mat,
      target,
      vel: dir.multiplyScalar(isCombo ? 38.0 : 28.0),
      damage,
      life: 2.2,
      isCombo,
    });
  }

  update(
    dt,
    elapsedTime,
    {
      playerPos,
      playerYaw,
      player,
      targets = [],
      lockedTarget = null,
      inNexus = false,
      onHitEnemy = null,
    } = {}
  ) {
    this.group.visible = !inNexus;
    if (inNexus) return;

    this.comboCooldown = Math.max(0, this.comboCooldown - dt);
    this.fortressDomeTimer = Math.max(0, this.fortressDomeTimer - dt);
    this.overchargeTimer = Math.max(0, this.overchargeTimer - dt);

    // Fortress Dome VFX
    if (this.fortressDomeTimer > 0) {
      this.fortressMesh.visible = true;
      this.fortressMesh.position.copy(playerPos);
      this.fortressMesh.rotation.y = elapsedTime * 1.4;
      this.fortressMesh.rotation.x = Math.sin(elapsedTime * 1.1) * 0.25;
      this.fortressMat.opacity = 0.28 + Math.sin(elapsedTime * 8) * 0.08;
    } else {
      this.fortressMesh.visible = false;
    }

    // Determine primary combat threat for squad
    let primaryTarget = lockedTarget?.alive ? lockedTarget : null;
    if (!primaryTarget) {
      let bestDist = 26.0;
      for (const e of targets) {
        if (!e?.alive) continue;
        const d = e.position.distanceTo(playerPos);
        if (d < bestDist) {
          bestDist = d;
          primaryTarget = e;
        }
      }
    }

    const fwd = new THREE.Vector3(-Math.sin(playerYaw), 0, -Math.cos(playerYaw));
    const right = new THREE.Vector3(Math.cos(playerYaw), 0, -Math.sin(playerYaw));
    let showTether = false;

    for (let i = 0; i < this.drones.length; i += 1) {
      const d = this.drones[i];
      if (!this.unlockedDroneIds.has(d.id)) {
        d.rig.root.visible = false;
        if (this.squadLinks?.[i]) this.squadLinks[i].line.visible = false;
        continue;
      }
      d.rig.root.visible = true;
      d.hitFlash = Math.max(0, d.hitFlash - dt * 4.0);
      d.fireCooldown = Math.max(0, d.fireCooldown - dt);
      d.shieldRegenDelay = Math.max(0, d.shieldRegenDelay - dt);

      // Visual state toggle for Downed Field-Repair Beacon
      d.rig.beacon.visible = d.downed;
      d.rig.coreMesh.visible = !d.downed;
      d.rig.halo.visible = !d.downed;
      if (d.rig.tier2Group) d.rig.tier2Group.visible = !d.downed && d.tier >= 2;
      if (d.rig.tier3Group) {
        d.rig.tier3Group.visible = !d.downed && d.tier >= 3;
        if (d.rig.tier3Group.visible) d.rig.tier3Group.rotation.y = elapsedTime * 2.4;
      }
      if (d.rig.shieldPlate) d.rig.shieldPlate.visible = !d.downed && d.shield > 0;

      if (d.downed) {
        // Bobbing amber repair beacon at downed site
        d.rig.root.position.set(
          d.position.x,
          d.position.y + Math.sin(elapsedTime * 3.4 + i) * 0.24,
          d.position.z
        );
        d.rig.beacon.rotation.y = elapsedTime * 2.4;
        d.rig.beacon.rotation.x = elapsedTime * 1.6;
        continue;
      }

      // Shield & Recall HP regeneration
      if (d.shieldRegenDelay <= 0 && d.shield < d.maxShield) {
        const rate = this.stance === 'recall' ? 22 : 9;
        d.shield = Math.min(d.maxShield, d.shield + rate * dt);
      }
      if (this.stance === 'recall' && d.hp < d.maxHp) {
        d.hp = Math.min(d.maxHp, d.hp + 10 * dt);
      }

      // Compute ideal 3D formation anchor based on Drone Role + Active Stance
      const ideal = playerPos.clone();
      const hoverY = 1.45 + Math.sin(elapsedTime * 2.1 + i * 2.1) * 0.35;

      if (this.stance === 'recall') {
        const ang = elapsedTime * 1.8 + (i * Math.PI * 2) / 3;
        ideal.x += Math.cos(ang) * 1.8;
        ideal.y += 1.2 + Math.sin(ang) * 0.35;
        ideal.z += Math.sin(ang) * 1.8;
      } else if (d.id === 'bulwark') {
        if (primaryTarget && this.stance !== 'flank') {
          // Interpose between player and threat!
          const toThreat = primaryTarget.position.clone().sub(playerPos).normalize();
          const guardDist = this.stance === 'aegis' ? 2.1 : 3.2;
          ideal.addScaledVector(toThreat, guardDist);
          ideal.y += 0.55;
        } else {
          ideal.addScaledVector(fwd, 2.3).addScaledVector(right, -1.6);
          ideal.y += hoverY;
        }
      } else if (d.id === 'striker') {
        if (primaryTarget && (this.stance === 'vanguard' || this.stance === 'flank')) {
          const flankAngle = elapsedTime * (this.stance === 'flank' ? 1.5 : 0.95) + Math.PI;
          const r = this.stance === 'flank' ? 5.6 : 4.2;
          ideal.set(
            primaryTarget.position.x + Math.cos(flankAngle) * r,
            primaryTarget.position.y + 2.1 + Math.sin(elapsedTime * 2.4) * 0.6,
            primaryTarget.position.z + Math.sin(flankAngle) * r
          );
        } else {
          ideal.addScaledVector(fwd, 1.4).addScaledVector(right, 2.5);
          ideal.y += hoverY + 0.5;
        }
      } else {
        // Siphon Support drone stays near player / rear-left flank
        const offsetBack = this.stance === 'aegis' ? -1.4 : -2.2;
        ideal.addScaledVector(fwd, offsetBack).addScaledVector(right, -2.2);
        ideal.y += hoverY + 0.7;
      }

      // Spring steering + shared environmental current drift
      const toIdeal = ideal.sub(d.position);
      const distToIdeal = toIdeal.length();
      if (distToIdeal > 26) {
        // Teleport-catchup if player warped through Droste portal or breached far
        d.position.copy(playerPos).add(new THREE.Vector3((i - 1) * 2.2, 1.5, 1.5));
        d.velocity.set(0, 0, 0);
      } else {
        d.velocity.addScaledVector(toIdeal, Math.min(18, 6.2 + distToIdeal * 0.45) * dt);
        const envF = sampleEnvironmentForce(d.position.x, d.position.y, d.position.z, elapsedTime);
        d.velocity.x += envF.fx * 0.25 * dt;
        d.velocity.z += envF.fz * 0.25 * dt;
        d.velocity.multiplyScalar(Math.exp(-4.6 * dt));
        d.position.addScaledVector(d.velocity, dt);
      }

      // Orient drone toward threat (or player facing)
      d.rig.root.position.copy(d.position);
      if (primaryTarget && this.stance !== 'recall') {
        d.rig.root.lookAt(primaryTarget.position);
      } else {
        d.rig.root.rotation.y = playerYaw;
      }
      d.rig.halo.rotation.z = elapsedTime * (2.2 + i * 0.5);
      d.rig.bodyMat.emissiveIntensity = 0.72 + d.hitFlash * 1.6;

      // Update friendly formation tether filament linking drone -> player
      const link = this.squadLinks?.[i];
      if (link) {
        link.line.visible = !d.downed && d.position.distanceTo(playerPos) < 20;
        if (link.line.visible) {
          link.pts[0] = playerPos.x;
          link.pts[1] = playerPos.y + 0.15;
          link.pts[2] = playerPos.z;
          link.pts[3] = d.position.x;
          link.pts[4] = d.position.y;
          link.pts[5] = d.position.z;
          link.geo.attributes.position.needsUpdate = true;
          link.mat.opacity = 0.18 + Math.sin(elapsedTime * 2.4 + i) * 0.06;
        }
      }

      // Active Role Behaviors (paused in Recall stance)
      if (this.stance !== 'recall') {
        if (d.id === 'striker' && primaryTarget && d.fireCooldown <= 0) {
          const dist = d.position.distanceTo(primaryTarget.position);
          if (dist < 24) {
            const cadence = this.stance === 'vanguard' ? 1.15 : this.stance === 'flank' ? 1.05 : 1.75;
            d.fireCooldown = cadence * (this.overchargeTimer > 0 ? 0.65 : 1.0);
            const flankBonus = this.stance === 'flank' || primaryTarget.state === 'STAGGERED' ? 1.35 : 1.0;
            this._spawnDroneBolt(
              d.position,
              primaryTarget,
              Math.round(d.power * flankBonus),
              d.colorHex,
              false
            );
          }
        } else if (d.id === 'bulwark' && primaryTarget && d.fireCooldown <= 0 && this.stance === 'vanguard') {
          const dist = d.position.distanceTo(primaryTarget.position);
          if (dist < 16) {
            d.fireCooldown = 2.4;
            this._spawnDroneBolt(d.position, primaryTarget, Math.round(d.power * 0.8), d.colorHex, false);
          }
        } else if (d.id === 'siphon' && player) {
          // Find lowest-HP% ally (player or active drone)
          let healTargetPos = null;
          let lowestPct = player.integrity / Math.max(1, player.maxIntegrity);
          let healTarget = 'player';
          let lowestDrone = null;

          for (const ally of this.drones) {
            if (ally.downed || ally.id === 'siphon') continue;
            const pct = ally.hp / Math.max(1, ally.maxHp);
            if (pct < lowestPct) {
              lowestPct = pct;
              healTarget = 'drone';
              lowestDrone = ally;
            }
          }

          if (lowestPct < 0.96) {
            const healRate = (this.stance === 'aegis' ? 7.5 : 4.8) * (this.overchargeTimer > 0 ? 1.6 : 1.0) * this.powerMult;
            if (healTarget === 'player') {
              player.healIntegrity(healRate * dt);
              healTargetPos = playerPos;
            } else if (lowestDrone) {
              lowestDrone.hp = Math.min(lowestDrone.maxHp, lowestDrone.hp + healRate * 1.35 * dt);
              healTargetPos = lowestDrone.position;
            }
            if (healTargetPos) {
              showTether = true;
              const arr = this.tetherGeo.attributes.position.array;
              arr[0] = d.position.x;
              arr[1] = d.position.y;
              arr[2] = d.position.z;
              arr[3] = healTargetPos.x;
              arr[4] = healTargetPos.y + 0.4;
              arr[5] = healTargetPos.z;
              this.tetherGeo.attributes.position.needsUpdate = true;
              this.tetherMat.opacity = 0.55 + Math.sin(elapsedTime * 9.0) * 0.25;
            }
          }
        }
      }
    }

    this.tetherLine.visible = showTether;

    // Step drone projectiles
    for (let i = this.projectiles.length - 1; i >= 0; i -= 1) {
      const p = this.projectiles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.group.remove(p.mesh);
        p.mat.dispose();
        this.projectiles.splice(i, 1);
        continue;
      }

      if (p.target?.alive) {
        const desired = p.target.position.clone().sub(p.mesh.position).normalize().multiplyScalar(p.vel.length());
        p.vel.lerp(desired, Math.min(1, dt * 6.5));
      }
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.rotation.y += dt * 8.0;

      // Check hit against any living target
      let hitTarget = null;
      for (const e of targets) {
        if (!e?.alive) continue;
        if (p.mesh.position.distanceTo(e.position) < (e.hitRadius || 1.4) + 0.65) {
          hitTarget = e;
          break;
        }
      }

      if (hitTarget) {
        const dir = p.vel.clone().normalize();
        const res = hitTarget.takeDamage?.(p.damage, dir, { heavy: p.isCombo, plunge: false });
        onHitEnemy?.({ enemy: hitTarget, result: res, damage: p.damage, isDrone: true });
        this.group.remove(p.mesh);
        p.mat.dispose();
        this.projectiles.splice(i, 1);
      }
    }
  }

  getHudSnapshot() {
    const stanceObj = DRONE_STANCES.find((s) => s.id === this.stance) || DRONE_STANCES[0];
    const unlocked = this.getUnlockedDrones();
    return {
      stance: this.stance,
      stanceLabel: stanceObj.label,
      stanceColor: stanceObj.color,
      comboCooldown: this.comboCooldown,
      comboReady: this.comboCooldown <= 0 && unlocked.some((d) => !d.downed),
      fortressActive: this.fortressDomeTimer > 0,
      unlockedCount: unlocked.length,
      drones: unlocked.map((d) => ({
        id: d.id,
        name: d.name,
        role: d.role,
        tier: d.tier,
        hp: Math.round(d.hp),
        maxHp: d.maxHp,
        hpPct: Math.round((d.hp / Math.max(1, d.maxHp)) * 100),
        shield: Math.round(d.shield),
        maxShield: d.maxShield,
        shieldPct: Math.round((d.shield / Math.max(1, d.maxShield)) * 100),
        downed: d.downed,
        accent: d.accent,
      })),
    };
  }
}
