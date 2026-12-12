/**
 * CombatBot (v2) — Full-Slice Autonomous Souls-Like Duelist AI & 8-Split TAS Speedrun Engine
 *
 * Operates strictly through the exact same normalized input frame contract
 * (`forward, right, vertical, lookX, lookY, actions`) as a human Xbox / KB+M player.
 *
 * Progresses across the ENTIRE 777m Vertical Slice (Levels 1 & 2):
 *   - Clears Level 1 Sunlit Gauntlet -> Defeats VEX-KHAR (Abyssal Cathedral)
 *   - Proceeds through unsealed Cathedral Rift Gate (z = -312) into Level 2 Fracture Chasm
 *   - Navigates S-curve gorge, Abyssal Drop & 124m Arbitral Bridge (parrying Reapers, reflecting
 *     Void Lances, dodging Juggernaut seismic waves) -> Defeats KHOR-VEXIS (The Arbitral Sanctum)!
 *
 * Exposes live structured decision reasoning (`decision`) for the Opt-In AI & Telemetry Showcase.
 */

import * as THREE from 'three';
import {
  LEVEL1_LANDMARKS,
  LEVEL2_TOPOLOGY,
} from '../data/levelTopology.js';
import {
  LEVEL1_DUNGEON_GRAPH,
  LEVEL2_DUNGEON_GRAPH,
  buildDungeonWaypointRoute,
  findNearestChamber,
  sampleTrapState,
} from '../data/dungeonGraph.js';

const TAS_SPLITS_TEMPLATE = [
  { id: 'portal', label: '01 · Droste Fold' },
  { id: 'mid_trench', label: '02 · Harmonic Gate' },
  { id: 'sentinel', label: '03 · Sentinel Shatter' },
  { id: 'vex_khar', label: '04 · Vex-Khar Fall' },
  { id: 'chasm', label: '05 · Twin-Fault Pylons' },
  { id: 'chasm_rest', label: '06 · Chasm Rest' },
  { id: 'bridge', label: '07 · Arbitral Colonnade' },
  { id: 'victory', label: '08 · Khor-Vexis Fall' },
];

export class CombatBot {
  constructor() {
    this.mode = 'human'; // 'human' | 'bot' | 'tas'
    this.tasCategory = 'any'; // 'any' (Base Level-0 Depth I) | 'depth' (Active Build + Active Depth)
    this.timeScale = 1.0; // 0.5 | 1.0 | 2.0
    this.tasElapsed = 0;
    this.tasFinished = false;
    this.tasPhase = 'TO_PORTAL';
    this.splits = this._freshSplits();
    this._strafeSign = 1;
    this._strafeTimer = 0;
    this._lastActionText = 'IDLE';

    this.lastDecision = {
      stage: 'STANDBY',
      goal: 'MANUAL CONTROL',
      targetName: 'None',
      targetDist: 0,
      threatKind: 'None',
      utilityAction: 'IDLE',
      progressPct: 0,
    };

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
        ? 'DEPTH+ FULL-SLICE RUN · LINEUP PORTAL'
        : 'ANY% FULL-SLICE TAS · LINEUP PORTAL';
  }

  recordSplit(splitId) {
    if (this.mode !== 'tas') return;
    const sp = this.splits.find((s) => s.id === splitId);
    if (sp && sp.time === null) {
      sp.time = this.tasElapsed;
    }
  }

