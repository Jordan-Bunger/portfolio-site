/**
 * HostileLithics (v2) — Non-Humanoid Silicon-Based Hostiles with STAGGERED & Armor-Break
 *
 * 1. ShardStalker: Agile tetrahedral crystal predator. Can be parried (Piezo-Deflect)
 *    or lured into the Droste portal ring to trigger STAGGERED critical vulnerability!
 * 2. BasaltSentinel: Armored radial sanctuary guardian. Its outer shields take reduced
 *    damage until broken via Perfect Parry or a Droste Plunge Slam from above!
 */

import * as THREE from 'three';
import { createSilicateMaterial } from '../shaders/underfluidShaders.js';
import { isInSanctuarySafeZone } from '../systems/AtollWorldMath.js';

export class ShardStalker {
  constructor({ id, homePos }) {
    this.id = id;
    this.speciesId = 'stalker';
    this.name = 'Shard Stalker';
    this.baseShardReward = 65;
    this.shardReward = 65;
    this.homePos = homePos.clone();
    this.position = homePos.clone();
    this.velocity = new THREE.Vector3();

    this.baseMaxIntegrity = 80;
    this.maxIntegrity = 80;
    this.integrity = 80;
    this.damageScale = 1.0;
    this.hitRadius = 1.45;
    this.alive = true;

    this.state = 'PATROL'; // PATROL | TELEGRAPH | LUNGE | RECOVERY | STAGGERED
    this.stateTimer = 0;
    this.hitFlash = 0;
    this.lungeDir = new THREE.Vector3(0, 0, 1);
    this.didDamageThisStrike = false;

    this.group = new THREE.Group();
    this.group.position.copy(this.position);

    this.mat = createSilicateMaterial({
      coreColor: 0x26121d,
      rimColor: 0xf43f5e,
      telegraphColor: 0xffb703,
      fresnelPower: 2.0,
    });

    this.core = new THREE.Mesh(new THREE.TetrahedronGeometry(0.95, 0), this.mat);
    this.group.add(this.core);

    this.plates = [];
    const plateGeo = new THREE.OctahedronGeometry(0.32, 0);
    for (let i = 0; i < 3; i += 1) {
      const p = new THREE.Mesh(plateGeo, this.mat);
      p.scale.set(0.5, 1.3, 0.25);
      this.group.add(p);
      this.plates.push(p);
    }

    this._tmpToPlayer = new THREE.Vector3();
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
  }

  enterStagger(duration = 2.3) {
    if (!this.alive) return;
    this.state = 'STAGGERED';
    this.stateTimer = duration;
    this.hitFlash = 0.85;
    this.velocity.multiplyScalar(0.25);
  }

  takeDamage(amount, knockbackDir, { heavy = false, plunge = false } = {}) {
    if (!this.alive) return { killed: false, critical: false };
    const isStaggered = this.state === 'STAGGERED';
    const mult = isStaggered ? 1.75 : 1.0;
    this.integrity = Math.max(0, this.integrity - amount * mult);
    this.hitFlash = 1.0;
    this.velocity.addScaledVector(knockbackDir, heavy || plunge ? 10.0 : 5.0);

    if ((heavy || plunge) && !isStaggered && this.state !== 'LUNGE') {
      this.enterStagger(1.5);
    }
    if (this.integrity <= 0) {
      this.alive = false;
      this.group.visible = false;
      return { killed: true, critical: isStaggered };
    }
    return { killed: false, critical: isStaggered };
  }

