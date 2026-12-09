/**
 * Bespoke 3D Renderer: BPE & Unigram Tokenization (`bpe-unigram-tokenization`)
 * 3D UTF-8 Byte-to-Subword Merge Pyramid, OOV <unk> warning shards & Fertility Context Bar
 */
import * as THREE from 'three';
import { createSubBloomLabelSprite, disposeObject3D } from '../sharedPrimitives.js';

export function createBpeTokenizationRenderer() {
  const group = new THREE.Group();

  const stage = new THREE.Mesh(
    new THREE.BoxGeometry(5.6, 0.08, 2.8),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.65, metalness: 0.25 })
  );
  stage.position.set(0, -1.05, 0);
  group.add(stage);

  // Bottom row: 12 UTF-8 byte/char tiles
  const byteTiles = [];
  for (let i = 0; i < 12; i += 1) {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.26, 0.42),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0c4a6e, emissiveIntensity: 0.4, roughness: 0.35 })
    );
    mesh.position.set(-2.2 + i * 0.4, -0.78, 0.35);
    group.add(mesh);
    byteTiles.push(mesh);
  }

  // Mid row: 6 merged subword pairs
  const pairBars = [];
  for (let i = 0; i < 6; i += 1) {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.68, 0.3, 0.46),
      new THREE.MeshStandardMaterial({ color: 0xe879f9, emissive: 0x701a75, emissiveIntensity: 0.45, roughness: 0.3 })
    );
    mesh.position.set(-2.0 + i * 0.8, -0.18, 0.1);
    group.add(mesh);
    pairBars.push(mesh);
  }

  // Top row: 3 high-frequency BPE super-tokens
  const topCapsules = [];
  for (let i = 0; i < 3; i += 1) {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(1.38, 0.36, 0.52),
      new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x065f46, emissiveIntensity: 0.5, roughness: 0.25 })
    );
    mesh.position.set(-1.6 + i * 1.6, 0.48, -0.15);
    group.add(mesh);
    topCapsules.push(mesh);
  }

  // OOV <unk> crimson shards (visible when Word-Level hits OOV)
  const unkShards = [];
  for (let i = 0; i < 4; i += 1) {
    const mesh = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.22, 0),
      new THREE.MeshStandardMaterial({ color: 0xfb7185, emissive: 0xbe123c, emissiveIntensity: 0.9, roughness: 0.2 })
    );
    mesh.position.set(-1.5 + i * 1.0, 1.05, 0.2);
    mesh.visible = false;
    group.add(mesh);
    unkShards.push(mesh);
  }

  // Right-side Fertility / Attention Cost meter pillar
  const meterPillar = new THREE.Mesh(
    new THREE.BoxGeometry(0.38, 1.0, 0.38),
    new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0x92400e, emissiveIntensity: 0.45, roughness: 0.3 })
  );
  meterPillar.position.set(2.55, -0.5, -0.35);
  group.add(meterPillar);

  let statusSprite = null;

  function sync(sim, stepIdx = 0) {
    if (!sim) return;

    const mergeDepth = sim.algo === 2 ? (sim.vocabK >= 128 ? 2 : 1) : 0;
    const isOov = sim.oovPct > 0;

    byteTiles.forEach((m, i) => {
      const col = isOov && i % 3 === 1 ? 0xfb7185 : sim.algo === 0 ? 0xfbbf24 : 0x38bdf8;
      m.material.color.setHex(col);
      m.material.emissiveIntensity = stepIdx <= 1 ? 0.85 : 0.32;
    });

    pairBars.forEach((m) => {
      m.visible = sim.algo === 2;
      m.material.emissiveIntensity = stepIdx === 2 ? 0.95 : 0.42;
      m.scale.y = mergeDepth >= 1 ? 1.05 : 0.7;
    });

    topCapsules.forEach((m) => {
      m.visible = sim.algo >= 1;
      m.material.color.setHex(isOov ? 0xfb7185 : mergeDepth >= 2 ? 0x34d399 : 0xa78bfa);
      m.material.emissiveIntensity = stepIdx >= 3 ? 0.88 : 0.4;
    });

    unkShards.forEach((s, i) => {
      s.visible = isOov && (i < 2 || sim.oovPct > 15);
    });

    const meterH = Math.max(0.3, Math.min(2.1, sim.fertility * 0.32));
    meterPillar.scale.y = meterH;
    meterPillar.position.y = -1.0 + meterH * 0.5;
    meterPillar.material.color.setHex(
      sim.fertility <= 1.45 && !isOov ? 0x34d399 : sim.fertility > 3.5 || isOov ? 0xfb7185 : 0xfbbf24
    );

    if (statusSprite) {
      group.remove(statusSprite);
      disposeObject3D(statusSprite);
    }
    statusSprite = createSubBloomLabelSprite(`${sim.statusLabel} · ${sim.fertility} tok/w`, {
      subtext: `Vocab ${sim.vocabK}K · OOV ${sim.oovPct}% · Digit Align ${sim.arithAccPct}%`,
      accent: isOov ? '#fb7185' : sim.fertility <= 1.45 ? '#34d399' : '#e879f9',
      scale: 0.78,
    });
    statusSprite.position.set(0, 1.45, 0);
    group.add(statusSprite);
  }

  function update(elapsed, reducedMotion = false) {
    const amp = reducedMotion ? 0.15 : 1.0;
    group.rotation.y = Math.sin(elapsed * 0.28) * 0.14 * amp;
    byteTiles.forEach((m, i) => {
      m.position.y = -0.78 + Math.sin(elapsed * 2.2 + i * 0.45) * 0.04 * amp;
    });
    topCapsules.forEach((m, i) => {
      m.position.y = 0.48 + Math.sin(elapsed * 1.9 + i * 0.9) * 0.05 * amp;
    });
    unkShards.forEach((s, i) => {
      if (s.visible) {
        s.rotation.y = elapsed * 2.1 * amp + i;
        s.position.y = 1.02 + Math.sin(elapsed * 4.0 + i) * 0.09 * amp;
      }
    });
  }

  function dispose() {
    disposeObject3D(group);
  }

  return { group, sync, update, dispose };
}
