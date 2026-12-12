/**
 * ProceduralRigParts — Shared High-Detail Multi-Part Procedural 3D Rig Builders & Death Animations
 *
 * Elevates every vertical-slice entity (Player, Helper Drones, Level 1 & 2 Hostiles,
 * Vex-Khar, Khor-Vexis, and Checkpoints) into richly articulated crystalline/mineral assemblies
 * with zero external asset download bloat and smooth 60 FPS WebGL frame pacing.
 *
 * Also provides `DeathShatterController` for bespoke multi-stage fracture/dissolve death animations
 * with 100% deterministic `reset()` restoration.
 */

import * as THREE from 'three';

/**
 * Creates a sculpted metallic/mineral accent material for carapace trim, joints, and armor plates.
 */
export function createMineralTrimMaterial({
  color = 0x162436,
  emissive = 0x38bdf8,
  emissiveIntensity = 0.42,
  roughness = 0.28,
  metalness = 0.65,
} = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    emissive,
    emissiveIntensity,
    roughness,
    metalness,
    flatShading: true,
  });
}

/**
 * Creates a crisp unlit bioluminescent vein / energy trim material (bloom-friendly).
 */
export function createGlowAccentMaterial(color = 0x5eead4, opacity = 0.88) {
  return new THREE.MeshBasicMaterial({
    color,
    transparent: opacity < 0.99,
    opacity,
    toneMapped: false,
  });
}

/**
 * Builds a radial crown or dorsal cluster of beveled hexagonal crystal spires.
 */
export function buildCrystalCluster({
  count = 6,
  radius = 0.65,
  heightMin = 0.55,
  heightMax = 1.15,
  tipRadius = 0.06,
  baseRadius = 0.16,
  radialTilt = 0.35,
  material,
  yOffset = 0,
} = {}) {
  const cluster = new THREE.Group();
  for (let i = 0; i < count; i += 1) {
    const a = (i / count) * Math.PI * 2;
    const h = heightMin + ((i * 37) % 10) * 0.1 * (heightMax - heightMin);
    const spire = new THREE.Mesh(
      new THREE.CylinderGeometry(tipRadius, baseRadius, h, 5),
      material
    );
    spire.position.set(Math.cos(a) * radius, yOffset + h * 0.32, Math.sin(a) * radius);
    spire.rotation.z = -Math.cos(a) * radialTilt;
    spire.rotation.x = Math.sin(a) * radialTilt;
    cluster.add(spire);
  }
  return cluster;
}

/**
 * Builds a segmented armor collar / carapace plate ring with glowing inner piezo-vein trim.
 */
export function buildSegmentedPlateRing({
  count = 6,
  radius = 1.0,
  plateWidth = 0.42,
  plateHeight = 0.58,
  plateDepth = 0.12,
  tilt = 0.22,
  material,
  glowColor = null,
} = {}) {
  const ring = new THREE.Group();
  const plateGeo = new THREE.BoxGeometry(plateWidth, plateHeight, plateDepth);
  const veinMat = glowColor ? createGlowAccentMaterial(glowColor, 0.82) : null;
  const veinGeo = glowColor ? new THREE.BoxGeometry(plateWidth * 0.72, 0.04, plateDepth + 0.04) : null;

  for (let i = 0; i < count; i += 1) {
    const a = (i / count) * Math.PI * 2;
    const holder = new THREE.Group();
    holder.position.set(Math.cos(a) * radius, 0, Math.sin(a) * radius);
    holder.rotation.y = -a + Math.PI * 0.5;

    const plate = new THREE.Mesh(plateGeo, material);
    plate.rotation.x = tilt;
    holder.add(plate);

    if (veinMat && veinGeo) {
      const vein = new THREE.Mesh(veinGeo, veinMat);
      vein.rotation.x = tilt;
      holder.add(vein);
    }
    ring.add(holder);
  }
  return ring;
}

/**
 * Builds glowing capacitor / resonance crystal nodes distributed around a halo radius.
 */
export function buildEnergyVeinNodes({
  count = 6,
  radius = 1.4,
  size = 0.14,
  color = 0xfde047,
} = {}) {
  const group = new THREE.Group();
  const geo = new THREE.OctahedronGeometry(size, 0);
  const mat = createGlowAccentMaterial(color, 0.92);
  for (let i = 0; i < count; i += 1) {
    const a = (i / count) * Math.PI * 2;
    const n = new THREE.Mesh(geo, mat);
    n.position.set(Math.cos(a) * radius, Math.sin(a) * radius, 0);
    n.scale.set(0.75, 1.45, 0.75);
    n.rotation.z = a;
    group.add(n);
  }
  return group;
}

/**
 * Builds a multi-part cleaved-crystal blade / scythe / greatsword (spine, bevel edge,
 * glowing piezo fuller, sculpted crossguard, and pommel crystal).
 */
