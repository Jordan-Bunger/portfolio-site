/**
 * Bespoke 3D Renderer: PagedAttention & Block Tables (`paged-attention`)
 * Logical KV Pages (Left) -> Block Table Filaments -> Non-Contiguous Physical HBM Frame Grid (Right)
 */
import * as THREE from 'three';
import { createSubBloomLabelSprite, disposeObject3D } from '../sharedPrimitives.js';

export function createPagedAttentionRenderer() {
  const group = new THREE.Group();

  // Logical sequence blocks (left column, 4 blocks)
  const logicalBlocks = [];
  for (let i = 0; i < 4; i++) {
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(0.45, 0.34, 0.34),
      new THREE.MeshStandardMaterial({ color: i < 2 ? 0xfbbf24 : 0x38bdf8, emissive: 0x0c4a6e, emissiveIntensity: 0.55 })
    );
    m.position.set(-1.95, 0.65 - i * 0.48, 0);
    group.add(m);
    logicalBlocks.push(m);
  }

  // Physical HBM 4×4 frame grid (right)
  const physGrid = [];
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      const m = new THREE.Mesh(
        new THREE.BoxGeometry(0.36, 0.34, 0.34),
        new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x065f46, emissiveIntensity: 0.5 })
      );
      m.position.set(0.35 + c * 0.48, 0.65 - r * 0.48, 0);
      group.add(m);
      physGrid.push(m);
    }
  }

  // Connecting block-table pointer filaments
  const ptrPairs = [
    [0, 2],
    [1, 6],
    [2, 11],
    [3, 14],
  ];
  const ptrLines = ptrPairs.map(([lIdx, pIdx]) => {
    const line = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([logicalBlocks[lIdx].position.clone(), physGrid[pIdx].position.clone()]),
      new THREE.LineBasicMaterial({ color: lIdx < 2 ? 0xfbbf24 : 0x34d399 })
    );
    group.add(line);
    return line;
  });

  let statusSprite = null;

  function sync(sim) {
    if (!sim) return;

    ptrLines.forEach((line, idx) => {
      line.visible = sim.kvAllocMode === 1;
      line.material.color.setHex(idx < 2 && sim.prefixCow ? 0xfbbf24 : 0x34d399);
    });

    physGrid.forEach((m, idx) => {
      if (sim.kvAllocMode === 0) {
        // Contiguous pre-allocation: only 5 frames used, 11 wasted ghost slots!
        const used = idx < 5;
        m.material.color.setHex(sim.kvOom ? 0xfb7185 : used ? 0x38bdf8 : 0x334155);
        m.material.transparent = !used;
        m.material.opacity = used ? 0.95 : 0.25;
        m.scale.setScalar(used ? 1.0 : 0.74);
      } else {
        const isSharedPrefix = sim.prefixCow && (idx === 2 || idx === 6);
        const isInternalWaste = sim.blockSizeTok === 1 && idx % 4 === 3;
        const hex = sim.kvOom ? 0xfb7185 : isSharedPrefix ? 0xfbbf24 : isInternalWaste ? 0xf59e0b : 0x34d399;
        m.material.color.setHex(hex);
        m.material.emissive.setHex(isSharedPrefix ? 0x92400e : sim.kvOom ? 0x9f1239 : 0x065f46);
        m.material.transparent = isInternalWaste;
        m.material.opacity = isInternalWaste ? 0.45 : 0.95;
        m.scale.setScalar(isSharedPrefix ? 1.1 : 0.96);
      }
    });

    if (statusSprite) {
      group.remove(statusSprite);
      disposeObject3D(statusSprite);
    }
    statusSprite = createSubBloomLabelSprite(`${sim.statusLabel} · Waste ${sim.fragWastePct}%`, {
      subtext: `Max Batch ${sim.maxSupportedBatch} · Prefix Saved ${sim.prefixSavingsPct}%`,
      accent: sim.statusLabel === 'PAGED OPTIMAL' ? '#34d399' : sim.kvOom || sim.kvAllocMode === 0 ? '#fb7185' : '#fbbf24',
      scale: 0.78,
    });
    statusSprite.position.set(0, 1.5, 0);
    group.add(statusSprite);
  }

  function update(elapsed, reducedMotion = false) {
    const amp = reducedMotion ? 0.15 : 1.0;
    group.rotation.y = Math.sin(elapsed * 0.24) * 0.18 * amp;
    logicalBlocks.forEach((m, idx) => {
      m.position.z = Math.sin(elapsed * 1.8 + idx) * 0.08 * amp;
    });
  }

  function dispose() {
    disposeObject3D(group);
  }

  return { group, sync, update, dispose };
}
