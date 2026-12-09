/**
 * Bespoke 3D Topic Renderer #2 (Wave 2 Flagship):
 * Scaled Dot-Product & Multi-Head Attention (`transformers-attention/scaled-dot-product-attention`)
 *
 * Visualizes:
 * - Left Query (Q) token crystals & Back Key (K) token crystals
 * - Elevated N×N 3D Softmax Attention Weight Matrix (bars rising by exact weight a_{i,j},
 *   obsidian masked upper triangle when causalMask=true, warning pulse if unscaled!)
 * - Orbiting Multi-Head Attention Halo Rings (count = numHeads!)
 * - Right Value (V) → Context Output (A·V) ribbon beams
 */

import * as THREE from 'three';
import { createSubBloomLabelSprite, disposeObject3D } from '../sharedPrimitives.js';

export function createScaledAttentionRenderer() {
  const root = new THREE.Group();
  let dynamicGroup = null;
  let animState = {
    headRings: [],
    attentionPulses: [],
    saturated: false,
  };

  function rebuild(sim, stepIndex = 0) {
    if (dynamicGroup) {
      root.remove(dynamicGroup);
      disposeObject3D(dynamicGroup);
    }
    dynamicGroup = new THREE.Group();
    root.add(dynamicGroup);

    const step = sim?.steps?.[stepIndex] || sim?.steps?.[0] || { visualPhase: 'softmax' };
    const phase = step.visualPhase || 'softmax';
    const n = sim.seqLen || 5;
    const spacing = 0.56;
    const half = ((n - 1) * spacing) / 2;

    const headRings = [];
    const attentionPulses = [];

    // 1. N×N 3D Softmax Attention Matrix Stage (centered)
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(n * spacing + 0.35, 0.08, n * spacing + 0.35),
      new THREE.MeshStandardMaterial({
        color: 0x0f172a,
        roughness: 0.45,
        metalness: 0.35,
      })
    );
    board.position.set(0, -0.78, 0);
    dynamicGroup.add(board);

    const qPositions = [];
    const vPositions = [];

    for (let i = 0; i < n; i += 1) {
      const z = -half + i * spacing;

      // Query token crystal on left flank
      const qMesh = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.14, 0),
        new THREE.MeshStandardMaterial({
          color: 0x38bdf8,
          emissive: 0x0ea5e9,
          emissiveIntensity: phase === 'project' || phase === 'scores' ? 0.78 : 0.32,
          roughness: 0.22,
        })
      );
      qMesh.position.set(-half - 0.85, -0.32, z);
      dynamicGroup.add(qMesh);
      qPositions.push(qMesh.position.clone());

      // Key token crystal along back flank
      const kMesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.2, 0.2, 0.2),
        new THREE.MeshStandardMaterial({
          color: 0xa78bfa,
          emissive: 0x8b5cf6,
          emissiveIntensity: phase === 'project' || phase === 'scores' ? 0.75 : 0.3,
          roughness: 0.24,
        })
      );
      kMesh.position.set(-half + i * spacing, -0.32, -half - 0.82);
      dynamicGroup.add(kMesh);

      // Value -> Context Output crystal on right flank
      const vMesh = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.15, 0),
        new THREE.MeshStandardMaterial({
          color: 0x34d399,
          emissive: 0x10b981,
          emissiveIntensity: phase === 'output' ? 0.88 : 0.28,
          roughness: 0.24,
        })
      );
      vMesh.position.set(half + 0.88, -0.25 + (i % 2) * 0.12, z);
      dynamicGroup.add(vMesh);
      vPositions.push(vMesh.position.clone());

      for (let j = 0; j < n; j += 1) {
        const x = -half + j * spacing;
        const masked = sim.causalMask && j > i;
        const w = sim.weights?.[i]?.[j] ?? 0;

        if (masked) {
          const voidTile = new THREE.Mesh(
            new THREE.BoxGeometry(0.36, 0.04, 0.36),
            new THREE.MeshStandardMaterial({
              color: 0x1e1b4b,
              emissive: phase === 'mask' ? 0xfb7185 : 0x000000,
              emissiveIntensity: phase === 'mask' ? 0.45 : 0,
              transparent: true,
              opacity: 0.42,
            })
          );
          voidTile.position.set(x, -0.71, z);
          dynamicGroup.add(voidTile);
          continue;
        }

        const barH = Math.max(0.08, w * 1.95);
        const col = new THREE.Color().setHSL(
          sim.softmaxSaturated ? 0.94 : 0.78 - w * 0.26,
          0.88,
          0.45 + w * 0.24
        );
        const bar = new THREE.Mesh(
          new THREE.BoxGeometry(0.34, barH, 0.34),
          new THREE.MeshStandardMaterial({
            color: col,
            emissive: col,
            emissiveIntensity:
              phase === 'softmax' || phase === 'scale'
                ? 0.35 + w * 0.85
                : 0.18 + w * 0.45,
            roughness: 0.24,
            metalness: 0.2,
          })
        );
        bar.position.set(x, -0.74 + barH * 0.5, z);
        dynamicGroup.add(bar);

        // Attention flow spline from dominant weights toward Value/Output column
        if (w >= 0.28 && (phase === 'softmax' || phase === 'output')) {
          const start = new THREE.Vector3(x, -0.74 + barH, z);
          const end = vPositions[i] || new THREE.Vector3(half + 0.88, -0.2, z);
          const mid = start.clone().add(end).multiplyScalar(0.5);
          mid.y += 0.45;
          const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
          dynamicGroup.add(
            new THREE.Line(
              new THREE.BufferGeometry().setFromPoints(curve.getPoints(18)),
              new THREE.LineBasicMaterial({ color: col, transparent: true, opacity: 0.65 })
            )
          );
          const bead = new THREE.Mesh(
            new THREE.SphereGeometry(0.048, 10, 10),
            new THREE.MeshBasicMaterial({ color: 0xfde68a })
          );
          dynamicGroup.add(bead);
          attentionPulses.push({ curve, bead, offset: (i * n + j) * 0.11 });
        }
      }
    }

    // 2. Multi-Head Orbital Halos (one translucent ring per head up to 8!)
    const heads = Math.max(1, Math.min(8, sim.numHeads || 4));
    for (let h = 0; h < heads; h += 1) {
      const r = 1.65 + h * 0.13;
      const hue = 0.56 + (h / Math.max(1, heads)) * 0.34;
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(r, 0.011, 8, 64),
        new THREE.MeshBasicMaterial({
          color: new THREE.Color().setHSL(hue % 1, 0.85, 0.62),
          transparent: true,
          opacity: 0.38,
        })
      );
      ring.rotation.set(Math.PI * 0.48 + (h - heads / 2) * 0.14, h * 0.3, 0);
      ring.position.y = 0.05;
      dynamicGroup.add(ring);
      headRings.push(ring);
    }

    // 3. Sub-bloom Floating Labels
    const titleLbl = createSubBloomLabelSprite(
      sim.applyScale ? `softmax(QKᵀ / √${sim.dK}) · V` : '⚠ UNSCALED QKᵀ · V',
      {
        subtext: `${heads} heads · H=${sim.avgEntropy}b · KV ${sim.kvCacheBytesPerToken}B/tok`,
        accent: sim.softmaxSaturated ? '#fb7185' : '#e879f9',
        scale: 0.94,
        maxWidth: 380,
      }
    );
    titleLbl.position.set(0, 1.72, 0);
    dynamicGroup.add(titleLbl);

    const qLbl = createSubBloomLabelSprite('Queries Q', { accent: '#38bdf8', scale: 0.72 });
    qLbl.position.set(-half - 0.88, 0.42, 0);
    dynamicGroup.add(qLbl);

    const vLbl = createSubBloomLabelSprite('Context A·V', { accent: '#34d399', scale: 0.72 });
    vLbl.position.set(half + 0.9, 0.48, 0);
    dynamicGroup.add(vLbl);

    animState = {
      headRings,
      attentionPulses,
      saturated: sim.softmaxSaturated,
    };
  }

  return {
    group: root,
    sync(sim, stepIndex) {
      rebuild(sim, stepIndex);
    },
    update(elapsed, reducedMotion = false) {
      const rate = reducedMotion ? 0.12 : 1.0;
      animState.headRings.forEach((ring, idx) => {
        ring.rotation.z = elapsed * (0.28 + idx * 0.05) * (idx % 2 === 0 ? 1 : -1) * rate;
      });
      for (const p of animState.attentionPulses) {
        const t = (elapsed * 0.56 * rate + p.offset) % 1;
        p.curve.getPoint(t, p.bead.position);
      }
      if (!reducedMotion) {
        root.rotation.y = Math.sin(elapsed * 0.24) * 0.16;
      }
    },
    dispose() {
      disposeObject3D(root);
    },
  };
}