export function buildArticulatedBlade({
  length = 2.8,
  width = 0.36,
  thickness = 0.1,
  bladeMat,
  edgeColor = 0xfde047,
  guardMat = null,
  curved = false,
} = {}) {
  const bladeGroup = new THREE.Group();
  const edgeMat = createGlowAccentMaterial(edgeColor, 0.92);
  const gMat = guardMat || bladeMat;

  // Main obsidian/crystal spine
  const mainBlade = new THREE.Mesh(
    new THREE.BoxGeometry(width, length * 0.78, thickness),
    bladeMat
  );
  mainBlade.position.y = length * 0.44;
  bladeGroup.add(mainBlade);

  // Tapered razor tip
  const tip = new THREE.Mesh(
    new THREE.ConeGeometry(width * 0.62, length * 0.34, 4),
    bladeMat
  );
  tip.scale.set(1.0, 1.0, thickness / Math.max(width * 0.62, 0.05));
  tip.position.y = length * 0.96;
  if (curved) {
    tip.position.x = width * 0.35;
    tip.rotation.z = -0.32;
  }
  bladeGroup.add(tip);

  // Glowing piezoelectric fuller / cutting edge vein
  const edge = new THREE.Mesh(
    new THREE.BoxGeometry(width * 0.24, length * 0.82, thickness + 0.04),
    edgeMat
  );
  edge.position.set(curved ? width * 0.32 : 0, length * 0.46, 0);
  bladeGroup.add(edge);

  // Sculpted crystalline crossguard + pommel shard
  const guard = new THREE.Mesh(
    new THREE.BoxGeometry(width * 2.4, thickness * 1.9, thickness * 2.1),
    gMat
  );
  guard.position.y = length * 0.05;
  bladeGroup.add(guard);

  for (const sx of [-1, 1]) {
    const prong = new THREE.Mesh(
      new THREE.OctahedronGeometry(width * 0.42, 0),
      edgeMat
    );
    prong.position.set(sx * width * 1.15, length * 0.08, 0);
    prong.scale.set(0.6, 1.3, 0.5);
    prong.rotation.z = -sx * 0.45;
    bladeGroup.add(prong);
  }

  const pommel = new THREE.Mesh(new THREE.OctahedronGeometry(width * 0.45, 0), gMat);
  pommel.position.y = -length * 0.14;
  pommel.scale.set(0.75, 1.35, 0.75);
  bladeGroup.add(pommel);

  return bladeGroup;
}

/**
 * Builds an unmissable strobing vertical locator beam + rising floor beacon rings
 * attached to Checkpoint Monoliths (`VIS-04`).
 */
export function buildStrobingCheckpointBeacon({
  unlitColor = 0x34d399,
  litColor = 0xfde047,
  beamHeight = 20.0,
  baseY = -1.2,
} = {}) {
  const group = new THREE.Group();

  const beamMat = new THREE.MeshBasicMaterial({
    color: unlitColor,
    transparent: true,
    opacity: 0.24,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
  const outerBeam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.78, beamHeight, 12, 1, true),
    beamMat
  );
  outerBeam.position.y = baseY + beamHeight * 0.5;
  group.add(outerBeam);

  const innerBeamMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.32,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
  const innerBeam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.22, beamHeight * 0.92, 8, 1, true),
    innerBeamMat
  );
  innerBeam.position.y = baseY + beamHeight * 0.46;
  group.add(innerBeam);

  // 3 rising concentric pulse rings so the checkpoint visibly strobes from afar
  const pulseRings = [];
  for (let i = 0; i < 3; i += 1) {
    const rMat = new THREE.MeshBasicMaterial({
      color: unlitColor,
      transparent: true,
      opacity: 0.65,
      toneMapped: false,
    });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.4, 0.055, 8, 40), rMat);
    ring.rotation.x = Math.PI * 0.5;
    ring.position.y = baseY + 0.3;
    group.add(ring);
    pulseRings.push({ mesh: ring, mat: rMat, phase: i / 3 });
  }

  let isLit = false;
  const setLit = (lit) => {
    isLit = Boolean(lit);
    const col = isLit ? litColor : unlitColor;
    beamMat.color.setHex(col);
    for (const r of pulseRings) r.mat.color.setHex(col);
  };

  const update = (elapsedTime) => {
    // Distinct rhythmic lighthouse strobe (faster & brighter before attuned so players spot it!)
    const freq = isLit ? 2.2 : 4.2;
    const strobe = 0.5 + 0.5 * Math.sin(elapsedTime * freq);
    beamMat.opacity = (isLit ? 0.14 : 0.18) + strobe * (isLit ? 0.12 : 0.22);
    innerBeamMat.opacity = (isLit ? 0.16 : 0.22) + strobe * (isLit ? 0.16 : 0.34);
    const scalePulse = 0.88 + strobe * 0.26;
    outerBeam.scale.set(scalePulse, 1, scalePulse);

    for (const r of pulseRings) {
      const cyc = (elapsedTime * (isLit ? 0.42 : 0.68) + r.phase) % 1;
      const rad = 0.9 + cyc * 2.2;
      r.mesh.scale.setScalar(rad);
      r.mesh.position.y = baseY + 0.25 + cyc * 5.2;
      r.mat.opacity = (1 - cyc) * (isLit ? 0.55 : 0.82);
    }
  };

  return { group, setLit, update };
}

