/**
 * CombatSystem (v2) — Lock-On, 3-Hit Combo & Plunge Evaluation, Perfect Parry,
 * Hitstop Micro-Freeze, Mineral Fracture Shards, and Souls-Like Corpse Run Drop
 */

import * as THREE from 'three';

const ATTACK_PROFILES = {
  'light-1': { range: 3.4, damage: 18, heavy: false, plunge: false, hitstop: 0.036, shake: 0.18 },
  'light-2': { range: 3.65, damage: 22, heavy: false, plunge: false, hitstop: 0.04, shake: 0.22 },
  'light-3': { range: 4.55, damage: 32, heavy: true, plunge: false, hitstop: 0.058, shake: 0.34 },
  'dash-strike': { range: 4.4, damage: 28, heavy: false, plunge: false, hitstop: 0.05, shake: 0.3 },
  heavy: { range: 4.45, damage: 38, heavy: true, plunge: false, hitstop: 0.062, shake: 0.42 },
  plunge: { range: 5.4, damage: 62, heavy: true, plunge: true, hitstop: 0.088, shake: 0.62 },
};

export class CombatSystem {
  constructor(scene, { dropContainer = null } = {}) {
    this.scene = scene;
    this.dropContainer = dropContainer || scene;
    this.lockedTarget = null;
    this.hitstopTimer = 0;
    this.cameraShake = 0;

    // Transient mineral fracture shards
    this.shards = [];
    this._shardGeo = new THREE.TetrahedronGeometry(0.16, 0);

    // Biome-adaptive player ranged pulses (Cavitation Lance / Seismic Shard / Arc Feather)
    this.rangedPulses = [];
    this._pulseGeo = new THREE.OctahedronGeometry(0.28, 0);
    this.rangedCooldown = 0;
    this.shardMotes = [];
    this._moteGeo = new THREE.OctahedronGeometry(0.16, 0);

    // Physical 3D Rarity-Beamed Loot Orbs dropped by defeated foes & bosses
    this.lootOrbs = [];
    this._lootCoreGeo = new THREE.OctahedronGeometry(0.38, 0);
    this._lootHaloGeo = new THREE.TorusGeometry(0.68, 0.04, 8, 28);
    this._lootBeamGeo = new THREE.CylinderGeometry(0.06, 0.24, 9.5, 10, 1, true);

    // Souls-like Fracture-Drop ("Corpse Run") lattice holding lost shards
    this.fractureDrop = null; // { group, position, shards }

    // 3D orbiting diamond lock-on reticle
    this.reticleMat = new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0.92,
      toneMapped: false,
      depthTest: false,
    });
    this.reticle = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.56, 4), this.reticleMat);
    this.reticle.visible = false;
    this.reticle.renderOrder = 10;
    this.scene.add(this.reticle);
  }

  toggleLockOn(playerPos, enemies) {
    if (this.lockedTarget && this.lockedTarget.alive) {
      this.lockedTarget = null;
      this.reticle.visible = false;
      return null;
    }

    let best = null;
    let bestDist = 28.0;
    for (const e of enemies) {
      if (!e.alive) continue;
      const d = playerPos.distanceTo(e.position);
      if (d < bestDist) {
        bestDist = d;
        best = e;
      }
    }
    this.lockedTarget = best;
    this.reticle.visible = Boolean(best);
    return best;
  }

  clearLockOn() {
    this.lockedTarget = null;
    this.reticle.visible = false;
  }

  spawnFractureBurst(origin, colorHex = 0x67e8f9, count = 10) {
    const baseMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.95,
      toneMapped: false,
    });
    for (let i = 0; i < count; i += 1) {
      const m = new THREE.Mesh(this._shardGeo, baseMat.clone());
      m.position.copy(origin);
      const vel = new THREE.Vector3(
        (Math.random() - 0.5) * 12,
        (Math.random() - 0.3) * 10,
        (Math.random() - 0.5) * 12
      );
      this.scene.add(m);
      this.shards.push({
        mesh: m,
        vel,
        life: 0.55 + Math.random() * 0.38,
        maxLife: 0.92,
      });
    }
  }

  /**
   * Drops a recoverable glowing crystalline fracture lattice holding the player's shards.
   */
  spawnCorpseDrop(position, shardAmount) {
    if (this.fractureDrop) {
      this.dropContainer.remove(this.fractureDrop.group);
      this.fractureDrop = null;
    }
    if (shardAmount <= 0) return;

    const group = new THREE.Group();
    group.position.copy(position);

    const core = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.68, 0),
      new THREE.MeshBasicMaterial({
        color: 0xfde047,
        wireframe: true,
        toneMapped: false,
      })
    );
    group.add(core);

    const innerCore = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.38, 0),
      new THREE.MeshBasicMaterial({
        color: 0x5eead4,
        transparent: true,
        opacity: 0.9,
        toneMapped: false,
      })
    );
    group.add(innerCore);

    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(1.25, 0.05, 8, 36),
      new THREE.MeshBasicMaterial({
        color: 0xfde047,
        transparent: true,
        opacity: 0.9,
        toneMapped: false,
      })
    );
    halo.rotation.x = Math.PI * 0.5;
    group.add(halo);

    // Tall pulsing vertical golden-cyan recovery beacon pillar so players never miss lost shards
    const pillar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.52, 16, 12, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xfde047,
        transparent: true,
        opacity: 0.28,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      })
    );
    pillar.position.y = 7.2;
    group.add(pillar);

    const dropLight = new THREE.PointLight(0xfde047, 2.4, 18);
    dropLight.position.y = 1.2;
    group.add(dropLight);

    this.dropContainer.add(group);
    this.fractureDrop = {
      group,
      core,
      innerCore,
      halo,
      pillar,
      position: position.clone(),
      shards: shardAmount,
    };
  }

  clearCorpseDrop() {
    if (!this.fractureDrop) return;
    this.dropContainer.remove(this.fractureDrop.group);
    this.fractureDrop = null;
  }

  checkCorpseRecovery(playerPos) {
    if (!this.fractureDrop) return 0;
    if (playerPos.distanceTo(this.fractureDrop.position) < 3.0) {
      const recovered = this.fractureDrop.shards;
      this.spawnFractureBurst(this.fractureDrop.position, 0xfde047, 16);
      this.dropContainer.remove(this.fractureDrop.group);
      this.fractureDrop = null;
      return recovered;
    }
    return 0;
  }

  handlePerfectParry(player, attacker, audio, input, { derivedStats = null, portal = null } = {}) {
    this.hitstopTimer = 0.095;
    this.cameraShake = 0.52;
    const bonusCharge = derivedStats?.synergyPiezoAegis ? 20 : 0;
    player.refundCharge(50 + bonusCharge);
    if (derivedStats?.synergyPiezoAegis) {
      player.healIntegrity?.(14);
    }
    if (derivedStats?.parryGrantsDroste && portal) {
      portal.grantDrosteMomentum?.(3.5);
    }
    this.spawnFractureBurst(player.group.position, 0xfde047, 22);
    audio?.playParry();
    input?.rumble({ duration: 190, weak: 0.6, strong: 0.85 });

    if (attacker && attacker.alive) {
      const extraStagger = derivedStats?.staggerDurationBonus || 0;
      attacker._poisePct = 0;
      attacker.enterStagger?.(2.5 + extraStagger, attacker.name === 'Basalt Sentinel');

      // Prismatic Deflection / Singularity Parry Lens reflect damage
      const reflectDmg = derivedStats?.parryReflectDamage || 0;
      if (reflectDmg > 0 && typeof attacker.takeDamage === 'function') {
        const push = attacker.position.clone().sub(player.group.position).normalize();
        const prismMult = derivedStats?.synergyPrismaticCleave ? 1.25 : 1.0;
        const res = attacker.takeDamage(Math.round(reflectDmg * prismMult), push, {
          heavy: false,
          plunge: false,
        });
        this.spawnFractureBurst(attacker.position, 0x38bdf8, 14);
        if (res?.killed) {
          const shardMult = derivedStats?.shardBonusMult || 1.0;
          player.shards += Math.round((attacker.shardReward || 50) * shardMult);
          if (this.lockedTarget === attacker) this.clearLockOn();
        }
      }
    }
  }

  evaluatePlayerStrike(player, physics, enemies, audio, input, callbacks = {}) {
    if (player.attackTimer <= 0 || player.attackDidHit) return;
    const t = 1 - player.attackTimer / player.attackDuration;
    if (t < 0.14 || t > 0.86) return;

    const prof = ATTACK_PROFILES[player.attackKind] || ATTACK_PROFILES['light-1'];
    const stats = callbacks.derivedStats || null;
    const fwd = new THREE.Vector3(-Math.sin(physics.facingYaw), 0, -Math.cos(physics.facingYaw));

    for (const enemy of enemies) {
      if (!enemy.alive) continue;
      const toEnemy = enemy.position.clone().sub(physics.position);
      const dist = toEnemy.length();
      // Slightly generous 3D fluid reach (+0.55m) so vertical drift never causes frustrating near-miss whiffs
      if (dist > prof.range + enemy.hitRadius + 0.55) continue;

      const dir = toEnemy.clone().normalize();
      const align = dir.x * fwd.x + dir.z * fwd.z;
      if (!prof.plunge && align < -0.05 && dist > enemy.hitRadius + 1.15) continue;

      player.attackDidHit = true;

      let dmg = prof.damage * (stats?.damageMult || 1.0);
      if (prof.heavy) {
        dmg *= stats?.heavyDamageMult || 1.0;
        if (stats?.synergyShatterSurge && player.charge >= 18) {
          player.charge = Math.max(0, player.charge - 12);
          dmg *= 1.22;
        }
      }
      if (prof.plunge) {
        dmg *= stats?.plungeDamageMult || 1.0;
        if (stats?.synergyPrismaticCleave) dmg *= 1.25;
      }
      const counterTriggered = Boolean(
        stats?.counterResonanceEnabled && player.counterResonanceTimer > 0
      );
      if (counterTriggered) {
        dmg *= 1.28;
        player.counterResonanceTimer = 0;
      }
      if (enemy.state === 'STAGGERED' && stats?.critMult && stats.critMult > 1.75) {
        dmg *= stats.critMult / 1.75;
      }

      const res = enemy.takeDamage(Math.round(dmg), dir, {
        heavy: prof.heavy,
        plunge: prof.plunge,
      });

      // Live Poise / Stagger meter tracking for locked-on enemy HUD feedback
      if (enemy.state === 'STAGGERED') {
        enemy._poisePct = 0;
      } else {
        const curPoise = typeof enemy._poisePct === 'number' ? enemy._poisePct : 100;
        const poiseDmg = prof.plunge ? 100 : prof.heavy ? 52 : 22;
        enemy._poisePct = Math.max(0, curPoise - poiseDmg);
        if (enemy._poisePct <= 0 && !enemy.isBoss && typeof enemy.enterStagger === 'function') {
          enemy.enterStagger(2.1 + (stats?.staggerDurationBonus || 0));
        }
      }

      this.hitstopTimer = res.critical || prof.plunge ? Math.max(prof.hitstop, 0.085) : prof.hitstop;
      this.cameraShake = Math.max(this.cameraShake, res.critical ? prof.shake * 1.3 : prof.shake);

      this.spawnFractureBurst(
        enemy.position,
        counterTriggered
          ? 0xe879f9
          : res.killed || res.critical || res.armorShattered
          ? 0xfde047
          : 0x67e8f9,
        res.killed ? 24 : res.critical || prof.plunge || counterTriggered ? 18 : 10
      );
      audio?.playLithicHit(prof.heavy || res.killed || res.critical);
      input?.rumble({
        duration: prof.heavy || res.critical ? 145 : 75,
        weak: prof.heavy ? 0.55 : 0.25,
        strong: res.critical || prof.plunge ? 0.78 : prof.heavy ? 0.45 : 0.18,
      });

      callbacks.onHitEnemy?.({
        enemy,
        result: res,
        attackKind: player.attackKind,
        damageDealt: Math.round(dmg),
        counterTriggered,
      });

      if (res.killed) {
        const shardMult = stats?.shardBonusMult || 1.0;
        const awarded = Math.round((enemy.shardReward || 50) * shardMult);
        player.shards += awarded;
        callbacks.onEnemyKilled?.({ enemy, shardsAwarded: awarded });
        if (this.lockedTarget === enemy) {
          this.clearLockOn();
        }
      }
      break;
    }
  }

  /**
   * Fires a biome-adaptive ranged pulse:
   *  - fluid: Cavitation Lance (fast cyan piercing bolt)
   *  - land:  Seismic Shard (heavy amber impact slug with stagger)
   *  - air:   Arc Feather (high-speed violet plasma bolt with soft homing)
   */
  fireBiomeRangedPulse(origin, dir, biome = 'fluid', { damageMult = 1.0, target = null } = {}) {
    if (this.rangedCooldown > 0) return false;
    const cfg =
      biome === 'land'
        ? { color: 0xf97316, speed: 32, damage: 28, heavy: true, homing: 2.2, cd: 0.42 }
        : biome === 'air'
        ? { color: 0xc084fc, speed: 42, damage: 22, heavy: false, homing: 5.5, cd: 0.3 }
        : { color: 0x22f3e8, speed: 36, damage: 24, heavy: false, homing: 3.4, cd: 0.34 };

    this.rangedCooldown = cfg.cd;
    const mat = new THREE.MeshBasicMaterial({ color: cfg.color, toneMapped: false });
    const mesh = new THREE.Mesh(this._pulseGeo, mat);
    mesh.position.copy(origin);
    mesh.scale.set(0.75, 0.75, 1.9);
    this.scene.add(mesh);

    this.rangedPulses.push({
      mesh,
      mat,
      vel: dir.clone().normalize().multiplyScalar(cfg.speed),
      damage: Math.round(cfg.damage * damageMult),
      heavy: cfg.heavy,
      homing: cfg.homing,
      target,
      biome,
      life: 2.1,
    });
    return true;
  }

  updateRangedPulses(dt, enemies, audio, input, callbacks = {}) {
    this.rangedCooldown = Math.max(0, this.rangedCooldown - dt);
    const stats = callbacks.derivedStats || null;

    for (let i = this.rangedPulses.length - 1; i >= 0; i -= 1) {
      const p = this.rangedPulses[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        p.mat.dispose();
        this.rangedPulses.splice(i, 1);
        continue;
      }

      if (p.target?.alive) {
        const desired = p.target.position.clone().sub(p.mesh.position).normalize().multiplyScalar(p.vel.length());
        p.vel.lerp(desired, Math.min(1, dt * p.homing));
      }
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.lookAt(p.mesh.position.clone().add(p.vel));

      let hit = null;
      for (const e of enemies) {
        if (!e?.alive) continue;
        if (p.mesh.position.distanceTo(e.position) < (e.hitRadius || 1.5) + 0.72) {
          hit = e;
          break;
        }
      }

      if (hit) {
        const pushDir = p.vel.clone().normalize();
        const res = hit.takeDamage?.(p.damage, pushDir, { heavy: p.heavy, plunge: false });
        this.spawnFractureBurst(p.mesh.position, p.mat.color.getHex(), res?.killed ? 20 : 10);
        audio?.playLithicHit?.(p.heavy || res?.killed);
        input?.rumble?.({ duration: 60, weak: 0.2, strong: 0.25 });

        callbacks.onHitEnemy?.({
          enemy: hit,
          result: res || {},
          attackKind: `${p.biome}-pulse`,
          damageDealt: p.damage,
          counterTriggered: false,
        });
        if (res?.killed) {
          const shardMult = stats?.shardBonusMult || 1.0;
          const awarded = Math.round((hit.shardReward || 50) * shardMult);
          callbacks.onEnemyKilled?.({ enemy: hit, shardsAwarded: awarded });
          if (this.lockedTarget === hit) this.clearLockOn();
        }
        this.scene.remove(p.mesh);
        p.mat.dispose();
        this.rangedPulses.splice(i, 1);
      }
    }
  }

  /**
   * Spawns diegetic glowing golden-cyan Resonance Shard motes that arc outward
   * from a defeated foe and magnetically home into the player's chassis.
   */
  spawnShardMotes(originPos, shardAmount = 50) {
    const count = Math.max(4, Math.min(12, Math.round(shardAmount / 20)));
    const perMote = Math.max(1, Math.round(shardAmount / count));
    for (let i = 0; i < count; i += 1) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0xfde047 : 0x5eead4,
        transparent: true,
        opacity: 0.95,
        toneMapped: false,
      });
      const mesh = new THREE.Mesh(this._moteGeo, mat);
      mesh.position.copy(originPos);
      this.scene.add(mesh);
      const ang = (i / count) * Math.PI * 2 + Math.random() * 0.5;
      const spd = 4.5 + Math.random() * 4.0;
      this.shardMotes.push({
        mesh,
        mat,
        vel: new THREE.Vector3(Math.cos(ang) * spd, 2.5 + Math.random() * 3.5, Math.sin(ang) * spd),
        age: 0,
        amount: i === 0 ? shardAmount - perMote * (count - 1) : perMote,
      });
    }
  }

  updateShardMotes(dt, playerPos, onAbsorb = null) {
    if (!playerPos || this.shardMotes.length === 0) return;
    for (let i = this.shardMotes.length - 1; i >= 0; i -= 1) {
      const m = this.shardMotes[i];
      m.age += dt;
      if (m.age > 0.24) {
        const toP = playerPos.clone().sub(m.mesh.position);
        const d = toP.length();
        if (d < 1.35 || m.age > 3.6) {
          this.scene.remove(m.mesh);
          m.mat.dispose();
          this.shardMotes.splice(i, 1);
          onAbsorb?.(m.amount);
          continue;
        }
        const pull = 16.0 + m.age * 24.0;
        m.vel.lerp(toP.divideScalar(d).multiplyScalar(pull), Math.min(1, dt * 8.5));
      } else {
        m.vel.multiplyScalar(Math.exp(-3.2 * dt));
      }
      m.mesh.position.addScaledVector(m.vel, dt);
      m.mesh.rotation.y += dt * 7.5;
      m.mesh.rotation.x += dt * 4.5;
    }
  }

  /**
   * Spawns a physical rarity-colored 3D Crystal Loot Orb with a tall vertical rarity beam
   * that arcs out of a fallen enemy/boss and magnetizes smoothly into the player.
   */
  spawnLootOrb(originPos, dropPayload) {
    if (!originPos || !dropPayload) return null;
    const hex = dropPayload.rarityHex || 0x5eead4;
    const group = new THREE.Group();
    group.position.copy(originPos);
    group.position.y += 0.6;

    const coreMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      emissive: hex,
      emissiveIntensity: 1.35,
      roughness: 0.16,
      metalness: 0.5,
      flatShading: true,
    });
    const core = new THREE.Mesh(this._lootCoreGeo, coreMat);
    group.add(core);

    const haloMat = new THREE.MeshBasicMaterial({
      color: hex,
      transparent: true,
      opacity: 0.88,
      toneMapped: false,
    });
    const halo = new THREE.Mesh(this._lootHaloGeo, haloMat);
    halo.rotation.x = Math.PI * 0.5;
    group.add(halo);

    const beamScaleY =
      dropPayload.rarity === 'apex'
        ? 1.75
        : dropPayload.rarity === 'relic'
        ? 1.4
        : dropPayload.rarity === 'rare'
        ? 1.05
        : 0.55;
    const beamMat = new THREE.MeshBasicMaterial({
      color: hex,
      transparent: true,
      opacity: dropPayload.rarity === 'common' ? 0.18 : 0.34,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    const beam = new THREE.Mesh(this._lootBeamGeo, beamMat);
    beam.scale.set(1, beamScaleY, 1);
    beam.position.y = (9.5 * beamScaleY) * 0.5;
    group.add(beam);

    this.dropContainer.add(group);
    const angle = Math.random() * Math.PI * 2;
    const orb = {
      group,
      core,
      halo,
      beam,
      mats: [coreMat, haloMat, beamMat],
      pos: group.position.clone(),
      vel: new THREE.Vector3(Math.cos(angle) * 3.8, 3.2, Math.sin(angle) * 3.8),
      age: 0,
      payload: dropPayload,
    };
    this.lootOrbs.push(orb);
    return orb;
  }

  clearLootOrbs() {
    for (const orb of this.lootOrbs) {
      this.dropContainer.remove(orb.group);
      orb.mats.forEach((m) => m.dispose());
    }
    this.lootOrbs = [];
  }

  updateLootOrbs(dt, elapsedTime, playerPos, onCollect = null) {
    if (!playerPos || this.lootOrbs.length === 0) return;
    for (let i = this.lootOrbs.length - 1; i >= 0; i -= 1) {
      const orb = this.lootOrbs[i];
      orb.age += dt;
      const toPlayer = playerPos.clone().sub(orb.pos);
      const dist = toPlayer.length();

      if (orb.age > 0.38 && dist < 2.65) {
        this.spawnFractureBurst(orb.pos, orb.payload.rarityHex || 0x5eead4, 14);
        this.dropContainer.remove(orb.group);
        orb.mats.forEach((m) => m.dispose());
        this.lootOrbs.splice(i, 1);
        onCollect?.(orb.payload);
        continue;
      }

      if (orb.age > 0.45 && dist < 11.5) {
        // Magnetic pull toward player when approaching!
        const pullSpeed = 12.0 + (11.5 - dist) * 1.8;
        orb.vel.lerp(toPlayer.divideScalar(Math.max(dist, 0.01)).multiplyScalar(pullSpeed), Math.min(1, dt * 7.5));
      } else {
        orb.vel.multiplyScalar(Math.exp(-3.4 * dt));
      }

      orb.pos.addScaledVector(orb.vel, dt);
      orb.group.position.set(
        orb.pos.x,
        orb.pos.y + Math.sin(elapsedTime * 2.8 + i) * 0.22,
        orb.pos.z
      );
      orb.core.rotation.y = elapsedTime * 2.2;
      orb.core.rotation.x = elapsedTime * 1.4;
      orb.halo.rotation.z = -elapsedTime * 2.0;
    }
  }

  update(dt, elapsedTime, camera) {
    this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
    this.cameraShake = Math.max(0, this.cameraShake - dt * 2.4);

    if (this.lockedTarget && !this.lockedTarget.alive) {
      this.clearLockOn();
    }

    if (this.lockedTarget && this.reticle.visible) {
      if (this.lockedTarget.state !== 'STAGGERED' && typeof this.lockedTarget._poisePct === 'number') {
        this.lockedTarget._poisePct = Math.min(100, this.lockedTarget._poisePct + dt * 4.5);
      }
      this.reticle.position.copy(this.lockedTarget.position);
      this.reticle.lookAt(camera.position);
      this.reticle.rotation.z = elapsedTime * 1.6;
      const pulse = 1 + Math.sin(elapsedTime * 5.2) * 0.09;
      this.reticle.scale.setScalar(pulse * (this.lockedTarget.hitRadius * 0.72));
      this.reticleMat.color.setHex(
        this.lockedTarget.state === 'STAGGERED' ? 0x5eead4 : 0xfde047
      );
    }

    if (this.fractureDrop) {
      this.fractureDrop.core.rotation.y = elapsedTime * 1.4;
      this.fractureDrop.core.rotation.x = elapsedTime * 0.9;
      this.fractureDrop.halo.rotation.z = -elapsedTime * 1.2;
      this.fractureDrop.group.position.y =
        this.fractureDrop.position.y + Math.sin(elapsedTime * 2.1) * 0.28;
    }

    for (let i = this.shards.length - 1; i >= 0; i -= 1) {
      const s = this.shards[i];
      s.life -= dt;
      if (s.life <= 0) {
        this.scene.remove(s.mesh);
        s.mesh.material.dispose();
        this.shards.splice(i, 1);
        continue;
      }
      s.vel.multiplyScalar(Math.exp(-2.8 * dt));
      s.mesh.position.addScaledVector(s.vel, dt);
      s.mesh.rotation.x += dt * 5.2;
      s.mesh.rotation.y += dt * 4.4;
      s.mesh.material.opacity = Math.max(0, s.life / s.maxLife);
    }
  }
}
