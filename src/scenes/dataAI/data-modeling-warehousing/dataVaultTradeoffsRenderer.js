/**
 * Bespoke 3D Topic Renderer: Data Vault & Normalization Tradeoffs
 * (`data-modeling-warehousing/data-vault-tradeoffs`)
 *
 * 3D Hub–Link–Satellite constellation: metallic-cyan Hub octahedrons, violet
 * bridging Link toruses, orbiting per-source Satellite discs, and a radiant
 * golden PIT / Information Mart Canopy when PIT/Bridge optimization is active.
 */

import * as THREE from 'three';
import { createSubBloomLabelSprite, disposeObject3D } from '../sharedPrimitives.js';

export function createDataVaultRenderer() {
  const root = new THREE.Group();
  let dynamicGroup = null;
  let state = { satellites: [], pitCanopy: null };

  function rebuild(sim, stepIndex = 0) {
    if (dynamicGroup) {
      root.remove(dynamicGroup);
      disposeObject3D(dynamicGroup);
    }
    dynamicGroup = new THREE.Group();
    root.add(dynamicGroup);

    const step = sim?.steps?.[stepIndex] || sim?.steps?.[0] || { visualPhase: 'pit' };
    const phase = step.visualPhase || 'pit';
    const satellites = [];

    const hubPositions = [
      { id: 'H_Customer', pos: new THREE.Vector3(-1.75, -0.3, 0.3) },
      { id: 'H_Order', pos: new THREE.Vector3(0, -0.35, -0.25) },
      { id: 'H_Product', pos: new THREE.Vector3(1.75, -0.3, 0.3) },
    ];

    // 3 Core Hubs
    hubPositions.forEach((h) => {
      const hub = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.38, 0),
        new THREE.MeshStandardMaterial({
          color: 0x38bdf8,
          emissive: 0x0ea5e9,
          emissiveIntensity: phase === 'hubs' ? 0.85 : 0.45,
          roughness: 0.25,
          metalness: 0.35,
        })
      );
      hub.position.copy(h.pos);
      dynamicGroup.add(hub);

      const lbl = createSubBloomLabelSprite(sim.vaultPattern === 2 ? h.id.replace('H_', 'dim_') : h.id, {
        accent: '#38bdf8',
        scale: 0.46,
        maxWidth: 160,
      });
      lbl.position.set(h.pos.x, h.pos.y - 0.56, h.pos.z);
      dynamicGroup.add(lbl);
    });

    // 2 Many-to-Many Links connecting Hubs (in Vault modes)
    if (sim.vaultPattern !== 2) {
      const pairs = [
        [hubPositions[0].pos, hubPositions[1].pos],
        [hubPositions[1].pos, hubPositions[2].pos],
      ];
      pairs.forEach(([a, b]) => {
        const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
        const linkTorus = new THREE.Mesh(
          new THREE.TorusGeometry(0.22, 0.06, 12, 24),
          new THREE.MeshStandardMaterial({
            color: 0xa78bfa,
            emissive: 0x8b5cf6,
            emissiveIntensity: phase === 'links' ? 0.85 : 0.45,
          })
        );
        linkTorus.position.copy(mid);
        dynamicGroup.add(linkTorus);

        const wire = new THREE.Line(
          new THREE.BufferGeometry().setFromPoints([a, b]),
          new THREE.LineBasicMaterial({ color: 0xa78bfa, transparent: true, opacity: 0.8 })
        );
        dynamicGroup.add(wire);
      });

      // Orbiting Per-Source Satellites around the Hubs
      const satCount = Math.min(12, Math.max(4, sim.satellites));
      for (let s = 0; s < satCount; s += 1) {
        const host = hubPositions[s % hubPositions.length];
        const ringIdx = Math.floor(s / hubPositions.length);
        const ang = (ringIdx / Math.max(1, Math.ceil(satCount / 3))) * Math.PI * 2 + s * 0.6;
        const rad = 0.82;
        const sx = host.pos.x + Math.cos(ang) * rad;
        const sy = host.pos.y + 0.16 + (ringIdx % 2) * 0.22;
        const sz = host.pos.z + Math.sin(ang) * rad;

        const sat = new THREE.Mesh(
          new THREE.CylinderGeometry(0.15, 0.15, 0.09, 14),
          new THREE.MeshStandardMaterial({
            color: 0x34d399,
            emissive: 0x10b981,
            emissiveIntensity: phase === 'satellites' ? 0.82 : 0.36,
          })
        );
        sat.position.set(sx, sy, sz);
        dynamicGroup.add(sat);
        satellites.push({ mesh: sat, baseY: sy, idx: s });

        const tether = new THREE.Line(
          new THREE.BufferGeometry().setFromPoints([host.pos, new THREE.Vector3(sx, sy, sz)]),
          new THREE.LineBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.55 })
        );
        dynamicGroup.add(tether);
      }
    }

    // Golden PIT / Information Mart Canopy above the Vault (when vaultPattern === 1)
    let pitCanopy = null;
    if (sim.vaultPattern === 1) {
      pitCanopy = new THREE.Mesh(
        new THREE.CylinderGeometry(1.75, 1.55, 0.14, 24),
        new THREE.MeshStandardMaterial({
          color: 0xfbbf24,
          emissive: 0xf59e0b,
          emissiveIntensity: phase === 'pit' || phase === 'emit' ? 0.68 : 0.32,
          transparent: true,
          opacity: 0.78,
        })
      );
      pitCanopy.position.set(0, 0.88, 0);
      dynamicGroup.add(pitCanopy);

      hubPositions.forEach((h) => {
        const beam = new THREE.Line(
          new THREE.BufferGeometry().setFromPoints([h.pos, new THREE.Vector3(h.pos.x * 0.55, 0.82, 0)]),
          new THREE.LineBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.85 })
        );
        dynamicGroup.add(beam);
      });

      const pitLbl = createSubBloomLabelSprite('PIT & Bridge → Star Info Mart', {
        subtext: `4 Fast BI Joins · ${sim.biLatencyMs} ms`,
        accent: '#fbbf24',
        scale: 0.56,
        maxWidth: 280,
      });
      pitLbl.position.set(0, 1.18, 0);
      dynamicGroup.add(pitLbl);
    }

    const header = createSubBloomLabelSprite(`${sim.patternName}`, {
      subtext: `BI Joins ${sim.queryJoins} · ${sim.biLatencyMs} ms · Drift ${sim.schemaRefactorHours}h · Audit ${sim.auditCompliancePct}%`,
      accent: sim.vaultPattern === 0 || (sim.auditRequired && sim.auditCompliancePct < 100) ? '#fb7185' : '#34d399',
      scale: 0.86,
      maxWidth: 460,
    });
    header.position.set(0, 1.78, 0);
    dynamicGroup.add(header);

    state = { satellites, pitCanopy };
  }

  return {
    group: root,
    sync(sim, stepIndex) {
      rebuild(sim, stepIndex);
    },
    update(elapsed, reducedMotion = false) {
      if (reducedMotion) return;
      root.rotation.y = Math.sin(elapsed * 0.22) * 0.18;
      state.satellites.forEach((s) => {
        s.mesh.position.y = s.baseY + Math.sin(elapsed * 2.2 + s.idx) * 0.04;
      });
      if (state.pitCanopy) {
        state.pitCanopy.rotation.y = elapsed * 0.35;
      }
    },
    dispose() {
      disposeObject3D(root);
    },
  };
}
