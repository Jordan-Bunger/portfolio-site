/**
 * NexusRealm — *The Crystalline Nexus* Isolated 3D Safe Zone (Pocket Realm)
 *
 * Calm bioluminescent silicate sanctuary featuring:
 *   1. Central Skill Lattice Pedestal (hosts the interactive 3D SkillLattice3D)
 *   2. West Sparring Resonance Dummy (safe Piezo-Deflect parry pulse drills + overhead Mini Droste Ring)
 *   3. North Waypoint Conduit Portal (fast travel to discovered zones + Boss Echo + Endless Depth)
 *   4. East Resonant Archivist NPC (friendly alien sage speaking XenoLang with progressive lore)
 *   5. Peaceful drifting bioluminescent fauna & crystal lantern garden
 */

import * as THREE from 'three';
import { createSilicateMaterial, createUnderfluidCausticsMaterial } from '../shaders/underfluidShaders.js';

export class SparringDummy {
  constructor(homePos) {
    this.id = 'nexus-sparring-dummy';
    this.speciesId = 'sentinel';
    this.name = 'Resonance Dummy';
    this.isDummy = true;
    this.shardReward = 0;

    this.homePos = homePos.clone();
    this.position = homePos.clone();
    this.maxIntegrity = 9999;
    this.integrity = 9999;
    this.hitRadius = 1.9;
    this.alive = true;

    this.state = 'IDLE'; // IDLE | TELEGRAPH | PULSE | STAGGERED
    this.stateTimer = 2.0;
    this.hitFlash = 0;
    this.pulseRadius = 0;
    this.pulseHit = false;

    this.group = new THREE.Group();
    this.group.position.copy(this.position);

    this.mat = createSilicateMaterial({
      coreColor: 0x0b2538,
      rimColor: 0x38bdf8,
      telegraphColor: 0xfde047,
      fresnelPower: 2.0,
    });

    this.core = new THREE.Mesh(new THREE.OctahedronGeometry(1.15, 0), this.mat);
    this.core.scale.set(0.95, 1.45, 0.95);
    this.group.add(this.core);

    this.ringA = new THREE.Mesh(
      new THREE.TorusGeometry(1.65, 0.055, 8, 42),
      new THREE.MeshBasicMaterial({
        color: 0x5eead4,
        transparent: true,
        opacity: 0.72,
        toneMapped: false,
      })
    );
    this.group.add(this.ringA);

    this.pulseMat = new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0,
      toneMapped: false,
    });
    this.pulseMesh = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.09, 8, 48), this.pulseMat);
    this.pulseMesh.rotation.x = Math.PI * 0.5;
    this.pulseMesh.visible = false;
    this.group.add(this.pulseMesh);
  }

  enterStagger(duration = 2.6) {
    this.state = 'STAGGERED';
    this.stateTimer = duration;
    this.hitFlash = 1.0;
    this.pulseMesh.visible = false;
  }

  takeDamage(amount, _dir, { plunge = false, heavy = false } = {}) {
    const isStaggered = this.state === 'STAGGERED';
    this.hitFlash = 1.0;
    if (plunge || heavy) {
      this.enterStagger(2.2);
    }
    return {
      killed: false,
      critical: isStaggered,
      armorShattered: false,
      damagePreview: Math.round(amount * (isStaggered ? 1.75 : 1.0)),
    };
  }

  update(dt, elapsedTime, playerPos, onTrainingPulse) {
    this.hitFlash = Math.max(0, this.hitFlash - dt * 4.2);
    this.stateTimer = Math.max(0, this.stateTimer - dt);

    const dist = this.position.distanceTo(playerPos);
    let telegraphVal = 0;

    if (this.state === 'STAGGERED') {
      this.core.rotation.y += dt * 4.5;
      if (this.stateTimer <= 0) {
        this.state = 'IDLE';
        this.stateTimer = 1.8;
      }
    } else if (this.state === 'IDLE') {
      this.core.rotation.y = elapsedTime * 0.65;
      if (dist < 8.5 && this.stateTimer <= 0) {
        this.state = 'TELEGRAPH';
        this.stateTimer = 0.85;
        this.pulseHit = false;
      }
    } else if (this.state === 'TELEGRAPH') {
      telegraphVal = 1 - this.stateTimer / 0.85;
      this.core.rotation.y += dt * 3.0;
      if (this.stateTimer <= 0) {
        this.state = 'PULSE';
        this.stateTimer = 0.55;
        this.pulseRadius = 1.2;
        this.pulseMesh.visible = true;
      }
    } else if (this.state === 'PULSE') {
      this.pulseRadius += dt * 11.5;
      this.pulseMesh.scale.setScalar(this.pulseRadius);
      this.pulseMat.opacity = Math.max(0, (this.stateTimer / 0.55) * 0.85);
      if (!this.pulseHit && Math.abs(dist - this.pulseRadius) < 1.35) {
        this.pulseHit = true;
        onTrainingPulse?.(this);
      }
      if (this.stateTimer <= 0) {
        this.pulseMesh.visible = false;
        this.state = 'IDLE';
        this.stateTimer = 2.4;
      }
    }

    this.ringA.rotation.x = Math.PI * 0.4 + Math.sin(elapsedTime * 1.2) * 0.25;
    this.ringA.rotation.y = elapsedTime * 0.9;
    this.mat.uniforms.uTime.value = elapsedTime;
    this.mat.uniforms.uTelegraph.value = telegraphVal;
    this.mat.uniforms.uHitFlash.value = this.hitFlash;
  }
}

