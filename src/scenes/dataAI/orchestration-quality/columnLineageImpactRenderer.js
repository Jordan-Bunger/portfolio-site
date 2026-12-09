/**
 * Bespoke 3D Topic Renderer: Column-Level Lineage & Impact
 * (`orchestration-quality/column-lineage-impact`)
 *
 * 4-layer Warehouse Column Provenance DAG (Raw → Staging → Gold → BI/ML) with
 * surgical column-to-column luminous AST traces vs noisy table-level false alarms
 * and emerald Expand-Contract dual-alias safety bridges.
 */

import * as THREE from 'three';
import { createSubBloomLabelSprite, disposeObject3D } from '../sharedPrimitives.js';

export function createColumnLineageRenderer() {
  const root = new THREE.Group();
  let dynamicGroup = null;
  let state = { pulses: [] };

  function rebuild(sim, stepIndex = 0) {
    if (dynamicGroup) {
      root.remove(dynamicGroup);
      disposeObject3D(dynamicGroup);
    }
    dynamicGroup = new THREE.Group();
    root.add(dynamicGroup);

    const pulses = [];
    const layers = [
      { x: -2.4, title: 'Raw Source', nodes: 2 },
      { x: -0.8, title: 'Staging SQL', nodes: 3 },
      { x: 0.8, title: 'Gold Marts', nodes: 3 },
      { x: 2.4, title: 'BI & ML', nodes: 3 },
    ];

    const layerPositions = [];
    layers.forEach((layer, lIdx) => {
      const pts = [];
      const activeLayer = lIdx < sim.hopDepth;
      for (let n = 0; n < layer.nodes; n += 1) {
        const y = ((n - (layer.nodes - 1) / 2) / Math.max(1, layer.nodes - 1)) * 1.5;
        const pos = new THREE.Vector3(layer.x, y, 0);
        pts.push(pos);

        // Determine if this node is truly impacted, a table-level false alarm, or untouched
        const isTruePath =
          activeLayer &&
          (sim.targetColIdx === 1 ? n === 0 && lIdx <= 1 : n <= (sim.targetColIdx === 0 ? 1 : 0) || lIdx === 0);
        const isFalseAlarm = activeLayer && !isTruePath && sim.astColumnLineage === 0;
        const col = isTruePath
          ? sim.expandContract
            ? 0x34d399
            : 0xfb7185
          : isFalseAlarm
            ? 0xf59e0b
            : 0x334155;

        const mesh = new THREE.Mesh(
          new THREE.BoxGeometry(0.54, 0.3, 0.36),
          new THREE.MeshStandardMaterial({
            color: col,
            emissive: col,
            emissiveIntensity: isTruePath ? 0.68 : isFalseAlarm ? 0.52 : 0.14,
          })
        );
        mesh.position.copy(pos);
        dynamicGroup.add(mesh);
      }
      layerPositions.push(pts);

      const lLbl = createSubBloomLabelSprite(layer.title, { accent: '#94a3b8', scale: 0.42, maxWidth: 160 });
      lLbl.position.set(layer.x, 1.24, 0);
      dynamicGroup.add(lLbl);
    });

    // Draw AST Column Edges (surgical vs noisy full table fan)
    for (let l = 0; l < Math.min(3, sim.hopDepth - 1); l += 1) {
      const srcPts = layerPositions[l];
      const dstPts = layerPositions[l + 1];
      srcPts.forEach((sp, si) => {
        dstPts.forEach((dp, di) => {
          const isTrueEdge =
            sim.targetColIdx === 1 ? si === 0 && di === 0 && l === 0 : si <= 1 && di <= (sim.targetColIdx === 0 ? 1 : 0);
          const isNoisyEdge = !isTrueEdge && sim.astColumnLineage === 0;
          if (!isTrueEdge && !isNoisyEdge) return;

          const edgeCol = isTrueEdge ? (sim.expandContract ? 0x34d399 : 0xfb7185) : 0xf59e0b;
          const line = new THREE.Line(
            new THREE.BufferGeometry().setFromPoints([
              new THREE.Vector3(sp.x + 0.28, sp.y, 0),
              new THREE.Vector3(dp.x - 0.28, dp.y, 0),
            ]),
            new THREE.LineBasicMaterial({ color: edgeCol, transparent: true, opacity: isTrueEdge ? 0.9 : 0.45 })
          );
          dynamicGroup.add(line);

          if (isTrueEdge) {
            const orb = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), new THREE.MeshBasicMaterial({ color: edgeCol }));
            dynamicGroup.add(orb);
            pulses.push({
              mesh: orb,
              from: new THREE.Vector3(sp.x + 0.28, sp.y, 0),
              to: new THREE.Vector3(dp.x - 0.28, dp.y, 0),
              offset: l * 0.28 + di * 0.17,
            });
          }
        });
      });
    }

    const header = createSubBloomLabelSprite(
      `${sim.targetCol?.label || 'column'} · Precision ${sim.precisionPct}%`,
      {
        subtext: `True Impact ${sim.trueImpacted} · False Alarms ${sim.falseAlarms} · Broken ${sim.brokenConsumers}`,
        accent: sim.migrationSafe ? '#34d399' : '#fb7185',
        scale: 0.86,
        maxWidth: 460,
      }
    );
    header.position.set(0, 1.82, 0);
    dynamicGroup.add(header);

    state = { pulses };
  }

  return {
    group: root,
    sync(sim, stepIndex) {
      rebuild(sim, stepIndex);
    },
    update(elapsed, reducedMotion = false) {
      if (reducedMotion) return;
      root.rotation.y = Math.sin(elapsed * 0.22) * 0.16;
      state.pulses.forEach((p) => {
        const t = (elapsed * 0.85 + p.offset) % 1;
        p.mesh.position.lerpVectors(p.from, p.to, t);
      });
    },
    dispose() {
      disposeObject3D(root);
    },
  };
}
