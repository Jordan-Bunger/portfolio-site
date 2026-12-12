/**
 * AlienFlora — Non-Hostile Silicon-Based Flora
 *
 *  - PiezoFronds: swaying crystalline kelp clusters reacting to fluid currents & player wake
 *  - SilicaSpireCorals: reactive bioluminescent crystal blooms that chime & flare when swept
 *  - ThermalVents: abyssal mineral chimneys emitting rising glowing silicate plumes
 */

import * as THREE from 'three';
import { LEVEL1_DUNGEON_GRAPH, LEVEL2_DUNGEON_GRAPH } from '../data/dungeonGraph.js';

export class AlienFlora {
  constructor() {
    this.group = new THREE.Group();
    this.fronds = [];
    this.corals = [];
    this.ventParticles = [];
    this.tubeCaps = [];

    this._buildPiezoFronds();
    this._buildSilicaCorals();
    this._buildThermalVents();
    this._buildInstancedFanCorals();
    this._buildLevel2HydrothermalFlora();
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
      // Attunement Shallows Grotto
      [-12, -6.2, 8],
      [12, -6.2, 9],
      [-11, -6.2, -10],
      [11, -6.2, -12],
      // Kelp Fork Cavern & East Sunlight Alcove
      [25, -6.2, -66],
      [42, -6.2, -64],
      [28, -6.2, -80],
      [62, -1.5, -92],
      // Mid-Trench Hub Cavern
      [-16, -6.2, -132],
      [-35, -6.2, -146],
      // Sunken Keystone Vault
      [-55, -10.5, -90],
      [-71, -10.5, -98],
      // Thermal Canyon Vault & Sentinel Vault
      [10, -5.2, -206],
      [29, -5.2, -220],
      [-10, -6.2, -250],
      [10, -6.2, -258],
    ];

    for (const [cx, cy, cz] of clusterCenters) {
      for (let i = 0; i < 5; i += 1) {
        const mesh = new THREE.Mesh(frondGeo, frondMat);
        const a = (i / 5) * Math.PI * 2 + Math.random() * 0.4;
        const r = 0.6 + Math.random() * 2.2;
        mesh.position.set(cx + Math.cos(a) * r, cy, cz + Math.sin(a) * r);
        const hScale = 0.75 + Math.random() * 1.15;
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
      [-9.5, -5.8, -28.0],
      [8.5, -5.8, -58.0],
      [-2.5, -5.8, -88.0],
      [11.0, -5.8, -104.0],
      [-7.5, -5.8, -142.0],
      [8.0, -5.8, -154.0],
      [9.5, -5.8, -196.0],
      [-9.5, -5.8, -228.0],
      [-4.2, 4.1, -254.0],
      [4.2, 4.1, -258.0],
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
      [-14, -6.5, -16],
      [12, -6.5, -62],
      [-11, -6.5, -112],
      [12, -6.5, -182],
      [-13, -6.5, -236],
      [14, -6.5, -264],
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

  _buildInstancedFanCorals() {
    // 52 Instanced Glowing Crystalline Fan-Corals decorating Level 1 shelves & corridor edges (1 draw call!)
    const fanGeo = new THREE.CircleGeometry(1.15, 7, 0, Math.PI);
    const fanMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.62,
      side: THREE.DoubleSide,
      toneMapped: false,
      depthWrite: false,
    });
    const palette = [0x22d3ee, 0x34d399, 0x5eead4, 0xfde047, 0x38bdf8];
    const dummy = new THREE.Object3D();
    const entries = [];

    for (let i = 0; i < LEVEL1_DUNGEON_GRAPH.chambers.length; i += 1) {
      const ch = LEVEL1_DUNGEON_GRAPH.chambers[i];
      const floorY = ch.floorY ?? -6.2;
      for (let k = 0; k < 6; k += 1) {
        const a = (k / 6) * Math.PI * 2 + i * 0.4;
        const rX = ch.rx * 0.62;
        const rZ = ch.rz * 0.62;
        dummy.position.set(
          ch.center[0] + Math.cos(a) * rX,
          floorY + 0.05,
          ch.center[2] + Math.sin(a) * rZ
        );
        const sc = 0.72 + ((i * 3 + k) % 4) * 0.28;
        dummy.scale.set(sc * 1.15, sc * 1.35, sc);
        dummy.rotation.set(0.15, a + Math.PI * 0.5, ((k % 2) - 0.5) * 0.24);
        dummy.updateMatrix();
        entries.push({
          matrix: dummy.matrix.clone(),
          color: palette[(i + k) % palette.length],
        });
      }
    }

    const fanInst = new THREE.InstancedMesh(fanGeo, fanMat, entries.length);
    const tmpCol = new THREE.Color();
    entries.forEach((e, idx) => {
      fanInst.setMatrixAt(idx, e.matrix);
      tmpCol.setHex(e.color);
      fanInst.setColorAt(idx, tmpCol);
    });
    fanInst.instanceMatrix.needsUpdate = true;
    if (fanInst.instanceColor) fanInst.instanceColor.needsUpdate = true;
    this.group.add(fanInst);
  }

