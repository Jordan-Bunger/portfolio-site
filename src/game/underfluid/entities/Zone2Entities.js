/**
 * Zone2Entities — Lethal Fracture Chasm Enemies & 3-Phase Zone 2 Boss: KHOR-VEXIS
 *
 * Designed to be genuinely Souls-like and dangerous (hard enough to die on!):
 *   1. Zone2ChasmHostile:
 *      - Abyssal Reaper (fast twin-blade crimson ambusher, 32 dmg lunges)
 *      - Void Spire Lance (long-range tracking plasma sniper, 26 dmg volleys)
 *      - Fracture Juggernaut (armored elite bridge guardian, 40 dmg shockwaves)
 *   2. KhorVexisBoss ("KHOR-VEXIS, THE ABYSSAL ARBITER"):
 *      - 760 HP · 3 Escalating Phases
 *      - Fast parriable 2-hit / 3-hit cleave chains, homing Arbiter Spears (reflectable),
 *        and arena-slicing Crimson Judgement Beams + Abyssal Detonations!
 */

import * as THREE from 'three';
import { LEVEL2_ENCOUNTER_SPAWNS } from '../data/levelTopology.js';
import { createSilicateMaterial } from '../shaders/underfluidShaders.js';
import { ZONE2_LANDMARKS, getZoneFloorY } from '../systems/AtollWorldMath.js';
import {
  DeathShatterController,
  buildArticulatedBlade,
  buildCrystalCluster,
  buildEnergyVeinNodes,
  buildSegmentedPlateRing,
  createGlowAccentMaterial,
  createMineralTrimMaterial,
} from './ProceduralRigParts.js';

export class Zone2ChasmHostile {
  constructor({
    id,
    codexId,
    name,
    archetype = 'reaper', // 'reaper' | 'lance' | 'juggernaut'
    homePos,
    baseHp = 155,
    baseDamage = 32,
    shardReward = 145,
    hitRadius = 1.65,
    worldScene = null,
  }) {
    this.id = id;
    this.codexId = codexId;
    this.speciesId = archetype;
    this.name = name;
    this.archetype = archetype;
    this.biome = 'fluid';
    this.isZone2 = true;
    this.isElite = archetype === 'juggernaut';
    this.worldScene = worldScene;

    this.homePos = homePos.clone();
    this.position = homePos.clone();
    this.velocity = new THREE.Vector3();
    this.baseMaxIntegrity = baseHp;
    this.maxIntegrity = baseHp;
    this.integrity = baseHp;
    this.baseDamage = baseDamage;
    this.damageScale = 1.0;
    this.baseShardReward = shardReward;
    this.shardReward = shardReward;
    this.hitRadius = hitRadius;
    this.alive = true;

    this.state = 'PATROL'; // PATROL | TELEGRAPH | ATTACK | RECOVERY | STAGGERED
    this.stateTimer = 0;
    this.attackCooldown = 0.8 + Math.random() * 0.6;
    this.hitFlash = 0;
    this.didHitThisSwing = false;
    this.lungeDir = new THREE.Vector3(0, 0, 1);
    this.projectiles = [];
    this._projGeo = new THREE.OctahedronGeometry(0.28, 0);

    this.group = new THREE.Group();
    this.group.position.copy(this.position);

    const rimHex =
      archetype === 'juggernaut' ? 0xf97316 : archetype === 'lance' ? 0xf59e0b : 0xe11d48;
    this.rimHex = rimHex;
    this.mat = createSilicateMaterial({
      coreColor: 0x240b14,
      rimColor: rimHex,
      telegraphColor: 0xfde047,
      fresnelPower: 2.0,
    });

    this._buildMesh(archetype, rimHex);
    this.deathAnim = new DeathShatterController({
      group: this.group,
      mat: this.mat,
      accentColor: rimHex,
      duration: archetype === 'juggernaut' ? 1.1 : 0.9,
      excludeObjects: [this.seismicRing, this.aimLaser].filter(Boolean),
    });
  }

  _buildMesh(archetype, rimHex) {
    const obsidianMat = createMineralTrimMaterial({
      color: 0x120918,
      emissive: rimHex,
      emissiveIntensity: 0.34,
      roughness: 0.28,
      metalness: 0.76,
    });
    const glowMat = createGlowAccentMaterial(rimHex, 0.92);

    this.scythes = [];
    this.seismicRing = null;
    this.seismicRingMat = null;
    this.seismicWaveTimer = 0;
    this.aimLaser = null;
    this.aimLaserMat = null;

    if (archetype === 'reaper') {
      // Sleek obsidian mantis-silicate ambusher with articulated twin curved plasma-scythes
      this.core = new THREE.Mesh(new THREE.OctahedronGeometry(1.08, 1), this.mat);
      this.core.scale.set(0.84, 1.32, 1.35);
      this.group.add(this.core);

      const visor = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.14, 0.22), glowMat);
      visor.position.set(0, 0.36, -1.05);
      this.group.add(visor);

      const spineCrest = buildCrystalCluster({
        count: 5,
        radius: 0.38,
        heightMin: 0.5,
        heightMax: 0.95,
        tipRadius: 0.04,
        baseRadius: 0.12,
        radialTilt: 0.52,
        material: obsidianMat,
        yOffset: 0.72,
      });
      this.group.add(spineCrest);

