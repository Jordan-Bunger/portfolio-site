/**
 * Bespoke 3D Renderer: Groundedness & RAG Failure Modes (`groundedness-rag-failures`)
 * 3D RAG Triad Pillars (Recall, Faithfulness, Citation Precision) + Grounded vs Hallucinating Claim Orbs
 */
import * as THREE from 'three';
import { createSubBloomLabelSprite, disposeObject3D } from '../sharedPrimitives.js';

export function createGroundednessRagRenderer() {
  const group = new THREE.Group();

  // Base Triad triangular platform
  const baseRing = new THREE.Mesh(
    new THREE.TorusGeometry(1.75, 0.04, 10, 3),
    new THREE.MeshStandardMaterial({ color: 0x64748b, emissive: 0x1e293b, emissiveIntensity: 0.5 })
  );
  baseRing.rotation.x = Math.PI / 2;
  baseRing.position.y = -0.95;
  group.add(baseRing);

  // 3 Triad Pillars: Context Recall, Faithfulness, Citation Precision
  const pillarPositions = [
    [-1.5, -0.5, 0.75],
    [1.5, -0.5, 0.75],
    [0.0, -0.5, -1.35],
  ];
  const pillarColors = [0x38bdf8, 0x34d399, 0xf472b6];
  const pillars = pillarPositions.map((p, idx) => {
    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.32, 1.0, 16),
      new THREE.MeshStandardMaterial({ color: pillarColors[idx], emissive: pillarColors[idx], emissiveIntensity: 0.45 })
    );
    mesh.position.set(p[0], p[1], p[2]);
    group.add(mesh);
    return mesh;
  });

  // Central NLI Verification Shield Ring
  const nliShield = new THREE.Mesh(
    new THREE.TorusGeometry(0.68, 0.05, 12, 32),
    new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x059669, emissiveIntensity: 0.9 })
  );
  nliShield.position.set(0, 0.15, 0);
  group.add(nliShield);

  // 6 Claim Orbs orbiting center (emerald when grounded, crimson drifting outward when hallucinating!)
  const claimOrbs = [];
  for (let i = 0; i < 6; i += 1) {
    const orb = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 12, 12),
      new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x059669, emissiveIntensity: 0.85 })
    );
    group.add(orb);
    claimOrbs.push(orb);
  }

  let state = { hallucPct: 1, citationVerify: 1 };
  let statusSprite = null;

  function sync(sim) {
    if (!sim) return;
    state = { hallucPct: sim.hallucinationPct, citationVerify: sim.citationVerify };

    const vals = [sim.ctxRecallPct, sim.faithfulnessPct, sim.citationPrecPct];
    pillars.forEach((m, idx) => {
      const h = Math.max(0.25, (vals[idx] / 100) * 1.85);
      m.scale.y = h;
      m.position.y = -0.95 + h * 0.5;
      const bad = vals[idx] < 70;
      m.material.color.setHex(bad ? 0xfb7185 : pillarColors[idx]);
      m.material.emissive.setHex(bad ? 0xbe123c : pillarColors[idx]);
    });

    nliShield.visible = sim.citationVerify === 1;
    const badClaims = Math.round((sim.hallucinationPct / 100) * 6);
    claimOrbs.forEach((orb, idx) => {
      const isHalluc = idx < badClaims;
      orb.material.color.setHex(isHalluc ? 0xfb7185 : 0x34d399);
      orb.material.emissive.setHex(isHalluc ? 0xbe123c : 0x059669);
    });

    if (statusSprite) {
      group.remove(statusSprite);
      disposeObject3D(statusSprite);
    }
    statusSprite = createSubBloomLabelSprite(`${sim.statusLabel} · Triad ${sim.ragTriadScore}`, {
      subtext: `Faithful ${sim.faithfulnessPct}% · Halluc ${sim.hallucinationPct}% · Cite ${sim.citationPrecPct}%`,
      accent: sim.statusLabel === 'GROUNDED OPTIMAL' ? '#34d399' : '#fb7185',
      scale: 0.78,
    });
    statusSprite.position.set(0, 1.5, 0);
    group.add(statusSprite);
  }

  function update(elapsed, reducedMotion = false) {
    const amp = reducedMotion ? 0.15 : 1.0;
    group.rotation.y = Math.sin(elapsed * 0.22) * 0.18 * amp;
    nliShield.rotation.y = elapsed * 0.85 * amp;
    nliShield.rotation.x = Math.sin(elapsed * 0.5) * 0.35 * amp;

    const badClaims = Math.round((state.hallucPct / 100) * 6);
    claimOrbs.forEach((orb, idx) => {
      const isHalluc = idx < badClaims;
      const r = isHalluc ? 1.15 + Math.sin(elapsed * 3.0 + idx) * 0.25 * amp : 0.48;
      const a = elapsed * (isHalluc ? 1.6 : 0.9) * amp + (idx / 6) * Math.PI * 2;
      orb.position.set(Math.cos(a) * r, 0.15 + Math.sin(elapsed * 2.2 + idx) * (isHalluc ? 0.38 : 0.12) * amp, Math.sin(a) * r);
    });
  }

  function dispose() {
    disposeObject3D(group);
  }

  return { group, sync, update, dispose };
}
