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
import { createUnderfluidCausticsMaterial } from '../shaders/underfluidShaders.js';

export class LevelEnvironment {
  constructor() {
    this.group = new THREE.Group();
    this.colliders = [];
    this.updrafts = []; // { x, z, radius, minY, maxY, strength }
    this.lanterns = [];
    this.godRays = [];
    this.arenaLights = [];
    this.practiceCrystals = [];
    this.sanctuaryBarrierMat = null;
    this.bossArenaCenter = new THREE.Vector3(0, -1.5, -44);
    this.bossArenaRadius = 18.5;

    this.causticsMat = createUnderfluidCausticsMaterial({
      baseColor: 0x071824,
      causticColor: 0x38e8ff,
      fogColor: 0x04121d,
      fogDensity: 0.017,
    });

    this._buildFloorsAndCathedral();
    this._buildBasaltColumnsAndArches();
    this._buildElevatedSanctuary();
    this._buildThermalUpdrafts();
    this._buildVolumetricGodRays();
    this._buildBioluminescentLanterns();
    this._buildSanctuaryEntryTunnel();
    this._buildBossArenaSpireRing();
    this._buildBossFogGate();
  }

  _buildFloorsAndCathedral() {
    // Main Shallows + Thermal Canyon seabed
    const mainFloor = new THREE.Mesh(
      new THREE.CylinderGeometry(34, 34, 2.0, 48, 1),
      this.causticsMat
    );
    mainFloor.position.set(0, -7.6, 0);
    this.group.add(mainFloor);

    // Canyon bridge floor leading north into Abyssal Cathedral
    const bridgeFloor = new THREE.Mesh(
      new THREE.BoxGeometry(18, 2.0, 26),
      this.causticsMat
    );
    bridgeFloor.position.set(0, -7.6, -24);
    this.group.add(bridgeFloor);

    // Abyssal Cathedral Boss Colosseum floor (slightly deeper basin!)
    const arenaFloor = new THREE.Mesh(
      new THREE.CylinderGeometry(21, 22, 2.0, 32, 1),
      this.causticsMat
    );
    arenaFloor.position.set(0, -7.9, -44);
    this.group.add(arenaFloor);

    // Glowing arena boundary inlay ring
    const arenaRing = new THREE.Mesh(
      new THREE.TorusGeometry(18.6, 0.14, 10, 72),
      new THREE.MeshBasicMaterial({
        color: 0xf43f5e,
        transparent: true,
        opacity: 0.42,
        toneMapped: false,
      })
    );
    arenaRing.rotation.x = Math.PI * 0.5;
    arenaRing.position.set(0, -6.75, -44);
    this.group.add(arenaRing);
    this.arenaInlayMat = arenaRing.material;
  }

  _buildBasaltColumnsAndArches() {
    const specs = [
      { x: -12.5, z: 5.5, r: 2.1, h: 11.5 },
      { x: 11.5, z: 4.5, r: 2.4, h: 13.0 },
      { x: -16.5, z: -6.5, r: 2.8, h: 15.0 },
      { x: 15.5, z: -7.5, r: 2.5, h: 14.0 },
      { x: -9.8, z: -22.5, r: 2.2, h: 16.0 },
      { x: 9.8, z: -22.5, r: 2.2, h: 16.0 },
    ];

    for (const s of specs) {
      const geo = new THREE.CylinderGeometry(s.r * 0.85, s.r * 1.15, s.h, 7);
      const mesh = new THREE.Mesh(geo, this.causticsMat);
      mesh.position.set(s.x, -6.6 + s.h * 0.5, s.z);
      this.group.add(mesh);

      this.colliders.push({
        type: 'cylinder',
        x: s.x,
        z: s.z,
        radius: s.r,
        minY: -6.6,
        maxY: -6.6 + s.h,
      });
    }

    // Grand crystalline gateway arch framing the entrance to the Boss Cathedral (z = -24.5)
    const archGeo = new THREE.TorusGeometry(9.6, 0.72, 8, 24, Math.PI);
    const arch = new THREE.Mesh(archGeo, this.causticsMat);
    arch.position.set(0, 4.5, -24.5);
    this.group.add(arch);

    const archGlow = new THREE.Mesh(
      new THREE.TorusGeometry(9.1, 0.08, 8, 36, Math.PI),
      new THREE.MeshBasicMaterial({
        color: 0xf43f5e,
        transparent: true,
        opacity: 0.65,
        toneMapped: false,
      })
    );
    archGlow.position.set(0, 4.5, -24.5);
    this.group.add(archGlow);
  }

