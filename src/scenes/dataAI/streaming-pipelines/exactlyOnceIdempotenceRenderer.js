/**
 * Bespoke 3D Topic Renderer: Exactly-Once & Idempotent Producers
 * (`streaming-pipelines/exactly-once-idempotence`)
 *
 * 4-stage Transactional Commit Pipeline (Producer PID+Seq → 2PC Coordinator →
 * Read-Committed Reader → Idempotent Sink DB) with glowing emerald Dedupe Shields
 * absorbing duplicate retry orbs (or flashing crimson double-charges when disabled).
 */

import * as THREE from 'three';
import { createSubBloomLabelSprite, disposeObject3D } from '../sharedPrimitives.js';

export function createExactlyOnceRenderer() {
  const root = new THREE.Group();
  let dynamicGroup = null;
  let state = { orbs: [], shields: [] };

  function rebuild(sim, stepIndex = 0) {
    if (dynamicGroup) {
      root.remove(dynamicGroup);
      disposeObject3D(dynamicGroup);
    }
    dynamicGroup = new THREE.Group();
    root.add(dynamicGroup);

    const orbs = [];
    const shields = [];

    const nodes = [
      { x: -2.4, label: 'Producer', ok: sim.idempotentProducer === 1, sub: sim.idempotentProducer ? 'PID+Seq' : 'No Seq!' },
      { x: -0.8, label: '2PC Broker', ok: sim.transactionsOn === 1, sub: sim.transactionsOn ? 'Atomic TX' : 'No TX' },
      { x: 0.8, label: 'Consumer', ok: sim.readCommitted === 1, sub: sim.readCommitted ? 'Committed' : 'Dirty!' },
      { x: 2.4, label: 'Sink DB', ok: sim.idempotentSink === 1, sub: sim.idempotentSink ? 'UPSERT' : 'Blind INS!' },
    ];

    nodes.forEach((n, idx) => {
      const col = n.ok ? 0x34d399 : 0xfb7185;
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(0.68, 0.56, 0.56),
        new THREE.MeshStandardMaterial({
          color: col,
          emissive: col,
          emissiveIntensity: n.ok ? 0.48 : 0.78,
          roughness: 0.25,
        })
      );
      box.position.set(n.x, 0, 0);
      dynamicGroup.add(box);

      // Emerald Dedupe Shield Ring around protected stages
      if (n.ok) {
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(0.54, 0.032, 10, 28),
          new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x34d399, emissiveIntensity: 0.72 })
        );
        ring.position.set(n.x, 0, 0);
        dynamicGroup.add(ring);
        shields.push(ring);
      }

      const lbl = createSubBloomLabelSprite(n.label, {
        subtext: n.sub,
        accent: n.ok ? '#34d399' : '#fb7185',
        scale: 0.46,
        maxWidth: 160,
      });
      lbl.position.set(n.x, 0.78, 0);
      dynamicGroup.add(lbl);

      if (idx > 0) {
        const prevX = nodes[idx - 1].x;
        const from = new THREE.Vector3(prevX + 0.36, 0, 0);
        const to = new THREE.Vector3(n.x - 0.36, 0, 0);
        const tubeCol = n.ok ? 0x38bdf8 : 0xfb7185;
        const tube = new THREE.Mesh(
          new THREE.TubeGeometry(new THREE.LineCurve3(from, to), 4, 0.036, 8, false),
          new THREE.MeshStandardMaterial({ color: tubeCol, emissive: tubeCol, emissiveIntensity: 0.55 })
        );
        dynamicGroup.add(tube);

        const pktCount = sim.retryStorm ? 2 : 1;
        for (let k = 0; k < pktCount; k += 1) {
          const orb = new THREE.Mesh(
            new THREE.SphereGeometry(0.075, 10, 10),
            new THREE.MeshBasicMaterial({ color: k === 1 ? 0xfbbf24 : 0x34d399 })
          );
          dynamicGroup.add(orb);
          orbs.push({ mesh: orb, from, to, offset: idx * 0.25 + k * 0.42 });
        }
      }
    });

    const header = createSubBloomLabelSprite(
      `Guarantee: ${sim.semanticsLabel} · ${sim.isExact ? 'EXACT' : 'LEAKING'}`,
      {
        subtext: `Duplicates ${sim.totalDuplicates} · Dirty Reads ${sim.dirtyAbortedReads} · Commit ${sim.commitOverheadMs} ms`,
        accent: sim.isExact ? '#34d399' : '#fb7185',
        scale: 0.86,
        maxWidth: 460,
      }
    );
    header.position.set(0, 1.78, 0);
    dynamicGroup.add(header);

    state = { orbs, shields };
  }

  return {
    group: root,
    sync(sim, stepIndex) {
      rebuild(sim, stepIndex);
    },
    update(elapsed, reducedMotion = false) {
      if (reducedMotion) return;
      root.rotation.y = Math.sin(elapsed * 0.22) * 0.16;
      state.shields.forEach((s, i) => {
        s.rotation.y = elapsed * 0.9 + i;
      });
      state.orbs.forEach((o) => {
        const t = (elapsed * 0.82 + o.offset) % 1;
        o.mesh.position.lerpVectors(o.from, o.to, t);
      });
    },
    dispose() {
      disposeObject3D(root);
    },
  };
}
