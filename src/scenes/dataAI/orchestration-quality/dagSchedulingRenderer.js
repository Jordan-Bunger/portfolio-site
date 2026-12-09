/**
 * Bespoke 3D Topic Renderer: DAG Scheduling & Dynamic Tasks
 * (`orchestration-quality/dag-scheduling-dynamic-tasks`)
 *
 * Glowing 3D Topological DAG Diamond: Deferrable Async Trigger Ring (or crimson
 * Blocking Poke slot hog) fanning dynamically out into N parallel mapped task
 * orbs and converging cleanly onto a Fan-In Aggregator prism.
 */

import * as THREE from 'three';
import { createSubBloomLabelSprite, disposeObject3D } from '../sharedPrimitives.js';

export function createDagSchedulingRenderer() {
  const root = new THREE.Group();
  let dynamicGroup = null;
  let state = { sensorRing: null, pulses: [] };

  function rebuild(sim, stepIndex = 0) {
    if (dynamicGroup) {
      root.remove(dynamicGroup);
      disposeObject3D(dynamicGroup);
    }
    dynamicGroup = new THREE.Group();
    root.add(dynamicGroup);

    const pulses = [];

    // Left: Sensor Node (Deferrable cyan async ring vs crimson blocking poke cage)
    const sensorCol = sim.deadlockRisk ? 0xfb7185 : sim.sensorMode === 1 ? 0x22d3ee : 0xf59e0b;
    const sensorMesh = new THREE.Mesh(
      sim.sensorMode === 1 ? new THREE.TorusGeometry(0.32, 0.08, 12, 28) : new THREE.BoxGeometry(0.56, 0.56, 0.56),
      new THREE.MeshStandardMaterial({
        color: sensorCol,
        emissive: sensorCol,
        emissiveIntensity: 0.72,
      })
    );
    sensorMesh.position.set(-2.4, 0, 0);
    dynamicGroup.add(sensorMesh);

    const sLbl = createSubBloomLabelSprite(sim.sensorMode === 1 ? 'Async Triggerer' : '⚠ Blocking Poke', {
      accent: `#${sensorCol.toString(16).padStart(6, '0')}`,
      scale: 0.46,
      maxWidth: 200,
    });
    sLbl.position.set(-2.4, 0.68, 0);
    dynamicGroup.add(sLbl);

    // Center: Dynamic Fan-Out Mapped Task Column
    const showTasks = Math.min(8, Math.max(2, sim.dynamicTasks));
    const fanInPos = new THREE.Vector3(2.35, 0, 0);
    const sensorPos = new THREE.Vector3(-2.05, 0, 0);

    for (let i = 0; i < showTasks; i += 1) {
      const y = ((i - (showTasks - 1) / 2) / Math.max(1, showTasks - 1)) * 2.05;
      const z = (i % 2 === 0 ? 1 : -1) * 0.25;
      const pos = new THREE.Vector3(0, y, z);

      const isBlocked = sim.deadlockRisk && i >= 1;
      const isRetryStorm = sim.transientFail && !sim.retryBackoff && i % 2 === 0;
      const col = isRetryStorm || isBlocked ? 0xfb7185 : 0x34d399;

      const orb = new THREE.Mesh(
        new THREE.SphereGeometry(0.17, 14, 14),
        new THREE.MeshStandardMaterial({
          color: col,
          emissive: col,
          emissiveIntensity: isRetryStorm ? 0.85 : 0.48,
        })
      );
      orb.position.copy(pos);
      dynamicGroup.add(orb);

      // Fan-out edge from Sensor -> Task and Fan-in edge from Task -> Aggregator
      const inLine = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([sensorPos, pos]),
        new THREE.LineBasicMaterial({ color: col, transparent: true, opacity: 0.65 })
      );
      const outLine = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([pos, fanInPos]),
        new THREE.LineBasicMaterial({ color: col, transparent: true, opacity: 0.65 })
      );
      dynamicGroup.add(inLine, outLine);

      if (i % 2 === 0) {
        const pkt = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), new THREE.MeshBasicMaterial({ color: col }));
        dynamicGroup.add(pkt);
        pulses.push({ mesh: pkt, from: sensorPos, mid: pos, to: fanInPos, offset: i * 0.16 });
      }
    }

    // Right: Fan-In Aggregator Prism
    const fanIn = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.38, 0),
      new THREE.MeshStandardMaterial({
        color: sim.dagHealth === 'HEALTHY' ? 0x10b981 : 0xf59e0b,
        emissive: sim.dagHealth === 'HEALTHY' ? 0x059669 : 0xea580c,
        emissiveIntensity: 0.62,
      })
    );
    fanIn.position.copy(fanInPos);
    dynamicGroup.add(fanIn);

    const fLbl = createSubBloomLabelSprite('Fan-In Publish', { accent: '#34d399', scale: 0.46, maxWidth: 180 });
    fLbl.position.set(2.35, 0.66, 0);
    dynamicGroup.add(fLbl);

    const header = createSubBloomLabelSprite(
      `${sim.dynamicTasks} Dynamic Tasks · ${sim.waves} Wave(s) · ${sim.dagHealth}`,
      {
        subtext: `Blocked ${sim.sensorSlotsHeld}/${sim.workerSlots} · Makespan ${sim.makespanSec}s`,
        accent: sim.dagHealth === 'HEALTHY' ? '#34d399' : '#fb7185',
        scale: 0.86,
        maxWidth: 460,
      }
    );
    header.position.set(0, 1.82, 0);
    dynamicGroup.add(header);

    state = { sensorRing: sensorMesh, pulses };
  }

  return {
    group: root,
    sync(sim, stepIndex) {
      rebuild(sim, stepIndex);
    },
    update(elapsed, reducedMotion = false) {
      if (reducedMotion) return;
      root.rotation.y = Math.sin(elapsed * 0.22) * 0.16;
      if (state.sensorRing) {
        state.sensorRing.rotation.z = elapsed * 0.9;
      }
      state.pulses.forEach((p) => {
        const t = (elapsed * 0.72 + p.offset) % 1;
        if (t < 0.5) p.mesh.position.lerpVectors(p.from, p.mid, t * 2);
        else p.mesh.position.lerpVectors(p.mid, p.to, (t - 0.5) * 2);
      });
    },
    dispose() {
      disposeObject3D(root);
    },
  };
}
