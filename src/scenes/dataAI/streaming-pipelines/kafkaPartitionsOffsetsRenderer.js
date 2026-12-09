/**
 * Bespoke 3D Topic Renderer: Kafka Topics, Partitions & Offsets
 * (`streaming-pipelines/kafka-partitions-offsets`)
 *
 * Parallel horizontal Append-Only Commit Log tracks populated with sequential
 * offset blocks, front Producer Router firing color-coded entity orbs, and
 * an ISR Replication Shield halo glowing emerald (acks=all) or crimson on crash.
 */

import * as THREE from 'three';
import { createSubBloomLabelSprite, disposeObject3D } from '../sharedPrimitives.js';

export function createKafkaPartitionsRenderer() {
  const root = new THREE.Group();
  let dynamicGroup = null;
  let state = { pulses: [], shield: null };

  function rebuild(sim, stepIndex = 0) {
    if (dynamicGroup) {
      root.remove(dynamicGroup);
      disposeObject3D(dynamicGroup);
    }
    dynamicGroup = new THREE.Group();
    root.add(dynamicGroup);

    const pulses = [];
    const offsets = sim.offsets || [5, 5, 5, 5];
    const numP = offsets.length;

    // Producer Router prism on left
    const prod = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.36, 0),
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0ea5e9,
        emissiveIntensity: 0.65,
      })
    );
    prod.position.set(-2.55, 0, 0);
    dynamicGroup.add(prod);

    const prodLbl = createSubBloomLabelSprite('Producer', { accent: '#38bdf8', scale: 0.48, maxWidth: 150 });
    prodLbl.position.set(-2.55, 0.56, 0);
    dynamicGroup.add(prodLbl);

    // Parallel Append-Only Partition Commit Logs
    offsets.forEach((count, pIdx) => {
      const y = ((pIdx - (numP - 1) / 2) / Math.max(1, numP - 1)) * 1.95;
      const track = new THREE.Mesh(
        new THREE.BoxGeometry(3.5, 0.08, 0.36),
        new THREE.MeshStandardMaterial({
          color: 0x0f172a,
          emissive: 0x10b981,
          emissiveIntensity: 0.2,
        })
      );
      track.position.set(0.55, y - 0.14, 0);
      dynamicGroup.add(track);

      // Offset blocks appended sequentially left -> right
      const showCount = Math.min(8, Math.max(3, count));
      for (let o = 0; o < showCount; o += 1) {
        const bx = -0.95 + o * 0.42;
        const isHotEntity = sim.perEntityOrdered ? pIdx === 0 : o % 2 === 0;
        const isLostTail = !sim.durable && o >= showCount - 2;
        const col = isLostTail ? 0xfb7185 : isHotEntity ? 0xfbbf24 : 0x10b981;

        const cell = new THREE.Mesh(
          new THREE.BoxGeometry(0.32, 0.22, 0.28),
          new THREE.MeshStandardMaterial({
            color: col,
            emissive: col,
            emissiveIntensity: isLostTail ? 0.85 : isHotEntity ? 0.65 : 0.32,
            roughness: 0.28,
          })
        );
        cell.position.set(bx, y + 0.02, 0);
        dynamicGroup.add(cell);
      }

      const pLbl = createSubBloomLabelSprite(`P${pIdx}`, { accent: '#34d399', scale: 0.4, maxWidth: 80 });
      pLbl.position.set(2.58, y, 0);
      dynamicGroup.add(pLbl);

      // Routing beam from Producer to partition head
      const from = new THREE.Vector3(-2.22, 0, 0);
      const to = new THREE.Vector3(-1.15, y, 0);
      const lineCol = sim.perEntityOrdered && pIdx === 0 ? 0xfbbf24 : 0x38bdf8;
      const line = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([from, to]),
        new THREE.LineBasicMaterial({ color: lineCol, transparent: true, opacity: 0.7 })
      );
      dynamicGroup.add(line);

      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), new THREE.MeshBasicMaterial({ color: lineCol }));
      dynamicGroup.add(orb);
      pulses.push({ mesh: orb, from, to, offset: pIdx * 0.22 });
    });

    // ISR Replication Shield Ring framing the broker logs
    const shieldCol = !sim.durable ? 0xfb7185 : sim.acksMode === 2 ? 0x34d399 : 0xfbbf24;
    const shield = new THREE.Mesh(
      new THREE.TorusGeometry(1.55, 0.035, 10, 42),
      new THREE.MeshStandardMaterial({ color: shieldCol, emissive: shieldCol, emissiveIntensity: 0.72 })
    );
    shield.position.set(0.55, 0, -0.55);
    dynamicGroup.add(shield);

    const header = createSubBloomLabelSprite(
      `${sim.numPartitions} Partitions · Order ${sim.perEntityOrdered ? 'STRICT' : 'BROKEN'}`,
      {
        subtext: `${sim.acksName} · Lost ${sim.dataLossEvents} · Cap ${sim.maxCapacityKps}k/s`,
        accent: sim.durable && sim.perEntityOrdered && !sim.saturated ? '#34d399' : '#fb7185',
        scale: 0.86,
        maxWidth: 460,
      }
    );
    header.position.set(0, 1.82, 0);
    dynamicGroup.add(header);

    state = { pulses, shield };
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
        const t = (elapsed * 0.85 + p.offset) % 1;
        p.mesh.position.lerpVectors(p.from, p.to, t);
      });
      if (state.shield) {
        state.shield.rotation.z = elapsed * 0.35;
      }
    },
    dispose() {
      disposeObject3D(root);
    },
  };
}
