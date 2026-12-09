/**
 * Bespoke 3D Topic Renderer: Partitioning, Clustering & Predicate Pushdown
 * (`sql-query-internals/partitioning-clustering-pushdown`)
 *
 * 4×6 3D Warehouse Micro-Partition Vault with translucent Zone-Map shells:
 * pruned partitions ghost out while surviving scanned blocks glow emerald/cyan,
 * threaded by a glowing 3D Z-Order space-filling curve in Z-Order mode!
 */

import * as THREE from 'three';
import { createSubBloomLabelSprite, disposeObject3D } from '../sharedPrimitives.js';

export function createPartitioningClusteringRenderer() {
  const root = new THREE.Group();
  let dynamicGroup = null;
  let anim = { activeBlocks: [], zBead: null, zCurve: null };

  function rebuild(sim, stepIndex = 0) {
    if (dynamicGroup) {
      root.remove(dynamicGroup);
      disposeObject3D(dynamicGroup);
    }
    dynamicGroup = new THREE.Group();
    root.add(dynamicGroup);

    const activeBlocks = [];
    const scannedPositions = [];

    // 4 Date Partition Rows × 6 Clustered Micro-Partition Blocks
    for (const blk of sim.blocks || []) {
      const x = (blk.block - 2.5) * 0.72;
      const y = (1.5 - blk.partition) * 0.62;
      const z = 0;

      const colorHex = blk.scanned
        ? 0x34d399
        : blk.prunedByPartition
        ? 0x334155
        : 0x38bdf8;

      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.52, 0.38, 0.42),
        new THREE.MeshStandardMaterial({
          color: colorHex,
          emissive: colorHex,
          emissiveIntensity: blk.scanned ? 0.68 : 0.08,
          roughness: 0.28,
          transparent: true,
          opacity: blk.scanned ? 0.94 : blk.prunedByPartition ? 0.14 : 0.22,
          wireframe: !blk.scanned,
        })
      );
      mesh.position.set(x, y, z);
      dynamicGroup.add(mesh);

      if (blk.scanned) {
        activeBlocks.push(mesh);
        scannedPositions.push(mesh.position.clone());
      }
    }

    // Partition Date Labels along left flank
    for (let p = 0; p < sim.numPartitions; p += 1) {
      const y = (1.5 - p) * 0.62;
      const activeDay = p < sim.rangeDays || !sim.partitionPrune;
      const lbl = createSubBloomLabelSprite(`Day ${p + 1}`, {
        accent: activeDay ? '#22d3ee' : '#475569',
        scale: 0.5,
        maxWidth: 130,
      });
      lbl.position.set(-2.65, y, 0);
      dynamicGroup.add(lbl);
    }

    // Z-Order / Linear Space-Filling Curve threading through active blocks
    let zCurve = null;
    let zBead = null;
    if (sim.clusterMode >= 1 && scannedPositions.length >= 2) {
      zCurve = new THREE.CatmullRomCurve3(scannedPositions);
      dynamicGroup.add(
        new THREE.Line(
          new THREE.BufferGeometry().setFromPoints(zCurve.getPoints(40)),
          new THREE.LineBasicMaterial({
            color: sim.clusterMode === 2 ? 0xfbbf24 : 0x38bdf8,
            transparent: true,
            opacity: 0.9,
          })
        )
      );
      zBead = new THREE.Mesh(
        new THREE.SphereGeometry(0.075, 10, 10),
        new THREE.MeshBasicMaterial({ color: 0xfde68a })
      );
      dynamicGroup.add(zBead);
    }

    const header = createSubBloomLabelSprite(
      `${sim.clusterLabel} · Pruned ${sim.prunedPct}%`,
      {
        subtext: `${sim.scannedCount}/${sim.totalBlocks} blocks · ${sim.gbScanned} GB ($${sim.estQueryUsd})`,
        accent: sim.prunedPct >= 80 ? '#34d399' : '#fb7185',
        scale: 0.9,
        maxWidth: 420,
      }
    );
    header.position.set(0, 1.68, 0);
    dynamicGroup.add(header);

    anim = { activeBlocks, zBead, zCurve };
  }

  return {
    group: root,
    sync(sim, stepIndex) {
      rebuild(sim, stepIndex);
    },
    update(elapsed, reducedMotion = false) {
      if (reducedMotion) return;
      root.rotation.y = Math.sin(elapsed * 0.22) * 0.18;
      if (anim.zBead && anim.zCurve) {
        anim.zCurve.getPoint((elapsed * 0.42) % 1, anim.zBead.position);
      }
    },
    dispose() {
      disposeObject3D(root);
    },
  };
}
