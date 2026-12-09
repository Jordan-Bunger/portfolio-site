/**
 * Bespoke 3D Topic Renderer: Gradient Boosted Trees (GBDT)
 * (`classical-ml/gradient-boosted-trees`)
 *
 * Sequential 3D residual tower cascade across boosting rounds showing error
 * collapsing smoothly under small shrinkage η + 256-bin histogram splits vs
 * crimson residual bounce when η/depth overfit, halted by an Early-Stop gate.
 */

import * as THREE from 'three';
import { createSubBloomLabelSprite, disposeObject3D } from '../sharedPrimitives.js';

export function createGbdtRenderer() {
  const root = new THREE.Group();
  let dynamicGroup = null;
  let state = { bars: [], stopGate: null };

  function rebuild(sim) {
    if (dynamicGroup) {
      root.remove(dynamicGroup);
      disposeObject3D(dynamicGroup);
    }
    dynamicGroup = new THREE.Group();
    root.add(dynamicGroup);

    const bars = [];
    const numStages = 10;
    const stopIdx = Math.min(numStages - 1, Math.max(2, Math.round((sim.bestIter / sim.numRounds) * (numStages - 1))));

    for (let i = 0; i < numStages; i += 1) {
      const frac = i / (numStages - 1);
      const x = (frac - 0.5) * 4.4;

      // Residual height drops exponentially then rebounds if learningRate/depth overfit without early stopping
      let resH = 1.65 * Math.exp(-frac * (2.6 + sim.learningRate * 2.4)) + 0.16;
      const overshoot = sim.learningRate >= 0.3 || sim.maxDepth >= 7;
      if (overshoot && i > stopIdx && !sim.earlyStopping) {
        resH += (i - stopIdx) * 0.24;
      }
      const halted = sim.earlyStopping === 1 && i > stopIdx;
      const barCol = halted
        ? 0x475569
        : overshoot && i > stopIdx
          ? 0xfb7185
          : sim.splitAlgo === 1
            ? 0x818cf8
            : 0xf59e0b;

      const bar = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, Math.min(2.1, resH), 0.52),
        new THREE.MeshStandardMaterial({
          color: barCol,
          emissive: barCol,
          emissiveIntensity: halted ? 0.08 : 0.5,
          transparent: halted,
          opacity: halted ? 0.28 : 1,
        })
      );
      bar.position.set(x, -1.0 + Math.min(2.1, resH) / 2, 0);
      dynamicGroup.add(bar);
      bars.push(bar);
    }

    // Early Stopping Checkpoint Plane
    let stopGate = null;
    if (sim.earlyStopping === 1) {
      const gx = (stopIdx / (numStages - 1) - 0.5) * 4.4 + 0.24;
      stopGate = new THREE.Mesh(
        new THREE.PlaneGeometry(0.95, 2.0),
        new THREE.MeshStandardMaterial({
          color: 0x34d399,
          emissive: 0x10b981,
          emissiveIntensity: 0.45,
          transparent: true,
          opacity: 0.26,
          side: THREE.DoubleSide,
        })
      );
      stopGate.rotation.y = Math.PI / 2;
      stopGate.position.set(gx, 0, 0);
      dynamicGroup.add(stopGate);

      const gLbl = createSubBloomLabelSprite(`Early Stop @ ${sim.bestIter}`, {
        accent: '#34d399',
        scale: 0.42,
        maxWidth: 180,
      });
      gLbl.position.set(gx, 1.18, 0.35);
      dynamicGroup.add(gLbl);
    }

    // Base platform representing 256-bin Histogram Grid vs Exact Sort
    const baseGrid = new THREE.Mesh(
      new THREE.BoxGeometry(4.9, 0.08, 1.1),
      new THREE.MeshStandardMaterial({
        color: sim.splitAlgo === 1 ? 0x38bdf8 : 0xf59e0b,
        emissive: sim.splitAlgo === 1 ? 0x0284c7 : 0xd97706,
        emissiveIntensity: 0.42,
      })
    );
    baseGrid.position.set(0, -1.06, 0);
    dynamicGroup.add(baseGrid);

    const header = createSubBloomLabelSprite(`GBDT · ${sim.gbdtStatus}`, {
      subtext: `Val Loss ${sim.valLoss} · ${sim.trainSpeedX}× Speed · η=${sim.learningRate.toFixed(2)} · d${sim.maxDepth}`,
      accent: sim.gbdtStatus === 'OPTIMAL GBDT' ? '#34d399' : '#fbbf24',
      scale: 0.84,
      maxWidth: 460,
    });
    header.position.set(0, 1.78, 0);
    dynamicGroup.add(header);

    state = { bars, stopGate };
  }

  return {
    group: root,
    sync(sim) {
      rebuild(sim);
    },
    update(elapsed, reducedMotion = false) {
      if (reducedMotion) return;
      root.rotation.y = Math.sin(elapsed * 0.22) * 0.18;
      if (state.stopGate) {
        state.stopGate.material.opacity = 0.22 + Math.sin(elapsed * 2.2) * 0.08;
      }
    },
    dispose() {
      disposeObject3D(root);
    },
  };
}
