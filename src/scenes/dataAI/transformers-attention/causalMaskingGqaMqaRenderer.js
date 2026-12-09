/**
 * Bespoke 3D Renderer: Causal Masking, MQA & GQA (`causal-masking-gqa-mqa`)
 * Left: 3D Causal Lower-Triangular Mask Slab · Right: Query-to-KV Head Fan-In + 80 GB H100 VRAM Gauge
 */
import * as THREE from 'three';
import { createSubBloomLabelSprite, disposeObject3D } from '../sharedPrimitives.js';

export function createCausalGqaRenderer() {
  const group = new THREE.Group();

  // Left: 5x5 Causal mask grid
  const maskCells = [];
  const N = 5;
  for (let i = 0; i < N; i += 1) {
    for (let j = 0; j < N; j += 1) {
      const isUpper = j > i;
      const cell = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, 0.28, 0.14),
        new THREE.MeshStandardMaterial({
          color: isUpper ? 0x1e293b : 0x38bdf8,
          emissive: isUpper ? 0x000000 : 0x0369a1,
          emissiveIntensity: 0.45,
          roughness: 0.35,
          transparent: true,
          opacity: isUpper ? 0.22 : 0.92,
        })
      );
      cell.position.set(-2.25 + j * 0.32, 0.65 - i * 0.32, 0);
      group.add(cell);
      maskCells.push({ mesh: cell, isUpper });
    }
  }

  // Center-right: 8 Query head spheres fanning into up to 8 KV head pillars
  const qOrbs = [];
  const kvPillars = [];
  const beams = [];
  for (let q = 0; q < 8; q += 1) {
    const orb = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 12, 12),
      new THREE.MeshStandardMaterial({ color: 0xe879f9, emissive: 0x86198f, emissiveIntensity: 0.6 })
    );
    orb.position.set(0.15, 1.05 - q * 0.3, 0.15);
    group.add(orb);
    qOrbs.push(orb);

    const pillar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.11, 0.24, 12),
      new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x065f46, emissiveIntensity: 0.55 })
    );
    pillar.position.set(1.45, 1.05 - q * 0.3, -0.1);
    group.add(pillar);
    kvPillars.push(pillar);

    const lineGeo = new THREE.BufferGeometry().setFromPoints([orb.position.clone(), pillar.position.clone()]);
    const line = new THREE.Line(
      lineGeo,
      new THREE.LineBasicMaterial({ color: 0xa78bfa, transparent: true, opacity: 0.7 })
    );
    group.add(line);
    beams.push(line);
  }

  // Far-right: 80 GB H100 VRAM column + red 80 GB cap marker
  const vramBar = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 1.0, 0.42),
    new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x065f46, emissiveIntensity: 0.5 })
  );
  vramBar.position.set(2.45, -0.5, 0);
  group.add(vramBar);

  const capLine = new THREE.Mesh(
    new THREE.BoxGeometry(0.62, 0.04, 0.62),
    new THREE.MeshStandardMaterial({ color: 0xfb7185, emissive: 0xbe123c, emissiveIntensity: 0.9 })
  );
  capLine.position.set(2.45, 0.35, 0);
  group.add(capLine);

  let state = { fits80Gb: true };
  let statusSprite = null;

  function sync(sim, stepIdx = 0) {
    if (!sim) return;
    state = { fits80Gb: sim.fits80Gb };

    maskCells.forEach(({ mesh, isUpper }) => {
      if (isUpper) {
        mesh.material.color.setHex(sim.futureLeak ? 0xfb7185 : 0x1e293b);
        mesh.material.emissive.setHex(sim.futureLeak ? 0xbe123c : 0x000000);
        mesh.material.emissiveIntensity = sim.futureLeak ? 0.95 : 0.0;
        mesh.material.opacity = sim.futureLeak ? 0.9 : 0.16;
      } else {
        mesh.material.color.setHex(0x38bdf8);
        mesh.material.emissiveIntensity = stepIdx === 2 ? 0.85 : 0.4;
      }
    });

    const visKv = sim.kvHeads >= 32 ? 8 : sim.kvHeads >= 8 ? 4 : sim.kvHeads >= 4 ? 2 : 1;
    const kvPositions = [];
    for (let k = 0; k < 8; k += 1) {
      const active = k < visKv;
      kvPillars[k].visible = active;
      if (active) {
        const y = visKv === 1 ? 0.0 : 0.95 - (k / Math.max(1, visKv - 1)) * 1.9;
        kvPillars[k].position.y = y;
        kvPillars[k].material.color.setHex(visKv === 1 ? 0xfbbf24 : visKv <= 4 ? 0x34d399 : 0x38bdf8);
        kvPillars[k].scale.setScalar(visKv === 1 ? 1.35 : 1.05);
        kvPositions.push(kvPillars[k].position.clone());
      }
    }

    for (let q = 0; q < 8; q += 1) {
      const targetIdx = Math.min(visKv - 1, Math.floor((q / 8) * visKv));
      const posAttr = beams[q].geometry.attributes.position;
      const dst = kvPositions[targetIdx];
      posAttr.setXYZ(1, dst.x, dst.y, dst.z);
      posAttr.needsUpdate = true;
    }

    const vramH = Math.max(0.25, Math.min(2.4, (sim.totalVramGb / 80) * 1.4));
    vramBar.scale.y = vramH;
    vramBar.position.y = -1.05 + vramH * 0.5;
    vramBar.material.color.setHex(sim.fits80Gb ? 0x34d399 : 0xfb7185);
    vramBar.material.emissive.setHex(sim.fits80Gb ? 0x065f46 : 0xbe123c);

    if (statusSprite) {
      group.remove(statusSprite);
      disposeObject3D(statusSprite);
    }
    statusSprite = createSubBloomLabelSprite(`${sim.statusLabel} · ${sim.kvCompressionX}× KV`, {
      subtext: `KV ${sim.kvVramGb} GB · Total ${sim.totalVramGb} / 80 GB · Δ ${sim.qualityDelta}%`,
      accent: sim.futureLeak || !sim.fits80Gb ? '#fb7185' : '#34d399',
      scale: 0.78,
    });
    statusSprite.position.set(0, 1.55, 0);
    group.add(statusSprite);
  }

  function update(elapsed, reducedMotion = false) {
    const amp = reducedMotion ? 0.15 : 1.0;
    group.rotation.y = Math.sin(elapsed * 0.25) * 0.15 * amp;
    qOrbs.forEach((orb, idx) => {
      orb.scale.setScalar(1 + Math.sin(elapsed * 3.0 + idx * 0.5) * 0.08 * amp);
    });
    vramBar.material.emissiveIntensity = !state.fits80Gb
      ? 0.65 + Math.sin(elapsed * 6.0) * 0.3 * amp
      : 0.45;
  }

  function dispose() {
    disposeObject3D(group);
  }

  return { group, sync, update, dispose };
}
