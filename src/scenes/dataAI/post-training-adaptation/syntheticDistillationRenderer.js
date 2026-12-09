/**
 * Bespoke 3D Renderer: Synthetic Data & Distillation (`synthetic-distillation`)
 * Frontier Teacher Polyhedron -> Verifier & MinHash Sieve Rings -> Compact Fast Student Crystal
 */
import * as THREE from 'three';
import { createSubBloomLabelSprite, disposeObject3D } from '../sharedPrimitives.js';

export function createSyntheticDistillationRenderer() {
  const group = new THREE.Group();

  // Large Frontier Teacher Icosahedron on the left
  const teacherMesh = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.68, 1),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0369a1, emissiveIntensity: 0.65 })
  );
  teacherMesh.position.set(-1.75, 0, 0);
  group.add(teacherMesh);

  // 3 Sieve filter rings in the middle (Verifier, Dedupe, Decontam)
  const sieveRings = [-0.45, 0.15, 0.75].map((x, idx) => {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.62 - idx * 0.08, 0.045, 10, 36),
      new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0x92400e, emissiveIntensity: 0.7 })
    );
    ring.rotation.y = Math.PI / 2;
    ring.position.set(x, 0, 0);
    group.add(ring);
    return ring;
  });

  // Compact High-Speed Student Crystal on the right
  const studentMesh = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.42, 0),
    new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x065f46, emissiveIntensity: 0.75 })
  );
  studentMesh.position.set(1.85, 0, 0);
  group.add(studentMesh);

  // Flowing synthetic trajectory particles
  const particles = [];
  for (let i = 0; i < 10; i++) {
    const p = new THREE.Mesh(
      new THREE.SphereGeometry(0.08, 10, 10),
      new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x059669, emissiveIntensity: 0.9 })
    );
    p.userData.phase = i / 10;
    p.userData.yOff = Math.sin(i * 1.7) * 0.34;
    p.userData.zOff = Math.cos(i * 1.3) * 0.28;
    group.add(p);
    particles.push(p);
  }

  let state = { modelCollapse: false, studentSizeB: 1 };
  let statusSprite = null;

  function sync(sim) {
    if (!sim) return;
    state = { modelCollapse: sim.modelCollapse, studentSizeB: sim.studentSizeB };

    const sScale = [0.72, 1.0, 1.28][sim.studentSizeB];
    studentMesh.scale.setScalar(sim.modelCollapse ? 0.52 : sScale);
    studentMesh.material.color.setHex(sim.modelCollapse ? 0xfb7185 : sim.statusLabel === 'DISTILL OPTIMAL' ? 0x34d399 : 0xfbbf24);

    teacherMesh.material.color.setHex(sim.distillSource === 0 ? 0x64748b : 0x38bdf8);

    // Filter ring states: [Verifier, Dedupe, Decontam]
    const flags = [sim.distillSource > 0, sim.diversityDedupe === 1, sim.decontamCheck === 1];
    sieveRings.forEach((ring, i) => {
      ring.material.color.setHex(flags[i] ? 0x34d399 : 0xfb7185);
      ring.material.emissive.setHex(flags[i] ? 0x065f46 : 0x9f1239);
    });

    particles.forEach((p) => {
      p.material.color.setHex(sim.modelCollapse ? 0xfb7185 : 0x34d399);
    });

    if (statusSprite) {
      group.remove(statusSprite);
      disposeObject3D(statusSprite);
    }
    statusSprite = createSubBloomLabelSprite(`${sim.statusLabel} · ${sim.studentRetainPct}%`, {
      subtext: `${sim.costSpeedupX}× Faster · Bench Leak ${sim.benchLeakPct}%`,
      accent: sim.statusLabel === 'DISTILL OPTIMAL' ? '#34d399' : sim.modelCollapse || !sim.decontamCheck ? '#fb7185' : '#fbbf24',
      scale: 0.78,
    });
    statusSprite.position.set(0, 1.5, 0);
    group.add(statusSprite);
  }

  function update(elapsed, reducedMotion = false) {
    const amp = reducedMotion ? 0.15 : 1.0;
    group.rotation.y = Math.sin(elapsed * 0.24) * 0.18 * amp;
    teacherMesh.rotation.y = elapsed * 0.45 * amp;
    studentMesh.rotation.y = -elapsed * 1.15 * amp;
    sieveRings.forEach((r, idx) => {
      r.rotation.x = elapsed * (0.6 + idx * 0.25) * amp;
    });
    particles.forEach((p) => {
      const t = (p.userData.phase + elapsed * 0.35 * amp) % 1;
      const spread = state.modelCollapse ? 0.1 : 1.0;
      p.position.set(-1.55 + t * 3.2, p.userData.yOff * spread, p.userData.zOff * spread);
    });
  }

  function dispose() {
    disposeObject3D(group);
  }

  return { group, sync, update, dispose };
}
