/**
 * LevelEnvironment (v2) — Expanded 3-Zone Bio-Tech Underfluid World
 *
 *  - Zone 1: Attunement Shallows (z: +22 .. +4)
 *  - Zone 2: Thermal Canyon, Elevated Sanctuary & Crystal Arches (z: +4 .. -24)
 *  - Zone 3: Abyssal Cathedral Boss Arena (centered at [0, -2, -44], radius 19m)
 *
 * Includes:
 *  - Volumetric Caustic Light Shafts (additive angled god-ray cones)
 *  - Underfluid Bioluminescent Light Sources (drifting jelly-lanterns + spire point lights)
 *  - Physical Thermal Vent Updraft Columns (`updrafts[]` consumed by FluidPhysics)
 *  - Boss Arena Fog Gate that seals smoothly once Vex-Khar awakens
 */

import * as THREE from 'three';
import {
  HIDDEN_RESONANCE_CACHES,
  LEVEL1_LANDMARKS,
  WORLD_RELIC_PICKUPS,
} from '../data/levelTopology.js';
import { LEVEL1_DUNGEON_GRAPH } from '../data/dungeonGraph.js';
import { CaveNetwork3D } from './CaveGeometryBuilder.js';
import {
  createResonanceVeilMaterial,
  createUnderfluidCausticsMaterial,
} from '../shaders/underfluidShaders.js';
import {
  buildCrystalCluster,
  buildStrobingCheckpointBeacon,
  createMineralTrimMaterial,
} from '../entities/ProceduralRigParts.js';

export class LevelEnvironment {
  constructor() {
    this.group = new THREE.Group();
    this.colliders = [];
    this.updrafts = []; // { x, z, radius, minY, maxY, strength }
    this.lanterns = [];
    this.godRays = [];
    this.arenaLights = [];
    this.practiceCrystals = [];
    this.hiddenCaches = [];
    this.worldRelics = [];
    this.sanctuaryBarrierMat = null;
    this.midCheckpointLit = false;
    this.midShortcutUnlocked = false;
    const arena = LEVEL1_LANDMARKS.vexKharArenaCenter;
    this.bossArenaCenter = new THREE.Vector3(arena.x, arena.y, arena.z);
    this.bossArenaRadius = arena.radius;

    this.causticsMat = createUnderfluidCausticsMaterial({
      baseColor: 0x071824,
      causticColor: 0x38e8ff,
      veinColor: 0x2dd4bf,
      veinIntensity: 0.34,
      fogColor: 0x04121d,
      fogDensity: 0.014,
    });

    this._buildFloorsAndCathedral();
    this._buildCaveDungeonNetwork();
    this._buildBasaltColumnsAndArches();
    this._buildMidTrenchCheckpointAndShortcut();
    this._buildElevatedSanctuary();
    this._buildHiddenResonanceCaches();
    this._buildWorldRelicPickups();
    this._buildThermalUpdrafts();
    this._buildVolumetricGodRays();
    this._buildBioluminescentLanterns();
    this._buildSanctuaryEntryTunnel();
    this._buildBossArenaSpireRing();
    this._buildBossFogGate();
  }

  _buildCaveDungeonNetwork() {
    this.caveNetwork = new CaveNetwork3D(LEVEL1_DUNGEON_GRAPH, {
      baseColor: 0x061622,
      causticColor: 0x38e8ff,
      veinColor: 0x2dd4bf,
      fogColor: 0x04121d,
      fogDensity: 0.013,
    });
    this.group.add(this.caveNetwork.group);
  }

  _buildFloorsAndCathedral() {
    // 1. Elevated Kelp Fork Weaver Shelf (x: 38.5, y: 1.0, z: -74.0)
    const weaverShelf = new THREE.Mesh(
      new THREE.CylinderGeometry(5.0, 4.0, 1.4, 10),
      this.causticsMat
    );
    weaverShelf.position.set(38.5, 0.8, -74.0);
    this.group.add(weaverShelf);
    this.colliders.push({ type: 'ledge', x: 38.5, z: -74.0, radius: 4.8, topY: 1.5 });

    // 2. Elevated Thermal Vault Cache Shelf (x: 11.5, y: 4.8, z: -220.0)
    const ridgeShelf = new THREE.Mesh(
      new THREE.CylinderGeometry(4.4, 3.6, 1.4, 10),
      this.causticsMat
    );
    ridgeShelf.position.set(11.5, 4.8, -220.0);
    this.group.add(ridgeShelf);
    this.colliders.push({ type: 'ledge', x: 11.5, z: -220.0, radius: 4.2, topY: 5.5 });

    // 3. Abyssal Cathedral Boss Colosseum glowing arena boundary inlay ring
    const arena = LEVEL1_LANDMARKS.vexKharArenaCenter;
    const arenaRing = new THREE.Mesh(
      new THREE.TorusGeometry(arena.radius, 0.14, 10, 72),
      new THREE.MeshBasicMaterial({
        color: 0xf43f5e,
        transparent: true,
        opacity: 0.45,
        toneMapped: false,
      })
    );
    arenaRing.rotation.x = Math.PI * 0.5;
    arenaRing.position.set(arena.x, -6.35, arena.z);
    this.group.add(arenaRing);
    this.arenaInlayMat = arenaRing.material;
  }

