/**
 * AlienFlora — Non-Hostile Silicon-Based Flora
 *
 *  - PiezoFronds: swaying crystalline kelp clusters reacting to fluid currents & player wake
 *  - SilicaSpireCorals: reactive bioluminescent crystal blooms that chime & flare when swept
 *  - ThermalVents: abyssal mineral chimneys emitting rising glowing silicate plumes
 */

import * as THREE from 'three';

export class AlienFlora {
  constructor() {
    this.group = new THREE.Group();
    this.fronds = [];
    this.corals = [];
    this.ventParticles = [];

    this._buildPiezoFronds();
    this._buildSilicaCorals();
    this._buildThermalVents();
  }

  _buildPiezoFronds() {
    const frondGeo = new THREE.ConeGeometry(0.22, 4.4, 5, 4);
    frondGeo.translate(0, 2.2, 0);

    const frondMat = new THREE.MeshStandardMaterial({
      color: 0x0f3b4c,
      emissive: 0x0e7490,
      emissiveIntensity: 0.45,
      roughness: 0.28,
      metalness: 0.35,
      transparent: true,
      opacity: 0.86,
    });

    const clusterCenters = [
      [-14, -6.4, 8],
      [-11, -6.4, -7],
      [13, -6.4, 9],
      [15, -6.4, -6],
      [-4, -6.4, -14],
      [6, -6.4, 15],
    ];

    for (const [cx, cy, cz] of clusterCenters) {
      for (let i = 0; i < 6; i += 1) {
        const mesh = new THREE.Mesh(frondGeo, frondMat);
        const a = (i / 6) * Math.PI * 2 + Math.random() * 0.4;
        const r = 0.6 + Math.random() * 2.2;
        mesh.position.set(cx + Math.cos(a) * r, cy, cz + Math.sin(a) * r);
        const hScale = 0.65 + Math.random() * 0.9;
        mesh.scale.set(0.8 + Math.random() * 0.4, hScale, 0.8 + Math.random() * 0.4);
        this.group.add(mesh);
        this.fronds.push({
          mesh,
          phase: Math.random() * Math.PI * 2,
          wakeBendX: 0,
          wakeBendZ: 0,
        });
      }
    }
  }

  _buildSilicaCorals() {
    const coralPositions = [
      [-6.5, -5.8, 9.5],
      [7.8, -5.8, 7.2],
      [-12.5, -5.8, -1.5],
      [11.4, -5.8, -10.2],
      [1.8, -5.8, -4.5],
      [-3.5, 4.9, -9.8],
    ];

    const spireGeo = new THREE.OctahedronGeometry(0.65, 0);

    coralPositions.forEach((p, idx) => {
      const mat = new THREE.MeshStandardMaterial({
        color: 0x164e63,
        emissive: idx % 2 === 0 ? 0x22d3ee : 0x34d399,
        emissiveIntensity: 0.45,
        roughness: 0.22,
        metalness: 0.42,
      });
      const mesh = new THREE.Mesh(spireGeo, mat);
      mesh.position.set(p[0], p[1], p[2]);
      mesh.scale.set(0.7, 1.8, 0.7);
      this.group.add(mesh);
      this.corals.push({
        mesh,
        mat,
        glow: 0,
        chimeCooldown: 0,
        pitchMult: 0.8 + idx * 0.14,
      });
    });
  }

  _buildThermalVents() {
    const ventPositions = [
      [-16, -6.5, -12],
      [16, -6.5, 2],
      [-2, -6.5, 19],
    ];
    const chimneyGeo = new THREE.CylinderGeometry(0.7, 1.5, 2.2, 7);
    const chimneyMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      emissive: 0x0f172a,
      roughness: 0.8,
      metalness: 0.2,
    });
    const moteGeo = new THREE.OctahedronGeometry(0.16, 0);
    const moteMat = new THREE.MeshBasicMaterial({
      color: 0x5eead4,
      transparent: true,
      opacity: 0.65,
      toneMapped: false,
    });

    for (const [vx, vy, vz] of ventPositions) {
      const chimney = new THREE.Mesh(chimneyGeo, chimneyMat);
      chimney.position.set(vx, vy + 1.0, vz);
      this.group.add(chimney);

      for (let i = 0; i < 6; i += 1) {
        const mote = new THREE.Mesh(moteGeo, moteMat);
        mote.position.set(
          vx + (Math.random() - 0.5) * 0.9,
          vy + 2.0 + Math.random() * 9.0,
          vz + (Math.random() - 0.5) * 0.9
        );
        this.group.add(mote);
        this.ventParticles.push({
          mesh: mote,
          baseX: vx,
          baseY: vy + 2.0,
          baseZ: vz,
          speed: 1.4 + Math.random() * 1.1,
          phase: Math.random() * Math.PI * 2,
        });
      }
    }
  }

  update(dt, elapsedTime, playerPos, playerSpeed, audio) {
    // 1. Swaying piezo-fronds + reactive bend away from player wake
    for (const f of this.fronds) {
      const dx = f.mesh.position.x - playerPos.x;
      const dz = f.mesh.position.z - playerPos.z;
      const distSq = dx * dx + dz * dz;
      if (distSq < 18 && distSq > 0.01) {
        const dist = Math.sqrt(distSq);
        const push = ((4.2 - dist) / 4.2) * (0.18 + Math.min(playerSpeed, 14) * 0.025);
        f.wakeBendX += ((dx / dist) * push - f.wakeBendX) * Math.min(1, dt * 6);
        f.wakeBendZ += ((dz / dist) * push - f.wakeBendZ) * Math.min(1, dt * 6);
      } else {
        f.wakeBendX *= Math.exp(-3.5 * dt);
        f.wakeBendZ *= Math.exp(-3.5 * dt);
      }

      f.mesh.rotation.z = Math.sin(elapsedTime * 1.15 + f.phase) * 0.14 - f.wakeBendX;
      f.mesh.rotation.x = Math.cos(elapsedTime * 0.92 + f.phase) * 0.12 + f.wakeBendZ;
    }

    // 2. Reactive bioluminescent silica corals
    for (const c of this.corals) {
      c.chimeCooldown = Math.max(0, c.chimeCooldown - dt);
      const dist = c.mesh.position.distanceTo(playerPos);
      if (dist < 3.6) {
        c.glow = Math.min(1, c.glow + dt * 4.5);
        if (c.chimeCooldown <= 0) {
          c.chimeCooldown = 1.8;
          audio?.playFloraChime(c.pitchMult);
        }
      } else {
        c.glow = Math.max(0, c.glow - dt * 1.4);
      }
      c.mat.emissiveIntensity = 0.42 + c.glow * 1.45;
      c.mesh.rotation.y = elapsedTime * 0.25;
    }

    // 3. Rising mineral plumes from thermal vents
    for (const vp of this.ventParticles) {
      vp.mesh.position.y += vp.speed * dt;
      vp.mesh.position.x = vp.baseX + Math.sin(elapsedTime * 1.3 + vp.phase) * 0.55;
      vp.mesh.position.z = vp.baseZ + Math.cos(elapsedTime * 1.1 + vp.phase) * 0.55;
      if (vp.mesh.position.y > vp.baseY + 11.5) {
        vp.mesh.position.y = vp.baseY;
      }
    }
  }
}
