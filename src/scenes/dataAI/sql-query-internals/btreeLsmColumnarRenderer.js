/**
 * Bespoke 3D Topic Renderer: B-Tree, LSM & Columnar Indexes
 * (`sql-query-internals/btree-lsm-columnar-indexes`)
 *
 * Physically morphs between:
 *   0: 3D Balanced B+Tree Page Pyramid + Linked Leaf Chain
 *   1: 3D LSM-Tree MemTable → L0/L1/L2 SSTable Compaction Cascade + Bloom Filter Rings
 *   2: 3D Parquet Columnar Stride Matrix (illuminating only the projected columns!)
 */

import * as THREE from 'three';
import { createSubBloomLabelSprite, disposeObject3D } from '../sharedPrimitives.js';

export function createBtreeLsmColumnarRenderer() {
  const root = new THREE.Group();
  let dynamicGroup = null;
  let anim = { spinRings: [], engineType: 0 };

  function rebuild(sim, stepIndex = 0) {
    if (dynamicGroup) {
      root.remove(dynamicGroup);
      disposeObject3D(dynamicGroup);
    }
    dynamicGroup = new THREE.Group();
    root.add(dynamicGroup);

    const step = sim?.steps?.[stepIndex] || sim?.steps?.[0] || { visualPhase: 'index' };
    const phase = step.visualPhase || 'index';
    const spinRings = [];

    if (sim.engineType === 0) {
      // B+Tree Balanced Page Pyramid (Root -> 3 Internal -> 6 Linked Leaves)
      const rootPos = new THREE.Vector3(0, 1.05, 0);
      const internalPos = [
        new THREE.Vector3(-1.4, 0.2, 0),
        new THREE.Vector3(0, 0.2, 0),
        new THREE.Vector3(1.4, 0.2, 0),
      ];
      const leafPos = Array.from({ length: 6 }, (_, i) => new THREE.Vector3(-2.25 + i * 0.9, -0.78, 0));

      const makePage = (pos, w, col, lit) => {
        const m = new THREE.Mesh(
          new THREE.BoxGeometry(w, 0.32, 0.36),
          new THREE.MeshStandardMaterial({
            color: col,
            emissive: col,
            emissiveIntensity: lit ? 0.72 : 0.2,
            roughness: 0.28,
          })
        );
        m.position.copy(pos);
        dynamicGroup.add(m);
      };

      makePage(rootPos, 0.9, 0x38bdf8, true);
      internalPos.forEach((p, idx) => {
        makePage(p, 0.72, 0xa78bfa, idx === 1 || sim.workload === 2);
        dynamicGroup.add(
          new THREE.Line(
            new THREE.BufferGeometry().setFromPoints([rootPos, p]),
            new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.75 })
          )
        );
      });
      leafPos.forEach((p, idx) => {
        const parent = internalPos[Math.floor(idx / 2)];
        const lit = idx === 2 || sim.workload === 2;
        makePage(p, 0.62, lit ? 0x34d399 : 0x475569, lit);
        dynamicGroup.add(
          new THREE.Line(
            new THREE.BufferGeometry().setFromPoints([parent, p]),
            new THREE.LineBasicMaterial({ color: 0xa78bfa, transparent: true, opacity: 0.55 })
          )
        );
        if (idx < leafPos.length - 1) {
          dynamicGroup.add(
            new THREE.Line(
              new THREE.BufferGeometry().setFromPoints([p, leafPos[idx + 1]]),
              new THREE.LineBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.85 })
            )
          );
        }
      });
    } else if (sim.engineType === 1) {
      // LSM-Tree: MemTable + L0, L1, L2 tiered SSTables + Bloom Filter Rings
      const levels = [
        { label: 'MemTable (RAM)', y: 0.95, w: 1.2, col: 0x34d399, count: 1 },
        { label: 'L0 SSTables', y: 0.25, w: 2.1, col: 0x38bdf8, count: 3 },
        { label: 'L1 Compaction', y: -0.42, w: 3.1, col: 0xa78bfa, count: 4 },
        { label: 'L2 Cold SSTs', y: -1.1, w: 4.1, col: 0x22d3ee, count: 5 },
      ];
      levels.forEach((lv, lvIdx) => {
        for (let k = 0; k < lv.count; k += 1) {
          const x = lv.count === 1 ? 0 : (-lv.w * 0.4 + (k / (lv.count - 1)) * lv.w * 0.8);
          const sst = new THREE.Mesh(
            new THREE.BoxGeometry(0.54, 0.28, 0.38),
            new THREE.MeshStandardMaterial({
              color: lv.col,
              emissive: lv.col,
              emissiveIntensity: phase === 'io' || lvIdx === 0 ? 0.58 : 0.22,
              roughness: 0.28,
            })
          );
          sst.position.set(x, lv.y, 0);
          dynamicGroup.add(sst);
        }
        // Bloom Filter Shield Ring around L0/L1/L2 when enabled!
        if (lvIdx > 0 && sim.bloomEnabled) {
          const ring = new THREE.Mesh(
            new THREE.TorusGeometry(lv.w * 0.54, 0.016, 8, 48),
            new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.72 })
          );
          ring.rotation.x = Math.PI / 2;
          ring.position.y = lv.y;
          dynamicGroup.add(ring);
          spinRings.push(ring);
        }
      });
    } else {
      // Columnar Parquet: 16 Column Stripes across 3 Row Groups (only projected cols lit!)
      for (let c = 0; c < sim.totalCols; c += 1) {
        const projected = c < sim.colsProjected;
        const x = (c - (sim.totalCols - 1) / 2) * 0.31;
        const colColor = projected ? 0x34d399 : 0x334155;
        const stripe = new THREE.Mesh(
          new THREE.BoxGeometry(0.2, projected ? 1.85 : 1.15, 0.38),
          new THREE.MeshStandardMaterial({
            color: colColor,
            emissive: colColor,
            emissiveIntensity: projected ? 0.72 : 0.08,
            transparent: true,
            opacity: projected ? 0.94 : 0.28,
            wireframe: !projected,
          })
        );
        stripe.position.set(x, projected ? 0.08 : -0.25, 0);
        dynamicGroup.add(stripe);
      }
    }

    const header = createSubBloomLabelSprite(
      `${sim.engineName} · ${sim.workloadName}`,
      {
        subtext: `${sim.mbScanned} MB · RA ${sim.readAmp}× · WA ${sim.writeAmp}× · ${sim.latencyMs}ms`,
        accent: sim.mismatchWarning ? '#fb7185' : '#34d399',
        scale: 0.9,
        maxWidth: 440,
      }
    );
    header.position.set(0, 1.65, 0);
    dynamicGroup.add(header);

    anim = { spinRings, engineType: sim.engineType };
  }

  return {
    group: root,
    sync(sim, stepIndex) {
      rebuild(sim, stepIndex);
    },
    update(elapsed, reducedMotion = false) {
      if (reducedMotion) return;
      root.rotation.y = Math.sin(elapsed * 0.24) * 0.16;
      anim.spinRings.forEach((r, i) => {
        r.rotation.z = elapsed * (0.42 + i * 0.12);
      });
    },
    dispose() {
      disposeObject3D(root);
    },
  };
}
