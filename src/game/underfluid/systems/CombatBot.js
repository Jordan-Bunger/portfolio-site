/**
 * CombatBot — Autonomous Souls-Like Duelist AI & Frame-Perfect TAS Speedrun Engine
 *
 * Operates strictly through the exact same normalized input frame contract
 * (`forward, right, vertical, lookX, lookY, actions`) as a human Xbox / KB+M player.
 *
 * Modes (`[B]` to cycle):
 *   - 'human' : Manual player control
 *   - 'bot'   : Skillful Duelist AI (clears basin -> sanctuary -> Boss with parries & combos)
 *   - 'tas'   : Deterministic Any% Speedrun TAS (Portal Skip -> Sentinel 1-Cycle -> Boss Kill)
 *               complete with live splits timer (`00:00.000`) and live virtual input telemetry!
 */

import * as THREE from 'three';

const TAS_SPLITS_TEMPLATE = [
  { id: 'portal', label: '01 · Trench Droste Fold' },
  { id: 'sentinel', label: '02 · Sentinel Shatter' },
  { id: 'cathedral', label: '03 · Cathedral Entry' },
  { id: 'phase2', label: '04 · Vex-Khar Phase II' },
  { id: 'victory', label: '05 · Conduit Fractured' },
];

export class CombatBot {
  constructor() {
    this.mode = 'human'; // 'human' | 'bot' | 'tas'
    this.tasCategory = 'any'; // 'any' (Base Level-0 Depth I) | 'depth' (Active Build + Active Depth)
    this.timeScale = 1.0; // 0.5 | 1.0 | 2.0 (for watching TAS in slow-mo or 2x!)
    this.tasElapsed = 0;
    this.tasFinished = false;
    this.tasPhase = 'TO_PORTAL'; // TO_PORTAL | SENTINEL | TO_BOSS | BOSS_FIGHT | DONE
    this.splits = this._freshSplits();
    this._strafeSign = 1;
    this._strafeTimer = 0;
    this._lastActionText = 'IDLE';

    this.lastVirtualInput = {
      lsX: 0,
      lsY: 0,
      a: false,
      lt: false,
      b: false,
      rb: false,
      rt: false,
      lb: false,
      r3: false,
    };
  }

  _freshSplits() {
    return TAS_SPLITS_TEMPLATE.map((s) => ({ ...s, time: null }));
  }

  setMode(nextMode) {
    this.mode = nextMode === 'bot' || nextMode === 'tas' ? nextMode : 'human';
    if (this.mode === 'tas') {
      this.resetTasRun();
    }
    return this.mode;
  }

  cycleMode() {
    const order = ['human', 'bot', 'tas'];
    const idx = (order.indexOf(this.mode) + 1) % order.length;
    return this.setMode(order[idx]);
  }

  setTasCategory(cat) {
    this.tasCategory = cat === 'depth' ? 'depth' : 'any';
    return this.tasCategory;
  }

  resetTasRun() {
    this.tasElapsed = 0;
    this.tasFinished = false;
    this.tasPhase = 'TO_PORTAL';
    this.splits = this._freshSplits();
    this._lastActionText =
      this.tasCategory === 'depth'
        ? 'DEPTH+ BUILD RUN · LINEUP PORTAL'
        : 'ANY% BASE TAS · LINEUP PORTAL';
  }

  recordSplit(splitId) {
    if (this.mode !== 'tas') return;
    const sp = this.splits.find((s) => s.id === splitId);
    if (sp && sp.time === null) {
      sp.time = this.tasElapsed;
    }
  }

