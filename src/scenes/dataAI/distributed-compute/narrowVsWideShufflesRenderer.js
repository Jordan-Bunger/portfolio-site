/**
 * Bespoke 3D Topic Renderer: Narrow vs. Wide Shuffle Stages
 * (`distributed-compute/narrow-vs-wide-shuffles`)
 *
 * Parallel straight cyan 1:1 pipelines in Narrow mode vs an explosive glowing
 * All-to-All Bipartite Shuffle Lattice in Wide mode, with dynamically sized
 * output partition blocks reflecting 128 MB sweet-spot vs tiny-shard fragmentation.
 */

import * as THREE from 'three';
import { createSubBloomLabelSprite, disposeObject3D } from '../sharedPrimitives.js';

export function createNarrowVsWideRenderer() {
  const root = new THREE.Group();
  let dynamicGroup = null;
  let state = { pulses: [] };

  function rebuild(sim, stepIndex = 0) {
    if (dynamicGroup) {
      root.remove(dynamicGroup);
      disposeObject3D(dynamicGroup);
    }
    dynamicGroup = new THREE.Group();
    root.add(dynamicGroup);

    const step = sim?.steps?.[stepIndex] || sim?.steps?.[0] || { visualPhase: 'shuffle' };
    const phase = step.visualPhase || 'shuffle';
    const pulses = [];

    const inVis = Math.min(8, sim.inputPartitions);
    const outVis = Math.min(10, Math.max(4, Math.round(sim.outPartitions / (sim.outPartitions > 12 ? 4 : 1))));

    const inPts = [];
    for (let i = 0; i < inVis; i += 1) {
      const y = ((i - (inVis - 1) / 2) / Math.max(1, inVis - 1)) * 2.1;
      const p = new THREE.Vector3(-2.15, y, 0);
      inPts.push(p);

      const block = new THREE.Mesh(
        new THREE.BoxGeometry(0.45, 0.18, 0.36),
        new THREE.MeshStandardMaterial({
          color: 0x38bdf8,
          emissive: 0x0ea5e9,
          emissiveIntensity: phase === 'read' ? 0.8 : 0.38,
        })
      );
      block.position.copy(p);
      dynamicGroup.add(block);
    }

    const outCol =
      sim.partitionHealth === 'OPTIMAL'
        ? 0x34d399
        : sim.partitionHealth === 'TOO TINY'
          ? 0xfbbf24
          : 0xfb7185;
    const outH = sim.partitionHealth === 'TOO TINY' ? 0.09 : sim.partitionHealth === 'TOO LARGE' ? 0.3 : 0.19;

    const outPts = [];
    for (let j = 0; j < outVis; j += 1) {
      const y = ((j - (outVis - 1) / 2) / Math.max(1, outVis - 1)) * 2.1;
      const p = new THREE.Vector3(2.15, y, 0);
      outPts.push(p);

      const block = new THREE.Mesh(
        new THREE.BoxGeometry(0.45, outH, 0.36),
        new THREE.MeshStandardMaterial({
          color: outCol,
          emissive: outCol,
          emissiveIntensity: phase === 'output' || phase === 'emit' ? 0.8 : 0.4,
        })
      );
      block.position.copy(p);
      dynamicGroup.add(block);
    }

    if (!sim.isWide) {
      // Narrow 1:1 / local-merge straight cyan rails (zero crossing!)
      inPts.forEach((ip, idx) => {
        const target = outPts[Math.min(outPts.length - 1, Math.floor((idx / inPts.length) * outPts.length))];
        const from = new THREE.Vector3(ip.x + 0.25, ip.y, 0);
        const to = new THREE.Vector3(target.x - 0.25, target.y, 0);
        const tube = new THREE.Mesh(
          new THREE.TubeGeometry(new THREE.LineCurve3(from, to), 4, 0.028, 8, false),
          new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x06b6d4, emissiveIntensity: 0.6 })
        );
        dynamicGroup.add(tube);

        const orb = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), new THREE.MeshBasicMaterial({ color: 0x34d399 }));
        dynamicGroup.add(orb);
        pulses.push({ mesh: orb, from, to, offset: idx * 0.14 });
      });
    } else {
      // Wide All-to-All Bipartite Shuffle Lattice
      inPts.forEach((ip, i) => {
        outPts.forEach((op, j) => {
          const from = new THREE.Vector3(ip.x + 0.25, ip.y, 0);
          const to = new THREE.Vector3(op.x - 0.25, op.y, 0);
          const line = new THREE.Line(
            new THREE.BufferGeometry().setFromPoints([from, to]),
            new THREE.LineBasicMaterial({ color: 0xfb7185, transparent: true, opacity: 0.38 })
          );
          dynamicGroup.add(line);

          if ((i + j) % 3 === 0) {
            const orb = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 8), new THREE.MeshBasicMaterial({ color: 0xfb7185 }));
            dynamicGroup.add(orb);
            pulses.push({ mesh: orb, from, to, offset: (i * 0.19 + j * 0.27) % 1 });
          }
        });
      });
    }

    const inLbl = createSubBloomLabelSprite(`${sim.inputPartitions} In Parts`, { accent: '#38bdf8', scale: 0.48, maxWidth: 160 });
    inLbl.position.set(-2.15, 1.44, 0);
    const outLbl = createSubBloomLabelSprite(`${sim.outPartitions} Out (${sim.avgPartitionMb} MB)`, {
      accent: `#${outCol.toString(16).padStart(6, '0')}`,
      scale: 0.48,
      maxWidth: 210,
    });
    outLbl.position.set(2.15, 1.44, 0);
    dynamicGroup.add(inLbl, outLbl);

    const header = createSubBloomLabelSprite(
      sim.isWide ? `WIDE Shuffle · ${sim.networkShuffleGb} GB (${sim.shuffleEdges} Edges)` : `NARROW Pipeline · 0 GB Shuffle`,
      {
        subtext: `Sizing: ${sim.partitionHealth} (${sim.avgPartitionMb} MB/part) · ${sim.runtimeSec}s`,
        accent: !sim.isWide || sim.partitionHealth === 'OPTIMAL' ? '#34d399' : '#fb7185',
        scale: 0.86,
        maxWidth: 460,
      }
    );
    header.position.set(0, 1.82, 0);
    dynamicGroup.add(header);

    state = { pulses };
  }

  return {
    group: root,
    sync(sim, stepIndex) {
      rebuild(sim, stepIndex);
    },
    update(elapsed, reducedMotion = false) {
      if (reducedMotion) return;
      root.rotation.y = Math.sin(elapsed * 0.22) * 0.16;
      state.pulses.forEach((p) => {
        const t = (elapsed * 0.8 + p.offset) % 1;
        p.mesh.position.lerpVectors(p.from, p.to, t);
      });
    },
    dispose() {
      disposeObject3D(root);
    },
  };
}
