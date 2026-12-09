/**
 * Bespoke 3D Topic Renderer: Spill-to-Disk, Memory & AQE
 * (`distributed-compute/spill-memory-aqe`)
 *
 * Cutaway 3D Executor JVM Unified Memory Tank divided between violet Storage
 * Cache and cyan Execution RAM, cascading amber/crimson spill streams onto a
 * rotating NVMe Spill Platter when Execution overflows, framed by an orbiting
 * emerald AQE Runtime Controller Ring.
 */

import * as THREE from 'three';
import { createSubBloomLabelSprite, disposeObject3D } from '../sharedPrimitives.js';

export function createSpillMemoryAqeRenderer() {
  const root = new THREE.Group();
  let dynamicGroup = null;
  let state = { aqeRing: null, nvmeDisk: null, spillDrops: [] };

  function rebuild(sim, stepIndex = 0) {
    if (dynamicGroup) {
      root.remove(dynamicGroup);
      disposeObject3D(dynamicGroup);
    }
    dynamicGroup = new THREE.Group();
    root.add(dynamicGroup);

    const spillDrops = [];
    const tankH = 1.9;
    const tankW = 1.5;

    // Outer translucent JVM Unified Memory Tank Frame
    const tankGeo = new THREE.BoxGeometry(tankW, tankH, 1.0);
    const tankGlass = new THREE.Mesh(
      tankGeo,
      new THREE.MeshPhysicalMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.14,
        depthWrite: false,
      })
    );
    const tankWire = new THREE.LineSegments(
      new THREE.EdgesGeometry(tankGeo),
      new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.8 })
    );
    const tankGroup = new THREE.Group();
    tankGroup.add(tankGlass, tankWire);
    tankGroup.position.set(0, 0.25, 0);
    dynamicGroup.add(tankGroup);

    // Storage Cache layer (bottom violet slab proportional to storageCachePct)
    const storageH = Math.max(0.16, tankH * (sim.storageCachePct / 100));
    const storageMesh = new THREE.Mesh(
      new THREE.BoxGeometry(tankW - 0.12, storageH, 0.86),
      new THREE.MeshStandardMaterial({
        color: 0xa78bfa,
        emissive: 0x8b5cf6,
        emissiveIntensity: 0.48,
        roughness: 0.3,
      })
    );
    storageMesh.position.set(0, 0.25 - tankH * 0.5 + storageH * 0.5, 0);
    dynamicGroup.add(storageMesh);

    // Execution RAM fill layer (fills above Storage; turns warning crimson if overflowing!)
    const availH = Math.max(0.14, tankH - storageH);
    const fillFrac = Math.min(1, sim.rawDemandGb / Math.max(0.5, sim.availableExecGb));
    const execH = Math.max(0.14, availH * fillFrac);
    const execCol = sim.hasSpill ? 0xfb7185 : 0x22d3ee;
    const execMesh = new THREE.Mesh(
      new THREE.BoxGeometry(tankW - 0.12, execH, 0.86),
      new THREE.MeshStandardMaterial({
        color: execCol,
        emissive: execCol,
        emissiveIntensity: sim.hasSpill ? 0.72 : 0.45,
        roughness: 0.25,
      })
    );
    execMesh.position.set(0, 0.25 - tankH * 0.5 + storageH + execH * 0.5, 0);
    dynamicGroup.add(execMesh);

    // Rotating NVMe Spill Platter below the tank
    const nvmeDisk = new THREE.Mesh(
      new THREE.CylinderGeometry(1.05, 1.12, 0.16, 24),
      new THREE.MeshStandardMaterial({
        color: sim.hasSpill ? 0xf59e0b : 0x334155,
        emissive: sim.hasSpill ? 0xea580c : 0x0f172a,
        emissiveIntensity: sim.hasSpill ? 0.65 : 0.12,
        roughness: 0.35,
        metalness: 0.4,
      })
    );
    nvmeDisk.position.set(0, -1.15, 0);
    dynamicGroup.add(nvmeDisk);

    const diskLbl = createSubBloomLabelSprite(
      sim.hasSpill ? `NVMe Spill: ${sim.diskSpillGb} GB` : 'NVMe Spill: 0 GB (Clean)',
      {
        accent: sim.hasSpill ? '#fb7185' : '#94a3b8',
        scale: 0.48,
        maxWidth: 230,
      }
    );
    diskLbl.position.set(0, -1.52, 0.35);
    dynamicGroup.add(diskLbl);

    // Falling Spill Droplets cascading down the side of the tank onto the NVMe Platter
    if (sim.hasSpill) {
      for (let i = 0; i < 6; i += 1) {
        const x = (i % 2 === 0 ? -1 : 1) * (tankW * 0.5 + 0.18);
        const z = ((i % 3) - 1) * 0.25;
        const drop = new THREE.Mesh(
          new THREE.SphereGeometry(0.08, 10, 10),
          new THREE.MeshBasicMaterial({ color: 0xfb7185 })
        );
        dynamicGroup.add(drop);
        spillDrops.push({ mesh: drop, x, z, offset: i * 0.17 });
      }
    }

    // Orbiting Emerald AQE Runtime Controller Ring
    let aqeRing = null;
    if (sim.aqeCoalesce || sim.aqeDynamicBroadcast) {
      aqeRing = new THREE.Mesh(
        new THREE.TorusGeometry(1.48, 0.045, 10, 42),
        new THREE.MeshStandardMaterial({
          color: 0x34d399,
          emissive: 0x10b981,
          emissiveIntensity: 0.78,
        })
      );
      aqeRing.rotation.x = Math.PI * 0.42;
      aqeRing.position.set(0, 0.25, 0);
      dynamicGroup.add(aqeRing);
    }

    const memLbl = createSubBloomLabelSprite(`Exec ${sim.availableExecGb} GB · Cache ${sim.pinnedStorageGb} GB`, {
      accent: '#38bdf8',
      scale: 0.48,
      maxWidth: 260,
    });
    memLbl.position.set(1.75, 0.55, 0);
    dynamicGroup.add(memLbl);

    const header = createSubBloomLabelSprite(
      `Unified Pool ${sim.unifiedPoolGb} GB · ${sim.healthStatus}`,
      {
        subtext: `Spill ${sim.diskSpillGb} GB · ${sim.finalPartitions} Parts · ${sim.runtimeSec}s`,
        accent: sim.healthStatus === 'OPTIMAL' ? '#34d399' : '#fb7185',
        scale: 0.88,
        maxWidth: 440,
      }
    );
    header.position.set(0, 1.78, 0);
    dynamicGroup.add(header);

    state = { aqeRing, nvmeDisk, spillDrops };
  }

  return {
    group: root,
    sync(sim, stepIndex) {
      rebuild(sim, stepIndex);
    },
    update(elapsed, reducedMotion = false) {
      if (reducedMotion) return;
      root.rotation.y = Math.sin(elapsed * 0.22) * 0.16;
      if (state.aqeRing) {
        state.aqeRing.rotation.z = elapsed * 0.75;
      }
      if (state.nvmeDisk) {
        state.nvmeDisk.rotation.y = elapsed * (state.spillDrops.length > 0 ? 1.8 : 0.2);
      }
      state.spillDrops.forEach((d) => {
        const t = (elapsed * 0.9 + d.offset) % 1;
        d.mesh.position.set(d.x, 1.05 - t * 2.1, d.z);
      });
    },
    dispose() {
      disposeObject3D(root);
    },
  };
}
