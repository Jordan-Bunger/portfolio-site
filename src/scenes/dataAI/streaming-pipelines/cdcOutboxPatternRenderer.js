/**
 * Bespoke 3D Topic Renderer: Change Data Capture & Outbox
 * (`streaming-pipelines/cdc-outbox-pattern`)
 *
 * Metallic SQL OLTP Engine + attached Transactional Outbox Drawer inside a
 * single glowing ACID Dome, unrolling WAL Log Tape into Debezium + Kafka Bus
 * (vs cracked crimson Split-Brain Dual-Write or heavy Polling CPU spikes).
 */

import * as THREE from 'three';
import { createSubBloomLabelSprite, disposeObject3D } from '../sharedPrimitives.js';

export function createCdcOutboxRenderer() {
  const root = new THREE.Group();
  let dynamicGroup = null;
  let state = { packets: [], walRing: null };

  function rebuild(sim, stepIndex = 0) {
    if (dynamicGroup) {
      root.remove(dynamicGroup);
      disposeObject3D(dynamicGroup);
    }
    dynamicGroup = new THREE.Group();
    root.add(dynamicGroup);

    const packets = [];

    // Left: Primary OLTP Database Cylinder
    const dbCol = sim.dbReadLoadPct > 30 ? 0xfb7185 : 0x38bdf8;
    const db = new THREE.Mesh(
      new THREE.CylinderGeometry(0.56, 0.56, 0.92, 20),
      new THREE.MeshStandardMaterial({
        color: dbCol,
        emissive: dbCol,
        emissiveIntensity: sim.dbReadLoadPct > 30 ? 0.72 : 0.38,
        roughness: 0.28,
      })
    );
    db.position.set(-2.15, 0, 0);
    dynamicGroup.add(db);

    const dbLbl = createSubBloomLabelSprite(`OLTP DB (${sim.dbReadLoadPct}% Load)`, {
      accent: sim.dbReadLoadPct > 30 ? '#fb7185' : '#38bdf8',
      scale: 0.48,
      maxWidth: 210,
    });
    dbLbl.position.set(-2.15, 0.82, 0);
    dynamicGroup.add(dbLbl);

    // Transactional Outbox Drawer + Glowing Emerald ACID Dome (when cdcPattern === 2)
    let walRing = null;
    if (sim.cdcPattern === 2) {
      const outbox = new THREE.Mesh(
        new THREE.BoxGeometry(0.45, 0.36, 0.45),
        new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x10b981, emissiveIntensity: 0.68 })
      );
      outbox.position.set(-1.35, -0.22, 0.35);
      dynamicGroup.add(outbox);

      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(1.12, 20, 16),
        new THREE.MeshPhysicalMaterial({
          color: 0x34d399,
          emissive: 0x10b981,
          emissiveIntensity: 0.16,
          transparent: true,
          opacity: 0.18,
          depthWrite: false,
        })
      );
      dome.position.set(-1.85, -0.05, 0.12);
      dynamicGroup.add(dome);

      // Rotating WAL Tape Reel feeding Debezium
      walRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.42, 0.09, 12, 28),
        new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x34d399, emissiveIntensity: 0.68 })
      );
      walRing.position.set(-0.2, 0.05, 0);
      dynamicGroup.add(walRing);

      const walLbl = createSubBloomLabelSprite('WAL Tape (Debezium)', { accent: '#34d399', scale: 0.46, maxWidth: 210 });
      walLbl.position.set(-0.2, 0.78, 0);
      dynamicGroup.add(walLbl);
    } else if (sim.cdcPattern === 0) {
      // Cracked Crimson Dual-Write Split-Brain Bridge
      const appNode = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.32, 0),
        new THREE.MeshStandardMaterial({ color: 0xfb7185, emissive: 0xf43f5e, emissiveIntensity: 0.82 })
      );
      appNode.position.set(-0.2, 0.55, 0);
      dynamicGroup.add(appNode);

      const splitLbl = createSubBloomLabelSprite(`⚠ Split-Brain (${sim.lostOrGhostEvents} Lost)`, {
        accent: '#fb7185',
        scale: 0.46,
        maxWidth: 230,
      });
      splitLbl.position.set(-0.2, 1.05, 0);
      dynamicGroup.add(splitLbl);
    } else {
      // Polling Query Hammer
      const pollBox = new THREE.Mesh(
        new THREE.BoxGeometry(0.62, 0.42, 0.42),
        new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xea580c, emissiveIntensity: 0.68 })
      );
      pollBox.position.set(-0.2, 0, 0);
      dynamicGroup.add(pollBox);

      const pollLbl = createSubBloomLabelSprite(`Polling (${sim.missedDeletes} Miss Del)`, {
        accent: '#fbbf24',
        scale: 0.46,
        maxWidth: 230,
      });
      pollLbl.position.set(-0.2, 0.62, 0);
      dynamicGroup.add(pollLbl);
    }

    // Right: Kafka Event Bus & Materialized View Sink
    const bus = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.28, 1.15, 16),
      new THREE.MeshStandardMaterial({
        color: 0xfbbf24,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.48,
      })
    );
    bus.rotation.z = Math.PI / 2;
    bus.position.set(1.55, 0, 0);
    dynamicGroup.add(bus);

    const busLbl = createSubBloomLabelSprite(`Kafka → Views (${sim.cdcLatencyMs} ms)`, {
      accent: '#fbbf24',
      scale: 0.48,
      maxWidth: 230,
    });
    busLbl.position.set(1.55, 0.66, 0);
    dynamicGroup.add(busLbl);

    // Animated Flow Conduits
    const flowCol = sim.atomicConsistent ? 0x34d399 : 0xfb7185;
    const links = [
      { from: new THREE.Vector3(-1.55, 0, 0), to: new THREE.Vector3(-0.6, 0.05, 0) },
      { from: new THREE.Vector3(0.25, 0.05, 0), to: new THREE.Vector3(0.95, 0, 0) },
    ];
    links.forEach((lk, i) => {
      const tube = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.LineCurve3(lk.from, lk.to), 4, 0.036, 8, false),
        new THREE.MeshStandardMaterial({ color: flowCol, emissive: flowCol, emissiveIntensity: 0.58 })
      );
      dynamicGroup.add(tube);

      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 10), new THREE.MeshBasicMaterial({ color: flowCol }));
      dynamicGroup.add(orb);
      packets.push({ mesh: orb, from: lk.from, to: lk.to, offset: i * 0.45 });
    });

    const header = createSubBloomLabelSprite(
      `${sim.patternName} · ${sim.atomicConsistent ? 'ATOMIC' : 'DRIFTED'}`,
      {
        subtext: `Lost ${sim.lostOrGhostEvents} · Miss Deletes ${sim.missedDeletes} · DB Load ${sim.dbReadLoadPct}%`,
        accent: sim.atomicConsistent ? '#34d399' : '#fb7185',
        scale: 0.86,
        maxWidth: 460,
      }
    );
    header.position.set(0, 1.82, 0);
    dynamicGroup.add(header);

    state = { packets, walRing };
  }

  return {
    group: root,
    sync(sim, stepIndex) {
      rebuild(sim, stepIndex);
    },
    update(elapsed, reducedMotion = false) {
      if (reducedMotion) return;
      root.rotation.y = Math.sin(elapsed * 0.22) * 0.16;
      if (state.walRing) {
        state.walRing.rotation.z = -elapsed * 1.4;
      }
      state.packets.forEach((p) => {
        const t = (elapsed * 0.85 + p.offset) % 1;
        p.mesh.position.lerpVectors(p.from, p.to, t);
      });
    },
    dispose() {
      disposeObject3D(root);
    },
  };
}
