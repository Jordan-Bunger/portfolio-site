/**
 * Bespoke 3D Renderer: Supervised Fine-Tuning (SFT) (`sft-instruction-formatting`)
 * 3D Token Sequence Lanes (Prompt -100 Mask vs Assistant Loss) + Block-Diag Packing Grid + Forgetting Drift Bar
 */
import * as THREE from 'three';
import { createSubBloomLabelSprite, disposeObject3D } from '../sharedPrimitives.js';

export function createSftFormattingRenderer() {
  const group = new THREE.Group();

  // 3 sequence rows × 10 token blocks
  const tokenRows = [];
  for (let r = 0; r < 3; r++) {
    const row = [];
    for (let c = 0; c < 10; c++) {
      const m = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, 0.28, 0.28),
        new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0c4a6e, emissiveIntensity: 0.45 })
      );
      m.position.set(-1.85 + c * 0.36, 0.48 - r * 0.52, 0);
      group.add(m);
      row.push(m);
    }
    tokenRows.push(row);
  }

  // Right-side Forgetting Drift Pillar
  const driftBar = new THREE.Mesh(
    new THREE.BoxGeometry(0.38, 1.0, 0.38),
    new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x065f46, emissiveIntensity: 0.55 })
  );
  driftBar.position.set(2.3, -0.5, 0);
  group.add(driftBar);

  let state = { forgettingPct: 4, seqPacking: 1 };
  let statusSprite = null;

  function sync(sim) {
    if (!sim) return;
    state = { forgettingPct: sim.forgettingPct, seqPacking: sim.seqPacking };

    tokenRows.forEach((row, r) => {
      const activeCols = sim.seqPacking ? 10 : 4 + (r % 2) * 2;
      row.forEach((m, c) => {
        const isPad = c >= activeCols;
        const isPrompt = !isPad && c % 5 < 2;
        if (isPad) {
          m.material.color.setHex(0x334155);
          m.material.emissive.setHex(0x0f172a);
          m.material.transparent = true;
          m.material.opacity = 0.28;
          m.scale.setScalar(0.72);
        } else if (isPrompt) {
          // Masked to -100 (muted slate/cyan) vs leaking prompt loss (red/amber)
          const hex = sim.promptLossMask ? 0x64748b : 0xfb7185;
          m.material.color.setHex(hex);
          m.material.emissive.setHex(sim.promptLossMask ? 0x1e293b : 0x9f1239);
          m.material.transparent = sim.promptLossMask === 1;
          m.material.opacity = sim.promptLossMask ? 0.55 : 0.95;
          m.scale.setScalar(sim.promptLossMask ? 0.85 : 1.04);
        } else {
          // Assistant tokens receiving clean gradients
          const hex = sim.forgettingPct >= 30 ? 0xf59e0b : 0x34d399;
          m.material.color.setHex(hex);
          m.material.emissive.setHex(sim.forgettingPct >= 30 ? 0x92400e : 0x065f46);
          m.material.transparent = false;
          m.material.opacity = 1.0;
          m.scale.setScalar(1.0);
        }
      });
    });

    const barH = Math.max(0.24, Math.min(2.1, (sim.forgettingPct / 50) * 1.6));
    driftBar.scale.y = barH;
    driftBar.position.y = -1.05 + barH * 0.5;
    driftBar.material.color.setHex(sim.forgettingPct <= 8 ? 0x34d399 : sim.forgettingPct >= 30 ? 0xfb7185 : 0xfbbf24);

    if (statusSprite) {
      group.remove(statusSprite);
      disposeObject3D(statusSprite);
    }
    statusSprite = createSubBloomLabelSprite(`${sim.statusLabel} · ${sim.instructAccPct}%`, {
      subtext: `GPU Util ${sim.gpuUtilPct}% · Forget ${sim.forgettingPct}%`,
      accent: sim.statusLabel === 'SFT OPTIMAL' ? '#34d399' : sim.forgettingPct >= 30 || !sim.promptLossMask ? '#fb7185' : '#fbbf24',
      scale: 0.78,
    });
    statusSprite.position.set(0, 1.48, 0);
    group.add(statusSprite);
  }

  function update(elapsed, reducedMotion = false) {
    const amp = reducedMotion ? 0.15 : 1.0;
    group.rotation.y = Math.sin(elapsed * 0.25) * 0.18 * amp;
    tokenRows.forEach((row, r) => {
      row.forEach((m, c) => {
        m.position.z = Math.sin(elapsed * 1.8 + c * 0.45 + r) * 0.08 * amp;
      });
    });
  }

  function dispose() {
    disposeObject3D(group);
  }

  return { group, sync, update, dispose };
}
