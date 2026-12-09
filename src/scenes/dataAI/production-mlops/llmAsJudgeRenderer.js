/**
 * Bespoke 3D Renderer: LLM-as-a-Judge & Rubric Calibration (`llm-as-a-judge`)
 * Judicial A/B Balance Scale + Position-Swap Arc + CoT Crystal + Cohen's κ Meter
 */
import * as THREE from 'three';
import { createSubBloomLabelSprite, disposeObject3D } from '../sharedPrimitives.js';

export function createLlmAsJudgeRenderer() {
  const group = new THREE.Group();

  // Central fulcrum pedestal
  const fulcrum = new THREE.Mesh(
    new THREE.ConeGeometry(0.32, 0.95, 6),
    new THREE.MeshStandardMaterial({ color: 0x334155, emissive: 0x0f172a, emissiveIntensity: 0.4 })
  );
  fulcrum.position.set(0, -0.58, 0);
  group.add(fulcrum);

  // Pivoting balance beam group
  const beamGroup = new THREE.Group();
  beamGroup.position.set(0, -0.05, 0);
  group.add(beamGroup);

  const beam = new THREE.Mesh(
    new THREE.BoxGeometry(3.1, 0.1, 0.14),
    new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0x92400e, emissiveIntensity: 0.55 })
  );
  beamGroup.add(beam);

  // Candidate A (left) and Candidate B (right) crystals
  const candA = new THREE.Mesh(
    new THREE.BoxGeometry(0.55, 0.55, 0.55),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.6 })
  );
  candA.position.set(-1.35, 0.38, 0);
  beamGroup.add(candA);

  const candB = new THREE.Mesh(
    new THREE.BoxGeometry(0.55, 0.55, 0.55),
    new THREE.MeshStandardMaterial({ color: 0xa78bfa, emissive: 0x6d28d9, emissiveIntensity: 0.6 })
  );
  candB.position.set(1.35, 0.38, 0);
  beamGroup.add(candB);

  // Position-swap arc ring connecting A <-> B
  const swapArc = new THREE.Mesh(
    new THREE.TorusGeometry(1.35, 0.032, 12, 48, Math.PI),
    new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x065f46, emissiveIntensity: 0.8 })
  );
  swapArc.position.set(0, 0.15, 0);
  group.add(swapArc);

  // CoT-before-verdict crystal
  const cotCrystal = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.28, 0),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0369a1, emissiveIntensity: 0.75 })
  );
  cotCrystal.position.set(0, 0.68, 0);
  group.add(cotCrystal);

  // Cohen's kappa meter bar on right
  const kappaBar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.11, 1.4, 16),
    new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x065f46, emissiveIntensity: 0.65 })
  );
  kappaBar.position.set(2.15, -0.25, -0.2);
  group.add(kappaBar);

  let statusSprite = null;
  let targetTilt = 0;

  function sync(sim) {
    if (!sim) return;

    // Position bias tilts beam heavily toward Slot A when posSwap === 0
    targetTilt = sim.posSwap ? 0.0 : 0.32;
    beam.material.color.setHex(sim.posSwap && sim.rubricDesign ? 0x34d399 : 0xfb7185);
    beam.material.emissive.setHex(sim.posSwap && sim.rubricDesign ? 0x065f46 : 0x9f1239);

    candA.material.color.setHex(sim.posSwap ? 0x38bdf8 : 0xfb7185);
    candA.scale.setScalar(sim.posSwap ? 1.0 : 1.18);
    candB.scale.setScalar(sim.rubricDesign ? 1.0 : 0.85);

    swapArc.visible = sim.posSwap === 1;

    cotCrystal.material.color.setHex(sim.cotFirst ? 0x38bdf8 : 0x64748b);
    cotCrystal.material.emissive.setHex(sim.cotFirst ? 0x0284c7 : 0x1e293b);
    cotCrystal.scale.setScalar(sim.cotFirst ? 1.1 : 0.72);

    const kScale = Math.max(0.2, Math.min(1.0, sim.cohenKappa || 0.25));
    kappaBar.scale.y = kScale;
    kappaBar.position.y = -0.95 + kScale * 0.7;
    kappaBar.material.color.setHex(sim.cohenKappa >= 0.8 ? 0x34d399 : sim.cohenKappa >= 0.6 ? 0xfbbf24 : 0xfb7185);

    if (statusSprite) {
      group.remove(statusSprite);
      disposeObject3D(statusSprite);
    }
    statusSprite = createSubBloomLabelSprite(`${sim.statusLabel} · Cohen κ ${sim.cohenKappa}`, {
      subtext: `Pos Bias ${sim.positionBiasPct}% · Verbosity Bias ${sim.verbosityBiasPct}%`,
      accent: sim.statusLabel === 'JUDGE CALIBRATED' ? '#34d399' : !sim.posSwap || !sim.rubricDesign ? '#fb7185' : '#fbbf24',
      scale: 0.78,
    });
    statusSprite.position.set(0, 1.5, 0);
    group.add(statusSprite);
  }

  function update(elapsed, reducedMotion = false) {
    const amp = reducedMotion ? 0.15 : 1.0;
    group.rotation.y = Math.sin(elapsed * 0.24) * 0.18 * amp;
    beamGroup.rotation.z = targetTilt + Math.sin(elapsed * 1.5) * 0.03 * amp;
    cotCrystal.rotation.y = elapsed * 1.2 * amp;
    cotCrystal.position.y = 0.68 + Math.sin(elapsed * 2.0) * 0.08 * amp;
  }

  function dispose() {
    disposeObject3D(group);
  }

  return { group, sync, update, dispose };
}
