/**
 * Bespoke 3D Topic Renderer: Residual Connections & Skip Highways
 * (`deep-learning/residual-skip-highways`)
 *
 * 3D deep block chain with a glowing golden Identity Gradient Superhighway arching
 * seamlessly across all blocks (carrying backward "+ I" packets right->left) vs. a
 * fading crimson plain stack under deep degradation.
 */

import * as THREE from 'three';
import { createSubBloomLabelSprite, disposeObject3D } from '../sharedPrimitives.js';

export function createResidualHighwaysRenderer() {
  const root = new THREE.Group();
  let dynamicGroup = null;
  let state = { pulses: [] };

  function rebuild(sim) {
    if (dynamicGroup) {
      root.remove(dynamicGroup);
      disposeObject3D(dynamicGroup);
    }
    dynamicGroup = new THREE.Group();
    root.add(dynamicGroup);

    const pulses = [];
    const blocks = 6;
    const hwPts = [];

    for (let i = 0; i < blocks; i += 1) {
      const x = -2.25 + i * 0.9;
      const frac = i / (blocks - 1);
      // In plain stack, early blocks fade to dark as backward gradient vanishes!
      const alive = sim.skipMode >= 1 || frac > 0.55;
      const bCol = sim.degraded ? (alive ? 0xfb7185 : 0x334155) : sim.skipMode === 2 ? 0xc084fc : 0x38bdf8;

      const blk = new THREE.Mesh(
        new THREE.BoxGeometry(0.46, 0.52, 0.52),
        new THREE.MeshStandardMaterial({
          color: bCol,
          emissive: bCol,
          emissiveIntensity: alive ? 0.52 : 0.08,
        })
      );
      blk.position.set(x, -0.35, 0);
      dynamicGroup.add(blk);

      hwPts.push(new THREE.Vector3(x, 0.55, 0));

      // Skip arch connecting block i -> i+1
      if (sim.skipMode >= 1 && i < blocks - 1) {
        const nextX = x + 0.9;
        const arch = new THREE.Mesh(
          new THREE.TubeGeometry(
            new THREE.QuadraticBezierCurve3(
              new THREE.Vector3(x, -0.05, 0),
              new THREE.Vector3((x + nextX) / 2, 0.82, 0),
              new THREE.Vector3(nextX, -0.05, 0)
            ),
            16,
            0.032,
            8,
            false
          ),
          new THREE.MeshStandardMaterial({
            color: sim.resScaleOn ? 0xfbbf24 : 0x38bdf8,
            emissive: sim.resScaleOn ? 0xd97706 : 0x0284c7,
            emissiveIntensity: 0.65,
          })
        );
        dynamicGroup.add(arch);
      }
    }

    // Golden Identity Superhighway Spine + Backward Gradient Pulses
    if (sim.skipMode >= 1) {
      const spine = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(hwPts), 36, 0.05, 8, false),
        new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x10b981, emissiveIntensity: 0.72 })
      );
      dynamicGroup.add(spine);

      for (let k = 0; k < 4; k += 1) {
        const p = new THREE.Mesh(
          new THREE.SphereGeometry(0.085, 10, 10),
          new THREE.MeshBasicMaterial({ color: 0xfbbf24 })
        );
        dynamicGroup.add(p);
        pulses.push({ mesh: p, offset: k * 0.25, pts: hwPts });
      }
    }

    const sLbl = createSubBloomLabelSprite(
      sim.skipMode >= 1 ? 'Backward Identity Highway (I + ∂F/∂x)' : '⚠ Plain Stack: Early Gradients Vanish!',
      { accent: sim.skipMode >= 1 ? '#fbbf24' : '#fb7185', scale: 0.42, maxWidth: 310 }
    );
    sLbl.position.set(0, -1.25, 0);
    dynamicGroup.add(sLbl);

    const header = createSubBloomLabelSprite(`${sim.skipModeName} · ${sim.statusLabel}`, {
      subtext: `Depth ${sim.depth} · Layer-1 Grad ${sim.earlyGrad} · Drift ${sim.varDriftX}×`,
      accent: sim.degraded ? '#fb7185' : '#34d399',
      scale: 0.84,
      maxWidth: 460,
    });
    header.position.set(0, 1.82, 0);
    dynamicGroup.add(header);

    state = { pulses };
  }

  return {
    group: root,
    sync(sim) {
      rebuild(sim);
    },
    update(elapsed, reducedMotion = false) {
      if (reducedMotion) return;
      root.rotation.y = Math.sin(elapsed * 0.2) * 0.18;
      state.pulses.forEach((p) => {
        const u = 1 - ((elapsed * 0.62 + p.offset) % 1); // backward right -> left!
        const idx = u * (p.pts.length - 1);
        const i0 = Math.floor(idx);
        const i1 = Math.min(p.pts.length - 1, i0 + 1);
        p.mesh.position.lerpVectors(p.pts[i0], p.pts[i1], idx - i0);
      });
    },
    dispose() {
      disposeObject3D(root);
    },
  };
}
