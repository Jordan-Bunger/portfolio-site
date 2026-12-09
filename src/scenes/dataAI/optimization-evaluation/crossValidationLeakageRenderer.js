/**
 * Bespoke 3D Topic Renderer: Cross-Validation & Data Leakage
 * (`optimization-evaluation/cross-validation-leakage`)
 *
 * 5 stacked 3D CV fold timelines contrasting causal expanding TimeSeriesSplit blocks
 * (blue Train → emerald future Val) against leaky Random K-Fold blocks with crimson
 * backward-in-time leak arcs + live CV vs. Prod Shock Gap towers.
 */

import * as THREE from 'three';
import { createSubBloomLabelSprite, disposeObject3D } from '../sharedPrimitives.js';

export function createCvLeakageRenderer() {
  const root = new THREE.Group();
  let dynamicGroup = null;
  let state = { leakArcs: [] };

  function rebuild(sim) {
    if (dynamicGroup) {
      root.remove(dynamicGroup);
      disposeObject3D(dynamicGroup);
    }
    dynamicGroup = new THREE.Group();
    root.add(dynamicGroup);

    const leakArcs = [];
    const folds = 4;
    const cols = 5;

    // Left: 4 Stacked 3D Fold Timelines
    for (let f = 0; f < folds; f += 1) {
      const y = 0.72 - f * 0.56;
      for (let c = 0; c < cols; c += 1) {
        const x = -2.35 + c * 0.62;
        let role = 'unused';
        if (sim.splitStrategy === 2) {
          // Strict Expanding TimeSeriesSplit: past = train, immediate next = val
          if (c <= f) role = 'train';
          else if (c === f + 1) role = 'val';
        } else {
          // Shuffled K-Fold: val sits BEFORE future train blocks!
          role = c === f ? 'val' : 'train';
        }

        if (role === 'unused') continue;
        const isFutureLeak = sim.splitLeak && role === 'train' && c > f;
        const col = isFutureLeak ? 0xfb7185 : role === 'val' ? 0x34d399 : 0x38bdf8;
        const box = new THREE.Mesh(
          new THREE.BoxGeometry(0.52, 0.34, 0.34),
          new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: isFutureLeak ? 0.72 : 0.45 })
        );
        box.position.set(x, y, 0);
        dynamicGroup.add(box);
      }

      // If leaky, add crimson backward leak arc from future train into past val
      if (sim.splitLeak && f < 3) {
        const start = new THREE.Vector3(-2.35 + (f + 1) * 0.62, y + 0.18, 0.2);
        const mid = new THREE.Vector3(-2.35 + (f + 0.5) * 0.62, y + 0.38, 0.42);
        const end = new THREE.Vector3(-2.35 + f * 0.62, y + 0.18, 0.2);
        const arc = new THREE.Mesh(
          new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(start, mid, end), 16, 0.025, 6, false),
          new THREE.MeshBasicMaterial({ color: 0xfb7185 })
        );
        dynamicGroup.add(arc);
        leakArcs.push(arc);
      }
    }

    const fLbl = createSubBloomLabelSprite(sim.splitStrategy === 2 ? 'Causal TimeSeriesSplit' : '⚠ Shuffled K-Fold', {
      accent: sim.splitLeak ? '#fb7185' : '#34d399',
      scale: 0.42,
      maxWidth: 220,
    });
    fLbl.position.set(-1.1, -1.32, 0);
    dynamicGroup.add(fLbl);

    // Right: Offline CV vs Live Prod AUC Towers (exposes Deployment Shock Gap!)
    const bars = [
      { label: `CV ${sim.reportedCvAuc}%`, val: sim.reportedCvAuc / 100, x: 1.25, col: sim.leakCount > 0 ? 0xf59e0b : 0x38bdf8 },
      { label: `Prod ${sim.trueProdAuc}%`, val: sim.trueProdAuc / 100, x: 2.05, col: sim.leakCount === 0 ? 0x34d399 : 0xfb7185 },
    ];
    for (const b of bars) {
      const h = Math.max(0.2, b.val * 2.1);
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.52, h, 0.52),
        new THREE.MeshStandardMaterial({ color: b.col, emissive: b.col, emissiveIntensity: 0.5 })
      );
      mesh.position.set(b.x, -1.0 + h / 2, 0);
      dynamicGroup.add(mesh);

      const bl = createSubBloomLabelSprite(b.label, {
        accent: `#${b.col.toString(16).padStart(6, '0')}`,
        scale: 0.38,
        maxWidth: 140,
      });
      bl.position.set(b.x, -1.0 + h + 0.24, 0);
      dynamicGroup.add(bl);
    }

    const header = createSubBloomLabelSprite(`Leakage Audit · ${sim.auditStatus}`, {
      subtext: `Offline CV ${sim.reportedCvAuc}% vs Prod ${sim.trueProdAuc}% · Shock Gap ${sim.shockGap}%`,
      accent: sim.leakCount === 0 ? '#34d399' : '#fb7185',
      scale: 0.84,
      maxWidth: 460,
    });
    header.position.set(0, 1.78, 0);
    dynamicGroup.add(header);

    state = { leakArcs };
  }

  return {
    group: root,
    sync(sim) {
      rebuild(sim);
    },
    update(elapsed, reducedMotion = false) {
      if (reducedMotion) return;
      root.rotation.y = Math.sin(elapsed * 0.2) * 0.16;
    },
    dispose() {
      disposeObject3D(root);
    },
  };
}
