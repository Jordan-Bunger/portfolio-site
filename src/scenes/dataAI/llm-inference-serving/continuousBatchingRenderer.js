/**
 * Bespoke 3D Renderer: Continuous / In-Flight Batching (`continuous-batching`)
 * 4 Parallel GPU Execution Lanes comparing Static Tail Bubbles vs Iteration-Level Continuous Backfill
 */
import * as THREE from 'three';
import { createSubBloomLabelSprite, disposeObject3D } from '../sharedPrimitives.js';

export function createContinuousBatchingRenderer() {
  const group = new THREE.Group();

  // 4 lanes × 10 time-step slots
  const lanes = [];
  for (let r = 0; r < 4; r++) {
    const row = [];
    for (let c = 0; c < 10; c++) {
      const m = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 0.26, 0.28),
        new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x065f46, emissiveIntensity: 0.5 })
      );
      m.position.set(-1.95 + c * 0.42, 0.65 - r * 0.46, 0);
      group.add(m);
      row.push(m);
    }
    lanes.push(row);
  }

  let state = { schedulerMode: 1 };
  let statusSprite = null;

  function sync(sim) {
    if (!sim) return;
    state = { schedulerMode: sim.schedulerMode };

    const staticLens = [3, 4, 2, 10];
    lanes.forEach((row, r) => {
      row.forEach((m, c) => {
        if (sim.schedulerMode === 0) {
          const isBubble = sim.reqSkew ? c >= staticLens[r] : c >= 8 && r < 2;
          if (isBubble) {
            m.material.color.setHex(0x334155);
            m.material.emissive.setHex(0x0f172a);
            m.material.transparent = true;
            m.material.opacity = 0.22;
            m.scale.setScalar(0.68);
          } else {
            m.material.color.setHex(0xfb7185);
            m.material.emissive.setHex(0x9f1239);
            m.material.transparent = false;
            m.material.opacity = 1.0;
            m.scale.setScalar(1.0);
          }
        } else {
          // Continuous backfilled slots (amber = chunked prefill, emerald = active decode)
          const isChunk = sim.chunkedPrefill && (c === 0 || c === 4 || c === 7) && r === (c % 4);
          const hex = isChunk ? 0xfbbf24 : sim.chunkedPrefill ? 0x34d399 : 0x38bdf8;
          m.material.color.setHex(hex);
          m.material.emissive.setHex(isChunk ? 0x92400e : sim.chunkedPrefill ? 0x065f46 : 0x0c4a6e);
          m.material.transparent = false;
          m.material.opacity = 1.0;
          m.scale.setScalar(isChunk ? 1.08 : 0.96);
        }
      });
    });

    if (statusSprite) {
      group.remove(statusSprite);
      disposeObject3D(statusSprite);
    }
    statusSprite = createSubBloomLabelSprite(`${sim.statusLabel} · ${sim.throughputTokS} t/s`, {
      subtext: `P99 ITL ${sim.p99InterTokMs}ms · Bubble Waste ${sim.bubbleWastePct}%`,
      accent: sim.statusLabel === 'BATCHING OPTIMAL' ? '#34d399' : sim.schedulerMode === 0 ? '#fb7185' : '#fbbf24',
      scale: 0.78,
    });
    statusSprite.position.set(0, 1.5, 0);
    group.add(statusSprite);
  }

  function update(elapsed, reducedMotion = false) {
    const amp = reducedMotion ? 0.15 : 1.0;
    group.rotation.y = Math.sin(elapsed * 0.25) * 0.18 * amp;
    const speed = state.schedulerMode ? 2.6 : 0.9;
    lanes.forEach((row, r) => {
      row.forEach((m, c) => {
        m.position.z = Math.sin(elapsed * speed - c * 0.55 + r) * 0.08 * amp;
      });
    });
  }

  function dispose() {
    disposeObject3D(group);
  }

  return { group, sync, update, dispose };
}
