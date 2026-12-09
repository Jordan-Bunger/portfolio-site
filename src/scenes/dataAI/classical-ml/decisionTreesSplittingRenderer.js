/**
 * Bespoke 3D Topic Renderer: Decision Trees & Impurity Splits
 * (`classical-ml/decision-trees-splitting`)
 *
 * Left: 3D axis-aligned feature cube recursively carved by orthogonal split planes.
 * Right: 3D binary tree skeleton whose excessive depth glows crimson when overfitting
 * and snaps cleanly to compact emerald leaves when cost-complexity pruned.
 */

import * as THREE from 'three';
import { createSubBloomLabelSprite, disposeObject3D } from '../sharedPrimitives.js';

export function createDecisionTreesRenderer() {
  const root = new THREE.Group();
  let dynamicGroup = null;
  let state = { planes: [] };

  function rebuild(sim) {
    if (dynamicGroup) {
      root.remove(dynamicGroup);
      disposeObject3D(dynamicGroup);
    }
    dynamicGroup = new THREE.Group();
    root.add(dynamicGroup);

    const planes = [];
    const isOverfit = sim.treeHealth === 'OVERFIT!';

    // Left: 3D Feature Space Wireframe Cube + Axis-Aligned Split Planes
    const boxCenter = new THREE.Vector3(-1.45, -0.05, 0);
    const frame = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(1.9, 1.9, 1.5)),
      new THREE.LineBasicMaterial({ color: 0x818cf8, transparent: true, opacity: 0.6 })
    );
    frame.position.copy(boxCenter);
    dynamicGroup.add(frame);

    const numCuts = Math.min(8, Math.max(1, Math.round(Math.log2(sim.effectiveLeaves) + 1)));
    for (let i = 0; i < numCuts; i += 1) {
      const axis = i % 2; // alternate X and Y cuts
      const offset = ((i % 4) - 1.5) * 0.36;
      const pCol = isOverfit && i >= 4 ? 0xfb7185 : i === 0 ? 0x38bdf8 : 0x34d399;
      const pMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(axis === 0 ? 1.48 : 1.88, axis === 0 ? 1.88 : 1.48),
        new THREE.MeshStandardMaterial({
          color: pCol,
          emissive: pCol,
          emissiveIntensity: 0.35,
          transparent: true,
          opacity: 0.22,
          side: THREE.DoubleSide,
        })
      );
      if (axis === 0) {
        pMesh.rotation.y = Math.PI / 2;
        pMesh.position.set(boxCenter.x + offset, boxCenter.y, boxCenter.z);
      } else {
        pMesh.rotation.x = Math.PI / 2;
        pMesh.position.set(boxCenter.x, boxCenter.y + offset, boxCenter.z);
      }
      dynamicGroup.add(pMesh);
      planes.push(pMesh);
    }

    const boxLbl = createSubBloomLabelSprite('Axis-Aligned Partitions', {
      accent: '#38bdf8',
      scale: 0.44,
      maxWidth: 210,
    });
    boxLbl.position.set(-1.45, -1.32, 0);
    dynamicGroup.add(boxLbl);

    // Right: Hierarchical 3D Decision Tree Skeleton (depth levels up to 4 visualized)
    const showLevels = Math.min(4, Math.max(1, sim.maxDepth));
    const treeX = 1.45;
    const prevNodes = [];

    for (let lvl = 0; lvl <= showLevels; lvl += 1) {
      const count = Math.min(8, Math.pow(2, lvl));
      const y = 0.95 - lvl * 0.52;
      const curNodes = [];
      for (let j = 0; j < count; j += 1) {
        const spread = Math.min(1.8, 0.38 * count);
        const x = treeX + (count === 1 ? 0 : (j / (count - 1) - 0.5) * spread);
        const z = ((j % 2) - 0.5) * 0.22;
        const pos = new THREE.Vector3(x, y, z);

        const prunedNode = sim.ccpAlpha > 0 && lvl >= 3 && j % 2 === 1;
        const nCol = prunedNode
          ? 0x64748b
          : isOverfit && lvl >= 3
            ? 0xfb7185
            : lvl === 0
              ? 0x38bdf8
              : 0x818cf8;

        const orb = new THREE.Mesh(
          new THREE.SphereGeometry(lvl === 0 ? 0.14 : 0.095, 12, 12),
          new THREE.MeshStandardMaterial({
            color: nCol,
            emissive: nCol,
            emissiveIntensity: prunedNode ? 0.1 : 0.55,
            transparent: prunedNode,
            opacity: prunedNode ? 0.3 : 1,
          })
        );
        orb.position.copy(pos);
        dynamicGroup.add(orb);
        curNodes.push(pos);

        if (lvl > 0 && prevNodes.length > 0) {
          const parent = prevNodes[Math.min(prevNodes.length - 1, Math.floor(j / 2))];
          const edge = new THREE.Line(
            new THREE.BufferGeometry().setFromPoints([parent, pos]),
            new THREE.LineBasicMaterial({ color: nCol, transparent: true, opacity: prunedNode ? 0.22 : 0.7 })
          );
          dynamicGroup.add(edge);
        }
      }
      prevNodes.length = 0;
      prevNodes.push(...curNodes);
    }

    const tLbl = createSubBloomLabelSprite(`${sim.effectiveLeaves} Leaves · Depth ${sim.maxDepth}`, {
      accent: isOverfit ? '#fb7185' : '#818cf8',
      scale: 0.44,
      maxWidth: 210,
    });
    tLbl.position.set(1.45, -1.32, 0);
    dynamicGroup.add(tLbl);

    const header = createSubBloomLabelSprite(`${sim.criterionName} · ${sim.treeHealth}`, {
      subtext: `Train ${sim.trainAcc}% vs Val ${sim.valAcc}% · Gap ${sim.overfitGap}%`,
      accent: isOverfit ? '#fb7185' : '#34d399',
      scale: 0.84,
      maxWidth: 460,
    });
    header.position.set(0, 1.78, 0);
    dynamicGroup.add(header);

    state = { planes };
  }

  return {
    group: root,
    sync(sim) {
      rebuild(sim);
    },
    update(elapsed, reducedMotion = false) {
      if (reducedMotion) return;
      root.rotation.y = Math.sin(elapsed * 0.22) * 0.18;
      state.planes.forEach((p, idx) => {
        p.material.opacity = 0.18 + Math.sin(elapsed * 1.6 + idx * 0.6) * 0.06;
      });
    },
    dispose() {
      disposeObject3D(root);
    },
  };
}