  _buildBasaltColumnsAndArches() {
    // Grand crystalline gateway arch framing the entrance to the Boss Cathedral (z = -268.5)
    const veilZ = LEVEL1_LANDMARKS.vexKharVeilZ;
    const archGeo = new THREE.TorusGeometry(10.2, 0.78, 8, 26, Math.PI);
    const arch = new THREE.Mesh(archGeo, this.causticsMat);
    arch.position.set(0, 4.5, veilZ);
    this.group.add(arch);

    const archGlow = new THREE.Mesh(
      new THREE.TorusGeometry(9.6, 0.1, 8, 36, Math.PI),
      new THREE.MeshBasicMaterial({
        color: 0xf43f5e,
        transparent: true,
        opacity: 0.72,
        toneMapped: false,
      })
    );
    archGlow.position.set(0, 4.5, veilZ);
    this.group.add(archGlow);
  }

  _buildMidTrenchCheckpointAndShortcut() {
    // 1. Mid-Trench Rest Monolith (strobing checkpoint halfway through Level 1!)
    const cp = LEVEL1_LANDMARKS.midTrenchCheckpoint;
    const cpGroup = new THREE.Group();
    cpGroup.position.set(cp.x, cp.y, cp.z);

    const baseMat = createMineralTrimMaterial({
      color: 0x0c1e2e,
      emissive: 0x34d399,
      emissiveIntensity: 0.35,
      roughness: 0.3,
      metalness: 0.68,
    });
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 2.0, 1.6, 6), baseMat);
    plinth.position.y = -2.4;
    cpGroup.add(plinth);

    const buttresses = buildCrystalCluster({
      count: 6,
      radius: 1.1,
      heightMin: 1.3,
      heightMax: 2.1,
      tipRadius: 0.06,
      baseRadius: 0.24,
      radialTilt: 0.25,
      material: baseMat,
      yOffset: -2.0,
    });
    cpGroup.add(buttresses);

    this.midCpCoreMat = new THREE.MeshStandardMaterial({
      color: 0x164e63,
      emissive: 0x34d399,
      emissiveIntensity: 0.85,
      roughness: 0.22,
      metalness: 0.52,
      flatShading: true,
    });
    this.midCpCore = new THREE.Mesh(new THREE.OctahedronGeometry(1.15, 0), this.midCpCoreMat);
    this.midCpCore.scale.set(0.72, 2.0, 0.72);
    cpGroup.add(this.midCpCore);

    this.midCpRing = new THREE.Mesh(
      new THREE.TorusGeometry(2.1, 0.08, 8, 36),
      new THREE.MeshBasicMaterial({ color: 0x34d399, toneMapped: false })
    );
    this.midCpRing.rotation.x = Math.PI * 0.5;
    cpGroup.add(this.midCpRing);

    this.midCpBeacon = buildStrobingCheckpointBeacon({
      unlitColor: 0x34d399,
      litColor: 0xfde047,
      beamHeight: 19.0,
      baseY: -3.2,
    });
    cpGroup.add(this.midCpBeacon.group);

    this.midCpLight = new THREE.PointLight(0x34d399, 3.0, 26);
    this.midCpLight.position.y = 1.6;
    cpGroup.add(this.midCpLight);
    this.group.add(cpGroup);

    // 2. Mid-Trench Droste Loop-Back Shortcut to Sanctuary Tunnel
    const sc = LEVEL1_LANDMARKS.midTrenchShortcut;
    const scGroup = new THREE.Group();
    scGroup.position.set(sc.x, sc.y, sc.z);
    this.midShortcutMat = new THREE.MeshBasicMaterial({
      color: 0x475569,
      transparent: true,
      opacity: 0.28,
      toneMapped: false,
    });
    this.midShortcutRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.9, 0.1, 8, 36),
      this.midShortcutMat
    );
    scGroup.add(this.midShortcutRing);
    this.group.add(scGroup);
  }

  setMidCheckpointState({ lit = false, shortcutUnlocked = false } = {}) {
    this.midCheckpointLit = Boolean(lit);
    this.midShortcutUnlocked = Boolean(shortcutUnlocked);
    const col = this.midCheckpointLit ? 0xfde047 : 0x34d399;
    this.midCpCoreMat?.emissive.setHex(col);
    this.midCpRing?.material?.color.setHex(col);
    this.midCpLight?.color.setHex(col);
    this.midCpBeacon?.setLit(this.midCheckpointLit);
    if (this.midShortcutMat) {
      this.midShortcutMat.opacity = this.midShortcutUnlocked ? 0.92 : 0.25;
      this.midShortcutMat.color.setHex(this.midShortcutUnlocked ? 0x5eead4 : 0x475569);
    }
  }

  isNearMidCheckpoint(pos) {
    const cp = LEVEL1_LANDMARKS.midTrenchCheckpoint;
    return Math.hypot(pos.x - cp.x, pos.z - cp.z) < 5.8 && Math.abs(pos.y - cp.y) < 5.5;
  }

  isNearMidShortcut(pos) {
    if (!this.midShortcutUnlocked) return false;
    const sc = LEVEL1_LANDMARKS.midTrenchShortcut;
    return Math.hypot(pos.x - sc.x, pos.y - sc.y, pos.z - sc.z) < 4.5;
  }

  _buildElevatedSanctuary() {
    const el = LEVEL1_LANDMARKS.elevatedSanctuary;
    const ledgeX = el.x;
    const ledgeZ = el.z;
    const ledgeRadius = el.radius;
    const topY = el.y;

    const discGeo = new THREE.CylinderGeometry(ledgeRadius, ledgeRadius * 0.84, 1.8, 12);
    const disc = new THREE.Mesh(discGeo, this.causticsMat);
    disc.position.set(ledgeX, topY - 0.9, ledgeZ);
    this.group.add(disc);

    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(ledgeRadius + 0.15, 0.08, 8, 48),
      new THREE.MeshBasicMaterial({
        color: 0xa78bfa,
        transparent: true,
        opacity: 0.52,
        toneMapped: false,
      })
    );
    halo.rotation.x = Math.PI * 0.5;
    halo.position.set(ledgeX, topY, ledgeZ);
    this.group.add(halo);

    this.colliders.push({
      type: 'ledge',
      x: ledgeX,
      z: ledgeZ,
      radius: ledgeRadius,
      topY,
    });
  }

  _buildHiddenResonanceCaches() {
    for (const c of HIDDEN_RESONANCE_CACHES) {
      if (c.zone !== 1) continue;
      const g = new THREE.Group();
      g.position.set(c.pos[0], c.pos[1], c.pos[2]);

      const core = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.72, 0),
        new THREE.MeshBasicMaterial({ color: 0xfde047, toneMapped: false })
      );
      g.add(core);

      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(1.18, 0.055, 8, 30),
        new THREE.MeshBasicMaterial({
          color: 0x5eead4,
          transparent: true,
          opacity: 0.82,
          toneMapped: false,
        })
      );
      g.add(ring);

      this.group.add(g);
      this.hiddenCaches.push({
        ...c,
        position: new THREE.Vector3(c.pos[0], c.pos[1], c.pos[2]),
        group: g,
        core,
        ring,
        claimed: false,
      });
    }
  }

  syncClaimedCaches(claimedIds = []) {
    const set = new Set(claimedIds || []);
    for (const c of this.hiddenCaches) {
      c.claimed = set.has(c.id);
      c.group.visible = !c.claimed;
    }
  }

  checkHiddenCachePickup(pos) {
    for (const c of this.hiddenCaches) {
      if (c.claimed) continue;
      if (pos.distanceTo(c.position) < 2.6) {
        c.claimed = true;
        c.group.visible = false;
        return c;
      }
    }
    return null;
  }

  _buildWorldRelicPickups() {
    for (const r of WORLD_RELIC_PICKUPS) {
      if (r.zone !== 1) continue;
      const g = new THREE.Group();
      g.position.set(r.pos[0], r.pos[1], r.pos[2]);

      const core = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.68, 0),
        new THREE.MeshStandardMaterial({
          color: 0x0f172a,
          emissive: r.rarityHex,
          emissiveIntensity: 1.45,
          roughness: 0.16,
          metalness: 0.55,
          flatShading: true,
        })
      );
      g.add(core);

      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(1.12, 0.055, 8, 32),
        new THREE.MeshBasicMaterial({ color: r.rarityHex, transparent: true, opacity: 0.88, toneMapped: false })
      );
      g.add(ring);

      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.28, 12.0, 10, 1, true),
        new THREE.MeshBasicMaterial({
          color: r.rarityHex,
          transparent: true,
          opacity: 0.26,
          side: THREE.DoubleSide,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          toneMapped: false,
        })
      );
      beam.position.y = 5.5;
      g.add(beam);

      this.group.add(g);
      this.worldRelics.push({
        ...r,
        position: new THREE.Vector3(r.pos[0], r.pos[1], r.pos[2]),
        group: g,
        core,
        ring,
        claimed: false,
      });
    }
  }

  syncClaimedRelics(claimedIds = []) {
    const set = new Set(claimedIds || []);
    for (const r of this.worldRelics) {
      r.claimed = set.has(r.id);
      r.group.visible = !r.claimed;
    }
  }

  checkWorldRelicPickup(pos) {
    for (const r of this.worldRelics) {
      if (r.claimed) continue;
      if (pos.distanceTo(r.position) < 2.8) {
        r.claimed = true;
        r.group.visible = false;
        return r;
      }
    }
    return null;
  }

  _buildThermalUpdrafts() {
    const ventSpecs = [
      // Kelp Fork Cavern lift (for reaching Weaver-1 shelf & east ascending fork)
      { x: 28.0, z: -68.0, radius: 3.1, height: 15.5, strength: 22.0 },
      // Sunken Keystone Vault lift (helps ascend out of the deep -10.5m Geode cavern!)
      { x: -58.0, z: -98.0, radius: 3.2, height: 15.0, strength: 22.0 },
      // Thermal Canyon Vault lift (for reaching elevated Cache shelf & high-ground Weaver)
      { x: 14.5, z: -214.0, radius: 3.2, height: 16.0, strength: 23.0 },
      // Twin Elevated Sentinel Vault lifts flanking Basalt Sentinel
      { x: -10.5, z: -252.0, radius: 3.2, height: 17.0, strength: 23.0 },
      { x: 10.5, z: -252.0, radius: 3.2, height: 19.0, strength: 23.0 },
      // Twin Abyssal Cathedral boss arena tactical updrafts
      { x: 12.2, z: -286.0, radius: 3.0, height: 18.0, strength: 21.0 },
      { x: -12.2, z: -290.0, radius: 3.0, height: 18.0, strength: 21.0 },
    ];

    const colMat = new THREE.MeshBasicMaterial({
      color: 0x2dd4bf,
      transparent: true,
      opacity: 0.09,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    for (const v of ventSpecs) {
      this.updrafts.push({
        x: v.x,
        z: v.z,
        radius: v.radius,
        minY: -6.8,
        maxY: -6.8 + v.height,
        strength: v.strength,
      });

      const column = new THREE.Mesh(
        new THREE.CylinderGeometry(v.radius * 0.72, v.radius * 0.45, v.height, 14, 1, true),
        colMat
      );
      column.position.set(v.x, -6.8 + v.height * 0.5, v.z);
      this.group.add(column);

      // Rising concentric updraft rings
      for (let i = 0; i < 4; i += 1) {
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(v.radius * 0.55, 0.04, 6, 24),
          new THREE.MeshBasicMaterial({
            color: 0x5eead4,
            transparent: true,
            opacity: 0.42,
            toneMapped: false,
          })
        );
        ring.rotation.x = Math.PI * 0.5;
        ring.position.set(v.x, -5.5 + i * 4.2, v.z);
        this.group.add(ring);
        this.godRays.push({
          type: 'updraftRing',
          mesh: ring,
          baseY: -6.2,
          maxY: -6.2 + v.height,
          speed: 4.5,
        });
      }
    }
  }

  _buildVolumetricGodRays() {
    const rayConfigs = [
      { x: -4, z: 8, rx: 0.14, rz: -0.1, color: 0x38bdf8, rTop: 2.2, rBot: 6.5 },
      { x: 5, z: -26, rx: 0.12, rz: 0.12, color: 0x2dd4bf, rTop: 2.5, rBot: 7.2 },
      { x: -3, z: -64, rx: 0.1, rz: -0.08, color: 0x34d399, rTop: 2.2, rBot: 6.4 },
      { x: 6, z: -102, rx: 0.12, rz: 0.09, color: 0x22d3ee, rTop: 2.4, rBot: 6.8 },
      { x: 0, z: -148, rx: 0.06, rz: -0.05, color: 0x34d399, rTop: 3.0, rBot: 8.4 },
      { x: 4, z: -192, rx: 0.12, rz: 0.1, color: 0x38bdf8, rTop: 2.6, rBot: 7.4 },
      { x: -4, z: -234, rx: 0.1, rz: -0.08, color: 0xa78bfa, rTop: 2.8, rBot: 7.8 },
      { x: -7, z: -282, rx: 0.15, rz: 0.1, color: 0xf43f5e, rTop: 2.4, rBot: 7.5 },
      { x: 6, z: -292, rx: -0.1, rz: -0.12, color: 0xc084fc, rTop: 2.6, rBot: 8.2 },
    ];

    for (const rc of rayConfigs) {
      const mat = new THREE.MeshBasicMaterial({
        color: rc.color,
        transparent: true,
        opacity: 0.055,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const cone = new THREE.Mesh(
        new THREE.CylinderGeometry(rc.rTop, rc.rBot, 28, 16, 1, true),
        mat
      );
      cone.position.set(rc.x, 6.5, rc.z);
      cone.rotation.set(rc.rx, 0, rc.rz);
      this.group.add(cone);
      this.godRays.push({ type: 'shaft', mesh: cone, mat, phase: Math.random() * Math.PI * 2 });
    }
  }

  _buildBioluminescentLanterns() {
    // Underfluid crystal lantern pods along the 337m corridor (strategic real PointLights kept <= 6 for 60 FPS!)
    const lanternSpecs = [
      { pos: [-8.5, 2.5, 10.5], color: 0x22f3e8, intensity: 1.8, dist: 22, hasLight: true },
      { pos: [8.5, 3.2, -24.0], color: 0x34d399, intensity: 1.6, dist: 22, hasLight: false },
      { pos: [-6.0, 3.8, -56.0], color: 0x22d3ee, intensity: 1.8, dist: 24, hasLight: true },
      { pos: [8.5, 4.6, -88.0], color: 0x34d399, intensity: 1.7, dist: 22, hasLight: false },
      { pos: [-6.5, 3.8, -120.0], color: 0x38bdf8, intensity: 1.9, dist: 24, hasLight: true },
      { pos: [8.5, 4.4, -184.0], color: 0x38bdf8, intensity: 1.9, dist: 24, hasLight: true },
      { pos: [-8.5, 5.2, -226.0], color: 0xa78bfa, intensity: 2.0, dist: 24, hasLight: false },
      { pos: [0, 8.5, -267.0], color: 0xf43f5e, intensity: 2.4, dist: 28, hasLight: true },
      { pos: [-11.5, 4.8, -286.0], color: 0xc084fc, intensity: 2.4, dist: 28, isArena: true, hasLight: true },
      { pos: [11.5, 4.8, -290.0], color: 0xf43f5e, intensity: 2.4, dist: 28, isArena: true, hasLight: true },
    ];

    const podGeo = new THREE.OctahedronGeometry(0.42, 0);
    const haloGeo = new THREE.RingGeometry(0.55, 0.72, 16);

    for (const spec of lanternSpecs) {
      const holder = new THREE.Group();
      holder.position.set(spec.pos[0], spec.pos[1], spec.pos[2]);

      const podMat = new THREE.MeshBasicMaterial({
        color: spec.color,
        toneMapped: false,
      });
      const pod = new THREE.Mesh(podGeo, podMat);
      holder.add(pod);

      const halo = new THREE.Mesh(
        haloGeo,
        new THREE.MeshBasicMaterial({
          color: spec.color,
          transparent: true,
          opacity: 0.44,
          side: THREE.DoubleSide,
          toneMapped: false,
        })
      );
      halo.rotation.x = Math.PI * 0.5;
      holder.add(halo);

      let light = null;
      if (spec.hasLight) {
        light = new THREE.PointLight(spec.color, spec.intensity, spec.dist);
        holder.add(light);
      }

      this.group.add(holder);
      const item = {
        holder,
        pod,
        podMat,
        light,
        baseY: spec.pos[1],
        baseColor: new THREE.Color(spec.color),
        baseIntensity: spec.intensity,
        phase: Math.random() * Math.PI * 2,
      };
      this.lanterns.push(item);
      if (spec.isArena) this.arenaLights.push(item);
    }
  }

  /**
   * Sheltered Bioluminescent Sanctuary Entry Tunnel (z = +14.5 .. +30.0)
   * Safe zone where players spawn without threat, orient controls, admire their 3 drones,
   * and test slashes/dashes on 2 inert Resonance Practice Crystals before exiting through
   * the Sanctuary Barrier Arch into the Attunement Shallows.
   */
  _buildSanctuaryEntryTunnel() {
    const tunnelGroup = new THREE.Group();

    // Smooth lit seabed floor inside the tunnel
    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(12.0, 1.4, 16.5),
      this.causticsMat
    );
    floor.position.set(0, -6.1, 22.4);
    tunnelGroup.add(floor);

    // Back sanctuary alcove wall (z = 30.6) with calm crystalline emblem
    const backWall = new THREE.Mesh(
      new THREE.CylinderGeometry(6.0, 6.2, 10.5, 16, 1, false, -Math.PI * 0.5, Math.PI),
      this.causticsMat
    );
    backWall.position.set(0, -0.8, 30.2);
    backWall.rotation.y = Math.PI;
    tunnelGroup.add(backWall);

    // 6 Vaulted basalt-crystal rib arches framing the tunnel corridor
    const ribZs = [15.0, 17.8, 20.6, 23.4, 26.2, 29.0];
    const ribMat = new THREE.MeshBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.55,
      toneMapped: false,
    });
    for (let i = 0; i < ribZs.length; i += 1) {
      const z = ribZs[i];
      const stoneArch = new THREE.Mesh(
        new THREE.TorusGeometry(5.6, 0.58, 7, 20, Math.PI),
        this.causticsMat
      );
      stoneArch.position.set(0, -1.6, z);
      tunnelGroup.add(stoneArch);

      const glowArch = new THREE.Mesh(
        new THREE.TorusGeometry(5.15, 0.055, 6, 32, Math.PI),
        ribMat
      );
      glowArch.position.set(0, -1.6, z);
      tunnelGroup.add(glowArch);
    }

    // Twin glowing floor guide rails leading north toward the Shallows exit
    const railMat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.65,
      toneMapped: false,
    });
    for (const sx of [-2.4, 2.4]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 15.0), railMat);
      rail.position.set(sx, -5.32, 22.0);
      tunnelGroup.add(rail);
    }

    // Shimmering translucent Safe-Zone Barrier Arch at z = 14.5 (enemies cannot cross!)
    this.sanctuaryBarrierMat = new THREE.MeshBasicMaterial({
      color: 0x5eead4,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const barrierDisc = new THREE.Mesh(
      new THREE.CircleGeometry(5.35, 32, 0, Math.PI),
      this.sanctuaryBarrierMat
    );
    barrierDisc.position.set(0, -1.6, 14.55);
    tunnelGroup.add(barrierDisc);

    // Outer emerald threshold halo ring
    const thresholdRing = new THREE.Mesh(
      new THREE.TorusGeometry(5.45, 0.11, 8, 40, Math.PI),
      new THREE.MeshBasicMaterial({
        color: 0x34d399,
        transparent: true,
        opacity: 0.85,
        toneMapped: false,
      })
    );
    thresholdRing.position.set(0, -1.6, 14.55);
    tunnelGroup.add(thresholdRing);

    // Warm sanctuary illumination inside the tunnel
    const tunnelLightA = new THREE.PointLight(0x5eead4, 2.3, 20);
    tunnelLightA.position.set(0, 1.8, 25.5);
    tunnelGroup.add(tunnelLightA);

    const tunnelLightB = new THREE.PointLight(0x38bdf8, 2.2, 20);
    tunnelLightB.position.set(0, 1.6, 18.0);
    tunnelGroup.add(tunnelLightB);

    // 2 Inert Resonance Practice Crystals for risk-free combat testing inside the tunnel
    const crystalSpecs = [
      { id: 'practice-left', name: 'RESONANCE PRACTICE CRYSTAL', pos: new THREE.Vector3(-3.0, -1.6, 20.2), pitch: 1.0 },
      { id: 'practice-right', name: 'RESONANCE PRACTICE CRYSTAL', pos: new THREE.Vector3(3.0, -1.6, 20.2), pitch: 1.25 },
    ];
    for (const cs of crystalSpecs) {
      const holder = new THREE.Group();
      holder.position.copy(cs.pos);

      const mat = new THREE.MeshStandardMaterial({
        color: 0x0e3a4a,
        emissive: 0x22d3ee,
        emissiveIntensity: 0.55,
        roughness: 0.25,
        metalness: 0.4,
        flatShading: true,
      });
      const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.72, 0), mat);
      crystal.scale.set(0.82, 1.45, 0.82);
      holder.add(crystal);

      const ringMat = new THREE.MeshBasicMaterial({
        color: 0x5eead4,
        transparent: true,
        opacity: 0.55,
        toneMapped: false,
      });
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.035, 8, 28), ringMat);
      ring.rotation.x = Math.PI * 0.5;
      holder.add(ring);

      // Tethered base pedestal
      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(0.45, 0.72, 3.2, 6),
        this.causticsMat
      );
      base.position.y = -2.4;
      holder.add(base);

      tunnelGroup.add(holder);
      this.practiceCrystals.push({
        id: cs.id,
        name: cs.name,
        position: cs.pos.clone(),
        baseY: cs.pos.y,
        hitRadius: 1.25,
        pitch: cs.pitch,
        holder,
        crystal,
        mat,
        ring,
        ringMat,
        hitFlash: 0,
        wobble: 0,
      });
    }

    this.group.add(tunnelGroup);
  }

  /**
   * Tests a player melee/pulse hitbox against the Sanctuary Practice Crystals.
   * Returns an array of hit crystals so the scene can play chimes & show floating popups.
   */
  testPracticeCrystalHit(hitCenter, hitRadius, { heavy = false } = {}) {
    const hits = [];
    for (const pc of this.practiceCrystals) {
      if (pc.position.distanceTo(hitCenter) <= hitRadius + pc.hitRadius) {
        pc.hitFlash = 1.0;
        pc.wobble = heavy ? 1.4 : 0.9;
        hits.push(pc);
      }
    }
    return hits;
  }

  _buildBossArenaSpireRing() {
    const arena = LEVEL1_LANDMARKS.vexKharArenaCenter;
    const spireGeo = new THREE.ConeGeometry(2.6, 24, 6);
    for (let i = 0; i < 12; i += 1) {
      const a = (i / 12) * Math.PI * 2;
      // Leave BOTH south entrance (+Z, facing veil) AND north exit (-Z, facing Zone 2 Rift Gate) cleanly open!
      if (Math.abs(Math.sin(a)) > 0.65) continue;
      const r = 22.0;
      const sx = arena.x + Math.cos(a) * r;
      const sz = arena.z + Math.sin(a) * r;
      const spire = new THREE.Mesh(spireGeo, this.causticsMat);
      spire.position.set(sx, 3.6 + (i % 2) * 2.4, sz);
      spire.rotation.y = a;
      this.group.add(spire);
    }

    // Colossal Cathedral Spire Landmark ("Weenie") towering behind the arena so players read their macro goal down the canyon!
    const sp = LEVEL1_LANDMARKS.cathedralSpirePos;
    const landmarkGroup = new THREE.Group();
    landmarkGroup.position.set(sp.x, -4.0, sp.z);
    const tower = new THREE.Mesh(
      new THREE.ConeGeometry(5.5, 42, 6),
      createMineralTrimMaterial({
        color: 0x160a1c,
        emissive: 0xf43f5e,
        emissiveIntensity: 0.42,
        roughness: 0.25,
        metalness: 0.65,
      })
    );
    tower.position.y = 21.0;
    landmarkGroup.add(tower);

    const crownHalo = new THREE.Mesh(
      new THREE.TorusGeometry(6.8, 0.22, 8, 48),
      new THREE.MeshBasicMaterial({
        color: 0xfde047,
        transparent: true,
        opacity: 0.72,
        toneMapped: false,
      })
    );
    crownHalo.position.y = 30.0;
    crownHalo.rotation.x = Math.PI * 0.42;
    landmarkGroup.add(crownHalo);
    this.cathedralCrownHalo = crownHalo;
    this.group.add(landmarkGroup);
  }

  _buildBossFogGate() {
    // Opaque shimmering Souls-like Resonance Veil concealing Vex-Khar until traversed (VIS-03)
    this.fogGateMat = createResonanceVeilMaterial({
      deepColor: 0x0b0416,
      veilColor: 0xf43f5e,
      edgeColor: 0xfde047,
    });
    this.fogGate = new THREE.Mesh(new THREE.PlaneGeometry(20.5, 24, 16, 16), this.fogGateMat);
    this.fogGate.position.set(0, 4.0, LEVEL1_LANDMARKS.vexKharVeilZ);
    this.fogGate.visible = true;
    this.fogVeilActive = true;
    this.group.add(this.fogGate);
  }

  setBossVeilActive(active) {
    this.fogVeilActive = Boolean(active);
    if (this.fogGate) {
      this.fogGate.visible = this.fogVeilActive;
    }
    if (this.fogGateMat?.uniforms?.uDissolve) {
      this.fogGateMat.uniforms.uDissolve.value = this.fogVeilActive ? 0.0 : 1.0;
    }
  }

  isNearBossVeil(pos) {
    if (!this.fogVeilActive) return false;
    const vz = LEVEL1_LANDMARKS.vexKharVeilZ;
    return Math.abs(pos.x) < 9.5 && pos.z > vz - 1.2 && pos.z < vz + 7.2 && pos.y < 14.0;
  }

  setBossArenaState({ locked = false, phase2 = false } = {}) {
    if (locked) {
      this.fogGate.visible = true;
      if (this.fogGateMat?.uniforms?.uDissolve) this.fogGateMat.uniforms.uDissolve.value = 0.0;
    } else {
      this.fogGate.visible = Boolean(this.fogVeilActive);
    }
    if (this.fogGateMat?.uniforms?.uVeilColor) {
      this.fogGateMat.uniforms.uVeilColor.value.setHex(phase2 ? 0xff1f5a : 0xf43f5e);
    }
    this.arenaInlayMat.color.setHex(phase2 ? 0xff2a5f : locked ? 0xf43f5e : 0xa78bfa);

    for (const l of this.arenaLights) {
      if (phase2) {
        if (l.light) {
          l.light.color.setHex(0xff1f5a);
          l.light.intensity = l.baseIntensity * 1.65;
        }
        l.podMat.color.setHex(0xff3864);
      } else {
        if (l.light) {
          l.light.color.copy(l.baseColor);
          l.light.intensity = l.baseIntensity;
        }
        l.podMat.color.copy(l.baseColor);
      }
    }
  }

  update(elapsedTime, dt = 0.016) {
    this.causticsMat.uniforms.uTime.value = elapsedTime;
    if (this.vistaCausticsMat?.uniforms?.uTime) {
      this.vistaCausticsMat.uniforms.uTime.value = elapsedTime;
    }
    if (this.fogGateMat?.uniforms?.uTime) {
      this.fogGateMat.uniforms.uTime.value = elapsedTime;
    }
    if (this.cathedralCrownHalo) {
      this.cathedralCrownHalo.rotation.z = elapsedTime * 0.35;
    }
    if (this.midCpCore) {
      const strobe = 0.5 + 0.5 * Math.sin(elapsedTime * (this.midCheckpointLit ? 2.2 : 4.2));
      this.midCpCore.rotation.y = elapsedTime * 1.05;
      this.midCpRing.rotation.z = -elapsedTime * 0.9;
      if (this.midCpCoreMat) {
        this.midCpCoreMat.emissiveIntensity = (this.midCheckpointLit ? 1.1 : 0.75) + strobe * 1.1;
      }
      if (this.midCpLight) {
        this.midCpLight.intensity = 2.4 + strobe * 1.9;
      }
    }
    this.midCpBeacon?.update(elapsedTime);
    if (this.midShortcutRing) {
      this.midShortcutRing.rotation.z = elapsedTime * (this.midShortcutUnlocked ? 1.8 : 0.35);
    }
    for (const c of this.hiddenCaches) {
      if (c.claimed) continue;
      c.core.rotation.y = elapsedTime * 1.4;
      c.ring.rotation.x = elapsedTime * 0.9;
      c.ring.rotation.y = -elapsedTime * 1.2;
      c.group.position.y = c.position.y + Math.sin(elapsedTime * 1.8 + c.position.z) * 0.32;
    }
    for (const r of this.worldRelics) {
      if (r.claimed) continue;
      r.core.rotation.y = elapsedTime * 1.8;
      r.ring.rotation.x = elapsedTime * 1.1;
      r.ring.rotation.z = -elapsedTime * 1.4;
      r.group.position.y = r.position.y + Math.sin(elapsedTime * 2.1 + r.position.z) * 0.28;
    }

    for (const l of this.lanterns) {
      l.holder.position.y = l.baseY + Math.sin(elapsedTime * 1.15 + l.phase) * 0.45;
      l.pod.rotation.y = elapsedTime * 0.8 + l.phase;
    }

    for (const g of this.godRays) {
      if (g.type === 'shaft') {
        g.mat.opacity = 0.042 + Math.sin(elapsedTime * 0.7 + g.phase) * 0.018;
      } else if (g.type === 'updraftRing') {
        g.mesh.position.y += g.speed * dt;
        if (g.mesh.position.y > g.maxY) {
          g.mesh.position.y = g.baseY;
        }
      }
    }

    if (this.sanctuaryBarrierMat) {
      this.sanctuaryBarrierMat.opacity = 0.11 + Math.sin(elapsedTime * 1.9) * 0.04;
    }

    for (const pc of this.practiceCrystals) {
      pc.hitFlash = Math.max(0, pc.hitFlash - dt * 3.5);
      pc.wobble = Math.max(0, pc.wobble - dt * 4.0);
      pc.crystal.rotation.y = elapsedTime * 0.85 + pc.pitch;
      pc.crystal.rotation.z = Math.sin(elapsedTime * 24) * pc.wobble * 0.25;
      pc.holder.position.y = pc.baseY + Math.sin(elapsedTime * 1.5 + pc.pitch) * 0.18;
      pc.ring.rotation.z = -elapsedTime * 1.1;
      pc.mat.emissive.setHex(pc.hitFlash > 0.2 ? 0xfde047 : 0x22d3ee);
      pc.mat.emissiveIntensity = 0.55 + pc.hitFlash * 1.65;
      pc.ringMat.color.setHex(pc.hitFlash > 0.2 ? 0xfde047 : 0x5eead4);
    }
  }
}