export class NexusRealm {
  constructor() {
    this.group = new THREE.Group();
    this.group.visible = false;
    this.colliders = [];
    this.updrafts = [];

    this.spawnPos = new THREE.Vector3(0, -1.6, 10.5);
    this.pedestalPos = new THREE.Vector3(0, -1.0, 0);
    this.dummyPos = new THREE.Vector3(-9.5, -1.5, -2.5);
    this.miniDrostePos = new THREE.Vector3(-9.5, 4.4, -2.5);
    this.waypointPos = new THREE.Vector3(0, -1.0, -13.2);
    this.archivistPos = new THREE.Vector3(9.5, -1.0, -2.5);

    this._miniDrosteCooldown = 0;
    this._drifters = [];
    this._lanterns = [];

    this.causticsMat = createUnderfluidCausticsMaterial({
      baseColor: 0x082032,
      causticColor: 0x5eead4,
      fogColor: 0x051a2b,
      fogDensity: 0.011,
    });

    this._buildLighting();
    this._buildSanctuaryArchitecture();
    this._buildSkillPedestal();
    this._buildSparringStation();
    this._buildWaypointConduit();
    this._buildArchivistNPC();
    this._buildPeacefulFauna();
  }

  _buildLighting() {
    this.group.add(new THREE.AmbientLight(0x5eead4, 0.68));
    const key = new THREE.DirectionalLight(0x99f6e4, 1.25);
    key.position.set(6, 22, 12);
    this.group.add(key);

    const accent = new THREE.PointLight(0xc084fc, 1.8, 36);
    accent.position.set(0, 6.5, 0);
    this.group.add(accent);

    const goldWarm = new THREE.PointLight(0xfde047, 1.3, 28);
    goldWarm.position.set(0, 2.5, -12.5);
    this.group.add(goldWarm);
  }

  _buildSanctuaryArchitecture() {
    // Circular crystalline sanctuary floor
    const floor = new THREE.Mesh(
      new THREE.CylinderGeometry(22.5, 24.0, 2.0, 48),
      this.causticsMat
    );
    floor.position.set(0, -7.6, 0);
    this.group.add(floor);

    // Concentric glowing harmonic floor inlays
    [5.8, 12.8, 19.2].forEach((r, idx) => {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(r, 0.06, 8, 72),
        new THREE.MeshBasicMaterial({
          color: idx === 0 ? 0x5eead4 : idx === 1 ? 0x38bdf8 : 0xa78bfa,
          transparent: true,
          opacity: idx === 0 ? 0.55 : 0.32,
          toneMapped: false,
        })
      );
      ring.rotation.x = Math.PI * 0.5;
      ring.position.y = -6.52;
      this.group.add(ring);
    });