  update(dt, elapsedTime, playerPos, audio, onPlayerHit, { telegraphScale = 1.0, xenolang = null } = {}) {
    if (!this.alive) return;
    this.hitFlash = Math.max(0, this.hitFlash - dt * 4.5);
    this.stateTimer = Math.max(0, this.stateTimer - dt);

    this._tmpToPlayer.subVectors(playerPos, this.position);
    const rawDist = this._tmpToPlayer.length();
    const playerInSafe = isInSanctuarySafeZone(playerPos.x, playerPos.y, playerPos.z);
    const dist = playerInSafe ? 999 : rawDist;
    const dir =
      rawDist > 0.001 ? this._tmpToPlayer.clone().divideScalar(rawDist) : new THREE.Vector3(0, 0, 1);

    if (playerInSafe && this.state !== 'PATROL' && this.state !== 'STAGGERED') {
      this.state = 'PATROL';
      this.stateTimer = 0;
    }

    let telegraphAmount = 0;

    if (this.state === 'PATROL') {
      if (dist < 15.0) {
        if (!this._spokeAggro) {
          this._spokeAggro = true;
          xenolang?.speak('stalker', 'aggro', { cooldownMs: 5500 });
        }
        if (dist > 6.8) {
          this.velocity.addScaledVector(dir, 9.2 * dt);
        } else {
          this.state = 'TELEGRAPH';
          this.stateTimer = 0.72 * telegraphScale;
          this.lungeDir.copy(dir);
          this.didDamageThisStrike = false;
          audio?.playTelegraph(false);
          xenolang?.speak('stalker', 'telegraph', { cooldownMs: 4200 });
        }
      } else {
        this._spokeAggro = false;
        const patrolTarget = new THREE.Vector3(
          this.homePos.x + Math.cos(elapsedTime * 0.55 + this.homePos.z) * 4.2,
          this.homePos.y + Math.sin(elapsedTime * 0.8) * 1.1,
          this.homePos.z + Math.sin(elapsedTime * 0.55 + this.homePos.x) * 4.2
        );
        const toPatrol = patrolTarget.sub(this.position);
        this.velocity.addScaledVector(toPatrol, 1.2 * dt);
      }
    } else if (this.state === 'TELEGRAPH') {
      telegraphAmount = Math.min(1, 1.0 - this.stateTimer / Math.max(0.1, 0.72 * telegraphScale));
      this.lungeDir.lerp(dir, Math.min(1, dt * 4.5)).normalize();
      this.velocity.multiplyScalar(Math.exp(-5.0 * dt));
      if (this.stateTimer <= 0) {
        this.state = 'LUNGE';
        this.stateTimer = 0.42;
        this.velocity.copy(this.lungeDir).multiplyScalar(22.5);
        audio?.playDash();
      }
    } else if (this.state === 'LUNGE') {
      telegraphAmount = 0.9;
      if (!this.didDamageThisStrike && dist < 2.1) {
        this.didDamageThisStrike = true;
        onPlayerHit?.(18, this.lungeDir, this);
      }
      if (this.stateTimer <= 0) {
        this.state = 'RECOVERY';
        this.stateTimer = 1.05;
      }
    } else if (this.state === 'STAGGERED') {
      telegraphAmount = 0.65 + 0.35 * Math.sin(elapsedTime * 16);
      this.velocity.multiplyScalar(Math.exp(-3.5 * dt));
      if (this.stateTimer <= 0) {
        this.state = 'PATROL';
      }
    } else if (this.state === 'RECOVERY') {
      this.velocity.multiplyScalar(Math.exp(-3.2 * dt));
      if (this.stateTimer <= 0) {
        this.state = 'PATROL';
      }
    }

    this.velocity.multiplyScalar(Math.exp(-1.9 * dt));
    this.position.addScaledVector(this.velocity, dt);
    this.group.position.copy(this.position);

    this.core.rotation.y +=
      dt * (this.state === 'TELEGRAPH' ? 6.5 : this.state === 'STAGGERED' ? 0.35 : 1.4);
    this.core.rotation.x += dt * 0.9;
    this.plates.forEach((p, idx) => {
      const a =
        elapsedTime * (this.state === 'TELEGRAPH' ? 5.2 : 1.6) + (idx / 3) * Math.PI * 2;
      const rad = this.state === 'STAGGERED' ? 2.15 : this.state === 'RECOVERY' ? 1.55 : 1.12;
      p.position.set(Math.cos(a) * rad, Math.sin(a * 1.5) * 0.35, Math.sin(a) * rad);
      p.rotation.y = -a;
    });

    this.mat.uniforms.uTime.value = elapsedTime;
    this.mat.uniforms.uTelegraph.value = telegraphAmount;
    this.mat.uniforms.uHitFlash.value = this.hitFlash;
  }
}

