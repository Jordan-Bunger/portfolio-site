/**
 * Bespoke 3D Topic Renderer: BatchNorm, LayerNorm & RMSNorm
 * (`deep-learning/norm-batch-layer-rms`)
 *
 * 3D [B × T × D] activation tensor voxel cube illuminated along either the Batch B
 * axis (BatchNorm, crimson when B <= 4) or the per-token Feature D axis (LayerNorm /
 * fast RMSNorm), showing axis invariance visually in 3D space.
 */

import * as THREE from 'three';
import { createSubBloomLabelSprite, disposeObject3D } from '../sharedPrimitives.js';

export function createNormLayersRenderer() {
  const root = new THREE.Group();
  let dynamicGroup = null;
  let state = { sliceBox: null };

  function rebuild(sim) {
    if (dynamicGroup) {
      root.remove(dynamicGroup);
      disposeObject3D(dynamicGroup);
    }
    dynamicGroup = new THREE.Group();
    root.add(dynamicGroup);

    const B = 4; // X axis = Batch
    const T = 3; // Y axis = Sequence Token
    const D = 4; // Z axis = Feature Channels
    const sp = 0.48;

    const sliceCol = sim.batchBroken ? 0xfb7185 : sim.normType === 2 ? 0x34d399 : 0x38bdf8;

    for (let b = 0; b < B; b += 1) {
      for (let t = 0; t < T; t += 1) {
        for (let d = 0; d < D; d += 1) {
          // Highlight the active normalization group!
          const active =
            sim.normType === 0
              ? d === 1 && t === 1 // BatchNorm slices across ALL batch samples b for fixed feature d!
              : b === 1 && t === 1; // LayerNorm / RMSNorm slices across ALL features d for 1 token (b, t)!

          const col = active ? sliceCol : 0x64748b;
          const vox = new THREE.Mesh(
            new THREE.BoxGeometry(0.32, 0.32, 0.32),
            new THREE.MeshStandardMaterial({
              color: col,
              emissive: col,
              emissiveIntensity: active ? 0.72 : 0.1,
              transparent: !active,
              opacity: active ? 1 : 0.24,
            })
          );
          vox.position.set((b - (B - 1) / 2) * sp, (t - (T - 1) / 2) * sp, (d - (D - 1) / 2) * sp);
          dynamicGroup.add(vox);
        }
      }
    }

    // Glowing highlight cage around the normalized vector slice
    const sliceGeo = sim.normType === 0
      ? new THREE.BoxGeometry(B * sp + 0.08, 0.44, 0.44)
      : new THREE.BoxGeometry(0.44, 0.44, D * sp + 0.08);
    const sliceBox = new THREE.LineSegments(
      new THREE.EdgesGeometry(sliceGeo),
      new THREE.LineBasicMaterial({ color: sliceCol })
    );
    sliceBox.position.set(
      sim.normType === 0 ? 0 : (1 - (B - 1) / 2) * sp,
      0,
      sim.normType === 0 ? (1 - (D - 1) / 2) * sp : 0
    );
    dynamicGroup.add(sliceBox);

    const axLbl = createSubBloomLabelSprite(
      sim.normType === 0 ? 'Batch Axis (B) — Breaks at Small B!' : 'Feature Axis (D) — Per-Token Independent',
      { accent: `#${sliceCol.toString(16).padStart(6, '0')}`, scale: 0.42, maxWidth: 320 }
    );
    axLbl.position.set(0, -1.32, 0.35);
    dynamicGroup.add(axLbl);

    const header = createSubBloomLabelSprite(`${sim.normName.split(' (')[0]} · ${sim.placementName.split(' (')[0]} · ${sim.statusLabel}`, {
      subtext: `B=${sim.microBatch} · Speed ${sim.normSpeedX}× · Grad ${sim.gradSpike}`,
      accent: sim.stable ? '#34d399' : '#fb7185',
      scale: 0.84,
      maxWidth: 460,
    });
    header.position.set(0, 1.82, 0);
    dynamicGroup.add(header);

    state = { sliceBox };
  }

  return {
    group: root,
    sync(sim) {
      rebuild(sim);
    },
    update(elapsed, reducedMotion = false) {
      if (reducedMotion) return;
      root.rotation.y = elapsed * 0.25;
    },
    dispose() {
      disposeObject3D(root);
    },
  };
}
