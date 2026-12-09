/**
 * Bespoke 3D Topic Renderer: ROC / PR Curves & Thresholds
 * (`optimization-evaluation/roc-pr-threshold-tradeoffs`)
 *
 * Side-by-side 3D ROC curve (deceptively high under 1% skew) vs. Precision–Recall
 * curve (honest minority quality), with synchronized gold threshold orbs sliding
 * live along both ribbons as τ changes.
 */

import * as THREE from 'three';
import { createSubBloomLabelSprite, disposeObject3D } from '../sharedPrimitives.js';

export function createRocPrRenderer() {
  const root = new THREE.Group();
  let dynamicGroup = null;
  let state = { orbs: [] };

  function rebuild(sim) {
    if (dynamicGroup) {
      root.remove(dynamicGroup);
      disposeObject3D(dynamicGroup);
    }
    dynamicGroup = new THREE.Group();
    root.add(dynamicGroup);

    const orbs = [];

    // Helper to build a framed 3D 2D-chart panel in space
    function addChartFrame(cx, title, accent) {
      const w = 1.85;
      const h = 1.75;
      const pts = [
        new THREE.Vector3(cx - w / 2, -0.95 + h, 0),
        new THREE.Vector3(cx - w / 2, -0.95, 0),
        new THREE.Vector3(cx + w / 2, -0.95, 0),
      ];
      dynamicGroup.add(
        new THREE.Line(
          new THREE.BufferGeometry().setFromPoints(pts),
          new THREE.LineBasicMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.7 })
        )
      );
      const lbl = createSubBloomLabelSprite(title, { accent, scale: 0.44, maxWidth: 200 });
      lbl.position.set(cx, -1.28, 0);
      dynamicGroup.add(lbl);
    }

    // Left panel: ROC Curve (FPR vs TPR — stays high even when unweighted!)
    const rocX = -1.35;
    addChartFrame(rocX, `ROC-AUC = ${sim.rocAuc}`, '#38bdf8');
    const rocPts = [];
    for (let i = 0; i <= 20; i += 1) {
      const fpr = i / 20;
      const tpr = Math.pow(fpr, sim.classWeightOn ? 0.08 : 0.14);
      rocPts.push(new THREE.Vector3(rocX - 0.92 + fpr * 1.84, -0.95 + tpr * 1.72, 0.06));
    }
    dynamicGroup.add(
      new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rocPts), 36, 0.04, 8, false),
        new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.6 })
      )
    );
    const rocOrb = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 14, 14),
      new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xf59e0b, emissiveIntensity: 0.85 })
    );
    rocOrb.position.set(rocX - 0.92 + Math.min(1, sim.fpr * 4) * 1.84, -0.95 + sim.recall * 1.72, 0.14);
    dynamicGroup.add(rocOrb);
    orbs.push(rocOrb);

    // Right panel: Precision-Recall Curve (exposes 1% rare-event collapse!)
    const prX = 1.35;
    const prCol = sim.prAuc >= 0.75 ? 0x34d399 : 0xfb7185;
    addChartFrame(prX, `PR-AUC = ${sim.prAuc}`, sim.prAuc >= 0.75 ? '#34d399' : '#fb7185');
    const prPts = [];
    for (let i = 0; i <= 20; i += 1) {
      const rec = i / 20;
      const prec = Math.max(0.05, Math.min(0.98, sim.prAuc * 1.15 - Math.pow(rec, 2.2) * (1.15 - sim.prAuc)));
      prPts.push(new THREE.Vector3(prX - 0.92 + rec * 1.84, -0.95 + prec * 1.72, 0.06));
    }
    dynamicGroup.add(
      new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(prPts), 36, 0.04, 8, false),
        new THREE.MeshStandardMaterial({ color: prCol, emissive: prCol, emissiveIntensity: 0.65 })
      )
    );
    const prOrb = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 14, 14),
      new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xf59e0b, emissiveIntensity: 0.85 })
    );
    prOrb.position.set(prX - 0.92 + sim.recall * 1.84, -0.95 + sim.precision * 1.72, 0.14);
    dynamicGroup.add(prOrb);
    orbs.push(prOrb);

    const header = createSubBloomLabelSprite(
      `Base ${sim.posRatePct}% · τ=${sim.threshold.toFixed(2)} · ${sim.statusLabel}`,
      {
        subtext: `Prec ${Math.round(sim.precision * 100)}% · Rec ${Math.round(sim.recall * 100)}% · Biz Cost $${sim.totalCostK}k`,
        accent: sim.costOptimal ? '#34d399' : '#fb7185',
        scale: 0.84,
        maxWidth: 460,
      }
    );
    header.position.set(0, 1.78, 0);
    dynamicGroup.add(header);

    state = { orbs };
  }

  return {
    group: root,
    sync(sim) {
      rebuild(sim);
    },
    update(elapsed, reducedMotion = false) {
      if (reducedMotion) return;
      root.rotation.y = Math.sin(elapsed * 0.2) * 0.16;
      state.orbs.forEach((o) => {
        o.scale.setScalar(1 + Math.sin(elapsed * 3.0) * 0.14);
      });
    },
    dispose() {
      disposeObject3D(root);
    },
  };
}
