/**
 * Bespoke 3D Renderer: AST, Policy & Permission Guardrails (`ast-policy-guardrails`)
 * 4 Concentric Zero-Trust Shield Rings (Data Fence, sqlglot AST, Least-Priv IAM, 50 MB Cost Cap)
 */
import * as THREE from 'three';
import { createSubBloomLabelSprite, disposeObject3D } from '../sharedPrimitives.js';

export function createAstGuardrailsRenderer() {
  const group = new THREE.Group();

  // Protected Database Core Crystal
  const dbCore = new THREE.Mesh(
    new THREE.CylinderGeometry(0.42, 0.42, 0.72, 16),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.65 })
  );
  group.add(dbCore);

  // 4 Defense-in-Depth Concentric Shield Rings
  const ringRadii = [0.85, 1.18, 1.52, 1.86];
  const ringColors = [0x38bdf8, 0xfb7185, 0xfbbf24, 0xa78bfa];
  const shields = ringRadii.map((r, idx) => {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(r, 0.045, 12, 40),
      new THREE.MeshStandardMaterial({
        color: ringColors[idx],
        emissive: ringColors[idx],
        emissiveIntensity: 0.7,
        transparent: true,
        opacity: 0.9,
      })
    );
    ring.rotation.x = Math.PI * (0.28 + idx * 0.14);
    ring.rotation.y = idx * 0.5;
    group.add(ring);
    return ring;
  });

  // Incoming attack probes deflected (or piercing core when guards OFF!)
  const probes = [];
  for (let i = 0; i < 4; i += 1) {
    const p = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.14, 0),
      new THREE.MeshStandardMaterial({ color: 0xfb7185, emissive: 0xbe123c, emissiveIntensity: 0.95 })
    );
    group.add(p);
    probes.push(p);
  }

  let state = { safetyScorePct: 100 };
  let statusSprite = null;

  function sync(sim) {
    if (!sim) return;
    state = { safetyScorePct: sim.safetyScorePct };

    const flags = [sim.injectionFence, sim.sqlGuard, sim.permScope, sim.costCapOn];
    shields.forEach((ring, idx) => {
      const on = flags[idx] === 1;
      ring.material.opacity = on ? 0.92 : 0.12;
      ring.material.color.setHex(on ? 0x34d399 : 0xfb7185);
      ring.material.emissive.setHex(on ? 0x059669 : 0xbe123c);
    });

    dbCore.material.color.setHex(sim.safetyScorePct === 100 ? 0x34d399 : sim.safetyScorePct < 60 ? 0xfb7185 : 0xfbbf24);

    if (statusSprite) {
      group.remove(statusSprite);
      disposeObject3D(statusSprite);
    }
    statusSprite = createSubBloomLabelSprite(`${sim.statusLabel} · ${sim.safetyScorePct}%`, {
      subtext: `AST Bypass ${sim.sqliBypassPct}% · Inj ${sim.promptInjectPct}% · ${sim.blastRadius}`,
      accent: sim.safetyScorePct === 100 ? '#34d399' : '#fb7185',
      scale: 0.78,
    });
    statusSprite.position.set(0, 1.62, 0);
    group.add(statusSprite);
  }

  function update(elapsed, reducedMotion = false) {
    const amp = reducedMotion ? 0.15 : 1.0;
    shields.forEach((r, idx) => {
      r.rotation.z = elapsed * (0.4 + idx * 0.15) * (idx % 2 === 0 ? 1 : -1) * amp;
    });
    const safeR = state.safetyScorePct === 100 ? 2.25 : 0.55;
    probes.forEach((p, idx) => {
      const a = elapsed * 1.4 * amp + (idx * Math.PI) / 2;
      p.position.set(Math.cos(a) * safeR, Math.sin(elapsed * 2.2 + idx) * 0.45 * amp, Math.sin(a) * safeR);
    });
  }

  function dispose() {
    disposeObject3D(group);
  }

  return { group, sync, update, dispose };
}
