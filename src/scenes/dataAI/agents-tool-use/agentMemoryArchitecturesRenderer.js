/**
 * Bespoke 3D Renderer: Short-Term & Episodic Memory (`agent-memory-architectures`)
 * 3 Tiered Memory Cylinders: Working Context Buffer, Episodic Vector Cloud & Semantic KV Core
 */
import * as THREE from 'three';
import { createSubBloomLabelSprite, disposeObject3D } from '../sharedPrimitives.js';

export function createAgentMemoryRenderer() {
  const group = new THREE.Group();

  // Left: Working Context Cylinder + 64K ceiling ring
  const workingCyl = new THREE.Mesh(
    new THREE.CylinderGeometry(0.45, 0.45, 1.0, 20),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0369a1, emissiveIntensity: 0.55 })
  );
  workingCyl.position.set(-1.75, -0.45, 0);
  group.add(workingCyl);

  const ctxCap = new THREE.Mesh(
    new THREE.TorusGeometry(0.58, 0.035, 10, 28),
    new THREE.MeshStandardMaterial({ color: 0xfb7185, emissive: 0xbe123c, emissiveIntensity: 0.9 })
  );
  ctxCap.rotation.x = Math.PI / 2;
  ctxCap.position.set(-1.75, 0.35, 0);
  group.add(ctxCap);

  // Center: Episodic Vector Memory Ring + glowing memories
  const epiGroup = new THREE.Group();
  const epiOrbs = [];
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2;
    const orb = new THREE.Mesh(
      new THREE.SphereGeometry(0.12, 12, 12),
      new THREE.MeshStandardMaterial({ color: 0xfb7185, emissive: 0x9f1239, emissiveIntensity: 0.75 })
    );
    orb.position.set(Math.cos(a) * 0.72, Math.sin(i * 1.3) * 0.4, Math.sin(a) * 0.72);
    epiGroup.add(orb);
    epiOrbs.push(orb);
  }
  group.add(epiGroup);

  // Right: Semantic Profile Octahedron Crystal
  const semCrystal = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.48, 0),
    new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xb45309, emissiveIntensity: 0.75 })
  );
  semCrystal.position.set(1.85, 0.0, 0);
  group.add(semCrystal);

  let statusSprite = null;

  function sync(sim) {
    if (!sim) return;

    const h = Math.max(0.25, Math.min(2.3, (sim.ctxTokensK / 64) * 1.35));
    workingCyl.scale.y = h;
    workingCyl.position.y = -1.0 + h * 0.5;
    workingCyl.material.color.setHex(sim.ctxOverflow ? 0xfb7185 : 0x34d399);
    workingCyl.material.emissive.setHex(sim.ctxOverflow ? 0xbe123c : 0x059669);

    epiGroup.visible = sim.episodicStore === 1;
    semCrystal.visible = sim.profileMemory === 1;

    if (statusSprite) {
      group.remove(statusSprite);
      disposeObject3D(statusSprite);
    }
    statusSprite = createSubBloomLabelSprite(`${sim.statusLabel} · ${sim.crossSessionRecallPct}%`, {
      subtext: `Working ${sim.ctxTokensK}K tok · ${sim.turns} Turns · Noise ${sim.staleNoisePct}%`,
      accent: sim.ctxOverflow || sim.crossSessionRecallPct < 50 ? '#fb7185' : '#34d399',
      scale: 0.78,
    });
    statusSprite.position.set(0, 1.48, 0);
    group.add(statusSprite);
  }

  function update(elapsed, reducedMotion = false) {
    const amp = reducedMotion ? 0.15 : 1.0;
    group.rotation.y = Math.sin(elapsed * 0.22) * 0.15 * amp;
    epiGroup.rotation.y = elapsed * 0.65 * amp;
    semCrystal.rotation.y = -elapsed * 0.9 * amp;
    semCrystal.position.y = Math.sin(elapsed * 2.1) * 0.07 * amp;
  }

  function dispose() {
    disposeObject3D(group);
  }

  return { group, sync, update, dispose };
}
