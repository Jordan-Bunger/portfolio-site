/**
 * BossLeviathan — VEX-KHAR, THE PIEZO-CONDUIT (2-Phase Non-Humanoid Silicon Boss)
 *
 * Anatomy: Towering radial quartz-obsidian crown core, 3 orbiting resonant pylons,
 * dual pulsing containment rings, and a 6-segment articulated undulating crystal spine.
 *
 * Phases:
 *  - Phase I  (100% -> 50%): Sweeping Crystal Lance, 3-Orb Reflective Volley, Dual Shockwave
 *  - Phase II (< 50% OVERDRIVE): Crimson shift, faster cadence, adds Droste Vortex Pull + Detonation
 */

import * as THREE from 'three';
import { createSilicateMaterial } from '../shaders/underfluidShaders.js';

export class BossLeviathan {
  constructor({
    worldScene,
    homePos = new THREE.Vector3(0, 1.5, -46),
    onPhaseChange = null,
    onDefeated = null,
  } = {}) {
    this.id = 'boss-vex-khar';
    this.speciesId = 'boss';
    this.isBoss = true;
    this.name = 'VEX-KHAR, THE PIEZO-CONDUIT';
    this.baseShardReward = 1500;
    this.shardReward = 1500;
    this.worldScene = worldScene;
    this.homePos = homePos.clone();
    this.position = homePos.clone();
    this.onPhaseChange = typeof onPhaseChange === 'function' ? onPhaseChange : null;
    this.onDefeated = typeof onDefeated === 'function' ? onDefeated : null;

    this.baseMaxIntegrity = 440;
    this.maxIntegrity = 440;
    this.integrity = 440;
    this.damageScale = 1.0;
    this.hitRadius = 3.2;
    this.alive = true;
    this.engaged = false;
    this.phase = 1; // 1 | 2

    this.state = 'DORMANT'; // DORMANT | IDLE | TELEGRAPH | LANCE | ORBS | SHOCKWAVE | VORTEX | STAGGERED | RECOVERY
    this.stateTimer = 0;
    this.nextAttackIdx = 0;
    this.hitFlash = 0;

    // Attack VFX & projectiles
    this.orbs = [];
    this.waveRadius = 0;
    this.waveHitPlayer = false;
    this.lanceAngle = 0;
    this.lanceHitPlayer = false;

    this.group = new THREE.Group();
    this.group.position.copy(this.position);

    this.mat = createSilicateMaterial({
      coreColor: 0x1d0b1a,
      rimColor: 0xf43f5e,
      telegraphColor: 0xfde047,
      fresnelPower: 1.7,
    });

    // 1. Towering central faceted quartz crown core
    this.core = new THREE.Mesh(new THREE.OctahedronGeometry(2.35, 1), this.mat);
    this.core.scale.set(1.0, 1.45, 1.0);
    this.group.add(this.core);

    // 2. Dual counter-rotating resonant rings
    this.outerHalo = new THREE.Mesh(
      new THREE.TorusGeometry(3.6, 0.11, 10, 56),
      new THREE.MeshBasicMaterial({
        color: 0xf43f5e,
        transparent: true,
        opacity: 0.78,
        toneMapped: false,
      })
    );
    this.group.add(this.outerHalo);

    this.innerHalo = new THREE.Mesh(
      new THREE.TorusGeometry(2.9, 0.06, 8, 48),
      new THREE.MeshBasicMaterial({
        color: 0xfbbf24,
        transparent: true,
        opacity: 0.8,
        toneMapped: false,
      })
    );
    this.group.add(this.innerHalo);

    // Distinct Rotating Sovereign Boss Crown Aura above core
    this.bossCrown = new THREE.Mesh(
      new THREE.TorusGeometry(2.2, 0.09, 6, 6),
      new THREE.MeshBasicMaterial({
        color: 0xfde047,
        transparent: true,
        opacity: 0.88,
        toneMapped: false,
      })
    );
    this.bossCrown.rotation.x = Math.PI * 0.5;
    this.bossCrown.position.y = 4.05;
    this.group.add(this.bossCrown);

    // 3. Three orbiting resonant crystal pylons
    this.pylons = [];
    const pylonGeo = new THREE.OctahedronGeometry(0.68, 0);
    for (let i = 0; i < 3; i += 1) {
      const p = new THREE.Mesh(pylonGeo, this.mat);
      p.scale.set(0.65, 2.2, 0.65);
      this.group.add(p);
      this.pylons.push(p);
    }

    // 4. 6-segment articulated undulating crystalline tail spine (world-space follow chain)
    this.spineSegments = [];
    for (let i = 0; i < 6; i += 1) {
      const segSize = 1.15 - i * 0.14;
      const seg = new THREE.Mesh(new THREE.OctahedronGeometry(segSize, 0), this.mat);
      seg.position.copy(this.homePos).add(new THREE.Vector3(0, -1.8 - i * 1.4, -i * 1.1));
      this.worldScene?.add(seg);
      this.spineSegments.push(seg);
    }

    // 5. Sweeping Piezo-Lance Beam mesh
    this.lanceMat = new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0,
      toneMapped: false,
      depthWrite: false,
    });
    const beamGeo = new THREE.CylinderGeometry(0.28, 0.48, 22, 10);
    beamGeo.rotateX(Math.PI * 0.5);
    beamGeo.translate(0, 0, 11);
    this.lanceBeam = new THREE.Mesh(beamGeo, this.lanceMat);
    this.lanceBeam.visible = false;
    this.group.add(this.lanceBeam);

    // 6. Seismic Shockwave Torus
    this.waveMat = new THREE.MeshBasicMaterial({
      color: 0xff2a5f,
      transparent: true,
      opacity: 0,
      toneMapped: false,
    });
    this.waveMesh = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.18, 10, 64), this.waveMat);
    this.waveMesh.rotation.x = Math.PI * 0.5;
    this.waveMesh.visible = false;
    this.group.add(this.waveMesh);

    this._orbGeo = new THREE.OctahedronGeometry(0.55, 0);
  }

  applyDepthModifiers(depthMods) {
    const mods = depthMods || { integrityScale: 1, shardScale: 1, damageScale: 1 };
    this.maxIntegrity = Math.round(this.baseMaxIntegrity * (mods.integrityScale || 1));
    this.shardReward = Math.round(this.baseShardReward * (mods.shardScale || 1));
    this.damageScale = mods.damageScale || 1;
    if (this.integrity > this.maxIntegrity || this.state === 'DORMANT') {
      this.integrity = this.maxIntegrity;
    }
  }

  reset() {
    this.position.copy(this.homePos);
    this.integrity = this.maxIntegrity;
    this.alive = true;
    this.engaged = false;
    this.phase = 1;
    this.state = 'DORMANT';
    this.stateTimer = 0;
    this.nextAttackIdx = 0;
    this.hitFlash = 0;
    this.group.visible = true;
    this.group.position.copy(this.position);
    this.lanceBeam.visible = false;
    this.waveMesh.visible = false;
    this._clearOrbs();

    this.spineSegments.forEach((seg, i) => {
      seg.visible = true;
      seg.position.copy(this.homePos).add(new THREE.Vector3(0, -1.8 - i * 1.4, -i * 1.1));
    });
  }

  _clearOrbs() {
    for (const o of this.orbs) {
      this.worldScene?.remove(o.mesh);
      o.mesh.material.dispose();
    }
    this.orbs = [];
  }

  awaken(xenolang) {
    if (this.engaged || !this.alive) return;
    this.engaged = true;
    this.state = 'IDLE';
    this.stateTimer = 1.2;
    xenolang?.speak('boss', 'awaken', { priority: true });
    this.onPhaseChange?.(1);
  }

  enterStagger(duration = 2.8) {
    if (!this.alive) return;
    this.state = 'STAGGERED';
    this.stateTimer = duration;
    this.hitFlash = 1.0;
    this.lanceBeam.visible = false;
    this.waveMesh.visible = false;
  }

  takeDamage(amount, _dir, { heavy = false, plunge = false } = {}) {
    if (!this.alive) return { killed: false, critical: false };
    const isStaggered = this.state === 'STAGGERED';
    const mult = isStaggered ? 1.65 : plunge ? 1.45 : 1.0;
    this.integrity = Math.max(0, this.integrity - amount * mult);
    this.hitFlash = 1.0;

    if (plunge && !isStaggered) {
      this.enterStagger(2.6);
    }

    // Phase II Overdrive threshold (< 50% HP)
    if (this.phase === 1 && this.integrity > 0 && this.integrity <= this.maxIntegrity * 0.5) {
      this.phase = 2;
      this.state = 'SHOCKWAVE';
      this.stateTimer = 1.3;
      this.waveRadius = 2.0;
      this.waveHitPlayer = false;
      this.waveMesh.visible = true;
      this.onPhaseChange?.(2);
    }

    if (this.integrity <= 0) {
      this.alive = false;
      this.engaged = false;
      this.group.visible = false;
      this.spineSegments.forEach((s) => {
        s.visible = false;
      });
      this._clearOrbs();
      this.onDefeated?.();
      return { killed: true, critical: isStaggered };
    }

    return { killed: false, critical: isStaggered };
  }

  _spawnOrbVolley(playerPos) {
    const count = this.phase === 2 ? 4 : 3;
    for (let i = 0; i < count; i += 1) {
      const mat = new THREE.MeshBasicMaterial({
        color: this.phase === 2 ? 0xff2a5f : 0xfb7185,
        toneMapped: false,
      });
      const mesh = new THREE.Mesh(this._orbGeo, mat);
      const spread = (i - (count - 1) / 2) * 2.4;
      mesh.position.copy(this.position).add(new THREE.Vector3(spread, 1.4, 2.2));
      this.worldScene?.add(mesh);

      const dir = playerPos.clone().sub(mesh.position).normalize();
      this.orbs.push({
        mesh,
        vel: dir.multiplyScalar(this.phase === 2 ? 12.2 : 9.8),
        life: 6.5,
        reflected: false,
      });
    }
  }

  update(dt, elapsedTime, playerPos, playerPhysics, audio, xenolang, onPlayerHit, { telegraphScale = 1.0 } = {}) {
    if (!this.alive) return;
    this.hitFlash = Math.max(0, this.hitFlash - dt * 4.5);
    this.stateTimer = Math.max(0, this.stateTimer - dt);

    // Awaken only when player enters the Abyssal Cathedral (-62.5 < z < -25.5, submerged)
    if (!this.engaged) {
      if (playerPos.z < -25.5 && playerPos.z > -62.5 && playerPos.y < 14.5) {
        this.awaken(xenolang);
      } else {
        this._updateVisuals(dt, elapsedTime, 0);
        return;
      }
    } else if (playerPos.z < -64.0) {
      // Player warped or bypassed into Zone 2 Chasm — cleanly disengage Vex-Khar
      this.reset();
      return;
    }

    const speedMult = this.phase === 2 ? 0.78 : 1.0;
    let telegraphAmount = 0;

    // Gentle predatory drift hovering around the cathedral center
    const orbitX = Math.sin(elapsedTime * (this.phase === 2 ? 0.55 : 0.35)) * 7.5;
    const orbitZ = -45 + Math.cos(elapsedTime * 0.28) * 5.2;
    const orbitY = 2.0 + Math.sin(elapsedTime * 0.8) * 1.4;
    if (this.state === 'IDLE' || this.state === 'RECOVERY') {
      this.position.x += (orbitX - this.position.x) * Math.min(1, dt * 1.6);
      this.position.y += (orbitY - this.position.y) * Math.min(1, dt * 1.6);
      this.position.z += (orbitZ - this.position.z) * Math.min(1, dt * 1.6);
    }

    if (this.state === 'IDLE') {
      if (this.stateTimer <= 0) {
        const pattern =
          this.phase === 2
            ? ['LANCE', 'ORBS', 'VORTEX', 'SHOCKWAVE']
            : ['ORBS', 'LANCE', 'SHOCKWAVE'];
        this._queuedAttack = pattern[this.nextAttackIdx % pattern.length];
        this.nextAttackIdx += 1;

        this.state = 'TELEGRAPH';
        this.stateTimer = 0.92 * telegraphScale * speedMult;
        audio?.playTelegraph(true);
        if (this._queuedAttack === 'LANCE') xenolang?.speak('boss', 'lance');
        else if (this._queuedAttack === 'ORBS') xenolang?.speak('boss', 'orbs');
        else if (this._queuedAttack === 'VORTEX') xenolang?.speak('boss', 'vortex');
      }
    } else if (this.state === 'TELEGRAPH') {
      telegraphAmount = 1.0 - this.stateTimer / Math.max(0.1, 0.92 * telegraphScale * speedMult);
      if (this.stateTimer <= 0) {
        if (this._queuedAttack === 'LANCE') {
          this.state = 'LANCE';
          this.stateTimer = 1.15;
          const dx = playerPos.x - this.position.x;
          const dz = playerPos.z - this.position.z;
          this.lanceAngle = Math.atan2(dx, dz) - 0.72;
          this.lanceHitPlayer = false;
          this.lanceBeam.visible = true;
          audio?.playPiezoStrike(true);
        } else if (this._queuedAttack === 'ORBS') {
          this.state = 'ORBS';
          this.stateTimer = 0.85;
          this._spawnOrbVolley(playerPos);
          audio?.playPiezoStrike(false);
        } else if (this._queuedAttack === 'VORTEX') {
          this.state = 'VORTEX';
          this.stateTimer = 1.65;
          audio?.playPortalLoop();
        } else {
          this.state = 'SHOCKWAVE';
          this.stateTimer = 1.35;
          this.waveRadius = 2.0;
          this.waveHitPlayer = false;
          this.waveMesh.visible = true;
          audio?.playShockwave();
        }
      }
    } else if (this.state === 'LANCE') {
      telegraphAmount = 0.9;
      this.lanceAngle += (this.phase === 2 ? 1.55 : 1.25) * dt;
      this.lanceBeam.rotation.y = this.lanceAngle;
      this.lanceMat.opacity = 0.85;

      // Beam line-segment hit check
      if (!this.lanceHitPlayer) {
        const beamDir = new THREE.Vector3(Math.sin(this.lanceAngle), 0, Math.cos(this.lanceAngle));
        const toP = playerPos.clone().sub(this.position);
        const proj = toP.dot(beamDir);
        if (proj > 2.0 && proj < 22.5) {
          const perpDist = toP.clone().addScaledVector(beamDir, -proj).length();
          if (perpDist < 1.35) {
            this.lanceHitPlayer = true;
            onPlayerHit?.(18, beamDir, this);
          }
        }
      }

      if (this.stateTimer <= 0) {
        this.lanceBeam.visible = false;
        this.state = 'RECOVERY';
        this.stateTimer = 1.15 * speedMult;
      }
    } else if (this.state === 'ORBS') {
      if (this.stateTimer <= 0) {
        this.state = 'RECOVERY';
        this.stateTimer = 1.05 * speedMult;
      }
    } else if (this.state === 'VORTEX') {
      telegraphAmount = 0.85;
      // Droste Vortex pull drawing fluid toward the Boss before detonating a shockwave!
      if (playerPhysics) {
        const pull = this.position.clone().sub(playerPos);
        const d = pull.length();
        if (d > 4.5 && d < 22) {
          pull.divideScalar(d);
          playerPhysics.velocity.addScaledVector(pull, 14.5 * dt);
        }
      }
      if (this.stateTimer <= 0) {
        this.state = 'SHOCKWAVE';
        this.stateTimer = 1.3;
        this.waveRadius = 2.0;
        this.waveHitPlayer = false;
        this.waveMesh.visible = true;
        audio?.playShockwave();
      }
    } else if (this.state === 'SHOCKWAVE') {
      this.waveRadius += (this.phase === 2 ? 16.5 : 13.5) * dt;
      this.waveMesh.scale.setScalar(this.waveRadius);
      this.waveMat.opacity = Math.max(0, 1 - this.waveRadius / 20.5);

      const hDist = Math.hypot(playerPos.x - this.position.x, playerPos.z - this.position.z);
      const vDiff = Math.abs(playerPos.y - this.position.y);
      if (!this.waveHitPlayer && vDiff < 2.2 && Math.abs(hDist - this.waveRadius) < 1.25) {
        this.waveHitPlayer = true;
        onPlayerHit?.(20, playerPos.clone().sub(this.position).normalize(), this);
      }

      if (this.stateTimer <= 0 || this.waveRadius > 20.5) {
        this.waveMesh.visible = false;
        this.state = 'RECOVERY';
        this.stateTimer = 1.3 * speedMult;
      }
    } else if (this.state === 'STAGGERED') {
      telegraphAmount = 0.6 + 0.4 * Math.sin(elapsedTime * 16);
      if (this.stateTimer <= 0) {
        this.state = 'IDLE';
        this.stateTimer = 0.9;
      }
    } else if (this.state === 'RECOVERY') {
      if (this.stateTimer <= 0) {
        this.state = 'IDLE';
        this.stateTimer = 0.85 * speedMult;
      }
    }

    // Update deflectable piezo-orbs
    this._updateOrbs(dt, playerPos, onPlayerHit, audio);
    this._updateVisuals(dt, elapsedTime, telegraphAmount);
  }

  _updateOrbs(dt, playerPos, onPlayerHit, audio) {
    for (let i = this.orbs.length - 1; i >= 0; i -= 1) {
      const o = this.orbs[i];
      o.life -= dt;
      if (o.life <= 0) {
        this.worldScene?.remove(o.mesh);
        o.mesh.material.dispose();
        this.orbs.splice(i, 1);
        continue;
      }

      if (!o.reflected) {
        // Gentle homing toward player
        const toP = playerPos.clone().sub(o.mesh.position).normalize();
        o.vel.lerp(toP.multiplyScalar(o.vel.length()), Math.min(1, dt * 1.4));
        o.mesh.position.addScaledVector(o.vel, dt);
        o.mesh.rotation.y += dt * 4.5;

        if (o.mesh.position.distanceTo(playerPos) < 1.75) {
          const hitHandled = onPlayerHit?.(16, o.vel.clone().normalize(), this, {
            isProjectile: true,
            orb: o,
          });
          if (hitHandled === 'reflected') {
            o.reflected = true;
            o.life = 4.0;
            o.mesh.material.color.setHex(0x5eead4);
            o.vel.copy(this.position.clone().sub(o.mesh.position).normalize().multiplyScalar(28));
            continue;
          }
          this.worldScene?.remove(o.mesh);
          o.mesh.material.dispose();
          this.orbs.splice(i, 1);
        }
      } else {
        // Reflected orb rockets straight back into Vex-Khar for massive counter damage & stagger!
        const toBoss = this.position.clone().sub(o.mesh.position);
        const d = toBoss.length();
        o.vel.copy(toBoss.divideScalar(Math.max(0.01, d)).multiplyScalar(30));
        o.mesh.position.addScaledVector(o.vel, dt);
        if (d < this.hitRadius + 0.6) {
          this.enterStagger(2.8);
          this.takeDamage(95, new THREE.Vector3(), { heavy: true });
          audio?.playLithicHit(true);
          this.worldScene?.remove(o.mesh);
          o.mesh.material.dispose();
          this.orbs.splice(i, 1);
        }
      }
    }
  }

  _updateVisuals(dt, elapsedTime, telegraphAmount) {
    this.group.position.copy(this.position);
    this.core.rotation.y = elapsedTime * (this.phase === 2 ? 1.5 : 0.65);
    this.outerHalo.rotation.x = Math.PI * 0.4 + Math.sin(elapsedTime * 0.9) * 0.35;
    this.outerHalo.rotation.z = elapsedTime * (this.phase === 2 ? 1.4 : 0.6);
    this.innerHalo.rotation.y = -elapsedTime * 1.1;
    this.innerHalo.rotation.x = Math.cos(elapsedTime * 0.7) * 0.5;

    const pRad = this.state === 'STAGGERED' ? 5.2 : 3.8;
    this.pylons.forEach((p, i) => {
      const a = elapsedTime * (this.phase === 2 ? 1.45 : 0.75) + (i / 3) * Math.PI * 2;
      p.position.set(Math.cos(a) * pRad, Math.sin(elapsedTime * 1.6 + i) * 0.9, Math.sin(a) * pRad);
      p.rotation.y = -a;
    });

    // Articulated 6-segment floating crystalline spine follow-chain
    let leader = this.position;
    this.spineSegments.forEach((seg, i) => {
      const sway = Math.sin(elapsedTime * (this.phase === 2 ? 3.2 : 2.0) - i * 0.7) * (0.4 + i * 0.14);
      const target = new THREE.Vector3(
        leader.x + sway,
        leader.y - 1.05,
        leader.z - 1.15
      );
      seg.position.lerp(target, Math.min(1, dt * (6.5 - i * 0.5)));
      seg.rotation.y = elapsedTime * 0.8 + i * 0.5;
      leader = seg.position;
    });

    this.mat.uniforms.uTime.value = elapsedTime;
    this.mat.uniforms.uTelegraph.value = telegraphAmount;
    this.mat.uniforms.uHitFlash.value = this.hitFlash;
    this.mat.uniforms.uRimColor.value.setHex(this.phase === 2 ? 0xff1f5a : 0xf43f5e);
  }
}
