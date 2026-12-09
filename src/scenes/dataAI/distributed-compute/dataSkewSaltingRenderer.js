/**
 * Bespoke 3D Topic Renderer: Data Skew & Salting Strategies
 * (`distributed-compute/data-skew-salting`)
 *
 * 8-lane 3D Executor Task Skyline: shows a towering pulsing crimson Straggler
 * Spike when one whale key dominates Task #0, and shatters it into an even
 * emerald skyline as Salt Buckets or AQE Skew Split engage!
 */

import * as THREE from 'three';
import { createSubBloomLabelSprite, disposeObject3D } from '../sharedPrimitives.js';

export function createDataSkewRenderer() {
  const root = new THREE.Group();
  let dynamicGroup = null;
  let state = { stragglerMesh: null };

  function rebuild(sim, stepIndex = 0) {
    if (dynamicGroup) {
      root.remove(dynamicGroup);
      disposeObject3D(dynamicGroup);
    }
    dynamicGroup = new THREE.Group();
    root.add(dynamicGroup);

    const loads = sim.taskLoads || [];
    const maxPossible = Math.max(sim.totalRowsM * 0.85, 10);
    let stragglerMesh = null;

    // Base executor stage platform
    const platform = new THREE.Mesh(
      new THREE.BoxGeometry(5.6, 0.12, 1.1),
      new THREE.MeshStandardMaterial({
        color: 0x0f172a,
        emissive: 0x06b6d4,
        emissiveIntensity: 0.18,
        roughness: 0.4,
      })
    );
    platform.position.set(0, -1.02, 0);
    dynamicGroup.add(platform);

    // Ideal average water-line plane across all 8 tasks
    const idealH = Math.max(0.2, ((sim.totalRowsM / 8) / maxPossible) * 2.2);
    const idealLine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(-2.7, -0.96 + idealH, 0.42),
        new THREE.Vector3(2.7, -0.96 + idealH, 0.42),
      ]),
      new THREE.LineBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.85 })
    );
    dynamicGroup.add(idealLine);

    loads.forEach((load, idx) => {
      const x = (idx - (loads.length - 1) / 2) * 0.66;
      const h = Math.max(0.14, Math.min(2.35, (load / maxPossible) * 2.3));
      const isHot = load > sim.medianLoad * 1.65;
      const col = isHot ? 0xfb7185 : sim.isBalanced ? 0x34d399 : 0x38bdf8;

      const bar = new THREE.Mesh(
        new THREE.BoxGeometry(0.42, h, 0.46),
        new THREE.MeshStandardMaterial({
          color: col,
          emissive: col,
          emissiveIntensity: isHot ? 0.85 : 0.4,
          roughness: 0.25,
        })
      );
      bar.position.set(x, -0.96 + h * 0.5, 0);
      dynamicGroup.add(bar);
      if (isHot && !stragglerMesh) stragglerMesh = bar;

      const tLbl = createSubBloomLabelSprite(`T${idx}`, {
        accent: isHot ? '#fb7185' : '#94a3b8',
        scale: 0.38,
        maxWidth: 90,
      });
      tLbl.position.set(x, -1.28, 0.2);
      dynamicGroup.add(tLbl);
    });

    const header = createSubBloomLabelSprite(
      sim.isBalanced
        ? `Balanced 8-Task Skyline · ${sim.stageSec}s`
        : `⚠ Straggler Spike (${sim.stragglerRatio}x Skew · ${sim.clusterIdlePct}% Idle)`,
      {
        subtext: `Salt ×${sim.saltFactor} · AQE Split ${sim.aqeSkewSplit ? 'ON' : 'OFF'} · Peak ${sim.maxLoad}M`,
        accent: sim.isBalanced ? '#34d399' : '#fb7185',
        scale: 0.88,
        maxWidth: 450,
      }
    );
    header.position.set(0, 1.78, 0);
    dynamicGroup.add(header);

    state = { stragglerMesh };
  }

  return {
    group: root,
    sync(sim, stepIndex) {
      rebuild(sim, stepIndex);
    },
    update(elapsed, reducedMotion = false) {
      if (reducedMotion) return;
      root.rotation.y = Math.sin(elapsed * 0.22) * 0.16;
      if (state.stragglerMesh) {
        const pulse = 0.65 + Math.sin(elapsed * 5.0) * 0.25;
        state.stragglerMesh.material.emissiveIntensity = pulse;
      }
    },
    dispose() {
      disposeObject3D(root);
    },
  };
}
