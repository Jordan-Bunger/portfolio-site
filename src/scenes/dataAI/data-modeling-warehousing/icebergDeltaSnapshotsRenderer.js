/**
 * Bespoke 3D Topic Renderer: Iceberg & Delta Table Snapshots
 * (`data-modeling-warehousing/iceberg-delta-snapshots`)
 *
 * Floating 3D Immutable Snapshot DAG (S1 → S2 → S3 → S4) with active Time-Travel
 * spotlight, Manifest Tree layer, shared immutable Parquet Data Blocks, and
 * crimson MoR Positional Delete Vectors vs amber CoW full-file rewrites.
 */

import * as THREE from 'three';
import { createSubBloomLabelSprite, disposeObject3D } from '../sharedPrimitives.js';

export function createIcebergDeltaRenderer() {
  const root = new THREE.Group();
  let dynamicGroup = null;
  let state = { activeOrb: null, deleteOrbs: [] };

  function rebuild(sim, stepIndex = 0) {
    if (dynamicGroup) {
      root.remove(dynamicGroup);
      disposeObject3D(dynamicGroup);
    }
    dynamicGroup = new THREE.Group();
    root.add(dynamicGroup);

    const step = sim?.steps?.[stepIndex] || sim?.steps?.[0] || { visualPhase: 'travel' };
    const phase = step.visualPhase || 'travel';
    const snaps = sim.snapshots || [];
    let activeOrb = null;
    const deleteOrbs = [];

    // Tier 1 (Top): Snapshot Chain S1 -> S2 -> S3 -> S4
    snaps.forEach((sn, idx) => {
      const x = (idx - (snaps.length - 1) / 2) * 1.25;
      const y = 0.92;
      const isSel = sn.isSelected;
      const orb = new THREE.Mesh(
        new THREE.SphereGeometry(isSel ? 0.25 : 0.17, 18, 18),
        new THREE.MeshStandardMaterial({
          color: isSel ? 0xfbbf24 : 0x38bdf8,
          emissive: isSel ? 0xf59e0b : 0x0ea5e9,
          emissiveIntensity: isSel ? 0.9 : 0.35,
          roughness: 0.22,
        })
      );
      orb.position.set(x, y, 0);
      dynamicGroup.add(orb);
      if (isSel) activeOrb = orb;

      const sLbl = createSubBloomLabelSprite(`${sn.id}`, {
        accent: isSel ? '#fbbf24' : '#94a3b8',
        scale: 0.44,
        maxWidth: 110,
      });
      sLbl.position.set(x, y + 0.36, 0);
      dynamicGroup.add(sLbl);

      if (idx > 0) {
        const prevX = (idx - 1 - (snaps.length - 1) / 2) * 1.25;
        const edge = new THREE.Line(
          new THREE.BufferGeometry().setFromPoints([
            new THREE.Vector3(prevX + 0.2, y, 0),
            new THREE.Vector3(x - 0.2, y, 0),
          ]),
          new THREE.LineBasicMaterial({ color: 0x64748b, transparent: true, opacity: 0.75 })
        );
        dynamicGroup.add(edge);
      }

      // Pointer from selected snapshot down to Manifest layer
      if (isSel) {
        [-1.05, 1.05].forEach((mx) => {
          const mLine = new THREE.Line(
            new THREE.BufferGeometry().setFromPoints([
              new THREE.Vector3(x, y - 0.24, 0),
              new THREE.Vector3(mx, 0.12, 0),
            ]),
            new THREE.LineBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.9 })
          );
          dynamicGroup.add(mLine);
        });
      }
    });

    // Tier 2 (Middle): 2 Manifest Prisms
    [-1.05, 1.05].forEach((mx, mIdx) => {
      const manifest = new THREE.Mesh(
        new THREE.BoxGeometry(0.95, 0.24, 0.46),
        new THREE.MeshStandardMaterial({
          color: 0xa78bfa,
          emissive: 0x8b5cf6,
          emissiveIntensity: phase === 'manifests' ? 0.8 : 0.36,
          roughness: 0.3,
        })
      );
      manifest.position.set(mx, 0.02, 0);
      dynamicGroup.add(manifest);

      const mLbl = createSubBloomLabelSprite(`Manifest ${mIdx + 1}`, {
        accent: '#a78bfa',
        scale: 0.44,
        maxWidth: 160,
      });
      mLbl.position.set(mx, 0.26, 0.34);
      dynamicGroup.add(mLbl);
    });

    // Tier 3 (Bottom): 8 Shared Immutable Parquet Data Blocks
    const totalBlocks = 8;
    for (let i = 0; i < totalBlocks; i += 1) {
      const bx = (i - (totalBlocks - 1) / 2) * 0.62;
      const by = -0.88;
      const isRewrittenCoW = sim.writeMode === 0 && i >= totalBlocks - sim.touchedFiles;
      const col = isRewrittenCoW ? 0xf59e0b : 0x34d399;

      const block = new THREE.Mesh(
        new THREE.BoxGeometry(0.42, 0.36, 0.42),
        new THREE.MeshStandardMaterial({
          color: col,
          emissive: col,
          emissiveIntensity: isRewrittenCoW ? 0.72 : 0.34,
          roughness: 0.28,
        })
      );
      block.position.set(bx, by, 0);
      dynamicGroup.add(block);

      const parentX = i < 4 ? -1.05 : 1.05;
      const pLine = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(parentX, -0.1, 0),
          new THREE.Vector3(bx, by + 0.2, 0),
        ]),
        new THREE.LineBasicMaterial({ color: col, transparent: true, opacity: 0.55 })
      );
      dynamicGroup.add(pLine);
    }

    // MoR Positional Delete Vector Crystals hovering in front of Parquet blocks
    if (sim.writeMode === 1 && sim.deleteVectors > 0) {
      for (let d = 0; d < sim.deleteVectors; d += 1) {
        const dx = (d - (sim.deleteVectors - 1) / 2) * 0.58;
        const del = new THREE.Mesh(
          new THREE.TetrahedronGeometry(0.16, 0),
          new THREE.MeshStandardMaterial({
            color: 0xfb7185,
            emissive: 0xf43f5e,
            emissiveIntensity: 0.85,
          })
        );
        del.position.set(dx, -0.46, 0.58);
        dynamicGroup.add(del);
        deleteOrbs.push(del);
      }
    }

    const header = createSubBloomLabelSprite(
      `${sim.writeModeName} · Active ${sim.activeSnap?.id || 'S4'}`,
      {
        subtext: `Write Amp ${sim.writeAmpX}x · Read Merge +${sim.readOverheadPct}% · OCC ${sim.occRetries}`,
        accent: sim.writeAmpX > 4 || sim.readOverheadPct > 20 ? '#fb7185' : '#38bdf8',
        scale: 0.88,
        maxWidth: 440,
      }
    );
    header.position.set(0, 1.78, 0);
    dynamicGroup.add(header);

    state = { activeOrb, deleteOrbs };
  }

  return {
    group: root,
    sync(sim, stepIndex) {
      rebuild(sim, stepIndex);
    },
    update(elapsed, reducedMotion = false) {
      if (reducedMotion) return;
      root.rotation.y = Math.sin(elapsed * 0.22) * 0.16;
      if (state.activeOrb) {
        const s = 1 + Math.sin(elapsed * 3.0) * 0.08;
        state.activeOrb.scale.setScalar(s);
      }
      state.deleteOrbs.forEach((d, idx) => {
        d.rotation.y = elapsed * 1.4 + idx;
      });
    },
    dispose() {
      disposeObject3D(root);
    },
  };
}
