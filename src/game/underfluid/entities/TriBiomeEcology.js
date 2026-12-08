/**
 * TriBiomeEcology — Land & Air Hostiles, Stronghold Guardians & Living Ambient Fauna
 *
 * All entities share the standard combat target interface (`id, name, biome, position,
 * hitRadius, alive, state, integrity, maxIntegrity, takeDamage, enterStagger, reset, update`)
 * and respond to shared `sampleEnvironmentForce` currents/wind-shear!
 */

import * as THREE from 'three';
import { createSilicateMaterial } from '../shaders/underfluidShaders.js';
import {
  ATOLL_LANDMARKS,
  SKY_PLATFORMS,
  isInSanctuarySafeZone,
  sampleAtollGroundY,
  sampleEnvironmentForce,
} from '../systems/AtollWorldMath.js';

export class BiomeGuardianHostile {
  constructor({
    id,
    name,
    biome,
    homePos,
    strongholdKey = null,
    isElite = false,
    baseHp = 110,
    hitRadius = 1.65,
    shardReward = 95,
    coreColor = 0x2b1712,
    rimColor = 0xf97316,
    worldScene = null,
  }) {
    this.id = id;
    this.name = name;
    this.speciesId = biome === 'air' ? 'weaver' : biome === 'land' ? 'sentinel' : 'stalker';
    this.biome = biome;
    this.strongholdKey = strongholdKey;
    this.isElite = isElite;
    this.worldScene = worldScene;

    this.homePos = homePos.clone();
    this.position = homePos.clone();
    this.velocity = new THREE.Vector3();
    this.baseMaxIntegrity = baseHp;
    this.maxIntegrity = baseHp;
    this.integrity = baseHp;
    this.baseShardReward = shardReward;
    this.shardReward = shardReward;
    this.damageScale = 1.0;
    this.hitRadius = hitRadius;
    this.alive = true;

    this.state = 'PATROL'; // PATROL | TELEGRAPH | ATTACK | RECOVERY | STAGGERED
    this.stateTimer = 0;
    this.hitFlash = 0;
    this.attackCooldown = 1.2 + Math.random();
    this.projectiles = [];
    this._projGeo = new THREE.OctahedronGeometry(0.26, 0);

    this.group = new THREE.Group();
    this.group.position.copy(this.position);

    this.mat = createSilicateMaterial({
      coreColor,
      rimColor,
      telegraphColor: 0xfde047,
      fresnelPower: 2.0,
    });

    this._buildMesh(biome, rimColor, isElite);
  }

  _buildMesh(biome, rimColor, isElite) {
    const scale = isElite ? 1.35 : 1.0;
    if (biome === 'land') {
      // Armored Caldera Crusher / Skirmisher quadruped carapace
      this.core = new THREE.Mesh(new THREE.DodecahedronGeometry(0.95 * scale, 0), this.mat);
      this.core.scale.set(1.1, 0.82, 1.35);
      this.group.add(this.core);
      for (let i = 0; i < 4; i += 1) {
        const sx = i < 2 ? -1 : 1;
        const sz = i % 2 === 0 ? -0.65 : 0.65;
        const leg = new THREE.Mesh(new THREE.ConeGeometry(0.22 * scale, 1.05 * scale, 4), this.mat);
        leg.rotation.x = Math.PI;
        leg.position.set(sx * 0.85 * scale, -0.55 * scale, sz * scale);
        this.group.add(leg);
      }
    } else if (biome === 'air') {
      // Swept-wing Tempest Ray / Ion Interceptor
      this.core = new THREE.Mesh(new THREE.OctahedronGeometry(0.82 * scale, 0), this.mat);
      this.core.scale.set(0.8, 0.52, 1.55);
      this.group.add(this.core);
      const wing = new THREE.Mesh(new THREE.BoxGeometry(3.2 * scale, 0.08, 0.9 * scale), this.mat);
      this.group.add(wing);
    } else {
      // Abyssal Vent Warden (Hydro Stronghold guardian)
      this.core = new THREE.Mesh(new THREE.OctahedronGeometry(1.15 * scale, 1), this.mat);
      this.core.scale.set(0.95, 1.35, 0.95);
      this.group.add(this.core);
    }

    this.halo = new THREE.Mesh(
      new THREE.TorusGeometry(1.35 * scale, 0.05, 8, 32),
      new THREE.MeshBasicMaterial({
        color: rimColor,
        transparent: true,
        opacity: 0.65,
        toneMapped: false,
      })
    );
    this.halo.rotation.x = Math.PI * 0.5;
    this.group.add(this.halo);
  }

