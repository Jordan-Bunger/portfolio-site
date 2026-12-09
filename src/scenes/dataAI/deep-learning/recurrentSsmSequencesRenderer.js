/**
 * Bespoke 3D Topic Renderer: RNNs, LSTMs & State-Space Models
 * (`deep-learning/recurrent-ssm-sequences`)
 *
 * Morphs between a slow serial 3D RNN/LSTM token chain (fading crimson under BPTT
 * vanishing) and a parallel O(log T) Associative Prefix-Scan Binary Tree for
 * Selective SSM / Mamba flanked by a compact O(1) recurrent state torus.
 */

import * as THREE from 'three';
import { createSubBloomLabelSprite, disposeObject3D } from '../sharedPrimitives.js';

export function createRecurrentSsmRenderer() {
  const root = new THREE.Group();
  let dynamicGroup = null;
  let state = { stateRing: null, tokenPulse: null, tokenPts: [] };

  function rebuild(sim) {
    if (dynamicGroup) {
      root.remove(dynamicGroup);
      disposeObject3D(dynamicGroup);
    }
    dynamicGroup = new THREE.Group();
    root.add(dynamicGroup);

    const tokens = 8;
    const tokenPts = [];

    // Bottom Row: 8 Token Input Nodes
    for (let i = 0; i < tokens; i += 1) {
      const x = -2.2 + i * 0.62;
      const pos = new THREE.Vector3(x, -0.78, 0);
      tokenPts.push(pos);

      const faded = sim.seqArch === 0 && i < 5;
      const col = faded ? 0x475569 : sim.seqArch === 2 ? 0x34d399 : 0x38bdf8;
      const orb = new THREE.Mesh(
        new THREE.SphereGeometry(0.14, 12, 12),
        new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: faded ? 0.1 : 0.62 })
      );
      orb.position.copy(pos);
      dynamicGroup.add(orb);

      if (i > 0) {
        dynamicGroup.add(
          new THREE.Line(
            new THREE.BufferGeometry().setFromPoints([tokenPts[i - 1], pos]),
            new THREE.LineBasicMaterial({ color: faded ? 0xfb7185 : col, transparent: true, opacity: 0.7 })
          )
        );
      }
    }

    // If Selective SSM / Mamba: build glowing O(log T) Parallel Prefix-Scan Reduction Tree above tokens!
    if (sim.trainParallel) {
      let prev = tokenPts;
      for (let lvl = 1; lvl <= 3; lvl += 1) {
        const cur = [];
        for (let j = 0; j < prev.length; j += 2) {
          const midX = (prev[j].x + prev[j + 1].x) / 2;
          const p = new THREE.Vector3(midX, -0.78 + lvl * 0.56, 0);
          cur.push(p);

          const gCol = sim.selectiveGate ? 0xc084fc : 0xf59e0b;
          const node = new THREE.Mesh(
            new THREE.OctahedronGeometry(0.14, 0),
            new THREE.MeshStandardMaterial({ color: gCol, emissive: gCol, emissiveIntensity: 0.68 })
          );
          node.position.copy(p);
          dynamicGroup.add(node);

          dynamicGroup.add(
            new THREE.Line(
              new THREE.BufferGeometry().setFromPoints([prev[j], p]),
              new THREE.LineBasicMaterial({ color: gCol })
            ),
            new THREE.Line(
              new THREE.BufferGeometry().setFromPoints([prev[j + 1], p]),
              new THREE.LineBasicMaterial({ color: gCol })
            )
          );
        }
        prev = cur;
      }
    }

    // Constant O(1) Inference State Torus on the right
    const stateRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.32, 0.07, 12, 28),
      new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xd97706, emissiveIntensity: 0.7 })
    );
    stateRing.position.set(2.55, 0.15, 0);
    dynamicGroup.add(stateRing);

    const sLbl = createSubBloomLabelSprite('O(1) State hₜ', { accent: '#fbbf24', scale: 0.4, maxWidth: 150 });
    sLbl.position.set(2.55, -0.45, 0);
    dynamicGroup.add(sLbl);

    // Moving pulse along serial chain
    const tokenPulse = new THREE.Mesh(
      new THREE.SphereGeometry(0.08, 10, 10),
      new THREE.MeshBasicMaterial({ color: 0xfbbf24 })
    );
    dynamicGroup.add(tokenPulse);

    const header = createSubBloomLabelSprite(`${sim.seqArchName.split(' (')[0]} · ${sim.statusLabel}`, {
      subtext: `T=${sim.seqLen} · ${sim.trainParallel ? `Parallel ${sim.trainSpeedX}×` : 'Serial O(T)'} · Recall ${sim.longRecallPct}%`,
      accent: sim.statusLabel === 'MAMBA OPTIMAL' ? '#34d399' : '#fb7185',
      scale: 0.84,
      maxWidth: 460,
    });
    header.position.set(0, 1.82, 0);
    dynamicGroup.add(header);

    state = { stateRing, tokenPulse, tokenPts };
  }

  return {
    group: root,
    sync(sim) {
      rebuild(sim);
    },
    update(elapsed, reducedMotion = false) {
      if (reducedMotion) return;
      root.rotation.y = Math.sin(elapsed * 0.2) * 0.18;
      if (state.stateRing) state.stateRing.rotation.y = elapsed * 1.1;
      if (state.tokenPulse && state.tokenPts.length > 1) {
        const u = (elapsed * 0.48) % 1;
        const idx = u * (state.tokenPts.length - 1);
        const i0 = Math.floor(idx);
        const i1 = Math.min(state.tokenPts.length - 1, i0 + 1);
        state.tokenPulse.position.lerpVectors(state.tokenPts[i0], state.tokenPts[i1], idx - i0);
        state.tokenPulse.position.z = 0.22;
      }
    },
    dispose() {
      disposeObject3D(root);
    },
  };
}
