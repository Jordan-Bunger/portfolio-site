/**
 * Bespoke 3D Renderer: Data, Concept & Embedding Drift (`drift-detection`)
 * Reference Training Manifold (Left) vs Drifting Live Embedding Cluster (Right) + PSI Threshold Halo + Retrain Arc
 */
import * as THREE from 'three';
import { createSubBloomLabelSprite, disposeObject3D } from '../sharedPrimitives.js';

export function createDriftDetectionRenderer() {
  const group = new THREE.Group();

  // Reference training manifold wireframe sphere (left)
  const refSphere = new THREE.Mesh(
    new THREE.SphereGeometry(0.78, 18, 14),
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.4,
      wireframe: true,
    })
  );
  refSphere.position.set(-1.1, 0, 0);
  group.add(refSphere);

  // PSI Threshold halo around reference centroid
  const psiHalo = new THREE.Mesh(
    new THREE.TorusGeometry(0.96, 0.032, 12, 48),
    new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0x92400e, emissiveIntensity: 0.7 })
  );
  psiHalo.position.set(-1.1, 0, 0);
  group.add(psiHalo);

  // Live embedding cluster group (shifts rightward under concept/embedding drift)
  const liveCluster = new THREE.Group();
  liveCluster.position.set(0.95, 0, 0);
  group.add(liveCluster);

  const offsets = [
    [0.0, 0.0, 0.0],
    [0.32, 0.24, 0.12],
    [-0.28, 0.3, -0.15],
    [0.25, -0.32, 0.22],
    [-0.3, -0.22, -0.24],
    [0.12, 0.36, -0.28],
    [-0.18, -0.34, 0.28],
    [0.36, -0.05, -0.18],
  ];
  const livePoints = offsets.map(([ox, oy, oz]) => {
    const p = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 12, 12),
      new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x065f46, emissiveIntensity: 0.7 })
    );
    p.position.set(ox, oy, oz);
    liveCluster.add(p);
    return p;
  });

  // Centroid shift beam connecting reference -> live
  const shiftBeam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.03, 0.03, 2.0, 10),
    new THREE.MeshStandardMaterial({ color: 0xfb7185, emissive: 0x9f1239, emissiveIntensity: 0.75 })
  );
  shiftBeam.rotation.z = Math.PI / 2;
  shiftBeam.position.set(-0.05, 0, 0);
  group.add(shiftBeam);

  // Closed-loop automated retrain arc
  const retrainArc = new THREE.Mesh(
    new THREE.TorusGeometry(1.1, 0.036, 12, 48, Math.PI),
    new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x065f46, emissiveIntensity: 0.8 })
  );
  retrainArc.position.set(0, -0.2, 0);
  retrainArc.rotation.z = Math.PI;
  group.add(retrainArc);

  let statusSprite = null;
  let targetClusterX = 0.95;

  function sync(sim) {
    if (!sim) return;

    // Position live cluster based on shift severity & closed-loop recovery
    const shifted = sim.shiftSeverity === 1;
    const recovered = sim.statusLabel === 'DRIFT GUARDED';
    targetClusterX = !shifted ? -0.35 : recovered ? 0.35 : 1.35;
    liveCluster.position.x = targetClusterX;

    // PSI halo radius reflects psiThreshold
    const haloScale = 0.78 + (sim.psiThreshold || 0.2) * 1.1;
    psiHalo.scale.setScalar(haloScale);
    psiHalo.material.color.setHex(sim.falseAlertRisk ? 0xfb7185 : sim.detected ? 0x34d399 : 0xfbbf24);

    const pointHex = !sim.detected ? 0xfb7185 : recovered ? 0x34d399 : 0xfbbf24;
    const pointEmissive = !sim.detected ? 0x9f1239 : recovered ? 0x065f46 : 0x92400e;
    livePoints.forEach((p) => {
      p.material.color.setHex(pointHex);
      p.material.emissive.setHex(pointEmissive);
    });

    const beamLen = Math.max(0.4, Math.abs(targetClusterX - -1.1));
    shiftBeam.scale.y = beamLen / 2.0;
    shiftBeam.position.x = (-1.1 + targetClusterX) * 0.5;
    shiftBeam.material.color.setHex(sim.driftMonitor === 2 ? 0x38bdf8 : sim.detected ? 0xfbbf24 : 0xfb7185);

    retrainArc.visible = sim.retrainPolicy === 1 && sim.detected;

    if (statusSprite) {
      group.remove(statusSprite);
      disposeObject3D(statusSprite);
    }
    statusSprite = createSubBloomLabelSprite(`${sim.statusLabel} · MTTD ${sim.mttdHours}h`, {
      subtext: `PSI ${sim.livePsi} (Thr ${sim.psiThreshold}) · Embed Δ ${sim.embedShiftCos} · Acc ${sim.recoveredAccPct}%`,
      accent: sim.statusLabel === 'DRIFT GUARDED' ? '#34d399' : !sim.detected || sim.falseAlertRisk ? '#fb7185' : '#fbbf24',
      scale: 0.78,
    });
    statusSprite.position.set(0, 1.5, 0);
    group.add(statusSprite);
  }

  function update(elapsed, reducedMotion = false) {
    const amp = reducedMotion ? 0.15 : 1.0;
    group.rotation.y = Math.sin(elapsed * 0.24) * 0.18 * amp;
    refSphere.rotation.y = elapsed * 0.35 * amp;
    psiHalo.rotation.x = Math.sin(elapsed * 0.6) * 0.35 * amp;
    liveCluster.rotation.y = -elapsed * 0.5 * amp;
    liveCluster.position.y = Math.sin(elapsed * 1.4) * 0.08 * amp;
  }

  function dispose() {
    disposeObject3D(group);
  }

  return { group, sync, update, dispose };
}
