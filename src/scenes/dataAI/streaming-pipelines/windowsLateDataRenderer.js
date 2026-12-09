/**
 * Bespoke 3D Topic Renderer: Windows & Late Data Handling
 * (`streaming-pipelines/windows-late-data`)
 *
 * Morphing 3D Temporal Window Buckets (disjoint Tumbling, staggered overlapping
 * Sliding, variable-width Session domes) with a translucent violet Allowed
 * Lateness Grace Halo and a branching amber Side-Output Dead-Letter Lane.
 */

import * as THREE from 'three';
import { createSubBloomLabelSprite, disposeObject3D } from '../sharedPrimitives.js';

export function createWindowsLateDataRenderer() {
  const root = new THREE.Group();
  let dynamicGroup = null;
  let state = { lateOrb: null };

  function rebuild(sim, stepIndex = 0) {
    if (dynamicGroup) {
      root.remove(dynamicGroup);
      disposeObject3D(dynamicGroup);
    }
    dynamicGroup = new THREE.Group();
    root.add(dynamicGroup);

    const wCount = sim.activeWindows || 4;

    if (sim.windowType === 0) {
      // Tumbling: 4 disjoint equal blocks
      for (let i = 0; i < wCount; i += 1) {
        const x = (i - (wCount - 1) / 2) * 1.18;
        const box = new THREE.Mesh(
          new THREE.BoxGeometry(0.95, 0.72, 0.54),
          new THREE.MeshStandardMaterial({
            color: 0x38bdf8,
            emissive: 0x0ea5e9,
            emissiveIntensity: 0.42,
            transparent: true,
            opacity: 0.78,
          })
        );
        box.position.set(x, 0.05, 0);
        dynamicGroup.add(box);
      }
    } else if (sim.windowType === 1) {
      // Sliding: staggered overlapping layered panes along Z
      for (let i = 0; i < wCount; i += 1) {
        const x = (i - (wCount - 1) / 2) * 0.65;
        const z = ((i % 3) - 1) * 0.46;
        const pane = new THREE.Mesh(
          new THREE.BoxGeometry(1.35, 0.58, 0.34),
          new THREE.MeshStandardMaterial({
            color: 0xa78bfa,
            emissive: 0x8b5cf6,
            emissiveIntensity: 0.45,
            transparent: true,
            opacity: 0.72,
          })
        );
        pane.position.set(x, 0.1 + (i % 3) * 0.16, z);
        dynamicGroup.add(pane);
      }
    } else {
      // Session: 3 variable-width organic session domes separated by inactivity gaps
      const widths = [1.35, 0.72, 1.65];
      const xs = [-1.65, 0.0, 1.55];
      widths.forEach((w, i) => {
        const dome = new THREE.Mesh(
          new THREE.CylinderGeometry(w * 0.45, w * 0.5, 0.68, 16),
          new THREE.MeshStandardMaterial({
            color: 0x10b981,
            emissive: 0x059669,
            emissiveIntensity: 0.48,
            transparent: true,
            opacity: 0.82,
          })
        );
        dome.position.set(xs[i], 0.05, 0);
        dynamicGroup.add(dome);
      });
    }

    // Translucent Violet Allowed Lateness Grace Halo extending right of active windows
    if (sim.allowedLatenessSec > 0) {
      const graceW = 0.5 + (sim.allowedLatenessSec / 30) * 1.45;
      const gGeo = new THREE.BoxGeometry(graceW, 0.96, 1.2);
      const grace = new THREE.Mesh(
        gGeo,
        new THREE.MeshPhysicalMaterial({
          color: 0xa78bfa,
          emissive: 0x8b5cf6,
          emissiveIntensity: 0.25,
          transparent: true,
          opacity: 0.2,
          depthWrite: false,
        })
      );
      const wire = new THREE.LineSegments(
        new THREE.EdgesGeometry(gGeo),
        new THREE.LineBasicMaterial({ color: 0xa78bfa, transparent: true, opacity: 0.88 })
      );
      const gGroup = new THREE.Group();
      gGroup.add(grace, wire);
      gGroup.position.set(2.2 + graceW * 0.25, 0.08, 0);
      dynamicGroup.add(gGroup);
    }

    // Branching Side-Output Lane underneath
    const sideCol = sim.lateHandling === 1 ? 0xfbbf24 : 0x475569;
    const sideBox = new THREE.Mesh(
      new THREE.BoxGeometry(2.2, 0.24, 0.52),
      new THREE.MeshStandardMaterial({
        color: sideCol,
        emissive: sideCol,
        emissiveIntensity: sim.routedToSideOutput > 0 ? 0.72 : 0.16,
      })
    );
    sideBox.position.set(0.8, -1.05, 0.35);
    dynamicGroup.add(sideBox);

    const sLbl = createSubBloomLabelSprite(
      sim.lateHandling === 1 ? 'Side-Output Late Lane' : 'Side-Output OFF (Drops!)',
      { accent: sim.lateHandling === 1 ? '#fbbf24' : '#fb7185', scale: 0.46, maxWidth: 230 }
    );
    sLbl.position.set(0.8, -1.44, 0.35);
    dynamicGroup.add(sLbl);

    // Animated Late-Arriving Orb
    const lateOrbCol = sim.silentlyLost > 0 ? 0xfb7185 : sim.withinGrace ? 0x34d399 : 0xfbbf24;
    const lateOrb = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 14, 14),
      new THREE.MeshStandardMaterial({
        color: lateOrbCol,
        emissive: lateOrbCol,
        emissiveIntensity: 0.85,
      })
    );
    lateOrb.position.set(sim.withinGrace ? 1.5 : 0.8, sim.withinGrace ? 0.65 : -0.78, 0.35);
    dynamicGroup.add(lateOrb);

    const header = createSubBloomLabelSprite(
      `${sim.windowTypeName} · Complete ${sim.completenessPct}%`,
      {
        subtext: `State ${sim.stateStoreMb} MB · Grace ${sim.allowedLatenessSec}s · Lost ${sim.silentlyLost}%`,
        accent: sim.silentlyLost > 0 || sim.stateStoreMb > 600 ? '#fb7185' : '#34d399',
        scale: 0.86,
        maxWidth: 460,
      }
    );
    header.position.set(0, 1.82, 0);
    dynamicGroup.add(header);

    state = { lateOrb };
  }

  return {
    group: root,
    sync(sim, stepIndex) {
      rebuild(sim, stepIndex);
    },
    update(elapsed, reducedMotion = false) {
      if (reducedMotion) return;
      root.rotation.y = Math.sin(elapsed * 0.22) * 0.16;
      if (state.lateOrb) {
        state.lateOrb.scale.setScalar(1 + Math.sin(elapsed * 3.5) * 0.12);
      }
    },
    dispose() {
      disposeObject3D(root);
    },
  };
}
