/**
 * Bespoke 3D Topic Renderer #3 (Wave 3 Flagship):
 * Hybrid Retrieval & RAG Pipeline (`retrieval-rag/hybrid-rag-pipeline`)
 *
 * Visualizes:
 * - Left 3D Multi-Layer HNSW Small-World Graph (Dense semantic space)
 * - Right 3D BM25 Lexical Inverted Index Pillars (Sparse exact-token space)
 * - Central Reciprocal Rank Fusion (RRF) Convergence Ring & Cross-Encoder Rerank Halo
 * - All 8 Corpus Document Crystals (D1–D8): luminous emerald/gold when relevant & retrieved
 *   in Top-K, crimson wireframe warning when distractor leaks into Top-K!
 */

import * as THREE from 'three';
import { createSubBloomLabelSprite, disposeObject3D } from '../sharedPrimitives.js';

export function createHybridRagRenderer() {
  const root = new THREE.Group();
  let dynamicGroup = null;
  let animState = {
    rrfRing: null,
    rerankHalo: null,
    flowBeads: [],
    docMeshes: [],
  };

  function rebuild(sim, stepIndex = 0) {
    if (dynamicGroup) {
      root.remove(dynamicGroup);
      disposeObject3D(dynamicGroup);
    }
    dynamicGroup = new THREE.Group();
    root.add(dynamicGroup);

    const step = sim?.steps?.[stepIndex] || sim?.steps?.[0] || { visualPhase: 'fuse' };
    const phase = step.visualPhase || 'fuse';
    const selectedIds = new Set((sim.selected || []).map((d) => d.id));

    const flowBeads = [];
    const docMeshes = [];

    // 1. Left Side: 3-Layer HNSW Small-World Vector Graph
    const hnswGroup = new THREE.Group();
    hnswGroup.position.set(-2.3, 0, 0);
    dynamicGroup.add(hnswGroup);

    [-0.75, 0, 0.75].forEach((ly, layerIdx) => {
      const plane = new THREE.Mesh(
        new THREE.RingGeometry(0.28, 0.72 - layerIdx * 0.12, 24),
        new THREE.MeshBasicMaterial({
          color: 0xa78bfa,
          transparent: true,
          opacity: phase === 'dense' ? 0.52 : 0.2,
          side: THREE.DoubleSide,
        })
      );
      plane.rotation.x = Math.PI / 2;
      plane.position.y = ly;
      hnswGroup.add(plane);
    });
    const hnswLbl = createSubBloomLabelSprite(`Dense HNSW (α=${sim.alpha.toFixed(2)})`, {
      subtext: `efSearch = ${sim.efSearch}`,
      accent: '#a78bfa',
      scale: 0.82,
    });
    hnswLbl.position.set(-2.3, 1.48, 0);
    dynamicGroup.add(hnswLbl);

    // 2. Right Side: BM25 Lexical Inverted Index Term Pillars
    const bm25Group = new THREE.Group();
    bm25Group.position.set(2.3, 0, 0);
    dynamicGroup.add(bm25Group);

    for (let k = 0; k < 5; k += 1) {
      const h = 0.45 + ((k * 7 + 3) % 5) * 0.22;
      const bar = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, h, 0.18),
        new THREE.MeshStandardMaterial({
          color: 0x22d3ee,
          emissive: 0x06b6d4,
          emissiveIntensity: phase === 'sparse' ? 0.72 : 0.25,
          roughness: 0.28,
        })
      );
      bar.position.set((k - 2) * 0.26, -0.5 + h * 0.5, ((k % 2) - 0.5) * 0.35);
      bm25Group.add(bar);
    }
    const bm25Lbl = createSubBloomLabelSprite(`Sparse BM25 (${(1 - sim.alpha).toFixed(2)})`, {
      subtext: 'Exact IDs & IDF Terms',
      accent: '#22d3ee',
      scale: 0.82,
    });
    bm25Lbl.position.set(2.3, 1.48, 0);
    dynamicGroup.add(bm25Lbl);

    // 3. Central RRF Fusion Ring + Cross-Encoder Rerank Gate
    const rrfRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.92, 0.026, 12, 60),
      new THREE.MeshBasicMaterial({
        color: 0xf472b6,
        transparent: true,
        opacity: phase === 'fuse' ? 0.92 : 0.48,
      })
    );
    rrfRing.rotation.x = Math.PI * 0.42;
    dynamicGroup.add(rrfRing);

    let rerankHalo = null;
    if (sim.rerankOn) {
      rerankHalo = new THREE.Mesh(
        new THREE.TorusGeometry(1.18, 0.018, 10, 64),
        new THREE.MeshBasicMaterial({
          color: 0xfbbf24,
          transparent: true,
          opacity: phase === 'rerank' ? 0.95 : 0.55,
        })
      );
      rerankHalo.rotation.set(-Math.PI * 0.36, 0.4, 0);
      dynamicGroup.add(rerankHalo);
    }

    // 4. All 8 Corpus Document Crystals positioned along the fusion manifold
    (sim.scored || []).forEach((doc, rankIdx) => {
      const inTopK = selectedIds.has(doc.id);
      const isGoodPick = inTopK && doc.relevant;
      const isDistractorLeak = inTopK && !doc.relevant;

      const colorHex = isGoodPick
        ? 0x34d399
        : isDistractorLeak
        ? 0xfb7185
        : doc.relevant
        ? 0xfbbf24
        : 0x475569;

      const mesh = new THREE.Mesh(
        new THREE.OctahedronGeometry(inTopK ? 0.19 : 0.12, 0),
        new THREE.MeshStandardMaterial({
          color: colorHex,
          emissive: colorHex,
          emissiveIntensity: inTopK ? 0.72 : 0.18,
          roughness: 0.24,
          metalness: 0.25,
          wireframe: isDistractorLeak,
        })
      );

      // Selected top-K docs rise into the grounded spotlight arc; unselected orbit outer perimeter
      if (inTopK) {
        const slot = rankIdx / Math.max(1, sim.topK - 1);
        mesh.position.set(-0.95 + slot * 1.9, 0.52 - Math.abs(slot - 0.5) * 0.32, 0.35);
      } else {
        const a = (rankIdx / 8) * Math.PI * 2 + 0.5;
        mesh.position.set(Math.cos(a) * 1.42, -0.78, Math.sin(a) * 1.05);
      }
      dynamicGroup.add(mesh);
      docMeshes.push({ mesh, inTopK, baseY: mesh.position.y });

      if (inTopK) {
        const dLbl = createSubBloomLabelSprite(`${doc.id} ${doc.relevant ? '✓' : '⚠'}`, {
          accent: isGoodPick ? '#34d399' : '#fb7185',
          scale: 0.56,
          maxWidth: 140,
        });
        dLbl.position.set(mesh.position.x, mesh.position.y + 0.32, mesh.position.z);
        dynamicGroup.add(dLbl);

        // Fusion splines from both Dense HNSW and Sparse BM25 into each Top-K crystal
        for (const srcX of [-2.2, 2.2]) {
          const start = new THREE.Vector3(srcX, 0, 0);
          const mid = start.clone().add(mesh.position).multiplyScalar(0.5);
          mid.y += 0.38;
          const curve = new THREE.QuadraticBezierCurve3(start, mid, mesh.position);
          dynamicGroup.add(
            new THREE.Line(
              new THREE.BufferGeometry().setFromPoints(curve.getPoints(18)),
              new THREE.LineBasicMaterial({
                color: srcX < 0 ? 0xa78bfa : 0x22d3ee,
                transparent: true,
                opacity: phase === 'fuse' || phase === 'emit' ? 0.72 : 0.32,
              })
            )
          );
          const bead = new THREE.Mesh(
            new THREE.SphereGeometry(0.045, 8, 8),
            new THREE.MeshBasicMaterial({ color: isGoodPick ? 0x34d399 : 0xfb7185 })
          );
          dynamicGroup.add(bead);
          flowBeads.push({ curve, bead, offset: (rankIdx * 0.21 + (srcX < 0 ? 0 : 0.5)) % 1 });
        }
      }
    });

    const centerLbl = createSubBloomLabelSprite(
      `RRF (k=${sim.rrfK}) ${sim.rerankOn ? '+ Rerank' : 'Only'}`,
      {
        subtext: `Recall@${sim.topK} ${Math.round(sim.recallAtK * 100)}% · ${sim.latencyMs}ms`,
        accent: sim.recallAtK >= 1 && sim.precisionAtK >= 1 ? '#34d399' : '#f472b6',
        scale: 0.92,
        maxWidth: 360,
      }
    );
    centerLbl.position.set(0, 1.62, 0);
    dynamicGroup.add(centerLbl);

    animState = { rrfRing, rerankHalo, flowBeads, docMeshes };
  }

  return {
    group: root,
    sync(sim, stepIndex) {
      rebuild(sim, stepIndex);
    },
    update(elapsed, reducedMotion = false) {
      const rate = reducedMotion ? 0.14 : 1.0;
      if (animState.rrfRing) {
        animState.rrfRing.rotation.z = elapsed * 0.45 * rate;
      }
      if (animState.rerankHalo) {
        animState.rerankHalo.rotation.z = -elapsed * 0.58 * rate;
      }
      animState.docMeshes.forEach((d, idx) => {
        if (!reducedMotion) {
          d.mesh.rotation.y = elapsed * (d.inTopK ? 0.9 : 0.35) + idx;
          d.mesh.position.y = d.baseY + Math.sin(elapsed * 2 + idx) * (d.inTopK ? 0.06 : 0.025);
        }
      });
      for (const b of animState.flowBeads) {
        const t = (elapsed * 0.5 * rate + b.offset) % 1;
        b.curve.getPoint(t, b.bead.position);
      }
    },
    dispose() {
      disposeObject3D(root);
    },
  };
}
