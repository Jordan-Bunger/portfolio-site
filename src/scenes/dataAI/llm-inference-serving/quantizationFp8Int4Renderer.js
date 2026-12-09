/**
 * Bespoke 3D Renderer: Quantization (FP8 / INT8 / INT4 / AWQ) (`quantization-fp8-int4`)
 * 3D Channel Activation Outlier Towers + AWQ Salient Scaling Ring + 80 GB H100 VRAM Bar
 */
import * as THREE from 'three';
import { createSubBloomLabelSprite, disposeObject3D } from '../sharedPrimitives.js';

export function createQuantizationServingRenderer() {
  const group = new THREE.Group();

  // 12 activation channels (channel 5 is the extreme 1% salient outlier!)
  const channels = [];
  for (let i = 0; i < 12; i++) {
    const isOutlier = i === 5;
    const h = isOutlier ? 1.75 : 0.35 + ((i * 37) % 5) * 0.08;
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, h, 0.28),
      new THREE.MeshStandardMaterial({
        color: isOutlier ? 0xfbbf24 : 0x38bdf8,
        emissive: isOutlier ? 0x92400e : 0x0c4a6e,
        emissiveIntensity: isOutlier ? 0.85 : 0.45,
      })
    );
    m.userData.isOutlier = isOutlier;
    m.userData.baseH = h;
    m.position.set(-2.1 + i * 0.24, -0.95 + h * 0.5, 0);
    group.add(m);
    channels.push(m);
  }

  // AWQ Protection Shield Ring around outlier channel
  const salientRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.28, 0.035, 10, 28),
    new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x059669, emissiveIntensity: 0.9 })
  );
  salientRing.rotation.x = Math.PI / 2;
  salientRing.position.set(-2.1 + 5 * 0.24, 0.25, 0);
  group.add(salientRing);

  // Right-side 70B VRAM bar vs 80 GB H100 limit ring
  const vramBar = new THREE.Mesh(
    new THREE.BoxGeometry(0.55, 1.0, 0.55),
    new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x065f46, emissiveIntensity: 0.55 })
  );
  vramBar.position.set(1.75, -0.5, 0);
  group.add(vramBar);

  const h100Ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.54, 0.035, 10, 32),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0369a1, emissiveIntensity: 0.85 })
  );
  h100Ring.rotation.x = Math.PI / 2;
  h100Ring.position.set(1.75, -0.95 + 1.25, 0); // 80 GB = 1.25 units
  group.add(h100Ring);

  let statusSprite = null;

  function sync(sim) {
    if (!sim) return;

    salientRing.visible = sim.outlierProtect === 1;
    channels.forEach((m) => {
      if (m.userData.isOutlier) {
        m.material.color.setHex(sim.outlierProtect ? 0x34d399 : 0xfb7185);
        m.scale.y = sim.outlierProtect ? 0.65 : 1.1;
      } else {
        m.material.color.setHex(sim.pplDegradePct >= 8 ? 0xfb7185 : sim.groupSize ? 0x38bdf8 : 0xfbbf24);
        m.scale.y = sim.pplDegradePct >= 8 ? 0.45 : 1.0;
      }
      const curH = m.userData.baseH * m.scale.y;
      m.position.y = -0.95 + curH * 0.5;
    });

    const bH = Math.max(0.3, Math.min(2.2, (sim.vramGb / 80) * 1.25));
    vramBar.scale.y = bH;
    vramBar.position.y = -0.95 + bH * 0.5;
    vramBar.material.color.setHex(sim.fitsSingle80Gb ? (sim.pplDegradePct <= 1.0 ? 0x34d399 : 0xfbbf24) : 0xfb7185);
    h100Ring.material.color.setHex(sim.fitsSingle80Gb ? 0x34d399 : 0xfb7185);

    if (statusSprite) {
      group.remove(statusSprite);
      disposeObject3D(statusSprite);
    }
    statusSprite = createSubBloomLabelSprite(`${sim.statusLabel} · ${sim.decodeSpeedupX}×`, {
      subtext: `70B ${sim.vramGb} GB · PPL +${sim.pplDegradePct}%`,
      accent: sim.statusLabel === 'QUANT OPTIMAL' ? '#34d399' : sim.pplDegradePct >= 8 || !sim.fitsSingle80Gb ? '#fb7185' : '#fbbf24',
      scale: 0.78,
    });
    statusSprite.position.set(0, 1.5, 0);
    group.add(statusSprite);
  }

  function update(elapsed, reducedMotion = false) {
    const amp = reducedMotion ? 0.15 : 1.0;
    group.rotation.y = Math.sin(elapsed * 0.25) * 0.18 * amp;
    salientRing.rotation.z = elapsed * 1.4 * amp;
    h100Ring.rotation.z = -elapsed * 0.7 * amp;
  }

  function dispose() {
    disposeObject3D(group);
  }

  return { group, sync, update, dispose };
}