  applyDepthModifiers(mods) {
    const m = mods || { integrityScale: 1, shardScale: 1, damageScale: 1 };
    this.maxIntegrity = Math.round(this.baseMaxIntegrity * (m.integrityScale || 1));
    this.shardReward = Math.round(this.baseShardReward * (m.shardScale || 1));
    this.damageScale = m.damageScale || 1;
    if (this.alive && this.integrity > this.maxIntegrity) this.integrity = this.maxIntegrity;
  }

  reset() {
    this.position.copy(this.homePos);
    this.velocity.set(0, 0, 0);
    this.integrity = this.maxIntegrity;
    this.alive = true;
    this.state = 'PATROL';
    this.stateTimer = 0;
    this.hitFlash = 0;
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

  enterStagger(duration = 2.2) {
    if (!this.alive) return;
    this.state = 'STAGGERED';
    this.stateTimer = duration;
    this.hitFlash = 0.9;
    this.velocity.multiplyScalar(0.25);
  }

  takeDamage(amount, knockbackDir, { heavy = false, plunge = false } = {}) {
    if (!this.alive) return { killed: false, critical: false };
    const isStag = this.state === 'STAGGERED';
    const finalDmg = Math.round(amount * (isStag ? 1.65 : 1.0));
    this.integrity = Math.max(0, this.integrity - finalDmg);
    this.hitFlash = 1.0;
    if (knockbackDir) {
      this.velocity.addScaledVector(knockbackDir, heavy || plunge ? 8.5 : 4.2);
    }
    if ((heavy || plunge) && !isStag && this.state !== 'ATTACK') {
      this.enterStagger(1.4);
    }
    if (this.integrity <= 0) {
      this.alive = false;
      this.group.visible = false;
      this._clearProjectiles();
      return { killed: true, critical: isStag, armorShattered: false };
    }
    return { killed: false, critical: isStag, armorShattered: false };
  }

  _fireProjectile(targetPos, colorHex) {
    if (!this.worldScene) return;
    const mat = new THREE.MeshBasicMaterial({ color: colorHex, toneMapped: false });
    const mesh = new THREE.Mesh(this._projGeo, mat);
    mesh.position.copy(this.position);
    this.worldScene.add(mesh);
    const dir = targetPos.clone().sub(this.position).normalize();
    this.projectiles.push({
      mesh,
      mat,
      vel: dir.multiplyScalar(this.biome === 'air' ? 22.0 : 18.0),
      life: 3.2,
      reflected: false,
    });
  }

  update(dt, elapsedTime, playerPos, audio, onHitPlayer, { telegraphScale = 1.0 } = {}) {
    this._updateProjectiles(dt, playerPos, onHitPlayer);
    if (!this.alive) return;

    this.hitFlash = Math.max(0, this.hitFlash - dt * 4.5);
    this.stateTimer = Math.max(0, this.stateTimer - dt);
    this.attackCooldown = Math.max(0, this.attackCooldown - dt);

    const playerInSafe = isInSanctuarySafeZone(playerPos.x, playerPos.y, playerPos.z);
    const toPlayer = playerPos.clone().sub(this.position);
    const dist = playerInSafe ? 999 : toPlayer.length();
    if (playerInSafe && (this.state === 'TELEGRAPH' || this.state === 'ATTACK')) {
      this.state = 'PATROL';
      this.stateTimer = 0;
    }
    const aggroRange = this.biome === 'air' ? 30.0 : 24.0;
    let telegraphVal = 0;

    if (this.state === 'STAGGERED') {
      this.core.rotation.y += dt * 5.0;
      if (this.stateTimer <= 0) this.state = 'PATROL';
    } else if (this.state === 'PATROL') {
      if (dist < aggroRange) {
        const dir = toPlayer.clone().normalize();
        const desiredDist = this.biome === 'air' ? 11.0 : this.isElite ? 6.0 : 4.2;
        if (dist > desiredDist) {
          this.velocity.addScaledVector(dir, (this.biome === 'air' ? 14.0 : 12.0) * dt);
        } else if (dist < desiredDist - 2.0) {
          this.velocity.addScaledVector(dir, -8.0 * dt);
        }

        if (this.attackCooldown <= 0 && dist < (this.biome === 'air' ? 24.0 : 12.0)) {
          this.state = 'TELEGRAPH';
          this.stateTimer = 0.72 * telegraphScale;
        }
      } else {
        // Orbit home landmark gently
        const orbitAng = elapsedTime * 0.45 + this.homePos.x * 0.1;
        const target = new THREE.Vector3(
          this.homePos.x + Math.cos(orbitAng) * 4.5,
          this.homePos.y + (this.biome === 'air' ? Math.sin(elapsedTime * 1.1) * 2.2 : 0),
          this.homePos.z + Math.sin(orbitAng) * 4.5
        );
        this.velocity.addScaledVector(target.sub(this.position), 2.2 * dt);
      }
    } else if (this.state === 'TELEGRAPH') {
      telegraphVal = 1 - this.stateTimer / Math.max(0.1, 0.72 * telegraphScale);
      if (this.stateTimer <= 0) {
        this.state = 'ATTACK';
        this.stateTimer = 0.45;
        this.attackCooldown = this.isElite ? 2.1 : 2.6;

        if (this.biome === 'air' || dist > 6.5) {
          const col = this.biome === 'air' ? 0xc084fc : this.biome === 'land' ? 0xf97316 : 0x22d3ee;
          this._fireProjectile(playerPos, col);
          if (this.isElite) {
            this._fireProjectile(playerPos.clone().add(new THREE.Vector3(1.5, 0.5, 0)), col);
          }
        } else {
          // Melee lunge / slam
          const lunge = toPlayer.clone().normalize().multiplyScalar(16.5);
          this.velocity.copy(lunge);
          if (dist < this.hitRadius + 2.4) {
            onHitPlayer?.(Math.round((this.isElite ? 24 : 16) * this.damageScale), toPlayer.normalize(), this);
          }
        }
      }
    } else if (this.state === 'ATTACK') {
      if (this.stateTimer <= 0) {
        this.state = 'RECOVERY';
        this.stateTimer = 0.65;
      }
    } else if (this.state === 'RECOVERY') {
      if (this.stateTimer <= 0) this.state = 'PATROL';
    }

    // Apply shared environmental currents / wind shear
    const envF = sampleEnvironmentForce(this.position.x, this.position.y, this.position.z, elapsedTime);
    this.velocity.x += envF.fx * 0.35 * dt;
    this.velocity.z += envF.fz * 0.35 * dt;
    this.velocity.multiplyScalar(Math.exp(-3.4 * dt));
    this.position.addScaledVector(this.velocity, dt);

    // Keep Land enemies grounded on the volcanic Atoll heightfield
    if (this.biome === 'land') {
      const gy = sampleAtollGroundY(this.position.x, this.position.z);
      this.position.y = Math.max(gy + 1.05, 15.2);
      this.velocity.y = 0;
    }

    this.group.position.copy(this.position);
    if (dist < aggroRange) {
      this.group.lookAt(playerPos.x, this.biome === 'land' ? this.position.y : playerPos.y, playerPos.z);
    }
    this.halo.rotation.z = elapsedTime * 1.4;
    this.mat.uniforms.uTime.value = elapsedTime;
    this.mat.uniforms.uTelegraph.value = telegraphVal;
    this.mat.uniforms.uHitFlash.value = this.hitFlash;
  }

  _updateProjectiles(dt, playerPos, onHitPlayer) {
    for (let i = this.projectiles.length - 1; i >= 0; i -= 1) {
      const p = this.projectiles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.worldScene?.remove(p.mesh);
        p.mat.dispose();
        this.projectiles.splice(i, 1);
        continue;
      }
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.rotation.y += dt * 7.0;

      if (p.reflected) {
        if (this.alive && p.mesh.position.distanceTo(this.position) < this.hitRadius + 0.8) {
          this.takeDamage(34, p.vel.clone().normalize(), { heavy: true });
          this.worldScene?.remove(p.mesh);
          p.mat.dispose();
          this.projectiles.splice(i, 1);
        }
      } else if (p.mesh.position.distanceTo(playerPos) < 1.35) {
        const res = onHitPlayer?.(
          Math.round(16 * this.damageScale),
          p.vel.clone().normalize(),
          this,
          { isProjectile: true }
        );
        if (res === 'reflected') {
          p.reflected = true;
          p.vel.negate().multiplyScalar(1.5);
          p.mat.color.setHex(0xfde047);
          p.life = 2.0;
        } else {
          this.worldScene?.remove(p.mesh);
          p.mat.dispose();
          this.projectiles.splice(i, 1);
        }
      }
    }
  }
}

