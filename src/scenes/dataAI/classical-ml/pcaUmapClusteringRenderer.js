/**
 * Bespoke 3D Topic Renderer: PCA, UMAP & Clustering
 * (`classical-ml/pca-umap-clustering`)
 *
 * 3D point cloud showing Concentric Rings vs Gaussian Blobs projected by linear PCA
 * vs unfolded UMAP manifolds, overlaid with k-Means Voronoi slicing plane or HDBSCAN
 * density rings and crimson outlier quarantine (-1).
 */

import * as THREE from 'three';
import { createSubBloomLabelSprite, disposeObject3D } from '../sharedPrimitives.js';

export function createPcaUmapRenderer() {
  const root = new THREE.Group();
  let dynamicGroup = null;
  let state = { outliers: [], halo: null };

  function rebuild(sim) {
    if (dynamicGroup) {
      root.remove(dynamicGroup);
      disposeObject3D(dynamicGroup);
    }
    dynamicGroup = new THREE.Group();
    root.add(dynamicGroup);

    const outliers = [];
    const unfolded = sim.embedMethod === 1 && sim.manifoldShape === 1;

    // 2 primary clusters (24 spheres each)
    for (let i = 0; i < 24; i += 1) {
      const ang = (i / 24) * Math.PI * 2;
      let p1;
      let p2;

      if (sim.manifoldShape === 0) {
        // Two clean Gaussian Blobs
        p1 = new THREE.Vector3(-1.35 + Math.cos(ang) * 0.55, Math.sin(ang) * 0.45, Math.sin(ang * 2) * 0.35);
        p2 = new THREE.Vector3(1.35 + Math.cos(ang) * 0.55, Math.sin(ang) * 0.45, Math.cos(ang * 2) * 0.35);
      } else if (unfolded) {
        // UMAP unfolds concentric rings into two cleanly separated islands!
        p1 = new THREE.Vector3(-1.35 + Math.cos(ang) * 0.52, Math.sin(ang) * 0.52, Math.sin(ang * 3) * 0.16);
        p2 = new THREE.Vector3(1.35 + Math.cos(ang) * 0.52, Math.sin(ang) * 0.52, Math.cos(ang * 3) * 0.16);
      } else {
        // Concentric rings squashed under linear PCA
        p1 = new THREE.Vector3(Math.cos(ang) * 0.65, Math.sin(ang) * 0.65, Math.sin(ang * 2) * 0.18);
        p2 = new THREE.Vector3(Math.cos(ang) * 1.65, Math.sin(ang) * 1.18, Math.cos(ang * 2) * 0.22);
      }

      // Color reflects assigned cluster (k-Means slices concentric rings down X=0!)
      const c1 = sim.clusterAlgo === 0 && sim.manifoldShape === 1 && !unfolded
        ? (p1.x >= 0 ? 0x38bdf8 : 0xa78bfa)
        : 0x38bdf8;
      const c2 = sim.clusterAlgo === 0 && sim.manifoldShape === 1 && !unfolded
        ? (p2.x >= 0 ? 0x38bdf8 : 0xa78bfa)
        : 0x34d399;

      const s1 = new THREE.Mesh(
        new THREE.SphereGeometry(0.085, 10, 10),
        new THREE.MeshStandardMaterial({ color: c1, emissive: c1, emissiveIntensity: 0.52 })
      );
      s1.position.copy(p1);
      const s2 = new THREE.Mesh(
        new THREE.SphereGeometry(0.085, 10, 10),
        new THREE.MeshStandardMaterial({ color: c2, emissive: c2, emissiveIntensity: 0.52 })
      );
      s2.position.copy(p2);
      dynamicGroup.add(s1, s2);
    }

    // Outlier points: quarantined crimson octahedra under HDBSCAN (-1), or absorbed into k-Means
    for (let k = 0; k < 6; k += 1) {
      const a = (k / 6) * Math.PI * 2 + 0.4;
      const oCol = sim.clusterAlgo === 1 ? 0xfb7185 : 0xfbbf24;
      const out = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.11, 0),
        new THREE.MeshStandardMaterial({ color: oCol, emissive: oCol, emissiveIntensity: 0.72 })
      );
      out.position.set(Math.cos(a) * 2.25, Math.sin(a) * 1.35, (k % 2 === 0 ? 1 : -1) * 0.45);
      dynamicGroup.add(out);
      outliers.push(out);
    }

    // Visual partition boundary: k-Means vertical Voronoi cut vs HDBSCAN density rings
    let halo = null;
    if (sim.clusterAlgo === 0) {
      const cut = new THREE.Mesh(
        new THREE.PlaneGeometry(1.4, 2.5),
        new THREE.MeshStandardMaterial({
          color: 0xf59e0b,
          emissive: 0xd97706,
          emissiveIntensity: 0.3,
          transparent: true,
          opacity: 0.22,
          side: THREE.DoubleSide,
        })
      );
      cut.rotation.y = Math.PI / 2;
      dynamicGroup.add(cut);
      halo = cut;
    } else {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(unfolded || sim.manifoldShape === 0 ? 0.72 : 1.65, 0.03, 10, 40),
        new THREE.MeshStandardMaterial({
          color: 0x34d399,
          emissive: 0x10b981,
          emissiveIntensity: 0.55,
          transparent: true,
          opacity: 0.65,
        })
      );
      if (unfolded || sim.manifoldShape === 0) ring.position.set(1.35, 0, 0);
      dynamicGroup.add(ring);
      halo = ring;
    }

    const header = createSubBloomLabelSprite(`${sim.embedName} + ${sim.clusterName}`, {
      subtext: `Silhouette ${sim.silhouette} · Trust ${sim.trustworthinessPct}% · ${sim.clusterStatus}`,
      accent: sim.clusterStatus === 'MANIFOLD CLEAN' ? '#34d399' : '#fb7185',
      scale: 0.84,
      maxWidth: 460,
    });
    header.position.set(0, 1.82, 0);
    dynamicGroup.add(header);

    state = { outliers, halo };
  }

  return {
    group: root,
    sync(sim) {
      rebuild(sim);
    },
    update(elapsed, reducedMotion = false) {
      if (reducedMotion) return;
      root.rotation.y = Math.sin(elapsed * 0.22) * 0.22;
      state.outliers.forEach((o, i) => {
        o.rotation.y = elapsed * (1.1 + i * 0.15);
      });
    },
    dispose() {
      disposeObject3D(root);
    },
  };
}