export class BasaltSentinel {
  constructor({ id = 'sentinel-01', homePos = new THREE.Vector3(0, 7.6, -13.5) } = {}) {
    this.id = id;
    this.speciesId = 'sentinel';
    this.name = 'Basalt Sentinel';
    this.baseShardReward = 220;
    this.shardReward = 220;
    this.homePos = homePos.clone();
    this.position = homePos.clone();

    this.baseMaxIntegrity = 200;
    this.maxIntegrity = 200;
    this.integrity = 200;
    this.damageScale = 1.0;
    this.hitRadius = 2.4;
    this.alive = true;
    this.armorBroken = false;

    this.state = 'GUARD'; // GUARD | TELEGRAPH | SHOCKWAVE | RECOVERY | STAGGERED
    this.stateTimer = 1.6;
    this.hitFlash = 0;

    this.waveRadius = 0;
    this.waveActive = false;
    this.waveHitPlayer = false;

    this.group = new THREE.Group();
    this.group.position.copy(this.position);

    this.mat = createSilicateMaterial({
      coreColor: 0x2b1412,
      rimColor: 0xea580c,
      telegraphColor: 0xff5400,
      fresnelPower: 1.8,
    });

    this.core = new THREE.Mesh(new THREE.DodecahedronGeometry(1.55, 0), this.mat);
    this.group.add(this.core);

    this.shields = [];
    const shieldGeo = new THREE.BoxGeometry(0.5, 1.85, 1.15);
    for (let i = 0; i < 4; i += 1) {
      const s = new THREE.Mesh(shieldGeo, this.mat);
      this.group.add(s);
      this.shields.push(s);
    }

    this.waveMat = new THREE.MeshBasicMaterial({
      color: 0xff6b35,
      transparent: true,
      opacity: 0,
      toneMapped: false,
    });
    this.waveMesh = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.14, 10, 56), this.waveMat);
    this.waveMesh.rotation.x = Math.PI * 0.5;
    this.waveMesh.visible = false;
    this.group.add(this.waveMesh);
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
    this.integrity = this.maxIntegrity;
    this.alive = true;
    this.armorBroken = false;
    this.state = 'GUARD';
    this.stateTimer = 1.6;
    this.waveActive = false;
    this.waveMesh.visible = false;
    this.hitFlash = 0;
    this.group.visible = true;
    this.shields.forEach((s) => {
      s.visible = true;
    });
  }

  enterStagger(duration = 2.6, breakArmor = false) {
    if (!this.alive) return;
    this.state = 'STAGGERED';
    this.stateTimer = duration;
    this.hitFlash = 1.0;
    this.waveActive = false;
    this.waveMesh.visible = false;
    if (breakArmor && !this.armorBroken) {
      this.armorBroken = true;
      this.shields.forEach((s) => {
        s.visible = false;
      });
    }
  }

  takeDamage(amount, _knockbackDir, { heavy = false, plunge = false } = {}) {
    if (!this.alive) return { killed: false, critical: false, armorShattered: false };

    let armorShattered = false;
    if (plunge && !this.armorBroken) {
      this.enterStagger(3.0, true);
      armorShattered = true;
    }

    const isStaggered = this.state === 'STAGGERED';
    const mult = isStaggered
      ? 1.75
      : this.armorBroken
      ? 1.25
      : this.state === 'RECOVERY'
      ? 1.05
      : 0.55;

    this.integrity = Math.max(0, this.integrity - amount * mult);
    this.hitFlash = 1.0;

    if (heavy && this.state === 'RECOVERY') {
      this.enterStagger(1.8, false);
    }

    if (this.integrity <= 0) {
      this.alive = false;
      this.group.visible = false;
      this.waveActive = false;
      return { killed: true, critical: isStaggered, armorShattered };
    }
    return { killed: false, critical: isStaggered, armorShattered };
  }

  update(dt, elapsedTime, playerPos, audio, onPlayerHit, { telegraphScale = 1.0, xenolang = null } = {}) {
    if (!this.alive) return;
    this.hitFlash = Math.max(0, this.hitFlash - dt * 4.5);
    this.stateTimer = Math.max(0, this.stateTimer - dt);

    const playerInSafe = isInSanctuarySafeZone(playerPos.x, playerPos.y, playerPos.z);
    const dist = playerInSafe ? 999 : this.position.distanceTo(playerPos);
    if (playerInSafe && this.state === 'TELEGRAPH') {
      this.state = 'GUARD';
      this.stateTimer = 0;
    }
    let telegraphAmount = 0;

    if (this.state === 'GUARD') {
      if (dist < 17.5 && this.stateTimer <= 0) {
        this.state = 'TELEGRAPH';
        this.stateTimer = 1.05 * telegraphScale;
        audio?.playTelegraph(true);
        xenolang?.speak('sentinel', 'shockwave', { cooldownMs: 5200 });
      }
    } else if (this.state === 'TELEGRAPH') {
      telegraphAmount = Math.min(1, 1.0 - this.stateTimer / Math.max(0.1, 1.05 * telegraphScale));
      if (this.stateTimer <= 0) {
        this.state = 'SHOCKWAVE';
        this.stateTimer = 1.3;
        this.waveRadius = 1.6;
        this.waveActive = true;
        this.waveHitPlayer = false;
        this.waveMesh.visible = true;
        audio?.playShockwave();
      }
    } else if (this.state === 'SHOCKWAVE') {
      this.waveRadius += 12.8 * dt;
      this.waveMesh.scale.setScalar(this.waveRadius);
      this.waveMat.opacity = Math.max(0, 1 - this.waveRadius / 16.5);

      const horizDist = Math.hypot(playerPos.x - this.position.x, playerPos.z - this.position.z);
      const vertDiff = Math.abs(playerPos.y - this.position.y);
      if (!this.waveHitPlayer && vertDiff < 1.65 && Math.abs(horizDist - this.waveRadius) < 1.15) {
        this.waveHitPlayer = true;
        const pushDir = playerPos.clone().sub(this.position).normalize();
        onPlayerHit?.(26, pushDir, this);
      }

      if (this.stateTimer <= 0 || this.waveRadius > 16.5) {
        this.waveActive = false;
        this.waveMesh.visible = false;
        this.state = 'RECOVERY';
        this.stateTimer = 1.7;
      }
    } else if (this.state === 'STAGGERED') {
      telegraphAmount = 0.6 + 0.4 * Math.sin(elapsedTime * 15);
      if (this.stateTimer <= 0) {
        this.state = 'GUARD';
        this.stateTimer = 1.4;
      }
    } else if (this.state === 'RECOVERY') {
      if (this.stateTimer <= 0) {
        this.state = 'GUARD';
        this.stateTimer = 1.4;
      }
    }

    this.position.y = this.homePos.y + Math.sin(elapsedTime * 0.9) * 0.35;
    this.group.position.copy(this.position);
    this.core.rotation.y =
      elapsedTime * (this.state === 'TELEGRAPH' ? 3.2 : this.state === 'STAGGERED' ? 0.25 : 0.55);

    const shieldRad = this.state === 'STAGGERED' ? 3.85 : this.state === 'RECOVERY' ? 3.2 : 2.35;
    this.shields.forEach((s, i) => {
      if (!s.visible) return;
      const a = -elapsedTime * 0.72 + (i / 4) * Math.PI * 2;
      s.position.set(
        Math.cos(a) * shieldRad,
        Math.sin(elapsedTime + i) * 0.25,
        Math.sin(a) * shieldRad
      );
      s.rotation.y = -a;
    });

    this.mat.uniforms.uTime.value = elapsedTime;
    this.mat.uniforms.uTelegraph.value = telegraphAmount;
    this.mat.uniforms.uHitFlash.value = this.hitFlash;
  }
}

