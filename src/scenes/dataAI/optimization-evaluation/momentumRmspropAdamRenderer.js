/**
 * Bespoke 3D Topic Renderer: Momentum, RMSProp & AdamW
 * (`optimization-evaluation/momentum-rmsprop-adam`)
 *
 * 3D elongated 100:1 anisotropic ravine showing Vanilla SGD zig-zagging violently
 * across steep walls vs. Momentum damping and AdamW gliding straight down the floor
 * with a decoupled weight-decay halo.
 */

import * as THREE from 'three';
import { createSubBloomLabelSprite, disposeObject3D } from '../sharedPrimitives.js';

export function createMomentumAdamRenderer() {
  const root = new THREE.Group();
  let dynamicGroup = null;
  let state = { runner: null, pts: [], wdRing: null };

  function rebuild(sim) {
    if (dynamicGroup) {
      root.remove(dynamicGroup);
      disposeObject3D(dynamicGroup);
    }
    dynamicGroup = new THREE.Group();
    root.add(dynamicGroup);

    // 3D Anisotropic Ravine Contour Ellipses
    const stretchX = sim.ravineOn ? 2.25 : 1.35;
    const stretchZ = sim.ravineOn ? 0.55 : 1.15;
    for (let k = 1; k <= 4; k += 1) {
      const ell = new THREE.Mesh(
        new THREE.TorusGeometry(0.55 * k, 0.015, 8, 40),
        new THREE.MeshBasicMaterial({ color: 0x818cf8, transparent: true, opacity: 0.45 })
      );
      ell.rotation.x = Math.PI / 2;
      ell.scale.set(stretchX / 2.2, stretchZ / 0.55, 1);
      ell.position.y = -0.95 + k * 0.28;
      dynamicGroup.add(ell);
    }

    // Trajectory down the ravine from left (-2.1) to minimum (+1.85)
    const pts = [];
    const segs = 20;
    const amp = sim.ravineOn === 0 ? 0.12 : sim.optimizer === 0 ? 0.95 : sim.optimizer === 1 ? 0.38 : 0.09;
    for (let i = 0; i <= segs; i += 1) {
      const t = i / segs;
      const x = -2.05 + t * 3.95;
      const z = Math.sin(i * 2.4) * amp * (1 - t * 0.65);
      const y = -0.78 + z * z * 1.15 + (1 - t) * 0.42;
      pts.push(new THREE.Vector3(x, y, z));
    }

    const col = sim.optStatus === 'ADAMW OPTIMAL' ? 0x34d399 : sim.optimizer === 0 && sim.ravineOn ? 0xfb7185 : 0x38bdf8;
    const tube = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 54, 0.045, 8, false),
      new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.65 })
    );
    dynamicGroup.add(tube);

    const runner = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 14, 14),
      new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xf59e0b, emissiveIntensity: 0.85 })
    );
    runner.position.copy(pts[0]);
    dynamicGroup.add(runner);

    // Goal crystal + AdamW decoupled weight-decay ring
    const goal = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.18, 0),
      new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x059669, emissiveIntensity: 0.72 })
    );
    goal.position.set(1.9, -0.76, 0);
    dynamicGroup.add(goal);

    const wdRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.42, 0.03, 10, 32),
      new THREE.MeshStandardMaterial({
        color: sim.optimizer === 3 ? 0x34d399 : 0x64748b,
        emissive: sim.optimizer === 3 ? 0x10b981 : 0x1e293b,
        emissiveIntensity: sim.optimizer === 3 ? 0.68 : 0.1,
      })
    );
    wdRing.position.set(1.9, -0.76, 0);
    dynamicGroup.add(wdRing);

    const header = createSubBloomLabelSprite(`${sim.optimizerName} · ${sim.optStatus}`, {
      subtext: `${sim.stepsToConv} Steps · Zig-Zag ${sim.zigzagRatio} · Gen Gap ${sim.genGap}`,
      accent: sim.optStatus === 'ADAMW OPTIMAL' ? '#34d399' : '#a78bfa',
      scale: 0.84,
      maxWidth: 460,
    });
    header.position.set(0, 1.82, 0);
    dynamicGroup.add(header);

    state = { runner, pts, wdRing };
  }

  return {
    group: root,
    sync(sim) {
      rebuild(sim);
    },
    update(elapsed, reducedMotion = false) {
      if (reducedMotion) return;
      root.rotation.y = Math.sin(elapsed * 0.2) * 0.22;
      if (state.wdRing) state.wdRing.rotation.z = elapsed * 0.85;
      if (state.runner && state.pts.length > 1) {
        const t = (elapsed * 0.44) % 1;
        const idx = t * (state.pts.length - 1);
        const i0 = Math.floor(idx);
        const i1 = Math.min(state.pts.length - 1, i0 + 1);
        state.runner.position.lerpVectors(state.pts[i0], state.pts[i1], idx - i0);
      }
    },
    dispose() {
      disposeObject3D(root);
    },
  };
}
