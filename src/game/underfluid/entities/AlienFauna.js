/**
 * AlienFauna — Non-Hostile Silicon-Based Shoals & Resonant Monolith NPC Checkpoint
 *
 *  - SiltDrifters: translucent trigonal crystalline shoal exhibiting flocking/parting behavior
 *  - ResonantMonolith: enigmatic non-humanoid crystalline obelisk serving as the
 *    souls-like attunement checkpoint (restores integrity & resets hostile patrols)
 */

import * as THREE from 'three';

export class AlienFauna {
  constructor() {
    this.group = new THREE.Group();
    this.monolithPos = new THREE.Vector3(0.0, -5.2, 17.5);
    this.drifters = [];
    this._attunePulse = 0;

    this._buildResonantMonolith();
    this._buildSiltDrifters();
  }

  _buildResonantMonolith() {
    const holder = new THREE.Group();
    holder.position.copy(this.monolithPos);

    // Tall faceted crystalline obelisk (non-humanoid checkpoint spire)
    this.spireMat = new THREE.MeshStandardMaterial({
      color: 0x0f293a,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.68,
      roughness: 0.18,
      metalness: 0.5,
    });
    const spire = new THREE.Mesh(new THREE.OctahedronGeometry(1.1, 0), this.spireMat);
    spire.scale.set(0.65, 2.8, 0.65);
    spire.position.y = 2.6;
    holder.add(spire);
    this.monolithSpire = spire;

    this.monolithRingMat = new THREE.MeshBasicMaterial({
      color: 0x5eead4,
      transparent: true,
      opacity: 0.72,
      toneMapped: false,
    });
    this.monolithRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.65, 0.04, 10, 48),
      this.monolithRingMat
    );
    this.monolithRing.rotation.x = Math.PI * 0.5;
    this.monolithRing.position.y = 2.4;
    holder.add(this.monolithRing);

    const light = new THREE.PointLight(0x38bdf8, 2.2, 16);
    light.position.set(0, 3.2, 0);
    holder.add(light);

    this.group.add(holder);
  }

  _buildSiltDrifters() {
    const geo = new THREE.TetrahedronGeometry(0.24, 0);
    const mat = new THREE.MeshStandardMaterial({
      color: 0x7dd3fc,
      emissive: 0x22d3ee,
      emissiveIntensity: 0.65,
      roughness: 0.25,
      transparent: true,
      opacity: 0.82,
    });

    for (let i = 0; i < 24; i += 1) {
      const mesh = new THREE.Mesh(geo, mat);
      const a = (i / 24) * Math.PI * 2;
      const r = 7 + Math.random() * 9;
      mesh.position.set(Math.cos(a) * r, -1.5 + Math.random() * 7.5, Math.sin(a) * r);
      this.group.add(mesh);
      this.drifters.push({
        mesh,
        vel: new THREE.Vector3(-Math.sin(a) * 2.2, 0, Math.cos(a) * 2.2),
        orbitRadius: r,
        preferredY: mesh.position.y,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  isPlayerNearMonolith(playerPos) {
    return playerPos.distanceTo(this.monolithPos) < 5.5;
  }

  triggerAttunePulse() {
    this._attunePulse = 1.0;
  }

  update(dt, elapsedTime, playerPos) {
    // Monolith harmonic hover & attunement pulse
    this._attunePulse = Math.max(0, this._attunePulse - dt * 1.1);
    this.monolithSpire.rotation.y = elapsedTime * 0.42;
    this.monolithSpire.position.y = 2.6 + Math.sin(elapsedTime * 1.4) * 0.24;
    this.monolithRing.rotation.z = -elapsedTime * 0.65;
    this.monolithRing.scale.setScalar(1 + this._attunePulse * 0.65);
    this.spireMat.emissiveIntensity = 0.65 + this._attunePulse * 1.6;

    // Gentle orbital boids-like shoal that parts around player
    for (const d of this.drifters) {
      const p = d.mesh.position;
      const toCenterAngle = Math.atan2(p.z, p.x);
      const tangentX = -Math.sin(toCenterAngle) * 3.2;
      const tangentZ = Math.cos(toCenterAngle) * 3.2;

      const curR = Math.hypot(p.x, p.z) || 1;
      const radialCorrection = (d.orbitRadius - curR) * 0.45;
      const pullX = (p.x / curR) * radialCorrection;
      const pullZ = (p.z / curR) * radialCorrection;
      const pullY = (d.preferredY + Math.sin(elapsedTime * 0.9 + d.phase) * 0.8 - p.y) * 0.8;

      d.vel.x += (tangentX + pullX - d.vel.x) * Math.min(1, dt * 1.8);
      d.vel.y += (pullY - d.vel.y) * Math.min(1, dt * 1.8);
      d.vel.z += (tangentZ + pullZ - d.vel.z) * Math.min(1, dt * 1.8);

      // Part smoothly away from player proximity
      const dx = p.x - playerPos.x;
      const dy = p.y - playerPos.y;
      const dz = p.z - playerPos.z;
      const distSq = dx * dx + dy * dy + dz * dz;
      if (distSq < 28 && distSq > 0.01) {
        const dist = Math.sqrt(distSq);
        const flee = ((5.3 - dist) / 5.3) * 9.5;
        d.vel.x += (dx / dist) * flee * dt;
        d.vel.y += (dy / dist) * flee * dt;
        d.vel.z += (dz / dist) * flee * dt;
      }

      p.addScaledVector(d.vel, dt);
      d.mesh.rotation.x += dt * 1.4;
      d.mesh.rotation.y += dt * 1.9;
    }
  }
}
