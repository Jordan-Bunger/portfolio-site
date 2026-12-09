/**
 * Bespoke 3D Renderer: KV-Cache & Memory Bandwidth (`kv-cache-memory-bottlenecks`)
 * 3D GPU Roofline Plateau (HBM Bandwidth Ramp + Tensor Core Ceiling) + Stacked HBM Banks
 */
import * as THREE from 'three';
import { createSubBloomLabelSprite, disposeObject3D } from '../sharedPrimitives.js';

export function createKvCacheBottlenecksRenderer() {
  const group = new THREE.Group();

  const floor = new THREE.Mesh(
    new THREE.BoxGeometry(5.6, 0.06, 2.6),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.7, metalness: 0.25 })
  );
  floor.position.set(0, -1.1, 0);
  group.add(floor);

  // Roofline diagonal ramp (Memory-Bound slope) + flat compute ceiling
  const rampPts = [
    new THREE.Vector3(-2.5, -0.95, 0),
    new THREE.Vector3(0.1, 0.85, 0),
    new THREE.Vector3(2.4, 0.85, 0),
  ];
  const roofCurve = new THREE.CatmullRomCurve3(rampPts);
  const roofTube = new THREE.Mesh(
    new THREE.TubeGeometry(roofCurve, 32, 0.055, 10, false),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.7 })
  );
  group.add(roofTube);

  const shape = new THREE.Shape();
  shape.moveTo(-2.5, -0.95);
  shape.lineTo(0.1, 0.85);
  shape.lineTo(2.4, 0.85);
  shape.lineTo(2.4, -0.95);
  shape.closePath();
  const wall = new THREE.Mesh(
    new THREE.ShapeGeometry(shape),
    new THREE.MeshStandardMaterial({
      color: 0x1e3a8a,
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
    })
  );
  group.add(wall);

  const beacon = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 18, 18),
    new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x059669, emissiveIntensity: 0.95 })
  );
  group.add(beacon);

  const weightsBlock = new THREE.Mesh(
    new THREE.BoxGeometry(0.7, 0.45, 0.55),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0c4a6e, emissiveIntensity: 0.5 })
  );
  weightsBlock.position.set(-1.95, -0.82, -0.75);
  group.add(weightsBlock);

  const kvBlock = new THREE.Mesh(
    new THREE.BoxGeometry(0.7, 0.6, 0.55),
    new THREE.MeshStandardMaterial({ color: 0xe879f9, emissive: 0x701a75, emissiveIntensity: 0.55 })
  );
  kvBlock.position.set(-1.95, -0.25, -0.75);
  group.add(kvBlock);

  const vramCap = new THREE.Mesh(
    new THREE.BoxGeometry(0.95, 0.04, 0.78),
    new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xb45309, emissiveIntensity: 0.85 })
  );
  vramCap.position.set(-1.95, 0.75, -0.75);
  group.add(vramCap);

  let targetBeacon = new THREE.Vector3(-1.2, -0.1, 0.18);
  let alertMode = false;
  let statusSprite = null;

  function sync(sim) {
    if (!sim) return;
    alertMode = !sim.kvCacheOn || !sim.fits80Gb;

    const aiFrac = Math.max(0.05, Math.min(1.0, Math.log2(Math.max(1, sim.arithIntensity) + 1) / 6.5));
    const bx = -2.35 + aiFrac * 2.55;
    const by = sim.kvCacheOn ? -0.85 + Math.min(1.0, sim.throughputTokS / 2200) * 1.65 : -0.82;
    targetBeacon.set(bx, by, 0.18);
    beacon.position.copy(targetBeacon);

    const bCol = !sim.kvCacheOn || !sim.fits80Gb
      ? 0xfb7185
      : sim.statusLabel === 'ROOFLINE OPTIMAL'
      ? 0x34d399
      : 0xfbbf24;
    beacon.material.color.setHex(bCol);
    beacon.material.emissive.setHex(bCol);

    const kvH = sim.kvCacheOn ? Math.max(0.12, Math.min(2.1, (sim.kvBytesGb / 66) * 1.32)) : 0.06;
    kvBlock.scale.y = kvH;
    kvBlock.position.y = -0.58 + kvH * 0.3;
    kvBlock.material.color.setHex(!sim.fits80Gb ? 0xfb7185 : sim.kvPrecision ? 0x34d399 : 0xe879f9);

    if (statusSprite) {
      group.remove(statusSprite);
      disposeObject3D(statusSprite);
    }
    statusSprite = createSubBloomLabelSprite(`${sim.statusLabel} · ${sim.throughputTokS} tok/s`, {
      subtext: `VRAM ${sim.totalVramGb} / 80 GB · AI ${sim.arithIntensity} F/B · ${sim.stepMs} ms`,
      accent: alertMode ? '#fb7185' : sim.statusLabel === 'ROOFLINE OPTIMAL' ? '#34d399' : '#fbbf24',
      scale: 0.78,
    });
    statusSprite.position.set(0, 1.45, 0);
    group.add(statusSprite);
  }

  function update(elapsed, reducedMotion = false) {
    const amp = reducedMotion ? 0.15 : 1.0;
    group.rotation.y = Math.sin(elapsed * 0.24) * 0.14 * amp;
    beacon.position.y = targetBeacon.y + Math.sin(elapsed * 2.5) * 0.04 * amp;
    beacon.scale.setScalar(1 + Math.sin(elapsed * (alertMode ? 7.0 : 3.2)) * 0.12 * amp);
  }

  function dispose() {
    disposeObject3D(group);
  }

  return { group, sync, update, dispose };
}