  _buildElevatedSanctuary() {
    const ledgeX = 0;
    const ledgeZ = -13.5;
    const ledgeRadius = 7.4;
    const topY = 5.0;

    const discGeo = new THREE.CylinderGeometry(ledgeRadius, ledgeRadius * 0.84, 1.8, 12);
    const disc = new THREE.Mesh(discGeo, this.causticsMat);
    disc.position.set(ledgeX, topY - 0.9, ledgeZ);
    this.group.add(disc);

    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(ledgeRadius + 0.15, 0.08, 8, 48),
      new THREE.MeshBasicMaterial({
        color: 0xa78bfa,
        transparent: true,
        opacity: 0.5,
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

  _buildThermalUpdrafts() {
    const ventSpecs = [
      { x: 10.5, z: -3.2, radius: 3.1, height: 18.0, strength: 22.0 },
      { x: -11.5, z: -14.8, radius: 3.2, height: 19.0, strength: 23.0 },
      { x: 12.2, z: -42.0, radius: 3.0, height: 18.0, strength: 21.0 },
      { x: -12.2, z: -46.0, radius: 3.0, height: 18.0, strength: 21.0 },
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
      { x: -4, z: 10, rx: 0.14, rz: -0.1, color: 0x38bdf8, rTop: 2.2, rBot: 6.5 },
      { x: 7, z: -2, rx: 0.12, rz: 0.12, color: 0x2dd4bf, rTop: 2.5, rBot: 7.2 },
      { x: 0, z: -14, rx: 0.08, rz: -0.06, color: 0xa78bfa, rTop: 2.8, rBot: 8.0 },
      { x: -7, z: -38, rx: 0.15, rz: 0.1, color: 0xf43f5e, rTop: 2.4, rBot: 7.5 },
      { x: 6, z: -48, rx: -0.1, rz: -0.12, color: 0xc084fc, rTop: 2.6, rBot: 8.2 },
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
    // Underfluid crystal lantern pods & real PointLights illuminating dark pockets
    const lanternSpecs = [
      { pos: [-8.5, 2.5, 11.5], color: 0x22f3e8, intensity: 1.8, dist: 18 },
      { pos: [9.0, 3.2, 8.5], color: 0x34d399, intensity: 1.6, dist: 18 },
      { pos: [-9.2, 4.0, -5.5], color: 0x38bdf8, intensity: 1.9, dist: 20 },
      { pos: [9.5, 5.2, -16.5], color: 0xa78bfa, intensity: 2.0, dist: 22 },
      { pos: [0, 8.5, -26.0], color: 0xf43f5e, intensity: 2.2, dist: 24 },
      { pos: [-11.5, 4.8, -42.0], color: 0xc084fc, intensity: 2.4, dist: 26, isArena: true },
      { pos: [11.5, 4.8, -46.0], color: 0xf43f5e, intensity: 2.4, dist: 26, isArena: true },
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
          opacity: 0.42,
          side: THREE.DoubleSide,
          toneMapped: false,
        })
      );
      halo.rotation.x = Math.PI * 0.5;
      holder.add(halo);

      const light = new THREE.PointLight(spec.color, spec.intensity, spec.dist);
      holder.add(light);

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
    const spireGeo = new THREE.ConeGeometry(2.6, 22, 6);
    for (let i = 0; i < 12; i += 1) {
      const a = (i / 12) * Math.PI * 2;
      // Leave entrance open on +Z side (facing z = -24.5)
      if (Math.sin(a) > 0.65) continue;
      const r = 21.5;
      const sx = Math.cos(a) * r;
      const sz = -44 + Math.sin(a) * r;
      const spire = new THREE.Mesh(spireGeo, this.causticsMat);
      spire.position.set(sx, 3.2 + (i % 2) * 2.2, sz);
      spire.rotation.y = a;
      this.group.add(spire);
    }
  }

  _buildBossFogGate() {
    this.fogGateMat = new THREE.MeshBasicMaterial({
      color: 0xf43f5e,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.fogGate = new THREE.Mesh(new THREE.PlaneGeometry(18, 22), this.fogGateMat);
    this.fogGate.position.set(0, 4.0, -24.5);
    this.fogGate.visible = false;
    this.group.add(this.fogGate);
  }

  setBossArenaState({ locked = false, phase2 = false } = {}) {
    this.fogGate.visible = locked;
    this.fogGateMat.opacity = locked ? (phase2 ? 0.28 : 0.16) : 0;
    this.arenaInlayMat.color.setHex(phase2 ? 0xff2a5f : locked ? 0xf43f5e : 0xa78bfa);

    for (const l of this.arenaLights) {
      if (phase2) {
        l.light.color.setHex(0xff1f5a);
        l.podMat.color.setHex(0xff3864);
        l.light.intensity = l.baseIntensity * 1.65;
      } else {
        l.light.color.copy(l.baseColor);
        l.podMat.color.copy(l.baseColor);
        l.light.intensity = l.baseIntensity;
      }
    }
  }

  update(elapsedTime, dt = 0.016) {
    this.causticsMat.uniforms.uTime.value = elapsedTime;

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
