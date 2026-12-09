/**
 * Bespoke 3D Renderer: Prefill vs. Decode Regimes (`prefill-vs-decode`)
 * 3D GPU Roofline Ramp (HBM Bandwidth Slope -> Compute Ceiling) + Prefill & Decode Operating Orbs
 */
import * as THREE from 'three';
import { createSubBloomLabelSprite, disposeObject3D } from '../sharedPrimitives.js';

export function createPrefillVsDecodeRenderer() {
  const group = new THREE.Group();

  // Roofline ramp (left bandwidth slope + right flat compute ceiling)
  const rampPts = [
    new THREE.Vector3(-2.1, -0.9, 0),
    new THREE.Vector3(-0.2, 0.85, 0),
    new THREE.Vector3(2.1, 0.85, 0),
  ];
  const rampLine = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(rampPts),
    new THREE.LineBasicMaterial({ color: 0x38bdf8 })
  );
  group.add(rampLine);

  // Roofline ridge marker prism
  const ridgeMarker = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.16, 0),
    new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0x92400e, emissiveIntensity: 0.75 })
  );
  ridgeMarker.position.set(-0.2, 0.85, 0);
  group.add(ridgeMarker);

  // Prefill Compute Orb (sits on compute ceiling)
  const prefillOrb = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.42, 0.42),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0369a1, emissiveIntensity: 0.75 })
  );
  prefillOrb.position.set(1.25, 0.72, 0.15);
  group.add(prefillOrb);

  // Decode Operating Orb (climbs HBM slope as batchSize rises)
  const decodeOrb = new THREE.Mesh(
    new THREE.SphereGeometry(0.28, 18, 18),
    new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x065f46, emissiveIntensity: 0.8 })
  );
  decodeOrb.position.set(-0.6, 0.3, 0.15);
  group.add(decodeOrb);

  // Interference shockwave ring (only visible when co-located unchunked)
  const stallRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.55, 0.035, 10, 32),
    new THREE.MeshStandardMaterial({ color: 0xfb7185, emissive: 0x9f1239, emissiveIntensity: 0.85 })
  );
  stallRing.position.set(0.3, 0.2, 0);
  group.add(stallRing);

  let state = { serveArch: 2, tpotMs: 12 };
  let statusSprite = null;

  function sync(sim) {
    if (!sim) return;
    state = { serveArch: sim.serveArch, tpotMs: sim.tpotMs };

    // Map arithmetic intensity (10..200) onto ramp X (-1.9..0.6)
    const u = Math.min(1, Math.max(0, (sim.arithIntensity - 10) / 150));
    const dx = -1.9 + u * 2.1;
    const dy = dx < -0.2 ? -0.9 + ((dx + 2.1) / 1.9) * 1.75 : 0.82;
    decodeOrb.position.set(dx, dy - 0.1, 0.18);
    decodeOrb.material.color.setHex(sim.tpotMs > 35 || sim.batchSize <= 2 ? 0xfb7185 : sim.statusLabel === 'ROOFLINE OPTIMAL' ? 0x34d399 : 0xfbbf24);

    prefillOrb.material.color.setHex(sim.ttftMs > 800 ? 0xfb7185 : sim.prefixCache ? 0x34d399 : 0x38bdf8);
    prefillOrb.scale.setScalar(sim.prefixCache ? 0.82 : 1.15);

    stallRing.visible = sim.serveArch === 0;

    if (statusSprite) {
      group.remove(statusSprite);
      disposeObject3D(statusSprite);
    }
    statusSprite = createSubBloomLabelSprite(`${sim.statusLabel} · Util ${sim.gpuTflopsUtilPct}%`, {
      subtext: `TTFT ${sim.ttftMs}ms · TPOT ${sim.tpotMs}ms · AI ${sim.arithIntensity}`,
      accent: sim.statusLabel === 'ROOFLINE OPTIMAL' ? '#34d399' : sim.tpotMs > 35 || sim.batchSize <= 2 ? '#fb7185' : '#fbbf24',
      scale: 0.78,
    });
    statusSprite.position.set(0, 1.5, 0);
    group.add(statusSprite);
  }

  function update(elapsed, reducedMotion = false) {
    const amp = reducedMotion ? 0.15 : 1.0;
    group.rotation.y = Math.sin(elapsed * 0.25) * 0.18 * amp;
    prefillOrb.rotation.y = elapsed * 0.8 * amp;
    ridgeMarker.rotation.y = -elapsed * 1.1 * amp;
    if (stallRing.visible) {
      const s = 0.85 + Math.sin(elapsed * 4.5) * 0.22 * amp;
      stallRing.scale.setScalar(s);
    }
  }

  function dispose() {
    disposeObject3D(group);
  }

  return { group, sync, update, dispose };
}