/**
 * PrismWeaver — Floating Refractive Polyhedral Caster (speaks Refractive Phase-Choir)
 * Fires slow-homing refractive shards deflectable via Piezo-Deflect Parry, and phase-blinks!
 */
export class PrismWeaver {
  constructor({ id = 'weaver-1', homePos = new THREE.Vector3(11.2, 4.4, -14.5), worldScene } = {}) {
    this.id = id;
    this.speciesId = 'weaver';
    this.name = 'Prism Weaver';
    this.baseShardReward = 95;
    this.shardReward = 95;
    this.worldScene = worldScene;
    this.homePos = homePos.clone();
    this.position = homePos.clone();

    this.baseMaxIntegrity = 70;
    this.maxIntegrity = 70;
    this.integrity = 70;
    this.damageScale = 1.0;
    this.hitRadius = 1.35;
    this.alive = true;
    this.state = 'HOVER'; // HOVER | TELEGRAPH | STAGGERED
    this.stateTimer = 1.8;
    this.hitFlash = 0;
    this.projectiles = [];

    this.group = new THREE.Group();
    this.group.position.copy(this.position);

    this.mat = createSilicateMaterial({
      coreColor: 0x2e1218,
      rimColor: 0xf59e0b,
      telegraphColor: 0xfde047,
      fresnelPower: 2.3,
    });

    this.core = new THREE.Mesh(new THREE.OctahedronGeometry(0.95, 0), this.mat);
    this.core.scale.set(0.75, 1.45, 0.75);
    this.group.add(this.core);

    this.ring = new THREE.Mesh(
      new THREE.TorusGeometry(1.45, 0.04, 8, 36),
      new THREE.MeshBasicMaterial({ color: 0xf97316, toneMapped: false })
    );
    this.group.add(this.ring);
    this._projGeo = new THREE.OctahedronGeometry(0.35, 0);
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
    this.integrity = this.maxIntegrity;
    this.alive = true;
    this.state = 'HOVER';
    this.stateTimer = 1.8;
    this.hitFlash = 0;
    this.group.visible = true;
    this._clearProjectiles();
  }