  /**
   * Computes a human-equivalent normalized frame input for the active Bot or TAS.
   */
  computeFrameInput(dt, ctx) {
    const {
      physics,
      player,
      enemies,
      boss,
      portal,
      combat,
      cameraYaw,
    } = ctx;

    if (this.mode === 'tas' && !this.tasFinished) {
      this.tasElapsed += dt;
    }

    this._strafeTimer -= dt;
    if (this._strafeTimer <= 0) {
      this._strafeSign = -this._strafeSign;
      this._strafeTimer = 2.4;
    }

    const actions = {};
    let targetPos = null;
    let targetEnemy = null;

    // ------------------------------------------------------------------
    // 1. Choose Objective / Target depending on Bot vs. TAS Speedrun
    // ------------------------------------------------------------------
    if (this.mode === 'tas') {
      const sentinel = enemies.find((e) => e.name === 'Basalt Sentinel');

      if (this.tasPhase === 'TO_PORTAL') {
        if (portal.loopDepth >= 1 || physics.position.y > 4.2) {
          this.recordSplit('portal');
          this.tasPhase = sentinel?.alive ? 'SENTINEL' : 'TO_BOSS';
        } else {
          targetPos = portal.entryPos;
          this._lastActionText = 'DROSTE PORTAL SKIP';
        }
      }

      if (this.tasPhase === 'SENTINEL') {
        if (!sentinel || !sentinel.alive) {
          this.recordSplit('sentinel');
          this.tasPhase = 'TO_BOSS';
        } else {
          targetEnemy = sentinel;
          targetPos = sentinel.position;
          this._lastActionText = portal.hasDrosteMomentum()
            ? 'DROSTE PLUNGE SLAM!'
            : 'SENTINEL 1-CYCLE';
        }
      }

      if (this.tasPhase === 'TO_BOSS') {
        if (boss.engaged || physics.position.z < -26.2) {
          this.recordSplit('cathedral');
          this.tasPhase = 'BOSS_FIGHT';
        } else {
          targetPos = new THREE.Vector3(0, 1.5, -30.0);
          this._lastActionText = 'DASH-CHAIN -> CATHEDRAL';
        }
      }

      if (this.tasPhase === 'BOSS_FIGHT') {
        if (boss.phase === 2) this.recordSplit('phase2');
        if (!boss.alive) {
          this.recordSplit('victory');
          this.tasFinished = true;
          this.tasPhase = 'DONE';
          this._lastActionText = 'RUN COMPLETE · GG!';
        } else {
          targetEnemy = boss;
          targetPos = boss.position;
          this._lastActionText =
            boss.state === 'STAGGERED' ? 'CRITICAL PUNISH!' : 'VEX-KHAR DUEL';
        }
      }
    } else {
      // BOT: DUELIST — intelligently clears nearest living threat, ending with Vex-Khar
      const living = enemies.filter((e) => e.alive);
      if (living.length > 0) {
        living.sort(
          (a, b) =>
            a.position.distanceToSquared(physics.position) -
            b.position.distanceToSquared(physics.position)
        );
        targetEnemy = living[0];
        targetPos = targetEnemy.position;
        this._lastActionText = `DUELING ${targetEnemy.name.toUpperCase()}`;
      } else if (boss?.alive) {
        targetEnemy = boss;
        targetPos = boss.engaged ? boss.position : new THREE.Vector3(0, 1.5, -31.0);
        this._lastActionText = boss.engaged ? 'ENGAGING VEX-KHAR' : 'ADVANCING TO CATHEDRAL';
      } else {
        targetPos = new THREE.Vector3(0, -1.0, 13.5);
        this._lastActionText = 'BASIN CLEARED · PATROL';
      }
    }

    // ------------------------------------------------------------------
    // 2. Threat Awareness (Frame-Perfect Parry / Dodge / Flask Healing!)
    // ------------------------------------------------------------------
    if (player.integrity < player.maxIntegrity * 0.48 && player.flasks > 0 && player.flaskCooldown <= 0) {
      actions.heal = true;
      this._lastActionText = 'PIEZO-MEND FLASK!';
    }

    const incomingThreat = this._detectImminentThreat(physics.position, enemies, boss);
    const isTas = this.mode === 'tas';

    if (incomingThreat) {
      if (incomingThreat.parryable && player.parryCooldown <= 0 && player.charge >= 14) {
        actions.parry = true;
        this._lastActionText = isTas ? 'TAS FRAME-PERFECT PARRY!' : 'RESONANT PARRY!';
      } else if (
        incomingThreat.kind !== 'lance' &&
        physics.dashCooldown <= 0 &&
        player.charge >= 22
      ) {
        actions.dodge = true;
        this._lastActionText = 'I-FRAME CAVITATION DODGE';
      }
    }

    // ------------------------------------------------------------------
    // 3. Steering & 3D Camera Look toward Objective
    // ------------------------------------------------------------------
    let forward = 0;
    let right = 0;
    let vertical = 0;
    let lookX = 0;

    if (targetPos) {
      const toT = targetPos.clone().sub(physics.position);
      const horizDist = Math.hypot(toT.x, toT.z);
      const totalDist = toT.length();

      // Steer camera yaw smoothly toward target
      const desiredYaw = Math.atan2(-toT.x, -toT.z);
      let yawErr = desiredYaw - cameraYaw;
      while (yawErr > Math.PI) yawErr -= Math.PI * 2;
      while (yawErr < -Math.PI) yawErr += Math.PI * 2;
      lookX = -THREE.MathUtils.clamp(yawErr * 3.8 * dt, -0.14, 0.14);

      // Desired standoff distance depends on whether we're closing or strafing a target
      const desiredDist = targetEnemy
        ? targetEnemy.hitRadius + (targetEnemy.state === 'STAGGERED' ? 1.4 : 2.35)
        : 0.4;

      if (horizDist > desiredDist + 0.5) {
        forward = 1.0;
      } else if (horizDist < desiredDist - 1.0) {
        forward = -0.65;
      }

      // Fluid combat strafing around active enemies
      if (targetEnemy && horizDist < 12) {
        right = this._strafeSign * (targetEnemy.state === 'STAGGERED' ? 0.15 : 0.72);
      }

      // Vertical trim matching target elevation (or climbing above beams/shockwaves!)
      let targetY = targetPos.y;
      if (incomingThreat?.kind === 'shockwave' || incomingThreat?.kind === 'lance') {
        targetY = targetPos.y + 3.9;
      } else if (incomingThreat?.kind === 'vortex') {
        targetY = targetPos.y + 4.4;
        forward = -1.0;
      }
      const dy = targetY - physics.position.y;
      if (Math.abs(dy) > 0.35) {
        vertical = THREE.MathUtils.clamp(dy * 0.75, -1, 1);
      }

      // Auto Lock-On when engaging a hostile
      if (targetEnemy && combat.lockedTarget !== targetEnemy && totalDist < 22) {
        actions.lockOn = true;
      }

      // Speedrun Cavitation Dash-Chain while traveling long distances
      if (
        !targetEnemy &&
        totalDist > 7.5 &&
        physics.dashCooldown <= 0 &&
        player.charge >= 42
      ) {
        actions.dodge = true;
      }

      // Combat Offense Execution
      if (targetEnemy && !actions.parry) {
        const strikeRange = targetEnemy.hitRadius + 3.5;
        if (totalDist <= strikeRange && player.attackTimer <= 0.05) {
          if (portal.hasDrosteMomentum() && player.charge >= 26) {
            actions.heavyAttack = true; // Trigger Droste Plunge Slam!
          } else if (targetEnemy.state === 'STAGGERED' && player.charge >= 32) {
            actions.heavyAttack = true;
          } else if (player.charge >= 18) {
            actions.lightAttack = true; // Chain 3-Hit Piezo Combo!
          }
        } else if (
          totalDist > strikeRange + 1.5 &&
          totalDist < 14 &&
          physics.dashCooldown <= 0 &&
          player.charge >= 55
        ) {
          actions.dodge = true; // Close gap swiftly for Dash-Strike
        }
      }
    }

    // Populate live Virtual Controller Input Overlay snapshot
    this.lastVirtualInput = {
      lsX: right,
      lsY: -forward,
      a: vertical > 0.2,
      lt: vertical < -0.2,
      b: Boolean(actions.dodge),
      rb: Boolean(actions.lightAttack),
      rt: Boolean(actions.heavyAttack),
      lb: Boolean(actions.parry),
      r3: Boolean(actions.lockOn),
    };

    return {
      forward,
      right,
      vertical,
      lookX,
      lookY: 0,
      actions,
      activeDevice: 'gamepad',
      gamepadConnected: true,
      pointerLocked: false,
    };
  }

