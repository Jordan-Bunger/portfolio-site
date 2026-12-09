/**
 * Bespoke 3D Topic Renderer: Consumer Groups & Rebalancing
 * (`streaming-pipelines/consumer-groups-rebalancing`)
 *
 * Top row of Topic Partition Cylinders wired to a bottom row of Consumer Group
 * Worker Cubes: excess consumers dim into Idle Standby shells, Eager Rebalance
 * draws a crimson Stop-the-World barrier, while Cooperative Sticky streams live.
 */

import * as THREE from 'three';
import { createSubBloomLabelSprite, disposeObject3D } from '../sharedPrimitives.js';

export function createConsumerGroupsRenderer() {
  const root = new THREE.Group();
  let dynamicGroup = null;
  let state = { pulses: [], barrier: null };

  function rebuild(sim, stepIndex = 0) {
    if (dynamicGroup) {
      root.remove(dynamicGroup);
      disposeObject3D(dynamicGroup);
    }
    dynamicGroup = new THREE.Group();
    root.add(dynamicGroup);

    const pulses = [];
    const pPositions = [];
    for (let p = 0; p < sim.numPartitions; p += 1) {
      const x = ((p - (sim.numPartitions - 1) / 2) / Math.max(1, sim.numPartitions - 1)) * 4.4;
      const pos = new THREE.Vector3(x, 0.85, 0);
      pPositions.push(pos);

      const cyl = new THREE.Mesh(
        new THREE.CylinderGeometry(0.22, 0.22, 0.34, 14),
        new THREE.MeshStandardMaterial({
          color: 0x38bdf8,
          emissive: 0x0ea5e9,
          emissiveIntensity: 0.48,
        })
      );
      cyl.position.copy(pos);
      dynamicGroup.add(cyl);

      const lbl = createSubBloomLabelSprite(`P${p}`, { accent: '#38bdf8', scale: 0.38, maxWidth: 80 });
      lbl.position.set(x, 1.24, 0);
      dynamicGroup.add(lbl);
    }

    const cPositions = [];
    for (let c = 0; c < sim.numConsumers; c += 1) {
      const x = ((c - (sim.numConsumers - 1) / 2) / Math.max(1, sim.numConsumers - 1)) * 4.8;
      const pos = new THREE.Vector3(x, -0.82, 0);
      cPositions.push(pos);

      const isIdle = c >= sim.activeConsumers;
      const col = isIdle ? 0x475569 : sim.isLagging ? 0xf59e0b : 0x34d399;
      const cube = new THREE.Mesh(
        new THREE.BoxGeometry(0.36, 0.36, 0.36),
        new THREE.MeshStandardMaterial({
          color: col,
          emissive: col,
          emissiveIntensity: isIdle ? 0.1 : 0.55,
          roughness: 0.3,
        })
      );
      cube.position.copy(pos);
      dynamicGroup.add(cube);

      const cLbl = createSubBloomLabelSprite(isIdle ? `C${c} IDLE` : `C${c}`, {
        accent: isIdle ? '#94a3b8' : '#34d399',
        scale: 0.36,
        maxWidth: 110,
      });
      cLbl.position.set(x, -1.24, 0);
      dynamicGroup.add(cLbl);
    }

    // Exclusive Partition -> Consumer Ownership Conduits
    (sim.assignments || []).forEach((cIdx, pIdx) => {
      const from = pPositions[pIdx];
      const to = cPositions[cIdx];
      if (!from || !to) return;
      const lineCol = sim.rebalanceProto === 0 ? 0xfb7185 : 0x34d399;
      const line = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(from.x, from.y - 0.18, 0),
          new THREE.Vector3(to.x, to.y + 0.18, 0),
        ]),
        new THREE.LineBasicMaterial({ color: lineCol, transparent: true, opacity: 0.78 })
      );
      dynamicGroup.add(line);

      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), new THREE.MeshBasicMaterial({ color: lineCol }));
      dynamicGroup.add(orb);
      pulses.push({
        mesh: orb,
        from: new THREE.Vector3(from.x, from.y - 0.18, 0),
        to: new THREE.Vector3(to.x, to.y + 0.18, 0),
        offset: pIdx * 0.17,
      });
    });

    // Crimson Stop-the-World Rebalance Barrier Plane under Eager Protocol
    let barrier = null;
    if (sim.rebalanceProto === 0) {
      barrier = new THREE.Mesh(
        new THREE.BoxGeometry(5.2, 0.08, 0.7),
        new THREE.MeshPhysicalMaterial({
          color: 0xfb7185,
          emissive: 0xf43f5e,
          emissiveIntensity: 0.55,
          transparent: true,
          opacity: 0.45,
          depthWrite: false,
        })
      );
      barrier.position.set(0, 0.02, 0);
      dynamicGroup.add(barrier);
    }

    const header = createSubBloomLabelSprite(
      `${sim.rebalanceName} · ${sim.activeConsumers} Active / ${sim.idleConsumers} Idle`,
      {
        subtext: `Lag ${sim.isLagging ? `+${sim.lagPerSecKps}k/s` : '0'} · Pause ${sim.stopWorldMs} ms`,
        accent: !sim.isLagging && sim.stopWorldMs === 0 && sim.idleConsumers === 0 ? '#34d399' : '#fb7185',
        scale: 0.86,
        maxWidth: 460,
      }
    );
    header.position.set(0, 1.82, 0);
    dynamicGroup.add(header);

    state = { pulses, barrier };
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
        const speed = state.barrier ? 0.28 : 0.85;
        const t = (elapsed * speed + p.offset) % 1;
        p.mesh.position.lerpVectors(p.from, p.to, t);
      });
      if (state.barrier) {
        state.barrier.material.opacity = 0.28 + Math.sin(elapsed * 4.5) * 0.18;
      }
    },
    dispose() {
      disposeObject3D(root);
    },
  };
}