  _clearProjectiles() {
    for (const p of this.projectiles) {
      this.worldScene?.remove(p.mesh);
      p.mesh.material.dispose();
    }
    this.projectiles = [];
  }

  enterStagger(duration = 2.4) {
    if (!this.alive) return;
    this.state = 'STAGGERED';
    this.stateTimer = duration;
    this.hitFlash = 1.0;
  }

  takeDamage(amount, _dir, { heavy = false, plunge = false } = {}) {
    if (!this.alive) return { killed: false, critical: false };
    const isStaggered = this.state === 'STAGGERED';
    this.integrity = Math.max(0, this.integrity - amount * (isStaggered ? 1.75 : 1.0));
    this.hitFlash = 1.0;
    if ((heavy || plunge) && !isStaggered) this.enterStagger(1.8);
    if (this.integrity <= 0) {
      this.alive = false;
      this.group.visible = false;
      this._clearProjectiles();
      return { killed: true, critical: isStaggered };
    }
    return { killed: false, critical: isStaggered };
  }

  update(dt, elapsedTime, playerPos, audio, onPlayerHit, { telegraphScale = 1.0, xenolang = null } = {}) {
    if (!this.alive) return;
    this.hitFlash = Math.max(0, this.hitFlash - dt * 4.5);
    this.stateTimer = Math.max(0, this.stateTimer - dt);

    const playerInSafe = isInSanctuarySafeZone(playerPos.x, playerPos.y, playerPos.z);
    const dist = playerInSafe ? 999 : this.position.distanceTo(playerPos);
    if (playerInSafe && this.state === 'TELEGRAPH') {
      this.state = 'HOVER';
      this.stateTimer = 1.0;
    }
    let telegraphAmount = 0;

    if (this.state === 'HOVER') {
      if (dist < 22 && this.stateTimer <= 0) {
        this.state = 'TELEGRAPH';
        this.stateTimer = 0.85 * telegraphScale;
        audio?.playTelegraph(false);
        xenolang?.speak('weaver', 'cast', { cooldownMs: 5200 });
      }
    } else if (this.state === 'TELEGRAPH') {
      telegraphAmount = 1 - this.stateTimer / Math.max(0.1, 0.85 * telegraphScale);
      if (this.stateTimer <= 0) {
        // Fire deflectable hostile solar-orange shard!
        const mat = new THREE.MeshBasicMaterial({ color: 0xf97316, toneMapped: false });
        const mesh = new THREE.Mesh(this._projGeo, mat);
        mesh.position.copy(this.position);
        this.worldScene?.add(mesh);
        const dir = playerPos.clone().sub(this.position).normalize();
        this.projectiles.push({ mesh, vel: dir.multiplyScalar(11.2), life: 5.5, reflected: false });
        this.state = 'HOVER';
        this.stateTimer = 2.6;
      }
    } else if (this.state === 'STAGGERED') {
      telegraphAmount = 0.7;
      if (this.stateTimer <= 0) {
        this.state = 'HOVER';
        this.stateTimer = 1.4;
      }
    }

    // Update projectiles
    for (let i = this.projectiles.length - 1; i >= 0; i -= 1) {
      const p = this.projectiles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.worldScene?.remove(p.mesh);
        p.mesh.material.dispose();
        this.projectiles.splice(i, 1);
        continue;
      }
      if (!p.reflected) {
        const toP = playerPos.clone().sub(p.mesh.position).normalize();
        p.vel.lerp(toP.multiplyScalar(11.2), Math.min(1, dt * 1.2));
        p.mesh.position.addScaledVector(p.vel, dt);
        if (isInSanctuarySafeZone(p.mesh.position.x, p.mesh.position.y, p.mesh.position.z)) {
          this.worldScene?.remove(p.mesh);
          p.mesh.material.dispose();
          this.projectiles.splice(i, 1);
          continue;
        }
        if (p.mesh.position.distanceTo(playerPos) < 1.65) {
          const res = onPlayerHit?.(16, p.vel.clone().normalize(), this, { isProjectile: true });
          if (res === 'reflected') {
            p.reflected = true;
            p.life = 3.5;
            p.mesh.material.color.setHex(0x5eead4);
            continue;
          }
          this.worldScene?.remove(p.mesh);
          p.mesh.material.dispose();
          this.projectiles.splice(i, 1);
        }
      } else {
        const toW = this.position.clone().sub(p.mesh.position);
        const d = toW.length();
        p.mesh.position.addScaledVector(toW.divideScalar(Math.max(0.01, d)), 26 * dt);
        if (d < 1.6) {
          this.enterStagger(2.5);
          this.takeDamage(45, new THREE.Vector3(), { heavy: true });
          audio?.playLithicHit(true);
          this.worldScene?.remove(p.mesh);
          p.mesh.material.dispose();
          this.projectiles.splice(i, 1);
        }
      }
    }

