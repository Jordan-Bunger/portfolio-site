/**
 * Bespoke 3D Topic Renderer: MapReduce & Combiner Mechanics
 * (`distributed-compute/mapreduce-combiner-mechanics`)
 *
 * Parallel Mapper columns emitting streams into translucent Local Combiner
 * Funnels, crossing a glowing Bipartite Shuffle Network Web into Reducer silos
 * (flashing warning crimson when a non-associative AVG combiner corrupts results).
 */

import * as THREE from 'three';
import { createSubBloomLabelSprite, disposeObject3D } from '../sharedPrimitives.js';

export function createMapReduceCombinerRenderer() {
  const root = new THREE.Group();
  let dynamicGroup = null;
  let state = { packets: [] };

  function rebuild(sim, stepIndex = 0) {
    if (dynamicGroup) {
      root.remove(dynamicGroup);
      disposeObject3D(dynamicGroup);
    }
    dynamicGroup = new THREE.Group();
    root.add(dynamicGroup);

    const step = sim?.steps?.[stepIndex] || sim?.steps?.[0] || { visualPhase: 'shuffle' };
    const phase = step.visualPhase || 'shuffle';
    const packets = [];

    const mappers = [];
    for (let m = 0; m < sim.numMappers; m += 1) {
      const y = ((m - (sim.numMappers - 1) / 2) / Math.max(1, sim.numMappers - 1)) * 1.9;
      const pos = new THREE.Vector3(-2.35, y, 0);
      mappers.push(pos);

      const mMesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.42, 0.28, 0.38),
        new THREE.MeshStandardMaterial({
          color: 0x38bdf8,
          emissive: 0x0ea5e9,
          emissiveIntensity: phase === 'map' ? 0.85 : 0.4,
          roughness: 0.28,
        })
      );
      mMesh.position.copy(pos);
      dynamicGroup.add(mMesh);

      // Local Combiner Funnel beside each Mapper when enabled
      if (sim.combinerOn) {
        const funnelCol = sim.avgCorrupted ? 0xfb7185 : 0x34d399;
        const funnel = new THREE.Mesh(
          new THREE.ConeGeometry(0.18, 0.36, 10),
          new THREE.MeshStandardMaterial({
            color: funnelCol,
            emissive: funnelCol,
            emissiveIntensity: phase === 'combine' ? 0.85 : 0.45,
            transparent: true,
            opacity: 0.88,
          })
        );
        funnel.rotation.z = -Math.PI / 2;
        funnel.position.set(-1.55, y, 0);
        dynamicGroup.add(funnel);
      }
    }

    const reducers = [];
    for (let r = 0; r < sim.numReducers; r += 1) {
      const y = ((r - (sim.numReducers - 1) / 2) / Math.max(1, sim.numReducers - 1)) * 1.6;
      const pos = new THREE.Vector3(2.25, y, 0);
      reducers.push(pos);

      const rCol = sim.avgCorrupted ? 0xfb7185 : 0x06b6d4;
      const rMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.24, 0.34, 14),
        new THREE.MeshStandardMaterial({
          color: rCol,
          emissive: rCol,
          emissiveIntensity: phase === 'reduce' ? 0.85 : 0.42,
          roughness: 0.25,
        })
      );
      rMesh.position.copy(pos);
      dynamicGroup.add(rMesh);
    }

    // Bipartite Shuffle Network Web (thick dense amber web when Combiner OFF vs lean emerald when ON)
    const startX = sim.combinerOn ? -1.35 : -2.1;
    const edgeColor = sim.avgCorrupted ? 0xfb7185 : sim.combinerOn ? 0x34d399 : 0xf59e0b;
    mappers.forEach((mp, mi) => {
      reducers.forEach((rp, ri) => {
        const from = new THREE.Vector3(startX, mp.y, 0);
        const to = new THREE.Vector3(rp.x - 0.28, rp.y, 0);
        const line = new THREE.Line(
          new THREE.BufferGeometry().setFromPoints([from, to]),
          new THREE.LineBasicMaterial({
            color: edgeColor,
            transparent: true,
            opacity: sim.combinerOn ? 0.48 : 0.85,
          })
        );
        dynamicGroup.add(line);

        if ((mi + ri) % 2 === 0 || !sim.combinerOn) {
          const pkt = new THREE.Mesh(
            new THREE.SphereGeometry(sim.combinerOn ? 0.055 : 0.085, 8, 8),
            new THREE.MeshBasicMaterial({ color: edgeColor })
          );
          dynamicGroup.add(pkt);
          packets.push({ mesh: pkt, from, to, offset: (mi * 0.23 + ri * 0.31) % 1 });
        }
      });
    });

    const mLbl = createSubBloomLabelSprite(`${sim.numMappers} Mappers`, { accent: '#38bdf8', scale: 0.5, maxWidth: 160 });
    mLbl.position.set(-2.35, 1.38, 0);
    const rLbl = createSubBloomLabelSprite(`${sim.numReducers} Reducers`, {
      accent: sim.avgCorrupted ? '#fb7185' : '#06b6d4',
      scale: 0.5,
      maxWidth: 160,
    });
    rLbl.position.set(2.25, 1.38, 0);
    dynamicGroup.add(mLbl, rLbl);

    const header = createSubBloomLabelSprite(
      sim.avgCorrupted
        ? `⚠ AVG Combiner Bug! (Non-Associative)`
        : `Shuffle ${sim.actualShuffleKb} KB · ${sim.shuffleSavedPct}% Saved`,
      {
        subtext: `${sim.postCombinerPairs} Pairs · ${sim.totalTimeMs} ms`,
        accent: sim.avgCorrupted ? '#fb7185' : sim.combinerOn ? '#34d399' : '#fbbf24',
        scale: 0.88,
        maxWidth: 440,
      }
    );
    header.position.set(0, 1.82, 0);
    dynamicGroup.add(header);

    state = { packets };
  }

  return {
    group: root,
    sync(sim, stepIndex) {
      rebuild(sim, stepIndex);
    },
    update(elapsed, reducedMotion = false) {
      if (reducedMotion) return;
      root.rotation.y = Math.sin(elapsed * 0.22) * 0.16;
      state.packets.forEach((p) => {
        const t = (elapsed * 0.72 + p.offset) % 1;
        p.mesh.position.lerpVectors(p.from, p.to, t);
      });
    },
    dispose() {
      disposeObject3D(root);
    },
  };
}