  _buildLevel2HydrothermalFlora() {
    // 48 Instanced Level 2 Hydrothermal Tube-Worms & Spore-Lantern Polyps guiding the dark Fracture Chasm (2 draw calls!)
    const stalkGeo = new THREE.CylinderGeometry(0.12, 0.24, 1.9, 6);
    stalkGeo.translate(0, 0.95, 0);
    const stalkMat = new THREE.MeshStandardMaterial({
      color: 0x1a102c,
      emissive: 0x3b0764,
      emissiveIntensity: 0.4,
      roughness: 0.55,
      metalness: 0.35,
      flatShading: true,
    });
    const capGeo = new THREE.OctahedronGeometry(0.28, 0);
    const capMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.88,
      toneMapped: false,
    });

    const palette = [0xfbbf24, 0xc084fc, 0xe879f9, 0xf59e0b];
    const dummy = new THREE.Object3D();
    const stalks = [];

    for (let i = 0; i < LEVEL2_DUNGEON_GRAPH.chambers.length; i += 1) {
      const ch = LEVEL2_DUNGEON_GRAPH.chambers[i];
      const floorY = ch.floorY ?? -25.0;
      for (let k = 0; k < 4; k += 1) {
        const a = (k / 4) * Math.PI * 2 + i * 0.65;
        const x = ch.center[0] + Math.cos(a) * ch.rx * 0.66;
        const z = ch.center[2] + Math.sin(a) * ch.rz * 0.66;
        const hScale = 0.72 + ((i * 5 + k) % 4) * 0.32;
        dummy.position.set(x, floorY, z);
        dummy.scale.set(0.9, hScale, 0.9);
        dummy.rotation.set((k - 0.5) * 0.16, a, Math.cos(a) * 0.14);
        dummy.updateMatrix();
        stalks.push({
          matrix: dummy.matrix.clone(),
          capPos: new THREE.Vector3(x + Math.cos(a) * 0.14, floorY + 1.9 * hScale + 0.14, z),
          scale: 0.75 + ((i + k) % 3) * 0.25,
          phase: i * 0.7 + k * 1.9,
          color: palette[(i + k) % palette.length],
        });
      }
    }

    const stalkInst = new THREE.InstancedMesh(stalkGeo, stalkMat, stalks.length);
    this.tubeCapInst = new THREE.InstancedMesh(capGeo, capMat, stalks.length);
    this.tubeCapInst.frustumCulled = false;
    const tmpCol = new THREE.Color();
    stalks.forEach((st, idx) => {
      stalkInst.setMatrixAt(idx, st.matrix);
      tmpCol.setHex(st.color);
      this.tubeCapInst.setColorAt(idx, tmpCol);
      this.tubeCaps.push({ idx, pos: st.capPos, scale: st.scale, phase: st.phase });
    });
    stalkInst.instanceMatrix.needsUpdate = true;
    if (this.tubeCapInst.instanceColor) this.tubeCapInst.instanceColor.needsUpdate = true;
    this.group.add(stalkInst, this.tubeCapInst);
    this._capDummy = new THREE.Object3D();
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

    // 4. Pulsing Level 2 hydrothermal spore-lantern caps
    if (this.tubeCapInst && this._capDummy) {
      const d = this._capDummy;
      for (const tc of this.tubeCaps) {
        const pulse = 1.0 + Math.sin(elapsedTime * 2.4 + tc.phase) * 0.2;
        d.position.set(tc.pos.x, tc.pos.y + Math.sin(elapsedTime * 1.6 + tc.phase) * 0.08, tc.pos.z);
        d.rotation.set(0, elapsedTime * 0.9 + tc.phase, 0);
        d.scale.setScalar(tc.scale * pulse);
        d.updateMatrix();
        this.tubeCapInst.setMatrixAt(tc.idx, d.matrix);
      }
      this.tubeCapInst.instanceMatrix.needsUpdate = true;
    }
  }
}
