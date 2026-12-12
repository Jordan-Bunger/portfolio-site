/**
 * Tri-Biome Locomotion & Collision Physics (extends FluidPhysics seamlessly)
 *
 * Bridges all three continuous vertical biomes in one unified physics solver:
 *  - FLUID (y < WATER_SURFACE_Y): viscous 3D swim, quadratic hydrodynamic drag, hydro-currents, cavitation dodge
 *  - LAND  (grounded on Atoll terrain / Sky platforms): responsive sprint, variable jump, coyote time, dash, slope clamping
 *  - AIR   (airborne above WATER_SURFACE_Y): chitin thermal-glide (pitch-for-speed), thermal updraft lift,
 *          and true sustained flight boost (unlocked/amplified by Air Evolution + Propulsion gear)
 *
 * Signature Phase-Boundary Mechanics:
 *  - Surface Breach (Fluid -> Air): breaching y = WATER_SURFACE_Y upward launches into an aerial arc
 *  - Meteor Dive-Slam (Air -> Fluid / Land): plunging at terminal speed triggers an AoE shockwave or cavitation burst
 */

import * as THREE from 'three';
import { LEVEL1_LANDMARKS, LEVEL2_TOPOLOGY } from '../data/levelTopology.js';
import {
  LEVEL1_DUNGEON_GRAPH,
  LEVEL2_DUNGEON_GRAPH,
  clampPointToDungeon,
  findNearestChamber,
  resolveDungeonBarriers,
} from '../data/dungeonGraph.js';
import {
  SANCTUARY_TUNNEL,
  WATER_SURFACE_Y,
  WORLD_BOUNDS,
  WORLD_CEILING_Y,
  WORLD_FLOOR_Y,
  ZONE2_GATE_Z,
  classifyBiome,
  getZoneFloorY,
  isInSanctuarySafeZone,
  sampleAtollGroundY,
  sampleEnvironmentForce,
  sampleSkyPlatformSupport,
} from './AtollWorldMath.js';

export class FluidPhysics {
  constructor() {
    this.position = new THREE.Vector3(0, -1.6, 25.5);
    this.velocity = new THREE.Vector3();
    this.facingYaw = 0;

    // Fluid baseline parameters (preserved for exact TAS / Underfluid feel)
    this.thrustAccel = 26.0;
    this.verticalThrust = 19.0;
    this.linearDrag = 2.45;
    this.quadDrag = 0.085;
    this.maxSpeed = 12.5;

    // Land & Air locomotion tuning
    this.landAccel = 38.0;
    this.landMaxSpeed = 14.5;
    this.landFriction = 7.4;
    this.gravity = 24.5;
    this.jumpSpeed = 13.2;
    this.airAccel = 21.0;
    this.airMaxSpeed = 19.5;
    this.glideSinkSpeed = 3.1;

    this.dashSpeed = 24.5;
    this.dashTimer = 0;
    this.iframeTimer = 0;
    this.iframeScale = 1.0;
    this.dashCooldown = 0;

    // Tri-biome state & phase-boundary telemetry
    this.currentBiome = 'fluid'; // 'fluid' | 'land' | 'air'
    this.previousBiome = 'fluid';
    this.grounded = false;
    this.gliding = false;
    this.coyoteTimer = 0;
    this.airJumpsLeft = 1;
    this.breachTimer = 0;
    this.diveCharge = 0; // accumulates during fast aerial descent for Meteor Dive-Slam
    this.triBiomeEnabled = true; // set false in Nexus pocket realm
    this.allowSurfaceBreach = true; // set false when Act III (Land/Air) is gated out of Levels 1–2
    this.isNexusMode = false;

    // Dynamic modifiers populated by RPG Gear + Hybrid Evolution
    this.biomeMods = {
      swimSpeedMult: 1.0,
      landSpeedMult: 1.0,
      jumpMult: 1.0,
      glideEfficiency: 1.0,
      trueFlightUnlocked: false,
      flightThrust: 22.0,
      currentResistance: 0.0,
      heavyWeightSink: 0.0,
      airMaxJumps: 1,
    };

    this.floorY = WORLD_FLOOR_Y;
    this.ceilingY = WORLD_CEILING_Y;
    this.minX = WORLD_BOUNDS.minX;
    this.maxX = WORLD_BOUNDS.maxX;
    this.minZ = WORLD_BOUNDS.minZ;
    this.maxZ = WORLD_BOUNDS.maxZ;
    this.bossArenaLocked = false;
    this.vexKharVeilSolid = true; // Blocks swimming through opaque Cathedral Resonance Veil until traversed
    this.bossArenaCenter = new THREE.Vector3(
      LEVEL1_LANDMARKS.vexKharArenaCenter.x,
      LEVEL1_LANDMARKS.vexKharArenaCenter.y,
      LEVEL1_LANDMARKS.vexKharArenaCenter.z
    );
    this.bossArenaRadius = LEVEL1_LANDMARKS.vexKharArenaCenter.radius - 0.8;
    this.zone2Unlocked = false;
    this.zone2BossLocked = false;
    this.khorVexisVeilSolid = true; // Blocks swimming through opaque Arbitral Sanctum Resonance Veil until traversed
    this.zone2BossCenter = new THREE.Vector3(
      LEVEL2_TOPOLOGY.arbitralSanctum.x,
      LEVEL2_TOPOLOGY.arbitralSanctum.y,
      LEVEL2_TOPOLOGY.arbitralSanctum.z
    );
    this.zone2BossRadius = LEVEL2_TOPOLOGY.arbitralSanctum.radius - 0.5;

    this._tmpFwd = new THREE.Vector3();
    this._tmpRight = new THREE.Vector3();
    this._tmpWish = new THREE.Vector3();
  }

