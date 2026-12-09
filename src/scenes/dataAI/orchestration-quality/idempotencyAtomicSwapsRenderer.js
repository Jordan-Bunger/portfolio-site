/**
 * Bespoke 3D Topic Renderer: Idempotency & Atomic Swaps
 * (`orchestration-quality/idempotency-atomic-swaps`)
 *
 * Twin Staging Branch vs Production Table monoliths bridged by a golden Atomic
 * Catalog Pointer and translucent Audit Laser Gate (showing 3x crimson duplicate
 * stacks under Blind APPEND or hollow downtime wireframes under TRUNCATE+INSERT).
 */

import * as THREE from 'three';
import { createSubBloomLabelSprite, disposeObject3D } from '../sharedPrimitives.js';

export function createIdempotencyWapRenderer() {
  const root = new THREE.Group();
  let dynamicGroup = null;
  let state = { pointer: null, gateMesh: null };

  function rebuild(sim, stepIndex = 0) {
    if (dynamicGroup) {
      root.remove(dynamicGroup);
      disposeObject3D(dynamicGroup);
    }
    dynamicGroup = new THREE.Group();
    root.add(dynamicGroup);

    // Left: Isolated WAP Staging Branch (active when writePattern === 2)
    if (sim.writePattern === 2) {
      const stgCol = sim.blockedInStage ? 0xfb7185 : 0x38bdf8;
      const stg = new THREE.Mesh(
        new THREE.BoxGeometry(0.95, 0.72, 0.72),
        new THREE.MeshStandardMaterial({
          color: stgCol,
          emissive: stgCol,
          emissiveIntensity: 0.55,
          roughness: 0.28,
        })
      );
      stg.position.set(-1.95, -0.25, 0);
      dynamicGroup.add(stg);

      const sLbl = createSubBloomLabelSprite(sim.blockedInStage ? 'Stage (BLOCKED!)' : 'WAP Stage Branch', {
        accent: sim.blockedInStage ? '#fb7185' : '#38bdf8',
        scale: 0.48,
        maxWidth: 210,
      });
      sLbl.position.set(-1.95, 0.42, 0);
      dynamicGroup.add(sLbl);
    }

    // Center: Translucent Pre-Publish Audit Laser Gate
    let gateMesh = null;
    if (sim.auditGate === 1) {
      const gateCol = sim.blockedInStage ? 0xfb7185 : 0xfbbf24;
      const gateGeo = new THREE.BoxGeometry(0.14, 1.55, 1.25);
      const glass = new THREE.Mesh(
        gateGeo,
        new THREE.MeshPhysicalMaterial({
          color: gateCol,
          emissive: gateCol,
          emissiveIntensity: 0.32,
          transparent: true,
          opacity: 0.28,
          depthWrite: false,
        })
      );
      const wire = new THREE.LineSegments(
        new THREE.EdgesGeometry(gateGeo),
        new THREE.LineBasicMaterial({ color: gateCol, transparent: true, opacity: 0.92 })
      );
      gateMesh = new THREE.Group();
      gateMesh.add(glass, wire);
      gateMesh.position.set(0, -0.05, 0);
      dynamicGroup.add(gateMesh);

      const gLbl = createSubBloomLabelSprite(sim.blockedInStage ? 'AUDIT HALTED' : 'Audit Gate PASS', {
        accent: sim.blockedInStage ? '#fb7185' : '#fbbf24',
        scale: 0.46,
        maxWidth: 200,
      });
      gLbl.position.set(0, 0.96, 0);
      dynamicGroup.add(gLbl);
    }

    // Right: Production Table Monolith (stacks crimson duplicates on Blind APPEND, hollow on TRUNCATE)
    const prodX = 1.95;
    if (sim.writePattern === 1) {
      // TRUNCATE + INSERT: Hollow flashing wireframe representing empty-table downtime window
      const emptyWire = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(1.05, 0.85, 0.78)),
        new THREE.LineBasicMaterial({ color: 0xfb7185 })
      );
      emptyWire.position.set(prodX, -0.2, 0);
      dynamicGroup.add(emptyWire);
    } else {
      const stacks = sim.rowMultiplierX;
      for (let k = 0; k < stacks; k += 1) {
        const col = sim.corruptPublished || stacks > 1 ? 0xfb7185 : 0x34d399;
        const block = new THREE.Mesh(
          new THREE.BoxGeometry(1.02, 0.34, 0.74),
          new THREE.MeshStandardMaterial({
            color: col,
            emissive: col,
            emissiveIntensity: col === 0xfb7185 ? 0.72 : 0.45,
            roughness: 0.26,
          })
        );
        block.position.set(prodX, -0.58 + k * 0.42, 0);
        dynamicGroup.add(block);
      }
    }

    const pLbl = createSubBloomLabelSprite(
      sim.writePattern === 1
        ? `Prod (EMPTY ${sim.emptyWindowSec}s!)`
        : `Prod (${sim.rowMultiplierX}x Rows)`,
      {
        accent: sim.replaySafe ? '#34d399' : '#fb7185',
        scale: 0.48,
        maxWidth: 220,
      }
    );
    pLbl.position.set(prodX, 0.95, 0);
    dynamicGroup.add(pLbl);

    // Top Atomic Catalog Pointer Prism pointing to clean Prod
    const pointer = new THREE.Mesh(
      new THREE.ConeGeometry(0.24, 0.46, 12),
      new THREE.MeshStandardMaterial({
        color: 0xfbbf24,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.75,
      })
    );
    pointer.rotation.z = Math.PI;
    pointer.position.set(prodX, 1.38, 0);
    dynamicGroup.add(pointer);

    const header = createSubBloomLabelSprite(
      `${sim.patternName} · ${sim.replaySafe ? 'WAP SAFE' : 'UNSAFE'}`,
      {
        subtext: `Row Mult ${sim.rowMultiplierX}x · Empty ${sim.emptyWindowSec}s · Prod ${sim.corruptPublished ? 'POISONED' : 'CLEAN'}`,
        accent: sim.replaySafe ? '#34d399' : '#fb7185',
        scale: 0.86,
        maxWidth: 460,
      }
    );
    header.position.set(0, 1.85, 0);
    dynamicGroup.add(header);

    state = { pointer, gateMesh };
  }

  return {
    group: root,
    sync(sim, stepIndex) {
      rebuild(sim, stepIndex);
    },
    update(elapsed, reducedMotion = false) {
      if (reducedMotion) return;
      root.rotation.y = Math.sin(elapsed * 0.22) * 0.16;
      if (state.pointer) {
        state.pointer.position.y = 1.38 + Math.sin(elapsed * 3.0) * 0.06;
      }
    },
    dispose() {
      disposeObject3D(root);
    },
  };
}
