/**
 * Bespoke 3D Renderer: Feature Stores & Point-in-Time Joins (`feature-stores-pit-joins`)
 * Temporal ASOF Timeline + Causal `feature_ts <= label_ts` Barrier Plane + Leakage Arcs + Online Redis Cube
 */
import * as THREE from 'three';
import { createSubBloomLabelSprite, disposeObject3D } from '../sharedPrimitives.js';

export function createFeatureStoresPitRenderer() {
  const group = new THREE.Group();

  // Horizontal timeline rail
  const rail = new THREE.Mesh(
    new THREE.CylinderGeometry(0.04, 0.04, 4.0, 12),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0c4a6e, emissiveIntensity: 0.6 })
  );
  rail.rotation.z = Math.PI / 2;
  rail.position.set(0, -0.35, 0);
  group.add(rail);

  // Causal barrier plane at label_ts (x = 0.2)
  const barrierPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(1.5, 1.65),
    new THREE.MeshStandardMaterial({
      color: 0x34d399,
      emissive: 0x065f46,
      emissiveIntensity: 0.45,
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
    })
  );
  barrierPlane.rotation.y = Math.PI / 2;
  barrierPlane.position.set(0.2, 0.05, 0);
  group.add(barrierPlane);

  // Label timestamp anchor node
  const labelNode = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.24, 0),
    new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0x92400e, emissiveIntensity: 0.75 })
  );
  labelNode.position.set(0.2, -0.35, 0);
  group.add(labelNode);

  // Past feature snapshots (left of barrier: safe)
  const pastNodes = [-1.55, -1.0, -0.45].map((x) => {
    const m = new THREE.Mesh(
      new THREE.SphereGeometry(0.17, 16, 16),
      new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x065f46, emissiveIntensity: 0.65 })
    );
    m.position.set(x, 0.15, 0);
    group.add(m);
    return m;
  });

  // Future feature events (right of barrier: leak if joinType === 0!)
  const futureNodes = [0.85, 1.45].map((x) => {
    const m = new THREE.Mesh(
      new THREE.SphereGeometry(0.17, 16, 16),
      new THREE.MeshStandardMaterial({ color: 0xfb7185, emissive: 0x9f1239, emissiveIntensity: 0.75 })
    );
    m.position.set(x, 0.15, 0);
    group.add(m);
    return m;
  });

  // Future-leakage backward line
  const leakLine = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(1.45, 0.15, 0),
      new THREE.Vector3(0.85, 0.55, 0),
      new THREE.Vector3(0.2, -0.35, 0),
    ]),
    new THREE.LineBasicMaterial({ color: 0xfb7185 })
  );
  group.add(leakLine);

  // Safe ASOF line (latest past snapshot <= label_ts)
  const asofLine = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-0.45, 0.15, 0),
      new THREE.Vector3(-0.1, 0.45, 0),
      new THREE.Vector3(0.2, -0.35, 0),
    ]),
    new THREE.LineBasicMaterial({ color: 0x34d399 })
  );
  group.add(asofLine);

  // Online Redis feature store cube + TTL ring
  const redisCube = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, 0.46, 0.46),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.6 })
  );
  redisCube.position.set(1.55, -0.68, 0.45);
  group.add(redisCube);

  const ttlRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.36, 0.03, 12, 32),
    new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0x92400e, emissiveIntensity: 0.7 })
  );
  ttlRing.position.copy(redisCube.position);
  group.add(ttlRing);

  let statusSprite = null;

  function sync(sim) {
    if (!sim) return;

    const isPit = sim.joinType === 1;
    barrierPlane.material.color.setHex(isPit ? 0x34d399 : 0xfb7185);
    barrierPlane.material.opacity = isPit ? 0.34 : 0.12;
    leakLine.visible = !isPit;
    asofLine.visible = isPit;

    futureNodes.forEach((m) => {
      m.material.color.setHex(isPit ? 0x475569 : 0xfb7185);
      m.material.emissive.setHex(isPit ? 0x1e293b : 0x9f1239);
      m.scale.setScalar(isPit ? 0.72 : 1.18);
    });

    pastNodes.forEach((m, idx) => {
      const isSelected = isPit && idx === 2;
      m.material.color.setHex(isSelected ? 0x34d399 : 0x38bdf8);
      m.scale.setScalar(isSelected ? 1.2 : 0.9);
    });

    redisCube.material.color.setHex(sim.onlineOfflineSync ? 0x34d399 : 0xf59e0b);
    redisCube.material.emissive.setHex(sim.onlineOfflineSync ? 0x065f46 : 0x92400e);
    ttlRing.visible = sim.ttlGuard === 1;

    if (statusSprite) {
      group.remove(statusSprite);
      disposeObject3D(statusSprite);
    }
    statusSprite = createSubBloomLabelSprite(`${sim.statusLabel} · Prod AUC ${sim.prodAuc}`, {
      subtext: `Leak ${sim.futureLeakPct}% · Skew ${sim.skewDropPct}% · P99 ${sim.onlineP99Ms} ms`,
      accent: sim.statusLabel === 'PIT PARITY OPTIMAL' ? '#34d399' : !isPit ? '#fb7185' : '#fbbf24',
      scale: 0.78,
    });
    statusSprite.position.set(0, 1.5, 0);
    group.add(statusSprite);
  }

  function update(elapsed, reducedMotion = false) {
    const amp = reducedMotion ? 0.15 : 1.0;
    group.rotation.y = Math.sin(elapsed * 0.22) * 0.18 * amp;
    labelNode.rotation.y = elapsed * 1.1 * amp;
    ttlRing.rotation.x = elapsed * 1.4 * amp;
    ttlRing.rotation.y = elapsed * 0.9 * amp;
  }

  function dispose() {
    disposeObject3D(group);
  }

  return { group, sync, update, dispose };
}
