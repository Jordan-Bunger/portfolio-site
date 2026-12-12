/**
 * AlienFauna — Non-Hostile Silicon-Based Shoals & Resonant Monolith NPC Checkpoint
 *
 *  - SiltDrifters: translucent trigonal crystalline shoal exhibiting flocking/parting behavior
 *  - ResonantMonolith: enigmatic non-humanoid crystalline obelisk serving as the
 *    souls-like attunement checkpoint (restores integrity & resets hostile patrols)
 */

import * as THREE from 'three';
import { LEVEL1_LANDMARKS, LEVEL2_TOPOLOGY } from '../data/levelTopology.js';
import {
  buildCrystalCluster,
  buildStrobingCheckpointBeacon,
  createMineralTrimMaterial,
} from './ProceduralRigParts.js';

export class AlienFauna {
  constructor() {
    this.group = new THREE.Group();
    const sm = LEVEL1_LANDMARKS.sanctuaryMonolith;
    this.monolithPos = new THREE.Vector3(sm.x, -5.8, sm.z);
    this.drifters = [];
    this.medusae = [];
    this.mantas = [];
    this._attunePulse = 0;

    this._buildResonantMonolith();
    this._buildSiltDrifters();
    this._buildCrystalMedusae();
    this._buildAbyssalMantas();
  }

