/**
 * Bespoke 3D Renderer: Latency vs. Throughput & Routing (`latency-throughput-routing`)
 * 3D Pareto Frontier Curve + Semantic Cache Orb + 8B->70B Cascade Splitter + SLA Gate
 */
import * as THREE from 'three';
import { createSubBloomLabelSprite, disposeObject3D } from '../sharedPrimitives.js';

export function createLatencyThroughputRenderer() {
  const group = new THREE.Group();

  // Pareto frontier curve (low cost/latency knee bending up into SLA breach cliff)
  const curvePts = [];
  for (let i = 0; i <= 20; i++) {
    const u = i / 20;
    const x = -1.9 + u * 3.8;
    const y = -0.85 + Math.pow(u, 2.6) * 1.75;
    curvePts.push(new THREE.Vector3(x, y, 0));
  }
  const paretoLine = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(curvePts),
    new THREE.LineBasicMaterial({ color: 0xfbbf24 })
  );
  group.add(paretoLine);

  // Operating point beacon on the Pareto curve
  const opOrb = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.32, 1),
    new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x065f46, emissiveIntensity: 0.85 })
  );
  group.add(opOrb);

  // 8B Fast Tier cube & 70B Frontier icosahedron
  const fast8b = new THREE.Mesh(
    new THREE.BoxGeometry(0.45, 0.45, 0.45),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0369a1, emissiveIntensity: 0.65 })
  );
  fast8b.position.set(-1.35, 0.65, -0.35);
  group.add(fast8b);

  const frontier70b = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.5, 1),
    new THREE.MeshStandardMaterial({ color: 0xa78bfa, emissive: 0x5b21b6, emissiveIntensity: 0.65 })
  );
  frontier70b.position.set(1.35, 0.65, -0.35);
  group.add(frontier70b);

  // Semantic Cache halo ring around fast tier
  const cacheHalo = new THREE.Mesh(
    new THREE.TorusGeometry(0.45, 0.035, 10, 28),
    new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x059669, emissiveIntensity: 0.85 })
  );
  cacheHalo.position.set(-1.35, 0.65, -0.35);
  group.add(cacheHalo);

  let statusSprite = null;

  function sync(sim) {
    if (!sim) return;

    const u = Math.min(1, Math.max(0.08, (sim.p95TtftMs - 60) / 700));
    opOrb.position.set(-1.9 + u * 3.8, -0.85 + Math.pow(u, 2.6) * 1.75 + 0.12, 0.15);
    opOrb.material.color.setHex(sim.statusLabel === 'PARETO OPTIMAL' ? 0x34d399 : !sim.slaPass ? 0xfb7185 : 0xfbbf24);

    fast8b.visible = sim.routingTier === 1;
    cacheHalo.visible = sim.semanticCache === 1;
    frontier70b.scale.setScalar(sim.routingTier === 0 ? 1.25 : 0.85);
    frontier70b.material.color.setHex(sim.routingTier === 0 ? 0xfb7185 : 0xa78bfa);

    if (statusSprite) {
      group.remove(statusSprite);
      disposeObject3D(statusSprite);
    }
    statusSprite = createSubBloomLabelSprite(`${sim.statusLabel} · $${sim.costPer1MTokUsd}/1M`, {
      subtext: `P95 TTFT ${sim.p95TtftMs}ms · SLA ${sim.slaPass ? 'PASS' : 'BREACH!'}`,
      accent: sim.statusLabel === 'PARETO OPTIMAL' ? '#34d399' : !sim.slaPass ? '#fb7185' : '#fbbf24',
      scale: 0.78,
    });
    statusSprite.position.set(0, 1.5, 0);
    group.add(statusSprite);
  }

  function update(elapsed, reducedMotion = false) {
    const amp = reducedMotion ? 0.15 : 1.0;
    group.rotation.y = Math.sin(elapsed * 0.24) * 0.18 * amp;
    opOrb.rotation.y = elapsed * 1.2 * amp;
    fast8b.rotation.y = elapsed * 0.9 * amp;
    frontier70b.rotation.y = -elapsed * 0.45 * amp;
    cacheHalo.rotation.x = elapsed * 1.1 * amp;
  }

  function dispose() {
    disposeObject3D(group);
  }

  return { group, sync, update, dispose };
}
