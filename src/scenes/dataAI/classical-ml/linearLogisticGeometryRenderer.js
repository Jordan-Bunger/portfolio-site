/**
 * Bespoke 3D Topic Renderer: Linear & Logistic Regression
 * (`classical-ml/linear-logistic-geometry`)
 *
 * 3D Sigmoid log-odds S-curve vs tilted OLS hyperplane over a two-class scatter
 * cloud with crimson leverage outliers and a sliding decision-threshold glass wall.
 */

import * as THREE from 'three';
import { createSubBloomLabelSprite, disposeObject3D } from '../sharedPrimitives.js';

export function createLinearLogisticRenderer() {
  const root = new THREE.Group();
  let dynamicGroup = null;
  let state = { thresholdPlane: null, outliers: [] };

  function rebuild(sim) {
    if (dynamicGroup) {
      root.remove(dynamicGroup);
      disposeObject3D(dynamicGroup);
    }
    dynamicGroup = new THREE.Group();
    root.add(dynamicGroup);

    const outliers = [];

    // 3D curve / surface ribbon: Sigmoid S-curve (Logistic) vs straight line tilted by outliers (OLS)
    const curvePts = [];
    const tilt = sim.modelType === 0 ? sim.outlierPct * 0.025 : 0;
    for (let i = 0; i <= 32; i += 1) {
      const u = (i / 32) * 2 - 1; // -1..1
      const x = u * 2.25;
      let y;
      if (sim.modelType === 2) {
        const z = u * 4.2;
        const sig = 1 / (1 + Math.exp(-z));
        y = (sig - 0.5) * 1.9;
      } else {
        y = u * (0.95 - tilt) + (sim.modelType === 0 ? tilt * 0.65 : 0);
      }
      curvePts.push(new THREE.Vector3(x, y, 0));
    }

    const curveCol = sim.converged ? 0x818cf8 : sim.invalidProbs ? 0xfb7185 : 0xf59e0b;
    const curveGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(curvePts), 40, 0.055, 10, false);
    const curveMesh = new THREE.Mesh(
      curveGeo,
      new THREE.MeshStandardMaterial({ color: curveCol, emissive: curveCol, emissiveIntensity: 0.65 })
    );
    dynamicGroup.add(curveMesh);

    // Probability floor (0) and ceiling (1) reference rails
    for (const yRail of [-0.95, 0.95]) {
      const rail = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(-2.35, yRail, 0),
          new THREE.Vector3(2.35, yRail, 0),
        ]),
        new THREE.LineBasicMaterial({ color: 0x64748b, transparent: true, opacity: 0.45 })
      );
      dynamicGroup.add(rail);
    }

    // Class 0 (cyan) and Class 1 (emerald) scatter points
    const ptsPerClass = 10;
    for (let i = 0; i < ptsPerClass; i += 1) {
      const t = i / (ptsPerClass - 1);
      const zOff = ((i % 3) - 1) * 0.38;

      const neg = new THREE.Mesh(
        new THREE.SphereGeometry(0.085, 12, 12),
        new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.45 })
      );
      neg.position.set(-2.0 + t * 1.65, -0.92, zOff);
      dynamicGroup.add(neg);

      const pos = new THREE.Mesh(
        new THREE.SphereGeometry(0.085, 12, 12),
        new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x059669, emissiveIntensity: 0.45 })
      );
      pos.position.set(0.35 + t * 1.65, 0.92, -zOff);
      dynamicGroup.add(pos);
    }

    // High-leverage outliers (crimson octahedra)
    const numOutliers = Math.max(0, Math.round(sim.outlierPct / 5));
    for (let i = 0; i < numOutliers; i += 1) {
      const out = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.13, 0),
        new THREE.MeshStandardMaterial({ color: 0xfb7185, emissive: 0xe11d48, emissiveIntensity: 0.78 })
      );
      out.position.set(2.15 + i * 0.2, -0.82 + i * 0.14, (i % 2 === 0 ? 1 : -1) * 0.35);
      dynamicGroup.add(out);
      outliers.push(out);
    }

    // Sliding Decision Threshold Plane τ
    const threshY = (sim.threshold - 0.5) * 1.9;
    const plane = new THREE.Mesh(
      new THREE.PlaneGeometry(4.6, 1.35),
      new THREE.MeshStandardMaterial({
        color: 0xfbbf24,
        emissive: 0xd97706,
        emissiveIntensity: 0.35,
        transparent: true,
        opacity: 0.24,
        side: THREE.DoubleSide,
      })
    );
    plane.rotation.x = Math.PI / 2;
    plane.position.set(0, threshY, 0);
    dynamicGroup.add(plane);

    const tLbl = createSubBloomLabelSprite(`Threshold τ = ${sim.threshold.toFixed(2)}`, {
      accent: '#fbbf24',
      scale: 0.44,
      maxWidth: 190,
    });
    tLbl.position.set(-2.1, threshY + 0.32, 0.45);
    dynamicGroup.add(tLbl);

    const header = createSubBloomLabelSprite(`${sim.modelName} · ${sim.statusLabel}`, {
      subtext: `κ=${sim.conditionNum} · Log-Loss ${sim.logLoss} · F1 ${sim.f1Score}`,
      accent: sim.converged ? '#818cf8' : '#fb7185',
      scale: 0.84,
      maxWidth: 460,
    });
    header.position.set(0, 1.78, 0);
    dynamicGroup.add(header);

    state = { thresholdPlane: plane, outliers };
  }

  return {
    group: root,
    sync(sim) {
      rebuild(sim);
    },
    update(elapsed, reducedMotion = false) {
      if (reducedMotion) return;
      root.rotation.y = Math.sin(elapsed * 0.22) * 0.2;
      state.outliers.forEach((o, i) => {
        o.rotation.y = elapsed * (1.2 + i * 0.2);
      });
    },
    dispose() {
      disposeObject3D(root);
    },
  };
}