  /**
   * Pure-JS BFS Cave-Graph Router (Phase 8C):
   * Routes the bot cleanly through winding 3D cave tunnels across both Level 1 & Level 2
   * without wall-bumping or cutting across solid rock!
   */
  _routeThroughDungeonGraph(playerPos, finalDest, dungeonState = {}) {
    if (!finalDest) return { pos: null, waypointMode: false, hops: 0 };

    const gateZ = LEVEL2_TOPOLOGY.gateZ;
    const playerInZ2 = playerPos.z < gateZ;
    const destInZ2 = finalDest.z < gateZ;

    // Cross-level transition through Cathedral Rift Gate (z = -312)
    if (!playerInZ2 && destInZ2) {
      const startCh = findNearestChamber(playerPos.x, playerPos.y, playerPos.z, LEVEL1_DUNGEON_GRAPH);
      if (startCh.id !== 'l1-cathedral') {
        const l1Route = buildDungeonWaypointRoute(startCh.id, 'l1-cathedral', LEVEL1_DUNGEON_GRAPH, dungeonState);
        const wp = this._pickNextRoutePoint(playerPos, l1Route);
        if (wp) return { pos: wp, waypointMode: true, hops: l1Route?.length || 1 };
      }
      return { pos: new THREE.Vector3(0, -2.5, gateZ - 10.0), waypointMode: true, hops: 1 };
    }

    const graph = playerInZ2 ? LEVEL2_DUNGEON_GRAPH : LEVEL1_DUNGEON_GRAPH;
    // Exit Sanctuary Tunnel cleanly into Shallows Grotto first
    if (!playerInZ2 && playerPos.z > 15.0 && finalDest.z < 12.0) {
      return { pos: new THREE.Vector3(0, -1.6, 8.0), waypointMode: true, hops: 1 };
    }

    const startCh = findNearestChamber(playerPos.x, playerPos.y, playerPos.z, graph);
    const goalCh = findNearestChamber(finalDest.x, finalDest.y, finalDest.z, graph);
    if (!startCh || !goalCh || startCh.id === goalCh.id) {
      return { pos: finalDest, waypointMode: false, hops: 0 };
    }

    const route = buildDungeonWaypointRoute(startCh.id, goalCh.id, graph, dungeonState);
    if (!route || route.length === 0) {
      return { pos: finalDest, waypointMode: false, hops: 0 };
    }
    const wp = this._pickNextRoutePoint(playerPos, route);
    if (!wp) return { pos: finalDest, waypointMode: false, hops: 0 };
    return { pos: wp, waypointMode: true, hops: route.length };
  }

  _pickNextRoutePoint(playerPos, route) {
    if (!Array.isArray(route) || route.length === 0) return null;
    // Project player onto the route polyline segments so we ALWAYS pick the next forward point
    // ahead along the curving cave tunnel and never orbit backward to an already-passed node!
    let bestSegIdx = 0;
    let bestSegDistSq = Infinity;
    for (let i = 0; i < route.length; i += 1) {
      const p = route[i];
      const dSq =
        (p[0] - playerPos.x) ** 2 +
        (p[1] - playerPos.y) ** 2 +
        (p[2] - playerPos.z) ** 2;
      if (dSq < bestSegDistSq) {
        bestSegDistSq = dSq;
        bestSegIdx = i;
      }
      if (i < route.length - 1) {
        const q = route[i + 1];
        const abx = q[0] - p[0];
        const aby = q[1] - p[1];
        const abz = q[2] - p[2];
        const lenSq = abx * abx + aby * aby + abz * abz;
        if (lenSq > 0.01) {
          const t = Math.max(
            0,
            Math.min(
              1,
              ((playerPos.x - p[0]) * abx + (playerPos.y - p[1]) * aby + (playerPos.z - p[2]) * abz) /
                lenSq
            )
          );
          const cx = p[0] + abx * t;
          const cy = p[1] + aby * t;
          const cz = p[2] + abz * t;
          const sdSq = (playerPos.x - cx) ** 2 + (playerPos.y - cy) ** 2 + (playerPos.z - cz) ** 2;
          if (sdSq < bestSegDistSq) {
            bestSegDistSq = sdSq;
            bestSegIdx = t > 0.15 ? i + 1 : i;
          }
        }
      }
    }

    for (let i = bestSegIdx; i < route.length; i += 1) {
      const p = route[i];
      const dist = Math.hypot(p[0] - playerPos.x, p[1] - playerPos.y, p[2] - playerPos.z);
      if (dist > 4.6) {
        return new THREE.Vector3(p[0], p[1], p[2]);
      }
    }
    const last = route[route.length - 1];
    return new THREE.Vector3(last[0], last[1], last[2]);
  }

  _detectImminentTrap(playerPos, elapsedTime) {
    const graph = playerPos.z < LEVEL2_TOPOLOGY.gateZ ? LEVEL2_DUNGEON_GRAPH : LEVEL1_DUNGEON_GRAPH;
    for (const tr of graph.traps || []) {
      const dist = Math.hypot(playerPos.x - tr.pos[0], playerPos.y - tr.pos[1], playerPos.z - tr.pos[2]);
      if (dist > 8.5) continue;
      const st = sampleTrapState(tr, elapsedTime || 0);
      if (st.dangerous || (st.phase === 'warn' && st.progress > 0.65)) {
        return { kind: tr.type === 'geyser' ? 'geyser-trap' : 'piezo-arc', parryable: false };
      }
    }
    return null;
  }

