/**
 * P8.2 3D Renderer: Unordered Set Clouds (up to 1000+ GPU-instanced points)
 * & Structure-Aware 3D Hasse Lattices (3D prime/product grids, Permutohedra & graded rings)
 */

import * as THREE from 'three';
import { ORDERS_SETS_PLUGIN_ID, analyzePoset } from '../../math/structures/ordersSetsPlugin.js';

export const ordersSetsRenderer = {
  structureId: ORDERS_SETS_PLUGIN_ID,

  buildModel(instance, { scale = 1.0, interactive = true } = {}) {
    const group = new THREE.Group();
    group.scale.setScalar(scale);
    const d = instance?.data || {};
    const elements = d.elements || [];
    const covers = d.covers || [];
    const analysis = d.analysis || analyzePoset(elements, covers);
    const disposables = [];
    const hitTargets = [];
    const nodeItems = [];
    const rankRings = [];

    const track = (r) => {
      if (r && typeof r.dispose === 'function') disposables.push(r);
      return r;
    };

    const n = elements.length;
    const positions = new Array(n);

    // 1. LARGE UNORDERED SET CLOUD (1..1000 points via GPU InstancedMesh!)
    if (d.kind === 'set' && n > 32) {
      const shell = new THREE.Mesh(
        track(new THREE.SphereGeometry(1.85, 32, 24)),
        track(
          new THREE.MeshPhysicalMaterial({
            color: 0x0ea5e9,
            emissive: 0x082f49,
            emissiveIntensity: 0.24,
            roughness: 0.2,
            transparent: true,
            opacity: 0.12,
            depthWrite: false,
            side: THREE.DoubleSide,
          })
        )
      );
      shell.userData = { isStructureBody: true };
      group.add(shell);
      if (interactive) hitTargets.push(shell);

      const ptRadius = n >= 400 ? 0.042 : n >= 120 ? 0.062 : 0.088;
      const geo = track(new THREE.OctahedronGeometry(ptRadius, 0));
      const mat = track(
        new THREE.MeshStandardMaterial({
          color: 0x7dd3fc,
          emissive: 0x0284c7,
          emissiveIntensity: 0.65,
          roughness: 0.22,
          metalness: 0.25,
        })
      );
      const inst = new THREE.InstancedMesh(geo, mat, n);
      const dummy = new THREE.Object3D();
      const col = new THREE.Color();
      const goldenAngle = Math.PI * (3 - Math.sqrt(5));

      for (let i = 0; i < n; i += 1) {
        // Volumetric Fibonacci ball so 1000 points fill the 3D set evenly without z-fighting
        const frac = (i + 0.5) / n;
        const rShell = Math.cbrt(frac) * 1.62;
        const y = 1 - 2 * frac;
        const ringR = Math.sqrt(Math.max(0, 1 - y * y));
        const theta = goldenAngle * i;
        dummy.position.set(Math.cos(theta) * ringR * rShell, y * rShell, Math.sin(theta) * ringR * rShell);
        dummy.rotation.set(i * 0.2, i * 0.3, 0);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);

        col.setHSL((0.52 + frac * 0.38) % 1, 0.85, 0.62);
        inst.setColorAt(i, col);
      }
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      inst.userData = { isStructureBody: true };
      group.add(inst);
      if (interactive) hitTargets.push(inst);

      return {
        group,
        hitTargets,
        updateVisuals({ elapsedTime = 0, activeRow = -1, pulseEnergy = 0 } = {}) {
          inst.rotation.y = elapsedTime * 0.22;
          inst.rotation.x = Math.sin(elapsedTime * 0.18) * 0.14;
          const s = 1 + (activeRow >= 0 ? 0.06 : 0) + pulseEnergy * 0.08;
          inst.scale.setScalar(s);
          mat.emissiveIntensity = activeRow >= 0 ? 1.1 : 0.62 + pulseEnergy * 0.3;
        },
        dispose() {
          for (const r of disposables) r.dispose();
        },
      };
    }

    // 2. COMPUTE POSITIONS BASED ON STRUCTURE LAYOUT HINT
    if (d.kind === 'set' || covers.length === 0) {
      const shell = new THREE.Mesh(
        track(new THREE.SphereGeometry(1.55, 32, 24)),
        track(
          new THREE.MeshPhysicalMaterial({
            color: 0x0ea5e9,
            emissive: 0x082f49,
            emissiveIntensity: 0.26,
            roughness: 0.2,
            transparent: true,
            opacity: 0.16,
            depthWrite: false,
            side: THREE.DoubleSide,
          })
        )
      );
      shell.userData = { isStructureBody: true };
      group.add(shell);
      if (interactive) hitTargets.push(shell);

      const goldenAngle = Math.PI * (3 - Math.sqrt(5));
      for (let i = 0; i < n; i += 1) {
        const y = n === 1 ? 0 : 1 - (i / Math.max(1, n - 1)) * 2;
        const r = Math.sqrt(Math.max(0, 1 - y * y));
        const theta = goldenAngle * i;
        positions[i] = new THREE.Vector3(Math.cos(theta) * r * 1.05, y * 1.05, Math.sin(theta) * r * 1.05);
      }
    } else if (d.layoutHint === 'grid-3d' && Array.isArray(d.gridCoords) && d.gridCoords.length === n) {
      // Exact 3D Cartesian lattice (C_a × C_b × C_c or 2/3-prime Divisor Lattice D_n!)
      let maxX = 1;
      let maxY = 1;
      let maxZ = 1;
      for (const [gx, gy, gz] of d.gridCoords) {
        maxX = Math.max(maxX, gx);
        maxY = Math.max(maxY, gy);
        maxZ = Math.max(maxZ, gz);
      }
      const span = 2.6;
      for (let i = 0; i < n; i += 1) {
        const [gx, gy, gz] = d.gridCoords[i];
        const nx = maxX > 0 ? gx / maxX - 0.5 : 0;
        const ny = maxY > 0 ? gy / maxY - 0.5 : 0;
        const nz = maxZ > 0 ? gz / maxZ - 0.5 : 0;
        // Tilt slightly so bottom ⊥ sits lower and top ⊤ sits higher!
        positions[i] = new THREE.Vector3(
          (nx - nz * 0.55) * span,
          (nx + ny + nz) * (span * 0.38),
          (nz + nx * 0.45) * span * 0.8
        );
      }
    } else {
      // Graded 3D Hasse rings (Boolean B_n, Permutohedron S_4, Young Y_n, Crown, Chain, etc.)
      const numRanks = Math.max(1, analysis.levels.length);
      const spanY = Math.min(3.3, Math.max(1.6, (numRanks - 1) * 0.65));

      analysis.levels.forEach((levelNodes, lvIdx) => {
        const y = numRanks === 1 ? 0 : -spanY * 0.5 + (lvIdx / (numRanks - 1)) * spanY;
        const count = levelNodes.length;
        const radius = count === 1 ? 0 : Math.min(1.85, 0.58 + Math.sqrt(count) * 0.34);

        if (count > 1 && numRanks <= 14) {
          const pts = [];
          for (let s = 0; s <= 48; s += 1) {
            const a = (s / 48) * Math.PI * 2;
            pts.push(new THREE.Vector3(Math.cos(a) * radius, y, Math.sin(a) * radius));
          }
          const ringMat = track(new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.2 }));
          const ring = new THREE.Line(track(new THREE.BufferGeometry().setFromPoints(pts)), ringMat);
          ring.raycast = () => {};
          group.add(ring);
          rankRings.push({ rank: lvIdx, mat: ringMat });
        }

        levelNodes.forEach((nodeIdx, posInRank) => {
          const angle = (posInRank / Math.max(1, count)) * Math.PI * 2 + lvIdx * 0.42;
          positions[nodeIdx] = new THREE.Vector3(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
        });
      });
    }

    // Draw Hasse cover edges cleanly in 1 draw call
    const edgePts = [];
    for (const [u, v] of covers) {
      if (positions[u] && positions[v]) edgePts.push(positions[u], positions[v]);
    }
    if (edgePts.length >= 2) {
      const lines = new THREE.LineSegments(
        track(new THREE.BufferGeometry().setFromPoints(edgePts)),
        track(
          new THREE.LineBasicMaterial({
            color: 0x7dd3fc,
            transparent: true,
            opacity: covers.length > 90 ? 0.38 : 0.65,
          })
        )
      );
      lines.raycast = () => {};
      group.add(lines);
    }

    const maxRank = Math.max(1, analysis.levels.length - 1);
    const nodeRadius = n > 60 ? 0.08 : n > 28 ? 0.11 : 0.165;
    const nodeGeo = track(new THREE.IcosahedronGeometry(nodeRadius, 0));

    // Use InstancedMesh for large lattices (>48 nodes) so 125-node cubes & 64-node B_6 stay 60fps!
    if (n > 48) {
      const instMat = track(
        new THREE.MeshStandardMaterial({
          color: 0xffffff,
          emissive: 0x0284c7,
          emissiveIntensity: 0.55,
          roughness: 0.22,
          metalness: 0.25,
        })
      );
      const inst = new THREE.InstancedMesh(nodeGeo, instMat, n);
      const dummy = new THREE.Object3D();
      const col = new THREE.Color();
      for (let i = 0; i < n; i += 1) {
        const r = analysis.rank[i] ?? 0;
        dummy.position.copy(positions[i] || new THREE.Vector3());
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
        col.setHSL(((0.56 - (r / maxRank) * 0.42) + 1) % 1, 0.84, 0.6);
        inst.setColorAt(i, col);
      }
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      inst.userData = { isStructureBody: true };
      group.add(inst);
      if (interactive) hitTargets.push(inst);

      return {
        group,
        hitTargets,
        updateVisuals({ activeRow = -1, pulseEnergy = 0 } = {}) {
          instMat.emissiveIntensity = activeRow >= 0 ? 1.1 : 0.55 + pulseEnergy * 0.35;
          for (const ring of rankRings) {
            ring.mat.opacity = ring.rank === activeRow ? 0.85 : 0.2;
          }
        },
        dispose() {
          for (const r of disposables) r.dispose();
        },
      };
    }

    for (let i = 0; i < n; i += 1) {
      const r = analysis.rank[i] ?? 0;
      const col = new THREE.Color().setHSL(((0.56 - (r / maxRank) * 0.42) + 1) % 1, 0.84, 0.6);
      const mat = track(
        new THREE.MeshStandardMaterial({
          color: col,
          emissive: col.clone(),
          emissiveIntensity: 0.5,
          roughness: 0.2,
          metalness: 0.28,
        })
      );
      const mesh = new THREE.Mesh(nodeGeo, mat);
      mesh.position.copy(positions[i] || new THREE.Vector3());
      mesh.userData = { isStructureBody: true, elementIndex: i };
      group.add(mesh);
      if (interactive) hitTargets.push(mesh);
      nodeItems.push({ nodeIndex: i, rank: r, mesh, mat });
    }

    const tmpScale = new THREE.Vector3();
    return {
      group,
      hitTargets,
      updateVisuals({ elapsedTime = 0, activeRow = -1, activeVertices = [], pulseEnergy = 0 } = {}) {
        const activeVertSet = new Set(activeVertices || []);
        for (const item of nodeItems) {
          const isLit = activeVertSet.has(item.nodeIndex % 16) || item.rank === activeRow;
          const s = isLit ? 1.38 : 1.0 + Math.sin(elapsedTime * 2 + item.nodeIndex) * 0.04;
          tmpScale.set(s, s, s);
          item.mesh.scale.lerp(tmpScale, 0.18);
          item.mesh.rotation.y = elapsedTime * 0.5 + item.nodeIndex * 0.2;
          item.mat.emissiveIntensity = isLit ? 1.55 : 0.45 + pulseEnergy * 0.35;
        }
        for (const ring of rankRings) {
          ring.mat.opacity = ring.rank === activeRow ? 0.85 : 0.2;
        }
      },
      dispose() {
        for (const r of disposables) r.dispose();
      },
    };
  },
};