  applyBiomeMods(mods = {}) {
    this.biomeMods = {
      ...this.biomeMods,
      ...mods,
    };
  }

  isInvulnerable() {
    return this.iframeTimer > 0;
  }

  triggerDash(dirVec) {
    if (this.dashCooldown > 0) return false;
    const dir = dirVec.clone();
    if (dir.lengthSq() < 0.001) {
      dir.set(-Math.sin(this.facingYaw), 0, -Math.cos(this.facingYaw));
    }
    dir.normalize();
    const biomeBoost = this.currentBiome === 'air' ? 1.16 : this.currentBiome === 'land' ? 1.05 : 1.0;
    this.velocity.copy(dir).multiplyScalar(this.dashSpeed * biomeBoost);
    if (this.currentBiome === 'land' && this.grounded && dir.y < 0.05) {
      this.velocity.y = Math.max(this.velocity.y, 1.8);
    }
    this.dashTimer = 0.22;
    this.iframeTimer = 0.34 * (this.iframeScale || 1.0);
    this.dashCooldown = 0.42;
    return true;
  }

  step(
    dt,
    {
      input,
      cameraYaw,
      colliders = [],
      updrafts = [],
      elapsedTime = 0,
      dungeonState = null,
      onBiomeTransition = null,
      onDiveSlamImpact = null,
    } = {}
  ) {
    this.dashTimer = Math.max(0, this.dashTimer - dt);
    this.iframeTimer = Math.max(0, this.iframeTimer - dt);
    this.dashCooldown = Math.max(0, this.dashCooldown - dt);
    this.breachTimer = Math.max(0, this.breachTimer - dt);

    // Camera-relative horizontal basis
    this._tmpFwd.set(-Math.sin(cameraYaw), 0, -Math.cos(cameraYaw));
    this._tmpRight.set(Math.cos(cameraYaw), 0, -Math.sin(cameraYaw));

    this._tmpWish.set(0, 0, 0);
    this._tmpWish.addScaledVector(this._tmpFwd, input.forward);
    this._tmpWish.addScaledVector(this._tmpRight, input.right);
    if (this._tmpWish.lengthSq() > 1) this._tmpWish.normalize();

    const prevY = this.position.y;
    const prevBiome = this.currentBiome;
    const prevVelY = this.velocity.y;
    const mods = this.biomeMods;

    // Sample shared terrain + sky-platform support ONLY when Act III (Land/Air) is enabled outside Nexus!
    const useAtollTerrain = this.triBiomeEnabled && this.allowSurfaceBreach && !this.isNexusMode;
    const terrainY = useAtollTerrain
      ? sampleAtollGroundY(this.position.x, this.position.z)
      : this.floorY;
    const skySupport = useAtollTerrain
      ? sampleSkyPlatformSupport(this.position.x, this.position.y, this.position.z)
      : null;

    const supportY = skySupport ? Math.max(terrainY, skySupport.topY) : terrainY;
    const standingHeight = supportY + 0.92;
    const inFluid =
      !this.triBiomeEnabled ||
      !this.allowSurfaceBreach ||
      this.isNexusMode ||
      this.position.y < WATER_SURFACE_Y;

    if (inFluid) {
      this.grounded = false;
      this.gliding = false;
      this.airJumpsLeft = mods.airMaxJumps || 1;
      this._stepFluid(dt, input, updrafts, elapsedTime, mods);
    } else if (this.grounded || (this.position.y <= standingHeight + 0.25 && this.velocity.y <= 0.5 && supportY >= WATER_SURFACE_Y - 0.5)) {
      this._stepLand(dt, input, updrafts, standingHeight, mods);
    } else {
      this._stepAir(dt, input, updrafts, elapsedTime, mods);
    }

    // Integrate position
    this.position.addScaledVector(this.velocity, dt);

    // Resolve Atoll terrain & Sky Platform ground landing (skip outer island push-up inside hollow Sanctuary Tunnel or deep Zone 2!)
    if (this.triBiomeEnabled && !this.isNexusMode) {
      const inSafeTunnel = isInSanctuarySafeZone(this.position.x, this.position.y, this.position.z);
      const inZone2 = this.position.z < ZONE2_GATE_Z;
      if (inZone2) {
        this.grounded = false;
        this.gliding = false;
        let z2Floor = getZoneFloorY(this.position.z);
        if (dungeonState?.level2Graph) {
          const ch2 = findNearestChamber(this.position.x, this.position.y, this.position.z, dungeonState.level2Graph);
          if (ch2 && typeof ch2.floorY === 'number') {
            z2Floor = Math.min(z2Floor, ch2.floorY);
          }
        }
        if (this.position.y < z2Floor + 0.9) {
          this.position.y = z2Floor + 0.9;
          if (this.velocity.y < 0) this.velocity.y *= -0.15;
        }
        // Keep Zone 2 deeply submerged beneath the abyssal chasm ceiling
        if (this.position.y > 4.5) {
          this.position.y = 4.5;
          if (this.velocity.y > 0) this.velocity.y = 0;
        }
      } else if (inSafeTunnel) {
        this.grounded = false;
        this.gliding = false;
        const wallX = SANCTUARY_TUNNEL.halfWidth - 0.55;
        if (this.position.x < -wallX) {
          this.position.x = -wallX;
          if (this.velocity.x < 0) this.velocity.x = 0;
        } else if (this.position.x > wallX) {
          this.position.x = wallX;
          if (this.velocity.x > 0) this.velocity.x = 0;
        }
        if (this.position.y < SANCTUARY_TUNNEL.minY + 0.6) {
          this.position.y = SANCTUARY_TUNNEL.minY + 0.6;
          if (this.velocity.y < 0) this.velocity.y = 0;
        } else if (this.position.y > SANCTUARY_TUNNEL.maxY - 0.5) {
          this.position.y = SANCTUARY_TUNNEL.maxY - 0.5;
          if (this.velocity.y > 0) this.velocity.y = 0;
        }
        if (this.position.z > SANCTUARY_TUNNEL.maxZ - 0.8) {
          this.position.z = SANCTUARY_TUNNEL.maxZ - 0.8;
          if (this.velocity.z > 0) this.velocity.z = 0;
        }
      } else if (useAtollTerrain) {
        const nextTerrainY = sampleAtollGroundY(this.position.x, this.position.z);
        const nextSky = sampleSkyPlatformSupport(this.position.x, this.position.y, this.position.z);
        const nextSupportY = nextSky ? Math.max(nextTerrainY, nextSky.topY) : nextTerrainY;
        const nextStandY = nextSupportY + 0.92;

        if (this.position.y <= nextStandY) {
          if (nextSupportY >= WATER_SURFACE_Y - 0.6) {
            // Landed on Atoll land or Sky Platform
            const impactSpeed = Math.max(0, -prevVelY);
            this.position.y = nextStandY;
            if (this.velocity.y < 0) this.velocity.y = 0;
            this.grounded = true;
            this.gliding = false;
            this.coyoteTimer = 0.14;
            this.airJumpsLeft = mods.airMaxJumps || 1;

            if (this.diveCharge > 0.35 && impactSpeed > 13.5) {
              onDiveSlamImpact?.({
                biome: 'land',
                position: this.position.clone(),
                intensity: Math.min(1.6, this.diveCharge + impactSpeed * 0.03),
              });
            }
            this.diveCharge = 0;
          } else {
            // Underwater seabed slope push-up
            this.position.y = nextStandY;
            if (this.velocity.y < 0) this.velocity.y *= -0.15;
            this.grounded = false;
          }
        } else if (this.position.y > nextStandY + 0.35) {
          this.grounded = false;
        }
      } else {
        // Underfluid Cave Dungeon mode (Act III gated): seabed & tunnel walls resolved cleanly by dungeonGraph!
        this.grounded = false;
        this.gliding = false;
      }

      // Phase-Boundary: Fluid Surface Breach (Fluid -> Air/Land) — gated off when Act III is disabled
      if (!this.allowSurfaceBreach) {
        const thermoclineCeiling = WATER_SURFACE_Y - 1.4;
        if (this.position.y > thermoclineCeiling) {
          this.position.y = thermoclineCeiling;
          if (this.velocity.y > 0) this.velocity.y = 0;
        }
        this.grounded = false;
        this.gliding = false;
      } else if (prevY < WATER_SURFACE_Y && this.position.y >= WATER_SURFACE_Y) {
        if (this.velocity.y > 4.2 || input.vertical > 0.35 || this.dashTimer > 0) {
          // Dramatic breach launch!
          this.velocity.y = Math.max(this.velocity.y * 1.28, 12.2 * (mods.jumpMult || 1.0));
          this.breachTimer = 0.65;
          this.gliding = true;
          this.airJumpsLeft = mods.airMaxJumps || 1;
        }
      }

      // Phase-Boundary: High-Velocity Dive into Fluid (Air -> Fluid)
      if (prevY >= WATER_SURFACE_Y && this.position.y < WATER_SURFACE_Y) {
        const plungeSpeed = Math.max(0, -prevVelY);
        if (plungeSpeed > 11.5 || this.diveCharge > 0.3) {
          this.velocity.y = Math.min(this.velocity.y * 0.72, -9.0);
          onDiveSlamImpact?.({
            biome: 'fluid',
            position: new THREE.Vector3(this.position.x, WATER_SURFACE_Y, this.position.z),
            intensity: Math.min(1.5, 0.45 + plungeSpeed * 0.045),
          });
        }
        this.diveCharge = 0;
        this.gliding = false;
      }
    }

    // Smooth yaw orientation toward horizontal velocity
    const horizSq = this.velocity.x * this.velocity.x + this.velocity.z * this.velocity.z;
    if (horizSq > 0.25) {
      const targetYaw = Math.atan2(-this.velocity.x, -this.velocity.z);
      let diff = targetYaw - this.facingYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.facingYaw += diff * Math.min(1, dt * 8.5);
    }

    // Clamp to global world floor/ceiling (respecting deep sunken Level 1 & Level 2 vaults!)
    let dynamicFloor = this.isNexusMode ? this.floorY : getZoneFloorY(this.position.z);
    if (!this.isNexusMode && dungeonState?.level1Graph && this.position.z > ZONE2_GATE_Z && this.position.z < 14.5) {
      const ch = findNearestChamber(this.position.x, this.position.y, this.position.z, dungeonState.level1Graph);
      if (ch && typeof ch.floorY === 'number') {
        dynamicFloor = Math.min(dynamicFloor, ch.floorY + 0.6);
      }
    } else if (!this.isNexusMode && dungeonState?.level2Graph && this.position.z <= ZONE2_GATE_Z) {
      const ch2 = findNearestChamber(this.position.x, this.position.y, this.position.z, dungeonState.level2Graph);
      if (ch2 && typeof ch2.floorY === 'number') {
        dynamicFloor = Math.min(dynamicFloor, ch2.floorY + 0.6);
      }
    }
    if (this.position.y < dynamicFloor) {
      this.position.y = dynamicFloor;
      if (this.velocity.y < 0) this.velocity.y *= -0.15;
    } else if (this.position.y > this.ceilingY) {
      this.position.y = this.ceilingY;
      if (this.velocity.y > 0) this.velocity.y *= -0.15;
    }

    // Level 1 & Level 2 3D Cave Dungeon Graph Containment + Locked Gate / Secret Wall Barriers!
    const activeCaveGraph =
      !this.isNexusMode && !this.bossArenaLocked && !this.zone2BossLocked
        ? this.position.z > ZONE2_GATE_Z + 1.5 && this.position.z < 14.5
          ? dungeonState?.level1Graph || null
          : this.position.z < ZONE2_GATE_Z - 1.5
          ? dungeonState?.level2Graph || null
          : null
        : null;

    if (activeCaveGraph) {
      resolveDungeonBarriers(this.position, this.velocity, activeCaveGraph, {
        unlockedGates: dungeonState.unlockedGates || [],
        brokenSecrets: dungeonState.brokenSecrets || [],
        playerRadius: 1.2,
      });
      const clamped = clampPointToDungeon(this.position, activeCaveGraph, {
        margin: 1.25,
        maxSkylightY: activeCaveGraph.zone === 2 ? 4.5 : WATER_SURFACE_Y - 1.5,
        unlockedGates: dungeonState.unlockedGates || [],
        brokenSecrets: dungeonState.brokenSecrets || [],
      });
      if (!clamped.inside) {
        const pushX = clamped.x - this.position.x;
        const pushY = clamped.y - this.position.y;
        const pushZ = clamped.z - this.position.z;
        const pushLen = Math.hypot(pushX, pushY, pushZ);
        this.position.set(clamped.x, clamped.y, clamped.z);
        if (pushLen > 0.001) {
          const nx = pushX / pushLen;
          const ny = pushY / pushLen;
          const nz = pushZ / pushLen;
          const vn = this.velocity.x * nx + this.velocity.y * ny + this.velocity.z * nz;
          if (vn < 0) {
            this.velocity.x -= vn * nx;
            this.velocity.y -= vn * ny;
            this.velocity.z -= vn * nz;
          }
        }
      }
    }

    // Clamp to level bounds (or Abyssal Boss Cathedral / Zone 2 Sanctum when sealed)
    if (this.bossArenaLocked) {
      const dx = this.position.x - this.bossArenaCenter.x;
      const dz = this.position.z - this.bossArenaCenter.z;
      const r = Math.hypot(dx, dz);
      if (r > this.bossArenaRadius) {
        const nx = dx / r;
        const nz = dz / r;
        this.position.x = this.bossArenaCenter.x + nx * this.bossArenaRadius;
        this.position.z = this.bossArenaCenter.z + nz * this.bossArenaRadius;
      }
      // Keep underfluid ceiling in Vex-Khar's cathedral fight
      if (this.position.y > WATER_SURFACE_Y - 0.5) {
        this.position.y = WATER_SURFACE_Y - 0.5;
        if (this.velocity.y > 0) this.velocity.y = 0;
      }
    } else if (this.zone2BossLocked) {
      const dx = this.position.x - this.zone2BossCenter.x;
      const dz = this.position.z - this.zone2BossCenter.z;
      const r = Math.hypot(dx, dz);
      if (r > this.zone2BossRadius) {
        this.position.x = this.zone2BossCenter.x + (dx / r) * this.zone2BossRadius;
        this.position.z = this.zone2BossCenter.z + (dz / r) * this.zone2BossRadius;
      }
    } else {
      const effectiveMinZ = this.zone2Unlocked ? this.minZ : ZONE2_GATE_Z + 1.2;
      this.position.x = THREE.MathUtils.clamp(this.position.x, this.minX, this.maxX);
      this.position.z = THREE.MathUtils.clamp(this.position.z, effectiveMinZ, this.maxZ);

      // Physical opaque Resonance Veil barrier at Abyssal Cathedral until traversed or boss defeated
      const vexStop = LEVEL1_LANDMARKS.vexKharVeilStopZ;
      if (this.vexKharVeilSolid && !this.zone2Unlocked && this.position.z < vexStop && this.position.z > vexStop - 4.6) {
        this.position.z = vexStop;
        if (this.velocity.z < 0) this.velocity.z = 0;
      }
      // Physical opaque Resonance Veil barrier at Arbitral Sanctum until traversed or boss defeated
      const khorStop = LEVEL2_TOPOLOGY.khorVexisVeilStopZ;
      if (this.khorVexisVeilSolid && this.position.z < khorStop && this.position.z > khorStop - 4.8) {
        this.position.z = khorStop;
        if (this.velocity.z < 0) this.velocity.z = 0;
      }
    }

    // Resolve cylinder/platform colliders (basalt columns & elevated sanctuary ledge)
    for (const c of colliders) {
      if (c.type === 'cylinder') {
        if (this.position.y > c.maxY + 0.6 || this.position.y < c.minY - 0.6) continue;
        const dx = this.position.x - c.x;
        const dz = this.position.z - c.z;
        const dist = Math.hypot(dx, dz);
        const minDist = c.radius + 0.85;
        if (dist < minDist && dist > 0.0001) {
          const push = minDist - dist;
          this.position.x += (dx / dist) * push;
          this.position.z += (dz / dist) * push;
        }
      } else if (c.type === 'ledge') {
        const dx = this.position.x - c.x;
        const dz = this.position.z - c.z;
        const dist = Math.hypot(dx, dz);
        if (dist < c.radius + 0.5) {
          if (this.position.y < c.topY + 0.85 && this.position.y > c.topY - 1.2) {
            this.position.y = c.topY + 0.85;
            if (this.velocity.y < 0) this.velocity.y = 0;
          }
        }
      }
    }

    // Update biome classification & fire transition event
    this.previousBiome = prevBiome;
    this.currentBiome =
      this.triBiomeEnabled && !this.isNexusMode
        ? classifyBiome(this.position.x, this.position.y, this.position.z, {
            grounded: this.grounded,
          })
        : 'fluid';

    if (this.currentBiome !== prevBiome) {
      onBiomeTransition?.({
        from: prevBiome,
        to: this.currentBiome,
        position: this.position.clone(),
        velocity: this.velocity.clone(),
      });
    }
  }

