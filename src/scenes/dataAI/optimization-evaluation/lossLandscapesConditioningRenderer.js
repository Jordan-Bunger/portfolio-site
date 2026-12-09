/**
 * Bespoke 3D Topic Renderer: Loss Landscapes & Conditioning
 * (`optimization-evaluation/loss-landscapes-conditioning`)
 *
 * Sculpted 3D twin-basin terrain contrasting a narrow crimson Sharp Minimum canyon
 * against a wide emerald Flat Minimum bowl, with a live iterate orb shielded by a
 * gold clip_grad_norm_(1.0) containment ring.
 */

import * as THREE from 'three';
import { createSubBloomLabelSprite, disposeObject3D } from '../sharedPrimitives.js';

export function createLossLandscapesRenderer() {
  const root = new THREE.Group();
  let dynamicGroup = null;
  let state = { orb: null, clipRing: null };

  function rebuild(sim) {
    if (dynamicGroup) {
      root.remove(dynamicGroup);
      disposeObject3D(dynamicGroup);
    }
    dynamicGroup = new THREE.Group();
    root.add(dynamicGroup);

    // Sculpted 1D/3D Twin-Basin Ribbon: Left = Sharp Minimum Canyon, Right = Wide Flat Minimum Bowl
    const ribbonPts = [];
    for (let i = 0; i <= 40; i += 1) {
      const u = (i / 40) * 2 - 1; // -1..1
      const x = u * 2.45;
      // Sharp canyon around x = -1.25; saddle ridge around x = 0; wide flat bowl around x = +1.2
      const sharp = -1.35 * Math.exp(-Math.pow((x + 1.25) / 0.28, 2));
      const flat = -1.22 * Math.exp(-Math.pow((x - 1.15) / 0.92, 4));
      const cliff = sim.steepCliff && x < -1.8 ? (Math.abs(x + 1.8) * 1.4) : 0;
      const y = 0.45 + sharp + flat + cliff;
      ribbonPts.push(new THREE.Vector3(x, y, 0));
    }

    // Draw 3 parallel depth slices to give tactile 3D terrain volume
    for (const zOff of [-0.55, 0, 0.55]) {
      const ptsZ = ribbonPts.map((p) => new THREE.Vector3(p.x, p.y, zOff));
      const curve = new THREE.CatmullRomCurve3(ptsZ);
      const mesh = new THREE.Mesh(
        new THREE.TubeGeometry(curve, 48, zOff === 0 ? 0.052 : 0.025, 8, false),
        new THREE.MeshStandardMaterial({
          color: zOff === 0 ? 0xa78bfa : 0x6366f1,
          emissive: zOff === 0 ? 0x7c3aed : 0x4f46e5,
          emissiveIntensity: zOff === 0 ? 0.55 : 0.25,
        })
      );
      dynamicGroup.add(mesh);
    }

    // Labels for Sharp Trap vs Flat Minimum
    const sLbl = createSubBloomLabelSprite('Sharp Canyon', { accent: '#fb7185', scale: 0.4, maxWidth: 160 });
    sLbl.position.set(-1.25, -1.28, 0.4);
    const fLbl = createSubBloomLabelSprite('Flat Minimum Basin', { accent: '#34d399', scale: 0.42, maxWidth: 190 });
    fLbl.position.set(1.15, -1.28, 0.4);
    dynamicGroup.add(sLbl, fLbl);

    // Active iterate orb positioned based on regime: exploded (sky-high crimson), sharp trap (-1.25), or flat basin (+1.15)
    const orbPos = sim.exploded
      ? new THREE.Vector3(-1.95, 1.45, 0)
      : sim.inFlatBasin
        ? new THREE.Vector3(1.15, -0.62, 0)
        : new THREE.Vector3(-1.25, -0.72, 0);
    const orbCol = sim.exploded ? 0xfb7185 : sim.inFlatBasin ? 0x34d399 : 0xf59e0b;

    const orb = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 16, 16),
      new THREE.MeshStandardMaterial({ color: orbCol, emissive: orbCol, emissiveIntensity: 0.85 })
    );
    orb.position.copy(orbPos);
    dynamicGroup.add(orb);

    // Gold Gradient Clip Shield Ring
    const clipRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.34, 0.03, 10, 28),
      new THREE.MeshStandardMaterial({
        color: sim.gradClipOn ? 0xfbbf24 : 0x64748b,
        emissive: sim.gradClipOn ? 0xd97706 : 0x1e293b,
        emissiveIntensity: sim.gradClipOn ? 0.72 : 0.08,
        transparent: !sim.gradClipOn,
        opacity: sim.gradClipOn ? 1 : 0.22,
      })
    );
    clipRing.position.copy(orbPos);
    dynamicGroup.add(clipRing);

    const header = createSubBloomLabelSprite(`${sim.basinLabel} · ${sim.statusLabel}`, {
      subtext: `Hessian κ=${sim.hessianKappa} · ‖g‖=${sim.effectiveGradNorm.toFixed(1)} · Test Loss ${sim.exploded ? 'NaN!' : sim.testLoss}`,
      accent: sim.inFlatBasin ? '#34d399' : '#fb7185',
      scale: 0.84,
      maxWidth: 460,
    });
    header.position.set(0, 1.82, 0);
    dynamicGroup.add(header);

    state = { orb, clipRing };
  }

  return {
    group: root,
    sync(sim) {
      rebuild(sim);
    },
    update(elapsed, reducedMotion = false) {
      if (reducedMotion) return;
      root.rotation.y = Math.sin(elapsed * 0.22) * 0.2;
      if (state.clipRing) state.clipRing.rotation.x = elapsed * 0.9;
    },
    dispose() {
      disposeObject3D(root);
    },
  };
}