    this.position.y = this.homePos.y + Math.sin(elapsedTime * 1.6) * 0.55;
    this.group.position.copy(this.position);
    this.core.rotation.y = elapsedTime * 1.4;
    this.ring.rotation.x = Math.PI * 0.35 + Math.sin(elapsedTime) * 0.4;
    this.ring.rotation.z = -elapsedTime * 1.8;

    this.mat.uniforms.uTime.value = elapsedTime;
    this.mat.uniforms.uTelegraph.value = telegraphAmount;
    this.mat.uniforms.uHitFlash.value = this.hitFlash;
  }
}

/**
 * MagmaGeode — Heavy Thermal-Canyon Brute (speaks Vitrified Slag-Rumble)
 * Releases close-range superheated thermal eruptions around the canyon pass.
 */
export class MagmaGeode {
  constructor({ id = 'geode-1', homePos = new THREE.Vector3(-9.5, -3.4, -15.5) } = {}) {
    this.id = id;
    this.speciesId = 'geode';
    this.name = 'Magma Geode';
    this.baseShardReward = 115;
    this.shardReward = 115;
    this.homePos = homePos.clone();
    this.position = homePos.clone();
    this.velocity = new THREE.Vector3();

    this.baseMaxIntegrity = 135;
    this.maxIntegrity = 135;
    this.integrity = 135;
    this.damageScale = 1.0;
    this.hitRadius = 1.85;
    this.alive = true;
    this.state = 'PROWL'; // PROWL | TELEGRAPH | ERUPT | RECOVERY | STAGGERED
    this.stateTimer = 0;
    this.hitFlash = 0;
    this.eruptHit = false;

    this.group = new THREE.Group();
    this.group.position.copy(this.position);

    this.mat = createSilicateMaterial({
      coreColor: 0x2b1408,
      rimColor: 0xfb923c,
      telegraphColor: 0xff2a5f,
      fresnelPower: 1.9,
    });

    this.core = new THREE.Mesh(new THREE.IcosahedronGeometry(1.45, 0), this.mat);
    this.group.add(this.core);

    this.burstMat = new THREE.MeshBasicMaterial({
      color: 0xfb923c,
      transparent: true,
      opacity: 0,
      wireframe: true,
      toneMapped: false,
    });
    this.burstSphere = new THREE.Mesh(new THREE.IcosahedronGeometry(1.0, 1), this.burstMat);
    this.burstSphere.visible = false;
    this.group.add(this.burstSphere);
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
    this.state = 'PROWL';
    this.stateTimer = 0;
    this.burstSphere.visible = false;
    this.group.visible = true;
  }