  _stepFluid(dt, input, updrafts, elapsedTime, mods) {
    const thrustMult = (this.dashTimer > 0 ? 0.35 : 1.0) * (mods.swimSpeedMult || 1.0);
    this.velocity.x += this._tmpWish.x * this.thrustAccel * thrustMult * dt;
    this.velocity.z += this._tmpWish.z * this.thrustAccel * thrustMult * dt;
    this.velocity.y += input.vertical * this.verticalThrust * thrustMult * dt;

    // Cross-biome weight: heavy land carapace adds gentle downward pull underwater
    if (mods.heavyWeightSink > 0 && input.vertical <= 0) {
      this.velocity.y -= mods.heavyWeightSink * 2.2 * dt;
    }

    // Physical Thermal Vent Updraft Columns
    for (const u of updrafts) {
      if (this.position.y < u.minY || this.position.y > u.maxY) continue;
      const dist = Math.hypot(this.position.x - u.x, this.position.z - u.z);
      if (dist < u.radius) {
        const factor = 1 - dist / u.radius;
        this.velocity.y += u.strength * (0.45 + factor * 0.55) * dt;
      }
    }

    // Shared environmental hydro-currents (dampened by currentResistance evolution)
    const curScale = 1 - Math.min(0.85, mods.currentResistance || 0);
    const envF = sampleEnvironmentForce(this.position.x, this.position.y, this.position.z, elapsedTime);
    this.velocity.x += envF.fx * curScale * dt;
    this.velocity.y += envF.fy * curScale * dt;
    this.velocity.z += envF.fz * curScale * dt;

    // Viscous linear + quadratic hydrodynamic drag
    const speed = this.velocity.length();
    if (speed > 0.0001) {
      const dragFactor = this.linearDrag + this.quadDrag * speed;
      const damp = Math.exp(-dragFactor * dt);
      this.velocity.multiplyScalar(damp);
    }

    const cap = this.dashTimer > 0 ? this.dashSpeed : this.maxSpeed * (mods.swimSpeedMult || 1.0);
    if (this.velocity.length() > cap) {
      this.velocity.setLength(cap);
    }
  }

