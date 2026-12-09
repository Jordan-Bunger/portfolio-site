/**
 * Bespoke 3D Topic Renderer: Medallion Lakehouse Architecture
 * (`data-modeling-warehousing/medallion-lakehouse`)
 *
 * Three tiered glowing hexagonal stages (Bronze Raw → Silver Conformed → Gold Marts),
 * branching crimson Dead-Letter Quarantine vault, and visual small-file shards vs
 * OPTIMIZE bin-packed Parquet monoliths.
 */

import * as THREE from 'three';
import { createSubBloomLabelSprite, disposeObject3D } from '../sharedPrimitives.js';

export function createMedallionLakehouseRenderer() {
  const root = new THREE.Group();
  let dynamicGroup = null;
  let state = { packets: [], stages: [] };

  function rebuild(sim, stepIndex = 0) {
    if (dynamicGroup) {
      root.remove(dynamicGroup);
      disposeObject3D(dynamicGroup);
    }
    dynamicGroup = new THREE.Group();
    root.add(dynamicGroup);

    const step = sim?.steps?.[stepIndex] || sim?.steps?.[0] || { visualPhase: 'silver' };
    const phase = step.visualPhase || 'silver';
    const packets = [];
    const stages = [];

    const stageDefs = [
      { id: 'bronze', x: -2.1, y: -0.1, color: 0xd97706, title: 'BRONZE', sub: `${sim.bronzeFiles} Raw Files` },
      { id: 'silver', x: 0, y: 0.05, color: 0x38bdf8, title: 'SILVER', sub: `${sim.silverFiles} Parquet Files` },
      {
        id: 'gold',
        x: 2.1,
        y: 0.2,
        color: sim.leakedBadToGold > 0 ? 0xfb7185 : 0xfbbf24,
        title: 'GOLD',
        sub: `${sim.goldCleanPct}% Pure · ${sim.goldLatencySec}s`,
      },
    ];

    stageDefs.forEach((st) => {
      const isLit = phase === st.id || (phase === 'compact' && st.id === 'silver');
      const pad = new THREE.Mesh(
        new THREE.CylinderGeometry(0.76, 0.86, 0.24, 6),
        new THREE.MeshStandardMaterial({
          color: st.color,
          emissive: st.color,
          emissiveIntensity: isLit ? 0.72 : 0.28,
          roughness: 0.3,
          metalness: 0.35,
        })
      );
      pad.position.set(st.x, st.y - 0.35, 0);
      dynamicGroup.add(pad);
      stages.push(pad);

      // File blocks resting on each tier (small fragmented shards vs compacted monoliths)
      const isCompactTier = st.id !== 'bronze' && sim.compactionOn === 1;
      const blockCount = st.id === 'bronze' ? 9 : isCompactTier ? 3 : 10;
      for (let i = 0; i < blockCount; i += 1) {
        const col = i % 3;
        const row = Math.floor(i / 3);
        const bw = isCompactTier ? 0.36 : 0.16;
        const bh = isCompactTier ? 0.42 : 0.16;
        const block = new THREE.Mesh(
          new THREE.BoxGeometry(bw, bh, bw),
          new THREE.MeshStandardMaterial({
            color: st.color,
            emissive: st.color,
            emissiveIntensity: isLit ? 0.55 : 0.22,
            roughness: 0.25,
          })
        );
        const ox = isCompactTier ? (i - 1) * 0.42 : (col - 1) * 0.32;
        const oz = isCompactTier ? 0 : (row - 1) * 0.28;
        block.position.set(st.x + ox, st.y - 0.1 + bh * 0.5, oz);
        dynamicGroup.add(block);
      }

      const lbl = createSubBloomLabelSprite(st.title, {
        subtext: st.sub,
        accent: `#${st.color.toString(16).padStart(6, '0')}`,
        scale: 0.58,
        maxWidth: 210,
      });
      lbl.position.set(st.x, st.y + 0.88, 0);
      dynamicGroup.add(lbl);
    });

    // Dead-Letter Quarantine Vault below Bronze → Silver
    const qVault = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.36, 0),
      new THREE.MeshStandardMaterial({
        color: sim.quarantineGate ? 0xfb7185 : 0x475569,
        emissive: sim.quarantineGate ? 0xf43f5e : 0x1e293b,
        emissiveIntensity: sim.quarantineGate ? 0.7 : 0.12,
        roughness: 0.3,
      })
    );
    qVault.position.set(-1.05, -1.08, 0.55);
    dynamicGroup.add(qVault);

    const qLbl = createSubBloomLabelSprite(
      sim.quarantineGate ? `Quarantine (${sim.quarantinedRecords})` : 'Quarantine OFF',
      {
        accent: sim.quarantineGate ? '#fb7185' : '#94a3b8',
        scale: 0.48,
        maxWidth: 210,
      }
    );
    qLbl.position.set(-1.05, -1.55, 0.55);
    dynamicGroup.add(qLbl);

    // Main flow pipes Bronze -> Silver -> Gold + optional Quarantine branch
    const flows = [
      { from: new THREE.Vector3(-1.3, 0.05, 0), to: new THREE.Vector3(-0.75, 0.15, 0), color: 0x38bdf8 },
      { from: new THREE.Vector3(0.75, 0.15, 0), to: new THREE.Vector3(1.3, 0.28, 0), color: sim.leakedBadToGold > 0 ? 0xfb7185 : 0xfbbf24 },
    ];
    if (sim.quarantineGate && sim.badRecords > 0) {
      flows.push({ from: new THREE.Vector3(-1.55, -0.15, 0.1), to: new THREE.Vector3(-1.05, -0.82, 0.52), color: 0xfb7185 });
    }
    flows.forEach((f, idx) => {
      const curve = new THREE.LineCurve3(f.from, f.to);
      const tube = new THREE.Mesh(
        new THREE.TubeGeometry(curve, 6, 0.036, 8, false),
        new THREE.MeshStandardMaterial({ color: f.color, emissive: f.color, emissiveIntensity: 0.55 })
      );
      dynamicGroup.add(tube);

      const pkt = new THREE.Mesh(
        new THREE.SphereGeometry(0.08, 10, 10),
        new THREE.MeshBasicMaterial({ color: f.color })
      );
      dynamicGroup.add(pkt);
      packets.push({ mesh: pkt, from: f.from, to: f.to, offset: idx * 0.35 });
    });

    const header = createSubBloomLabelSprite(
      `Medallion Lakehouse · SLA ${sim.slaMet ? 'MET' : 'BREACHED'}`,
      {
        subtext: `Purity ${sim.goldCleanPct}% · ${sim.goldLatencySec}s · $${sim.computeCostUsd}/run`,
        accent: sim.slaMet ? '#34d399' : '#fb7185',
        scale: 0.88,
        maxWidth: 430,
      }
    );
    header.position.set(0, 1.72, 0);
    dynamicGroup.add(header);

    state = { packets, stages };
  }

  return {
    group: root,
    sync(sim, stepIndex) {
      rebuild(sim, stepIndex);
    },
    update(elapsed, reducedMotion = false) {
      if (reducedMotion) return;
      root.rotation.y = Math.sin(elapsed * 0.22) * 0.15;
      state.packets.forEach((p) => {
        const t = (elapsed * 0.85 + p.offset) % 1;
        p.mesh.position.lerpVectors(p.from, p.to, t);
      });
    },
    dispose() {
      disposeObject3D(root);
    },
  };
}
