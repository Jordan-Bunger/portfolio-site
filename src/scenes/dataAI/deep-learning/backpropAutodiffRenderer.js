/**
 * Bespoke 3D Topic Renderer: Autodiff & Reverse-Mode Backprop
 * (`deep-learning/backprop-autodiff`)
 *
 * 3D computational DAG showing forward cyan activations vs reverse-mode VJP gradient
 * pulses, glowing Activation Checkpoint boundary gates (O(√L) kept vs freed), and
 * a live 24 GB GPU VRAM meter column.
 */

import * as THREE from 'three';
import { createSubBloomLabelSprite, disposeObject3D } from '../sharedPrimitives.js';

export function createBackpropAutodiffRenderer() {
  const root = new THREE.Group();
  let dynamicGroup = null;
  let state = { vjpPulses: [] };

  function rebuild(sim) {
    if (dynamicGroup) {
      root.remove(dynamicGroup);
      disposeObject3D(dynamicGroup);
    }
    dynamicGroup = new THREE.Group();
    root.add(dynamicGroup);

    const vjpPulses = [];
    const nodes = 7;
    const pts = [];

    for (let i = 0; i < nodes; i += 1) {
      const x = -2.35 + i * 0.62;
      const y = Math.sin(i * 0.9) * 0.35;
      const pos = new THREE.Vector3(x, y, 0);
      pts.push(pos);

      const isCkpt = sim.checkpointOn === 1 && i % 3 === 0;
      const discarded = sim.checkpointOn === 1 && i % 3 !== 0;
      const col = sim.adMode === 0 ? 0xfb7185 : isCkpt ? 0x34d399 : discarded ? 0x64748b : 0x38bdf8;

      const node = new THREE.Mesh(
        isCkpt ? new THREE.OctahedronGeometry(0.19, 0) : new THREE.BoxGeometry(0.24, 0.24, 0.24),
        new THREE.MeshStandardMaterial({
          color: col,
          emissive: col,
          emissiveIntensity: discarded ? 0.15 : 0.6,
          transparent: discarded,
          opacity: discarded ? 0.35 : 1,
        })
      );
      node.position.copy(pos);
      dynamicGroup.add(node);

      if (i > 0) {
        const edge = new THREE.Line(
          new THREE.BufferGeometry().setFromPoints([pts[i - 1], pos]),
          new THREE.LineBasicMaterial({ color: 0xc084fc, transparent: true, opacity: 0.7 })
        );
        dynamicGroup.add(edge);
      }
    }

    // Reverse VJP gradient pulses flowing right -> left (or slow forward tangents if adMode=0)
    const dirCol = sim.adMode === 1 ? 0xc084fc : 0xfb7185;
    for (let k = 0; k < 4; k += 1) {
      const p = new THREE.Mesh(
        new THREE.SphereGeometry(0.075, 10, 10),
        new THREE.MeshBasicMaterial({ color: dirCol })
      );
      dynamicGroup.add(p);
      vjpPulses.push({ mesh: p, offset: k * 0.25, reverse: sim.adMode === 1, pts });
    }

    // Right: 24 GB VRAM Meter Column
    const capH = 1.65;
    const fillRatio = Math.min(1.4, sim.actVramGb / sim.vramCapGb);
    const fillH = Math.max(0.18, fillRatio * capH);
    const vramCol = sim.oomRisk ? 0xfb7185 : 0x34d399;

    const frame = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(0.56, capH, 0.56)),
      new THREE.LineBasicMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.65 })
    );
    frame.position.set(2.15, -0.95 + capH / 2, 0);
    dynamicGroup.add(frame);

    const fill = new THREE.Mesh(
      new THREE.BoxGeometry(0.48, fillH, 0.48),
      new THREE.MeshStandardMaterial({ color: vramCol, emissive: vramCol, emissiveIntensity: 0.55 })
    );
    fill.position.set(2.15, -0.95 + fillH / 2, 0);
    dynamicGroup.add(fill);

    const vLbl = createSubBloomLabelSprite(`${sim.actVramGb}/24 GB`, {
      accent: sim.oomRisk ? '#fb7185' : '#34d399',
      scale: 0.4,
      maxWidth: 150,
    });
    vLbl.position.set(2.15, -1.28, 0);
    dynamicGroup.add(vLbl);

    const header = createSubBloomLabelSprite(`${sim.adModeName} · ${sim.statusLabel}`, {
      subtext: `Passes ${sim.gradPasses} · VRAM ${sim.actVramGb} GB · Compute ${sim.computeMultX}×`,
      accent: sim.oomRisk || sim.adMode === 0 ? '#fb7185' : '#c084fc',
      scale: 0.84,
      maxWidth: 460,
    });
    header.position.set(0, 1.82, 0);
    dynamicGroup.add(header);

    state = { vjpPulses };
  }

  return {
    group: root,
    sync(sim) {
      rebuild(sim);
    },
    update(elapsed, reducedMotion = false) {
      if (reducedMotion) return;
      root.rotation.y = Math.sin(elapsed * 0.2) * 0.18;
      state.vjpPulses.forEach((p) => {
        const rawT = (elapsed * 0.55 + p.offset) % 1;
        const u = p.reverse ? 1 - rawT : rawT;
        const idx = u * (p.pts.length - 1);
        const i0 = Math.floor(idx);
        const i1 = Math.min(p.pts.length - 1, i0 + 1);
        p.mesh.position.lerpVectors(p.pts[i0], p.pts[i1], idx - i0);
        p.mesh.position.z = 0.24;
      });
    },
    dispose() {
      disposeObject3D(root);
    },
  };
}