  _stepLand(dt, input, updrafts, standingHeight, mods) {
    this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    const speedMult = mods.landSpeedMult || 1.0;

    if (this.dashTimer <= 0) {
      this.velocity.x += this._tmpWish.x * this.landAccel * speedMult * dt;
      this.velocity.z += this._tmpWish.z * this.landAccel * speedMult * dt;

      // Ground friction
      const damp = Math.exp(-this.landFriction * dt);
      if (this._tmpWish.lengthSq() < 0.01) {
        this.velocity.x *= damp;
        this.velocity.z *= damp;
      } else {
        const horiz = Math.hypot(this.velocity.x, this.velocity.z);
        const cap = this.landMaxSpeed * speedMult;
        if (horiz > cap) {
          const s = cap / horiz;
          this.velocity.x *= s;
          this.velocity.z *= s;
        }
      }
    }

    // Check land thermal geysers launching player straight into Air!
    for (const u of updrafts) {
      if (this.position.y < u.minY || this.position.y > u.maxY) continue;
      const dist = Math.hypot(this.position.x - u.x, this.position.z - u.z);
      if (dist < u.radius) {
        this.grounded = false;
        this.gliding = true;
        this.velocity.y = Math.max(this.velocity.y + u.strength * dt, 13.5);
        return;
      }
    }

    // Responsive jump (Space / Gamepad A)
    if (input.actions?.jump || (input.vertical > 0.45 && this.coyoteTimer > 0)) {
      this.velocity.y = this.jumpSpeed * (mods.jumpMult || 1.0);
      this.grounded = false;
      this.coyoteTimer = 0;
    } else if (this.position.y > standingHeight + 0.08) {
      this.velocity.y -= this.gravity * dt;
    }
  }