    // Ring of 8 luminous crystal spire arches framing the pocket realm
    const spireGeo = new THREE.CylinderGeometry(0.55, 1.25, 15, 6);
    for (let i = 0; i < 8; i += 1) {
      const angle = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const x = Math.cos(angle) * 19.6;
      const z = Math.sin(angle) * 19.6;
      const spire = new THREE.Mesh(spireGeo, this.causticsMat);
      spire.position.set(x, 0.8, z);
      spire.rotation.z = -Math.cos(angle) * 0.14;
      spire.rotation.x = Math.sin(angle) * 0.14;
      this.group.add(spire);

      // Glowing bioluminescent crystal lantern hovering near each spire
      const lantern = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.42, 0),
        new THREE.MeshBasicMaterial({
          color: i % 2 === 0 ? 0x5eead4 : 0xc084fc,
          transparent: true,
          opacity: 0.85,
          toneMapped: false,
        })
      );
      lantern.position.set(x * 0.88, 4.5 + (i % 3) * 1.4, z * 0.88);
      this.group.add(lantern);
      this._lanterns.push({ mesh: lantern, baseY: lantern.position.y, phase: i * 0.9 });
    }

    // Distant Floating Crystal Islands & Ethereal Halo Arches framing the Nexus Aurora Skybox (1 draw call!)
    const islandGeo = new THREE.OctahedronGeometry(2.4, 0);
    islandGeo.scale(0.85, 2.35, 0.85);
    const islandMat = new THREE.MeshStandardMaterial({
      color: 0x0b2538,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.36,
      roughness: 0.25,
      metalness: 0.55,
      flatShading: true,
    });
    const islandInst = new THREE.InstancedMesh(islandGeo, islandMat, 14);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < 14; i += 1) {
      const a = (i / 14) * Math.PI * 2 + 0.2;
      const r = 36 + (i % 3) * 10;
      const y = -2 + ((i * 5) % 14) - 4;
      dummy.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
      const sc = 0.85 + (i % 4) * 0.45;
      dummy.scale.set(sc, sc * (1.1 + (i % 2) * 0.4), sc);
      dummy.rotation.set((i % 3) * 0.14, a, ((i % 2) - 0.5) * 0.18);
      dummy.updateMatrix();
      islandInst.setMatrixAt(i, dummy.matrix);
    }
    islandInst.instanceMatrix.needsUpdate = true;
    this.group.add(islandInst);

    // Overhead luminous sanctuary celestial crown ring
    const skyCrown = new THREE.Mesh(
      new THREE.TorusGeometry(28, 0.14, 8, 72),
      new THREE.MeshBasicMaterial({
        color: 0x5eead4,
        transparent: true,
        opacity: 0.28,
        toneMapped: false,
      })
    );
    skyCrown.rotation.x = Math.PI * 0.5;
    skyCrown.position.y = 14.5;
    this.group.add(skyCrown);
    this._skyCrown = skyCrown;

    // Gentle thermal updraft next to the Sparring Dummy to reach the overhead Mini Droste Ring easily
    this.updrafts.push({
      x: -9.5,
      z: 1.4,
      radius: 2.6,
      minY: -6.5,
      maxY: 6.5,
      strength: 12.5,
    });

    const updraftRing = new THREE.Mesh(
      new THREE.TorusGeometry(2.1, 0.05, 8, 36),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.45,
        toneMapped: false,
      })
    );
    updraftRing.rotation.x = Math.PI * 0.5;
    updraftRing.position.set(-9.5, -6.4, 1.4);
    this.group.add(updraftRing);
  }

  _buildSkillPedestal() {
    const plinth = new THREE.Mesh(
      new THREE.CylinderGeometry(2.4, 3.1, 2.2, 6),
      this.causticsMat
    );
    plinth.position.set(0, -5.5, 0);
    this.group.add(plinth);

    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(3.2, 0.06, 8, 56),
      new THREE.MeshBasicMaterial({
        color: 0x5eead4,
        transparent: true,
        opacity: 0.68,
        toneMapped: false,
      })
    );
    halo.rotation.x = Math.PI * 0.5;
    halo.position.set(0, -4.3, 0);
    this.group.add(halo);
    this.pedestalHalo = halo;

    // Anchor group where SkillLattice3D mounts its 3D hypergraph!
    this.skillLatticeMount = new THREE.Group();
    this.skillLatticeMount.position.set(0, 0.6, 0);
    this.group.add(this.skillLatticeMount);
  }

  _buildSparringStation() {
    this.dummy = new SparringDummy(this.dummyPos);
    this.group.add(this.dummy.group);

    // Overhead Mini Droste Loop Ring for safe Plunge Slam practice
    this.miniDrosteGroup = new THREE.Group();
    this.miniDrosteGroup.position.copy(this.miniDrostePos);

    this.miniDrosteOuter = new THREE.Mesh(
      new THREE.TorusGeometry(1.75, 0.075, 10, 48),
      new THREE.MeshBasicMaterial({
        color: 0x22f3e8,
        transparent: true,
        opacity: 0.88,
        toneMapped: false,
      })
    );
    this.miniDrosteGroup.add(this.miniDrosteOuter);

    this.miniDrosteInner = new THREE.Mesh(
      new THREE.TorusGeometry(1.38, 0.04, 8, 40),
      new THREE.MeshBasicMaterial({
        color: 0xc084fc,
        transparent: true,
        opacity: 0.72,
        toneMapped: false,
      })
    );
    this.miniDrosteGroup.add(this.miniDrosteInner);
    this.group.add(this.miniDrosteGroup);
  }

  _buildWaypointConduit() {
    this.waypointGroup = new THREE.Group();
    this.waypointGroup.position.copy(this.waypointPos);

    this.waypointOuter = new THREE.Mesh(
      new THREE.TorusGeometry(3.1, 0.11, 12, 64),
      new THREE.MeshBasicMaterial({
        color: 0xfde047,
        transparent: true,
        opacity: 0.88,
        toneMapped: false,
      })
    );
    this.waypointGroup.add(this.waypointOuter);

    this.waypointInner = new THREE.Mesh(
      new THREE.TorusGeometry(2.55, 0.05, 10, 48),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.76,
        toneMapped: false,
      })
    );
    this.waypointGroup.add(this.waypointInner);

    const disc = new THREE.Mesh(
      new THREE.CircleGeometry(2.45, 40),
      new THREE.MeshBasicMaterial({
        color: 0x0c4a6e,
        transparent: true,
        opacity: 0.42,
        side: THREE.DoubleSide,
      })
    );
    this.waypointGroup.add(disc);
    this.group.add(this.waypointGroup);
  }

  _buildArchivistNPC() {
    this.archivistGroup = new THREE.Group();
    this.archivistGroup.position.copy(this.archivistPos);

    this.archivistMat = createSilicateMaterial({
      coreColor: 0x161233,
      rimColor: 0xa78bfa,
      telegraphColor: 0x5eead4,
      fresnelPower: 1.9,
    });

    const core = new THREE.Mesh(new THREE.IcosahedronGeometry(1.05, 0), this.archivistMat);
    core.scale.set(0.85, 1.38, 0.85);
    this.archivistGroup.add(core);
    this.archivistCore = core;

    this.archivistRings = [];
    for (let i = 0; i < 2; i += 1) {
      const r = new THREE.Mesh(
        new THREE.TorusGeometry(1.55 + i * 0.42, 0.035, 8, 44),
        new THREE.MeshBasicMaterial({
          color: i === 0 ? 0xa78bfa : 0x5eead4,
          transparent: true,
          opacity: 0.75,
          toneMapped: false,
        })
      );
      this.archivistGroup.add(r);
      this.archivistRings.push(r);
    }

    this.group.add(this.archivistGroup);
  }

  _buildPeacefulFauna() {
    // 10 peaceful glowing silicon jelly-manta drifters orbiting overhead
    const bodyGeo = new THREE.ConeGeometry(0.45, 0.85, 5);
    for (let i = 0; i < 10; i += 1) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 3 === 0 ? 0x5eead4 : i % 3 === 1 ? 0x38bdf8 : 0xc084fc,
        transparent: true,
        opacity: 0.65,
        toneMapped: false,
      });
      const mesh = new THREE.Mesh(bodyGeo, mat);
      const radius = 6.5 + (i % 4) * 3.1;
      const y = 3.5 + (i % 5) * 1.3;
      const speed = 0.14 + (i % 3) * 0.06;
      const phase = (i / 10) * Math.PI * 2;
      this.group.add(mesh);
      this._drifters.push({ mesh, radius, y, speed, phase });
    }
  }

  /**
   * Returns the nearest interactive Nexus station within interaction range.
   */
  getNearestStation(playerPos) {
    const stations = [
      { id: 'lattice', label: '3D SKILL LATTICE', pos: this.pedestalPos, range: 4.8 },
      { id: 'waypoint', label: 'WAYPOINT CONDUIT & ENDLESS DEPTH', pos: this.waypointPos, range: 4.6 },
      { id: 'archivist', label: 'COMMUNE WITH RESONANT ARCHIVIST', pos: this.archivistPos, range: 4.5 },
    ];
    let best = null;
    let bestDist = Infinity;
    for (const s of stations) {
      const d = playerPos.distanceTo(s.pos);
      if (d <= s.range && d < bestDist) {
        best = { ...s, distance: d };
        bestDist = d;
      }
    }
    return best;
  }

  /**
   * Checks if player swam through the overhead Mini Droste Ring in the sparring area.
   */
  checkMiniDrosteRing(playerPos) {
    if (this._miniDrosteCooldown > 0) return false;
    if (playerPos.distanceTo(this.miniDrostePos) < 2.15) {
      this._miniDrosteCooldown = 1.6;
      return true;
    }
    return false;
  }

  update(dt, elapsedTime, playerPos, { onTrainingPulse = null } = {}) {
    if (!this.group.visible) return;
    this._miniDrosteCooldown = Math.max(0, this._miniDrosteCooldown - dt);

    if (this.causticsMat?.uniforms?.uTime) {
      if (this._skyCrown) {
      this._skyCrown.rotation.z = elapsedTime * 0.14;
    }
    this.causticsMat.uniforms.uTime.value = elapsedTime;
    }

    this.pedestalHalo.rotation.z = elapsedTime * 0.35;
    this.miniDrosteOuter.rotation.z = elapsedTime * 0.85;
    this.miniDrosteInner.rotation.z = -elapsedTime * 1.15;

    this.waypointOuter.rotation.z = elapsedTime * 0.42;
    this.waypointInner.rotation.z = -elapsedTime * 0.68;

    this.archivistCore.rotation.y = elapsedTime * 0.45;
    this.archivistGroup.position.y = this.archivistPos.y + Math.sin(elapsedTime * 1.3) * 0.32;
    this.archivistRings[0].rotation.x = Math.PI * 0.32 + Math.sin(elapsedTime * 0.7) * 0.25;
    this.archivistRings[0].rotation.y = elapsedTime * 0.6;
    this.archivistRings[1].rotation.x = -Math.PI * 0.38;
    this.archivistRings[1].rotation.z = -elapsedTime * 0.52;
    this.archivistMat.uniforms.uTime.value = elapsedTime;

    for (const l of this._lanterns) {
      l.mesh.position.y = l.baseY + Math.sin(elapsedTime * 0.9 + l.phase) * 0.45;
      l.mesh.rotation.y = elapsedTime * 0.5 + l.phase;
    }

    for (const d of this._drifters) {
      const a = elapsedTime * d.speed + d.phase;
      d.mesh.position.set(
        Math.cos(a) * d.radius,
        d.y + Math.sin(elapsedTime * 1.1 + d.phase) * 0.65,
        Math.sin(a) * d.radius
      );
      d.mesh.rotation.y = -a;
      d.mesh.rotation.x = Math.PI * 0.45;
    }

    this.dummy.update(dt, elapsedTime, playerPos, onTrainingPulse);
  }
}
