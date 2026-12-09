/**
 * Bespoke 3D Renderer: Chunking Strategies & Overlap (`chunking-strategies`)
 * 3D Document Ribbon sliced into Child Chunks below elevated Parent-Document Frames + Overlap Bridges
 */
import * as THREE from 'three';
import { createSubBloomLabelSprite, disposeObject3D } from '../sharedPrimitives.js';

export function createChunkingStrategiesRenderer() {
  const group = new THREE.Group();

  const floor = new THREE.Mesh(
    new THREE.BoxGeometry(5.6, 0.06, 2.4),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.7, metalness: 0.2 })
  );
  floor.position.set(0, -1.05, 0);
  group.add(floor);

  // 6 child chunk blocks along bottom row
  const childChunks = [];
  for (let i = 0; i < 6; i += 1) {
    const chunk = new THREE.Mesh(
      new THREE.BoxGeometry(0.68, 0.34, 0.56),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0c4a6e, emissiveIntensity: 0.45 })
    );
    chunk.position.set(-2.05 + i * 0.82, -0.62, 0.15);
    group.add(chunk);
    childChunks.push(chunk);
  }

  // 5 overlap bridge bars between adjacent chunks
  const overlapBridges = [];
  for (let i = 0; i < 5; i += 1) {
    const bridge = new THREE.Mesh(
      new THREE.BoxGeometry(0.26, 0.16, 0.62),
      new THREE.MeshStandardMaterial({
        color: 0xfbbf24,
        emissive: 0x92400e,
        emissiveIntensity: 0.75,
        transparent: true,
        opacity: 0.82,
      })
    );
    bridge.position.set(-1.64 + i * 0.82, -0.62, 0.15);
    group.add(bridge);
    overlapBridges.push(bridge);
  }

  // 6 contextual header caps sitting atop child chunks
  const headerCaps = [];
  for (let i = 0; i < 6; i += 1) {
    const cap = new THREE.Mesh(
      new THREE.BoxGeometry(0.66, 0.1, 0.52),
      new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x065f46, emissiveIntensity: 0.8 })
    );
    cap.position.set(-2.05 + i * 0.82, -0.37, 0.15);
    group.add(cap);
    headerCaps.push(cap);
  }

  // 2 elevated Parent-Document container frames
  const parentFrames = [];
  for (let p = 0; p < 2; p += 1) {
    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(2.35, 0.42, 0.76),
      new THREE.MeshStandardMaterial({
        color: 0xf472b6,
        emissive: 0x831843,
        emissiveIntensity: 0.45,
        transparent: true,
        opacity: 0.45,
      })
    );
    frame.position.set(p === 0 ? -1.23 : 1.23, 0.42, -0.15);
    group.add(frame);
    parentFrames.push(frame);
  }

  let statusSprite = null;

  function sync(sim, stepIdx = 0) {
    if (!sim) return;
    const isBroken = sim.boundaryBreaks >= 50;
    const isParent = sim.strategy === 2;

    childChunks.forEach((m, i) => {
      const col = isBroken && i % 2 === 1 ? 0xfb7185 : isParent ? 0x38bdf8 : sim.strategy === 1 ? 0xa78bfa : 0xfbbf24;
      m.material.color.setHex(col);
      m.material.emissiveIntensity = stepIdx <= 1 ? 0.85 : 0.42;
      m.scale.x = sim.chunkSize >= 768 ? 1.15 : sim.chunkSize <= 256 ? 0.82 : 0.96;
    });

    overlapBridges.forEach((b) => {
      b.visible = sim.overlapPct > 0;
      b.scale.x = Math.max(0.4, sim.overlapPct / 15);
    });

    headerCaps.forEach((c) => {
      c.visible = sim.headerInject === 1;
      c.material.emissiveIntensity = stepIdx === 2 ? 0.95 : 0.55;
    });

    parentFrames.forEach((f) => {
      f.visible = isParent;
      f.material.emissiveIntensity = stepIdx === 3 ? 0.9 : 0.4;
    });

    if (statusSprite) {
      group.remove(statusSprite);
      disposeObject3D(statusSprite);
    }
    statusSprite = createSubBloomLabelSprite(`${sim.statusLabel} · ${sim.retrievalRecallPct}%`, {
      subtext: `Mid-Cuts ${sim.boundaryBreaks}% · ${sim.chunkSize} tok · Overlap ${sim.overlapPct}%`,
      accent: isBroken ? '#fb7185' : sim.retrievalRecallPct >= 95 ? '#34d399' : '#f472b6',
      scale: 0.78,
    });
    statusSprite.position.set(0, 1.38, 0);
    group.add(statusSprite);
  }

  function update(elapsed, reducedMotion = false) {
    const amp = reducedMotion ? 0.15 : 1.0;
    group.rotation.y = Math.sin(elapsed * 0.25) * 0.14 * amp;
    parentFrames.forEach((f, idx) => {
      if (f.visible) f.position.y = 0.42 + Math.sin(elapsed * 1.8 + idx * 1.3) * 0.06 * amp;
    });
  }

  function dispose() {
    disposeObject3D(group);
  }

  return { group, sync, update, dispose };
}