  /**
   * Computes a human-equivalent normalized frame input for the active Bot or TAS.
   */
  computeFrameInput(dt, ctx) {
    const {
      physics,
      player,
      enemies = [],
      zone2Enemies = [],
      boss = null,
      khorVexis = null,
      portal,
      combat,
      cameraYaw,
      dungeonState = {},
      elapsedTime = 0,
    } = ctx;

    const collectedKeys = dungeonState.collectedKeys || [];
    const activatedPylons = dungeonState.activatedPylons || [];
    const unlockedGates = dungeonState.unlockedGates || [];
    const l1GateOpen = unlockedGates.includes('gate-l1-harmonic');
    const l1HasKey = collectedKeys.includes('key-l1-harmonic');
    const l2GateOpen = unlockedGates.includes('gate-l2-twin-resonance');
    const l2WestPylonDone = activatedPylons.includes('pylon-l2-west');
    const l2EastPylonDone = activatedPylons.includes('pylon-l2-east');

    if (this.mode === 'tas' && !this.tasFinished) {
      this.tasElapsed += dt;
    }

    this._strafeTimer -= dt;
    if (this._strafeTimer <= 0) {
      this._strafeSign = -this._strafeSign;
      this._strafeTimer = 2.4;
    }

    const actions = {};
    let goalPos = null;
    let targetEnemy = null;
    let stageLabel = 'LEVEL 1 · SUNLIT CAVERNS';
    const allEnemies = [...enemies, ...zone2Enemies];

    // Helper: check if an enemy is reachable on the current BFS graph
    const isEnemyReachable = (enemy) => {
      if (!enemy?.alive) return false;
      const eInZ2 = enemy.position.z < LEVEL2_TOPOLOGY.gateZ;
      const pInZ2 = physics.position.z < LEVEL2_TOPOLOGY.gateZ;
      if (eInZ2 !== pInZ2) return false;
      const g = eInZ2 ? LEVEL2_DUNGEON_GRAPH : LEVEL1_DUNGEON_GRAPH;
      const sCh = findNearestChamber(physics.position.x, physics.position.y, physics.position.z, g);
      const eCh = findNearestChamber(enemy.position.x, enemy.position.y, enemy.position.z, g);
      return Boolean(buildDungeonWaypointRoute(sCh.id, eCh.id, g, dungeonState));
    };

    // ------------------------------------------------------------------
    // 1. High-Level Dungeon-Crawling Objective Selection (TAS & Duelist Bot)
    // ------------------------------------------------------------------
    const l1KeyDef = LEVEL1_DUNGEON_GRAPH.keys[0];
    const l1GateDef = LEVEL1_DUNGEON_GRAPH.gates[0];
    const l2WestPylonDef = LEVEL2_DUNGEON_GRAPH.pylons[0];
    const l2EastPylonDef = LEVEL2_DUNGEON_GRAPH.pylons[1];

    if (this.mode === 'tas') {
      const sentinel = enemies.find((e) => e.name === 'Basalt Sentinel');

      if (l1GateOpen) this.recordSplit('mid_trench');
      if (l2GateOpen) this.recordSplit('chasm');
      if (physics.position.z < LEVEL2_TOPOLOGY.chasmCheckpoint.z + 16) this.recordSplit('chasm_rest');
      if (physics.position.z < -610) this.recordSplit('bridge');

      if (this.tasPhase === 'TO_PORTAL') {
        if (portal?.loopDepth >= 1 || physics.position.z < -28 || l1HasKey || l1GateOpen) {
          this.recordSplit('portal');
          this.tasPhase = l1GateOpen ? 'SENTINEL' : 'L1_KEY_PUZZLE';
        } else {
          goalPos = portal.entryPos;
          this._lastActionText = 'DROSTE PORTAL ENTRY';
        }
      }

      if (this.tasPhase === 'L1_KEY_PUZZLE') {
        stageLabel = 'LEVEL 1 · KEYSTONE PUZZLE';
        if (l1GateOpen) {
          this.recordSplit('mid_trench');
          this.tasPhase = 'SENTINEL';
        } else if (!l1HasKey) {
          goalPos = new THREE.Vector3(l1KeyDef.pos[0], l1KeyDef.pos[1], l1KeyDef.pos[2]);
          this._lastActionText = 'BFS -> SUNKEN KEYSTONE VAULT';
        } else {
          goalPos = new THREE.Vector3(l1GateDef.pos[0], l1GateDef.pos[1], l1GateDef.pos[2] + 3.2);
          this._lastActionText = 'BFS -> UNLOCK HARMONIC GATE';
          if (physics.position.distanceTo(new THREE.Vector3(...l1GateDef.pos)) < l1GateDef.radius + 2.4) {
            actions.interact = true;
          }
        }
      }

      if (this.tasPhase === 'SENTINEL') {
        if (!l1GateOpen) {
          this.tasPhase = 'L1_KEY_PUZZLE';
        } else if (!sentinel || !sentinel.alive) {
          this.recordSplit('sentinel');
          this.tasPhase = 'TO_VEXKHAR';
        } else {
          targetEnemy = sentinel;
          goalPos = sentinel.position;
          this._lastActionText = 'BFS -> SENTINEL SPEED-KILL';
        }
      }

      if (this.tasPhase === 'TO_VEXKHAR') {
        if (!boss?.alive) {
          this.recordSplit('vex_khar');
          this.tasPhase = l2GateOpen ? 'TO_KHORVEXIS' : 'L2_PYLON_PUZZLE';
        } else if (boss.engaged || physics.position.z < LEVEL1_LANDMARKS.vexKharVeilZ - 1.5) {
          this.tasPhase = 'VEXKHAR_FIGHT';
        } else {
          const ep = LEVEL1_LANDMARKS.vexKharEntryPos;
          goalPos = new THREE.Vector3(ep.x, ep.y + 0.6, LEVEL1_LANDMARKS.vexKharVeilZ + 3.0);
          this._lastActionText = 'BFS -> ABYSSAL CATHEDRAL VEIL';
          if (boss.veilLocked && Math.abs(physics.position.z - LEVEL1_LANDMARKS.vexKharVeilZ) < 6.5) {
            actions.interact = true;
          }
        }
      }

      if (this.tasPhase === 'VEXKHAR_FIGHT') {
        stageLabel = 'LEVEL 1 · BOSS VEX-KHAR';
        if (!boss?.alive) {
          this.recordSplit('vex_khar');
          this.tasPhase = l2GateOpen ? 'TO_KHORVEXIS' : 'L2_PYLON_PUZZLE';
        } else {
          targetEnemy = boss;
          goalPos = boss.position;
          this._lastActionText = boss.state === 'STAGGERED' ? 'CRITICAL PUNISH!' : 'VEX-KHAR SPEED DUEL';
        }
      }

      if (this.tasPhase === 'L2_PYLON_PUZZLE') {
        stageLabel = 'LEVEL 2 · TWIN-FAULT PYLONS';
        if (l2GateOpen) {
          this.recordSplit('chasm');
          this.tasPhase = 'TO_KHORVEXIS';
        } else if (!l2WestPylonDone) {
          const wp = new THREE.Vector3(...l2WestPylonDef.pos);
          goalPos = wp;
          this._lastActionText = 'BFS -> ACTIVATE WEST PYLON (1/2)';
          if (physics.position.distanceTo(wp) < 5.6) actions.interact = true;
        } else if (!l2EastPylonDone) {
          const ep = new THREE.Vector3(...l2EastPylonDef.pos);
          goalPos = ep;
          this._lastActionText = 'BFS -> ACTIVATE EAST PYLON (2/2)';
          if (physics.position.distanceTo(ep) < 5.6) actions.interact = true;
        }
      }

      if (this.tasPhase === 'TO_KHORVEXIS') {
        stageLabel = 'LEVEL 2 · FRACTURE CHASM';
        if (!khorVexis?.alive) {
          this.recordSplit('victory');
          this.tasFinished = true;
          this.tasPhase = 'DONE';
          this._lastActionText = 'FULL SLICE TAS COMPLETE · GG!';
        } else if (khorVexis.engaged || physics.position.z < LEVEL2_TOPOLOGY.khorVexisVeilZ - 1.5) {
          this.tasPhase = 'KHORVEXIS_FIGHT';
        } else {
          const blocker = zone2Enemies.find(
            (e) => e.alive && e.position.distanceTo(physics.position) < 15.0
          );
          if (blocker) {
            targetEnemy = blocker;
            goalPos = blocker.position;
            this._lastActionText = `CLEARING ${blocker.name.toUpperCase()}`;
          } else {
            goalPos = new THREE.Vector3(0, -18.5, LEVEL2_TOPOLOGY.khorVexisVeilZ + 3.2);
            this._lastActionText = 'BFS -> ARBITRAL SANCTUM VEIL';
            if (khorVexis.veilLocked && Math.abs(physics.position.z - LEVEL2_TOPOLOGY.khorVexisVeilZ) < 6.5) {
              actions.interact = true;
            }
          }
        }
      }

      if (this.tasPhase === 'KHORVEXIS_FIGHT') {
        stageLabel = 'LEVEL 2 · BOSS KHOR-VEXIS';
        if (!khorVexis?.alive) {
          this.recordSplit('victory');
          this.tasFinished = true;
          this.tasPhase = 'DONE';
          this._lastActionText = 'FULL SLICE TAS COMPLETE · GG!';
        } else {
          targetEnemy = khorVexis;
          goalPos = khorVexis.position;
          this._lastActionText =
            khorVexis.state === 'STAGGERED'
              ? 'ARBITER STAGGER PUNISH!'
              : `KHOR-VEXIS PHASE ${khorVexis.phase || 1}`;
        }
      }
    } else {
      // BOT: AUTONOMOUS BFS DUNGEON-CRAWLER AI DEMO (Solves Level 1 Key Gate + Level 2 Twin-Pylon Gate!)
      const livingL1 = enemies.filter((e) => e.alive);
      const livingL2 = zone2Enemies.filter((e) => e.alive);
      const nearbyHostile = allEnemies
        .filter((e) => e.alive && e.position.distanceTo(physics.position) < 16.5)
        .sort(
          (a, b) =>
            a.position.distanceToSquared(physics.position) -
            b.position.distanceToSquared(physics.position)
        )[0];

      if (boss?.alive) {
        if (boss.engaged) {
          stageLabel = 'LEVEL 1 · BOSS VEX-KHAR';
          targetEnemy = boss;
          goalPos = boss.position;
          this._lastActionText = `DUELING VEX-KHAR (PHASE ${boss.phase || 1})`;
        } else if (nearbyHostile) {
          targetEnemy = nearbyHostile;
          goalPos = nearbyHostile.position;
          this._lastActionText = `DUELING ${nearbyHostile.name.toUpperCase()}`;
        } else if (!l1GateOpen) {
          stageLabel = 'LEVEL 1 · KEYSTONE PUZZLE';
          if (!l1HasKey) {
            goalPos = new THREE.Vector3(...l1KeyDef.pos);
            this._lastActionText = 'BFS -> FETCH HARMONIC KEYSTONE';
          } else {
            const gPos = new THREE.Vector3(...l1GateDef.pos);
            goalPos = new THREE.Vector3(gPos.x - 1.5, gPos.y, gPos.z + 3.0);
            this._lastActionText = 'BFS -> UNSEAL HARMONIC PIEZO GATE';
            if (physics.position.distanceTo(gPos) < l1GateDef.radius + 2.4) {
              actions.interact = true;
            }
          }
        } else {
          const reachableL1 = livingL1.filter(isEnemyReachable);
          if (reachableL1.length > 0) {
            targetEnemy = reachableL1.sort(
              (a, b) =>
                a.position.distanceToSquared(physics.position) -
                b.position.distanceToSquared(physics.position)
            )[0];
            goalPos = targetEnemy.position;
            stageLabel = 'LEVEL 1 · THERMAL CAVERNS';
            this._lastActionText = `BFS -> DUEL ${targetEnemy.name.toUpperCase()}`;
          } else {
            stageLabel = 'LEVEL 1 · ABYSSAL CATHEDRAL';
            targetEnemy = boss;
            goalPos = new THREE.Vector3(0, 0.6, LEVEL1_LANDMARKS.vexKharVeilZ + 3.0);
            this._lastActionText = 'BFS -> BREACH CATHEDRAL VEIL';
            if (boss.veilLocked && Math.abs(physics.position.z - LEVEL1_LANDMARKS.vexKharVeilZ) < 6.5) {
              actions.interact = true;
            }
          }
        }
      } else if (khorVexis?.alive) {
        if (khorVexis.engaged) {
          stageLabel = 'LEVEL 2 · BOSS KHOR-VEXIS';
          targetEnemy = khorVexis;
          goalPos = khorVexis.position;
          this._lastActionText = `DUELING KHOR-VEXIS (PHASE ${khorVexis.phase || 1})`;
        } else if (nearbyHostile) {
          stageLabel = 'LEVEL 2 · FRACTURE CHASM';
          targetEnemy = nearbyHostile;
          goalPos = nearbyHostile.position;
          this._lastActionText = `DUELING ${nearbyHostile.name.toUpperCase()}`;
        } else if (!l2GateOpen) {
          stageLabel = 'LEVEL 2 · TWIN-FAULT PUZZLE';
          if (!l2WestPylonDone) {
            const wp = new THREE.Vector3(...l2WestPylonDef.pos);
            goalPos = wp;
            this._lastActionText = 'BFS -> ACTIVATE WEST PYLON (1/2)';
            if (physics.position.distanceTo(wp) < 5.6) actions.interact = true;
          } else if (!l2EastPylonDone) {
            const ep = new THREE.Vector3(...l2EastPylonDef.pos);
            goalPos = ep;
            this._lastActionText = 'BFS -> ACTIVATE EAST PYLON (2/2)';
            if (physics.position.distanceTo(ep) < 5.6) actions.interact = true;
          }
        } else {
          const reachableL2 = livingL2.filter(isEnemyReachable);
          if (reachableL2.length > 0) {
            targetEnemy = reachableL2.sort(
              (a, b) =>
                a.position.distanceToSquared(physics.position) -
                b.position.distanceToSquared(physics.position)
            )[0];
            goalPos = targetEnemy.position;
            stageLabel = 'LEVEL 2 · ABYSSAL LABYRINTH';
            this._lastActionText = `BFS -> DUEL ${targetEnemy.name.toUpperCase()}`;
          } else {
            stageLabel = 'LEVEL 2 · ARBITRAL SANCTUM';
            targetEnemy = khorVexis;
            goalPos = new THREE.Vector3(0, -18.5, LEVEL2_TOPOLOGY.khorVexisVeilZ + 3.2);
            this._lastActionText = 'BFS -> BREACH ARBITRAL VEIL';
            if (khorVexis.veilLocked && Math.abs(physics.position.z - LEVEL2_TOPOLOGY.khorVexisVeilZ) < 6.5) {
              actions.interact = true;
            }
          }
        }
      } else {
        stageLabel = 'VERTICAL SLICE COMPLETE';
        const s = LEVEL2_TOPOLOGY.arbitralSanctum;
        goalPos = new THREE.Vector3(
          s.x + Math.cos(this.tasElapsed * 0.4) * 7,
          s.y + 1.5,
          s.z + Math.sin(this.tasElapsed * 0.4) * 7
        );
        this._lastActionText = 'BOTH SOVEREIGNS VANQUISHED · GG!';
      }
    }

    // Route smoothly through real 3D BFS dungeon cave tunnel curves!
    const routeStep = this._routeThroughDungeonGraph(physics.position, goalPos, dungeonState);
    const steeredPos = routeStep.pos;
    const steeringToWaypoint = Boolean(routeStep.waypointMode);
    const activeDuelTarget = steeringToWaypoint ? null : targetEnemy;

    // ------------------------------------------------------------------
    // 2. Threat Awareness (Frame-Perfect Parry / Dodge / Trap Evade / Flask Healing!)
    // ------------------------------------------------------------------
    let utilityAction = activeDuelTarget ? 'ENGAGE' : routeStep.hops > 0 ? `BFS (${routeStep.hops} PTS)` : 'NAVIGATE';

    if (
      player.integrity < player.maxIntegrity * 0.5 &&
      player.flasks > 0 &&
      player.flaskCooldown <= 0
    ) {
      actions.heal = true;
      utilityAction = 'MEND FLASK';
      this._lastActionText = 'PIEZO-MEND FLASK!';
    }

    const incomingThreat =
      this._detectImminentThreat(physics.position, allEnemies, boss, khorVexis) ||
      this._detectImminentTrap(physics.position, elapsedTime);
    const isTas = this.mode === 'tas';

    if (incomingThreat) {
      if (incomingThreat.parryable && player.parryCooldown <= 0 && player.charge >= 14) {
        actions.parry = true;
        utilityAction = `PARRY (${incomingThreat.kind.toUpperCase()})`;
        this._lastActionText = isTas ? 'TAS FRAME-PERFECT PARRY!' : 'RESONANT PARRY!';
      } else if (
        incomingThreat.kind !== 'lance' &&
        physics.dashCooldown <= 0 &&
        player.charge >= 22
      ) {
        actions.dodge = true;
        utilityAction = `I-FRAME DODGE (${incomingThreat.kind.toUpperCase()})`;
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

    if (steeredPos) {
      const toT = steeredPos.clone().sub(physics.position);
      const horizDist = Math.hypot(toT.x, toT.z);
      const totalDist = toT.length();

      const desiredYaw = Math.atan2(-toT.x, -toT.z);
      let yawErr = desiredYaw - cameraYaw;
      while (yawErr > Math.PI) yawErr -= Math.PI * 2;
      while (yawErr < -Math.PI) yawErr += Math.PI * 2;
      lookX = -THREE.MathUtils.clamp(yawErr * 6.8 * dt, -0.24, 0.24);

      const desiredDist = activeDuelTarget
        ? (activeDuelTarget.hitRadius || 1.6) +
          (activeDuelTarget.state === 'STAGGERED' ? 1.4 : 2.35)
        : 0.4;

      // Project world-space move vector onto camera forward/right basis so sharp 90° cave turns
      // NEVER cause circular drifting while cameraYaw catches up!
      const camFwdX = -Math.sin(cameraYaw);
      const camFwdZ = -Math.cos(cameraYaw);
      const camRightX = Math.cos(cameraYaw);
      const camRightZ = -Math.sin(cameraYaw);

      if (horizDist > 0.05) {
        const dirX = toT.x / horizDist;
        const dirZ = toT.z / horizDist;
        if (!activeDuelTarget || horizDist > desiredDist + 0.5) {
          forward = THREE.MathUtils.clamp(dirX * camFwdX + dirZ * camFwdZ, -1, 1);
          right = THREE.MathUtils.clamp(dirX * camRightX + dirZ * camRightZ, -1, 1);
        } else if (horizDist < desiredDist - 1.0) {
          forward = THREE.MathUtils.clamp(-(dirX * camFwdX + dirZ * camFwdZ) * 0.65, -1, 1);
          right = THREE.MathUtils.clamp(-(dirX * camRightX + dirZ * camRightZ) * 0.65, -1, 1);
        }
      }

      if (activeDuelTarget && horizDist < 12) {
        right = THREE.MathUtils.clamp(
          right + this._strafeSign * (activeDuelTarget.state === 'STAGGERED' ? 0.15 : 0.72),
          -1,
          1
        );
      }

      // Vertical trim matching target elevation (or climbing above beams/shockwaves!)
      let targetY = steeredPos.y;
      if (
        incomingThreat?.kind === 'shockwave' ||
        incomingThreat?.kind === 'lance' ||
        incomingThreat?.kind === 'beam'
      ) {
        targetY = steeredPos.y + 4.1;
      } else if (incomingThreat?.kind === 'vortex' || incomingThreat?.kind === 'seismic') {
        targetY = steeredPos.y + 4.5;
        forward = -1.0;
      }
      const dy = targetY - physics.position.y;
      if (Math.abs(dy) > 0.35) {
        vertical = THREE.MathUtils.clamp(dy * 0.78, -1, 1);
      }

      // Auto Lock-On when engaging a hostile
      if (activeDuelTarget && combat.lockedTarget !== activeDuelTarget && totalDist < 24) {
        actions.lockOn = true;
      }

      // Cavitation Dash-Chain while traveling long corridor stretches
      if (
        !activeDuelTarget &&
        totalDist > 7.5 &&
        physics.dashCooldown <= 0 &&
        player.charge >= 40
      ) {
        actions.dodge = true;
        utilityAction = 'DASH-CHAIN TRANSIT';
      }

      // Combat Offense Execution
      if (activeDuelTarget && !actions.parry) {
        const strikeRange = (activeDuelTarget.hitRadius || 1.6) + 3.6;
        if (totalDist <= strikeRange && player.attackTimer <= 0.05) {
          if (portal?.hasDrosteMomentum() && player.charge >= 26) {
            actions.heavyAttack = true;
            utilityAction = 'DROSTE PLUNGE SLAM';
          } else if (activeDuelTarget.state === 'STAGGERED' && player.charge >= 32) {
            actions.heavyAttack = true;
            utilityAction = 'HEAVY STAGGER PUNISH';
          } else if (player.charge >= 18) {
            actions.lightAttack = true;
            utilityAction = '3-HIT PIEZO COMBO';
          }
        } else if (
          totalDist > strikeRange + 1.5 &&
          totalDist < 16 &&
          physics.dashCooldown <= 0 &&
          player.charge >= 52
        ) {
          actions.dodge = true;
          utilityAction = 'GAP-CLOSE DASH';
        }
      }
    }

    // Populate structured AI decision reasoning snapshot (for Opt-In AI/Telemetry Showcase)
    const totalSliceSpan = 25.5 - LEVEL2_TOPOLOGY.arbitralSanctum.z;
    const progressPct = Math.max(
      0,
      Math.min(100, Math.round(((25.5 - physics.position.z) / totalSliceSpan) * 100))
    );
    this.lastDecision = {
      stage: stageLabel,
      goal: this._lastActionText,
      targetName: activeDuelTarget?.name || (steeringToWaypoint ? 'Corridor Waypoint' : 'None'),
      targetDist: goalPos ? Math.round(goalPos.distanceTo(physics.position)) : 0,
      threatKind: incomingThreat ? `${incomingThreat.kind} (${incomingThreat.parryable ? 'PARRY' : 'EVADE'})` : 'Clear',
      utilityAction,
      progressPct,
    };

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

  _detectImminentThreat(playerPos, enemies, boss, khorVexis) {
    // 1. Vex-Khar (Level 1 Boss)
    if (boss?.alive && boss.engaged) {
      for (const o of boss.orbs || []) {
        if (!o.reflected && o.mesh.position.distanceTo(playerPos) < 3.0) {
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

    // 2. Khor-Vexis (Level 2 Final Boss)
    if (khorVexis?.alive && khorVexis.engaged) {
      for (const s of khorVexis.spears || []) {
        if (!s.reflected && s.mesh.position.distanceTo(playerPos) < 3.4) {
          return { kind: 'arbiter-spear', parryable: true };
        }
      }
      const kDist = khorVexis.position.distanceTo(playerPos);
      if (khorVexis.state === 'CLEAVE' && kDist < 5.8) {
        return { kind: 'cleave', parryable: true };
      }
      if (khorVexis.state === 'JUDGEMENT' && kDist < 19.0) {
        return { kind: 'beam', parryable: false };
      }
      if (khorVexis.state === 'NOVA' && kDist < 13.5) {
        return { kind: 'shockwave', parryable: true };
      }
    }

    // 3. Level 1 & Level 2 Standard Hostiles
    for (const e of enemies) {
      if (!e?.alive) continue;
      const dist = e.position.distanceTo(playerPos);
      if (dist > 28) continue;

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
          if (!p.reflected && p.mesh.position.distanceTo(playerPos) < 2.95) {
            return { kind: 'orb', parryable: true };
          }
        }
      }
      if (e.name === 'Magma Geode' && e.state === 'ERUPT' && dist < 6.4) {
        return { kind: 'erupt', parryable: false };
      }
      // Level 2 hostiles
      if (e.archetype === 'reaper' && e.state === 'ATTACK' && dist < 3.8) {
        return { kind: 'scythe', parryable: true };
      }
      if (e.archetype === 'lance' && Array.isArray(e.projectiles)) {
        for (const p of e.projectiles) {
          if (!p.reflected && p.mesh.position.distanceTo(playerPos) < 3.3) {
            return { kind: 'void-lance', parryable: true };
          }
        }
      }
      if (e.archetype === 'juggernaut' && (e.state === 'ATTACK' || (e.state === 'TELEGRAPH' && e.stateTimer < 0.28)) && dist < 8.6) {
        return { kind: 'seismic', parryable: false };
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
      decision: this.lastDecision,
    };
  }
}