      for (const s of [-1, 1]) {
        const armPivot = new THREE.Group();
        armPivot.position.set(s * 0.95, 0.15, -0.35);
        const blade = buildArticulatedBlade({
          length: 2.15,
          width: 0.26,
          thickness: 0.08,
          bladeMat: obsidianMat,
          edgeColor: 0xfb7185,
          guardMat: this.mat,
          curved: true,
        });
        blade.rotation.z = s * 0.78;
        blade.rotation.x = -0.38;
        armPivot.add(blade);
        this.group.add(armPivot);
        this.scythes.push({ pivot: armPivot, side: s });
      }
    } else if (archetype === 'lance') {
      // Elongated segmented rail-obelisk sniper with sliding focusing barrels & targeting laser
      this.core = new THREE.Mesh(new THREE.OctahedronGeometry(0.92, 1), this.mat);
      this.core.scale.set(0.72, 1.9, 0.72);
      this.group.add(this.core);

      const collar = buildSegmentedPlateRing({
        count: 4,
        radius: 1.05,
        plateWidth: 0.34,
        plateHeight: 1.55,
        plateDepth: 0.14,
        tilt: 0.08,
        material: obsidianMat,
        glowColor: 0xfde047,
      });
      this.group.add(collar);

      this.halo = new THREE.Group();
      const ringA = new THREE.Mesh(new THREE.TorusGeometry(1.55, 0.055, 8, 36), glowMat);
      const nodes = buildEnergyVeinNodes({ count: 6, radius: 1.55, size: 0.13, color: 0xfde047 });
      this.halo.add(ringA, nodes);
      this.group.add(this.halo);

      this.aimLaserMat = new THREE.MeshBasicMaterial({
        color: 0xfde047,
        transparent: true,
        opacity: 0,
        toneMapped: false,
        depthWrite: false,
      });
      const laserGeo = new THREE.CylinderGeometry(0.035, 0.035, 22, 6);
      laserGeo.rotateX(Math.PI * 0.5);
      laserGeo.translate(0, 0, -11);
      this.aimLaser = new THREE.Mesh(laserGeo, this.aimLaserMat);
      this.aimLaser.visible = false;
      this.group.add(this.aimLaser);
    } else {
      // Fracture Juggernaut — massive twin-shouldered obsidian dreadnought + visible seismic AoE ring!
      this.core = new THREE.Mesh(new THREE.DodecahedronGeometry(1.65, 0), this.mat);
      this.group.add(this.core);

      const crown = buildCrystalCluster({
        count: 6,
        radius: 0.95,
        heightMin: 0.85,
        heightMax: 1.45,
        tipRadius: 0.08,
        baseRadius: 0.28,
        radialTilt: 0.32,
        material: obsidianMat,
        yOffset: 1.35,
      });
      this.group.add(crown);

      const shoulderPlates = buildSegmentedPlateRing({
        count: 6,
        radius: 1.92,
        plateWidth: 0.82,
        plateHeight: 2.15,
        plateDepth: 0.36,
        tilt: 0.14,
        material: obsidianMat,
        glowColor: 0xf97316,
      });
      this.group.add(shoulderPlates);

      const hammerCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.68, 0), glowMat);
      hammerCore.position.y = -1.65;
      hammerCore.scale.set(1.2, 0.85, 1.2);
      this.group.add(hammerCore);

      // Visible expanding radial seismic shockwave ring (fixes audit defect!)
      this.seismicRingMat = new THREE.MeshBasicMaterial({
        color: 0xf97316,
        transparent: true,
        opacity: 0,
        toneMapped: false,
        depthWrite: false,
      });
      this.seismicRing = new THREE.Mesh(
        new THREE.TorusGeometry(1.0, 0.16, 10, 56),
        this.seismicRingMat
      );
      this.seismicRing.rotation.x = Math.PI * 0.5;
      this.seismicRing.visible = false;
      this.group.add(this.seismicRing);
    }
  }

  applyDepthModifiers(mods) {
    const m = mods || { integrityScale: 1, shardScale: 1, damageScale: 1 };
    this.maxIntegrity = Math.round(this.baseMaxIntegrity * (m.integrityScale || 1));
    this.shardReward = Math.round(this.baseShardReward * (m.shardScale || 1));
    this.damageScale = m.damageScale || 1;
    if (this.alive && this.integrity > this.maxIntegrity) this.integrity = this.maxIntegrity;
  }

  reset() {
    this.deathAnim?.reset();
    this.position.copy(this.homePos);
    this.velocity.set(0, 0, 0);
    this.integrity = this.maxIntegrity;
    this.alive = true;
    this.state = 'PATROL';
    this.stateTimer = 0;
    this.hitFlash = 0;
    this.seismicWaveTimer = 0;
    if (this.seismicRing) this.seismicRing.visible = false;
    if (this.aimLaser) this.aimLaser.visible = false;
    this.group.visible = true;
    this.group.position.copy(this.position);
    this._clearProjectiles();
  }

  _clearProjectiles() {
    for (const p of this.projectiles) {
      this.worldScene?.remove(p.mesh);
      p.mat.dispose();
    }
    this.projectiles = [];
  }

  enterStagger(duration = 2.0) {
    if (!this.alive) return;
    this.state = 'STAGGERED';
    this.stateTimer = duration;
    this.hitFlash = 1.0;
    this.velocity.multiplyScalar(0.2);
  }

  takeDamage(amount, knockbackDir, { heavy = false, plunge = false } = {}) {
    if (!this.alive) return { killed: false, critical: false };
    const isStag = this.state === 'STAGGERED';
    const armorMult = this.archetype === 'juggernaut' && !isStag && !heavy && !plunge ? 0.62 : 1.0;
    const mult = isStag ? 1.75 : armorMult;
    this.integrity = Math.max(0, this.integrity - Math.round(amount * mult));
    this.hitFlash = 1.0;
    if (knockbackDir) {
      this.velocity.addScaledVector(knockbackDir, this.archetype === 'juggernaut' ? 2.5 : 5.5);
    }
    if ((heavy || plunge) && !isStag) this.enterStagger(1.55);
    if (this.integrity <= 0) {
      this.alive = false;
      this._clearProjectiles();
      if (this.seismicRing) this.seismicRing.visible = false;
      if (this.aimLaser) this.aimLaser.visible = false;
      this.deathAnim.trigger();
      return { killed: true, critical: isStag };
    }
    return { killed: false, critical: isStag };
  }

  update(dt, elapsedTime, playerPos, audio, onHitPlayer, { telegraphScale = 1.0 } = {}) {
    this._updateProjectiles(dt, playerPos, onHitPlayer, audio);
    if (!this.alive) {
      if (this.deathAnim?.active) this.deathAnim.update(dt);
      return;
    }

    // Bulletproof visibility invariant: Khor-Vexis can NEVER be engaged or unlocked while invisible!
    if (this.engaged || !this.veilLocked) {
      this.group.visible = true;
      if (this.group.scale.x < 0.5) this.group.scale.setScalar(1);
    }

    this.hitFlash = Math.max(0, this.hitFlash - dt * 4.5);
    this.stateTimer = Math.max(0, this.stateTimer - dt);
    this.attackCooldown = Math.max(0, this.attackCooldown - dt);

    const toP = playerPos.clone().sub(this.position);
    const dist = toP.length();
    let telegraphVal = 0;

    if (this.state === 'STAGGERED') {
      this.core.rotation.y += dt * 4.2;
      if (this.stateTimer <= 0) this.state = 'PATROL';
    } else if (this.state === 'PATROL') {
      if (dist < 28.0) {
        const dir = toP.clone().normalize();
        const idealDist = this.archetype === 'lance' ? 14.0 : this.archetype === 'juggernaut' ? 5.2 : 4.0;
        if (dist > idealDist) {
          this.velocity.addScaledVector(dir, (this.archetype === 'reaper' ? 16.5 : 10.5) * dt);
        }
        if (this.attackCooldown <= 0 && dist < (this.archetype === 'lance' ? 26.0 : 9.5)) {
          this.state = 'TELEGRAPH';
          this.stateTimer = (this.archetype === 'reaper' ? 0.56 : 0.78) * telegraphScale;
          this.lungeDir.copy(dir);
          this.didHitThisSwing = false;
          audio?.playTelegraph?.(this.archetype === 'juggernaut');
        }
      } else {
        const orbit = new THREE.Vector3(
          this.homePos.x + Math.cos(elapsedTime * 0.5) * 3.0,
          this.homePos.y + Math.sin(elapsedTime * 0.9) * 0.8,
          this.homePos.z + Math.sin(elapsedTime * 0.5) * 3.0
        );
        this.velocity.addScaledVector(orbit.sub(this.position), 2.0 * dt);
      }
    } else if (this.state === 'TELEGRAPH') {
      telegraphVal = 1 - this.stateTimer / Math.max(0.1, 0.65 * telegraphScale);
      if (this.stateTimer <= 0) {
        this.state = 'ATTACK';
        this.stateTimer = this.archetype === 'reaper' ? 0.34 : 0.42;
        if (this.archetype === 'lance') {
          this._fireLanceBolt(playerPos);
        } else if (this.archetype === 'reaper') {
          this.velocity.copy(this.lungeDir).multiplyScalar(22.5);
        } else {
          // Juggernaut radial seismic slam with unmistakable visual shockwave ring!
          audio?.playShockwave?.();
          this.seismicWaveTimer = 0.62;
          if (this.seismicRing) {
            this.seismicRing.visible = true;
            this.seismicRing.scale.setScalar(1.2);
          }
          if (dist < 7.8) {
            onHitPlayer?.(
              Math.round(this.baseDamage * this.damageScale),
              toP.normalize(),
              this,
              { isHeavy: true }
            );
          }
        }
      }
    } else if (this.state === 'ATTACK') {
      if (this.archetype === 'reaper' && !this.didHitThisSwing && dist < 2.65) {
        this.didHitThisSwing = true;
        onHitPlayer?.(
          Math.round(this.baseDamage * this.damageScale),
          this.lungeDir.clone(),
          this,
          { parryable: true }
        );
      }
      if (this.stateTimer <= 0) {
        this.state = 'RECOVERY';
        this.stateTimer = this.archetype === 'reaper' ? 0.65 : 1.0;
        this.attackCooldown = this.archetype === 'reaper' ? 1.1 : 1.7;
      }
    } else if (this.state === 'RECOVERY') {
      if (this.stateTimer <= 0) this.state = 'PATROL';
    }

    this.velocity.multiplyScalar(Math.exp(-3.4 * dt));
    this.position.addScaledVector(this.velocity, dt);
    const minY = getZoneFloorY(this.position.z) + 1.4;
    if (this.position.y < minY) this.position.y = minY;
    this.group.position.copy(this.position);
    this.core.rotation.y += dt * (this.state === 'TELEGRAPH' ? 6.0 : 1.3);
    if (this.halo) this.halo.rotation.z -= dt * 2.1;

    // Animate Abyssal Reaper twin scythes on telegraph windup & lunge slash
    if (this.scythes?.length) {
      for (const sc of this.scythes) {
        const targetSwing =
          this.state === 'TELEGRAPH'
            ? -sc.side * 0.72
            : this.state === 'ATTACK'
            ? sc.side * 0.95
            : Math.sin(elapsedTime * 2.4) * 0.14;
        sc.pivot.rotation.y += (targetSwing - sc.pivot.rotation.y) * Math.min(1, dt * 12);
      }
    }

    // Animate Void Spire Lance targeting sightline during telegraph
    if (this.aimLaser && this.aimLaserMat) {
      const showLaser = this.state === 'TELEGRAPH';
      this.aimLaser.visible = showLaser;
      if (showLaser) {
        this.aimLaser.lookAt(playerPos);
        this.aimLaserMat.opacity = 0.35 + telegraphVal * 0.55;
      }
    }

    // Animate Fracture Juggernaut expanding seismic shockwave ring
    if (this.seismicWaveTimer > 0 && this.seismicRing && this.seismicRingMat) {
      this.seismicWaveTimer = Math.max(0, this.seismicWaveTimer - dt);
      const frac = 1 - this.seismicWaveTimer / 0.62;
      this.seismicRing.scale.setScalar(1.2 + frac * 7.2);
      this.seismicRingMat.opacity = Math.max(0, (1 - frac) * 0.92);
      if (this.seismicWaveTimer <= 0) this.seismicRing.visible = false;
    }

    this.mat.uniforms.uTime.value = elapsedTime;
    this.mat.uniforms.uTelegraph.value = telegraphVal;
    this.mat.uniforms.uHitFlash.value = this.hitFlash;
  }

  _fireLanceBolt(targetPos) {
    if (!this.worldScene) return;
    const mat = new THREE.MeshBasicMaterial({ color: 0xf97316, toneMapped: false });
    const mesh = new THREE.Mesh(this._projGeo, mat);
    mesh.position.copy(this.position);
    this.worldScene.add(mesh);
    const dir = targetPos.clone().sub(this.position).normalize();
    this.projectiles.push({ mesh, mat, vel: dir.multiplyScalar(21.0), life: 3.4, reflected: false });
  }

  _updateProjectiles(dt, playerPos, onHitPlayer, audio) {
    for (let i = this.projectiles.length - 1; i >= 0; i -= 1) {
      const p = this.projectiles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.worldScene?.remove(p.mesh);
        p.mat.dispose();
        this.projectiles.splice(i, 1);
        continue;
      }
      if (!p.reflected) {
        p.mesh.position.addScaledVector(p.vel, dt);
        if (p.mesh.position.distanceTo(playerPos) < 1.65) {
          const res = onHitPlayer?.(
            Math.round(this.baseDamage * this.damageScale),
            p.vel.clone().normalize(),
            this,
            { isProjectile: true }
          );
          if (res === 'reflected') {
            p.reflected = true;
            p.life = 2.6;
            p.mat.color.setHex(0x5eead4);
            continue;
          }
          this.worldScene?.remove(p.mesh);
          p.mat.dispose();
          this.projectiles.splice(i, 1);
        }
      } else {
        const toE = this.position.clone().sub(p.mesh.position);
        const d = toE.length();
        p.mesh.position.addScaledVector(toE.divideScalar(Math.max(0.01, d)), 28 * dt);
        if (d < 1.8) {
          this.enterStagger(2.2);
          this.takeDamage(55, new THREE.Vector3(), { heavy: true });
          audio?.playLithicHit?.(true);
          this.worldScene?.remove(p.mesh);
          p.mat.dispose();
          this.projectiles.splice(i, 1);
        }
      }
    }
  }
}

