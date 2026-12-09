/**
 * Bespoke 3D Topic Renderer: Recursive CTEs & Subquery Unnesting
 * (`sql-query-internals/recursive-ctes-unnesting`)
 *
 * Layered 3D Recursive BFS Tree blooming from Anchor N0, pulsing crimson cycle laser
 * (N6 → N1) when cyclic under UNION ALL, and Decorrelated Semi-Join vs Correlated Loop badge!
 */

import * as THREE from 'three';
import { createSubBloomLabelSprite, disposeObject3D } from '../sharedPrimitives.js';

const NODE_POS = {
  N0: [0, 1.15, 0],
  N1: [-1.15, 0.45, 0.35],
  N2: [1.15, 0.45, -0.35],
  N3: [-1.85, -0.32, 0.65],
  N4: [0, -0.32, 0.25],
  N5: [1.85, -0.32, -0.55],
  N6: [-0.95, -1.05, 0.45],
  N7: [1.65, -1.05, -0.25],
};

export function createRecursiveCtesRenderer() {
  const root = new THREE.Group();
  let dynamicGroup = null;
  let anim = { cycleBead: null, cycleCurve: null, nodeMeshes: [], workingRing: null };

  function rebuild(sim, stepIndex = 0) {
    if (dynamicGroup) {
      root.remove(dynamicGroup);
      disposeObject3D(dynamicGroup);
    }
    dynamicGroup = new THREE.Group();
    root.add(dynamicGroup);

    const step = sim?.steps?.[stepIndex] || sim?.steps?.[0] || { visualPhase: 'expand' };
    const phase = step.visualPhase || 'expand';
    const reached = new Set((sim.levels || []).flat());
    const nodeMeshes = [];

    // 1. Working Table orbital halo around the active frontier depth
    const frontierY = Math.max(-1.05, 1.15 - Math.min(3, (sim.levels?.length || 1) - 1) * 0.72);
    const workingRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.95, 0.018, 10, 64),
      new THREE.MeshBasicMaterial({
        color: sim.infiniteLoopRisk ? 0xfb7185 : 0x22d3ee,
        transparent: true,
        opacity: 0.65,
      })
    );
    workingRing.rotation.x = Math.PI / 2;
    workingRing.position.y = frontierY;
    dynamicGroup.add(workingRing);

    // 2. Render Graph Nodes
    for (const [id, coords] of Object.entries(NODE_POS)) {
      const active = reached.has(id);
      const isRoot = id === 'N0';
      const col = isRoot ? 0xfbbf24 : active ? 0x22d3ee : 0x334155;
      const mesh = new THREE.Mesh(
        new THREE.OctahedronGeometry(isRoot ? 0.26 : active ? 0.2 : 0.13, 0),
        new THREE.MeshStandardMaterial({
          color: col,
          emissive: col,
          emissiveIntensity: isRoot ? 0.85 : active ? 0.55 : 0.08,
          roughness: 0.26,
          wireframe: !active,
        })
      );
      mesh.position.set(...coords);
      dynamicGroup.add(mesh);
      nodeMeshes.push(mesh);

      if (active) {
        const lbl = createSubBloomLabelSprite(id, {
          accent: isRoot ? '#fbbf24' : '#22d3ee',
          scale: 0.48,
          maxWidth: 100,
        });
        lbl.position.set(coords[0], coords[1] + 0.34, coords[2]);
        dynamicGroup.add(lbl);
      }
    }

    // 3. Render Edges (+ glowing red Cycle Back-Edge N6 → N1 when injected!)
    let cycleCurve = null;
    let cycleBead = null;
    for (const e of sim.edges || []) {
      const p0 = new THREE.Vector3(...(NODE_POS[e.from] || [0, 0, 0]));
      const p1 = new THREE.Vector3(...(NODE_POS[e.to] || [0, 0, 0]));
      if (e.isCycle) {
        const mid = new THREE.Vector3(-2.45, -0.25, 1.15);
        cycleCurve = new THREE.QuadraticBezierCurve3(p0, mid, p1);
        dynamicGroup.add(
          new THREE.Line(
            new THREE.BufferGeometry().setFromPoints(cycleCurve.getPoints(28)),
            new THREE.LineBasicMaterial({
              color: sim.infiniteLoopRisk ? 0xfb7185 : 0xfbbf24,
              transparent: true,
              opacity: 0.92,
            })
          )
        );
        cycleBead = new THREE.Mesh(
          new THREE.SphereGeometry(0.075, 10, 10),
          new THREE.MeshBasicMaterial({ color: sim.infiniteLoopRisk ? 0xfb7185 : 0x34d399 })
        );
        dynamicGroup.add(cycleBead);
      } else {
        const bothActive = reached.has(e.from) && reached.has(e.to);
        dynamicGroup.add(
          new THREE.Line(
            new THREE.BufferGeometry().setFromPoints([p0, p1]),
            new THREE.LineBasicMaterial({
              color: bothActive ? 0x38bdf8 : 0x334155,
              transparent: true,
              opacity: bothActive ? 0.78 : 0.22,
            })
          )
        );
      }
    }

    // 4. Right-Flank Subquery Unnesting Indicator
    const unnestBox = new THREE.Mesh(
      new THREE.TorusKnotGeometry(0.28, 0.06, 42, 8, sim.unnestSubquery ? 2 : 3, 5),
      new THREE.MeshStandardMaterial({
        color: sim.unnestSubquery ? 0x34d399 : 0xfb7185,
        emissive: sim.unnestSubquery ? 0x10b981 : 0xf43f5e,
        emissiveIntensity: phase === 'unnest' ? 0.85 : 0.35,
      })
    );
    unnestBox.position.set(2.75, 0.35, 0);
    dynamicGroup.add(unnestBox);

    const uLbl = createSubBloomLabelSprite(
      sim.unnestSubquery ? 'Hash Semi-Join' : 'Correlated O(N·M)',
      {
        subtext: `${sim.subqueryOps} ops`,
        accent: sim.unnestSubquery ? '#34d399' : '#fb7185',
        scale: 0.68,
        maxWidth: 250,
      }
    );
    uLbl.position.set(2.75, 0.95, 0);
    dynamicGroup.add(uLbl);

    const titleLbl = createSubBloomLabelSprite(
      `WITH RECURSIVE (${sim.unionLabel}) · Depth ${sim.levels.length - 1}`,
      {
        subtext: sim.infiniteLoopRisk ? '⚠ CYCLE INFINITE LOOP RISK' : `${sim.totalRowsProduced} rows · ${sim.uniqueNodesReached} unique`,
        accent: sim.infiniteLoopRisk ? '#fb7185' : '#22d3ee',
        scale: 0.9,
        maxWidth: 420,
      }
    );
    titleLbl.position.set(0, 1.72, 0);
    dynamicGroup.add(titleLbl);

    anim = { cycleBead, cycleCurve, nodeMeshes, workingRing };
  }

  return {
    group: root,
    sync(sim, stepIndex) {
      rebuild(sim, stepIndex);
    },
    update(elapsed, reducedMotion = false) {
      if (reducedMotion) return;
      if (anim.workingRing) anim.workingRing.rotation.z = elapsed * 0.45;
      anim.nodeMeshes.forEach((m, i) => {
        m.rotation.y = elapsed * 0.6 + i;
      });
      if (anim.cycleBead && anim.cycleCurve) {
        anim.cycleCurve.getPoint((elapsed * 0.65) % 1, anim.cycleBead.position);
      }
    },
    dispose() {
      disposeObject3D(root);
    },
  };
}
