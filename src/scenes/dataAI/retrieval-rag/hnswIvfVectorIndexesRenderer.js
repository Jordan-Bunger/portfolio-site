/**
 * Bespoke 3D Renderer: HNSW & IVF-PQ Vector Indexes (`hnsw-ivf-vector-indexes`)
 * 3 Stacked HNSW Skip-List Proximity Layers + Animated Greedy Descent Beam + 128 GB RAM Pillar
 */
import * as THREE from 'three';
import { createSubBloomLabelSprite, disposeObject3D } from '../sharedPrimitives.js';

export function createHnswIvfRenderer() {
  const group = new THREE.Group();

  // 3 HNSW Skip-List Layers (Layer 2 sparse top -> Layer 1 mid -> Layer 0 dense base)
  const layerY = [0.75, 0.0, -0.78];
  const layerCounts = [3, 6, 12];
  const layerGroups = [];

  for (let l = 0; l < 3; l += 1) {
    const lg = new THREE.Group();
    const plate = new THREE.Mesh(
      new THREE.BoxGeometry(3.4, 0.04, 2.0),
      new THREE.MeshStandardMaterial({
        color: l === 0 ? 0xf472b6 : l === 1 ? 0xa78bfa : 0x38bdf8,
        transparent: true,
        opacity: 0.16,
      })
    );
    plate.position.set(-0.45, layerY[l], 0);
    lg.add(plate);

    const cnt = layerCounts[l];
    for (let i = 0; i < cnt; i += 1) {
      const a = (i / cnt) * Math.PI * 2 + l * 0.5;
      const r = l === 0 ? 0.95 : l === 1 ? 1.15 : 1.25;
      const node = new THREE.Mesh(
        new THREE.SphereGeometry(l === 0 ? 0.12 : 0.085, 10, 10),
        new THREE.MeshStandardMaterial({
          color: l === 0 ? 0xf472b6 : l === 1 ? 0xa78bfa : 0x38bdf8,
          emissive: 0x1e293b,
          emissiveIntensity: 0.55,
        })
      );
      node.position.set(-0.45 + Math.cos(a) * r, layerY[l] + 0.08, Math.sin(a) * r * 0.58);
      lg.add(node);
    }
    group.add(lg);
    layerGroups.push(lg);
  }

  // Greedy descent path glowing curve
  const walkPts = [
    new THREE.Vector3(-1.35, 0.85, 0.35),
    new THREE.Vector3(0.45, 0.85, -0.25),
    new THREE.Vector3(0.45, 0.08, -0.25),
    new THREE.Vector3(-0.15, 0.08, 0.45),
    new THREE.Vector3(-0.15, -0.7, 0.45),
    new THREE.Vector3(0.55, -0.7, 0.25),
  ];
  const walkLine = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(walkPts), 40, 0.035, 8, false),
    new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x059669, emissiveIntensity: 0.95 })
  );
  group.add(walkLine);

  const probeOrb = new THREE.Mesh(
    new THREE.SphereGeometry(0.13, 12, 12),
    new THREE.MeshStandardMaterial({ color: 0xfde68a, emissive: 0xfbbf24, emissiveIntensity: 1.0 })
  );
  group.add(probeOrb);

  // Right-side 128 GB RAM bar + ceiling marker
  const ramBar = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 1.0, 0.42),
    new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x065f46, emissiveIntensity: 0.55 })
  );
  ramBar.position.set(2.15, -0.45, 0);
  group.add(ramBar);

  const ramCap = new THREE.Mesh(
    new THREE.BoxGeometry(0.62, 0.04, 0.62),
    new THREE.MeshStandardMaterial({ color: 0xfb7185, emissive: 0xbe123c, emissiveIntensity: 0.9 })
  );
  ramCap.position.set(2.15, 0.45, 0);
  group.add(ramCap);

  const walkCurve = new THREE.CatmullRomCurve3(walkPts);
  let statusSprite = null;

  function sync(sim) {
    if (!sim) return;
    layerGroups[0].visible = sim.indexType === 2;
    layerGroups[1].visible = sim.indexType >= 1;
    walkLine.visible = sim.indexType === 2;
    walkLine.material.color.setHex(sim.recallAt10 >= 94 ? 0x34d399 : 0xfbbf24);

    const ramH = Math.max(0.2, Math.min(2.35, (sim.ramGb / 128) * 1.45));
    ramBar.scale.y = ramH;
    ramBar.position.y = -1.0 + ramH * 0.5;
    ramBar.material.color.setHex(sim.ramOom ? 0xfb7185 : 0x34d399);
    ramBar.material.emissive.setHex(sim.ramOom ? 0xbe123c : 0x065f46);

    if (statusSprite) {
      group.remove(statusSprite);
      disposeObject3D(statusSprite);
    }
    statusSprite = createSubBloomLabelSprite(`${sim.statusLabel} · ${sim.latencyMs} ms`, {
      subtext: `Recall@10 ${sim.recallAt10}% · RAM ${sim.ramGb} / 128 GB · ${sim.corpusM}M vecs`,
      accent: sim.ramOom || sim.latencyMs > 100 ? '#fb7185' : sim.statusLabel === 'HNSW-SQ8 OPTIMAL' ? '#34d399' : '#f472b6',
      scale: 0.78,
    });
    statusSprite.position.set(0, 1.48, 0);
    group.add(statusSprite);
  }

  function update(elapsed, reducedMotion = false) {
    const amp = reducedMotion ? 0.15 : 1.0;
    group.rotation.y = Math.sin(elapsed * 0.24) * 0.16 * amp;
    const t = (elapsed * (reducedMotion ? 0.08 : 0.35)) % 1;
    walkCurve.getPointAt(t, probeOrb.position);
  }

  function dispose() {
    disposeObject3D(group);
  }

  return { group, sync, update, dispose };
}
