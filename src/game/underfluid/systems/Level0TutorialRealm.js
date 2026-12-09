/**
 * Level0TutorialRealm — Isolated 3D Silicate Calibration Chamber (P11.2)
 *
 * Dedicated calm pocket realm that runs before Zone 1 (Sanctuary / Shallows)
 * so new players master every control strictly one-at-a-time with zero ambushes:
 *   1. Central Resonance Dummy (safe sparring target for Combo, Heavy, Parry, Lock-On, Drone Burst)
 *   2. Calibration Beacon Pedestal (Interact / Attune `[R]` / `[X]`)
 *   3. Glowing Cyan Training Droste Portal Ring (swim through for Strange-Loop momentum)
 *   4. Luminous depth grid & perimeter crystalline pillars bounding a 18m safe basin
 */

import * as THREE from 'three';
import { SparringDummy } from './NexusRealm.js';
import { createUnderfluidCausticsMaterial } from '../shaders/underfluidShaders.js';

export class Level0TutorialRealm {
  constructor() {
    this.group = new THREE.Group();
    this.group.visible = false;

    this.spawnPos = new THREE.Vector3(0, 0.2, 10.5);
    this.dummyPos = new THREE.Vector3(0, 0.2, -5.5);
    this.beaconPos = new THREE.Vector3(-6.2, -1.2, -2.0);
    this.portalPos = new THREE.Vector3(6.2, 1.4, -2.5);

    this.colliders = [];
    this.updrafts = [];
    this._portalCooldown = 0;

    this._buildEnvironment();
    this.dummy = new SparringDummy(this.dummyPos);
    this.dummy.name = 'Calibration Dummy';
    this.group.add(this.dummy.group);
  }

  _buildEnvironment() {
    // Calm calibration lighting
    const hemi = new THREE.HemisphereLight(0x7dd3fc, 0x082f49, 1.1);
    this.group.add(hemi);
    const key = new THREE.DirectionalLight(0xe0f2fe, 1.25);
    key.position.set(8, 16, 10);
    this.group.add(key);

    // Caustics floor disc
    const floorMat = createUnderfluidCausticsMaterial({
      baseColor: 0x061c2e,
      causticColor: 0x22d3ee,
      fogColor: 0x051a2b,
      fogDensity: 0.012,
    });
    this._floorMat = floorMat;
    const floor = new THREE.Mesh(new THREE.CylinderGeometry(19.5, 20.5, 1.2, 48), floorMat);
    floor.position.set(0, -4.6, 0);
    this.group.add(floor);

    // Concentric depth calibration rings
    for (const r of [5.5, 11, 16.5]) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(r, 0.045, 8, 64),
        new THREE.MeshBasicMaterial({
          color: 0x38bdf8,
          transparent: true,
          opacity: 0.28,
          toneMapped: false,
        })
      );
      ring.rotation.x = Math.PI * 0.5;
      ring.position.y = -3.92;
      this.group.add(ring);
    }

    // Perimeter crystalline guide pillars
    const pillarGeo = new THREE.CylinderGeometry(0.45, 0.65, 9.5, 6);
    const pillarMat = new THREE.MeshStandardMaterial({
      color: 0x0f2940,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.25,
      roughness: 0.35,
      metalness: 0.3,
    });
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const m = new THREE.Mesh(pillarGeo, pillarMat);
      m.position.set(Math.cos(a) * 18.2, 0.5, Math.sin(a) * 18.2);
      this.group.add(m);
    }

    // Calibration Beacon Pedestal (West)
    this.beaconGroup = new THREE.Group();
    this.beaconGroup.position.copy(this.beaconPos);
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(1.1, 1.4, 2.2, 6),
      new THREE.MeshStandardMaterial({
        color: 0x0e2a3c,
        emissive: 0x10b981,
        emissiveIntensity: 0.35,
        roughness: 0.3,
      })
    );
    base.position.y = -1.6;
    this.beaconGroup.add(base);
    this.beaconCrystal = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.72, 0),
      new THREE.MeshStandardMaterial({
        color: 0x34d399,
        emissive: 0x34d399,
        emissiveIntensity: 0.72,
        roughness: 0.2,
      })
    );
    this.beaconGroup.add(this.beaconCrystal);
    this.group.add(this.beaconGroup);

    // Training Droste Portal Ring (East)
    this.portalGroup = new THREE.Group();
    this.portalGroup.position.copy(this.portalPos);
    this.portalOuter = new THREE.Mesh(
      new THREE.TorusGeometry(2.35, 0.11, 12, 56),
      new THREE.MeshBasicMaterial({
        color: 0x22d3ee,
        transparent: true,
        opacity: 0.92,
        toneMapped: false,
      })
    );
    this.portalInner = new THREE.Mesh(
      new THREE.TorusGeometry(1.75, 0.055, 10, 48),
      new THREE.MeshBasicMaterial({
        color: 0x5eead4,
        transparent: true,
        opacity: 0.75,
        toneMapped: false,
      })
    );
    this.portalGroup.add(this.portalOuter, this.portalInner);
    this.group.add(this.portalGroup);
  }

  isNearBeacon(pos) {
    return pos.distanceTo(this.beaconPos) < 4.5;
  }

  checkDrostePortal(pos) {
    if (this._portalCooldown > 0) return false;
    if (pos.distanceTo(this.portalPos) < 2.55) {
      this._portalCooldown = 2.0;
      return true;
    }
    return false;
  }

  update(dt, elapsedTime, playerPos, { onTrainingPulse } = {}) {
    this._portalCooldown = Math.max(0, this._portalCooldown - dt);
    if (this._floorMat?.uniforms?.uTime) {
      this._floorMat.uniforms.uTime.value = elapsedTime;
    }
    if (this.beaconCrystal) {
      this.beaconCrystal.rotation.y = elapsedTime * 1.1;
      this.beaconCrystal.position.y = Math.sin(elapsedTime * 2.0) * 0.22;
    }
    if (this.portalOuter && this.portalInner) {
      this.portalOuter.rotation.z = elapsedTime * 0.65;
      this.portalInner.rotation.z = -elapsedTime * 1.05;
    }
    this.dummy.update(dt, elapsedTime, playerPos, onTrainingPulse);
  }

  dispose() {
    this.group.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
  }
}