  _stepAir(dt, input, updrafts, elapsedTime, mods) {
    const glideEff = mods.glideEfficiency || 1.0;
    const holdingAscend = input.vertical > 0.25;
    const holdingDive = input.vertical < -0.25;

    // Mid-air flap / double-jump boost on jump press
    if (input.actions?.jump && this.airJumpsLeft > 0) {
      this.airJumpsLeft -= 1;
      this.velocity.y = Math.max(this.velocity.y * 0.4, 0) + 11.2 * (mods.jumpMult || 1.0);
      this.gliding = true;
    }

    // Enter glide automatically when falling while holding ascend or after breach
    if (holdingAscend && this.velocity.y < 1.5) {
      this.gliding = true;
    }
    if (holdingDive) {
      this.gliding = false;
    }

    // Horizontal aerial control
    const airMult = this.gliding ? 1.18 * glideEff : 0.88;
    this.velocity.x += this._tmpWish.x * this.airAccel * airMult * dt;
    this.velocity.z += this._tmpWish.z * this.airAccel * airMult * dt;

    // Thermal updraft columns lift player high into Sky Spires!
    let inUpdraft = false;
    for (const u of updrafts) {
      if (this.position.y < u.minY || this.position.y > u.maxY) continue;
      const dist = Math.hypot(this.position.x - u.x, this.position.z - u.z);
      if (dist < u.radius) {
        inUpdraft = true;
        const factor = 1 - dist / u.radius;
        this.velocity.y += u.strength * (0.65 + factor * 0.6) * dt;
        this.gliding = true;
      }
    }

    // Vertical aerial physics: True Flight Boost vs. Chitin Glide vs. Meteor Dive
    if (!inUpdraft) {
      if (holdingAscend && mods.trueFlightUnlocked) {
        // True sustained flight unlocked by Ion-Draft Pinions / Aero Core!
        this.velocity.y += (mods.flightThrust || 22.0) * dt;
        this.velocity.y = Math.min(this.velocity.y, 13.5);
        this.diveCharge = Math.max(0, this.diveCharge - dt * 2.0);
      } else if (this.gliding && this.velocity.y < 0) {
        // Smooth Chitin Glide: low terminal sink rate + forward momentum carry
        const targetSink = -this.glideSinkSpeed / Math.max(0.7, glideEff);
        this.velocity.y += (targetSink - this.velocity.y) * Math.min(1, dt * 5.2);
        this.diveCharge = Math.max(0, this.diveCharge - dt * 1.5);
      } else {
        const diveAccel = holdingDive ? this.gravity * 1.65 : this.gravity * 0.85;
        this.velocity.y -= diveAccel * dt;
        if (holdingDive || this.velocity.y < -12.0) {
          this.diveCharge = Math.min(1.0, this.diveCharge + dt * 1.15);
        }
      }
    }

    // Sky Jetstream & wind-shear force
    const curScale = 1 - Math.min(0.75, mods.currentResistance || 0);
    const envF = sampleEnvironmentForce(this.position.x, this.position.y, this.position.z, elapsedTime);
    this.velocity.x += envF.fx * curScale * dt;
    this.velocity.z += envF.fz * curScale * dt;

    // Gentle aerodynamic drag
    const drag = Math.exp(-0.62 * dt);
    this.velocity.x *= drag;
    this.velocity.z *= drag;

    const horiz = Math.hypot(this.velocity.x, this.velocity.z);
    const hCap = this.dashTimer > 0 ? this.dashSpeed * 1.15 : this.airMaxSpeed * glideEff;
    if (horiz > hCap) {
      const s = hCap / horiz;
      this.velocity.x *= s;
      this.velocity.z *= s;
    }
    this.velocity.y = THREE.MathUtils.clamp(this.velocity.y, -28.0, 22.0);
  }
}
