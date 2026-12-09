/**
 * Bespoke 3D Topic Renderer: Bias–Variance & L1/L2 Regularization
 * (`classical-ml/bias-variance-regularization`)
 *
 * Left: Iconic 3D L1 Lasso Octahedron (diamond with axis-sparse vertices) vs L2 Ridge
 * Sphere intersecting concentric elliptical loss rings.
 * Right: Live Bias² / Variance / Total Test MSE decomposition pillars.
 */

import * as THREE from 'three';
import { createSubBloomLabelSprite, disposeObject3D } from '../sharedPrimitives.js';

export function createBiasVarianceRenderer() {
  const root = new THREE.Group();
  let dynamicGroup = null;
  let state = { normBall: null, contactOrb: null };

  function rebuild(sim) {
    if (dynamicGroup) {
      root.remove(dynamicGroup);
      disposeObject3D(dynamicGroup);
    }
    dynamicGroup = new THREE.Group();
    root.add(dynamicGroup);

    // Left: Constraint Norm Ball (L1 Octahedron vs L2 Sphere vs Unbounded Wireframe)
    const ballPos = new THREE.Vector3(-1.35, -0.05, 0);
    const radius = Math.max(0.45, 1.08 - sim.effLambda * 0.055);
    let normGeo;
    let ballCol;
    if (sim.regType === 2) {
      normGeo = new THREE.OctahedronGeometry(radius, 0);
      ballCol = 0x34d399;
    } else if (sim.regType === 1) {
      normGeo = new THREE.SphereGeometry(radius, 22, 18);
      ballCol = 0x38bdf8;
    } else {
      normGeo = new THREE.IcosahedronGeometry(1.1, 1);
      ballCol = 0xfb7185;
    }

    const normBall = new THREE.Mesh(
      normGeo,
      new THREE.MeshStandardMaterial({
        color: ballCol,
        emissive: ballCol,
        emissiveIntensity: 0.35,
        transparent: true,
        opacity: sim.regType === 0 ? 0.16 : 0.45,
        wireframe: sim.regType === 0,
      })
    );
    normBall.position.copy(ballPos);
    dynamicGroup.add(normBall);

    // Coordinate axes through the constraint ball
    const axisMat = new THREE.LineBasicMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.55 });
    for (const dir of [
      [new THREE.Vector3(-1.2, 0, 0), new THREE.Vector3(1.2, 0, 0)],
      [new THREE.Vector3(0, -1.2, 0), new THREE.Vector3(0, 1.2, 0)],
    ]) {
      const l = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([
          dir[0].clone().add(ballPos),
          dir[1].clone().add(ballPos),
        ]),
        axisMat
      );
      dynamicGroup.add(l);
    }

    // Elliptical Loss Contours kissing either the L1 axis corner (exact 0!) or smooth L2 arc
    for (let r = 1; r <= 3; r += 1) {
      const ell = new THREE.Mesh(
        new THREE.TorusGeometry(0.28 * r, 0.015, 8, 32),
        new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.72 - r * 0.14 })
      );
      ell.scale.set(1.35, 0.72, 1);
      ell.position.set(ballPos.x + 0.65, ballPos.y + 0.75, 0.15);
      dynamicGroup.add(ell);
    }

    // Contact point orb: sits RIGHT on Y-axis (w_1 = 0) for L1 Lasso!
    const contactOrb = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 14, 14),
      new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xf59e0b, emissiveIntensity: 0.85 })
    );
    if (sim.regType === 2 && sim.effLambda > 0) {
      contactOrb.position.set(ballPos.x, ballPos.y + radius, 0.12); // exact axis corner w_x = 0!
    } else {
      contactOrb.position.set(ballPos.x + radius * 0.62, ballPos.y + radius * 0.72, 0.12);
    }
    dynamicGroup.add(contactOrb);

    const gLbl = createSubBloomLabelSprite(
      sim.regType === 2 ? `L1 Diamond (${sim.sparsityPct}% Zeros)` : sim.regType === 1 ? 'L2 Ridge Sphere' : 'Unconstrained OLS',
      { accent: `#${ballCol.toString(16).padStart(6, '0')}`, scale: 0.44, maxWidth: 230 }
    );
    gLbl.position.set(-1.35, -1.35, 0);
    dynamicGroup.add(gLbl);

    // Right: Bias², Variance, Total MSE Pillars
    const specs = [
      { label: 'Bias²', val: sim.biasSq, x: 0.7, col: 0xfbbf24 },
      { label: 'Variance', val: sim.variance, x: 1.45, col: 0xfb7185 },
      { label: 'Test MSE', val: sim.totalMse, x: 2.2, col: sim.totalMse <= 0.24 ? 0x34d399 : 0x818cf8 },
    ];
    for (const s of specs) {
      const h = Math.max(0.16, Math.min(2.0, s.val * 2.8));
      const bar = new THREE.Mesh(
        new THREE.BoxGeometry(0.45, h, 0.45),
        new THREE.MeshStandardMaterial({ color: s.col, emissive: s.col, emissiveIntensity: 0.48 })
      );
      bar.position.set(s.x, -0.95 + h / 2, 0);
      dynamicGroup.add(bar);

      const bl = createSubBloomLabelSprite(`${s.label} ${s.val}`, {
        accent: `#${s.col.toString(16).padStart(6, '0')}`,
        scale: 0.36,
        maxWidth: 140,
      });
      bl.position.set(s.x, -0.95 + h + 0.24, 0);
      dynamicGroup.add(bl);
    }

    const header = createSubBloomLabelSprite(`${sim.regName} · ${sim.fitStatus}`, {
      subtext: `Bias² ${sim.biasSq} + Var ${sim.variance} + σ² 0.04 = MSE ${sim.totalMse}`,
      accent: sim.totalMse <= 0.24 ? '#34d399' : '#fb7185',
      scale: 0.84,
      maxWidth: 460,
    });
    header.position.set(0, 1.78, 0);
    dynamicGroup.add(header);

    state = { normBall, contactOrb };
  }

  return {
    group: root,
    sync(sim) {
      rebuild(sim);
    },
    update(elapsed, reducedMotion = false) {
      if (reducedMotion) return;
      root.rotation.y = Math.sin(elapsed * 0.2) * 0.18;
      if (state.normBall) state.normBall.rotation.y = elapsed * 0.35;
      if (state.contactOrb) {
        const s = 1 + Math.sin(elapsed * 3.2) * 0.14;
        state.contactOrb.scale.setScalar(s);
      }
    },
    dispose() {
      disposeObject3D(root);
    },
  };
}
