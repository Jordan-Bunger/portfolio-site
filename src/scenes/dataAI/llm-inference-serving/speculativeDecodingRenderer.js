/**
 * Bespoke 3D Renderer: Speculative Decoding & Verification (`speculative-decoding`)
 * Fast Draft Proposal Beads (γ tokens) -> Single Parallel Target Verification Prism -> Accepted + Bonus Output
 */
import * as THREE from 'three';
import { createSubBloomLabelSprite, disposeObject3D } from '../sharedPrimitives.js';

export function createSpeculativeDecodingRenderer() {
  const group = new THREE.Group();

  // Up to 8 draft token beads flying into Target Prism
  const draftBeads = [];
  for (let i = 0; i < 8; i++) {
    const m = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 14, 14),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0369a1, emissiveIntensity: 0.7 })
    );
    m.position.set(-2.15 + i * 0.42, 0.35, 0);
    group.add(m);
    draftBeads.push(m);
  }

  // Parallel Target 70B Verification Gate Frame
  const verifyFrame = new THREE.Mesh(
    new THREE.TorusGeometry(0.82, 0.055, 12, 36),
    new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0x92400e, emissiveIntensity: 0.75 })
  );
  verifyFrame.rotation.y = Math.PI / 2;
  verifyFrame.position.set(0.35, 0, 0);
  group.add(verifyFrame);

  // Speedup Pillar on right
  const speedBar = new THREE.Mesh(
    new THREE.BoxGeometry(0.45, 1.0, 0.45),
    new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x065f46, emissiveIntensity: 0.6 })
  );
  speedBar.position.set(1.95, -0.5, 0);
  group.add(speedBar);

  let state = { wallSpeedupX: 2.76, lossless: true };
  let statusSprite = null;

  function sync(sim) {
    if (!sim) return;
    state = { wallSpeedupX: sim.wallSpeedupX, lossless: sim.lossless };

    const shown = sim.draftPolicy === 0 ? 1 : Math.min(8, sim.gammaK);
    const acceptedCount = Math.max(1, Math.min(shown, Math.round(sim.expectedTokensPerStep)));

    draftBeads.forEach((m, i) => {
      m.visible = i < shown;
      if (!m.visible) return;
      const accepted = i < acceptedCount;
      const hex = !sim.lossless ? 0xfb7185 : accepted ? 0x34d399 : 0x64748b;
      m.material.color.setHex(hex);
      m.material.emissive.setHex(accepted && sim.lossless ? 0x065f46 : !sim.lossless ? 0x9f1239 : 0x1e293b);
      m.position.y = accepted ? 0.25 : -0.55;
    });

    verifyFrame.material.color.setHex(sim.lossless ? 0x34d399 : 0xfb7185);

    const sH = Math.max(0.28, Math.min(2.1, (sim.wallSpeedupX / 3.0) * 1.85));
    speedBar.scale.y = sH;
    speedBar.position.y = -1.0 + sH * 0.5;
    speedBar.material.color.setHex(!sim.lossless || sim.wallSpeedupX < 1.25 ? 0xfb7185 : sim.statusLabel === 'SPECULATIVE OPTIMAL' ? 0x34d399 : 0xfbbf24);

    if (statusSprite) {
      group.remove(statusSprite);
      disposeObject3D(statusSprite);
    }
    statusSprite = createSubBloomLabelSprite(`${sim.statusLabel} · ${sim.wallSpeedupX}×`, {
      subtext: `E[Tok] ${sim.expectedTokensPerStep} · ${sim.lossless ? 'Lossless p(x)' : 'DRIFT!'}`,
      accent: sim.statusLabel === 'SPECULATIVE OPTIMAL' ? '#34d399' : !sim.lossless || sim.wallSpeedupX < 1.25 ? '#fb7185' : '#fbbf24',
      scale: 0.78,
    });
    statusSprite.position.set(0, 1.5, 0);
    group.add(statusSprite);
  }

  function update(elapsed, reducedMotion = false) {
    const amp = reducedMotion ? 0.15 : 1.0;
    group.rotation.y = Math.sin(elapsed * 0.25) * 0.18 * amp;
    verifyFrame.rotation.x = elapsed * 0.85 * amp;
    draftBeads.forEach((m, i) => {
      if (!m.visible) return;
      m.position.z = Math.sin(elapsed * 2.4 + i * 0.6) * 0.12 * amp;
    });
  }

  function dispose() {
    disposeObject3D(group);
  }

  return { group, sync, update, dispose };
}
