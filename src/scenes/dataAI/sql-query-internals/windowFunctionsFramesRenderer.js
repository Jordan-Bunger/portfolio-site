/**
 * Bespoke 3D Topic Renderer: Window Functions & Frames
 * (`sql-query-internals/window-functions-frames`)
 *
 * Partitioned 3D row lanes + translucent Sliding Frame Glass Box that visibly widens
 * across tied peer timestamps in RANGE mode + rising aggregate crystal bars!
 */

import * as THREE from 'three';
import { createSubBloomLabelSprite, disposeObject3D } from '../sharedPrimitives.js';

const PART_COLORS = [0x22d3ee, 0xa78bfa, 0x34d399];

export function createWindowFunctionsRenderer() {
  const root = new THREE.Group();
  let dynamicGroup = null;
  let state = { frameBoxes: [], aggBars: [], phase: 'frame' };

  function rebuild(sim, stepIndex = 0) {
    if (dynamicGroup) {
      root.remove(dynamicGroup);
      disposeObject3D(dynamicGroup);
    }
    dynamicGroup = new THREE.Group();
    root.add(dynamicGroup);

    const step = sim?.steps?.[stepIndex] || sim?.steps?.[0] || { visualPhase: 'frame' };
    const phase = step.visualPhase || 'frame';
    const parts = sim.partitions || [];
    const frameBoxes = [];
    const aggBars = [];

    parts.forEach((part, pIdx) => {
      const z = (pIdx - (parts.length - 1) / 2) * 1.45;
      const pCol = PART_COLORS[pIdx % PART_COLORS.length];

      // Partition lane rail
      const laneW = Math.max(3.0, part.rows.length * 0.78);
      const rail = new THREE.Mesh(
        new THREE.BoxGeometry(laneW, 0.08, 0.56),
        new THREE.MeshStandardMaterial({
          color: 0x0f172a,
          emissive: pCol,
          emissiveIntensity: phase === 'partition' ? 0.35 : 0.12,
          roughness: 0.4,
        })
      );
      rail.position.set(0, -0.78, z);
      dynamicGroup.add(rail);

      const pLbl = createSubBloomLabelSprite(`PARTITION ${part.name}`, {
        accent: `#${pCol.toString(16).padStart(6, '0')}`,
        scale: 0.58,
        maxWidth: 220,
      });
      pLbl.position.set(-laneW * 0.5 - 0.75, -0.45, z);
      dynamicGroup.add(pLbl);

      const focusIdx = Math.min(2, part.rows.length - 1);
      const focusRow = part.rows[focusIdx];
      const inFrame = new Set(focusRow?.frameIndices || []);

      part.rows.forEach((row, rIdx) => {
        const x = (rIdx - (part.rows.length - 1) / 2) * 0.76;
        const isCurrent = rIdx === focusIdx;
        const isMember = inFrame.has(rIdx);
        const h = 0.24 + (row.amt / 40) * 0.72;

        // Input row prism
        const rowMesh = new THREE.Mesh(
          new THREE.BoxGeometry(0.34, h, 0.32),
          new THREE.MeshStandardMaterial({
            color: isCurrent ? 0xfbbf24 : isMember ? pCol : 0x475569,
            emissive: isCurrent ? 0xf59e0b : isMember ? pCol : 0x1e293b,
            emissiveIntensity: isCurrent ? 0.85 : isMember ? 0.45 : 0.12,
            roughness: 0.28,
          })
        );
        rowMesh.position.set(x, -0.74 + h * 0.5, z);
        dynamicGroup.add(rowMesh);

        // Output window aggregate bar floating above row when in eval/emit phase
        if (phase === 'eval' || phase === 'emit' || phase === 'frame') {
          const aggH = Math.max(0.16, Math.min(1.15, (Number(row.val) / 85) * 1.05));
          const aggMesh = new THREE.Mesh(
            new THREE.CylinderGeometry(0.085, 0.11, aggH, 12),
            new THREE.MeshStandardMaterial({
              color: row.peerExpanded ? 0xfb7185 : 0x34d399,
              emissive: row.peerExpanded ? 0xf43f5e : 0x10b981,
              emissiveIntensity: isCurrent ? 0.85 : 0.35,
              transparent: true,
              opacity: 0.88,
            })
          );
          aggMesh.position.set(x, 0.28 + aggH * 0.5, z);
          dynamicGroup.add(aggMesh);
          aggBars.push(aggMesh);
        }
      });

      // Translucent Sliding Frame Glass Box around the active row's frame indices
      if (focusRow && focusRow.frameIndices.length > 0 && (phase === 'frame' || phase === 'eval' || phase === 'emit')) {
        const minIdx = Math.min(...focusRow.frameIndices);
        const maxIdx = Math.max(...focusRow.frameIndices);
        const x0 = (minIdx - (part.rows.length - 1) / 2) * 0.76;
        const x1 = (maxIdx - (part.rows.length - 1) / 2) * 0.76;
        const boxW = Math.max(0.56, x1 - x0 + 0.56);
        const boxGeo = new THREE.BoxGeometry(boxW, 1.38, 0.58);
        const boxColor = focusRow.peerExpanded ? 0xfb7185 : 0x38bdf8;
        const glass = new THREE.Mesh(
          boxGeo,
          new THREE.MeshPhysicalMaterial({
            color: boxColor,
            emissive: boxColor,
            emissiveIntensity: 0.24,
            transparent: true,
            opacity: 0.22,
            depthWrite: false,
          })
        );
        const wire = new THREE.LineSegments(
          new THREE.EdgesGeometry(boxGeo),
          new THREE.LineBasicMaterial({ color: boxColor, transparent: true, opacity: 0.92 })
        );
        const frameGroup = new THREE.Group();
        frameGroup.add(glass, wire);
        frameGroup.position.set((x0 + x1) * 0.5, -0.1, z);
        dynamicGroup.add(frameGroup);
        frameBoxes.push(frameGroup);
      }
    });

    const header = createSubBloomLabelSprite(
      `${sim.aggName}() OVER (${sim.frameModeName} ${sim.preceding} PRE..${sim.following} FOL)`,
      {
        subtext: sim.peerExpansions > 0 ? `⚠ ${sim.peerExpansions} Peer Tie Expansion(s)` : `Max Frame ${sim.maxFrameSize} · 1:1 Rows`,
        accent: sim.peerExpansions > 0 ? '#fb7185' : '#22d3ee',
        scale: 0.9,
        maxWidth: 420,
      }
    );
    header.position.set(0, 1.62, 0);
    dynamicGroup.add(header);

    state = { frameBoxes, aggBars, phase };
  }

  return {
    group: root,
    sync(sim, stepIndex) {
      rebuild(sim, stepIndex);
    },
    update(elapsed, reducedMotion = false) {
      if (reducedMotion) return;
      root.rotation.y = Math.sin(elapsed * 0.25) * 0.14;
      state.frameBoxes.forEach((box, idx) => {
        box.position.y = -0.1 + Math.sin(elapsed * 2.4 + idx) * 0.04;
      });
    },
    dispose() {
      disposeObject3D(root);
    },
  };
}