  enterStagger(duration = 2.2) {
    if (!this.alive) return;
    this.state = 'STAGGERED';
    this.stateTimer = duration;
    this.burstSphere.visible = false;
    this.hitFlash = 1.0;
  }

  takeDamage(amount, knockbackDir, { heavy = false, plunge = false } = {}) {
    if (!this.alive) return { killed: false, critical: false };
    const isStaggered = this.state === 'STAGGERED';
    this.integrity = Math.max(0, this.integrity - amount * (isStaggered ? 1.75 : 1.0));
    this.hitFlash = 1.0;
    this.velocity.addScaledVector(knockbackDir, heavy ? 6.5 : 3.0);
    if ((heavy || plunge) && !isStaggered) this.enterStagger(1.6);
    if (this.integrity <= 0) {
      this.alive = false;
      this.group.visible = false;
      return { killed: true, critical: isStaggered };
    }
    return { killed: false, critical: isStaggered };
  }

  update(dt, elapsedTime, playerPos, audio, onPlayerHit, { telegraphScale = 1.0, xenolang = null } = {}) {
    if (!this.alive) return;
    this.hitFlash = Math.max(0, this.hitFlash - dt * 4.5);
    this.stateTimer = Math.max(0, this.stateTimer - dt);

    const toP = playerPos.clone().sub(this.position);
    const playerInSafe = isInSanctuarySafeZone(playerPos.x, playerPos.y, playerPos.z);
    const dist = playerInSafe ? 999 : toP.length();
    if (playerInSafe && this.state === 'TELEGRAPH') {
      this.state = 'PROWL';
      this.stateTimer = 0;
    }
    let telegraphAmount = 0;

    if (this.state === 'PROWL') {
      if (dist < 14.0) {
        if (dist > 5.2) {
          this.velocity.addScaledVector(toP.normalize(), 6.2 * dt);
        } else {
          this.state = 'TELEGRAPH';
          this.stateTimer = 0.95 * telegraphScale;
          this.eruptHit = false;
          audio?.playTelegraph(true);
          xenolang?.speak('geode', 'erupt', { cooldownMs: 5200 });
        }
      }
    } else if (this.state === 'TELEGRAPH') {
      telegraphAmount = 1 - this.stateTimer / Math.max(0.1, 0.95 * telegraphScale);
      if (this.stateTimer <= 0) {
        this.state = 'ERUPT';
        this.stateTimer = 0.65;
        this.burstSphere.visible = true;
        audio?.playShockwave();
      }
    } else if (this.state === 'ERUPT') {
      const t = 1 - this.stateTimer / 0.65;
      const rad = 1.5 + t * 5.2;
      this.burstSphere.scale.setScalar(rad);
      this.burstMat.opacity = (1 - t) * 0.85;
      if (!this.eruptHit && dist < rad) {
        this.eruptHit = true;
        onPlayerHit?.(24, toP.normalize(), this);
      }
      if (this.stateTimer <= 0) {
        this.burstSphere.visible = false;
        this.state = 'RECOVERY';
        this.stateTimer = 1.35;
      }
    } else if (this.state === 'STAGGERED' || this.state === 'RECOVERY') {
      if (this.stateTimer <= 0) this.state = 'PROWL';
    }

    this.velocity.multiplyScalar(Math.exp(-2.6 * dt));
    this.position.addScaledVector(this.velocity, dt);
    this.group.position.copy(this.position);
    this.core.rotation.x += dt * 0.55;
    this.core.rotation.y += dt * 0.8;

    this.mat.uniforms.uTime.value = elapsedTime;
    this.mat.uniforms.uTelegraph.value = telegraphAmount;
    this.mat.uniforms.uHitFlash.value = this.hitFlash;
  }
}
