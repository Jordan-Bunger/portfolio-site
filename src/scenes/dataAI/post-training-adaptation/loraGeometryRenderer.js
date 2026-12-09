/**
 * Bespoke 3D Renderer: LoRA Low-Rank Adapter Geometry (`lora-geometry`)
 * Frozen Base Matrix Slab W0 + Parallel Low-Rank Bottleneck A -> B + Scaling Beam + Merge State
 */
import * as THREE from 'three';
import { createSubBloomLabelSprite, disposeObject3D } from '../sharedPrimitives.js';

export function createLoraGeometryRenderer() {
  const group = new THREE.Group();

  // Frozen Base Matrix W0 (large deep blue slab)
  const baseSlab = new THREE.Mesh(
    new THREE.BoxGeometry(1.55, 1.65, 0.22),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0c4a6e, emissiveIntensity: 0.45, transparent: true, opacity: 0.85 })
  );
  baseSlab.position.set(-1.15, 0, 0);
  group.add(baseSlab);

  // Down-projection A (d -> r) trapezoid-like tapered cylinder/box
  const matA = new THREE.Mesh(
    new THREE.BoxGeometry(0.95, 0.36, 0.24),
    new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0x92400e, emissiveIntensity: 0.6 })
  );
  matA.position.set(1.05, 0.56, 0.15);
  group.add(matA);

  // Rank-r core bottleneck sphere
  const rankCore = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.28, 1),
    new THREE.MeshStandardMaterial({ color: 0xa78bfa, emissive: 0x5b21b6, emissiveIntensity: 0.8 })
  );
  rankCore.position.set(1.05, 0, 0.15);
  group.add(rankCore);

  // Up-projection B (r -> d)
  const matB = new THREE.Mesh(
    new THREE.BoxGeometry(0.95, 0.36, 0.24),
    new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x065f46, emissiveIntensity: 0.6 })
  );
  matB.position.set(1.05, -0.56, 0.15);
  group.add(matB);

  // Merge bridge beam between W0 and BA
  const mergeBeam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.05, 1.35, 12),
    new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x059669, emissiveIntensity: 0.85 })
  );
  mergeBeam.rotation.z = Math.PI / 2;
  mergeBeam.position.set(0.0, 0, 0.1);
  group.add(mergeBeam);

  let state = { mergeWeights: 1, alphaRatio: 1, rankR: 1 };
  let statusSprite = null;

  function sync(sim) {
    if (!sim) return;
    state = { mergeWeights: sim.mergeWeights, alphaRatio: sim.alphaRatio, rankR: sim.rankR };

    const waist = [0.45, 1.0, 1.65, 2.1][sim.rankR];
    rankCore.scale.setScalar(waist * 0.78);
    matA.scale.x = 0.55 + waist * 0.45;
    matB.scale.x = 0.55 + waist * 0.45;

    const diverged = sim.alphaRatio === 2;
    const oom = sim.rankR === 3;
    baseSlab.material.color.setHex(oom ? 0xfb7185 : sim.mergeWeights ? 0x34d399 : 0x38bdf8);
    rankCore.material.color.setHex(diverged ? 0xfb7185 : sim.targetModules ? 0xa78bfa : 0xfbbf24);
    mergeBeam.visible = sim.mergeWeights === 1 && !oom;
    mergeBeam.material.color.setHex(diverged ? 0xfb7185 : 0x34d399);

    if (statusSprite) {
      group.remove(statusSprite);
      disposeObject3D(statusSprite);
    }
    statusSprite = createSubBloomLabelSprite(`${sim.statusLabel} · ${sim.adaptQualityPct}%`, {
      subtext: `Trainable ${sim.trainablePct}% · ${sim.vramGb} GB · +${sim.inferOverheadPct}% ms`,
      accent: sim.statusLabel === 'LORA OPTIMAL' ? '#34d399' : diverged || oom ? '#fb7185' : '#fbbf24',
      scale: 0.78,
    });
    statusSprite.position.set(0, 1.5, 0);
    group.add(statusSprite);
  }

  function update(elapsed, reducedMotion = false) {
    const amp = reducedMotion ? 0.15 : 1.0;
    group.rotation.y = Math.sin(elapsed * 0.28) * 0.22 * amp;
    rankCore.rotation.y = elapsed * (state.alphaRatio === 2 ? 4.2 : 1.1) * amp;
    rankCore.rotation.x = elapsed * 0.6 * amp;
    const pull = state.mergeWeights && state.rankR < 3 ? 0.72 + Math.sin(elapsed * 1.4) * 0.1 * amp : 1.12;
    matA.position.x = pull;
    rankCore.position.x = pull;
    matB.position.x = pull;
  }

  function dispose() {
    disposeObject3D(group);
  }

  return { group, sync, update, dispose };
}