export function createZone2Enemies(worldScene) {
  return LEVEL2_ENCOUNTER_SPAWNS.map(
    (s) =>
      new Zone2ChasmHostile({
        id: s.id,
        codexId: s.codexId,
        name: s.name,
        archetype: s.archetype,
        homePos: new THREE.Vector3(s.pos[0], s.pos[1], s.pos[2]),
        baseHp: s.baseHp,
        baseDamage: s.baseDamage,
        shardReward: s.shardReward,
        hitRadius: s.hitRadius || 1.65,
        worldScene,
      })
  );
}

/**
 * KhorVexisBoss — KHOR-VEXIS, THE ABYSSAL ARBITER (Zone 2 Final Boss — 3-Phase Souls Duel)
 */
export class KhorVexisBoss {
  constructor({ worldScene, onPhaseChange = null, onDefeated = null } = {}) {
    this.id = 'boss-khor-vexis';
    this.codexId = 'boss-khor-vexis';
    this.speciesId = 'boss';
    this.isBoss = true;
    this.isZone2Boss = true;
    this.name = 'KHOR-VEXIS, THE ABYSSAL ARBITER';
    this.biome = 'fluid';
    this.worldScene = worldScene;
    this.onPhaseChange = onPhaseChange;
    this.onDefeated = onDefeated;

    const s = ZONE2_LANDMARKS.arbitralSanctum;
    this.homePos = new THREE.Vector3(s.x, s.y, s.z);
    this.position = this.homePos.clone();
    this.velocity = new THREE.Vector3();

    this.baseMaxIntegrity = 760;
    this.maxIntegrity = 760;
    this.integrity = 760;
    this.baseShardReward = 2600;
    this.shardReward = 2600;
    this.damageScale = 1.0;
    this.hitRadius = 3.3;
    this.alive = true;
    this.engaged = false;
    this.veilLocked = true; // Hidden & dormant behind opaque Arbitral Sanctum Resonance Veil until traversed!
    this.phase = 1; // 1 | 2 | 3
    this.state = 'DORMANT'; // DORMANT | IDLE | TELEGRAPH | CLEAVE | SPEARS | DETONATE | STAGGERED | RECOVERY
    this.stateTimer = 0;
    this.comboSwingsLeft = 0;
    this.didHitSwing = false;
    this.nextPatternIdx = 0;
    this.hitFlash = 0;
    this.spears = [];
    this._spearGeo = new THREE.ConeGeometry(0.32, 1.35, 5);
    this._spearGeo.rotateX(Math.PI * 0.5);

    this.group = new THREE.Group();
    this.group.position.copy(this.position);

    this.mat = createSilicateMaterial({
      coreColor: 0x1c0612,
      rimColor: 0xe11d48,
      telegraphColor: 0xfde047,
      fresnelPower: 1.65,
    });
    const obsidianMat = createMineralTrimMaterial({
      color: 0x120512,
      emissive: 0xe11d48,
      emissiveIntensity: 0.38,
      roughness: 0.24,
      metalness: 0.78,
    });
    const goldMat = createGlowAccentMaterial(0xfde047, 0.94);

    // Towering Arbiter Blade-Monolith Body + Royal Mantle Collar + Horned Judicial Crown
    this.core = new THREE.Mesh(new THREE.OctahedronGeometry(2.6, 1), this.mat);
    this.core.scale.set(0.95, 1.68, 0.95);
    this.group.add(this.core);

    const royalMantle = buildSegmentedPlateRing({
      count: 8,
      radius: 2.75,
      plateWidth: 0.98,
      plateHeight: 1.65,
      plateDepth: 0.32,
      tilt: 0.28,
      material: obsidianMat,
      glowColor: 0xfde047,
    });
    royalMantle.position.y = 0.65;
    this.group.add(royalMantle);

    const judgeCrest = buildCrystalCluster({
      count: 8,
      radius: 1.45,
      heightMin: 1.5,
      heightMax: 2.8,
      tipRadius: 0.08,
      baseRadius: 0.36,
      radialTilt: 0.32,
      material: obsidianMat,
      yOffset: 2.9,
    });
    this.group.add(judgeCrest);

    const visor = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.26, 0.36), goldMat);
    visor.position.set(0, 1.65, 2.15);
    this.group.add(visor);

    // Articulated Twin Cleaved-Crystal Greatswords (multi-part blades with golden edges & crossguards!)
    this.blades = [];
    for (const side of [-1, 1]) {
      const pivot = new THREE.Group();
      pivot.position.set(side * 3.65, 0.35, 0.35);
      const sword = buildArticulatedBlade({
        length: 5.4,
        width: 0.68,
        thickness: 0.22,
        bladeMat: obsidianMat,
        edgeColor: 0xfde047,
        guardMat: this.mat,
        curved: false,
      });
      sword.position.y = -2.2;
      sword.rotation.z = side * 0.22;
      pivot.add(sword);
      this.group.add(pivot);
      this.blades.push(pivot);
    }

    // Unfurling Phase II / III Radiant Energy Wings
    this.phaseWings = new THREE.Group();
    for (const side of [-1, 1]) {
      for (let w = 0; w < 3; w += 1) {
        const wingPinion = new THREE.Mesh(
          new THREE.ConeGeometry(0.45 - w * 0.08, 5.2 - w * 0.8, 4),
          w === 0 ? goldMat : obsidianMat
        );
        wingPinion.position.set(side * (3.6 + w * 1.15), 1.8 - w * 0.9, -1.65);
        wingPinion.rotation.z = -side * (1.05 + w * 0.26);
        wingPinion.scale.set(0.65, 1.0, 0.22);
        this.phaseWings.add(wingPinion);
      }
    }
    this.phaseWings.visible = false;
    this.group.add(this.phaseWings);

    // Triple-Tier Gold Arbiter Crown Aura
    this.bossCrown = new THREE.Group();
    this.bossCrown.position.y = 5.2;
    const crownRing = new THREE.Mesh(
      new THREE.TorusGeometry(2.65, 0.12, 6, 8),
      new THREE.MeshBasicMaterial({ color: 0xfde047, toneMapped: false })
    );
    crownRing.rotation.x = Math.PI * 0.5;
    const crownNodes = buildEnergyVeinNodes({ count: 8, radius: 2.65, size: 0.24, color: 0xfbbf24 });
    crownNodes.rotation.x = Math.PI * 0.5;
    this.bossCrown.add(crownRing, crownNodes);
    this.group.add(this.bossCrown);

    this.outerHaloMat = new THREE.MeshBasicMaterial({
      color: 0xe11d48,
      transparent: true,
      opacity: 0.84,
      toneMapped: false,
    });
    this.outerHalo = new THREE.Group();
    const outerRingMesh = new THREE.Mesh(new THREE.TorusGeometry(4.35, 0.13, 10, 56), this.outerHaloMat);
    const outerHaloNodes = buildEnergyVeinNodes({ count: 8, radius: 4.35, size: 0.24, color: 0xfde047 });
    this.outerHalo.add(outerRingMesh, outerHaloNodes);
    this.group.add(this.outerHalo);

    this.waveMat = new THREE.MeshBasicMaterial({
      color: 0xf97316,
      transparent: true,
      opacity: 0,
      toneMapped: false,
    });
    this.waveMesh = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.22, 10, 56), this.waveMat);
    this.waveMesh.rotation.x = Math.PI * 0.5;
    this.waveMesh.visible = false;
    this.group.add(this.waveMesh);
    this.waveRadius = 0;
    this.waveHit = false;

    // 2.5s monumental boss death animation
    this.deathAnim = new DeathShatterController({
      group: this.group,
      mat: this.mat,
      accentColor: 0xfbbf24,
      duration: 2.5,
      isBoss: true,
      excludeObjects: [this.waveMesh],
    });

    // Concealed behind opaque Arbitral Sanctum Resonance Veil until traversed!
    this.group.visible = false;
  }

  revealForCutscene() {
    this.deathAnim?.reset();
    this.veilLocked = false;
    this.group.visible = true;
    this.group.scale.setScalar(1);
    this.group.position.copy(this.position);
    this.hitFlash = 0.85;
  }

  awaken() {
    if (this.engaged || !this.alive) return;
    this.deathAnim?.reset();
    this.veilLocked = false;
    this.group.visible = true;
    this.group.scale.setScalar(1);
    this.engaged = true;
    this.state = 'IDLE';
    this.stateTimer = 0.9;
    this.onPhaseChange?.(1);
  }

  applyDepthModifiers(mods) {
    const m = mods || { integrityScale: 1, shardScale: 1, damageScale: 1 };
    this.maxIntegrity = Math.round(this.baseMaxIntegrity * (m.integrityScale || 1));
    this.shardReward = Math.round(this.baseShardReward * (m.shardScale || 1));
    this.damageScale = m.damageScale || 1;
    if (this.alive && this.integrity > this.maxIntegrity) this.integrity = this.maxIntegrity;
  }

  reset({ veilLocked = true } = {}) {
    this.deathAnim?.reset();
    this.position.copy(this.homePos);
    this.velocity.set(0, 0, 0);
    this.integrity = this.maxIntegrity;
    this.alive = true;
    this.engaged = false;
    this.veilLocked = Boolean(veilLocked);
    this.phase = 1;
    this.state = 'DORMANT';
    this.stateTimer = 0;
    this.hitFlash = 0;
    this.waveMesh.visible = false;
    if (this.phaseWings) this.phaseWings.visible = false;
    this.mat.uniforms.uRimColor.value.setHex(0xe11d48);
    this.outerHaloMat?.color.setHex(0xe11d48);
    this.group.visible = !this.veilLocked;
    this.group.position.copy(this.position);
    this.group.scale.setScalar(1);
    this._clearSpears();
  }

  _clearSpears() {
    for (const s of this.spears) {
      this.worldScene?.remove(s.mesh);
      s.mat.dispose();
    }
    this.spears = [];
  }

  enterStagger(duration = 2.4) {
    if (!this.alive) return;
    this.state = 'STAGGERED';
    this.stateTimer = duration;
    this.hitFlash = 1.0;
    this.velocity.multiplyScalar(0.15);
  }

  takeDamage(amount, knockbackDir, { heavy = false, plunge = false } = {}) {
    if (!this.alive) return { killed: false, critical: false };
    if (!this.engaged) {
      this.revealForCutscene();
      this.engaged = true;
      this.state = 'IDLE';
      this.stateTimer = 0.8;
      this.onPhaseChange?.(1);
    }
    const isStag = this.state === 'STAGGERED';
    const mult = isStag ? 1.65 : 1.0;
    this.integrity = Math.max(0, this.integrity - Math.round(amount * mult));
    this.hitFlash = 1.0;

    const pct = this.integrity / Math.max(1, this.maxIntegrity);
    if (this.phase === 1 && pct <= 0.65 && this.integrity > 0) {
      this.phase = 2;
      this.mat.uniforms.uRimColor.value.setHex(0xf97316);
      this.outerHaloMat?.color.setHex(0xf97316);
      if (this.phaseWings) this.phaseWings.visible = true;
      this.onPhaseChange?.(2);
    } else if (this.phase === 2 && pct <= 0.3 && this.integrity > 0) {
      this.phase = 3;
      this.mat.uniforms.uRimColor.value.setHex(0xfbbf24);
      this.outerHaloMat?.color.setHex(0xfbbf24);
      if (this.phaseWings) this.phaseWings.visible = true;
      this.onPhaseChange?.(3);
    }

    if (this.integrity <= 0) {
      this.alive = false;
      this.engaged = false;
      this.waveMesh.visible = false;
      this._clearSpears();
      this.deathAnim.trigger();
      this.onDefeated?.();
      return { killed: true, critical: isStag };
    }
    return { killed: false, critical: isStag || plunge || heavy };
  }

  update(dt, elapsedTime, playerPos, audio, onHitPlayer, { telegraphScale = 1.0 } = {}) {
    this._updateSpears(dt, playerPos, onHitPlayer, audio);
    if (!this.alive) {
      if (this.deathAnim?.active) this.deathAnim.update(dt);
      return;
    }

    // Bulletproof visibility invariant: Khor-Vexis can NEVER be engaged or unlocked while invisible!
    if (this.engaged || !this.veilLocked) {
      this.group.visible = true;
      if (this.group.scale.x < 0.5) this.group.scale.setScalar(1);
    }

    this.hitFlash = Math.max(0, this.hitFlash - dt * 4.2);
    this.stateTimer = Math.max(0, this.stateTimer - dt);

    const toP = playerPos.clone().sub(this.position);
    const dist = toP.length();
    let telegraphVal = 0;

    if (this.state === 'DORMANT') {
      if (this.veilLocked) return;
      if (dist < 22.0) {
        this.awaken();
      }
    } else if (this.state === 'IDLE') {
      const dir = dist > 0.01 ? toP.clone().normalize() : new THREE.Vector3(0, 0, 1);
      this.velocity.addScaledVector(dir, (8.5 + this.phase * 2.2) * dt);
      if (this.stateTimer <= 0) {
        const patterns = ['CLEAVE', 'SPEARS', 'DETONATE'];
        this._queuedAttack = patterns[this.nextPatternIdx % patterns.length];
        this.nextPatternIdx += 1;
        this.state = 'TELEGRAPH';
        this.stateTimer = Math.max(0.45, (0.85 - this.phase * 0.1) * telegraphScale);
        audio?.playTelegraph?.(true);
      }
    } else if (this.state === 'TELEGRAPH') {
      telegraphVal = 1 - this.stateTimer / Math.max(0.1, 0.72 * telegraphScale);
      if (this.stateTimer <= 0) {
        if (this._queuedAttack === 'CLEAVE') {
          this.state = 'CLEAVE';
          this.comboSwingsLeft = this.phase >= 2 ? 3 : 2;
          this.stateTimer = 0.36;
          this.didHitSwing = false;
          const dir = toP.clone().normalize();
          this.velocity.copy(dir).multiplyScalar(25.0 + this.phase * 2.5);
        } else if (this._queuedAttack === 'SPEARS') {
          this.state = 'SPEARS';
          this.stateTimer = 0.65;
          this._spawnSpearVolley(playerPos, 3 + this.phase);
        } else {
          this.state = 'DETONATE';
          this.stateTimer = 1.15;
          this.waveRadius = 2.0;
          this.waveHit = false;
          this.waveMesh.visible = true;
          audio?.playShockwave?.();
        }
      }
    } else if (this.state === 'CLEAVE') {
      if (!this.didHitSwing && dist < 5.2) {
        this.didHitSwing = true;
        onHitPlayer?.(
          Math.round((34 + this.phase * 5) * this.damageScale),
          toP.normalize(),
          this,
          { parryable: true }
        );
      }
      if (this.stateTimer <= 0) {
        this.comboSwingsLeft -= 1;
        if (this.comboSwingsLeft > 0) {
          this.stateTimer = 0.34;
          this.didHitSwing = false;
          const dir = playerPos.clone().sub(this.position).normalize();
          this.velocity.copy(dir).multiplyScalar(24.0 + this.phase * 2.5);
          audio?.playTelegraph?.(false);
        } else {
          this.state = 'RECOVERY';
          this.stateTimer = Math.max(0.55, 1.15 - this.phase * 0.16);
        }
      }
    } else if (this.state === 'SPEARS') {
      if (this.stateTimer <= 0) {
        this.state = 'RECOVERY';
        this.stateTimer = 0.85;
      }
    } else if (this.state === 'DETONATE') {
      this.waveRadius += (19.0 + this.phase * 3.5) * dt;
      this.waveMesh.scale.setScalar(this.waveRadius);
      this.waveMat.opacity = Math.max(0, 1 - this.waveRadius / 24.0);
      if (!this.waveHit && Math.abs(dist - this.waveRadius) < 1.9 && Math.abs(playerPos.y - this.position.y) < 3.6) {
        this.waveHit = true;
        onHitPlayer?.(
          Math.round((40 + this.phase * 4) * this.damageScale),
          toP.normalize(),
          this,
          { isHeavy: true }
        );
      }
      if (this.stateTimer <= 0) {
        this.waveMesh.visible = false;
        this.state = 'RECOVERY';
        this.stateTimer = 0.9;
      }
    } else if (this.state === 'STAGGERED' || this.state === 'RECOVERY') {
      if (this.stateTimer <= 0) {
        this.state = 'IDLE';
        this.stateTimer = Math.max(0.45, 0.95 - this.phase * 0.14);
      }
    }

    this.velocity.multiplyScalar(Math.exp(-3.2 * dt));
    this.position.addScaledVector(this.velocity, dt);
    // Keep Khor-Vexis centered inside Arbitral Sanctum
    const dx = this.position.x - this.homePos.x;
    const dz = this.position.z - this.homePos.z;
    const r = Math.hypot(dx, dz);
    if (r > 18.0) {
      this.position.x = this.homePos.x + (dx / r) * 18.0;
      this.position.z = this.homePos.z + (dz / r) * 18.0;
    }
    this.position.y = Math.max(-22.5, Math.min(-10.0, this.position.y));
    this.group.position.copy(this.position);

    this.core.rotation.y = elapsedTime * (0.9 + this.phase * 0.35);
    this.outerHalo.rotation.x = elapsedTime * 1.1;
    this.outerHalo.rotation.y = -elapsedTime * 0.8;
    this.bossCrown.rotation.y = elapsedTime * 1.6;
    this.blades.forEach((b, idx) => {
      const side = idx === 0 ? -1 : 1;
      b.position.y = 0.35 + Math.sin(elapsedTime * 2.6 + idx * Math.PI) * 0.55;
      const targetPitch =
        this.state === 'TELEGRAPH' ? -0.85 : this.state === 'CLEAVE' ? 1.15 : Math.sin(elapsedTime * 2.0 + idx) * 0.14;
      b.rotation.x += (targetPitch - b.rotation.x) * Math.min(1, dt * 11);
      b.rotation.y = side * (this.state === 'CLEAVE' ? 0.45 : 0.12);
    });
    if (this.phaseWings?.visible) {
      const flap = 1 + Math.sin(elapsedTime * 4.2) * 0.08;
      this.phaseWings.scale.set(flap, 1, 1);
    }

    this.mat.uniforms.uTime.value = elapsedTime;
    this.mat.uniforms.uTelegraph.value = telegraphVal;
    this.mat.uniforms.uHitFlash.value = this.hitFlash;
  }

  _spawnSpearVolley(playerPos, count) {
    if (!this.worldScene) return;
    for (let i = 0; i < count; i += 1) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xfbbf24, toneMapped: false });
      const mesh = new THREE.Mesh(this._spearGeo, mat);
      const spread = (i - (count - 1) * 0.5) * 1.8;
      mesh.position.copy(this.position).add(new THREE.Vector3(spread, 1.4, 0));
      this.worldScene.add(mesh);
      const dir = playerPos.clone().sub(mesh.position).normalize();
      this.spears.push({ mesh, mat, vel: dir.multiplyScalar(20.0 + this.phase * 2.0), life: 4.0, reflected: false });
    }
  }

  _updateSpears(dt, playerPos, onHitPlayer, audio) {
    for (let i = this.spears.length - 1; i >= 0; i -= 1) {
      const s = this.spears[i];
      s.life -= dt;
      if (s.life <= 0) {
        this.worldScene?.remove(s.mesh);
        s.mat.dispose();
        this.spears.splice(i, 1);
        continue;
      }
      if (!s.reflected) {
        const toP = playerPos.clone().sub(s.mesh.position).normalize();
        s.vel.lerp(toP.multiplyScalar(20.0 + this.phase * 2.0), Math.min(1, dt * 1.1));
        s.mesh.position.addScaledVector(s.vel, dt);
        s.mesh.lookAt(s.mesh.position.clone().add(s.vel));
        if (s.mesh.position.distanceTo(playerPos) < 1.8) {
          const res = onHitPlayer?.(
            Math.round((26 + this.phase * 4) * this.damageScale),
            s.vel.clone().normalize(),
            this,
            { isProjectile: true }
          );
          if (res === 'reflected') {
            s.reflected = true;
            s.life = 2.8;
            s.mat.color.setHex(0x5eead4);
            continue;
          }
          this.worldScene?.remove(s.mesh);
          s.mat.dispose();
          this.spears.splice(i, 1);
        }
      } else {
        const toB = this.position.clone().sub(s.mesh.position);
        const d = toB.length();
        s.mesh.position.addScaledVector(toB.divideScalar(Math.max(0.01, d)), 34 * dt);
        if (d < 3.4) {
          this.enterStagger(2.2);
          this.takeDamage(68, new THREE.Vector3(), { heavy: true });
          audio?.playLithicHit?.(true);
          this.worldScene?.remove(s.mesh);
          s.mat.dispose();
          this.spears.splice(i, 1);
        }
      }
    }
  }
}
