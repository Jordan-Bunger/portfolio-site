/**
 * Bespoke 3D Topic Renderer: Data Contracts & Schema Evolution
 * (`orchestration-quality/data-contracts-schemas`)
 *
 * Producer Schema Slab firing into a 3D Compatibility Lattice & CI Contract Gate
 * shielding downstream consumer nodes (deflecting breaking changes cleanly in CI
 * or shattering downstream consumers crimson when ungated!).
 */

import * as THREE from 'three';
import { createSubBloomLabelSprite, disposeObject3D } from '../sharedPrimitives.js';

export function createDataContractsRenderer() {
  const root = new THREE.Group();
  let dynamicGroup = null;
  let state = { gateRing: null, beamOrb: null };

  function rebuild(sim, stepIndex = 0) {
    if (dynamicGroup) {
      root.remove(dynamicGroup);
      disposeObject3D(dynamicGroup);
    }
    dynamicGroup = new THREE.Group();
    root.add(dynamicGroup);

    // Left: Producer Schema Slab
    const prodCol = sim.isBreakingChange ? 0xfb7185 : 0x34d399;
    const prod = new THREE.Mesh(
      new THREE.BoxGeometry(0.66, 0.82, 0.44),
      new THREE.MeshStandardMaterial({ color: prodCol, emissive: prodCol, emissiveIntensity: 0.62 })
    );
    prod.position.set(-2.35, 0, 0);
    dynamicGroup.add(prod);

    const pLbl = createSubBloomLabelSprite(sim.isBreakingChange ? 'Breaking PR' : 'Additive PR', {
      accent: sim.isBreakingChange ? '#fb7185' : '#34d399',
      scale: 0.46,
      maxWidth: 180,
    });
    pLbl.position.set(-2.35, 0.72, 0);
    dynamicGroup.add(pLbl);

    // Center: Schema Registry + CI Gate Shield Ring
    const gateActive = sim.compatMode >= 1 && sim.ciGateEnabled === 1;
    const gateCol = sim.blockedInCi ? 0xfbbf24 : gateActive ? 0x38bdf8 : 0x475569;
    const gateRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.72, 0.075, 12, 32),
      new THREE.MeshStandardMaterial({
        color: gateCol,
        emissive: gateCol,
        emissiveIntensity: gateActive ? 0.72 : 0.16,
      })
    );
    gateRing.position.set(-0.25, 0, 0);
    dynamicGroup.add(gateRing);

    const gLbl = createSubBloomLabelSprite(
      sim.blockedInCi ? 'CI GATE BLOCKED!' : gateActive ? `${sim.compatName} + CI` : 'No Registry Gate!',
      { accent: `#${gateCol.toString(16).padStart(6, '0')}`, scale: 0.48, maxWidth: 240 }
    );
    gLbl.position.set(-0.25, 1.05, 0);
    dynamicGroup.add(gLbl);

    // Right: Downstream Consumer Pipelines
    const cCount = sim.numConsumers || 4;
    for (let i = 0; i < cCount; i += 1) {
      const y = ((i - (cCount - 1) / 2) / Math.max(1, cCount - 1)) * 1.95;
      const pos = new THREE.Vector3(2.25, y, 0);
      const isBroken = sim.consumersBroken > 0;
      const cCol = isBroken ? 0xfb7185 : 0x34d399;

      const node = new THREE.Mesh(
        new THREE.BoxGeometry(0.48, 0.28, 0.36),
        new THREE.MeshStandardMaterial({ color: cCol, emissive: cCol, emissiveIntensity: isBroken ? 0.85 : 0.42 })
      );
      node.position.copy(pos);
      dynamicGroup.add(node);

      if (!sim.blockedInCi) {
        const line = new THREE.Line(
          new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-0.25, 0, 0), new THREE.Vector3(1.98, y, 0)]),
          new THREE.LineBasicMaterial({ color: cCol, transparent: true, opacity: 0.78 })
        );
        dynamicGroup.add(line);
      }
    }

    // Incoming Producer -> Gate beam
    const inTube = new THREE.Mesh(
      new THREE.TubeGeometry(
        new THREE.LineCurve3(new THREE.Vector3(-1.98, 0, 0), new THREE.Vector3(-0.32, 0, 0)),
        4,
        0.045,
        8,
        false
      ),
      new THREE.MeshStandardMaterial({ color: prodCol, emissive: prodCol, emissiveIntensity: 0.65 })
    );
    dynamicGroup.add(inTube);

    const beamOrb = new THREE.Mesh(
      new THREE.SphereGeometry(0.09, 10, 10),
      new THREE.MeshBasicMaterial({ color: prodCol })
    );
    dynamicGroup.add(beamOrb);

    const header = createSubBloomLabelSprite(
      `Contract Outcome: ${sim.contractStatus}`,
      {
        subtext: `${sim.changeName} · Broken Jobs: ${sim.consumersBroken}/${sim.numConsumers}`,
        accent: sim.consumersBroken === 0 ? '#34d399' : '#fb7185',
        scale: 0.86,
        maxWidth: 460,
      }
    );
    header.position.set(0, 1.82, 0);
    dynamicGroup.add(header);

    state = { gateRing, beamOrb, blocked: sim.blockedInCi };
  }

  return {
    group: root,
    sync(sim, stepIndex) {
      rebuild(sim, stepIndex);
    },
    update(elapsed, reducedMotion = false) {
      if (reducedMotion) return;
      root.rotation.y = Math.sin(elapsed * 0.22) * 0.16;
      if (state.gateRing) {
        state.gateRing.rotation.z = elapsed * 0.6;
      }
      if (state.beamOrb) {
        const t = (elapsed * 0.85) % 1;
        const endX = state.blocked ? -0.35 : 1.9;
        state.beamOrb.position.set(-1.95 + t * (endX + 1.95), 0, 0);
      }
    },
    dispose() {
      disposeObject3D(root);
    },
  };
}
