/**
 * Bespoke 3D Topic Renderer: Broadcast vs. Sort-Merge Joins
 * (`distributed-compute/broadcast-vs-sort-merge`)
 *
 * Top golden Driver Broadcast Beacon radiating hash maps down to a ring of
 * Executor nodes (flashing crimson OOM warning if build table swamps driver RAM)
 * vs a dense lateral violet all-to-all Sort-Merge shuffle ring!
 */

import * as THREE from 'three';
import { createSubBloomLabelSprite, disposeObject3D } from '../sharedPrimitives.js';

export function createBroadcastVsSmjRenderer() {
  const root = new THREE.Group();
  let dynamicGroup = null;
  let state = { driverMesh: null, pulses: [] };

  function rebuild(sim, stepIndex = 0) {
    if (dynamicGroup) {
      root.remove(dynamicGroup);
      disposeObject3D(dynamicGroup);
    }
    dynamicGroup = new THREE.Group();
    root.add(dynamicGroup);

    const pulses = [];

    // Top Driver Beacon
    const driverCol = sim.driverOomRisk ? 0xfb7185 : sim.joinStrategy === 0 ? 0xfbbf24 : 0x64748b;
    const driverMesh = new THREE.Mesh(
      new THREE.OctahedronGeometry(sim.driverOomRisk ? 0.56 : 0.4, 1),
      new THREE.MeshStandardMaterial({
        color: driverCol,
        emissive: driverCol,
        emissiveIntensity: sim.driverOomRisk ? 0.95 : sim.joinStrategy === 0 ? 0.72 : 0.22,
        roughness: 0.25,
      })
    );
    driverMesh.position.set(0, 0.92, 0);
    dynamicGroup.add(driverMesh);

    const dLbl = createSubBloomLabelSprite(
      sim.driverOomRisk ? `⚠ DRIVER OOM (${sim.driverRequiredMb} MB)` : `Driver (${sim.driverMemMb} MB RAM)`,
      {
        accent: sim.driverOomRisk ? '#fb7185' : '#fbbf24',
        scale: 0.5,
        maxWidth: 250,
      }
    );
    dLbl.position.set(0, 1.46, 0);
    dynamicGroup.add(dLbl);

    // Ring of Executor Nodes holding Fact partitions
    const execVis = Math.min(8, Math.max(4, Math.round(sim.numExecutors / (sim.numExecutors > 8 ? 2 : 1))));
    const execPositions = [];
    for (let i = 0; i < execVis; i += 1) {
      const ang = (i / execVis) * Math.PI * 2;
      const pos = new THREE.Vector3(Math.cos(ang) * 2.05, -0.68, Math.sin(ang) * 1.15);
      execPositions.push(pos);

      const execMesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.48, 0.4, 0.48),
        new THREE.MeshStandardMaterial({
          color: 0x38bdf8,
          emissive: 0x0ea5e9,
          emissiveIntensity: 0.42,
          roughness: 0.3,
        })
      );
      execMesh.position.copy(pos);
      dynamicGroup.add(execMesh);

      if (sim.joinStrategy === 0) {
        // BHJ radial broadcast beam from Driver down to Executor
        const from = new THREE.Vector3(0, 0.65, 0);
        const beamCol = sim.driverOomRisk ? 0xfb7185 : 0x34d399;
        const tube = new THREE.Mesh(
          new THREE.TubeGeometry(new THREE.LineCurve3(from, pos), 4, 0.026, 8, false),
          new THREE.MeshStandardMaterial({ color: beamCol, emissive: beamCol, emissiveIntensity: 0.65 })
        );
        dynamicGroup.add(tube);

        const orb = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), new THREE.MeshBasicMaterial({ color: beamCol }));
        dynamicGroup.add(orb);
        pulses.push({ mesh: orb, from, to: pos, offset: i * 0.16 });
      }
    }

    // Lateral All-to-All Shuffle Ring in Sort-Merge Join mode
    if (sim.joinStrategy === 1) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(1.6, 0.055, 10, 36),
        new THREE.MeshStandardMaterial({ color: 0xa78bfa, emissive: 0x8b5cf6, emissiveIntensity: 0.72 })
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.set(0, -0.68, 0);
      dynamicGroup.add(ring);

      for (let i = 0; i < execPositions.length; i += 1) {
        const a = execPositions[i];
        const b = execPositions[(i + 2) % execPositions.length];
        const line = new THREE.Line(
          new THREE.BufferGeometry().setFromPoints([a, b]),
          new THREE.LineBasicMaterial({ color: 0xa78bfa, transparent: true, opacity: 0.65 })
        );
        dynamicGroup.add(line);

        const orb = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), new THREE.MeshBasicMaterial({ color: 0xc084fc }));
        dynamicGroup.add(orb);
        pulses.push({ mesh: orb, from: a, to: b, offset: i * 0.18 });
      }
    }

    const header = createSubBloomLabelSprite(
      `${sim.joinName} · ${sim.shuffleGb} GB Transfer`,
      {
        subtext: sim.driverOomRisk
          ? `⚠ Driver OOM Crash! Switch to SMJ or Add RAM`
          : `Runtime ${sim.runtimeSec}s · Optimal: ${sim.isOptimal ? 'YES' : `USE ${sim.recommended}`}`,
        accent: sim.driverOomRisk || !sim.isOptimal ? '#fb7185' : '#34d399',
        scale: 0.86,
        maxWidth: 460,
      }
    );
    header.position.set(0, 1.92, 0);
    dynamicGroup.add(header);

    state = { driverMesh, pulses };
  }

  return {
    group: root,
    sync(sim, stepIndex) {
      rebuild(sim, stepIndex);
    },
    update(elapsed, reducedMotion = false) {
      if (reducedMotion) return;
      root.rotation.y = Math.sin(elapsed * 0.22) * 0.22;
      if (state.driverMesh) {
        state.driverMesh.rotation.y = elapsed * 0.8;
      }
      state.pulses.forEach((p) => {
        const t = (elapsed * 0.78 + p.offset) % 1;
        p.mesh.position.lerpVectors(p.from, p.to, t);
      });
    },
    dispose() {
      disposeObject3D(root);
    },
  };
}
