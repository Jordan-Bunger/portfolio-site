/**
 * SilicatePlayer (v2) — Non-Humanoid Silicon-Based Organism
 *
 * Upgrades:
 *  - 3-Hit Fluid Combo (Cleave -> Reverse Sweep -> Piezo-Lance) + Dash-Strike + Droste Plunge Slam
 *  - Piezo-Deflect / Resonant Parry barrier dome (LB / E)
 *  - Dynamic Hydro-Ribbon Wake Trails behind all 3 articulated crystalline fins
 *  - Resonance Shards balance for Souls-like Fracture-Drop ("Corpse Run")
 */

import * as THREE from 'three';
import { createSilicateMaterial } from '../shaders/underfluidShaders.js';
import {
  buildCrystalCluster,
  createGlowAccentMaterial,
  createMineralTrimMaterial,
} from './ProceduralRigParts.js';

const TRAIL_POINTS = 14;

export class SilicatePlayer {
  constructor(worldScene) {
    this.group = new THREE.Group();
    this.worldScene = worldScene;

    this.maxIntegrity = 100;
    this.integrity = 100;
    this.maxCharge = 100;
    this.charge = 100;
    this.chargeRegenRate = 30;
    this.chargeRegenDelayBase = 0.54;
    this.chargeRegenDelay = 0;
    this.damageReduction = 0;
    this.knockbackReduction = 0;
    this.shards = 0;
    this.maxFlasks = 3;
    this.flasks = 3;
    this.flaskHeal = 48;
    this.flaskCooldown = 0;
    this.counterResonanceTimer = 0;

    // 3-Hit Combo & Variant Attack state
    this.attackTimer = 0;
    this.attackDuration = 0.24;
    this.attackKind = 'light'; // 'light-1' | 'light-2' | 'light-3' | 'heavy' | 'dash-strike' | 'plunge'
    this.attackDidHit = false;
    this.comboStep = 0;
    this.comboResetTimer = 0;

    // Resonant Parry (Piezo-Deflect) state
    this.parryWindow = 0.36;
    this.parryTimer = 0;
    this.parryCooldown = 0;

    this.hitFlash = 0;
    this.drosteGlow = 0;
    this.currentBiome = 'fluid';
    this.rigAttachments = {
      pressurePlates: false,
      hydroJets: false,
      striderLimbs: false,
      fractureClaws: false,
      gliderWings: false,
      ionPinions: false,
      coreRarityHex: 0x38bdf8,
      weaponRarityHex: 0x67e8f9,
    };
    this._biomeRimColor = new THREE.Color(0x22f3e8);
    this._targetRimColor = new THREE.Color(0x22f3e8);

    // 1. High-Detail Sculpted Silicate Organism Chassis (layered carapace, dorsal crest, reactor core & articulated spine)
    this.coreMat = createSilicateMaterial({
      coreColor: 0x0c2438,
      rimColor: 0x22f3e8,
      telegraphColor: 0xfde047,
      fresnelPower: 2.2,
    });
    const trimMat = createMineralTrimMaterial({
      color: 0x10283d,
      emissive: 0x22d3ee,
      emissiveIntensity: 0.38,
      roughness: 0.24,
      metalness: 0.72,
    });
    const veinMat = createGlowAccentMaterial(0x5eead4, 0.9);

    this.coreMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.62, 1), this.coreMat);
    this.coreMesh.scale.set(0.92, 0.72, 1.38);
    this.group.add(this.coreMesh);

    // Layered beveled dorsal & ventral carapace shell plates
    const dorsalMantle = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.56, 1.15, 6), trimMat);
    dorsalMantle.rotation.x = Math.PI * 0.5;
    dorsalMantle.position.set(0, 0.24, -0.08);
    dorsalMantle.scale.set(1.05, 1.0, 0.48);
    this.group.add(dorsalMantle);

    const ventralKeel = new THREE.Mesh(new THREE.ConeGeometry(0.32, 1.35, 5), trimMat);
    ventralKeel.rotation.x = -Math.PI * 0.5;
    ventralKeel.position.set(0, -0.22, -0.18);
    ventralKeel.scale.set(0.85, 1.0, 0.42);
    this.group.add(ventralKeel);

    // Forward crystalline sensor prow + glowing lateral ocular chevrons
    const prow = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.78, 4), this.coreMat);
    prow.rotation.x = -Math.PI * 0.5;
    prow.position.set(0, 0.04, -1.04);
    prow.scale.set(1.15, 1.0, 0.52);
    this.group.add(prow);

    for (const sx of [-1, 1]) {
      const cheekPlate = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.26, 0.76), trimMat);
      cheekPlate.position.set(sx * 0.44, 0.04, -0.34);
      cheekPlate.rotation.y = sx * 0.26;
      cheekPlate.rotation.z = -sx * 0.22;
      this.group.add(cheekPlate);

      const sensorVein = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.06, 0.52), veinMat);
      sensorVein.position.set(sx * 0.52, 0.08, -0.42);
      sensorVein.rotation.y = sx * 0.28;
      this.group.add(sensorVein);

      const shoulderBlade = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.72, 4), this.coreMat);
      shoulderBlade.position.set(sx * 0.62, 0.16, 0.08);
      shoulderBlade.rotation.x = Math.PI * 0.42;
      shoulderBlade.rotation.z = -sx * 0.52;
      this.group.add(shoulderBlade);
    }

    // Glowing inner dorsal piezo-crest spire cluster
    const dorsalCrest = buildCrystalCluster({
      count: 5,
      radius: 0.24,
      heightMin: 0.26,
      heightMax: 0.52,
      tipRadius: 0.025,
      baseRadius: 0.075,
      radialTilt: 0.42,
      material: this.coreMat,
      yOffset: 0.34,
    });
    dorsalCrest.rotation.x = -0.32;
    this.group.add(dorsalCrest);

    // 4-segment articulated trailing crystalline tail-spine (animated with velocity!)
    this.tailSegments = [];
    for (let s = 0; s < 4; s += 1) {
      const segPivot = new THREE.Group();
      segPivot.position.set(0, -0.02, 0.72 + s * 0.36);
      const sz = 0.28 - s * 0.05;
      const segMesh = new THREE.Mesh(new THREE.OctahedronGeometry(sz, 0), s % 2 === 0 ? this.coreMat : trimMat);
      segMesh.scale.set(0.72, 0.58, 1.45);
      segPivot.add(segMesh);
      const dorsalSpur = new THREE.Mesh(new THREE.ConeGeometry(sz * 0.28, sz * 1.35, 4), veinMat);
      dorsalSpur.position.set(0, sz * 0.72, 0.06);
      dorsalSpur.rotation.x = -0.45;
      segPivot.add(dorsalSpur);
      this.group.add(segPivot);
      this.tailSegments.push(segPivot);
    }

    // 2. Three articulated multi-part radial hydro-foil fins + world-space Hydro-Ribbon wake trails
    this.fins = [];
    this.trails = [];
    const finGeo = new THREE.ConeGeometry(0.24, 1.32, 4);
    finGeo.rotateX(Math.PI * 0.5);
    const finTrimGeo = new THREE.BoxGeometry(0.05, 0.05, 0.92);
    const finletGeo = new THREE.ConeGeometry(0.11, 0.56, 4);
    finletGeo.rotateX(Math.PI * 0.5);

    for (let i = 0; i < 3; i += 1) {
      const finPivot = new THREE.Group();
      const angle = (i / 3) * Math.PI * 2 + Math.PI * 0.5;
      finPivot.position.set(Math.cos(angle) * 0.54, Math.sin(angle) * 0.46, 0.4);
      const finMesh = new THREE.Mesh(finGeo, this.coreMat);
      finMesh.position.z = 0.48;
      finMesh.scale.set(0.65, 0.28, 1.0);
      finPivot.add(finMesh);

      const finVein = new THREE.Mesh(finTrimGeo, veinMat);
      finVein.position.set(0, 0.04, 0.56);
      finPivot.add(finVein);

      const finlet = new THREE.Mesh(finletGeo, trimMat);
      finlet.position.set(0, -0.06, 0.78);
      finlet.scale.set(0.95, 0.35, 1.0);
      finPivot.add(finlet);

      const tipMarker = new THREE.Object3D();
      tipMarker.position.set(0, 0, 1.12);
      finPivot.add(tipMarker);

      this.group.add(finPivot);
      this.fins.push({ pivot: finPivot, tipMarker, baseAngle: angle });

      // World-space hydrodynamic wake trail line
      if (this.worldScene) {
        const pts = new Float32Array(TRAIL_POINTS * 3);
        const tGeo = new THREE.BufferGeometry();
        tGeo.setAttribute('position', new THREE.BufferAttribute(pts, 3));
        const tMat = new THREE.LineBasicMaterial({
          color: i === 0 ? 0x5eead4 : 0x38bdf8,
          transparent: true,
          opacity: 0.46,
          depthWrite: false,
        });
        const line = new THREE.Line(tGeo, tMat);
        line.frustumCulled = false;
        this.worldScene.add(line);
        this.trails.push({ line, geo: tGeo, mat: tMat, pts, initialized: false });
      }
    }

    // 3. Diegetic orbital Piezo-Charge ring
    this.chargeRingMat = new THREE.MeshBasicMaterial({
      color: 0x22f3e8,
      transparent: true,
      opacity: 0.78,
      toneMapped: false,
    });
    this.chargeRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.92, 0.025, 8, 48),
      this.chargeRingMat
    );
    this.chargeRing.rotation.x = Math.PI * 0.5;
    this.group.add(this.chargeRing);

    // 4. Directional Piezo-Slash crescent VFX
    this.slashMat = new THREE.MeshBasicMaterial({
      color: 0x67e8f9,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      toneMapped: false,
      depthWrite: false,
    });
    this.slashArc = new THREE.Mesh(
      new THREE.RingGeometry(1.15, 2.35, 28, 1, -Math.PI * 0.45, Math.PI * 0.9),
      this.slashMat
    );
    this.slashArc.rotation.x = Math.PI * 0.5;
    this.slashArc.position.z = -1.2;
    this.slashArc.visible = false;
    this.group.add(this.slashArc);

    // 5. Piezo-Lance / Plunge Slam forward crystal burst cone
    this.lanceMat = new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0,
      wireframe: true,
      toneMapped: false,
      depthWrite: false,
    });
    this.lanceMesh = new THREE.Mesh(new THREE.ConeGeometry(0.95, 3.6, 6), this.lanceMat);
    this.lanceMesh.rotation.x = -Math.PI * 0.5;
    this.lanceMesh.position.z = -2.2;
    this.lanceMesh.visible = false;
    this.group.add(this.lanceMesh);

    // 6. Piezo-Deflect Resonant Parry barrier dome
    this.parryMat = new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0,
      wireframe: true,
      toneMapped: false,
      depthWrite: false,
    });
    this.parryDome = new THREE.Mesh(new THREE.IcosahedronGeometry(1.48, 1), this.parryMat);
    this.parryDome.visible = false;
    this.group.add(this.parryDome);

    // 7. Cavitation dash wake halo
    this.wakeMat = new THREE.MeshBasicMaterial({
      color: 0x5eead4,
      transparent: true,
      opacity: 0,
      toneMapped: false,
      depthWrite: false,
    });
    this.wakeRing = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.05, 8, 36), this.wakeMat);
    this.wakeRing.position.z = 0.85;
    this.group.add(this.wakeRing);

    // 8. Diegetic 3D Bio-Tech Evolution & Equipment Attachments
    this._buildDiegeticAttachments();

    this._tmpTipPos = new THREE.Vector3();
  }

  _buildDiegeticAttachments() {
    const plateMat = new THREE.MeshStandardMaterial({
      color: 0x0f293d,
      emissive: 0x22d3ee,
      emissiveIntensity: 0.45,
      roughness: 0.35,
      metalness: 0.65,
      flatShading: true,
    });

    // A) Abyssal Pressure Plates (Fluid)
    this.pressurePlatesGroup = new THREE.Group();
    for (let i = -1; i <= 1; i += 2) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.56, 0.92), plateMat);
      p.position.set(i * 0.66, 0.14, -0.05);
      p.rotation.z = i * 0.35;
      this.pressurePlatesGroup.add(p);
    }
    this.pressurePlatesGroup.visible = false;
    this.group.add(this.pressurePlatesGroup);

    // B) Bio-Vent Hydro Jets (Fluid)
    this.hydroJetsGroup = new THREE.Group();
    const jetMat = new THREE.MeshBasicMaterial({ color: 0x5eead4, toneMapped: false });
    for (let i = -1; i <= 1; i += 2) {
      const pod = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.72, 6), plateMat);
      pod.rotation.x = Math.PI * 0.5;
      pod.position.set(i * 0.44, 0.48, 0.45);
      const glow = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), jetMat);
      glow.position.set(i * 0.44, 0.48, 0.82);
      this.hydroJetsGroup.add(pod, glow);
    }
    this.hydroJetsGroup.visible = false;
    this.group.add(this.hydroJetsGroup);

    // C) Seismic Strider Limbs (Land — also auto-extends subtly when grounded on Land!)
    this.striderLimbsGroup = new THREE.Group();
    this.striderLegs = [];
    const legMat = new THREE.MeshStandardMaterial({
      color: 0x27202d,
      emissive: 0xf97316,
      emissiveIntensity: 0.55,
      roughness: 0.4,
      metalness: 0.6,
      flatShading: true,
    });
    for (let i = -1; i <= 1; i += 2) {
      const pivot = new THREE.Group();
      pivot.position.set(i * 0.42, -0.32, 0.05);
      const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.07, 0.65, 5), legMat);
      upper.position.set(0, -0.28, 0.08);
      upper.rotation.x = -0.35;
      const lower = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.62, 5), legMat);
      lower.position.set(0, -0.68, -0.05);
      lower.rotation.x = Math.PI + 0.25;
      pivot.add(upper, lower);
      this.striderLimbsGroup.add(pivot);
      this.striderLegs.push({ pivot, side: i });
    }
    this.striderLimbsGroup.visible = false;
    this.group.add(this.striderLimbsGroup);

    // D) Chitin Fracture Claws (Land / Weapon Rarity)
    this.fractureClawsGroup = new THREE.Group();
    this.clawMat = new THREE.MeshBasicMaterial({
      color: 0xf97316,
      transparent: true,
      opacity: 0.88,
      toneMapped: false,
    });
    for (let i = -1; i <= 1; i += 2) {
      const blade = new THREE.Mesh(new THREE.ConeGeometry(0.11, 1.05, 4), this.clawMat);
      blade.rotation.x = -Math.PI * 0.5;
      blade.position.set(i * 0.68, -0.06, -0.78);
      blade.rotation.z = i * 0.22;
      this.fractureClawsGroup.add(blade);
    }
    this.fractureClawsGroup.visible = false;
    this.group.add(this.fractureClawsGroup);

    // E) Membrane Glider Wings & Ion-Draft Pinions (Air)
    this.gliderWingsGroup = new THREE.Group();
    this.wingPivots = [];
    const wingMembraneMat = new THREE.MeshBasicMaterial({
      color: 0xa78bfa,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      toneMapped: false,
      depthWrite: false,
    });
    this.ionPinionMat = new THREE.MeshBasicMaterial({
      color: 0xe879f9,
      toneMapped: false,
    });
    this.ionPinionMeshes = [];

    for (let i = -1; i <= 1; i += 2) {
      const pivot = new THREE.Group();
      pivot.position.set(i * 0.42, 0.22, 0.12);
      const wing = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.04, 0.82), wingMembraneMat);
      wing.position.set(i * 0.88, 0, 0.18);
      pivot.add(wing);

      const pinion = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.95, 4), this.ionPinionMat);
      pinion.rotation.z = -i * Math.PI * 0.5;
      pinion.position.set(i * 1.85, 0.04, 0.12);
      pinion.visible = false;
      pivot.add(pinion);
      this.ionPinionMeshes.push(pinion);

      this.gliderWingsGroup.add(pivot);
      this.wingPivots.push({ pivot, side: i });
    }
    this.gliderWingsGroup.visible = false;
    this.group.add(this.gliderWingsGroup);

    // F) Equipped Gear Visuals: Hull Shoulder Crest, Twin Weapon Blades, Propulsion Halo, Core Crown
    this.gearHullMat = new THREE.MeshStandardMaterial({
      color: 0x102a40,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.72,
      roughness: 0.25,
      metalness: 0.7,
      flatShading: true,
    });
    this.gearHullGroup = new THREE.Group();
    for (const s of [-1, 1]) {
      const pauldron = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 0), this.gearHullMat);
      pauldron.scale.set(0.65, 0.85, 1.45);
      pauldron.position.set(s * 0.62, 0.3, -0.15);
      this.gearHullGroup.add(pauldron);
    }
    this.gearHullGroup.visible = false;
    this.group.add(this.gearHullGroup);

    this.gearWeaponMat = new THREE.MeshBasicMaterial({
      color: 0x67e8f9,
      transparent: true,
      opacity: 0.9,
      toneMapped: false,
    });
    this.gearWeaponGroup = new THREE.Group();
    for (const s of [-1, 1]) {
      const blade = new THREE.Mesh(new THREE.ConeGeometry(0.11, 1.25, 4), this.gearWeaponMat);
      blade.rotation.x = -Math.PI * 0.5;
      blade.position.set(s * 0.58, 0.05, -0.92);
      this.gearWeaponGroup.add(blade);
    }
    this.gearWeaponGroup.visible = false;
    this.group.add(this.gearWeaponGroup);

    this.gearCoreMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.75,
      toneMapped: false,
    });
    this.gearCoreRing = new THREE.Mesh(new THREE.TorusGeometry(1.16, 0.032, 8, 40), this.gearCoreMat);
    this.gearCoreRing.rotation.x = Math.PI * 0.32;
    this.gearCoreRing.visible = false;
    this.group.add(this.gearCoreRing);
  }

  applyRigAttachments(att = {}) {
    this.rigAttachments = { ...this.rigAttachments, ...att };
    this.pressurePlatesGroup.visible = Boolean(this.rigAttachments.pressurePlates);
    this.hydroJetsGroup.visible = Boolean(this.rigAttachments.hydroJets);
    this.fractureClawsGroup.visible = Boolean(this.rigAttachments.fractureClaws);
    if (this.clawMat && this.rigAttachments.weaponRarityHex) {
      this.clawMat.color.setHex(this.rigAttachments.weaponRarityHex);
    }
    for (const m of this.ionPinionMeshes) {
      m.visible = Boolean(this.rigAttachments.ionPinions);
    }

    // Visible Gear Slot Upgrades on the 3D Organism + Combat VFX!
    const hullTier = this.rigAttachments.hullTier || 0;
    const wepTier = this.rigAttachments.weaponTier || 0;
    const propTier = this.rigAttachments.propulsionTier || 0;
    const coreTier = this.rigAttachments.coreTier || 0;

    if (this.gearHullGroup) {
      this.gearHullGroup.visible = hullTier >= 1;
      this.gearHullGroup.scale.setScalar(1 + hullTier * 0.09);
      this.gearHullMat.emissive.setHex(this.rigAttachments.hullRarityHex || 0x38bdf8);
    }
    if (this.gearWeaponGroup) {
      this.gearWeaponGroup.visible = wepTier >= 1;
      this.gearWeaponGroup.scale.setScalar(1 + wepTier * 0.12);
      const wHex = this.rigAttachments.weaponRarityHex || 0x67e8f9;
      this.gearWeaponMat.color.setHex(wHex);
      if (this.slashMat) this.slashMat.color.setHex(wHex);
      if (this.lanceMat) this.lanceMat.color.setHex(wHex);
      if (this.slashArc) this.slashArc.scale.setScalar(1 + wepTier * 0.14);
    }
    if (this.gearCoreRing) {
      this.gearCoreRing.visible = coreTier >= 1;
      this.gearCoreMat.color.setHex(this.rigAttachments.coreRarityHex || 0x38bdf8);
    }
    if (propTier >= 1 && this.rigAttachments.propulsionRarityHex) {
      const pHex = this.rigAttachments.propulsionRarityHex;
      for (const tr of this.trails) {
        tr.mat?.color?.setHex(pHex);
      }
      if (this.wakeMat) this.wakeMat.color.setHex(pHex);
    }
  }

  consumeCharge(amount) {
    if (this.charge < amount) return false;
    this.charge = Math.max(0, this.charge - amount);
    this.chargeRegenDelay = this.chargeRegenDelayBase;
    return true;
  }

  applyDerivedStats(stats, baseParryWindow = 0.36) {
    if (!stats) return;
    const prevMaxInt = this.maxIntegrity;
    const prevMaxChg = this.maxCharge;

    this.maxIntegrity = stats.maxIntegrity || 100;
    this.maxCharge = stats.maxCharge || 100;
    this.chargeRegenRate = stats.chargeRegenRate || 30;
    this.chargeRegenDelayBase = stats.chargeRegenDelay || 0.54;
    this.maxFlasks = stats.maxFlasks || 3;
    this.flaskHeal = stats.flaskHeal || 48;
    this.damageReduction = stats.damageReduction || 0;
    this.knockbackReduction = stats.knockbackReduction || 0;
    this.parryWindow = baseParryWindow + (stats.parryWindowBonus || 0);

    // Preserve integrity/charge ratio smoothly and grant net gains immediately
    if (this.maxIntegrity > prevMaxInt) {
      this.integrity = Math.min(this.maxIntegrity, this.integrity + (this.maxIntegrity - prevMaxInt));
    } else {
      this.integrity = Math.min(this.maxIntegrity, this.integrity);
    }
    if (this.maxCharge > prevMaxChg) {
      this.charge = Math.min(this.maxCharge, this.charge + (this.maxCharge - prevMaxChg));
    } else {
      this.charge = Math.min(this.maxCharge, this.charge);
    }
    this.flasks = Math.min(this.maxFlasks, this.flasks);
  }

  triggerCounterResonance(duration = 3.2) {
    this.counterResonanceTimer = Math.max(this.counterResonanceTimer, duration);
  }

  refundCharge(amount) {
    this.charge = Math.min(this.maxCharge, this.charge + amount);
    this.chargeRegenDelay = 0;
  }

  isParrying() {
    return this.parryTimer > 0;
  }

  startParry() {
    // Allow responsive Sekiro-style parry-cancel out of attack recovery!
    const inActiveStartup = this.attackTimer > this.attackDuration * 0.65;
    if (this.parryCooldown > 0 || inActiveStartup) return false;
    if (!this.consumeCharge(12)) return false;
    // Cancel lingering attack recovery smoothly when raising parry dome
    this.attackTimer = 0;
    this.slashArc.visible = false;
    this.lanceMesh.visible = false;
    const resBonus = this.counterResonanceTimer > 0 ? 1.25 : 1.0;
    this.parryTimer = this.parryWindow * resBonus;
    this.parryCooldown = 0.52;
    this.parryDome.visible = true;
    this.parryDome.scale.setScalar(0.85);
    return true;
  }

  cancelAttackForDodge() {
    this.attackTimer = 0;
    this.slashArc.visible = false;
    this.lanceMesh.visible = false;
  }

  startAttack({ heavy = false, isDashing = false, hasDrosteMomentum = false } = {}) {
    if (this.attackTimer > 0.04) return null;

    let kind = 'light-1';
    let cost = 14;
    let duration = 0.24;

    if (hasDrosteMomentum && (heavy || isDashing)) {
      kind = 'plunge';
      cost = 24;
      duration = 0.42;
      this.comboStep = 0;
    } else if (heavy) {
      kind = 'heavy';
      cost = 30;
      duration = 0.4;
      this.comboStep = 0;
    } else if (isDashing) {
      kind = 'dash-strike';
      cost = 16;
      duration = 0.28;
      this.comboStep = 2;
      this.comboResetTimer = 0.95;
    } else {
      this.comboStep = this.comboResetTimer > 0 ? (this.comboStep % 3) + 1 : 1;
      this.comboResetTimer = 0.95;
      kind = `light-${this.comboStep}`;
      cost = this.comboStep === 3 ? 20 : 14;
      duration = this.comboStep === 3 ? 0.32 : 0.23;
    }

    if (!this.consumeCharge(cost)) return null;

    this.attackKind = kind;
    this.attackDuration = duration;
    this.attackTimer = duration;
    this.attackDidHit = false;

    const isLance = kind === 'light-3' || kind === 'dash-strike' || kind === 'plunge';
    this.slashArc.visible = !isLance || kind === 'plunge';
    this.lanceMesh.visible = isLance;

    if (kind === 'plunge') {
      this.slashMat.color.setHex(0xc084fc);
      this.lanceMat.color.setHex(0xfde047);
      this.slashArc.scale.setScalar(1.75);
      this.lanceMesh.scale.setScalar(1.45);
    } else if (kind === 'heavy') {
      this.slashMat.color.setHex(0xfde047);
      this.slashArc.scale.setScalar(1.52);
    } else if (kind === 'dash-strike') {
      this.lanceMat.color.setHex(0x5eead4);
      this.lanceMesh.scale.setScalar(1.15);
    } else if (kind === 'light-3') {
      this.lanceMat.color.setHex(0x38bdf8);
      this.lanceMesh.scale.setScalar(1.22);
    } else {
      this.slashMat.color.setHex(kind === 'light-2' ? 0x5eead4 : 0x67e8f9);
      this.slashArc.scale.setScalar(kind === 'light-2' ? 1.12 : 1.0);
    }

    return { kind, comboStep: this.comboStep };
  }

  takeDamage(amount, { extraMitigation = 0 } = {}) {
    const totalRed = Math.min(0.7, (this.damageReduction || 0) + (extraMitigation || 0));
    const finalDmg = Math.max(1, Math.round(amount * (1 - totalRed)));
    this.integrity = Math.max(0, this.integrity - finalDmg);
    this.hitFlash = 1.0;
    return this.integrity <= 0;
  }

  healIntegrity(amount) {
    this.integrity = Math.min(this.maxIntegrity, this.integrity + amount);
  }

  useFlask() {
    if (this.flasks <= 0 || this.flaskCooldown > 0 || this.integrity >= this.maxIntegrity) {
      return false;
    }
    this.flasks -= 1;
    this.flaskCooldown = 0.85;
    this.integrity = Math.min(this.maxIntegrity, this.integrity + this.flaskHeal);
    this.charge = Math.min(this.maxCharge, this.charge + 30);
    return true;
  }

  restoreFull() {
    this.integrity = this.maxIntegrity;
    this.charge = this.maxCharge;
    this.flasks = this.maxFlasks;
    this.hitFlash = 0;
  }

  resetTrails(pos) {
    for (const tr of this.trails) {
      for (let i = 0; i < TRAIL_POINTS; i += 1) {
        tr.pts[i * 3] = pos.x;
        tr.pts[i * 3 + 1] = pos.y;
        tr.pts[i * 3 + 2] = pos.z;
      }
      tr.geo.attributes.position.needsUpdate = true;
      tr.initialized = true;
    }
  }

  update(dt, elapsedTime, physics, { hasDrosteMomentum = false } = {}) {
    // Regenerate Piezo-Charge after delay
    if (this.chargeRegenDelay > 0) {
      this.chargeRegenDelay = Math.max(0, this.chargeRegenDelay - dt);
    } else if (this.charge < this.maxCharge) {
      this.charge = Math.min(this.maxCharge, this.charge + this.chargeRegenRate * dt);
    }

    this.counterResonanceTimer = Math.max(0, this.counterResonanceTimer - dt);

    this.comboResetTimer = Math.max(0, this.comboResetTimer - dt);
    if (this.comboResetTimer <= 0 && this.attackTimer <= 0) {
      this.comboStep = 0;
    }

    this.hitFlash = Math.max(0, this.hitFlash - dt * 4.5);
    this.parryCooldown = Math.max(0, this.parryCooldown - dt);
    this.flaskCooldown = Math.max(0, this.flaskCooldown - dt);
    this.drosteGlow += ((hasDrosteMomentum ? 1 : 0) - this.drosteGlow) * Math.min(1, dt * 6);

    if (this.parryTimer > 0) {
      this.parryTimer = Math.max(0, this.parryTimer - dt);
      const tP = 1 - this.parryTimer / Math.max(0.05, this.parryWindow);
      this.parryDome.scale.setScalar(0.92 + Math.sin(tP * Math.PI) * 0.24);
      this.parryDome.rotation.y = elapsedTime * 4.2;
      this.parryMat.opacity = Math.sin(tP * Math.PI) * 0.85;
      if (this.parryTimer <= 0) this.parryDome.visible = false;
    }

    this.group.position.copy(physics.position);
    this.group.rotation.y = physics.facingYaw;

    const biome = physics.currentBiome || 'fluid';
    this.currentBiome = biome;

    // Reactive Biome Rim Color Adaptation (Fluid Cyan -> Land Amber -> Air Violet-Blue)
    if (biome === 'land') this._targetRimColor.setHex(0xfb923c);
    else if (biome === 'air') this._targetRimColor.setHex(0xa78bfa);
    else this._targetRimColor.setHex(0x22f3e8);
    this._biomeRimColor.lerp(this._targetRimColor, Math.min(1, dt * 4.5));
    this.coreMat.uniforms.uRimColor.value.copy(this._biomeRimColor);

    const targetPitch =
      biome === 'land' && physics.grounded
        ? 0
        : THREE.MathUtils.clamp(physics.velocity.y * 0.045, -0.45, 0.45);
    this.group.rotation.x += (targetPitch - this.group.rotation.x) * Math.min(1, dt * 8);

    // Animate diegetic Land Strider Limbs (visible when trait slotted OR adaptively while walking on Land)
    const speed = physics.velocity.length();
    const showLegs = this.rigAttachments.striderLimbs || biome === 'land';
    this.striderLimbsGroup.visible = showLegs;
    if (showLegs) {
      const horizSpeed = Math.hypot(physics.velocity.x, physics.velocity.z);
      const strideAmp = biome === 'land' && physics.grounded ? Math.min(0.65, horizSpeed * 0.06) : 0.08;
      for (const leg of this.striderLegs) {
        leg.pivot.rotation.x = Math.sin(elapsedTime * 11.0 + (leg.side > 0 ? 0 : Math.PI)) * strideAmp;
      }
    }

    // Animate diegetic Air Glider Wings & Ion Pinions (visible when trait slotted OR adaptively while gliding in Air!)
    const showWings =
      this.rigAttachments.gliderWings || this.rigAttachments.ionPinions || (biome === 'air' && physics.gliding);
    this.gliderWingsGroup.visible = showWings;
    if (showWings) {
      const spread = biome === 'air' ? 1.05 : biome === 'fluid' ? 0.78 : 0.42;
      const flap = biome === 'air' && physics.velocity.y > 2.5 ? Math.sin(elapsedTime * 14.0) * 0.35 : Math.sin(elapsedTime * 3.2) * 0.08;
      for (const wp of this.wingPivots) {
        wp.pivot.scale.x = spread;
        wp.pivot.rotation.z = wp.side * (biome === 'land' ? -0.58 : flap);
      }
    }

    // Update silicate shader uniforms
    const chargeNorm = this.charge / this.maxCharge;
    this.coreMat.uniforms.uTime.value = elapsedTime;
    this.coreMat.uniforms.uCharge.value = chargeNorm;
    this.coreMat.uniforms.uTelegraph.value =
      this.parryTimer > 0 ? 0.95 : physics.dashTimer > 0 ? 0.5 : this.drosteGlow * 0.45;
    this.coreMat.uniforms.uHitFlash.value = this.hitFlash;

    // Animate articulated trailing crystal tail-spine + hydro-foils & update world-space Wake Trails
    if (this.tailSegments?.length) {
      this.tailSegments.forEach((seg, idx) => {
        const wave = Math.sin(elapsedTime * (4.6 + speed * 0.45) - idx * 0.75);
        seg.position.x = wave * (0.06 + idx * 0.035);
        seg.rotation.y = wave * (0.14 + idx * 0.06);
        seg.rotation.x = Math.cos(elapsedTime * 3.2 - idx * 0.6) * 0.08;
      });
    }
    this.group.updateMatrixWorld(true);
    this.fins.forEach((fin, idx) => {
      const flutter = Math.sin(elapsedTime * (4.2 + speed * 0.45) + idx * 2.1) * 0.14;
      const sweep = THREE.MathUtils.clamp(speed * 0.035, 0, 0.45);
      fin.pivot.rotation.y = flutter;
      fin.pivot.rotation.x = -sweep + flutter * 0.5;

      const tr = this.trails[idx];
      if (tr) {
        fin.tipMarker.getWorldPosition(this._tmpTipPos);
        if (!tr.initialized) {
          this.resetTrails(this._tmpTipPos);
        } else {
          // Shift trail points backward
          for (let k = TRAIL_POINTS - 1; k > 0; k -= 1) {
            tr.pts[k * 3] = tr.pts[(k - 1) * 3];
            tr.pts[k * 3 + 1] = tr.pts[(k - 1) * 3 + 1];
            tr.pts[k * 3 + 2] = tr.pts[(k - 1) * 3 + 2];
          }
          tr.pts[0] = this._tmpTipPos.x;
          tr.pts[1] = this._tmpTipPos.y;
          tr.pts[2] = this._tmpTipPos.z;
          tr.geo.attributes.position.needsUpdate = true;
        }
        tr.mat.opacity = THREE.MathUtils.clamp(0.18 + speed * 0.04, 0.18, 0.78);
        tr.mat.color.setHex(
          hasDrosteMomentum ? 0xc084fc : physics.dashTimer > 0 ? 0xfde047 : idx === 0 ? 0x5eead4 : 0x38bdf8
        );
      }
    });

    // Charge ring reflects piezo charge + Droste Momentum aura
    this.chargeRing.rotation.z = elapsedTime * (0.9 + chargeNorm * 1.4);
    this.chargeRing.scale.setScalar(0.84 + chargeNorm * 0.22 + this.drosteGlow * 0.14);
    this.chargeRingMat.opacity = 0.28 + chargeNorm * 0.62;
    this.chargeRingMat.color.setHex(
      this.parryTimer > 0
        ? 0xfde047
        : hasDrosteMomentum
        ? 0xc084fc
        : physics.isInvulnerable()
        ? 0xfde047
        : 0x22f3e8
    );

    // Cavitation dash wake ring
    if (physics.dashTimer > 0) {
      const tDash = 1 - physics.dashTimer / 0.22;
      this.wakeRing.scale.setScalar(1 + tDash * 1.7);
      this.wakeMat.opacity = (1 - tDash) * 0.85;
    } else {
      this.wakeMat.opacity = Math.max(0, this.wakeMat.opacity - dt * 6);
    }

    // Attack VFX progression
    if (this.attackTimer > 0) {
      this.attackTimer = Math.max(0, this.attackTimer - dt);
      const t = 1 - this.attackTimer / this.attackDuration;
      const dirSign = this.attackKind === 'light-2' ? -1 : 1;
      this.slashArc.rotation.z = (-0.95 + t * 1.9) * dirSign;
      this.slashMat.opacity = Math.sin(t * Math.PI) * 0.94;
      if (this.lanceMesh.visible) {
        this.lanceMesh.position.z = -1.6 - t * 1.65;
        this.lanceMesh.rotation.y = elapsedTime * 9.0;
        this.lanceMat.opacity = Math.sin(t * Math.PI) * 0.92;
      }
      if (this.attackTimer <= 0) {
        this.slashArc.visible = false;
        this.lanceMesh.visible = false;
      }
    }
  }
}
