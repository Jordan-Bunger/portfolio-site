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
import { ZONE2_GATE_Z, ZONE2_LANDMARKS, getZoneFloorY } from './AtollWorldMath.js';

export const ZONE2_PALETTE = Object.freeze({
  bg: new THREE.Color(0x060414),
  fog: new THREE.Color(0x0a061d),
  fogDensity: 0.022,
  ambient: new THREE.Color(0x818cf8),
  sun: new THREE.Color(0xc084fc),
  sunIntensity: 1.05,
});

export class FractureChasmEnvironment {
  constructor() {
    this.group = new THREE.Group();
    this.colliders = [];
    this.updrafts = [];
    this.animatedMeshes = [];
    this.sealOpen = false;
    this.shortcutUnlocked = false;
    this.checkpointLit = false;

    this.obsidianMat = new THREE.MeshStandardMaterial({
      color: 0x0e0b1c,
      emissive: 0x1e1338,
      emissiveIntensity: 0.45,
      roughness: 0.55,
      metalness: 0.4,
      flatShading: true,
    });

    this.goldVeinMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.72,
      toneMapped: false,
    });

    this.violetVeinMat = new THREE.MeshBasicMaterial({
      color: 0xa855f7,
      transparent: true,
      opacity: 0.65,
      toneMapped: false,
    });

    this._buildCathedralRiftSeal();
    this._buildWindingGorgeAndDrop();
    this._buildCheckpointAndShortcut();
    this._buildArbitralBridgeAndSanctum();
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
    // Stepped descending floor segments along the S-curve gorge (z = -64 .. -162)
    const zSteps = [
      { z: -74, x: 0, w: 15 },
      { z: -88, x: 6.5, w: 14 },
      { z: -102, x: 5.0, w: 14 },
      { z: -116, x: -5.5, w: 14 },
      { z: -130, x: -4.0, w: 15 },
      { z: -144, x: 0, w: 18 },
      { z: -158, x: 0, w: 24 }, // Chasm Rest Chamber floor
    ];

    for (let i = 0; i < zSteps.length; i += 1) {
      const seg = zSteps[i];
      const floorY = getZoneFloorY(seg.z);

      const slab = new THREE.Mesh(new THREE.BoxGeometry(seg.w, 2.2, 16.5), this.obsidianMat);
      slab.position.set(seg.x, floorY - 1.1, seg.z);
      this.group.add(slab);

      // Glowing golden fault-line floor seam guiding player north
      const seam = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 15.0), this.goldVeinMat);
      seam.position.set(seg.x, floorY + 0.05, seg.z);
      this.group.add(seam);

      // Flanking towering canyon basalt-obsidian ribs creating claustrophobic vertical scale
      for (const side of [-1, 1]) {
        const wallX = seg.x + side * (seg.w * 0.52 + 1.8);
        const pillar = new THREE.Mesh(
          new THREE.CylinderGeometry(2.1, 3.2, 24, 6),
          this.obsidianMat
        );
        pillar.position.set(wallX, floorY + 10.0, seg.z);
        this.group.add(pillar);

        this.colliders.push({
          type: 'cylinder',
          x: wallX,
          z: seg.z,
          radius: 2.6,
          minY: floorY - 2,
          maxY: floorY + 22,
        });
      }

      // Alternating violet/gold chasm lanterns
      const lCol = i % 2 === 0 ? 0xa855f7 : 0xfbbf24;
      const lanternLight = new THREE.PointLight(lCol, 2.2, 26);
      lanternLight.position.set(seg.x, floorY + 6.5, seg.z);
      this.group.add(lanternLight);

      const orb = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.45, 0),
        new THREE.MeshBasicMaterial({ color: lCol, toneMapped: false })
      );
      orb.position.copy(lanternLight.position);
      this.group.add(orb);
      this.animatedMeshes.push({ mesh: orb, baseY: orb.position.y, phase: i * 1.1 });
    }

    // Pressurized Violet Hydrothermal Updrafts inside the deep Abyssal Drop (z = -132 & -148)
    const ventSpecs = [
      { x: 5.5, z: -134, radius: 3.0, minY: -24, maxY: -4, strength: 26 },
      { x: -6.5, z: -148, radius: 3.2, minY: -25, maxY: -4, strength: 27 },
    ];
    const colMat = new THREE.MeshBasicMaterial({
      color: 0xa855f7,
      transparent: true,
      opacity: 0.12,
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

    const cpLight = new THREE.PointLight(0x34d399, 2.8, 22);
    cpLight.position.y = 1.6;
    cpGroup.add(cpLight);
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
  }

  setCheckpointState({ lit = false, shortcutUnlocked = false } = {}) {
    this.checkpointLit = Boolean(lit);
    this.shortcutUnlocked = Boolean(shortcutUnlocked);
    if (this.checkpointCoreMat) {
      this.checkpointCoreMat.emissive.setHex(this.checkpointLit ? 0xfde047 : 0x5eead4);
      this.checkpointCoreMat.emissiveIntensity = this.checkpointLit ? 1.45 : 0.75;
    }
    if (this.shortcutMat) {
      this.shortcutMat.opacity = this.shortcutUnlocked ? 0.92 : 0.25;
      this.shortcutMat.color.setHex(this.shortcutUnlocked ? 0x5eead4 : 0x475569);
    }
  }

  _buildArbitralBridgeAndSanctum() {
    // Narrow Arbitral Gauntlet Bridge leading north into Boss 3 Sanctum (z = -168 .. -206)
    const bridgeFloor = new THREE.Mesh(new THREE.BoxGeometry(11.5, 2.2, 42.0), this.obsidianMat);
    bridgeFloor.position.set(0, -24.5, -186);
    this.group.add(bridgeFloor);

    for (const sx of [-5.2, 5.2]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.25, 42.0), this.violetVeinMat);
      rail.position.set(sx, -23.1, -186);
      this.group.add(rail);
    }

    // Grand Arbitral Sanctum Colosseum (Boss 3 Arena centered at [0, -16.5, -228], radius 22m)
    const sanctum = ZONE2_LANDMARKS.arbitralSanctum;
    const arenaFloor = new THREE.Mesh(
      new THREE.CylinderGeometry(sanctum.radius + 3, sanctum.radius + 5, 2.5, 36),
      this.obsidianMat
    );
    arenaFloor.position.set(sanctum.x, -25.8, sanctum.z);
    this.group.add(arenaFloor);

    // Golden-Crimson Boss Arena Boundary Inlay Ring
    this.sanctumRingMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.62,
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

    // Dramatic Sanctum Boss Lighting
    const bossLightA = new THREE.PointLight(0xf43f5e, 3.0, 38);
    bossLightA.position.set(-12, -10, sanctum.z - 6);
    this.group.add(bossLightA);

    const bossLightB = new THREE.PointLight(0xfbbf24, 2.8, 38);
    bossLightB.position.set(12, -10, sanctum.z + 6);
    this.group.add(bossLightB);
  }

  isNearCheckpoint(pos) {
    const cp = ZONE2_LANDMARKS.chasmCheckpoint;
    return Math.hypot(pos.x - cp.x, pos.y - cp.y, pos.z - cp.z) < 5.5;
  }

  isNearShortcut(pos) {
    if (!this.shortcutUnlocked) return false;
    const sc = ZONE2_LANDMARKS.chasmShortcut;
    return Math.hypot(pos.x - sc.x, pos.y - sc.y, pos.z - sc.z) < 4.2;
  }

  update(elapsedTime, dt = 0.016) {
    if (this.sealMat && !this.sealOpen) {
      this.sealMat.opacity = 0.25 + Math.sin(elapsedTime * 2.3) * 0.09;
    }
    if (this.checkpointCore) {
      this.checkpointCore.rotation.y = elapsedTime * 1.1;
      this.checkpointRing.rotation.z = -elapsedTime * 0.9;
    }
    if (this.shortcutRing) {
      this.shortcutRing.rotation.z = elapsedTime * (this.shortcutUnlocked ? 1.8 : 0.35);
    }
    for (const item of this.animatedMeshes) {
      item.mesh.position.y = item.baseY + Math.sin(elapsedTime * 1.4 + item.phase) * 0.45;
      item.mesh.rotation.y += dt * 1.2;
    }
  }
}