/**
 * Multi-Stage Fracture & Dissolve Death Animation Controller (`VIS-02`).
 *
 * Safely snapshots local transforms of all child parts on trigger(), plays a dramatic
 * overload tremor -> radial part detachment/tumble -> shockwave ring -> shrink/dissolve
 * sequence, and restores every part to its exact pristine state on reset().
 */
export class DeathShatterController {
  constructor({
    group,
    mat = null,
    accentColor = 0xf43f5e,
    duration = 0.9,
    isBoss = false,
    extraObjects = [],
    excludeObjects = [],
  } = {}) {
    this.group = group;
    this.mat = mat;
    this.accentColor = accentColor;
    this.duration = isBoss ? Math.max(2.2, duration) : duration;
    this.isBoss = Boolean(isBoss);
    this.extraObjects = extraObjects;
    this.excludeSet = new Set(excludeObjects);

    this.active = false;
    this.finished = false;
    this.timer = 0;
    this._snapshots = [];
    this._shockRing = null;
    this._shockRingMat = null;
    this._implosionRing = null;
    this._implosionMat = null;
    this._flashLight = null;
    this._originPos = new THREE.Vector3();
  }

  trigger() {
    if (this.active || this.finished) return;
    this.active = true;
    this.finished = false;
    this.timer = 0;
    this._snapshots = [];
    this._originPos.copy(this.group.position);

    // Snapshot direct children of group (plus extra world-space parts like Vex-Khar spine segments)
    const parts = [];
    for (const child of this.group.children) {
      if (this.excludeSet.has(child)) continue;
      parts.push({ obj: child, isExtra: false });
    }
    for (const ext of this.extraObjects) {
      if (ext && !this.excludeSet.has(ext)) {
        parts.push({ obj: ext, isExtra: true });
      }
    }

    parts.forEach(({ obj, isExtra }, idx) => {
      // Deterministic pseudo-random radial burst vector per part
      const a = idx * 2.39996 + 0.4;
      const elev = ((idx % 5) - 2) * 0.35;
      const speed = (this.isBoss ? 5.2 : 3.4) + (idx % 4) * (this.isBoss ? 1.4 : 0.75);
      const dir = new THREE.Vector3(Math.cos(a), elev, Math.sin(a)).normalize();
      this._snapshots.push({
        obj,
        isExtra,
        pos: obj.position.clone(),
        rot: obj.rotation.clone(),
        scale: obj.scale.clone(),
        visible: obj.visible,
        vel: dir.multiplyScalar(speed),
        spin: new THREE.Vector3(
          ((idx % 3) - 1) * 4.5 + 1.8,
          (((idx + 1) % 3) - 1) * 5.2 - 1.4,
          (((idx + 2) % 3) - 1) * 4.0 + 1.2
        ),
        delay: this.isBoss ? (idx % 6) * 0.08 : (idx % 4) * 0.025,
      });
    });

    // Expanding resonant shatter shockwave ring
    this._shockRingMat = new THREE.MeshBasicMaterial({
      color: this.accentColor,
      transparent: true,
      opacity: 0.92,
      toneMapped: false,
      depthWrite: false,
    });
    this._shockRing = new THREE.Mesh(
      new THREE.TorusGeometry(this.isBoss ? 2.2 : 0.95, this.isBoss ? 0.16 : 0.08, 10, 48),
      this._shockRingMat
    );
    this._shockRing.rotation.x = Math.PI * 0.5;
    this.group.add(this._shockRing);

    if (this.isBoss) {
      this._implosionMat = new THREE.MeshBasicMaterial({
        color: 0xfde047,
        transparent: true,
        opacity: 0.85,
        toneMapped: false,
        depthWrite: false,
      });
      this._implosionRing = new THREE.Mesh(
        new THREE.TorusGeometry(3.2, 0.12, 10, 56),
        this._implosionMat
      );
      this.group.add(this._implosionRing);

      this._flashLight = new THREE.PointLight(0xfde047, 5.5, 42);
      this.group.add(this._flashLight);
    }
  }

