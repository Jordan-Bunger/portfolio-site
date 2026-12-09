/**
 * Bespoke 3D Renderer: Offline & Online Eval Harnesses (`eval-harnesses`)
 * Multi-Slice Accuracy Pillars + Simpson's Paradox Collapse + 90% Floor Plane + CI Release Gate Ring
 */
import * as THREE from 'three';
import { createSubBloomLabelSprite, disposeObject3D } from '../sharedPrimitives.js';

export function createEvalHarnessesRenderer() {
  const group = new THREE.Group();

  // Base platform
  const base = new THREE.Mesh(
    new THREE.BoxGeometry(3.8, 0.1, 1.3),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, emissive: 0x1e293b, emissiveIntensity: 0.35 })
  );
  base.position.set(0, -0.95, 0);
  group.add(base);

  // 5 Slice pillars: Overall, English, SQL-Tool, CJK, Safety
  const sliceX = [-1.4, -0.7, 0.0, 0.7, 1.4];
  const pillars = sliceX.map((x) => {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 1.6, 0.42),
      new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x065f46, emissiveIntensity: 0.55 })
    );
    mesh.position.set(x, -0.1, 0);
    group.add(mesh);
    return mesh;
  });

  // 90% Slice floor plane
  const floorPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(3.6, 1.0),
    new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0x92400e,
      emissiveIntensity: 0.35,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
    })
  );
  floorPlane.rotation.x = -Math.PI / 2;
  floorPlane.position.set(0, 0.42, 0);
  group.add(floorPlane);

  // Blocking CI release gate ring
  const ciGateRing = new THREE.Mesh(
    new THREE.TorusGeometry(1.15, 0.05, 16, 48),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.75 })
  );
  ciGateRing.position.set(0, 0.0, -0.75);
  group.add(ciGateRing);

  // Online-to-golden flywheel orb
  const flywheelOrb = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.22, 0),
    new THREE.MeshStandardMaterial({ color: 0xa78bfa, emissive: 0x5b21b6, emissiveIntensity: 0.7 })
  );
  flywheelOrb.position.set(1.75, 0.65, -0.4);
  group.add(flywheelOrb);

  let statusSprite = null;
  let lastSim = null;

  function sync(sim) {
    if (!sim) return;
    lastSim = sim;

    // Heights reflect Overall vs minority slices (SQL-Tool & CJK collapse under Simpson's Paradox)
    const heights =
      sim.evalMode === 2
        ? [0.95, 0.94, 0.93, 0.92, 0.96]
        : sim.evalMode === 1
        ? [0.91, 0.95, 0.34, 0.38, 0.86]
        : [0.62, 0.72, 0.25, 0.28, 0.45];

    pillars.forEach((p, idx) => {
      const h = Math.max(0.2, heights[idx] * 1.6);
      p.scale.y = h / 1.6;
      p.position.y = -0.9 + h * 0.5;
      const isFailingSlice = heights[idx] < 0.75;
      const hex = isFailingSlice ? 0xfb7185 : idx === 0 && sim.silentSliceBug ? 0xfbbf24 : 0x34d399;
      p.material.color.setHex(hex);
      p.material.emissive.setHex(isFailingSlice ? 0x9f1239 : idx === 0 && sim.silentSliceBug ? 0x92400e : 0x065f46);
    });

    floorPlane.visible = sim.evalMode === 2;

    ciGateRing.material.color.setHex(sim.ciGate ? 0x34d399 : 0xfb7185);
    ciGateRing.material.emissive.setHex(sim.ciGate ? 0x065f46 : 0x9f1239);
    ciGateRing.scale.setScalar(sim.ciGate ? 1.0 : 0.78);

    const hasOnline = (sim.onlineSamplePct || 0) >= 4;
    flywheelOrb.material.color.setHex(hasOnline ? 0x38bdf8 : 0x475569);
    flywheelOrb.material.emissive.setHex(hasOnline ? 0x0369a1 : 0x1e293b);

    if (statusSprite) {
      group.remove(statusSprite);
      disposeObject3D(statusSprite);
    }
    statusSprite = createSubBloomLabelSprite(`${sim.statusLabel} · Catch ${sim.sliceCatchRatePct}%`, {
      subtext: `Escaped ${sim.escapedRegressionsPct}% · CI ${sim.ciRuntimeMin}m · Online ${sim.onlineSamplePct}%`,
      accent: sim.statusLabel === 'EVAL OPTIMAL' ? '#34d399' : sim.silentSliceBug || !sim.ciGate ? '#fb7185' : '#fbbf24',
      scale: 0.78,
    });
    statusSprite.position.set(0, 1.5, 0);
    group.add(statusSprite);
  }

  function update(elapsed, reducedMotion = false) {
    const amp = reducedMotion ? 0.15 : 1.0;
    group.rotation.y = Math.sin(elapsed * 0.22) * 0.18 * amp;
    ciGateRing.rotation.z = elapsed * (lastSim?.ciGate ? 0.55 : 0.15) * amp;
    flywheelOrb.rotation.y = elapsed * 1.4 * amp;
    flywheelOrb.position.y = 0.65 + Math.sin(elapsed * 2.1) * 0.12 * amp;
  }

  function dispose() {
    disposeObject3D(group);
  }

  return { group, sync, update, dispose };
}