/**
 * Creates the full roster of Stronghold Guardians across Fluid, Land, and Air biomes.
 */
export function createTriBiomeStrongholdEnemies(worldScene) {
  const f = ATOLL_LANDMARKS.strongholdFluid;
  const l = ATOLL_LANDMARKS.strongholdLand;
  const a = ATOLL_LANDMARKS.strongholdAir;

  return [
    // Stronghold 01: Abyssal Vent (Fluid) — Warm Scarlet Hostile Faction Palette
    new BiomeGuardianHostile({
      id: 'sh-fluid-warden',
      name: 'Abyssal Vent Warden',
      biome: 'fluid',
      strongholdKey: 'fluid',
      isElite: true,
      homePos: new THREE.Vector3(f.x, f.y + 1.5, f.z),
      baseHp: 170,
      hitRadius: 2.1,
      shardReward: 165,
      coreColor: 0x2d0f18,
      rimColor: 0xe11d48,
      worldScene,
    }),

    // Stronghold 02: Caldera Ridge (Land)
    new BiomeGuardianHostile({
      id: 'sh-land-crusher',
      name: 'Caldera Ridge Crusher',
      biome: 'land',
      strongholdKey: 'land',
      isElite: true,
      homePos: new THREE.Vector3(l.x, l.y + 0.8, l.z),
      baseHp: 195,
      hitRadius: 2.2,
      shardReward: 185,
      coreColor: 0x2d1410,
      rimColor: 0xf97316,
      worldScene,
    }),
    new BiomeGuardianHostile({
      id: 'sh-land-skirmisher',
      name: 'Basalt Skirmisher',
      biome: 'land',
      strongholdKey: 'land',
      isElite: false,
      homePos: new THREE.Vector3(l.x + 6.5, l.y, l.z + 5.0),
      baseHp: 105,
      hitRadius: 1.5,
      shardReward: 90,
      coreColor: 0x251a1c,
      rimColor: 0xfb923c,
      worldScene,
    }),

    // Stronghold 03: Sky Spire (Air) — Warm Crimson/Amber Hostile Faction Palette
    new BiomeGuardianHostile({
      id: 'sh-air-sovereign-ray',
      name: 'Tempest Spire Ray',
      biome: 'air',
      strongholdKey: 'air',
      isElite: true,
      homePos: new THREE.Vector3(a.x, a.y + 2.5, a.z),
      baseHp: 185,
      hitRadius: 2.2,
      shardReward: 205,
      coreColor: 0x2e1018,
      rimColor: 0xf43f5e,
      worldScene,
    }),
    new BiomeGuardianHostile({
      id: 'sh-air-interceptor',
      name: 'Ion Gale Interceptor',
      biome: 'air',
      strongholdKey: 'air',
      isElite: false,
      homePos: new THREE.Vector3(a.x - 8.5, a.y + 4.0, a.z + 7.5),
      baseHp: 100,
      hitRadius: 1.6,
      shardReward: 95,
      coreColor: 0x2b1214,
      rimColor: 0xf59e0b,
      worldScene,
    }),
  ];
}

