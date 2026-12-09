/**
 * Bespoke 3D Renderer: QLoRA, NF4 & Memory-Efficient Tuning (`qlora-nf4`)
 * 3D Gaussian NF4 Quantile Bell Bins + 70B VRAM Tower vs 48 GB Single-GPU Ceiling Ring
 */
import * as THREE from 'three';
import { createSubBloomLabelSprite, disposeObject3D } from '../sharedPrimitives.js';

export function createQloraNf4Renderer() {
  const group = new THREE.Group();

  // 16 Gaussian quantile bins on left side
  const bins = [];
  for (let i = 0; i < 16; i++) {
    const xNorm = -1 + (i / 15) * 2;
    const gaussH = Math.exp(-2.6 * xNorm * xNorm) * 1.45 + 0.14;
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, gaussH, 0.28),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0c4a6e, emissiveIntensity: 0.55 })
    );
    m.userData.baseX = -1.1 + xNorm * 1.15;
    m.userData.gaussH = gaussH;
    m.position.set(m.userData.baseX, -0.95 + gaussH * 0.5, 0);
    group.add(m);
    bins.push(m);
  }

  // Right-side 70B VRAM column (Weights + Optim/Activations)
  const weightsBar = new THREE.Mesh(
    new THREE.BoxGeometry(0.55, 1.0, 0.55),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0c4a6e, emissiveIntensity: 0.55 })
  );
  weightsBar.position.set(1.75, -0.5, 0);
  group.add(weightsBar);

  const optimBar = new THREE.Mesh(
    new THREE.BoxGeometry(0.55, 0.5, 0.55),
    new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0x92400e, emissiveIntensity: 0.6 })
  );
  optimBar.position.set(1.75, 0.25, 0);
  group.add(optimBar);

  // 48 GB GPU Ceiling Frame
  const ceilingRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.55, 0.035, 10, 32),
    new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x059669, emissiveIntensity: 0.9 })
  );
  ceilingRing.rotation.x = Math.PI / 2;
  ceilingRing.position.set(1.75, -0.95 + 1.25, 0); // 48 GB height = 1.25 units
  group.add(ceilingRing);

  let state = { fits48Gb: true, basePrecision: 2 };
  let statusSprite = null;

  function sync(sim) {
    if (!sim) return;
    state = { fits48Gb: sim.fits48Gb, basePrecision: sim.basePrecision };

    // Arrange bins tightly around 0 for NF4, uniform for INT4/FP16
    bins.forEach((m, i) => {
      const t = (i / 15) * 2 - 1;
      const nf4T = Math.sign(t) * Math.pow(Math.abs(t), 1.65);
      const xPos = -1.1 + (sim.basePrecision === 2 ? nf4T : t) * 1.18;
      m.position.x = xPos;
      const hex = sim.basePrecision === 2 ? 0x34d399 : sim.basePrecision === 1 ? 0xfbbf24 : 0xfb7185;
      m.material.color.setHex(hex);
      m.material.emissive.setHex(sim.basePrecision === 2 ? 0x065f46 : sim.basePrecision === 1 ? 0x92400e : 0x9f1239);
    });

    // Scale VRAM bars relative to 48 GB = 1.25 units (capped visually at 2.35)
    const wH = Math.max(0.2, Math.min(1.85, (sim.weightsGb / 48) * 1.25));
    const oH = Math.max(0.12, Math.min(0.95, (sim.optimActGb / 48) * 1.25));
    weightsBar.scale.y = wH;
    weightsBar.position.y = -0.95 + wH * 0.5;
    weightsBar.material.color.setHex(sim.fits48Gb ? 0x38bdf8 : 0xfb7185);

    optimBar.scale.y = oH;
    optimBar.position.y = -0.95 + wH + oH * 0.5;
    optimBar.material.color.setHex(sim.fits48Gb ? 0x34d399 : 0xf59e0b);

    ceilingRing.material.color.setHex(sim.fits48Gb ? 0x34d399 : 0xfb7185);
    ceilingRing.material.emissive.setHex(sim.fits48Gb ? 0x059669 : 0xbe123c);

    if (statusSprite) {
      group.remove(statusSprite);
      disposeObject3D(statusSprite);
    }
    statusSprite = createSubBloomLabelSprite(`${sim.statusLabel} · ${sim.totalVramGb} GB`, {
      subtext: `48GB GPU: ${sim.fits48Gb ? 'FITS' : 'OOM!'} · FP16 Retain ${sim.evalRetentionPct}%`,
      accent: sim.statusLabel === 'QLORA OPTIMAL' ? '#34d399' : !sim.fits48Gb ? '#fb7185' : '#fbbf24',
      scale: 0.78,
    });
    statusSprite.position.set(0, 1.5, 0);
    group.add(statusSprite);
  }

  function update(elapsed, reducedMotion = false) {
    const amp = reducedMotion ? 0.15 : 1.0;
    group.rotation.y = Math.sin(elapsed * 0.24) * 0.18 * amp;
    ceilingRing.rotation.z = elapsed * 0.8 * amp;
    bins.forEach((m, i) => {
      m.position.z = Math.sin(elapsed * 1.6 + i * 0.35) * 0.06 * amp;
    });
  }

  function dispose() {
    disposeObject3D(group);
  }

  return { group, sync, update, dispose };
}
