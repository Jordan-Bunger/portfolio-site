/**
 * Bespoke 3D Renderer: Multi-Agent Routing & Handoffs (`multi-agent-orchestration`)
 * Center Supervisor Core radiating Typed State Spokes to Orbiting Specialists + Circuit Breaker Rings
 */
import * as THREE from 'three';
import { createSubBloomLabelSprite, disposeObject3D } from '../sharedPrimitives.js';

export function createMultiAgentRenderer() {
  const group = new THREE.Group();

  // Central Supervisor Dodecahedron
  const supervisor = new THREE.Mesh(
    new THREE.DodecahedronGeometry(0.45, 0),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.7 })
  );
  group.add(supervisor);

  // Up to 10 orbiting specialist nodes + breaker halos + connecting lines
  const MAX_A = 10;
  const specialists = [];
  for (let i = 0; i < MAX_A; i += 1) {
    const a = (i / 4) * Math.PI * 2;
    const node = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.22, 0),
      new THREE.MeshStandardMaterial({ color: 0xfb7185, emissive: 0x9f1239, emissiveIntensity: 0.65 })
    );
    node.position.set(Math.cos(a) * 1.65, Math.sin(i * 1.1) * 0.32, Math.sin(a) * 1.65);
    group.add(node);

    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(0.32, 0.025, 8, 24),
      new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x059669, emissiveIntensity: 0.8 })
    );
    halo.position.copy(node.position);
    group.add(halo);

    const spokeGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), node.position.clone()]);
    const spoke = new THREE.Line(
      spokeGeo,
      new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.72 })
    );
    group.add(spoke);

    specialists.push({ node, halo, spoke, index: i });
  }

  let state = { numAgents: 4, loopRisk: false };
  let statusSprite = null;

  function sync(sim) {
    if (!sim) return;
    state = { numAgents: sim.numAgents, loopRisk: sim.loopRisk };

    supervisor.visible = sim.topology !== 1;
    supervisor.material.color.setHex(sim.topology === 2 ? 0x34d399 : 0xfbbf24);

    const n = sim.numAgents;
    specialists.forEach(({ node, halo, spoke, index }) => {
      const active = index < n;
      node.visible = active;
      halo.visible = active && sim.circuitBreaker === 1;
      spoke.visible = active;
      if (active) {
        const a = (index / n) * Math.PI * 2;
        const r = sim.handoffPayload === 0 ? 1.95 : 1.55;
        node.position.set(Math.cos(a) * r, Math.sin(index * 1.2) * 0.3, Math.sin(a) * r);
        halo.position.copy(node.position);
        node.material.color.setHex(sim.loopRisk ? 0xfb7185 : sim.statusLabel === 'SWARM OPTIMAL' ? 0x34d399 : 0x38bdf8);

        const nextIdx = (index + 1) % n;
        const nextA = (nextIdx / n) * Math.PI * 2;
        const posAttr = spoke.geometry.attributes.position;
        if (sim.topology === 1) {
          // Peer-to-peer ping-pong ring!
          posAttr.setXYZ(0, node.position.x, node.position.y, node.position.z);
          posAttr.setXYZ(1, Math.cos(nextA) * r, Math.sin(nextIdx * 1.2) * 0.3, Math.sin(nextA) * r);
          spoke.material.color.setHex(0xfb7185);
        } else {
          posAttr.setXYZ(0, 0, 0, 0);
          posAttr.setXYZ(1, node.position.x, node.position.y, node.position.z);
          spoke.material.color.setHex(sim.handoffPayload ? 0x34d399 : 0xfbbf24);
        }
        posAttr.needsUpdate = true;
      }
    });

    if (statusSprite) {
      group.remove(statusSprite);
      disposeObject3D(statusSprite);
    }
    statusSprite = createSubBloomLabelSprite(`${sim.statusLabel} · ${sim.reliabilityPct}%`, {
      subtext: `${sim.numAgents} Agents · Bloat ${sim.contextBloatX}×`,
      accent: sim.statusLabel === 'SWARM OPTIMAL' ? '#34d399' : '#fb7185',
      scale: 0.78,
    });
    statusSprite.position.set(0, 1.55, 0);
    group.add(statusSprite);
  }

  function update(elapsed, reducedMotion = false) {
    const amp = reducedMotion ? 0.15 : 1.0;
    group.rotation.y = elapsed * (state.loopRisk ? 0.75 : 0.22) * amp;
    supervisor.rotation.y = -elapsed * 0.6 * amp;
  }

  function dispose() {
    disposeObject3D(group);
  }

  return { group, sync, update, dispose };
}