/**
 * Ambient Living Ecology — Instanced Sky-Manta Gliders & Land Volcanic Grazers
 * that react and scatter when the player or predators swoop nearby.
 */
export class LivingBiomeFauna {
  constructor() {
    this.group = new THREE.Group();
    this._dummy = new THREE.Object3D();

    // 18 Sky-Manta Gliders circling the floating Sky Spires
    this.skyCount = 18;
    const skyGeo = new THREE.ConeGeometry(0.55, 1.35, 3);
    skyGeo.rotateX(Math.PI * 0.5);
    const skyMat = new THREE.MeshBasicMaterial({
      color: 0x93c5fd,
      transparent: true,
      opacity: 0.72,
      toneMapped: false,
    });
    this.skyMesh = new THREE.InstancedMesh(skyGeo, skyMat, this.skyCount);
    this.skyAgents = [];
    for (let i = 0; i < this.skyCount; i += 1) {
      const anchor = SKY_PLATFORMS[i % SKY_PLATFORMS.length];
      this.skyAgents.push({
        anchorX: anchor.x,
        anchorY: anchor.y + 5.5 + (i % 4) * 2.5,
        anchorZ: anchor.z,
        radius: 10 + (i % 5) * 3.2,
        speed: 0.25 + (i % 4) * 0.08,
        phase: (i / this.skyCount) * Math.PI * 2,
        fleeOffset: new THREE.Vector3(),
      });
    }
    this.group.add(this.skyMesh);

    // 14 Volcanic Scarab Grazers roaming the Atoll Land ridges
    this.landCount = 14;
    const landGeo = new THREE.OctahedronGeometry(0.38, 0);
    const landMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      emissive: 0xfdba74,
      emissiveIntensity: 0.55,
      roughness: 0.4,
    });
    this.landMesh = new THREE.InstancedMesh(landGeo, landMat, this.landCount);
    this.landAgents = [];
    for (let i = 0; i < this.landCount; i += 1) {
      const a = (i / this.landCount) * Math.PI * 2;
      const cx = i % 2 === 0 ? 0 : -34;
      const cz = i % 2 === 0 ? 32 : -8;
      this.landAgents.push({
        x: cx + Math.cos(a) * 6.5,
        z: cz + Math.sin(a) * 6.5,
        vx: 0,
        vz: 0,
        homeX: cx,
        homeZ: cz,
        phase: i * 0.7,
      });
    }
    this.group.add(this.landMesh);
  }

  update(dt, elapsedTime, playerPos) {
    // Update Sky-Manta Gliders (reactive flee when player flies close!)
    for (let i = 0; i < this.skyCount; i += 1) {
      const s = this.skyAgents[i];
      const ang = elapsedTime * s.speed + s.phase;
      const bx = s.anchorX + Math.cos(ang) * s.radius;
      const by = s.anchorY + Math.sin(elapsedTime * 1.4 + s.phase) * 1.6;
      const bz = s.anchorZ + Math.sin(ang) * s.radius;

      const px = bx + s.fleeOffset.x;
      const py = by + s.fleeOffset.y;
      const pz = bz + s.fleeOffset.z;

      const dx = px - playerPos.x;
      const dy = py - playerPos.y;
      const dz = pz - playerPos.z;
      const d = Math.hypot(dx, dy, dz);
      if (d < 9.0 && d > 0.01) {
        s.fleeOffset.x += (dx / d) * 12.0 * dt;
        s.fleeOffset.y += (dy / d + 0.35) * 10.0 * dt;
        s.fleeOffset.z += (dz / d) * 12.0 * dt;
      } else {
        s.fleeOffset.multiplyScalar(Math.exp(-1.8 * dt));
      }

      this._dummy.position.set(bx + s.fleeOffset.x, by + s.fleeOffset.y, bz + s.fleeOffset.z);
      this._dummy.rotation.set(0, -ang, Math.sin(elapsedTime * 3.0 + s.phase) * 0.25);
      this._dummy.scale.set(1.3, 0.32, 1.0);
      this._dummy.updateMatrix();
      this.skyMesh.setMatrixAt(i, this._dummy.matrix);
    }
    this.skyMesh.instanceMatrix.needsUpdate = true;

    // Update Land Scarab Grazers (scatter away from player on Land!)
    for (let i = 0; i < this.landCount; i += 1) {
      const g = this.landAgents[i];
      const dx = g.x - playerPos.x;
      const dz = g.z - playerPos.z;
      const d = Math.hypot(dx, dz);
      if (d < 7.5 && d > 0.01) {
        g.vx += (dx / d) * 14.0 * dt;
        g.vz += (dz / d) * 14.0 * dt;
      } else {
        g.vx += (g.homeX - g.x + Math.sin(elapsedTime + g.phase) * 4.5) * 0.45 * dt;
        g.vz += (g.homeZ - g.z + Math.cos(elapsedTime * 0.8 + g.phase) * 4.5) * 0.45 * dt;
      }
      g.vx *= Math.exp(-3.2 * dt);
      g.vz *= Math.exp(-3.2 * dt);
      g.x += g.vx * dt;
      g.z += g.vz * dt;
      const gy = sampleAtollGroundY(g.x, g.z);
      this._dummy.position.set(g.x, Math.max(gy + 0.45, 15.0), g.z);
      this._dummy.rotation.set(0, Math.atan2(g.vx, g.vz), 0);
      this._dummy.scale.set(1.0, 0.65, 1.25);
      this._dummy.updateMatrix();
      this.landMesh.setMatrixAt(i, this._dummy.matrix);
    }
    this.landMesh.instanceMatrix.needsUpdate = true;
  }
}
