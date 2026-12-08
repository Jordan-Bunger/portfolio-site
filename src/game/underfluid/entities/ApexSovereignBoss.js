/**
 * ApexSovereignBoss — AETHER-KHAR, THE TRI-BIOME SOVEREIGN (3-Phase Cross-Biome Apex Boss)
 *
 * Dynamically transitions across ALL THREE BIOMES mid-fight at East Convergence (x=34, z=18):
 *   - Phase 1 (100% -> 66% HP) [FLUID]: Deep hydro-pressure shockwaves & abyssal orb volleys
 *   - Phase 2 (66% -> 33% HP)  [LAND]:  Breaches onto the volcanic terrace, sprouts seismic legs,
 *                                       charges & slams terrain, actively pressures your Bulwark drone
 *   - Phase 3 (< 33% HP)       [AIR]:   Unfurls massive crystalline wings & ascends to Stratosphere
 *                                       (y = 46), unleashing aerial plasma volleys & wind-shear sweeps!
 */

import * as THREE from 'three';
import { createSilicateMaterial } from '../shaders/underfluidShaders.js';
import { ATOLL_LANDMARKS, sampleAtollGroundY } from '../systems/AtollWorldMath.js';

export class ApexSovereignBoss {
  constructor({ worldScene, onPhaseChange = null, onDefeated = null } = {}) {
    this.id = 'boss-aether-khar';
    this.speciesId = 'boss';
    this.isBoss = true;
    this.isTriBiomeApex = true;
    this.name = 'AETHER-KHAR, TRI-BIOME SOVEREIGN';
    this.biome = 'fluid';
    this.worldScene = worldScene;
    this.onPhaseChange = onPhaseChange;
    this.onDefeated = onDefeated;

    const lm = ATOLL_LANDMARKS.apexArena;
    this.fluidAnchor = new THREE.Vector3(lm.x, lm.y, lm.z);
    this.landAnchor = new THREE.Vector3(lm.landPos.x, lm.landPos.y, lm.landPos.z);
    this.airAnchor = new THREE.Vector3(lm.airPos.x, lm.airPos.y, lm.airPos.z);
    this.homePos = this.fluidAnchor.clone();
    this.position = this.fluidAnchor.clone();
    this.velocity = new THREE.Vector3();

    this.baseMaxIntegrity = 640;
    this.maxIntegrity = 640;
    this.integrity = 640;
    this.baseShardReward = 900;
    this.shardReward = 900;
    this.damageScale = 1.0;
    this.hitRadius = 3.4;
    this.alive = true;
    this.engaged = false;
    this.phase = 1; // 1 = fluid | 2 = land | 3 = air
    this.state = 'DORMANT'; // DORMANT | IDLE | TELEGRAPH | ATTACK | TRANSITION | STAGGERED
    this.stateTimer = 0;
    this.hitFlash = 0;
    this.orbs = [];
    this._orbGeo = new THREE.OctahedronGeometry(0.42, 0);

    this.group = new THREE.Group();
    this.group.position.copy(this.position);

    this.mat = createSilicateMaterial({
      coreColor: 0x2a0f18,
      rimColor: 0xf43f5e,
      telegraphColor: 0xfde047,
      fresnelPower: 1.75,
    });

    this.core = new THREE.Mesh(new THREE.OctahedronGeometry(2.5, 1), this.mat);
    this.core.scale.set(1.05, 1.4, 1.05);
    this.group.add(this.core);

    this.halo = new THREE.Mesh(
      new THREE.TorusGeometry(3.8, 0.12, 10, 56),
      new THREE.MeshBasicMaterial({
        color: 0xf43f5e,
        transparent: true,
        opacity: 0.82,
        toneMapped: false,
      })
    );
    this.group.add(this.halo);

    // Double-tier Sovereign Boss Crown Aura above core
    this.bossCrown = new THREE.Mesh(
      new THREE.TorusGeometry(2.4, 0.1, 6, 8),
      new THREE.MeshBasicMaterial({
        color: 0xfde047,
        transparent: true,
        opacity: 0.9,
        toneMapped: false,
      })
    );
    this.bossCrown.rotation.x = Math.PI * 0.5;
    this.bossCrown.position.y = 4.35;
    this.group.add(this.bossCrown);

    // Phase 2 Land Seismic Legs (sprout on Land transition!)
    this.legsGroup = new THREE.Group();
    for (let i = 0; i < 4; i += 1) {
      const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
      const leg = new THREE.Mesh(new THREE.ConeGeometry(0.55, 3.6, 5), this.mat);
      leg.rotation.x = Math.PI;
      leg.position.set(Math.cos(a) * 2.1, -2.2, Math.sin(a) * 2.1);
      this.legsGroup.add(leg);
    }
    this.legsGroup.visible = false;
    this.group.add(this.legsGroup);

    // Phase 3 Air Crystalline Wings (unfurl on Stratosphere transition!)
    this.wingsGroup = new THREE.Group();
    const wingMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.62,
      side: THREE.DoubleSide,
      toneMapped: false,
      depthWrite: false,
    });
    for (let s = -1; s <= 1; s += 2) {
      const w = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.14, 2.4), wingMat);
      w.position.set(s * 4.2, 0.4, 0.2);
      this.wingsGroup.add(w);
    }
    this.wingsGroup.visible = false;
    this.group.add(this.wingsGroup);
  }

  applyDepthModifiers(mods) {
    const m = mods || { integrityScale: 1, shardScale: 1, damageScale: 1 };
    this.maxIntegrity = Math.round(this.baseMaxIntegrity * (m.integrityScale || 1));
    this.shardReward = Math.round(this.baseShardReward * (m.shardScale || 1));
    this.damageScale = m.damageScale || 1;
    if (this.alive && this.integrity > this.maxIntegrity) this.integrity = this.maxIntegrity;
  }

  reset() {
    this.position.copy(this.fluidAnchor);
    this.velocity.set(0, 0, 0);
    this.integrity = this.maxIntegrity;
    this.alive = true;
    this.engaged = false;
    this.phase = 1;
    this.biome = 'fluid';
    this.state = 'DORMANT';
    this.stateTimer = 0;
    this.legsGroup.visible = false;
    this.wingsGroup.visible = false;
    this.mat.uniforms.uRimColor.value.setHex(0xf43f5e);
    this.halo.material.color.setHex(0xf43f5e);
    this.group.visible = true;
    this.group.position.copy(this.position);
    this._clearOrbs();
  }

  _clearOrbs() {
    for (const o of this.orbs) {
      this.worldScene?.remove(o.mesh);
      o.mat.dispose();
    }
    this.orbs = [];
  }

  enterStagger(duration = 2.0) {
    if (!this.alive || this.state === 'TRANSITION') return;
    this.state = 'STAGGERED';
    this.stateTimer = duration;
    this.hitFlash = 0.9;
  }

  takeDamage(amount, knockbackDir, { heavy = false, plunge = false } = {}) {
    if (!this.alive) return { killed: false, critical: false };
    if (!this.engaged) {
      this.engaged = true;
      this.state = 'IDLE';
      this.stateTimer = 1.0;
      this.onPhaseChange?.(1, 'fluid');
    }
    const isStag = this.state === 'STAGGERED';
    const mult = isStag ? 1.55 : this.state === 'TRANSITION' ? 0.5 : 1.0;
    this.integrity = Math.max(0, this.integrity - Math.round(amount * mult));
    this.hitFlash = 1.0;

    // Trigger Phase 2 (Land) at 66% HP, Phase 3 (Air) at 33% HP!
    const pct = this.integrity / Math.max(1, this.maxIntegrity);
    if (this.phase === 1 && pct <= 0.66 && this.integrity > 0) {
      this._enterPhase(2, 'land');
    } else if (this.phase === 2 && pct <= 0.33 && this.integrity > 0) {
      this._enterPhase(3, 'air');
    }

    if (this.integrity <= 0) {
      this.alive = false;
      this.engaged = false;
      this.group.visible = false;
      this._clearOrbs();
      this.onDefeated?.();
      return { killed: true, critical: isStag };
    }
    return { killed: false, critical: isStag || plunge || heavy };
  }

  _enterPhase(nextPhase, nextBiome) {
    this.phase = nextPhase;
    this.biome = nextBiome;
    this.state = 'TRANSITION';
    this.stateTimer = 2.2;
    this.legsGroup.visible = nextPhase === 2;
    this.wingsGroup.visible = nextPhase === 3;
    const hex = nextPhase === 2 ? 0xf97316 : 0xfbbf24;
    this.mat.uniforms.uRimColor.value.setHex(hex);
    this.halo.material.color.setHex(hex);
    this.onPhaseChange?.(nextPhase, nextBiome);
  }

  _spawnVolley(playerPos, count, colorHex, speed) {
    if (!this.worldScene) return;
    for (let i = 0; i < count; i += 1) {
      const mat = new THREE.MeshBasicMaterial({ color: colorHex, toneMapped: false });
      const mesh = new THREE.Mesh(this._orbGeo, mat);
      const spread = (i - (count - 1) * 0.5) * 1.4;
      mesh.position.copy(this.position).add(new THREE.Vector3(spread, 0.8, 0));
      this.worldScene.add(mesh);
      const dir = playerPos.clone().sub(mesh.position).normalize();
      this.orbs.push({
        mesh,
        mat,
        vel: dir.multiplyScalar(speed),
        life: 4.0,
        reflected: false,
      });
    }
  }

  update(dt, elapsedTime, playerPos, onHitPlayer, { telegraphScale = 1.0 } = {}) {
    this._updateOrbs(dt, playerPos, onHitPlayer);
    if (!this.alive) return;

    this.hitFlash = Math.max(0, this.hitFlash - dt * 4.2);
    this.stateTimer = Math.max(0, this.stateTimer - dt);

    const dist = this.position.distanceTo(playerPos);
    if (this.state === 'DORMANT') {
      this.position.y = this.fluidAnchor.y + Math.sin(elapsedTime * 1.2) * 0.8;
      if (dist < 20.0) {
        this.engaged = true;
        this.state = 'IDLE';
        this.stateTimer = 1.1;
        this.onPhaseChange?.(1, 'fluid');
      }
    } else if (this.state === 'TRANSITION') {
      const targetAnchor = this.phase === 2 ? this.landAnchor : this.airAnchor;
      this.position.lerp(targetAnchor, Math.min(1, dt * 2.8));
      this.core.rotation.y += dt * 4.2;
      if (this.stateTimer <= 0) {
        this.state = 'IDLE';
        this.stateTimer = 0.85;
      }
    } else if (this.state === 'STAGGERED') {
      this.core.rotation.y += dt * 3.5;
      if (this.stateTimer <= 0) {
        this.state = 'IDLE';
        this.stateTimer = 0.7;
      }
    } else if (this.state === 'IDLE') {
      const anchor =
        this.phase === 1 ? this.fluidAnchor : this.phase === 2 ? this.landAnchor : this.airAnchor;
      const orbitR = this.phase === 3 ? 11.0 : 7.5;
      const orbitPos = new THREE.Vector3(
        anchor.x + Math.cos(elapsedTime * (0.45 + this.phase * 0.18)) * orbitR,
        anchor.y + (this.phase === 2 ? 0 : Math.sin(elapsedTime * 1.5) * 2.4),
        anchor.z + Math.sin(elapsedTime * (0.45 + this.phase * 0.18)) * orbitR
      );
      if (this.phase === 2) {
        orbitPos.y = Math.max(sampleAtollGroundY(orbitPos.x, orbitPos.z) + 2.5, 20.0);
      }
      this.position.lerp(orbitPos, Math.min(1, dt * 2.4));

      if (this.stateTimer <= 0 && dist < 44.0) {
        this.state = 'TELEGRAPH';
        this.stateTimer = 0.85 * telegraphScale;
      }
    } else if (this.state === 'TELEGRAPH') {
      if (this.stateTimer <= 0) {
        this.state = 'ATTACK';
        this.stateTimer = 0.7;
        const hex = this.phase === 1 ? 0x22d3ee : this.phase === 2 ? 0xf97316 : 0xc084fc;
        const count = this.phase === 1 ? 3 : this.phase === 2 ? 4 : 5;
        this._spawnVolley(playerPos, count, hex, 18 + this.phase * 3);
        if (dist < 7.5) {
          onHitPlayer?.(
            Math.round(24 * this.damageScale),
            playerPos.clone().sub(this.position).normalize(),
            this
          );
        }
      }
    } else if (this.state === 'ATTACK') {
      if (this.stateTimer <= 0) {
        this.state = 'IDLE';
        this.stateTimer = Math.max(0.8, 1.85 - this.phase * 0.25);
      }
    }

    this.group.position.copy(this.position);
    this.core.rotation.y += dt * (0.65 + this.phase * 0.35);
    this.halo.rotation.x = Math.PI * 0.35 + Math.sin(elapsedTime * 1.2) * 0.3;
    this.halo.rotation.z = elapsedTime * (0.9 + this.phase * 0.35);
    if (this.wingsGroup.visible) {
      this.wingsGroup.rotation.z = Math.sin(elapsedTime * 4.5) * 0.18;
    }

    this.mat.uniforms.uTime.value = elapsedTime;
    this.mat.uniforms.uTelegraph.value = this.state === 'TELEGRAPH' ? 0.95 : 0;
    this.mat.uniforms.uHitFlash.value = this.hitFlash;
  }

  _updateOrbs(dt, playerPos, onHitPlayer) {
    for (let i = this.orbs.length - 1; i >= 0; i -= 1) {
      const o = this.orbs[i];
      o.life -= dt;
      if (o.life <= 0) {
        this.worldScene?.remove(o.mesh);
        o.mat.dispose();
        this.orbs.splice(i, 1);
        continue;
      }
      o.mesh.position.addScaledVector(o.vel, dt);
      o.mesh.rotation.y += dt * 6.0;

      if (o.reflected) {
        if (this.alive && o.mesh.position.distanceTo(this.position) < this.hitRadius + 1.1) {
          this.takeDamage(42, o.vel.clone().normalize(), { heavy: true });
          this.worldScene?.remove(o.mesh);
          o.mat.dispose();
          this.orbs.splice(i, 1);
        }
      } else if (o.mesh.position.distanceTo(playerPos) < 1.5) {
        const res = onHitPlayer?.(
          Math.round(20 * this.damageScale),
          o.vel.clone().normalize(),
          this,
          { isProjectile: true }
        );
        if (res === 'reflected') {
          o.reflected = true;
          o.vel.negate().multiplyScalar(1.65);
          o.mat.color.setHex(0xfde047);
          o.life = 2.5;
        } else {
          this.worldScene?.remove(o.mesh);
          o.mat.dispose();
          this.orbs.splice(i, 1);
        }
      }
    }
  }
}
