/**
 * Bespoke 3D Renderer: Shadow, Canary & A/B Rollouts (`shadow-canary-rollouts`)
 * Ingress Traffic Splitter -> Dark Shadow Stream + Bounded Canary Pipe + Auto-Rollback Shield + CUPED Variance Orb
 */
import * as THREE from 'three';
import { createSubBloomLabelSprite, disposeObject3D } from '../sharedPrimitives.js';

export function createShadowCanaryRenderer() {
  const group = new THREE.Group();

  // Ingress gateway sphere (left)
  const ingress = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.36, 1),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.7 })
  );
  ingress.position.set(-1.75, 0, 0);
  group.add(ingress);

  // Top stream: Shadow Mirror (dark traffic, 0% blast radius)
  const shadowPipe = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.08, 2.2, 12),
    new THREE.MeshStandardMaterial({
      color: 0xa78bfa,
      emissive: 0x6d28d9,
      emissiveIntensity: 0.65,
      transparent: true,
      opacity: 0.55,
    })
  );
  shadowPipe.rotation.z = Math.PI / 2;
  shadowPipe.position.set(-0.2, 0.72, 0);
  group.add(shadowPipe);

  // Middle stream: Canary Ramp pipe (radius scales with blastRadiusPct)
  const canaryPipe = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.14, 2.2, 14),
    new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x065f46, emissiveIntensity: 0.7 })
  );
  canaryPipe.rotation.z = Math.PI / 2;
  canaryPipe.position.set(-0.2, 0.0, 0);
  group.add(canaryPipe);

  // Bottom stream: Stable Control v1 pipe
  const controlPipe = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.16, 2.2, 14),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0c4a6e, emissiveIntensity: 0.55 })
  );
  controlPipe.rotation.z = Math.PI / 2;
  controlPipe.position.set(-0.2, -0.72, 0);
  group.add(controlPipe);

  // Auto-Rollback Guardrail Shield ring around Canary pipe
  const rollbackShield = new THREE.Mesh(
    new THREE.TorusGeometry(0.46, 0.045, 14, 36),
    new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x065f46, emissiveIntensity: 0.85 })
  );
  rollbackShield.rotation.y = Math.PI / 2;
  rollbackShield.position.set(0.35, 0.0, 0);
  group.add(rollbackShield);

  // CUPED Variance Reduction Orb (right) — shrinks tightly when CUPED enabled!
  const cupedOrb = new THREE.Mesh(
    new THREE.SphereGeometry(0.55, 18, 16),
    new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0x92400e,
      emissiveIntensity: 0.5,
      wireframe: true,
    })
  );
  cupedOrb.position.set(1.55, 0.0, 0);
  group.add(cupedOrb);

  const cupedCore = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.22, 0),
    new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x065f46, emissiveIntensity: 0.8 })
  );
  cupedCore.position.set(1.55, 0.0, 0);
  group.add(cupedCore);

  let statusSprite = null;

  function sync(sim) {
    if (!sim) return;

    const isSafe = sim.rolloutStrategy === 1;
    shadowPipe.visible = isSafe;

    const blastScale = Math.max(0.55, Math.min(2.4, 0.55 + (sim.blastRadiusPct / 100) * 1.85));
    canaryPipe.scale.set(blastScale, 1.0, blastScale);
    const canaryHex = sim.blastRadiusPct <= 10 ? 0x34d399 : sim.blastRadiusPct <= 30 ? 0xfbbf24 : 0xfb7185;
    canaryPipe.material.color.setHex(canaryHex);
    canaryPipe.material.emissive.setHex(sim.blastRadiusPct <= 10 ? 0x065f46 : sim.blastRadiusPct <= 30 ? 0x92400e : 0x9f1239);

    controlPipe.visible = isSafe;

    rollbackShield.material.color.setHex(sim.autoRollback ? 0x34d399 : 0xfb7185);
    rollbackShield.material.emissive.setHex(sim.autoRollback ? 0x065f46 : 0x9f1239);
    rollbackShield.scale.setScalar(sim.autoRollback ? 1.05 : 0.65);

    // CUPED shrinks variance halo ~60%
    cupedOrb.scale.setScalar(sim.cupedVariance ? 0.58 : 1.15);
    cupedOrb.material.color.setHex(sim.cupedVariance ? 0x34d399 : 0xf59e0b);

    if (statusSprite) {
      group.remove(statusSprite);
      disposeObject3D(statusSprite);
    }
    statusSprite = createSubBloomLabelSprite(`${sim.statusLabel} · Blast ${sim.blastRadiusPct}%`, {
      subtext: `Rollback ${sim.rollbackSec}s · A/B Power ${sim.expDaysToPower}d · Canary ${sim.canaryPct}%`,
      accent: sim.statusLabel === 'ROLLOUT OPTIMAL' ? '#34d399' : !isSafe || !sim.autoRollback ? '#fb7185' : '#fbbf24',
      scale: 0.78,
    });
    statusSprite.position.set(0, 1.5, 0);
    group.add(statusSprite);
  }

  function update(elapsed, reducedMotion = false) {
    const amp = reducedMotion ? 0.15 : 1.0;
    group.rotation.y = Math.sin(elapsed * 0.22) * 0.18 * amp;
    ingress.rotation.y = elapsed * 0.8 * amp;
    rollbackShield.rotation.x = elapsed * 1.4 * amp;
    cupedOrb.rotation.y = elapsed * 0.7 * amp;
    cupedCore.rotation.y = -elapsed * 1.3 * amp;
  }

  function dispose() {
    disposeObject3D(group);
  }

  return { group, sync, update, dispose };
}
