/**
 * Bespoke 3D Topic Renderer: Gradient Descent & LR Schedules
 * (`optimization-evaluation/gradient-descent-schedules`)
 *
 * 3D wireframe parabolic loss bowl with an animated trajectory ribbon that spirals
 * cleanly to the emerald floor under Cosine Annealing or explodes upward in crimson
 * when η exceeds 2/L.
 */

import * as THREE from 'three';
import { createSubBloomLabelSprite, disposeObject3D } from '../sharedPrimitives.js';

export function createGradientSchedulesRenderer() {
  const root = new THREE.Group();
  let dynamicGroup = null;
  let state = { ball: null, pathPts: [] };

  function rebuild(sim) {
    if (dynamicGroup) {
      root.remove(dynamicGroup);
      disposeObject3D(dynamicGroup);
    }
    dynamicGroup = new THREE.Group();
    root.add(dynamicGroup);

    // 3D Parabolic Loss Bowl (wireframe rings)
    for (let r = 1; r <= 5; r += 1) {
      const rad = r * 0.42;
      const y = -1.05 + rad * rad * 0.46;
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(rad, 0.014, 8, 36),
        new THREE.MeshBasicMaterial({ color: 0xa78bfa, transparent: true, opacity: 0.42 })
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = y;
      dynamicGroup.add(ring);
    }

    // Trajectory path: converges smoothly or diverges wildly!
    const pathPts = [];
    const steps = 16;
    for (let i = 0; i <= steps; i += 1) {
      const t = i / steps;
      let r;
      if (sim.diverged) {
        r = 0.55 + Math.pow(t, 1.5) * 1.65;
      } else {
        const decay = sim.scheduleType === 2 ? Math.pow(1 - t, 1.6) : sim.scheduleType === 1 ? Math.pow(1 - t, 1.2) : 1 - t * 0.72;
        r = Math.max(0.06, 1.95 * decay);
      }
      const ang = sim.diverged ? i * Math.PI * 0.95 : i * 0.65;
      const x = Math.cos(ang) * r;
      const z = Math.sin(ang) * r * 0.78;
      const y = -1.02 + r * r * 0.46 + (sim.diverged ? t * 0.55 : 0);
      pathPts.push(new THREE.Vector3(x, y, z));
    }

    const pathCol = sim.diverged ? 0xfb7185 : sim.statusLabel === 'COSINE OPTIMAL' ? 0x34d399 : 0x38bdf8;
    const tube = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pathPts), 48, 0.042, 8, false),
      new THREE.MeshStandardMaterial({ color: pathCol, emissive: pathCol, emissiveIntensity: 0.65 })
    );
    dynamicGroup.add(tube);

    // Moving gradient ball
    const ball = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 14, 14),
      new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xf59e0b, emissiveIntensity: 0.85 })
    );
    ball.position.copy(pathPts[0]);
    dynamicGroup.add(ball);

    // Minimum target beacon at bowl floor
    const minStar = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.16, 0),
      new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x10b981, emissiveIntensity: 0.75 })
    );
    minStar.position.set(0, -1.0, 0);
    dynamicGroup.add(minStar);

    const header = createSubBloomLabelSprite(`${sim.scheduleName} · ${sim.statusLabel}`, {
      subtext: `η=${sim.lr.toFixed(2)} (Limit <= ${sim.stabilityLimit}) · Loss ${sim.diverged ? 'NaN!' : sim.finalLoss}`,
      accent: sim.diverged ? '#fb7185' : '#a78bfa',
      scale: 0.84,
      maxWidth: 460,
    });
    header.position.set(0, 1.82, 0);
    dynamicGroup.add(header);

    state = { ball, pathPts };
  }

  return {
    group: root,
    sync(sim) {
      rebuild(sim);
    },
    update(elapsed, reducedMotion = false) {
      if (reducedMotion) return;
      root.rotation.y = Math.sin(elapsed * 0.22) * 0.22;
      if (state.ball && state.pathPts.length > 1) {
        const t = (elapsed * 0.38) % 1;
        const idx = t * (state.pathPts.length - 1);
        const i0 = Math.floor(idx);
        const i1 = Math.min(state.pathPts.length - 1, i0 + 1);
        state.ball.position.lerpVectors(state.pathPts[i0], state.pathPts[i1], idx - i0);
      }
    },
    dispose() {
      disposeObject3D(root);
    },
  };
}
