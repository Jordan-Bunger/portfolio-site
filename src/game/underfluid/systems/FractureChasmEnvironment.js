/**
 * FractureChasmEnvironment — Interconnected Zone 2 ("THE FRACTURE CHASM")
 *
 * Physically connects directly north of Vex-Khar's Abyssal Cathedral (z = -63 .. -252).
 * Fundamentally different spatial shape and palette from Zone 1's sunlit circular bowl:
 *   - Sealed by the Cathedral Rift Seal (z = -63) until Vex-Khar falls
 *   - 2A: Narrow Winding S-Curve Fault Gorge (z = -66 .. -122) with violet-gold hydrothermal cracks
 *   - 2B: Steep Vertical Abyssal Drop & Pressurized Shaft (z = -122 .. -158, descending to y = -25)
 *   - 2C: Chasm Rest Checkpoint Monolith (0, -18.5, -158) + Droste Shortcut Conduit (-7.5, -18.5, -158)
 *   - 2D: Arbitral Gauntlet Bridge (z = -162 .. -205) flanked by obsidian colossus pylons
 *   - 2E: The Arbitral Sanctum (0, -16.5, -228, radius 22m) — Arena of Boss 3: KHOR-VEXIS
 */

import * as THREE from 'three';
import {
  HIDDEN_RESONANCE_CACHES,
  LEVEL2_TOPOLOGY,
  WORLD_RELIC_PICKUPS,
} from '../data/levelTopology.js';
import { LEVEL2_DUNGEON_GRAPH } from '../data/dungeonGraph.js';
import { CaveNetwork3D } from './CaveGeometryBuilder.js';
import { ZONE2_GATE_Z, ZONE2_LANDMARKS } from './AtollWorldMath.js';
import {
  createResonanceVeilMaterial,
  createUnderfluidCausticsMaterial,
} from '../shaders/underfluidShaders.js';
import {
  buildCrystalCluster,
  buildStrobingCheckpointBeacon,
} from '../entities/ProceduralRigParts.js';

export const ZONE2_PALETTE = Object.freeze({
  bg: new THREE.Color(0x060414),
  fog: new THREE.Color(0x0a061d),
  fogDensity: 0.019,
  ambient: new THREE.Color(0x818cf8),
  sun: new THREE.Color(0xc084fc),
  sunIntensity: 1.08,
});

