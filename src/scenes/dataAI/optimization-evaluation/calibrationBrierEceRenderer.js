/**
 * Bespoke 3D Topic Renderer: Probability Calibration & ECE
 * (`optimization-evaluation/calibration-brier-ece`)
 *
 * 3D Reliability Diagram staircase comparing empirical bin accuracy bars against
 * the glowing 45° perfection diagonal, with crimson ECE gap caps shrinking to zero
 * as Temperature Scaling z/T calibrates probabilities.
 */

import * as THREE from 'three';
import { createSubBloomLabelSprite, disposeObject3D } from '../sharedPrimitives.js';

export function createCalibrationRenderer() {
  const root = new THREE.Group();
  let dynamicGroup = null;

  function rebuild(sim) {
    if (dynamicGroup) {
      root.remove(dynamicGroup);
      disposeObject3D(dynamicGroup);
    }
    dynamicGroup = new THREE.Group();
    root.add(dynamicGroup);

    const numBins = 8;
    const width = 3.6;
    const height = 2.05;
    const baseX = -width / 2;
    const baseY = -1.0;

    // Glowing 45-degree perfect calibration diagonal
    const diag = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(baseX, baseY, 0.25),
        new THREE.Vector3(baseX + width, baseY + height, 0.25),
      ]),
      new THREE.LineBasicMaterial({ color: 0x34d399 })
    );
    dynamicGroup.add(diag);

    const errScale = sim.ecePct / 15.0; // 0..1

    for (let i = 0; i < numBins; i += 1) {
      const conf = (i + 0.5) / numBins;
      const bx = baseX + conf * width;
      const idealH = conf * height;
      // Overconfident models have accuracy below confidence; Temperature too high (> ideal) goes slightly above
      const sign = sim.calMethod === 1 && sim.temperatureT > sim.idealT + 0.3 ? 1 : -1;
      const gap = Math.min(idealH * 0.65, errScale * 0.58 * Math.sin(conf * Math.PI));
      const actualH = Math.max(0.1, Math.min(height, idealH + sign * gap));

      const barCol = sim.calStatus === 'CALIBRATED' ? 0x34d399 : sim.overfitCal ? 0xf59e0b : 0x818cf8;
      const bar = new THREE.Mesh(
        new THREE.BoxGeometry(0.34, actualH, 0.42),
        new THREE.MeshStandardMaterial({ color: barCol, emissive: barCol, emissiveIntensity: 0.45 })
      );
      bar.position.set(bx, baseY + actualH / 2, 0);
      dynamicGroup.add(bar);

      // Crimson ECE error wedge showing gap to 45° perfection line
      if (gap > 0.04) {
        const gMesh = new THREE.Mesh(
          new THREE.BoxGeometry(0.32, gap, 0.38),
          new THREE.MeshStandardMaterial({
            color: 0xfb7185,
            emissive: 0xe11d48,
            emissiveIntensity: 0.55,
            transparent: true,
            opacity: 0.58,
          })
        );
        const low = Math.min(actualH, idealH);
        gMesh.position.set(bx, baseY + low + gap / 2, 0.04);
        dynamicGroup.add(gMesh);
      }
    }

    const dLbl = createSubBloomLabelSprite('Perfect Calibration (acc = conf)', {
      accent: '#34d399',
      scale: 0.42,
      maxWidth: 250,
    });
    dLbl.position.set(0.3, -1.32, 0.25);
    dynamicGroup.add(dLbl);

    const header = createSubBloomLabelSprite(`${sim.calMethodName} · ${sim.calStatus}`, {
      subtext: `ECE ${sim.ecePct}% · Brier ${sim.brier} · Top-1 Kept ${sim.accPreservedPct}%`,
      accent: sim.calStatus === 'CALIBRATED' ? '#34d399' : '#fb7185',
      scale: 0.84,
      maxWidth: 460,
    });
    header.position.set(0, 1.78, 0);
    dynamicGroup.add(header);
  }

  return {
    group: root,
    sync(sim) {
      rebuild(sim);
    },
    update(elapsed, reducedMotion = false) {
      if (reducedMotion) return;
      root.rotation.y = Math.sin(elapsed * 0.2) * 0.18;
    },
    dispose() {
      disposeObject3D(root);
    },
  };
}