  _cleanupVfx() {
    if (this._shockRing) {
      this.group.remove(this._shockRing);
      this._shockRing.geometry.dispose();
      this._shockRingMat?.dispose();
      this._shockRing = null;
      this._shockRingMat = null;
    }
    if (this._implosionRing) {
      this.group.remove(this._implosionRing);
      this._implosionRing.geometry.dispose();
      this._implosionMat?.dispose();
      this._implosionRing = null;
      this._implosionMat = null;
    }
    if (this._flashLight) {
      this.group.remove(this._flashLight);
      this._flashLight = null;
    }
  }

  /**
   * Advances the death animation. Returns true once completely finished & hidden.
   */
  update(dt) {
    if (!this.active) return false;
    this.timer += dt;
    const p = Math.min(1, this.timer / this.duration);
    const overloadEnd = this.isBoss ? 0.36 : 0.26;

    // 1. Overload tremor & incandescent hit-flash pulse
    if (this.mat?.uniforms) {
      if (this.mat.uniforms.uHitFlash) {
        this.mat.uniforms.uHitFlash.value =
          p < overloadEnd ? 0.55 + 0.45 * Math.sin(this.timer * 42) : Math.max(0, 1 - (p - overloadEnd) * 1.6);
      }
      if (this.mat.uniforms.uTelegraph) {
        this.mat.uniforms.uTelegraph.value = 1.0;
      }
    }

    if (p < overloadEnd) {
      const jitter = (this.isBoss ? 0.24 : 0.11) * (p / overloadEnd);
      this.group.position.set(
        this._originPos.x + (Math.random() - 0.5) * jitter * 2,
        this._originPos.y + (Math.random() - 0.5) * jitter * 2,
        this._originPos.z + (Math.random() - 0.5) * jitter * 2
      );
      if (this._shockRing) {
        const s = 0.6 + (p / overloadEnd) * 0.9;
        this._shockRing.scale.setScalar(s);
        this._shockRingMat.opacity = 0.4 + 0.5 * (p / overloadEnd);
      }
      if (this._implosionRing) {
        // Boss golden energy contracts inward during overload before erupting!
        const imp = 1.8 - (p / overloadEnd) * 1.45;
        this._implosionRing.scale.setScalar(Math.max(0.2, imp));
        this._implosionRing.rotation.x = this.timer * 3.8;
        this._implosionRing.rotation.y = this.timer * 2.6;
      }
    } else {
      // 2. Radial fracture shatter, tumbling separation & crystal dissolve
      this.group.position.copy(this._originPos);
      const frac = Math.min(1, (p - overloadEnd) / (1 - overloadEnd));
      const easeOut = 1 - Math.pow(1 - frac, 2.2);

      for (const snap of this._snapshots) {
        if (!snap.visible) continue;
        const localT = Math.max(0, this.timer - overloadEnd * this.duration - snap.delay);
        snap.obj.position.set(
          snap.pos.x + snap.vel.x * localT * 0.55,
          snap.pos.y + snap.vel.y * localT * 0.55 - localT * localT * (this.isBoss ? 0.9 : 1.4),
          snap.pos.z + snap.vel.z * localT * 0.55
        );
        snap.obj.rotation.set(
          snap.rot.x + snap.spin.x * localT,
          snap.rot.y + snap.spin.y * localT,
          snap.rot.z + snap.spin.z * localT
        );
        const shrink = Math.max(0.01, 1 - Math.pow(frac, 1.35));
        snap.obj.scale.copy(snap.scale).multiplyScalar(shrink);
      }

      if (this._shockRing) {
        const maxExp = this.isBoss ? 9.5 : 4.2;
        this._shockRing.scale.setScalar(1.2 + easeOut * maxExp);
        this._shockRingMat.opacity = Math.max(0, (1 - frac) * 0.9);
      }
      if (this._implosionRing) {
        this._implosionRing.scale.setScalar(0.35 + easeOut * 11.5);
        this._implosionRing.rotation.x += dt * 4.5;
        this._implosionMat.opacity = Math.max(0, (1 - frac) * 0.95);
      }
      if (this._flashLight) {
        this._flashLight.intensity = Math.max(0, (1 - frac) * 6.5);
      }
    }

    if (p >= 1) {
      this.active = false;
      this.finished = true;
      this._cleanupVfx();
      this.group.visible = false;
      for (const ext of this.extraObjects) {
        if (ext) ext.visible = false;
      }
      return true;
    }
    return false;
  }

  /**
   * Restores every snapshotted child part to its exact original transform so reset() is pristine.
   */
  reset() {
    this._cleanupVfx();
    for (const snap of this._snapshots) {
      snap.obj.position.copy(snap.pos);
      snap.obj.rotation.copy(snap.rot);
      snap.obj.scale.copy(snap.scale);
      snap.obj.visible = snap.visible;
    }
    this._snapshots = [];
    this.active = false;
    this.finished = false;
    this.timer = 0;
  }
}