  _detectImminentThreat(playerPos, enemies, boss) {
    // 1. Check Boss deflectable orbs, vortex, lance & shockwave (tightened to match 0.36s parry dome!)
    if (boss?.alive && boss.engaged) {
      for (const o of boss.orbs) {
        if (!o.reflected && o.mesh.position.distanceTo(playerPos) < 2.95) {
          return { kind: 'orb', parryable: true };
        }
      }
      if (boss.state === 'SHOCKWAVE') {
        const hDist = Math.hypot(playerPos.x - boss.position.x, playerPos.z - boss.position.z);
        const vDiff = Math.abs(playerPos.y - boss.position.y);
        if (vDiff < 2.2 && Math.abs(hDist - boss.waveRadius) < 2.35 && boss.waveRadius <= hDist + 0.5) {
          return { kind: 'shockwave', parryable: true };
        }
      }
      if (boss.state === 'VORTEX' && boss.position.distanceTo(playerPos) < 16) {
        return { kind: 'vortex', parryable: false };
      }
      if (boss.state === 'LANCE' && boss.position.distanceTo(playerPos) < 21) {
        return { kind: 'lance', parryable: false };
      }
    }

    // 2. Check standard hostiles
    for (const e of enemies) {
      if (!e.alive) continue;
      const dist = e.position.distanceTo(playerPos);

      if (e.name === 'Shard Stalker' && e.state === 'LUNGE' && dist < 3.6) {
        return { kind: 'lunge', parryable: true };
      }
      if (e.name === 'Basalt Sentinel' && e.state === 'SHOCKWAVE') {
        const hDist = Math.hypot(playerPos.x - e.position.x, playerPos.z - e.position.z);
        const vDiff = Math.abs(playerPos.y - e.position.y);
        if (vDiff < 2.2 && Math.abs(hDist - e.waveRadius) < 2.2 && e.waveRadius <= hDist + 0.5) {
          return { kind: 'shockwave', parryable: true };
        }
      }
      if (e.name === 'Prism Weaver' && Array.isArray(e.projectiles)) {
        for (const p of e.projectiles) {
          if (!p.reflected && p.mesh.position.distanceTo(playerPos) < 2.85) {
            return { kind: 'orb', parryable: true };
          }
        }
      }
      if (e.name === 'Magma Geode' && e.state === 'ERUPT' && dist < 6.4) {
        return { kind: 'erupt', parryable: false };
      }
    }

    return null;
  }

  getHudSnapshot() {
    return {
      mode: this.mode,
      tasCategory: this.tasCategory,
      timeScale: this.timeScale,
      tasElapsed: this.tasElapsed,
      tasFinished: this.tasFinished,
      actionText: this._lastActionText,
      splits: this.splits,
      virtualInput: this.lastVirtualInput,
    };
  }
}
