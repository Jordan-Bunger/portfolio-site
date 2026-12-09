/**
 * Bespoke 3D Topic Renderer: Activations, Gradients & Init
 * (`deep-learning/activations-gradients-init`)
 *
 * Cascading row of 3D neural layer slabs whose vertical amplitude collapses to dust
 * under Sigmoid vanishing (0.25^L), spikes crimson under naive N(0,1) explosion, or
 * glows steadily at unit variance ~1.0 under GELU/SwiGLU + He/Kaiming Init.
 */

import * as THREE from 'three';
import { createSubBloomLabelSprite, disposeObject3D } from '../sharedPrimitives.js';

export function createActivationsInitRenderer() {
  const root = new THREE.Group();
  let dynamicGroup = null;
  let state = { slabs: [] };

  function rebuild(sim) {
    if (dynamicGroup) {
      root.remove(dynamicGroup);
      disposeObject3D(dynamicGroup);
    }
    dynamicGroup = new THREE.Group();
    root.add(dynamicGroup);

    const slabs = [];
    const numSlabs = 10;

    for (let i = 0; i < numSlabs; i += 1) {
      const frac = i / (numSlabs - 1);
      const x = -2.25 + frac * 4.5;

      let h;
      if (sim.exploded) {
        h = Math.min(2.3, 0.55 * Math.pow(1.22, i));
      } else if (sim.vanished) {
        h = Math.max(0.08, 1.35 * Math.pow(0.68, i));
      } else {
        h = 1.18 + Math.sin(i * 0.7) * 0.08;
      }

      const col = sim.exploded
        ? 0xfb7185
        : sim.vanished
          ? i > 4
            ? 0x475569
            : 0xf59e0b
          : sim.activation === 2
            ? 0x34d399
            : 0x38bdf8;

      const slab = new THREE.Mesh(
        new THREE.BoxGeometry(0.26, h, 0.85),
        new THREE.MeshStandardMaterial({
          color: col,
          emissive: col,
          emissiveIntensity: sim.vanished && i > 5 ? 0.12 : 0.52,
        })
      );
      slab.position.set(x, -1.0 + h / 2, 0);
      dynamicGroup.add(slab);
      slabs.push(slab);
    }

    // Unit-variance reference dashed line at y = -1.0 + 1.18
    const refLine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(-2.5, 0.18, 0.48),
        new THREE.Vector3(2.5, 0.18, 0.48),
      ]),
      new THREE.LineBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.75 })
    );
    dynamicGroup.add(refLine);

    const uLbl = createSubBloomLabelSprite('Target Unit Variance (~1.0)', {
      accent: '#34d399',
      scale: 0.4,
      maxWidth: 230,
    });
    uLbl.position.set(0, -1.32, 0.25);
    dynamicGroup.add(uLbl);

    const header = createSubBloomLabelSprite(`${sim.activationName.split(' (')[0]} + ${sim.initName.split(' ')[0]} · ${sim.statusLabel}`, {
      subtext: `Depth ${sim.depth} · Grad ${sim.gradLabel} · Dead ${sim.deadPct}%`,
      accent: sim.exploded || sim.vanished ? '#fb7185' : '#34d399',
      scale: 0.84,
      maxWidth: 460,
    });
    header.position.set(0, 1.82, 0);
    dynamicGroup.add(header);

    state = { slabs };
  }

  return {
    group: root,
    sync(sim) {
      rebuild(sim);
    },
    update(elapsed, reducedMotion = false) {
      if (reducedMotion) return;
      root.rotation.y = Math.sin(elapsed * 0.22) * 0.2;
    },
    dispose() {
      disposeObject3D(root);
    },
  };
}