export class FractureChasmEnvironment {
  constructor() {
    this.group = new THREE.Group();
    this.colliders = [];
    this.updrafts = [];
    this.animatedMeshes = [];
    this.abyssTendrils = [];
    this.hiddenCaches = [];
    this.worldRelics = [];
    this.sealOpen = false;
    this.shortcutUnlocked = false;
    this.checkpointLit = false;
    this.entryCheckpointLit = false;

    this.abyssCausticsMat = createUnderfluidCausticsMaterial({
      baseColor: 0x090717,
      causticColor: 0x818cf8,
      veinColor: 0xf59e0b,
      veinIntensity: 0.42,
      fogColor: 0x0a061d,
      fogDensity: 0.019,
    });

    this.obsidianMat = new THREE.MeshStandardMaterial({
      color: 0x0e0b1c,
      emissive: 0x1e1338,
      emissiveIntensity: 0.48,
      roughness: 0.52,
      metalness: 0.44,
      flatShading: true,
    });

    this.goldVeinMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.76,
      toneMapped: false,
    });

    this.violetVeinMat = new THREE.MeshBasicMaterial({
      color: 0xa855f7,
      transparent: true,
      opacity: 0.68,
      toneMapped: false,
    });

    this._buildCathedralRiftSeal();
    this._buildWindingGorgeAndDrop();
    this._buildAbyssalParallaxVistasAndWallCrystals();
    this._buildAbyssalEcologyAndHusks();
    this._buildCheckpointAndShortcut();
    this._buildArbitralBridgeAndSanctum();
    this._buildHiddenResonanceCaches();
    this._buildWorldRelicPickups();
  }

  _buildCathedralRiftSeal() {
    // Grand northern Rift Archway out of Vex-Khar's Cathedral (z = -63)
    const arch = new THREE.Mesh(
      new THREE.TorusGeometry(8.5, 0.85, 8, 24, Math.PI),
      this.obsidianMat
    );
    arch.position.set(0, -1.5, ZONE2_GATE_Z);
    this.group.add(arch);

    const archTrim = new THREE.Mesh(
      new THREE.TorusGeometry(8.0, 0.11, 8, 36, Math.PI),
      this.goldVeinMat
    );
    archTrim.position.set(0, -1.5, ZONE2_GATE_Z);
    this.group.add(archTrim);

    // Translucent Crimson-Violet Seal Membrane (dissolves when Vex-Khar is defeated!)
    this.sealMat = new THREE.MeshBasicMaterial({
      color: 0xc026d3,
      transparent: true,
      opacity: 0.32,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.sealDisc = new THREE.Mesh(new THREE.CircleGeometry(8.1, 32, 0, Math.PI), this.sealMat);
    this.sealDisc.position.set(0, -1.5, ZONE2_GATE_Z);
    this.group.add(this.sealDisc);
  }

  setSealOpen(open) {
    this.sealOpen = Boolean(open);
    if (this.sealDisc) {
      this.sealDisc.visible = !this.sealOpen;
    }
  }

  _buildWindingGorgeAndDrop() {
    // Phase 8B: Deep 11-chamber enclosed Abyssal Cave Labyrinth (Twin-Fault Crossroads, West Sniper Gallery,
    // East Deep Sunken Pit, Pressurized Basin, Chasm Rest Vault, Arbitral Colonnade, Secret Obsidian Overlook & Sanctum!)
    this.caveNetwork = new CaveNetwork3D(LEVEL2_DUNGEON_GRAPH, {
      baseColor: 0x090717,
      causticColor: 0x818cf8,
      veinColor: 0xf59e0b,
      ribColor: 0x130b26,
      ribEmissive: 0x7e22ce,
      guideColor: 0xc084fc,
      secretColor: 0xfbbf24,
      fogColor: 0x0a061d,
      fogDensity: 0.017,
    });
    this.group.add(this.caveNetwork.group);

    // Floating violet/gold abyssal chamber lanterns inside each Level 2 cavern
    for (let i = 0; i < LEVEL2_DUNGEON_GRAPH.chambers.length; i += 1) {
      const ch = LEVEL2_DUNGEON_GRAPH.chambers[i];
      const lCol = i % 2 === 0 ? 0xa855f7 : 0xfbbf24;
      const posY = ch.center[1] + ch.ry * 0.42;
      const orb = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.52, 0),
        new THREE.MeshBasicMaterial({ color: lCol, toneMapped: false })
      );
      orb.position.set(ch.center[0], posY, ch.center[2]);
      this.group.add(orb);
      this.animatedMeshes.push({ mesh: orb, baseY: posY, phase: i * 1.1 });
    }

    // Elevated sniper shelf inside Pressurized Abyssal Basin (x: 22.0, y: -15.6, z: -490.0) for Void Spire Lance 2
    const dropShelf = new THREE.Mesh(
      new THREE.CylinderGeometry(4.8, 3.8, 1.6, 10),
      this.abyssCausticsMat
    );
    dropShelf.position.set(22.0, -16.4, -490.0);
    this.group.add(dropShelf);
    this.colliders.push({ type: 'ledge', x: 22.0, z: -490.0, radius: 4.6, topY: -15.6 });

    // 4 Pressurized Violet Hydrothermal Updrafts inside East Deep Sunken Pit & Pressurized Abyssal Basin!
    const ventSpecs = [
      { x: 56.0, z: -448.0, radius: 3.2, minY: -26.5, maxY: -9.5, strength: 27 },
      { x: 69.0, z: -464.0, radius: 3.2, minY: -26.5, maxY: -9.5, strength: 27 },
      { x: 6.5, z: -488.0, radius: 3.2, minY: -25.0, maxY: -7.5, strength: 26 },
      { x: 18.0, z: -504.0, radius: 3.2, minY: -25.0, maxY: -7.5, strength: 26 },
    ];
    const colMat = new THREE.MeshBasicMaterial({
      color: 0xa855f7,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    for (const v of ventSpecs) {
      this.updrafts.push(v);
      const col = new THREE.Mesh(
        new THREE.CylinderGeometry(v.radius * 0.75, v.radius * 0.45, v.maxY - v.minY, 12, 1, true),
        colMat
      );
      col.position.set(v.x, (v.minY + v.maxY) * 0.5, v.z);
      this.group.add(col);
    }
  }

  _buildAbyssalParallaxVistasAndWallCrystals() {
    // Wall-Embedded Amethyst & Geothermal Amber Fissure Crystals ringing every Level 2 Cave Chamber (1 draw call!)
    const shardGeo = new THREE.OctahedronGeometry(0.62, 0);
    shardGeo.scale(0.54, 2.35, 0.54);
    const shardMat = new THREE.MeshStandardMaterial({
      color: 0x1e1038,
      emissive: 0xffffff,
      emissiveIntensity: 0.78,
      roughness: 0.22,
      metalness: 0.5,
      flatShading: true,
    });
    const shardPalette = [0xc084fc, 0xfbbf24, 0xa855f7, 0xf43f5e];
    const dummy = new THREE.Object3D();
    const shards = [];

    for (let i = 0; i < LEVEL2_DUNGEON_GRAPH.chambers.length; i += 1) {
      const ch = LEVEL2_DUNGEON_GRAPH.chambers[i];
      const floorY = ch.floorY ?? ch.center[1] - ch.ry;
      for (let k = 0; k < 6; k += 1) {
        const a = (k / 6) * Math.PI * 2 + i * 0.55;
        const wx = ch.center[0] + Math.cos(a) * ch.rx * 0.88;
        const wz = ch.center[2] + Math.sin(a) * ch.rz * 0.88;
        const wy = floorY + 2.4 + ((i + k) % 3) * 3.1;
        dummy.position.set(wx, wy, wz);
        const sc = 0.8 + ((i * 5 + k) % 4) * 0.26;
        dummy.scale.set(sc, sc * 1.25, sc);
        dummy.rotation.set(Math.sin(a) * 0.4, -a, -Math.cos(a) * 0.65);
        dummy.updateMatrix();
        shards.push({
          matrix: dummy.matrix.clone(),
          color: shardPalette[(i + k) % shardPalette.length],
        });
      }
    }

    const shardInst = new THREE.InstancedMesh(shardGeo, shardMat, shards.length);
    const tmpCol = new THREE.Color();
    shards.forEach((s, idx) => {
      shardInst.setMatrixAt(idx, s.matrix);
      tmpCol.setHex(s.color);
      shardInst.setColorAt(idx, tmpCol);
    });
    shardInst.instanceMatrix.needsUpdate = true;
    if (shardInst.instanceColor) shardInst.instanceColor.needsUpdate = true;
    this.group.add(shardInst);
  }

  _buildAbyssalEcologyAndHusks() {
    // Deep-sea bioluminescent violet-magenta tendrils inside each Level 2 cavern + shattered husks before Khor-Vexis!
    const tendrilGeo = new THREE.ConeGeometry(0.18, 5.2, 5, 4);
    tendrilGeo.translate(0, 2.6, 0);
    const tendrilMat = new THREE.MeshStandardMaterial({
      color: 0x2e1065,
      emissive: 0xc026d3,
      emissiveIntensity: 0.72,
      roughness: 0.28,
      metalness: 0.35,
      transparent: true,
      opacity: 0.88,
    });

    const clusterSpots = [
      [-9.0, -7.8, -330.0],
      [14.0, -15.5, -404.0],
      [-26.0, -13.0, -422.0],
      [56.0, -26.5, -458.0],
      [2.0, -25.0, -496.0],
      [10.0, -25.0, -560.0],
      [36.0, -25.0, -626.0],
      [-20.0, -24.0, -636.0],
      [-10.0, -25.0, -686.0],
    ];
    for (let idx = 0; idx < clusterSpots.length; idx += 1) {
      const [cx, fy, cz] = clusterSpots[idx];
      for (let j = 0; j < 4; j += 1) {
        const a = (j / 4) * Math.PI * 2 + idx * 0.4;
        const r = 0.7 + (j % 2) * 1.1;
        const m = new THREE.Mesh(tendrilGeo, tendrilMat);
        m.position.set(cx + Math.cos(a) * r, fy - 0.1, cz + Math.sin(a) * r);
        m.scale.set(0.85, 0.75 + (j % 3) * 0.35, 0.85);
        this.group.add(m);
        this.abyssTendrils.push({ mesh: m, phase: idx * 0.9 + j * 1.4 });
      }
    }

    // Two shattered precursor silicate husks outside Khor-Vexis's Resonance Veil (environmental foreshadowing!)
    for (const side of [-1, 1]) {
      const husk = buildCrystalCluster({
        count: 5,
        radius: 0.9,
        heightMin: 1.4,
        heightMax: 3.2,
        tipRadius: 0.08,
        baseRadius: 0.34,
        radialTilt: 0.58,
        material: this.obsidianMat,
        yOffset: 0,
      });
      husk.position.set(side * 6.8, -24.8, LEVEL2_TOPOLOGY.khorVexisVeilZ + 11.5);
      husk.rotation.z = side * 0.38;
      this.group.add(husk);
    }
  }

  _buildHiddenResonanceCaches() {
    for (const c of HIDDEN_RESONANCE_CACHES) {
      if (c.zone !== 2) continue;
      const g = new THREE.Group();
      g.position.set(c.pos[0], c.pos[1], c.pos[2]);

      const core = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.75, 0),
        new THREE.MeshBasicMaterial({ color: 0xfde047, toneMapped: false })
      );
      g.add(core);

      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(1.22, 0.06, 8, 30),
        new THREE.MeshBasicMaterial({
          color: 0xc084fc,
          transparent: true,
          opacity: 0.85,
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
      if (pos.distanceTo(c.position) < 2.8) {
        c.claimed = true;
        c.group.visible = false;
        return c;
      }
    }
    return null;
  }

  _buildWorldRelicPickups() {
    for (const r of WORLD_RELIC_PICKUPS) {
      if (r.zone !== 2) continue;
      const g = new THREE.Group();
      g.position.set(r.pos[0], r.pos[1], r.pos[2]);

      const core = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.72, 0),
        new THREE.MeshStandardMaterial({
          color: 0x0f172a,
          emissive: r.rarityHex,
          emissiveIntensity: 1.5,
          roughness: 0.16,
          metalness: 0.55,
          flatShading: true,
        })
      );
      g.add(core);

      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(1.18, 0.06, 8, 32),
        new THREE.MeshBasicMaterial({ color: r.rarityHex, transparent: true, opacity: 0.9, toneMapped: false })
      );
      g.add(ring);

      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.3, 13.5, 10, 1, true),
        new THREE.MeshBasicMaterial({
          color: r.rarityHex,
          transparent: true,
          opacity: 0.3,
          side: THREE.DoubleSide,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          toneMapped: false,
        })
      );
      beam.position.y = 6.2;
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
      if (pos.distanceTo(r.position) < 2.9) {
        r.claimed = true;
        r.group.visible = false;
        return r;
      }
    }
    return null;
  }

  _buildCheckpointAndShortcut() {
    // 1. Mid-Level Souls-Like Checkpoint Monolith ("Chasm Rest Beacon")
    const cp = ZONE2_LANDMARKS.chasmCheckpoint;
    const cpGroup = new THREE.Group();
    cpGroup.position.set(cp.x, cp.y, cp.z);

    this.checkpointCoreMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      emissive: 0x5eead4,
      emissiveIntensity: 0.75,
      roughness: 0.25,
      metalness: 0.5,
      flatShading: true,
    });
    this.checkpointCore = new THREE.Mesh(
      new THREE.OctahedronGeometry(1.15, 0),
      this.checkpointCoreMat
    );
    this.checkpointCore.scale.set(0.75, 1.85, 0.75);
    cpGroup.add(this.checkpointCore);

    this.checkpointRing = new THREE.Mesh(
      new THREE.TorusGeometry(2.1, 0.08, 8, 36),
      new THREE.MeshBasicMaterial({ color: 0x34d399, toneMapped: false })
    );
    this.checkpointRing.rotation.x = Math.PI * 0.5;
    cpGroup.add(this.checkpointRing);

    const buttresses = buildCrystalCluster({
      count: 6,
      radius: 1.1,
      heightMin: 1.2,
      heightMax: 2.0,
      tipRadius: 0.06,
      baseRadius: 0.22,
      radialTilt: 0.28,
      material: this.obsidianMat,
      yOffset: -2.2,
    });
    cpGroup.add(buttresses);

    this.checkpointBeacon = buildStrobingCheckpointBeacon({
      unlitColor: 0x34d399,
      litColor: 0xfde047,
      beamHeight: 22.0,
      baseY: -5.5,
    });
    cpGroup.add(this.checkpointBeacon.group);

    this.cpLight = new THREE.PointLight(0x34d399, 3.2, 28);
    this.cpLight.position.y = 1.6;
    cpGroup.add(this.cpLight);
    this.group.add(cpGroup);

    // 2. Droste Shortcut Conduit looping back to Sanctuary Tunnel!
    const sc = ZONE2_LANDMARKS.chasmShortcut;
    const scGroup = new THREE.Group();
    scGroup.position.set(sc.x, sc.y, sc.z);
    this.shortcutMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.35,
      toneMapped: false,
    });
    this.shortcutRing = new THREE.Mesh(new THREE.TorusGeometry(1.85, 0.1, 8, 36), this.shortcutMat);
    scGroup.add(this.shortcutRing);
    this.group.add(scGroup);

    // 3. Level 2 Entrance Checkpoint Monolith ("Chasm Entry Beacon" right past Cathedral Rift Gate!)
    const ecp = LEVEL2_TOPOLOGY.chasmEntryCheckpoint;
    const eGroup = new THREE.Group();
    eGroup.position.set(ecp.x, ecp.y, ecp.z);

    this.entryCpCoreMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      emissive: 0x34d399,
      emissiveIntensity: 0.82,
      roughness: 0.25,
      metalness: 0.5,
      flatShading: true,
    });
    this.entryCpCore = new THREE.Mesh(
      new THREE.OctahedronGeometry(1.05, 0),
      this.entryCpCoreMat
    );
    this.entryCpCore.scale.set(0.72, 1.85, 0.72);
    this.entryCpCore.position.y = 2.4;
    eGroup.add(this.entryCpCore);

    this.entryCpRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.85, 0.075, 8, 36),
      new THREE.MeshBasicMaterial({ color: 0x34d399, toneMapped: false })
    );
    this.entryCpRing.rotation.x = Math.PI * 0.5;
    this.entryCpRing.position.y = 2.4;
    eGroup.add(this.entryCpRing);

    const eButtresses = buildCrystalCluster({
      count: 6,
      radius: 1.0,
      heightMin: 1.1,
      heightMax: 1.8,
      tipRadius: 0.06,
      baseRadius: 0.22,
      radialTilt: 0.26,
      material: this.obsidianMat,
      yOffset: 0.2,
    });
    eGroup.add(eButtresses);

    this.entryCpBeacon = buildStrobingCheckpointBeacon({
      unlitColor: 0x34d399,
      litColor: 0xfde047,
      beamHeight: 18.0,
      baseY: 0.0,
    });
    eGroup.add(this.entryCpBeacon.group);
    this.group.add(eGroup);
  }

  setCheckpointState({ lit = false, entryLit = false, shortcutUnlocked = false } = {}) {
    this.checkpointLit = Boolean(lit);
    this.entryCheckpointLit = Boolean(entryLit || lit);
    this.shortcutUnlocked = Boolean(shortcutUnlocked);
    if (this.checkpointCoreMat) {
      this.checkpointCoreMat.emissive.setHex(this.checkpointLit ? 0xfde047 : 0x34d399);
      this.checkpointCoreMat.emissiveIntensity = this.checkpointLit ? 1.45 : 0.85;
    }
    this.cpLight?.color.setHex(this.checkpointLit ? 0xfde047 : 0x34d399);
    this.checkpointBeacon?.setLit(this.checkpointLit);
    if (this.entryCpCoreMat) {
      this.entryCpCoreMat.emissive.setHex(this.entryCheckpointLit ? 0xfde047 : 0x34d399);
    }
    this.entryCpRing?.material?.color.setHex(this.entryCheckpointLit ? 0xfde047 : 0x34d399);
    this.entryCpBeacon?.setLit(this.entryCheckpointLit);
    if (this.shortcutMat) {
      this.shortcutMat.opacity = this.shortcutUnlocked ? 0.92 : 0.25;
      this.shortcutMat.color.setHex(this.shortcutUnlocked ? 0x5eead4 : 0x475569);
    }
  }

  _buildArbitralBridgeAndSanctum() {
    // Grand Arbitral Sanctum Colosseum (Boss Arena centered at LEVEL2_TOPOLOGY.arbitralSanctum) + Resonance Veil!
    const veilZ = LEVEL2_TOPOLOGY.khorVexisVeilZ;
    const sanctum = ZONE2_LANDMARKS.arbitralSanctum;
    const arenaFloor = new THREE.Mesh(
      new THREE.CylinderGeometry(sanctum.radius + 3, sanctum.radius + 5, 2.5, 36),
      this.abyssCausticsMat
    );
    arenaFloor.position.set(sanctum.x, -25.8, sanctum.z);
    this.group.add(arenaFloor);

    // Golden-Crimson Boss Arena Boundary Inlay Ring
    this.sanctumRingMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.65,
      toneMapped: false,
    });
    const arenaRing = new THREE.Mesh(
      new THREE.TorusGeometry(sanctum.radius, 0.16, 10, 64),
      this.sanctumRingMat
    );
    arenaRing.rotation.x = Math.PI * 0.5;
    arenaRing.position.set(sanctum.x, -24.4, sanctum.z);
    this.group.add(arenaRing);

    // 10 Towering Arbitral Obsidian Spires ringing the Sanctum
    const spireGeo = new THREE.ConeGeometry(2.4, 28, 6);
    for (let i = 0; i < 10; i += 1) {
      const a = (i / 10) * Math.PI * 2;
      if (Math.sin(a) > 0.72) continue; // Keep south bridge entrance open
      const sx = sanctum.x + Math.cos(a) * (sanctum.radius + 2.2);
      const sz = sanctum.z + Math.sin(a) * (sanctum.radius + 2.2);
      const spire = new THREE.Mesh(spireGeo, this.obsidianMat);
      spire.position.set(sx, -11.5, sz);
      this.group.add(spire);
    }

    // Grand Obsidian Archway & Opaque Resonance Veil sealing The Arbitral Sanctum
    const sanctumArch = new THREE.Mesh(
      new THREE.TorusGeometry(8.2, 0.85, 8, 24, Math.PI),
      this.obsidianMat
    );
    sanctumArch.position.set(0, -24.2, veilZ);
    this.group.add(sanctumArch);

    const sanctumArchGlow = new THREE.Mesh(
      new THREE.TorusGeometry(7.7, 0.12, 8, 36, Math.PI),
      this.goldVeinMat
    );
    sanctumArchGlow.position.set(0, -24.2, veilZ);
    this.group.add(sanctumArchGlow);

    this.bossVeilMat = createResonanceVeilMaterial({
      deepColor: 0x0a0316,
      veilColor: 0xa855f7,
      edgeColor: 0xfbbf24,
    });
    this.bossVeil = new THREE.Mesh(new THREE.PlaneGeometry(16.5, 22, 16, 16), this.bossVeilMat);
    this.bossVeil.position.set(0, -15.5, veilZ);
    this.bossVeil.visible = true;
    this.bossVeilActive = true;
    this.group.add(this.bossVeil);

    // Dramatic Sanctum Boss Lighting
    const bossLightA = new THREE.PointLight(0xf43f5e, 3.0, 42);
    bossLightA.position.set(-12, -10, sanctum.z - 6);
    this.group.add(bossLightA);

    const bossLightB = new THREE.PointLight(0xfbbf24, 2.8, 42);
    bossLightB.position.set(12, -10, sanctum.z + 6);
    this.group.add(bossLightB);
  }

  isNearCheckpoint(pos) {
    const cp = ZONE2_LANDMARKS.chasmCheckpoint;
    return Math.hypot(pos.x - cp.x, pos.y - cp.y, pos.z - cp.z) < 5.8;
  }

  isNearEntryCheckpoint(pos) {
    const ecp = LEVEL2_TOPOLOGY.chasmEntryCheckpoint;
    return Math.hypot(pos.x - ecp.x, pos.z - ecp.z) < 5.8 && Math.abs(pos.y - (ecp.y + 2.4)) < 5.5;
  }

  isNearShortcut(pos) {
    if (!this.shortcutUnlocked) return false;
    const sc = ZONE2_LANDMARKS.chasmShortcut;
    return Math.hypot(pos.x - sc.x, pos.y - sc.y, pos.z - sc.z) < 4.5;
  }

  setBossVeilActive(active) {
    this.bossVeilActive = Boolean(active);
    if (this.bossVeil) this.bossVeil.visible = this.bossVeilActive;
    if (this.bossVeilMat?.uniforms?.uDissolve) {
      this.bossVeilMat.uniforms.uDissolve.value = this.bossVeilActive ? 0.0 : 1.0;
    }
  }

  isNearBossVeil(pos) {
    if (!this.bossVeilActive) return false;
    const vz = LEVEL2_TOPOLOGY.khorVexisVeilZ;
    return Math.abs(pos.x) < 8.2 && pos.z > vz - 1.4 && pos.z < vz + 7.2;
  }

  update(elapsedTime, dt = 0.016) {
    if (this.abyssCausticsMat?.uniforms?.uTime) {
      this.abyssCausticsMat.uniforms.uTime.value = elapsedTime;
    }
    if (this.abyssVistaMat?.uniforms?.uTime) {
      this.abyssVistaMat.uniforms.uTime.value = elapsedTime;
    }
    if (this.sealMat && !this.sealOpen) {
      this.sealMat.opacity = 0.25 + Math.sin(elapsedTime * 2.3) * 0.09;
    }
    if (this.bossVeilMat?.uniforms?.uTime) {
      this.bossVeilMat.uniforms.uTime.value = elapsedTime;
    }
    if (this.checkpointCore) {
      const strobe = 0.5 + 0.5 * Math.sin(elapsedTime * (this.checkpointLit ? 2.2 : 4.2));
      this.checkpointCore.rotation.y = elapsedTime * 1.1;
      this.checkpointRing.rotation.z = -elapsedTime * 0.9;
      if (this.checkpointCoreMat) {
        this.checkpointCoreMat.emissiveIntensity = (this.checkpointLit ? 1.1 : 0.75) + strobe * 1.15;
      }
      if (this.cpLight) {
        this.cpLight.intensity = 2.6 + strobe * 2.0;
      }
    }
    this.checkpointBeacon?.update(elapsedTime);
    if (this.entryCpCore) {
      const eStrobe = 0.5 + 0.5 * Math.sin(elapsedTime * (this.entryCheckpointLit ? 2.2 : 4.2));
      this.entryCpCore.rotation.y = elapsedTime * 1.05;
      this.entryCpRing.rotation.z = -elapsedTime * 0.95;
      if (this.entryCpCoreMat) {
        this.entryCpCoreMat.emissiveIntensity = (this.entryCheckpointLit ? 1.1 : 0.75) + eStrobe * 1.1;
      }
    }
    this.entryCpBeacon?.update(elapsedTime);
    if (this.shortcutRing) {
      this.shortcutRing.rotation.z = elapsedTime * (this.shortcutUnlocked ? 1.8 : 0.35);
    }
    for (const t of this.abyssTendrils) {
      t.mesh.rotation.z = Math.sin(elapsedTime * 1.2 + t.phase) * 0.16;
      t.mesh.rotation.x = Math.cos(elapsedTime * 0.9 + t.phase) * 0.12;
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
    for (const item of this.animatedMeshes) {
      item.mesh.position.y = item.baseY + Math.sin(elapsedTime * 1.4 + item.phase) * 0.45;
      item.mesh.rotation.y += dt * 1.2;
    }
  }
}
