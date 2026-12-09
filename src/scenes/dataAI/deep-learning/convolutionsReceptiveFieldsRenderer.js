/**
 * Bespoke 3D Topic Renderer: Convolutions & Receptive Fields
 * (`deep-learning/convolutions-receptive-fields`)
 *
 * 3D inverted Receptive-Field Pyramid: bottom input feature grid showing dilated
 * kernel tap highlights expanding upward across stacked layers into a top output
 * neuron, visually scaling with kernelSize, numLayers, and dilation.
 */

import * as THREE from 'three';
import { createSubBloomLabelSprite, disposeObject3D } from '../sharedPrimitives.js';

export function createConvolutionsRenderer() {
  const root = new THREE.Group();
  let dynamicGroup = null;
  let state = { topNeuron: null };

  function rebuild(sim) {
    if (dynamicGroup) {
      root.remove(dynamicGroup);
      disposeObject3D(dynamicGroup);
    }
    dynamicGroup = new THREE.Group();
    root.add(dynamicGroup);

    const layers = Math.min(5, Math.max(1, sim.numLayers));
    const col = sim.convType === 0 ? 0xfb7185 : sim.convType === 2 ? 0x34d399 : 0xc084fc;

    // Stacked 3D Spatial Feature Maps expanding down from top output pixel to bottom receptive field!
    for (let l = 0; l <= layers; l += 1) {
      const frac = l / layers; // 0 = bottom input RF, 1 = top output pixel
      const y = -0.95 + frac * 1.95;
      const side = Math.max(0.32, (1 - frac) * Math.min(2.8, 0.9 + sim.rfSize * 0.065) + 0.25);

      const plane = new THREE.Mesh(
        new THREE.BoxGeometry(side, 0.08, side),
        new THREE.MeshStandardMaterial({
          color: l === layers ? 0xfbbf24 : col,
          emissive: l === layers ? 0xd97706 : col,
          emissiveIntensity: l === layers ? 0.72 : 0.32,
          transparent: l < layers,
          opacity: l < layers ? 0.35 + frac * 0.3 : 1,
        })
      );
      plane.position.set(0, y, 0);
      dynamicGroup.add(plane);

      const edge = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(side, 0.08, side)),
        new THREE.LineBasicMaterial({ color: l === layers ? 0xfbbf24 : col })
      );
      edge.position.set(0, y, 0);
      dynamicGroup.add(edge);
    }

    // Pyramid rays connecting 4 corners of bottom RF to top output neuron
    const botSide = Math.min(2.8, 0.9 + sim.rfSize * 0.065) * 0.5;
    const topPos = new THREE.Vector3(0, 1.0, 0);
    for (const [sx, sz] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]) {
      dynamicGroup.add(
        new THREE.Line(
          new THREE.BufferGeometry().setFromPoints([
            new THREE.Vector3(sx * botSide, -0.95, sz * botSide),
            topPos,
          ]),
          new THREE.LineBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.65 })
        )
      );
    }

    const topNeuron = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.22, 0),
      new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xf59e0b, emissiveIntensity: 0.85 })
    );
    topNeuron.position.copy(topPos);
    dynamicGroup.add(topNeuron);

    const header = createSubBloomLabelSprite(`${sim.convTypeName} · ${sim.statusLabel}`, {
      subtext: `RF ${sim.rfSize}×${sim.rfSize} · ${sim.paramsM}M Params · ${sim.savingsX}× Leaner`,
      accent: sim.convType === 0 ? '#fb7185' : '#34d399',
      scale: 0.84,
      maxWidth: 460,
    });
    header.position.set(0, 1.82, 0);
    dynamicGroup.add(header);

    state = { topNeuron };
  }

  return {
    group: root,
    sync(sim) {
      rebuild(sim);
    },
    update(elapsed, reducedMotion = false) {
      if (reducedMotion) return;
      root.rotation.y = elapsed * 0.24;
      if (state.topNeuron) state.topNeuron.rotation.y = -elapsed * 1.1;
    },
    dispose() {
      disposeObject3D(root);
    },
  };
}
