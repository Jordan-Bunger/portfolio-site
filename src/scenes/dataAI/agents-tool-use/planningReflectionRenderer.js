/**
 * Bespoke 3D Renderer: Planning, Reflection & Self-Correction (`planning-reflection`)
 * 3D Plan-and-Execute Milestone DAG -> External Test Oracle -> Bounded Reflection Arc
 */
import * as THREE from 'three';
import { createSubBloomLabelSprite, disposeObject3D } from '../sharedPrimitives.js';

export function createPlanningReflectionRenderer() {
  const group = new THREE.Group();

  // 4 Plan DAG nodes flowing left -> right
  const nodePos = [
    [-2.1, 0.2, 0],
    [-0.75, 0.55, 0.25],
    [-0.75, -0.45, -0.25],
    [0.65, 0.05, 0],
  ];
  const dagNodes = nodePos.map((p, idx) => {
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.34, 0.34),
      new THREE.MeshStandardMaterial({ color: idx === 0 ? 0x38bdf8 : 0xfb7185, emissive: 0x1e293b, emissiveIntensity: 0.55 })
    );
    m.position.set(p[0], p[1], p[2]);
    group.add(m);
    return m;
  });

  // External Verifier Oracle Diamond on right
  const oracle = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.48, 0),
    new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x059669, emissiveIntensity: 0.85 })
  );
  oracle.position.set(1.95, 0.05, 0);
  group.add(oracle);

  // Reflection return arc curving over the DAG back to Executor
  const reflectCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(1.95, 0.45, 0),
    new THREE.Vector3(0.65, 1.15, 0.3),
    new THREE.Vector3(-0.75, 0.95, 0.25),
  ]);
  const reflectTube = new THREE.Mesh(
    new THREE.TubeGeometry(reflectCurve, 28, 0.04, 8, false),
    new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xb45309, emissiveIntensity: 0.8 })
  );
  group.add(reflectTube);

  const traceOrb = new THREE.Mesh(
    new THREE.SphereGeometry(0.12, 12, 12),
    new THREE.MeshStandardMaterial({ color: 0xfde68a, emissive: 0xfbbf24, emissiveIntensity: 1.0 })
  );
  group.add(traceOrb);

  let state = { planArch: 2, infiniteLoopRisk: false };
  let statusSprite = null;

  function sync(sim) {
    if (!sim) return;
    state = { planArch: sim.planArch, infiniteLoopRisk: sim.infiniteLoopRisk };

    dagNodes[1].visible = sim.planArch >= 1;
    dagNodes[2].visible = sim.planArch >= 1;
    reflectTube.visible = sim.planArch === 2 && sim.maxReflect > 0;
    traceOrb.visible = reflectTube.visible;

    const oracleCol = sim.verifierType === 1 ? 0x34d399 : 0xfb7185;
    oracle.material.color.setHex(oracleCol);
    oracle.material.emissive.setHex(oracleCol);
    reflectTube.material.color.setHex(sim.sycophancyTrap || sim.infiniteLoopRisk ? 0xfb7185 : 0x34d399);

    if (statusSprite) {
      group.remove(statusSprite);
      disposeObject3D(statusSprite);
    }
    statusSprite = createSubBloomLabelSprite(`${sim.statusLabel} · ${sim.solveRatePct}%`, {
      subtext: `Cost ${sim.costMultX}× · Retries ${sim.maxReflect} · ${sim.verifierType ? 'External' : 'Self-Only!'}`,
      accent: sim.statusLabel === 'VERIFIED OPTIMAL' ? '#34d399' : '#fb7185',
      scale: 0.78,
    });
    statusSprite.position.set(0, 1.58, 0);
    group.add(statusSprite);
  }

  function update(elapsed, reducedMotion = false) {
    const amp = reducedMotion ? 0.15 : 1.0;
    group.rotation.y = Math.sin(elapsed * 0.24) * 0.15 * amp;
    oracle.rotation.y = elapsed * 0.9 * amp;
    if (traceOrb.visible) {
      const speed = (state.infiniteLoopRisk ? 1.4 : 0.45) * (reducedMotion ? 0.2 : 1.0);
      reflectCurve.getPointAt((elapsed * speed) % 1, traceOrb.position);
    }
  }

  function dispose() {
    disposeObject3D(group);
  }

  return { group, sync, update, dispose };
}
