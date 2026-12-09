/**
 * Bespoke 3D Topic Renderer: Cost Models & Cardinality Estimation
 * (`sql-query-internals/query-cost-cardinality`)
 *
 * Left: Dual 3D True vs Estimated Equi-Depth Histogram bins (visualizing Q-Error!)
 * Center: HyperLogLog NDV Sketch Ring
 * Right: Floating 3D Join-Order Dynamic Programming Plan Tree (flashes crimson on NL TRAP!)
 */

import * as THREE from 'three';
import { createSubBloomLabelSprite, disposeObject3D } from '../sharedPrimitives.js';

export function createQueryCostCardinalityRenderer() {
  const root = new THREE.Group();
  let dynamicGroup = null;
  let anim = { hllRing: null, dpTree: null };

  function rebuild(sim, stepIndex = 0) {
    if (dynamicGroup) {
      root.remove(dynamicGroup);
      disposeObject3D(dynamicGroup);
    }
    dynamicGroup = new THREE.Group();
    root.add(dynamicGroup);

    // 1. Left Chamber: Dual True (cyan) vs Estimated (amber/crimson) 3D Histogram
    const histGroup = new THREE.Group();
    histGroup.position.set(-1.95, -0.7, 0);
    dynamicGroup.add(histGroup);

    (sim.histogramBins || []).forEach((b, idx) => {
      const x = (idx - 3.5) * 0.24;
      const trueBar = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, Math.max(0.12, b.trueHeight * 1.45), 0.14),
        new THREE.MeshStandardMaterial({
          color: 0x22d3ee,
          emissive: 0x06b6d4,
          emissiveIntensity: 0.45,
          transparent: true,
          opacity: 0.78,
        })
      );
      trueBar.position.set(x, (b.trueHeight * 1.45) * 0.5, -0.14);
      histGroup.add(trueBar);

      const estCol = sim.badPlanPicked ? 0xfb7185 : 0x34d399;
      const estBar = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, Math.max(0.1, b.estHeight * 1.45), 0.14),
        new THREE.MeshStandardMaterial({
          color: estCol,
          emissive: estCol,
          emissiveIntensity: 0.65,
        })
      );
      estBar.position.set(x, (b.estHeight * 1.45) * 0.5, 0.14);
      histGroup.add(estBar);
    });

    const histLbl = createSubBloomLabelSprite(`Q-Error ${sim.qError}×`, {
      subtext: `Est ${sim.estRows} vs True ${sim.trueRows}`,
      accent: sim.badPlanPicked ? '#fb7185' : '#34d399',
      scale: 0.72,
      maxWidth: 260,
    });
    histLbl.position.set(-1.95, 1.12, 0);
    dynamicGroup.add(histLbl);

    // 2. Center: HyperLogLog NDV Sketch Orbital Core
    const hllRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.55, 0.028, 12, 48),
      new THREE.MeshBasicMaterial({
        color: sim.extStats ? 0x34d399 : sim.statsFresh ? 0x38bdf8 : 0xfb7185,
        transparent: true,
        opacity: 0.85,
      })
    );
    hllRing.position.set(0.1, 0, 0);
    dynamicGroup.add(hllRing);

    const hllCore = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.26, 0),
      new THREE.MeshStandardMaterial({
        color: 0xa78bfa,
        emissive: 0x8b5cf6,
        emissiveIntensity: 0.55,
      })
    );
    hllCore.position.set(0.1, 0, 0);
    dynamicGroup.add(hllCore);

    // 3. Right Chamber: 3D Join-Order DP Plan Tree
    const dpTree = new THREE.Group();
    dpTree.position.set(2.05, 0, 0);
    dynamicGroup.add(dpTree);

    const planColor = sim.badPlanPicked ? 0xfb7185 : 0x34d399;
    const apex = new THREE.Vector3(0, 0.75, 0);
    const rootNode = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.24, 0),
      new THREE.MeshStandardMaterial({ color: planColor, emissive: planColor, emissiveIntensity: 0.78 })
    );
    rootNode.position.copy(apex);
    dpTree.add(rootNode);

    const n = sim.numTables || 4;
    for (let i = 0; i < n; i += 1) {
      const a = (i / n) * Math.PI * 2;
      const p = new THREE.Vector3(Math.cos(a) * 0.78, -0.58, Math.sin(a) * 0.52);
      const tbl = new THREE.Mesh(
        new THREE.BoxGeometry(0.24, 0.24, 0.24),
        new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 0.42 })
      );
      tbl.position.copy(p);
      dpTree.add(tbl);
      dpTree.add(
        new THREE.Line(
          new THREE.BufferGeometry().setFromPoints([apex, p]),
          new THREE.LineBasicMaterial({ color: planColor, transparent: true, opacity: 0.78 })
        )
      );
    }

    const planLbl = createSubBloomLabelSprite(sim.chosenPlan, {
      subtext: `${sim.dpStates} DP states · ${sim.actualMs}ms`,
      accent: sim.badPlanPicked ? '#fb7185' : '#34d399',
      scale: 0.74,
      maxWidth: 280,
    });
    planLbl.position.set(2.05, 1.24, 0);
    dynamicGroup.add(planLbl);

    const header = createSubBloomLabelSprite(
      `CBO Cardinality & Join-Order DP (${sim.numTables} Tables)`,
      {
        subtext: sim.badPlanPicked ? '⚠ UNDERESTIMATION → NESTED LOOP TRAP' : '✓ ACCURATE COST MODEL',
        accent: sim.badPlanPicked ? '#fb7185' : '#22d3ee',
        scale: 0.9,
        maxWidth: 440,
      }
    );
    header.position.set(0, 1.72, 0);
    dynamicGroup.add(header);

    anim = { hllRing, dpTree };
  }

  return {
    group: root,
    sync(sim, stepIndex) {
      rebuild(sim, stepIndex);
    },
    update(elapsed, reducedMotion = false) {
      if (reducedMotion) return;
      if (anim.hllRing) {
        anim.hllRing.rotation.x = elapsed * 0.55;
        anim.hllRing.rotation.y = elapsed * 0.42;
      }
      if (anim.dpTree) {
        anim.dpTree.rotation.y = elapsed * 0.38;
      }
    },
    dispose() {
      disposeObject3D(root);
    },
  };
}
