/**
 * Bespoke 3D Topic Renderer #1 (Wave 1 Flagship):
 * SQL Joins & Execution Plans (`sql-query-internals/joins-execution-plans`)
 *
 * Visualizes:
 * - Left Relation (`orders`) stacked tuple prisms on the left flank
 * - Right Relation (`customers`) stacked tuple prisms on the right flank
 * - Central Join Engine that physically morphs between:
 *     0: Nested Loop Dual-Cursor Scanner
 *     1: 4-Bucket Hash Join Ring (with glowing Disk Spill Vortex when hash > work_mem!)
 *     2: Sort-Merge Twin Sorted Rails
 * - Animated Bezier match arcs + output tuple emitter column synced to current execution step
 */

import * as THREE from 'three';
import { createSubBloomLabelSprite, disposeObject3D } from '../sharedPrimitives.js';

const KEY_COLORS = [0x38bdf8, 0x22d3ee, 0xa78bfa, 0x34d399, 0xfbbf24, 0xf472b6, 0xfb923c];

export function createJoinsExecutionPlansRenderer() {
  const root = new THREE.Group();
  let dynamicGroup = null;
  let animHandles = {
    operatorCore: null,
    spillVortex: null,
    matchArcs: [],
    leftBlocks: [],
    rightBlocks: [],
    outputBlocks: [],
    stepPhase: 'scan',
    spilled: false,
  };

  function rebuild(sim, stepIndex = 0) {
    if (dynamicGroup) {
      root.remove(dynamicGroup);
      disposeObject3D(dynamicGroup);
    }
    dynamicGroup = new THREE.Group();
    root.add(dynamicGroup);

    const step = sim?.steps?.[stepIndex] || sim?.steps?.[0] || { visualPhase: 'scan' };
    const phase = step.visualPhase || 'scan';
    const leftCount = Math.min(sim.leftTuples.length, 16);
    const rightCount = Math.min(sim.rightTuples.length, 16);

    const leftBlocks = [];
    const rightBlocks = [];
    const outputBlocks = [];
    const matchArcs = [];

    // 1. Left Table Tower (`orders`)
    const tupleGeo = new THREE.BoxGeometry(0.46, 0.14, 0.34);
    for (let i = 0; i < leftCount; i += 1) {
      const tuple = sim.leftTuples[i];
      const col = KEY_COLORS[tuple.key % KEY_COLORS.length];
      const mat = new THREE.MeshStandardMaterial({
        color: col,
        emissive: col,
        emissiveIntensity: phase === 'scan' || phase === 'build' ? 0.55 : 0.2,
        roughness: 0.32,
        metalness: 0.2,
      });
      const mesh = new THREE.Mesh(tupleGeo, mat);
      const y = -1.15 + (i / Math.max(1, leftCount - 1)) * 2.2;
      mesh.position.set(-2.35, y, (i % 2 === 0 ? -0.18 : 0.18));
      dynamicGroup.add(mesh);
      leftBlocks.push({ mesh, tuple, basePos: mesh.position.clone() });
    }
    const leftLbl = createSubBloomLabelSprite(`orders (${sim.leftRows})`, {
      subtext: 'Build / Outer',
      accent: '#22d3ee',
      scale: 0.85,
    });
    leftLbl.position.set(-2.35, 1.48, 0);
    dynamicGroup.add(leftLbl);

    // 2. Right Table Tower (`customers`)
    for (let j = 0; j < rightCount; j += 1) {
      const tuple = sim.rightTuples[j];
      const col = KEY_COLORS[tuple.key % KEY_COLORS.length];
      const mat = new THREE.MeshStandardMaterial({
        color: col,
        emissive: col,
        emissiveIntensity: phase === 'probe' || phase === 'scan' ? 0.52 : 0.2,
        roughness: 0.32,
        metalness: 0.2,
      });
      const mesh = new THREE.Mesh(tupleGeo, mat);
      const y = -1.15 + (j / Math.max(1, rightCount - 1)) * 2.2;
      mesh.position.set(2.35, y, (j % 2 === 0 ? 0.18 : -0.18));
      dynamicGroup.add(mesh);
      rightBlocks.push({ mesh, tuple, basePos: mesh.position.clone() });
    }
    const rightLbl = createSubBloomLabelSprite(`customers (${sim.rightRows})`, {
      subtext: 'Probe / Inner',
      accent: '#a78bfa',
      scale: 0.85,
    });
    rightLbl.position.set(2.35, 1.48, 0);
    dynamicGroup.add(rightLbl);

    // 3. Central Operator Geometry (Morphs by joinAlgo!)
    const operatorCore = new THREE.Group();
    dynamicGroup.add(operatorCore);

    if (sim.joinAlgo === 1) {
      // Hash Join: 4 glowing 3D hash buckets arranged on an equatorial ring
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.95, 0.025, 12, 56),
        new THREE.MeshBasicMaterial({
          color: sim.spilled ? 0xfb7185 : 0x22d3ee,
          transparent: true,
          opacity: 0.78,
        })
      );
      ring.rotation.x = Math.PI * 0.42;
      operatorCore.add(ring);

      sim.buckets.forEach((b, idx) => {
        const a = (idx / sim.buckets.length) * Math.PI * 2;
        const h = 0.25 + (b.leftCount + b.rightCount) * 0.055;
        const col = KEY_COLORS[idx % KEY_COLORS.length];
        const cyl = new THREE.Mesh(
          new THREE.CylinderGeometry(0.22, 0.24, h, 16),
          new THREE.MeshStandardMaterial({
            color: col,
            emissive: col,
            emissiveIntensity: phase === 'build' || phase === 'probe' ? 0.65 : 0.26,
            roughness: 0.28,
            metalness: 0.3,
            transparent: true,
            opacity: 0.88,
          })
        );
        cyl.position.set(Math.cos(a) * 0.85, h * 0.25 - 0.15, Math.sin(a) * 0.85);
        operatorCore.add(cyl);
      });
    } else if (sim.joinAlgo === 2) {
      // Sort-Merge Join: Twin parallel sorted crystal rails + lockstep merge bridge
      const railMat = new THREE.MeshStandardMaterial({
        color: 0x34d399,
        emissive: 0x10b981,
        emissiveIntensity: 0.48,
        roughness: 0.25,
      });
      const railL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.0, 0.18), railMat);
      railL.position.set(-0.45, 0, 0);
      const railR = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.0, 0.18), railMat);
      railR.position.set(0.45, 0, 0);
      const cursor = new THREE.Mesh(
        new THREE.BoxGeometry(1.18, 0.09, 0.36),
        new THREE.MeshBasicMaterial({ color: 0xfde68a })
      );
      cursor.position.y = phase === 'probe' ? 0.35 : -0.35;
      operatorCore.add(railL, railR, cursor);
    } else {
      // Nested Loop: Sweeping concentric scanner rings
      const outerScan = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.62, 1),
        new THREE.MeshStandardMaterial({
          color: 0xfbbf24,
          emissive: 0xf59e0b,
          emissiveIntensity: 0.45,
          wireframe: true,
        })
      );
      const innerCore = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.32, 0),
        new THREE.MeshStandardMaterial({
          color: 0xfb7185,
          emissive: 0xf43f5e,
          emissiveIntensity: 0.55,
          roughness: 0.25,
        })
      );
      operatorCore.add(outerScan, innerCore);
    }

    const coreLbl = createSubBloomLabelSprite(sim.algoName, {
      subtext: sim.spilled ? '⚠ GRACE DISK SPILL' : `Cost ${sim.estCost} · ${sim.comparisons} ops`,
      accent: sim.spilled ? '#fb7185' : '#38bdf8',
      scale: 0.9,
    });
    coreLbl.position.set(0, 1.48, 0);
    dynamicGroup.add(coreLbl);

    // 4. Grace Disk Spill Vortex when work_mem is exceeded
    let spillVortex = null;
    if (sim.spilled) {
      spillVortex = new THREE.Group();
      spillVortex.position.set(0, -1.48, 0);
      for (let k = 0; k < 3; k += 1) {
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(0.55 + k * 0.28, 0.018, 8, 40),
          new THREE.MeshBasicMaterial({
            color: 0xfb7185,
            transparent: true,
            opacity: 0.72 - k * 0.16,
          })
        );
        ring.rotation.x = Math.PI / 2;
        spillVortex.add(ring);
      }
      dynamicGroup.add(spillVortex);
    }

    // 5. Animated Join Match Arcs between Left & Right tuples
    const visibleMatches = sim.matches.slice(0, 14);
    if (phase === 'probe' || phase === 'filter' || phase === 'emit') {
      visibleMatches.forEach((m, idx) => {
        const lObj = leftBlocks.find((b) => b.tuple.id === m.left) || leftBlocks[idx % leftBlocks.length];
        const rObj = rightBlocks.find((b) => b.tuple.id === m.right) || rightBlocks[idx % rightBlocks.length];
        if (!lObj || !rObj) return;
        const mid = new THREE.Vector3(0, (lObj.basePos.y + rObj.basePos.y) * 0.5 + 0.35, ((idx % 3) - 1) * 0.45);
        const curve = new THREE.QuadraticBezierCurve3(lObj.basePos, mid, rObj.basePos);
        const col = KEY_COLORS[m.key % KEY_COLORS.length];
        const line = new THREE.Line(
          new THREE.BufferGeometry().setFromPoints(curve.getPoints(20)),
          new THREE.LineBasicMaterial({
            color: col,
            transparent: true,
            opacity: phase === 'emit' ? 0.88 : 0.62,
          })
        );
        dynamicGroup.add(line);
        const bead = new THREE.Mesh(
          new THREE.SphereGeometry(0.055, 10, 10),
          new THREE.MeshBasicMaterial({ color: 0xfde68a })
        );
        dynamicGroup.add(bead);
        matchArcs.push({ curve, bead, offset: idx / Math.max(1, visibleMatches.length) });
      });
    }

    // 6. Emitted Result Row Crystals on top arc
    if (phase === 'emit' || phase === 'filter') {
      const outN = Math.min(sim.matchCount, 10);
      for (let i = 0; i < outN; i += 1) {
        const gem = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.11, 0),
          new THREE.MeshStandardMaterial({
            color: 0xfbbf24,
            emissive: 0xf59e0b,
            emissiveIntensity: phase === 'emit' ? 0.8 : 0.35,
            roughness: 0.2,
          })
        );
        const x = -1.35 + (i / Math.max(1, outN - 1)) * 2.7;
        gem.position.set(x, -1.55, 0.85);
        dynamicGroup.add(gem);
        outputBlocks.push(gem);
      }
    }

    animHandles = {
      operatorCore,
      spillVortex,
      matchArcs,
      leftBlocks,
      rightBlocks,
      outputBlocks,
      stepPhase: phase,
      spilled: sim.spilled,
    };
  }

  return {
    group: root,
    sync(sim, stepIndex) {
      rebuild(sim, stepIndex);
    },
    update(elapsed, reducedMotion = false) {
      const rate = reducedMotion ? 0.15 : 1.0;
      if (animHandles.operatorCore) {
        animHandles.operatorCore.rotation.y = elapsed * 0.42 * rate;
      }
      if (animHandles.spillVortex && !reducedMotion) {
        animHandles.spillVortex.rotation.y = -elapsed * 1.35;
        animHandles.spillVortex.scale.setScalar(1 + Math.sin(elapsed * 4) * 0.06);
      }
      for (const arc of animHandles.matchArcs) {
        const t = (elapsed * 0.52 * rate + arc.offset) % 1;
        arc.curve.getPoint(t, arc.bead.position);
      }
      animHandles.outputBlocks.forEach((gem, idx) => {
        if (!reducedMotion) {
          gem.rotation.y = elapsed * 1.4 + idx;
        }
      });
    },
    dispose() {
      disposeObject3D(root);
    },
  };
}