  _buildResonantMonolith() {
    const holder = new THREE.Group();
    holder.position.copy(this.monolithPos);

    // Tall faceted crystalline obelisk + sculptural buttress cluster (non-humanoid checkpoint spire)
    this.spireMat = new THREE.MeshStandardMaterial({
      color: 0x0f293a,
      emissive: 0x34d399,
      emissiveIntensity: 0.78,
      roughness: 0.18,
      metalness: 0.55,
      flatShading: true,
    });
    const baseMat = createMineralTrimMaterial({
      color: 0x0c1e2e,
      emissive: 0x34d399,
      emissiveIntensity: 0.35,
      roughness: 0.32,
      metalness: 0.7,
    });

    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.85, 1.3, 6), baseMat);
    plinth.position.y = 0.65;
    holder.add(plinth);

    const buttresses = buildCrystalCluster({
      count: 6,
      radius: 1.05,
      heightMin: 1.35,
      heightMax: 2.05,
      tipRadius: 0.06,
      baseRadius: 0.24,
      radialTilt: 0.24,
      material: baseMat,
      yOffset: 0.9,
    });
    holder.add(buttresses);

    const spire = new THREE.Mesh(new THREE.OctahedronGeometry(1.15, 0), this.spireMat);
    spire.scale.set(0.68, 2.95, 0.68);
    spire.position.y = 3.1;
    holder.add(spire);
    this.monolithSpire = spire;

    this.monolithRingMat = new THREE.MeshBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.84,
      toneMapped: false,
    });
    this.monolithRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.75, 0.055, 10, 48),
      this.monolithRingMat
    );
    this.monolithRing.rotation.x = Math.PI * 0.5;
    this.monolithRing.position.y = 2.8;
    holder.add(this.monolithRing);

    // Unmissable strobing vertical locator beam + rising floor beacon rings (VIS-04)
    this.checkpointBeacon = buildStrobingCheckpointBeacon({
      unlitColor: 0x34d399,
      litColor: 0xfde047,
      beamHeight: 19.0,
      baseY: 0.3,
    });
    holder.add(this.checkpointBeacon.group);

    this.monolithLight = new THREE.PointLight(0x34d399, 3.2, 24);
    this.monolithLight.position.set(0, 3.6, 0);
    holder.add(this.monolithLight);

    this.monolithLit = false;
    this.group.add(holder);
  }

  setMonolithLit(lit) {
    this.monolithLit = Boolean(lit);
    const col = this.monolithLit ? 0xfde047 : 0x34d399;
    this.spireMat?.emissive.setHex(col);
    this.monolithRingMat?.color.setHex(col);
    this.monolithLight?.color.setHex(col);
    this.checkpointBeacon?.setLit(this.monolithLit);
  }

  _buildSiltDrifters() {
    // Sculpted instanced Silicate Fish-Like Shoals with distinct vibrant color palettes per level!
    // Uses 3 InstancedMeshes total (body + wagging forked tail + glowing dorsal fin) -> 3 draw calls for 126 fish!
    const shoalSpecs = [
      // Level 1: Sunlit Aquamarine, Emerald, Cyan & Sunlit Gold shoals inside winding cave chambers!
      {
        cx: 0,
        cy: 0.4,
        cz: -4,
        count: 20,
        rBase: 6.5,
        rSpread: 6.0,
        speed: 4.2,
        palette: [0x22d3ee, 0x34d399, 0x38bdf8, 0xfde047],
      },
      {
        cx: 34.0,
        cy: 0.8,
        cz: -72.0,
        count: 20,
        rBase: 5.0,
        rSpread: 5.5,
        speed: 4.5,
        palette: [0x34d399, 0x5eead4, 0x2dd4bf, 0x67e8f9],
      },
      {
        cx: LEVEL1_LANDMARKS.midTrenchCheckpoint.x,
        cy: 1.2,
        cz: LEVEL1_LANDMARKS.midTrenchCheckpoint.z,
        count: 18,
        rBase: 6.5,
        rSpread: 5.5,
        speed: 3.8,
        palette: [0x5eead4, 0x38bdf8, 0xfef08a, 0x34d399],
      },
      {
        cx: 20.0,
        cy: 2.4,
        cz: -214.0,
        count: 16,
        rBase: 6.2,
        rSpread: 5.5,
        speed: 4.4,
        palette: [0x38bdf8, 0x818cf8, 0x22d3ee, 0xfbbf24],
      },
      // Level 2: Deep-Sea Bioluminescent Violet, Electric Magenta, Indigo & Abyssal Amber shoals inside Level 2 caverns
      {
        cx: 24.0,
        cy: -8.5,
        cz: -408.0,
        count: 18,
        rBase: 5.5,
        rSpread: 5.5,
        speed: 4.6,
        palette: [0xc084fc, 0xe879f9, 0x818cf8, 0xfbbf24],
      },
      {
        cx: 0.0,
        cy: -17.5,
        cz: LEVEL2_TOPOLOGY.chasmCheckpoint.z,
        count: 18,
        rBase: 6.5,
        rSpread: 5.5,
        speed: 4.1,
        palette: [0xa855f7, 0xf472b6, 0x60a5fa, 0xfde047],
      },
      {
        cx: 28.0,
        cy: -17.8,
        cz: -626.0,
        count: 16,
        rBase: 5.8,
        rSpread: 5.5,
        speed: 4.5,
        palette: [0xf43f5e, 0xc084fc, 0xfbbf24, 0x38bdf8],
      },
    ];

    const totalFish = shoalSpecs.reduce((sum, s) => sum + s.count, 0);

    // 1. Streamlined crystalline fish body (elongated tapered diamond along +Z/-Z)
    const bodyGeo = new THREE.OctahedronGeometry(0.28, 0);
    bodyGeo.scale(0.55, 0.72, 1.95);
    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xffffff,
      emissiveIntensity: 0.42,
      roughness: 0.18,
      metalness: 0.48,
      flatShading: true,
    });

    // 2. Forked crystal tail fin
    const tailGeo = new THREE.ConeGeometry(0.24, 0.56, 3);
    tailGeo.rotateX(Math.PI * 0.5);
    tailGeo.scale(0.32, 1.38, 1.0);
    const tailMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.85,
      toneMapped: false,
    });

    // 3. Glowing dorsal crystal fin
    const finGeo = new THREE.ConeGeometry(0.14, 0.46, 3);
    finGeo.scale(0.26, 1.0, 1.6);
    const finMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.78,
      toneMapped: false,
    });

    this.fishBodyInst = new THREE.InstancedMesh(bodyGeo, bodyMat, totalFish);
    this.fishTailInst = new THREE.InstancedMesh(tailGeo, tailMat, totalFish);
    this.fishFinInst = new THREE.InstancedMesh(finGeo, finMat, totalFish);
    this.fishBodyInst.frustumCulled = false;
    this.fishTailInst.frustumCulled = false;
    this.fishFinInst.frustumCulled = false;
    this.group.add(this.fishBodyInst, this.fishTailInst, this.fishFinInst);

    this._fishDummy = new THREE.Object3D();
    this._tailDummy = new THREE.Object3D();
    this._finDummy = new THREE.Object3D();
    const tmpColor = new THREE.Color();
    const tailColor = new THREE.Color();

    let idx = 0;
    for (const sh of shoalSpecs) {
      for (let i = 0; i < sh.count; i += 1) {
        const a = (i / sh.count) * Math.PI * 2 + Math.random() * 0.35;
        const r = sh.rBase + Math.random() * sh.rSpread;
        const y = sh.cy + (Math.random() - 0.5) * 6.5;
        const pos = new THREE.Vector3(sh.cx + Math.cos(a) * r, y, sh.cz + Math.sin(a) * r);
        const dirSign = i % 3 === 0 ? -1 : 1;
        const vel = new THREE.Vector3(
          -Math.sin(a) * sh.speed * dirSign,
          0,
          Math.cos(a) * sh.speed * dirSign
        );
        const scale = 0.72 + Math.random() * 0.62;

        const baseHex = sh.palette[i % sh.palette.length];
        const accentHex = sh.palette[(i + 1) % sh.palette.length];
        tmpColor.setHex(baseHex);
        tailColor.setHex(accentHex);
        this.fishBodyInst.setColorAt(idx, tmpColor);
        this.fishTailInst.setColorAt(idx, tailColor);
        this.fishFinInst.setColorAt(idx, tailColor);

        this.drifters.push({
          idx,
          pos,
          vel,
          cx: sh.cx,
          cz: sh.cz,
          orbitRadius: r,
          preferredY: y,
          speed: sh.speed * (0.85 + Math.random() * 0.3),
          dirSign,
          scale,
          phase: Math.random() * Math.PI * 2,
        });
        idx += 1;
      }
    }

    if (this.fishBodyInst.instanceColor) this.fishBodyInst.instanceColor.needsUpdate = true;
    if (this.fishTailInst.instanceColor) this.fishTailInst.instanceColor.needsUpdate = true;
    if (this.fishFinInst.instanceColor) this.fishFinInst.instanceColor.needsUpdate = true;
  }

  _buildCrystalMedusae() {
    // 24 Drifting Bioluminescent Silicate Medusae (Crystal Jellyfish) across Level 1 (2 draw calls!)
    const medusaZones = [
      { cx: 0, cy: 2.6, cz: -4, count: 5 },
      { cx: 34, cy: 3.4, cz: -72, count: 6 },
      { cx: LEVEL1_LANDMARKS.midTrenchCheckpoint.x, cy: 3.8, cz: LEVEL1_LANDMARKS.midTrenchCheckpoint.z, count: 6 },
      { cx: 20, cy: 4.8, cz: -214, count: 7 },
    ];
    const total = medusaZones.reduce((s, z) => s + z.count, 0);

    const bellGeo = new THREE.SphereGeometry(0.62, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.58);
    const bellMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.56,
      side: THREE.DoubleSide,
      toneMapped: false,
      depthWrite: false,
    });
    const tentGeo = new THREE.ConeGeometry(0.38, 1.85, 6, 1, true);
    tentGeo.rotateX(Math.PI);
    tentGeo.translate(0, -0.82, 0);
    const tentMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.34,
      wireframe: true,
      toneMapped: false,
      depthWrite: false,
    });

    this.medusaBellInst = new THREE.InstancedMesh(bellGeo, bellMat, total);
    this.medusaTentInst = new THREE.InstancedMesh(tentGeo, tentMat, total);
    this.medusaBellInst.frustumCulled = false;
    this.medusaTentInst.frustumCulled = false;
    this.group.add(this.medusaBellInst, this.medusaTentInst);

    const palette = [0x22d3ee, 0x34d399, 0x5eead4, 0xfef08a, 0x38bdf8];
    const tmpCol = new THREE.Color();
    let idx = 0;
    for (const z of medusaZones) {
      for (let i = 0; i < z.count; i += 1) {
        const a = (i / z.count) * Math.PI * 2 + Math.random() * 0.5;
        const r = 3.5 + Math.random() * 8.5;
        const baseX = z.cx + Math.cos(a) * r;
        const baseY = z.cy + (Math.random() - 0.5) * 4.5;
        const baseZ = z.cz + Math.sin(a) * r;
        const sc = 0.72 + Math.random() * 0.78;
        tmpCol.setHex(palette[idx % palette.length]);
        this.medusaBellInst.setColorAt(idx, tmpCol);
        tmpCol.setHex(palette[(idx + 2) % palette.length]);
        this.medusaTentInst.setColorAt(idx, tmpCol);
        this.medusae.push({
          idx,
          baseX,
          baseY,
          baseZ,
          scale: sc,
          phase: Math.random() * Math.PI * 2,
          driftR: 1.4 + Math.random() * 2.0,
          pulseSpeed: 1.6 + Math.random() * 0.8,
        });
        idx += 1;
      }
    }
    if (this.medusaBellInst.instanceColor) this.medusaBellInst.instanceColor.needsUpdate = true;
    if (this.medusaTentInst.instanceColor) this.medusaTentInst.instanceColor.needsUpdate = true;
  }

  _buildAbyssalMantas() {
    // 12 Graceful Overhead Bioluminescent Abyssal Mantas gliding beneath the vaulted ceilings of Level 2 caverns (2 draw calls!)
    const mantaSpecs = [
      { cx: 24, cy: -2.0, cz: -408, rx: 9.5, rz: 9.5, speed: 0.28, color: 0xc084fc },
      { cx: -34, cy: 0.8, cz: -424, rx: 9.0, rz: 9.0, speed: -0.25, color: 0x38bdf8 },
      { cx: 64, cy: -10.5, cz: -456, rx: 10.0, rz: 10.0, speed: 0.24, color: 0xfbbf24 },
      { cx: 12, cy: -9.5, cz: -496, rx: 10.5, rz: 10.5, speed: -0.26, color: 0x818cf8 },
      { cx: 0, cy: -10.5, cz: -562, rx: 10.0, rz: 10.0, speed: 0.24, color: 0x5eead4 },
      { cx: 28, cy: -10.5, cz: -626, rx: 10.0, rz: 10.0, speed: -0.25, color: 0xf472b6 },
    ];
    const total = mantaSpecs.length * 2;

    const wingGeo = new THREE.OctahedronGeometry(1.15, 0);
    wingGeo.scale(2.85, 0.16, 1.45);
    const wingMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.44,
      side: THREE.DoubleSide,
      toneMapped: false,
      depthWrite: false,
    });

    const tailGeo = new THREE.ConeGeometry(0.18, 4.4, 3);
    tailGeo.rotateX(Math.PI * 0.5);
    const tailMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.62,
      toneMapped: false,
      depthWrite: false,
    });

    this.mantaWingInst = new THREE.InstancedMesh(wingGeo, wingMat, total);
    this.mantaTailInst = new THREE.InstancedMesh(tailGeo, tailMat, total);
    this.mantaWingInst.frustumCulled = false;
    this.mantaTailInst.frustumCulled = false;
    this.group.add(this.mantaWingInst, this.mantaTailInst);

    const tmpCol = new THREE.Color();
    let idx = 0;
    for (const ms of mantaSpecs) {
      for (let pair = 0; pair < 2; pair += 1) {
        tmpCol.setHex(ms.color);
        this.mantaWingInst.setColorAt(idx, tmpCol);
        this.mantaTailInst.setColorAt(idx, tmpCol);
        this.mantas.push({
          idx,
          cx: ms.cx,
          cy: ms.cy + pair * 3.2,
          cz: ms.cz,
          rx: ms.rx + pair * 3.0,
          rz: ms.rz,
          speed: ms.speed * (pair === 0 ? 1.0 : 0.85),
          phase: pair * Math.PI + idx * 0.55,
          scale: 0.85 + pair * 0.32,
        });
        idx += 1;
      }
    }
    if (this.mantaWingInst.instanceColor) this.mantaWingInst.instanceColor.needsUpdate = true;
    if (this.mantaTailInst.instanceColor) this.mantaTailInst.instanceColor.needsUpdate = true;
  }

  isPlayerNearMonolith(playerPos) {
    const dx = playerPos.x - this.monolithPos.x;
    const dz = playerPos.z - this.monolithPos.z;
    const dy = playerPos.y - (this.monolithPos.y + 3.0);
    return Math.hypot(dx, dz) < 5.8 && Math.abs(dy) < 5.6;
  }

  triggerAttunePulse() {
    this._attunePulse = 1.0;
  }

  update(dt, elapsedTime, playerPos, { playerSpeed = 0, dashing = false, attacking = false } = {}) {
    // Monolith harmonic hover, rhythmic strobe & attunement pulse
    this._attunePulse = Math.max(0, this._attunePulse - dt * 1.1);
    const strobe = 0.5 + 0.5 * Math.sin(elapsedTime * (this.monolithLit ? 2.2 : 4.2));
    this.monolithSpire.rotation.y = elapsedTime * 0.52;
    this.monolithSpire.position.y = 3.1 + Math.sin(elapsedTime * 1.5) * 0.24;
    this.monolithRing.rotation.z = -elapsedTime * 0.78;
    this.monolithRing.scale.setScalar(1 + this._attunePulse * 0.65 + strobe * 0.08);
    this.spireMat.emissiveIntensity = 0.72 + strobe * (this.monolithLit ? 0.55 : 1.05) + this._attunePulse * 1.6;
    if (this.monolithLight) {
      this.monolithLight.intensity = 2.4 + strobe * (this.monolithLit ? 1.1 : 2.1);
    }
    this.checkpointBeacon?.update(elapsedTime);

    // Graceful schooling silicate crystal-fish swarms with sinuous tail-wag & reactive dash/slash scatter!
    const bd = this._fishDummy;
    const td = this._tailDummy;
    const fd = this._finDummy;
    const startleRadius = dashing || attacking || playerSpeed > 13.0 ? 10.5 : 6.2;
    const startleRadiusSq = startleRadius * startleRadius;
    const startleBoost = dashing || attacking ? 2.35 : playerSpeed > 13.0 ? 1.65 : 1.0;

    for (const d of this.drifters) {
      const p = d.pos;
      const ox = p.x - d.cx;
      const oz = p.z - d.cz;
      const toCenterAngle = Math.atan2(oz, ox);
      const tangentX = -Math.sin(toCenterAngle) * d.speed * d.dirSign;
      const tangentZ = Math.cos(toCenterAngle) * d.speed * d.dirSign;

      // Subtle figure-8 / wave modulation so schools shimmer organically
      const waveR = d.orbitRadius + Math.sin(elapsedTime * 0.65 + d.phase) * 2.2;
      const curR = Math.hypot(ox, oz) || 1;
      const radialCorrection = (waveR - curR) * 0.52;
      const pullX = (ox / curR) * radialCorrection;
      const pullZ = (oz / curR) * radialCorrection;
      const pullY = (d.preferredY + Math.sin(elapsedTime * 1.1 + d.phase) * 1.15 - p.y) * 1.1;

      d.vel.x += (tangentX + pullX - d.vel.x) * Math.min(1, dt * 2.2);
      d.vel.y += (pullY - d.vel.y) * Math.min(1, dt * 2.2);
      d.vel.z += (tangentZ + pullZ - d.vel.z) * Math.min(1, dt * 2.2);

      // Part smoothly (or burst outward on dash/slash!) when player swims through a shoal
      let startled = 0;
      const dx = p.x - playerPos.x;
      const dy = p.y - playerPos.y;
      const dz = p.z - playerPos.z;
      const distSq = dx * dx + dy * dy + dz * dz;
      if (distSq < startleRadiusSq && distSq > 0.01) {
        const dist = Math.sqrt(distSq);
        startled = (startleRadius - dist) / startleRadius;
        const flee = startled * 14.5 * startleBoost;
        d.vel.x += (dx / dist) * flee * dt;
        d.vel.y += (dy / dist) * flee * dt;
        d.vel.z += (dz / dist) * flee * dt;
      }

      p.addScaledVector(d.vel, dt);

      // Align fish nose along velocity vector + sinuous swimming wag (faster when startled!)
      const yaw = Math.atan2(d.vel.x, d.vel.z);
      const horiz = Math.hypot(d.vel.x, d.vel.z) || 0.01;
      const pitch = -Math.atan2(d.vel.y, horiz) * 0.65;
      const wagFreq = 9.5 + startled * 9.0;
      const wag = Math.sin(elapsedTime * wagFreq + d.phase) * (0.28 + startled * 0.16);
      const sc = d.scale;

      bd.position.copy(p);
      bd.rotation.set(pitch, yaw + wag * 0.22, wag * 0.14);
      bd.scale.setScalar(sc);
      bd.updateMatrix();
      this.fishBodyInst.setMatrixAt(d.idx, bd.matrix);

      // Forked tail trailing behind body with articulated wag
      const backX = -Math.sin(yaw) * 0.56 * sc;
      const backZ = -Math.cos(yaw) * 0.56 * sc;
      td.position.set(p.x + backX, p.y - d.vel.y * 0.03, p.z + backZ);
      td.rotation.set(pitch, yaw - wag * 1.15, 0);
      td.scale.setScalar(sc);
      td.updateMatrix();
      this.fishTailInst.setMatrixAt(d.idx, td.matrix);

      // Glowing dorsal crystal fin perched on top
      fd.position.set(p.x, p.y + 0.22 * sc, p.z);
      fd.rotation.set(pitch - 0.18, yaw + wag * 0.18, 0);
      fd.scale.setScalar(sc);
      fd.updateMatrix();
      this.fishFinInst.setMatrixAt(d.idx, fd.matrix);
    }

    this.fishBodyInst.instanceMatrix.needsUpdate = true;
    this.fishTailInst.instanceMatrix.needsUpdate = true;
    this.fishFinInst.instanceMatrix.needsUpdate = true;

    // Level 1 Drifting Bioluminescent Crystal Medusae (rhythmic bell contraction)
    if (this.medusaBellInst && this.medusaTentInst) {
      for (const m of this.medusae) {
        const pulse = Math.sin(elapsedTime * m.pulseSpeed + m.phase);
        const mx = m.baseX + Math.sin(elapsedTime * 0.42 + m.phase) * m.driftR;
        const mz = m.baseZ + Math.cos(elapsedTime * 0.36 + m.phase) * m.driftR;
        const my = m.baseY + Math.sin(elapsedTime * 0.65 + m.phase) * 1.35 + pulse * 0.22;
        const radScale = m.scale * (1.0 + pulse * 0.16);
        const vertScale = m.scale * (1.0 - pulse * 0.18);

        bd.position.set(mx, my, mz);
        bd.rotation.set(Math.sin(elapsedTime * 0.5 + m.phase) * 0.12, elapsedTime * 0.25 + m.phase, 0);
        bd.scale.set(radScale, vertScale, radScale);
        bd.updateMatrix();
        this.medusaBellInst.setMatrixAt(m.idx, bd.matrix);

        td.position.set(mx, my, mz);
        td.rotation.set(
          Math.sin(elapsedTime * 1.1 + m.phase) * 0.16,
          elapsedTime * 0.25 + m.phase,
          Math.cos(elapsedTime * 0.9 + m.phase) * 0.14
        );
        td.scale.set(m.scale * 0.92, m.scale * (1.0 + pulse * 0.14), m.scale * 0.92);
        td.updateMatrix();
        this.medusaTentInst.setMatrixAt(m.idx, td.matrix);
      }
      this.medusaBellInst.instanceMatrix.needsUpdate = true;
      this.medusaTentInst.instanceMatrix.needsUpdate = true;
    }

    // Level 2 Colossal Overhead Abyssal Mantas (majestic gliding sweeps)
    if (this.mantaWingInst && this.mantaTailInst) {
      for (const mn of this.mantas) {
        const a = elapsedTime * mn.speed + mn.phase;
        const x = mn.cx + Math.cos(a) * mn.rx;
        const z = mn.cz + Math.sin(a) * mn.rz;
        const y = mn.cy + Math.sin(elapsedTime * 0.9 + mn.phase) * 1.6;
        const vx = -Math.sin(a) * mn.rx * mn.speed;
        const vz = Math.cos(a) * mn.rz * mn.speed;
        const yaw = Math.atan2(vx, vz);
        const flap = Math.sin(elapsedTime * 2.4 + mn.phase);

        bd.position.set(x, y, z);
        bd.rotation.set(flap * 0.12, yaw, -Math.sign(mn.speed) * 0.18 + flap * 0.1);
        bd.scale.set(mn.scale * (1.0 + flap * 0.08), mn.scale, mn.scale);
        bd.updateMatrix();
        this.mantaWingInst.setMatrixAt(mn.idx, bd.matrix);

        const backX = -Math.sin(yaw) * 2.4 * mn.scale;
        const backZ = -Math.cos(yaw) * 2.4 * mn.scale;
        td.position.set(x + backX, y - 0.12, z + backZ);
        td.rotation.set(0, yaw + Math.sin(elapsedTime * 3.2 + mn.phase) * 0.2, 0);
        td.scale.setScalar(mn.scale);
        td.updateMatrix();
        this.mantaTailInst.setMatrixAt(mn.idx, td.matrix);
      }
      this.mantaWingInst.instanceMatrix.needsUpdate = true;
      this.mantaTailInst.instanceMatrix.needsUpdate = true;
    }
  }
}
