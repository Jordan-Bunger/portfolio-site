/**
 * Bespoke 3D Topic Renderer: Backfills & Partition Reruns
 * (`orchestration-quality/backfills-partition-reruns`)
 *
 * 3D Historical Partition Calendar Grid wired to Dedicated Isolated Backfill vs
 * Shared Prod Compute Pool Cores, highlighting {{ ds }} logical determinism vs
 * CURRENT_DATE() history corruption.
 */

import * as THREE from 'three';
import { createSubBloomLabelSprite, disposeObject3D } from '../sharedPrimitives.js';

export function createBackfillsRenderer() {
  const root = new THREE.Group();
  let dynamicGroup = null;
  let state = { tiles: [], cores: [] };

  function rebuild(sim, stepIndex = 0) {
    if (dynamicGroup) {
      root.remove(dynamicGroup);
      disposeObject3D(dynamicGroup);
    }
    dynamicGroup = new THREE.Group();
    root.add(dynamicGroup);

    const tiles = [];
    const cores = [];

    // Left: Historical Partition Calendar Grid (4 rows x 5 cols = 20 visual tiles scaled by backfillDays)
    const cols = 5;
    const rows = Math.max(2, Math.min(4, Math.ceil(sim.backfillDays / 20)));
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const idx = r * cols + c;
        const isActive = idx < sim.actualParallel;
        const tileCol = sim.historyCorrupted ? 0xfb7185 : isActive ? 0xfbbf24 : 0x34d399;
        const tile = new THREE.Mesh(
          new THREE.BoxGeometry(0.38, 0.24, 0.34),
          new THREE.MeshStandardMaterial({
            color: tileCol,
            emissive: tileCol,
            emissiveIntensity: isActive ? 0.78 : 0.32,
            roughness: 0.28,
          })
        );
        tile.position.set(-2.25 + c * 0.46, 0.55 - r * 0.38, 0);
        dynamicGroup.add(tile);
        tiles.push(tile);
      }
    }

    const calLbl = createSubBloomLabelSprite(
      sim.historyCorrupted ? '⚠ CURRENT_DATE() Corrupt!' : `{{ ds }} Calendar (${sim.backfillDays}d)`,
      {
        accent: sim.historyCorrupted ? '#fb7185' : '#34d399',
        scale: 0.48,
        maxWidth: 250,
      }
    );
    calLbl.position.set(-1.35, 1.08, 0);
    dynamicGroup.add(calLbl);

    // Right: Compute Pools (Dual Isolated Prod + Backfill vs Overheating Single Shared Core)
    if (sim.poolIsolation === 1) {
      const prodCore = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.42, 1),
        new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 0.58 })
      );
      prodCore.position.set(1.85, 0.58, 0);
      const bfCore = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.42, 1),
        new THREE.MeshStandardMaterial({ color: 0xa78bfa, emissive: 0x8b5cf6, emissiveIntensity: 0.65 })
      );
      bfCore.position.set(1.85, -0.58, 0);
      dynamicGroup.add(prodCore, bfCore);
      cores.push(prodCore, bfCore);

      const pL = createSubBloomLabelSprite('Prod Pool (Protected)', { accent: '#38bdf8', scale: 0.44, maxWidth: 210 });
      pL.position.set(1.85, 1.16, 0);
      const bL = createSubBloomLabelSprite(`Backfill Pool (${sim.actualParallel}x)`, { accent: '#a78bfa', scale: 0.44, maxWidth: 210 });
      bL.position.set(1.85, -1.16, 0);
      dynamicGroup.add(pL, bL);
    } else {
      const sharedCol = sim.prodStarved ? 0xfb7185 : 0xf59e0b;
      const sharedCore = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.58, 1),
        new THREE.MeshStandardMaterial({
          color: sharedCol,
          emissive: sharedCol,
          emissiveIntensity: sim.prodStarved ? 0.92 : 0.52,
        })
      );
      sharedCore.position.set(1.85, 0, 0);
      dynamicGroup.add(sharedCore);
      cores.push(sharedCore);

      const sL = createSubBloomLabelSprite(sim.prodStarved ? '⚠ SHARED POOL STARVED!' : 'Shared Pool', {
        accent: sim.prodStarved ? '#fb7185' : '#fbbf24',
        scale: 0.48,
        maxWidth: 240,
      });
      sL.position.set(1.85, 0.85, 0);
      dynamicGroup.add(sL);
    }

    // Beam connecting Calendar Grid to Backfill Compute Core
    const targetY = sim.poolIsolation === 1 ? -0.58 : 0;
    const beamCol = sim.prodStarved || sim.historyCorrupted ? 0xfb7185 : 0x34d399;
    const tube = new THREE.Mesh(
      new THREE.TubeGeometry(
        new THREE.LineCurve3(new THREE.Vector3(-0.2, 0, 0), new THREE.Vector3(1.38, targetY, 0)),
        4,
        0.045,
        8,
        false
      ),
      new THREE.MeshStandardMaterial({ color: beamCol, emissive: beamCol, emissiveIntensity: 0.65 })
    );
    dynamicGroup.add(tube);

    const header = createSubBloomLabelSprite(
      `Backfill ${sim.backfillDays}d · ${sim.backfillHours}h · ${sim.backfillStatus}`,
      {
        subtext: `History ${sim.historyCorrupted ? 'CORRUPT' : 'EXACT'} · Prod SLA ${sim.prodStarved ? 'STARVED' : 'PROTECTED'}`,
        accent: sim.backfillStatus === 'SAFE & FAST' ? '#34d399' : '#fb7185',
        scale: 0.86,
        maxWidth: 460,
      }
    );
    header.position.set(0, 1.82, 0);
    dynamicGroup.add(header);

    state = { tiles, cores };
  }

  return {
    group: root,
    sync(sim, stepIndex) {
      rebuild(sim, stepIndex);
    },
    update(elapsed, reducedMotion = false) {
      if (reducedMotion) return;
      root.rotation.y = Math.sin(elapsed * 0.22) * 0.16;
      state.cores.forEach((c, i) => {
        c.rotation.y = elapsed * (0.7 + i * 0.25);
      });
    },
    dispose() {
      disposeObject3D(root);
    },
  };
}
