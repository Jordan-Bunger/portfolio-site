/**
 * Bespoke 3D Renderer: Dense Bi-Encoders vs. BM25/SPLADE (`dense-vs-sparse-retrieval`)
 * Left: 3D L2 Dense Hypersphere · Right: Sparse BM25 IDF Term Towers · Center: Dual Fusion Arcs
 */
import * as THREE from 'three';
import { createSubBloomLabelSprite, disposeObject3D } from '../sharedPrimitives.js';

export function createDenseVsSparseRenderer() {
  const group = new THREE.Group();

  // Left: L2 Hypersphere shell + semantic embedding dots
  const sphere = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.92, 1),
    new THREE.MeshStandardMaterial({
      color: 0xf472b6,
      emissive: 0x831843,
      emissiveIntensity: 0.35,
      wireframe: true,
      transparent: true,
      opacity: 0.6,
    })
  );
  sphere.position.set(-1.55, 0.0, 0);
  group.add(sphere);

  const vecOrbs = [];
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2;
    const b = Math.sin(i * 1.7) * 0.48;
    const orb = new THREE.Mesh(
      new THREE.SphereGeometry(0.095, 12, 12),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.75 })
    );
    orb.position.set(-1.55 + Math.cos(a) * 0.68, b, Math.sin(a) * 0.68);
    group.add(orb);
    vecOrbs.push(orb);
  }

  // Right: Sparse BM25 / SPLADE Inverted-Index IDF Towers
  const sparseTowers = [];
  for (let i = 0; i < 6; i += 1) {
    const h = i === 2 ? 1.55 : 0.45 + (i % 3) * 0.32;
    const tower = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, h, 0.24),
      new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0x92400e, emissiveIntensity: 0.55 })
    );
    tower.position.set(0.85 + i * 0.34, -0.95 + h * 0.5, (i % 2 === 0 ? 1 : -1) * 0.22);
    group.add(tower);
    sparseTowers.push({ mesh: tower, baseH: h, isRareSku: i === 2 });
  }

  // Center fusion crystal (glows bright in Hybrid / SPLADE modes)
  const fusionCore = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.32, 0),
    new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x059669, emissiveIntensity: 0.85 })
  );
  fusionCore.position.set(0.0, 0.1, 0);
  group.add(fusionCore);

  let statusSprite = null;

  function sync(sim) {
    if (!sim) return;
    const denseActive = sim.retrieverMode === 1 || sim.retrieverMode === 3;
    const sparseActive = sim.retrieverMode === 0 || sim.retrieverMode === 2 || sim.retrieverMode === 3;
    const isHybrid = sim.retrieverMode === 3 || sim.retrieverMode === 2;

    sphere.material.opacity = denseActive ? 0.72 : 0.18;
    sphere.material.color.setHex(!sim.normCosine && denseActive ? 0xfb7185 : 0xf472b6);
    vecOrbs.forEach((o) => {
      o.material.opacity = denseActive ? 1.0 : 0.25;
      o.material.transparent = !denseActive;
    });

    sparseTowers.forEach(({ mesh, isRareSku }) => {
      mesh.material.color.setHex(
        !sparseActive ? 0x475569 : isRareSku ? 0x34d399 : 0xfbbf24
      );
      mesh.material.emissiveIntensity = sparseActive ? (isRareSku ? 0.95 : 0.5) : 0.08;
    });

    fusionCore.visible = isHybrid;
    fusionCore.material.color.setHex(sim.statusLabel === 'HYBRID OPTIMAL' ? 0x34d399 : 0xa78bfa);

    if (statusSprite) {
      group.remove(statusSprite);
      disposeObject3D(statusSprite);
    }
    statusSprite = createSubBloomLabelSprite(`${sim.statusLabel} · NDCG ${sim.ndcg10}`, {
      subtext: `Semantic ${sim.semanticRecallPct}% · Exact SKU ${sim.exactSkuPct}%`,
      accent: sim.statusLabel === 'HYBRID OPTIMAL' ? '#34d399' : sim.ndcg10 < 0.8 ? '#fb7185' : '#f472b6',
      scale: 0.78,
    });
    statusSprite.position.set(0, 1.42, 0);
    group.add(statusSprite);
  }

  function update(elapsed, reducedMotion = false) {
    const amp = reducedMotion ? 0.15 : 1.0;
    sphere.rotation.y = elapsed * 0.45 * amp;
    fusionCore.rotation.y = -elapsed * 1.1 * amp;
    fusionCore.position.y = 0.1 + Math.sin(elapsed * 2.4) * 0.07 * amp;
    group.rotation.y = Math.sin(elapsed * 0.22) * 0.14 * amp;
  }

  function dispose() {
    disposeObject3D(group);
  }

  return { group, sync, update, dispose };
}
