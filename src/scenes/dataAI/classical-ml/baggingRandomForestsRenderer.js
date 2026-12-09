/**
 * Bespoke 3D Topic Renderer: Bagging & Random Forests
 * (`classical-ml/bagging-random-forests`)
 *
 * 3D radial forest canopy of bootstrapped tree cones whose chromatic diversity reflects
 * sqrt(p) feature decorrelation, converging vote pulses onto a central variance-collapsed
 * aggregator crystal ringed by an Out-Of-Bag (36.8%) validation halo.
 */

import * as THREE from 'three';
import { createSubBloomLabelSprite, disposeObject3D } from '../sharedPrimitives.js';

const DIVERSE_PALETTE = [0x38bdf8, 0x818cf8, 0x34d399, 0xa78bfa, 0xfbbf24, 0x2dd4bf, 0xf472b6, 0x60a5fa];

export function createBaggingForestsRenderer() {
  const root = new THREE.Group();
  let dynamicGroup = null;
  let state = { oobRing: null, pulses: [] };

  function rebuild(sim) {
    if (dynamicGroup) {
      root.remove(dynamicGroup);
      disposeObject3D(dynamicGroup);
    }
    dynamicGroup = new THREE.Group();
    root.add(dynamicGroup);

    const pulses = [];
    const showTrees = Math.min(10, Math.max(3, Math.round(sim.numTrees / 10) + 2));
    const center = new THREE.Vector3(0, 0.1, 0);

    for (let i = 0; i < showTrees; i += 1) {
      const ang = (i / showTrees) * Math.PI * 2;
      const radius = 1.95;
      const tx = Math.cos(ang) * radius;
      const tz = Math.sin(ang) * radius * 0.65;
      const pos = new THREE.Vector3(tx, -0.35, tz);

      // Correlated bagging -> visually cloned orange/slate cones; RF sqrt(p) -> diverse jewel cones
      const col = sim.maxFeaturesMode === 1 ? DIVERSE_PALETTE[i % DIVERSE_PALETTE.length] : 0xf59e0b;
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry(0.24, 0.62, 6),
        new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.45 })
      );
      cone.position.copy(pos);
      dynamicGroup.add(cone);

      const voteRay = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([pos, center]),
        new THREE.LineBasicMaterial({ color: col, transparent: true, opacity: 0.55 })
      );
      dynamicGroup.add(voteRay);

      if (i % 2 === 0) {
        const pkt = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), new THREE.MeshBasicMaterial({ color: col }));
        dynamicGroup.add(pkt);
        pulses.push({ mesh: pkt, from: pos, to: center, offset: i * 0.14 });
      }
    }

    // Center Aggregator Crystal (shrinks tighter as variance drops!)
    const varRadius = Math.max(0.24, 0.58 * sim.ensembleVar + 0.16);
    const coreCol = sim.forestHealth === 'DECORRELATED' ? 0x34d399 : 0xfb7185;
    const core = new THREE.Mesh(
      new THREE.IcosahedronGeometry(varRadius, 0),
      new THREE.MeshStandardMaterial({
        color: coreCol,
        emissive: coreCol,
        emissiveIntensity: 0.62,
        wireframe: false,
      })
    );
    core.position.copy(center);
    dynamicGroup.add(core);

    // Out-Of-Bag 36.8% Validation Ring
    const oobRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.92, 0.04, 12, 36),
      new THREE.MeshStandardMaterial({
        color: sim.oobAvailable ? 0x38bdf8 : 0x64748b,
        emissive: sim.oobAvailable ? 0x0284c7 : 0x1e293b,
        emissiveIntensity: sim.oobAvailable ? 0.6 : 0.1,
        transparent: !sim.oobAvailable,
        opacity: sim.oobAvailable ? 1 : 0.25,
      })
    );
    oobRing.rotation.x = Math.PI / 2.2;
    oobRing.position.copy(center);
    dynamicGroup.add(oobRing);

    const header = createSubBloomLabelSprite(
      `${sim.numTrees} Trees · Corr ρ = ${sim.treeCorrRho} · ${sim.forestHealth}`,
      {
        subtext: `Var Drop −${sim.varReductionPct}% · OOB Acc ${sim.oobAvailable ? `${sim.oobAcc}%` : 'OFF'}`,
        accent: sim.forestHealth === 'DECORRELATED' ? '#34d399' : '#f59e0b',
        scale: 0.84,
        maxWidth: 460,
      }
    );
    header.position.set(0, 1.78, 0);
    dynamicGroup.add(header);

    state = { oobRing, pulses };
  }

  return {
    group: root,
    sync(sim) {
      rebuild(sim);
    },
    update(elapsed, reducedMotion = false) {
      if (reducedMotion) return;
      root.rotation.y = elapsed * 0.18;
      if (state.oobRing) state.oobRing.rotation.z = elapsed * 0.7;
      state.pulses.forEach((p) => {
        const t = (elapsed * 0.78 + p.offset) % 1;
        p.mesh.position.lerpVectors(p.from, p.to, t);
      });
    },
    dispose() {
      disposeObject3D(root);
    },
  };
}
