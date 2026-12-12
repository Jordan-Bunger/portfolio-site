/**
 * LoadoutSanctuaryDrawer — Clean Full-Screen Tabbed Overlay for:
 *   1. GEAR & SOCKETS (4 Player Slots + Inventory + Socketable Biome Cores)
 *   2. HYBRID EVOLUTION (3 Free Slots · 6 Cross-Biome Fluid/Land/Air Traits)
 *   3. CRAFT & DRONES (Forge Relic/Apex Gear, Socket Cores & Upgrade Bulwark/Striker/Siphon T1->T3)
 *   4. WORLD & SAVES (3 Biome Strongholds, Tri-Biome Apex Status & 3 localStorage Save Slots)
 */

import * as THREE from 'three';
import {
  DRONE_UPGRADE_COSTS,
  EVOLUTION_TRAITS,
  GEAR_CATALOG,
  GEAR_CATALOG_MAP,
  GEAR_SLOTS,
  RARITY_META,
  SOCKET_CORES,
  SOCKET_CORE_MAP,
  computeRpgLoadoutModifiers,
} from '../systems/RpgEvolutionSystem.js';
import { DRONE_BLUEPRINTS } from '../systems/HelperDroneMath.js';
import {
  buildCrystalCluster,
  buildEnergyVeinNodes,
  buildSegmentedPlateRing,
  createGlowAccentMaterial,
  createMineralTrimMaterial,
} from '../entities/ProceduralRigParts.js';

const DRONE_UNLOCK_HINTS = Object.freeze({
  bulwark: 'UNLOCK: Attune Monolith or defeat 2 Shallows foes',
  striker: 'UNLOCK: Vanquish VEX-KHAR (Abyssal Cathedral Boss)',
  siphon: 'UNLOCK: Light Chasm Rest Monolith in Zone 2',
});

function buildLoadoutPreviewMesh(mode, rpg, rigAtt) {
  const group = new THREE.Group();
  const anim = {
    mode,
    tailSegments: [],
    fins: [],
    wingPivots: [],
    gyroRings: [],
    pulseNodes: [],
    shieldPlate: null,
    halo: null,
    tier3Crown: null,
  };

  if (mode === 'bulwark' || mode === 'striker' || mode === 'siphon') {
    const bp = DRONE_BLUEPRINTS[mode];
    const tier = rpg?.droneTiers?.[mode] || 1;
    const bodyMat = createMineralTrimMaterial({
      color: 0x162436,
      emissive: bp.colorHex,
      emissiveIntensity: 0.62,
      roughness: 0.24,
      metalness: 0.72,
    });
    const darkTrimMat = createMineralTrimMaterial({
      color: 0x0b1624,
      emissive: bp.colorHex,
      emissiveIntensity: 0.24,
      roughness: 0.34,
      metalness: 0.78,
    });
    const glowMat = createGlowAccentMaterial(bp.colorHex, 0.92);

    if (mode === 'bulwark') {
      // Sculpted Phase-1 hexagonal Aegis defense construct
      const coreMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.64, 0.44, 6), bodyMat);
      coreMesh.rotation.x = Math.PI * 0.5;
      group.add(coreMesh);

      const reactorEye = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), glowMat);
      reactorEye.position.z = -0.26;
      group.add(reactorEye);
      anim.pulseNodes.push(reactorEye);

      const collar = buildSegmentedPlateRing({
        count: 6,
        radius: 0.76,
        plateWidth: 0.36,
        plateHeight: 0.28,
        plateDepth: 0.12,
        tilt: 0.28,
        material: darkTrimMat,
        glowColor: bp.colorHex,
      });
      collar.rotation.x = Math.PI * 0.5;
      group.add(collar);
      anim.gyroRings.push({ obj: collar, axis: 'z', speed: 0.45 });

      for (const sx of [-1, 1]) {
        const fin = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.68, 0.5), darkTrimMat);
        fin.position.set(sx * 0.72, 0.26, 0.22);
        fin.rotation.z = -sx * 0.32;
        group.add(fin);
      }

      const shieldPlate = new THREE.Group();
      shieldPlate.position.z = -1.02;
      const barrierDisc = new THREE.Mesh(
        new THREE.CircleGeometry(1.12, 6),
        new THREE.MeshBasicMaterial({
          color: 0x34d399,
          transparent: true,
          opacity: 0.3,
          side: THREE.DoubleSide,
          toneMapped: false,
          depthWrite: false,
        })
      );
      const barrierRim = new THREE.Mesh(new THREE.TorusGeometry(1.12, 0.036, 6, 6), glowMat);
      shieldPlate.add(barrierDisc, barrierRim);
      group.add(shieldPlate);
      anim.shieldPlate = shieldPlate;
    } else if (mode === 'striker') {
      // Sculpted Phase-1 swept-wing bio-plasma interceptor
      const coreMesh = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.48, 5), bodyMat);
      coreMesh.rotation.x = -Math.PI * 0.5;
      group.add(coreMesh);

      const noseSpike = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.58, 4), glowMat);
      noseSpike.rotation.x = -Math.PI * 0.5;
      noseSpike.position.z = -0.92;
      group.add(noseSpike);
      anim.pulseNodes.push(noseSpike);

      const thruster = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.1, 0.44, 6), glowMat);
      thruster.rotation.x = Math.PI * 0.5;
      thruster.position.z = 0.76;
      group.add(thruster);
      anim.pulseNodes.push(thruster);

      for (const sx of [-1, 1]) {
        const wingPivot = new THREE.Group();
        const mainWing = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.08, 0.44), bodyMat);
        mainWing.position.set(sx * 0.58, 0.02, 0.16);
        mainWing.rotation.y = -sx * 0.36;
        mainWing.rotation.z = -sx * 0.14;
        wingPivot.add(mainWing);

        const wingVein = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.035, 0.07), glowMat);
        wingVein.position.set(sx * 0.58, 0.07, 0.14);
        wingVein.rotation.y = -sx * 0.36;
        wingPivot.add(wingVein);

        const canard = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.06, 0.22), darkTrimMat);
        canard.position.set(sx * 0.36, -0.16, -0.26);
        canard.rotation.y = sx * 0.28;
        canard.rotation.z = sx * 0.45;
        wingPivot.add(canard);

        const nacelle = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 0.56, 6), darkTrimMat);
        nacelle.rotation.x = Math.PI * 0.5;
        nacelle.position.set(sx * 0.44, -0.1, 0.08);
        wingPivot.add(nacelle);

        group.add(wingPivot);
        anim.wingPivots.push({ pivot: wingPivot, side: sx, amp: 0.06 });
      }
    } else {
      // Sculpted Phase-1 harmonic crystalline restorative prism (Siphon-03)
      const coreMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.56, 1), bodyMat);
      coreMesh.scale.set(0.88, 1.25, 0.88);
      group.add(coreMesh);
      anim.pulseNodes.push(coreMesh);

      for (const sy of [-1, 1]) {
        const spire = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.58, 5), darkTrimMat);
        spire.position.y = sy * 0.88;
        if (sy < 0) spire.rotation.x = Math.PI;
        group.add(spire);
      }

      const prismRing = new THREE.Mesh(new THREE.TorusGeometry(0.84, 0.038, 8, 32), glowMat);
      group.add(prismRing);
      anim.gyroRings.push({ obj: prismRing, axis: 'x', speed: 1.15 });

      const crossRing = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.028, 8, 28), glowMat);
      crossRing.rotation.y = Math.PI * 0.5;
      group.add(crossRing);
      anim.gyroRings.push({ obj: crossRing, axis: 'y', speed: -1.45 });

      const nodes = buildEnergyVeinNodes({ count: 4, radius: 0.84, size: 0.11, color: 0x5eead4 });
      group.add(nodes);
      anim.gyroRings.push({ obj: nodes, axis: 'z', speed: 0.9 });
    }

    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(0.92, 0.028, 6, 32),
      createGlowAccentMaterial(bp.colorHex, 0.72)
    );
    halo.rotation.x = Math.PI * 0.5;
    group.add(halo);
    anim.halo = halo;

    if (tier >= 2) {
      for (const s of [-1, 1]) {
        const fin = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.72, 4), bodyMat);
        fin.position.set(s * 0.82, 0.28, 0.06);
        fin.rotation.z = -s * 0.65;
        group.add(fin);
      }
    }
    if (tier >= 3) {
      const crown = new THREE.Mesh(new THREE.TorusGeometry(1.12, 0.036, 6, 6), glowMat);
      crown.rotation.x = Math.PI * 0.35;
      group.add(crown);
      anim.tier3Crown = crown;

      const crest = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), glowMat);
      crest.position.set(0, 0.86, 0);
      group.add(crest);
      anim.pulseNodes.push(crest);
    }

    group.userData.anim = anim;
    return group;
  }

  // Default: Full Sculpted Phase-1 Silicate Organism Chassis (matching SilicatePlayer.js)
  // reflecting ALL equipped gear + slotted Hybrid Evolution traits + live swim animations!
  const att = rigAtt || {};
  const coreMat = createMineralTrimMaterial({
    color: 0x0c2438,
    emissive: 0x22f3e8,
    emissiveIntensity: 0.54,
    roughness: 0.22,
    metalness: 0.64,
  });
  const trimMat = createMineralTrimMaterial({
    color: 0x10283d,
    emissive: 0x22d3ee,
    emissiveIntensity: 0.38,
    roughness: 0.24,
    metalness: 0.72,
  });
  const veinMat = createGlowAccentMaterial(att.coreRarityHex || 0x5eead4, 0.92);

  const coreMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.62, 1), coreMat);
  coreMesh.scale.set(0.92, 0.72, 1.38);
  group.add(coreMesh);

  // Layered beveled dorsal & ventral carapace shell plates
  const dorsalMantle = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.56, 1.15, 6), trimMat);
  dorsalMantle.rotation.x = Math.PI * 0.5;
  dorsalMantle.position.set(0, 0.24, -0.08);
  dorsalMantle.scale.set(1.05, 1.0, 0.48);
  group.add(dorsalMantle);

  const ventralKeel = new THREE.Mesh(new THREE.ConeGeometry(0.32, 1.35, 5), trimMat);
  ventralKeel.rotation.x = -Math.PI * 0.5;
  ventralKeel.position.set(0, -0.22, -0.18);
  ventralKeel.scale.set(0.85, 1.0, 0.42);
  group.add(ventralKeel);

  // Forward crystalline sensor prow + lateral cheek plates & glowing ocular chevrons
  const prow = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.78, 4), coreMat);
  prow.rotation.x = -Math.PI * 0.5;
  prow.position.set(0, 0.04, -1.04);
  prow.scale.set(1.15, 1.0, 0.52);
  group.add(prow);

  for (const sx of [-1, 1]) {
    const cheekPlate = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.26, 0.76), trimMat);
    cheekPlate.position.set(sx * 0.44, 0.04, -0.34);
    cheekPlate.rotation.y = sx * 0.26;
    cheekPlate.rotation.z = -sx * 0.22;
    group.add(cheekPlate);

    const sensorVein = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.06, 0.52), veinMat);
    sensorVein.position.set(sx * 0.52, 0.08, -0.42);
    sensorVein.rotation.y = sx * 0.28;
    group.add(sensorVein);

    const shoulderBlade = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.72, 4), coreMat);
    shoulderBlade.position.set(sx * 0.62, 0.16, 0.08);
    shoulderBlade.rotation.x = Math.PI * 0.42;
    shoulderBlade.rotation.z = -sx * 0.52;
    group.add(shoulderBlade);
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
    material: coreMat,
    yOffset: 0.34,
  });
  dorsalCrest.rotation.x = -0.32;
  group.add(dorsalCrest);

  // 4-segment articulated trailing crystalline tail-spine (live undulating animation!)
  for (let s = 0; s < 4; s += 1) {
    const segPivot = new THREE.Group();
    segPivot.position.set(0, -0.02, 0.72 + s * 0.36);
    const sz = 0.28 - s * 0.05;
    const segMesh = new THREE.Mesh(
      new THREE.OctahedronGeometry(sz, 0),
      s % 2 === 0 ? coreMat : trimMat
    );
    segMesh.scale.set(0.72, 0.58, 1.45);
    segPivot.add(segMesh);

    const dorsalSpur = new THREE.Mesh(new THREE.ConeGeometry(sz * 0.28, sz * 1.35, 4), veinMat);
    dorsalSpur.position.set(0, sz * 0.72, 0.06);
    dorsalSpur.rotation.x = -0.45;
    segPivot.add(dorsalSpur);

    group.add(segPivot);
    anim.tailSegments.push({ pivot: segPivot, index: s });
  }

  // Three articulated multi-part radial hydro-foil fins (live animated swim stroke!)
  const finGeo = new THREE.ConeGeometry(0.24, 1.32, 4);
  finGeo.rotateX(Math.PI * 0.5);
  const finTrimGeo = new THREE.BoxGeometry(0.05, 0.05, 0.92);
  const finletGeo = new THREE.ConeGeometry(0.11, 0.56, 4);
  finletGeo.rotateX(Math.PI * 0.5);

  for (let i = 0; i < 3; i += 1) {
    const finPivot = new THREE.Group();
    const angle = (i / 3) * Math.PI * 2 + Math.PI * 0.5;
    finPivot.position.set(Math.cos(angle) * 0.54, Math.sin(angle) * 0.46, 0.4);
    const finMesh = new THREE.Mesh(finGeo, coreMat);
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

    group.add(finPivot);
    anim.fins.push({ pivot: finPivot, baseAngle: angle, index: i });
  }

  // Equipped Hull Tier / Abyssal Pressure Plates
  if (att.hullTier >= 1 || att.pressurePlates) {
    const hMat = createMineralTrimMaterial({
      color: 0x0f293d,
      emissive: att.hullRarityHex || 0x38bdf8,
      emissiveIntensity: 0.65,
      roughness: 0.28,
      metalness: 0.72,
    });
    for (const s of [-1, 1]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.54, 0.92), hMat);
      p.position.set(s * 0.68, 0.14, -0.05);
      p.rotation.z = s * 0.34;
      group.add(p);
    }
  }

  // Bio-Vent Hydro Jets
  if (att.hydroJets) {
    const jetMat = createGlowAccentMaterial(0x5eead4, 0.95);
    for (const s of [-1, 1]) {
      const pod = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.68, 6), trimMat);
      pod.rotation.x = Math.PI * 0.5;
      pod.position.set(s * 0.44, 0.46, 0.45);
      const glow = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 8), jetMat);
      glow.position.set(s * 0.44, 0.46, 0.8);
      group.add(pod, glow);
      anim.pulseNodes.push(glow);
    }
  }

  // Seismic Strider Limbs
  if (att.striderLimbs) {
    const legMat = createMineralTrimMaterial({
      color: 0x27202d,
      emissive: 0xf97316,
      emissiveIntensity: 0.55,
      roughness: 0.36,
      metalness: 0.65,
    });
    for (const s of [-1, 1]) {
      const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.06, 0.62, 5), legMat);
      upper.position.set(s * 0.42, -0.56, 0.12);
      upper.rotation.x = -0.35;
      const lower = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.58, 5), legMat);
      lower.position.set(s * 0.42, -0.94, 0.0);
      lower.rotation.x = Math.PI + 0.25;
      group.add(upper, lower);
    }
  }

  // Equipped Weapon Tier / Chitin Fracture Claws
  if (att.weaponTier >= 1 || att.fractureClaws) {
    const wMat = createGlowAccentMaterial(att.weaponRarityHex || 0x67e8f9, 0.92);
    for (const s of [-1, 1]) {
      const blade = new THREE.Mesh(new THREE.ConeGeometry(0.12, 1.18, 4), wMat);
      blade.rotation.x = -Math.PI * 0.5;
      blade.position.set(s * 0.68, -0.05, -0.82);
      blade.rotation.z = s * 0.22;
      group.add(blade);
    }
  }

  // Membrane Glider Wings & Ion-Draft Pinions
  if (att.gliderWings || att.ionPinions) {
    const wingMat = new THREE.MeshBasicMaterial({
      color: att.ionPinions ? 0xe879f9 : 0xa78bfa,
      transparent: true,
      opacity: 0.44,
      side: THREE.DoubleSide,
      toneMapped: false,
      depthWrite: false,
    });
    for (const s of [-1, 1]) {
      const pivot = new THREE.Group();
      pivot.position.set(s * 0.45, 0.18, 0.12);
      const w = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.04, 0.68), wingMat);
      w.position.set(s * 0.72, 0, 0);
      pivot.add(w);
      group.add(pivot);
      anim.wingPivots.push({ pivot, side: s, amp: 0.16 });
    }
  }

  // Diegetic orbital Piezo-Charge ring
  const chargeRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.96, 0.028, 8, 48),
    createGlowAccentMaterial(att.coreRarityHex || 0x22f3e8, 0.8)
  );
  chargeRing.rotation.x = Math.PI * 0.5;
  group.add(chargeRing);
  anim.halo = chargeRing;

  group.scale.setScalar(0.92);
  group.userData.anim = anim;
  return group;
}

export class LoadoutSanctuaryDrawer {
  constructor({
    onClose,
    onEquipItem,
    onSocketCore,
    onUnlockTrait,
    onToggleTrait,
    onCraftGear,
    onCraftCore,
    onUpgradeDrone,
    onSwitchSaveSlot,
    onTeleportBiome,
    onSwitchHub,
  } = {}) {
    this.callbacks = {
      onClose,
      onEquipItem,
      onSocketCore,
      onUnlockTrait,
      onToggleTrait,
      onCraftGear,
      onCraftCore,
      onUpgradeDrone,
      onSwitchSaveSlot,
      onTeleportBiome,
      onSwitchHub,
    };
    this.isOpen = false;
    this.activeTab = 'evolution'; // 'gear' | 'evolution' | 'craft' | 'world'
    this.previewTarget = 'chassis'; // 'chassis' | 'bulwark' | 'striker' | 'siphon'
    this._snapshot = null;
    this._previewRenderer = null;
    this._previewScene = null;
    this._previewCamera = null;
    this._previewMesh = null;
    this._previewRaf = null;
    this._previewRotY = 0.5;
    this._previewTime = 0;
    this._statusBanner = null; // { text, accent }
    this._buildDOM();
  }

  _buildDOM() {
    this.root = document.createElement('div');
    this.root.dataset.hudInteractive = 'true';
    this.root.style.cssText = `
      position: fixed;
      inset: 0;
      z-index: 65;
      display: none;
      align-items: center;
      justify-content: center;
      background: rgba(3, 11, 20, 0.78);
      backdrop-filter: blur(10px);
      font-family: "JetBrains Mono", ui-monospace, monospace;
      color: #e2e8f0;
      padding: 18px;
      pointer-events: auto;
    `;

    this.root.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.root.addEventListener('click', (e) => {
      if (e.target === this.root) this.close();
      e.stopPropagation();
    });
    this.root.addEventListener('wheel', (e) => e.stopPropagation(), { passive: true });

    this.card = document.createElement('div');
    this.card.style.cssText = `
      width: min(920px, 95vw);
      max-height: 86vh;
      display: flex;
      flex-direction: column;
      border-radius: 14px;
      border: 1px solid rgba(94, 234, 212, 0.35);
      background: linear-gradient(160deg, rgba(8, 22, 36, 0.96), rgba(11, 18, 32, 0.97));
      box-shadow: 0 24px 70px rgba(0, 0, 0, 0.65);
      overflow: hidden;
    `;
    this.root.appendChild(this.card);
    document.body.appendChild(this.root);
  }

  open(snapshot, initialTab = null, { highlightUid = null, highlightCoreId = null } = {}) {
    if (initialTab) this.activeTab = initialTab;
    this._highlightUid = highlightUid || null;
    this._highlightCoreId = highlightCoreId || null;
    this._statusBanner =
      highlightUid || highlightCoreId
        ? {
            text: highlightUid
              ? 'New discovery highlighted below — press EQUIP to transform your 3D chassis!'
              : 'New Socket Core highlighted above — select an open socket slot to install!',
            accent: '#fde047',
          }
        : null;
    this.isOpen = true;
    this.root.style.display = 'flex';
    this.update(snapshot);
    this._startPreviewLoop();
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this._highlightUid = null;
    this._highlightCoreId = null;
    this.root.style.display = 'none';
    this._stopPreviewLoop();
    this.callbacks.onClose?.();
  }

  _mountPreview3D() {
    const mount = this.card.querySelector('[data-el="loadout-3d-mount"]');
    if (!mount) return;
    if (!this._previewRenderer) {
      this._previewRenderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      this._previewRenderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      this._previewRenderer.setSize(220, 145);
      this._previewScene = new THREE.Scene();
      this._previewCamera = new THREE.PerspectiveCamera(42, 220 / 145, 0.1, 30);
      this._previewCamera.position.set(0, 0.65, 4.4);
      this._previewCamera.lookAt(0, 0, 0);
      this._previewScene.add(new THREE.AmbientLight(0x93c5fd, 0.95));
      const key = new THREE.DirectionalLight(0xffffff, 1.55);
      key.position.set(4, 6, 5);
      this._previewScene.add(key);
      const rim = new THREE.DirectionalLight(0x38bdf8, 0.9);
      rim.position.set(-4, -2, -4);
      this._previewScene.add(rim);
    }
    const canvas = this._previewRenderer.domElement;
    canvas.style.cssText = 'width:100%;height:100%;display:block;';
    mount.innerHTML = '';
    mount.appendChild(canvas);

    if (this._previewMesh) {
      this._previewScene.remove(this._previewMesh);
      this._previewMesh = null;
    }
    const rpg = this._snapshot?.rpg;
    const mods = computeRpgLoadoutModifiers(rpg);
    this._previewMesh = buildLoadoutPreviewMesh(this.previewTarget, rpg, mods.rigAttachments);
    this._previewScene.add(this._previewMesh);
  }

  _startPreviewLoop() {
    if (this._previewRaf) return;
    let lastTs = performance.now();
    const tick = (now = performance.now()) => {
      if (!this.isOpen) {
        this._previewRaf = null;
        return;
      }
      this._previewRaf = requestAnimationFrame(tick);
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) * 0.001));
      lastTs = now;
      this._previewTime += dt;
      const t = this._previewTime;

      if (this._previewMesh) {
        this._previewRotY += dt * 0.72;
        this._previewMesh.rotation.y = this._previewRotY;
        this._previewMesh.rotation.x = 0.14 + Math.sin(t * 1.4) * 0.05;
        this._previewMesh.position.y = Math.sin(t * 2.1) * 0.08;

        const anim = this._previewMesh.userData?.anim;
        if (anim) {
          // Articulated undulating crystalline tail-spine
          for (let i = 0; i < anim.tailSegments.length; i += 1) {
            const seg = anim.tailSegments[i];
            const phase = t * 4.4 - seg.index * 0.75;
            seg.pivot.position.x = Math.sin(phase) * (0.045 + seg.index * 0.032);
            seg.pivot.rotation.y = Math.cos(phase) * 0.24;
            seg.pivot.rotation.z = Math.sin(phase) * 0.12;
          }
          // Radial hydro-foil swimming stroke
          for (let i = 0; i < anim.fins.length; i += 1) {
            const f = anim.fins[i];
            const stroke = Math.sin(t * 3.8 + f.index * 2.09);
            f.pivot.rotation.x = stroke * 0.18;
            f.pivot.rotation.y = Math.cos(t * 3.8 + f.index * 2.09) * 0.14;
          }
          // Wings / canards gentle glide sway
          for (let i = 0; i < anim.wingPivots.length; i += 1) {
            const w = anim.wingPivots[i];
            w.pivot.rotation.z = w.side * Math.sin(t * 3.1) * w.amp;
          }
          // Rotating drone gyro rings / collars
          for (let i = 0; i < anim.gyroRings.length; i += 1) {
            const g = anim.gyroRings[i];
            g.obj.rotation[g.axis] += dt * g.speed;
          }
          // Subtle pulse on reactor cores / thrusters / crests
          for (let i = 0; i < anim.pulseNodes.length; i += 1) {
            const s = 1 + Math.sin(t * 4.2 + i * 1.1) * 0.1;
            anim.pulseNodes[i].scale.setScalar(s);
          }
          if (anim.shieldPlate) {
            anim.shieldPlate.position.z = -1.02 - Math.sin(t * 2.6) * 0.07;
            anim.shieldPlate.rotation.z = t * 0.35;
          }
          if (anim.halo) {
            anim.halo.rotation.z = t * 0.75;
            anim.halo.rotation.x = Math.PI * 0.5 + Math.sin(t * 1.8) * 0.12;
          }
          if (anim.tier3Crown) {
            anim.tier3Crown.rotation.z = -t * 1.15;
          }
        }
      }
      if (this._previewRenderer && this._previewScene && this._previewCamera) {
        this._previewRenderer.render(this._previewScene, this._previewCamera);
      }
    };
    tick();
  }

  _stopPreviewLoop() {
    if (this._previewRaf) {
      cancelAnimationFrame(this._previewRaf);
      this._previewRaf = null;
    }
  }

  update(snapshot) {
    this._snapshot = snapshot;
    if (!this.isOpen || !snapshot) return;
    this._render();
  }

  _render() {
    const s = this._snapshot;
    if (!s) return;
    const rpg = s.rpg;
    const tabs = [
      { id: 'evolution', label: 'EVOLUTION (3 SLOTS)' },
      { id: 'gear', label: 'GEAR & SOCKETS' },
      { id: 'craft', label: 'CRAFT & DRONES' },
      { id: 'world', label: 'ATOLL & SAVES' },
    ];

    const bodyHtml =
      this.activeTab === 'evolution'
        ? this._renderEvolutionTab(rpg)
        : this.activeTab === 'gear'
        ? this._renderGearTab(rpg)
        : this.activeTab === 'craft'
        ? this._renderCraftTab(s)
        : this._renderWorldTab(s);

    this.card.innerHTML = `
      <!-- Expedition Hub Top Switcher -->
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 18px;border-bottom:1px solid rgba(52,211,153,0.22);background:rgba(2,10,18,0.94);flex-wrap:wrap;">
        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
          <span style="font-size:9px;letter-spacing:0.14em;color:#64748b;margin-right:4px;">EXPEDITION HUB</span>
          <button type="button" data-hub-switch="map" style="cursor:pointer;padding:4px 10px;border-radius:999px;border:1px solid rgba(192,132,252,0.35);background:rgba(15,23,42,0.65);color:#cbd5e1;font-family:inherit;font-size:9px;font-weight:700;">&#9678; 3D MAP</button>
          <button type="button" data-hub-switch="objectives" style="cursor:pointer;padding:4px 10px;border-radius:999px;border:1px solid rgba(250,204,21,0.4);background:rgba(15,23,42,0.65);color:#cbd5e1;font-family:inherit;font-size:9px;font-weight:700;">&#10022; OBJECTIVES</button>
          <button type="button" data-hub-switch="codex" style="cursor:pointer;padding:4px 10px;border-radius:999px;border:1px solid rgba(56,189,248,0.35);background:rgba(15,23,42,0.65);color:#cbd5e1;font-family:inherit;font-size:9px;font-weight:700;">&#9672; CODEX</button>
          <button type="button" data-hub-switch="loadout" data-active="true" style="cursor:pointer;padding:4px 10px;border-radius:999px;border:1px solid rgba(52,211,153,0.85);background:rgba(6,78,59,0.55);color:#f0fdfa;font-family:inherit;font-size:9px;font-weight:700;">&#11041; LOADOUT</button>
          ${
            s.nexusUnlocked
              ? `<button type="button" data-hub-switch="nexus" style="cursor:pointer;padding:4px 10px;border-radius:999px;border:1px solid rgba(94,234,212,0.52);background:rgba(6,78,59,0.55);color:#a7f3d0;font-family:inherit;font-size:9px;font-weight:700;">&#10022; ENTER NEXUS</button>`
              : ''
          }
        </div>
        <span style="font-size:9px;color:#64748b;">${s.activeDevice === 'gamepad' ? 'D-Pad Navigate · LB/RB Tabs · A Select · B Close' : 'Click Tabs · I / Esc Close'}</span>
      </div>
      <div style="display:flex;justify-content:space-between;align-items:center;padding:12px 18px;border-bottom:1px solid rgba(148,163,184,0.2);gap:12px;flex-wrap:wrap;">
        <div>
          <div style="font-size:10px;letter-spacing:0.16em;color:#5eead4;">SILICATE SANCTUARY // BUILDCRAFT</div>
          <div style="font-size:15px;font-weight:700;margin-top:2px;">EXO-ORGANISM LOADOUT &amp; SQUAD FORGE</div>
        </div>
        <div style="display:flex;gap:10px;align-items:center;font-size:11px;flex-wrap:wrap;">
          <span style="color:#fde047;">✦ ${s.shards} Shards</span>
          <span style="color:#22d3ee;">💧 ${rpg.essence.hydro} Hydro</span>
          <span style="color:#fb923c;">🪨 ${rpg.essence.lithic} Lithic</span>
          <span style="color:#c084fc;">🪽 ${rpg.essence.aero} Aero</span>
          <button data-action="close" style="cursor:pointer;padding:6px 12px;border-radius:8px;border:1px solid rgba(248,113,113,0.45);background:rgba(127,29,29,0.35);color:#fecaca;font-family:inherit;font-size:11px;">${
            s.activeDevice === 'gamepad' ? 'CLOSE [B]' : 'CLOSE [I / ESC]'
          }</button>
        </div>
      </div>
      <div style="display:flex;gap:6px;padding:10px 18px;border-bottom:1px solid rgba(148,163,184,0.16);background:rgba(4,12,22,0.55);flex-wrap:wrap;">
        ${tabs
          .map(
            (t) => `
          <button data-tab="${t.id}" data-active="${this.activeTab === t.id ? 'true' : 'false'}" style="cursor:pointer;padding:7px 13px;border-radius:8px;border:1px solid ${
            this.activeTab === t.id ? '#5eead4' : 'rgba(148,163,184,0.22)'
          };background:${
              this.activeTab === t.id ? 'rgba(20,184,166,0.22)' : 'rgba(15,23,42,0.55)'
            };color:${this.activeTab === t.id ? '#99f6e4' : '#94a3b8'};font-family:inherit;font-size:11px;font-weight:600;">
            ${t.label}
          </button>`
          )
          .join('')}
      </div>
      <!-- Live 3D Build Turntable Strip (Updates Instantly with Equipped Gear, Traits & Drone Tiers!) -->
      <div style="display:flex;align-items:center;gap:14px;padding:10px 18px;border-bottom:1px solid rgba(148,163,184,0.16);background:radial-gradient(circle at 18% 50%, rgba(14,48,70,0.65), rgba(4,12,22,0.85));flex-wrap:wrap;">
        <div data-el="loadout-3d-mount" style="width:210px;height:130px;border-radius:10px;border:1px solid rgba(94,234,212,0.38);background:rgba(3,10,20,0.85);overflow:hidden;flex-shrink:0;"></div>
        <div style="flex:1;min-width:220px;display:flex;flex-direction:column;gap:6px;">
          <div style="font-size:10px;letter-spacing:0.14em;color:#5eead4;font-weight:700;">
            LIVE 3D RIG PREVIEW &middot; ${this.previewTarget.toUpperCase()}
          </div>
          <div style="font-size:10px;color:#cbd5e1;line-height:1.45;">
            Equipping higher-rarity Hull, Weapon, Propulsion, Core gear &amp; Hybrid Evolution traits visibly transforms your organism&rsquo;s 3D silhouette, slash arcs, and thruster wakes.
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            ${['chassis', 'bulwark', 'striker', 'siphon']
              .map(
                (pt) => `
              <button type="button" data-preview-target="${pt}" style="cursor:pointer;padding:4px 9px;border-radius:999px;border:1px solid ${
                  this.previewTarget === pt ? '#5eead4' : 'rgba(148,163,184,0.32)'
                };background:${
                  this.previewTarget === pt ? 'rgba(13,148,136,0.28)' : 'rgba(15,23,42,0.7)'
                };color:${this.previewTarget === pt ? '#f0fdfa' : '#94a3b8'};font-family:inherit;font-size:9px;font-weight:700;">
                3D: ${pt.toUpperCase()}
              </button>
            `
              )
              .join('')}
          </div>
        </div>
      </div>

      <div style="padding:16px 18px;overflow-y:auto;flex:1;">
        ${
          this._statusBanner
            ? `<div data-el="loadout-status" style="margin-bottom:12px;padding:8px 12px;border-radius:8px;border:1px solid ${this._statusBanner.accent}99;background:rgba(15,23,42,0.86);color:${this._statusBanner.accent};font-size:11px;font-weight:600;display:flex;align-items:center;gap:8px;">
                <span>&#9670;</span>
                <span>${this._statusBanner.text}</span>
              </div>`
            : ''
        }
        ${bodyHtml}
      </div>
    `;

    this.card.querySelector('[data-action="close"]')?.addEventListener('click', () => this.close());
    this.card.querySelectorAll('[data-hub-switch]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const dest = btn.dataset.hubSwitch;
        if (dest !== 'loadout') this.callbacks.onSwitchHub?.(dest);
      });
    });
    this.card.querySelectorAll('[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.activeTab = btn.dataset.tab;
        this._statusBanner = null;
        this._render();
      });
    });
    this.card.querySelectorAll('[data-preview-target]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.previewTarget = btn.dataset.previewTarget;
        this._render();
      });
    });

    this._bindTabActions();
    this._mountPreview3D();
  }

  _renderEvolutionTab(rpg) {
    const slotted = rpg.slottedTraits || [];
    return `
      <div style="margin-bottom:14px;padding:10px 12px;border-radius:10px;border:1px solid rgba(94,234,212,0.25);background:rgba(15,23,42,0.62);font-size:11px;">
        <strong>ACTIVE HYBRID SLOTS (${slotted.length}/3):</strong>
        <span style="color:#94a3b8;margin-left:8px;">Mix or stack Fluid, Land &amp; Air mutations — every slotted trait visibly morphs your 3D rig and cross-pollinates across all biomes!</span>
      </div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(265px,1fr));gap:10px;">
        ${EVOLUTION_TRAITS.map((tr) => {
          const unlocked = rpg.unlockedTraits.includes(tr.id);
          const active = slotted.includes(tr.id);
          const avail = rpg.essence[tr.essenceKey] || 0;
          const canAfford = avail >= tr.cost;
          return `
            <div style="padding:12px;border-radius:10px;border:1px solid ${
              active ? tr.accent : 'rgba(148,163,184,0.22)'
            };background:${active ? 'rgba(30,41,59,0.85)' : 'rgba(15,23,42,0.55)'};display:flex;flex-direction:column;gap:6px;">
              <div style="display:flex;justify-content:space-between;align-items:center;font-size:10px;">
                <span style="color:${tr.accent};font-weight:700;letter-spacing:0.1em;">${tr.biome.toUpperCase()} MUTATION</span>
                <span style="color:${active ? '#34d399' : unlocked ? '#94a3b8' : '#fde047'};">
                  ${active ? '● SLOTTED' : unlocked ? 'UNLOCKED' : `${tr.cost} ${tr.essenceKey.toUpperCase()}`}
                </span>
              </div>
              <div style="font-size:12px;font-weight:700;color:#f8fafc;">${tr.name}</div>
              <div style="font-size:10px;color:#cbd5e1;">In-Biome: ${tr.inBiome}</div>
              <div style="font-size:10px;color:#93c5fd;">Cross-Biome: ${tr.crossBiome}</div>
              <div style="margin-top:auto;padding-top:6px;">
                ${
                  unlocked
                    ? `<button type="button" data-focus-id="trait:${tr.id}" data-toggle-trait="${tr.id}" data-trait-name="${tr.name}" data-trait-active="${active ? 'true' : 'false'}" style="width:100%;cursor:pointer;padding:6px;border-radius:7px;border:1px solid ${tr.accent};background:${
                        active ? 'rgba(239,68,68,0.2)' : 'rgba(20,184,166,0.22)'
                      };color:#f8fafc;font-family:inherit;font-size:11px;">${
                        active ? 'UNSLOT TRAIT' : 'EQUIP INTO HYBRID SLOT'
                      }</button>`
                    : `<button type="button" data-focus-id="trait:${tr.id}" data-unlock-trait="${tr.id}" data-can-afford="${
                        canAfford ? 'true' : 'false'
                      }" data-feedback-msg="${
                        canAfford
                          ? ''
                          : `Not enough ${tr.essenceKey.toUpperCase()} Essence to evolve ${tr.name} (need ${
                              tr.cost - avail
                            } more — have ${avail}/${tr.cost}).`
                      }" style="width:100%;cursor:pointer;opacity:${canAfford ? 1 : 0.62};padding:6px;border-radius:7px;border:1px solid ${tr.accent};background:rgba(15,23,42,0.8);color:${tr.accent};font-family:inherit;font-size:11px;">EVOLVE (${tr.cost} ${tr.essenceKey.toUpperCase()})${
                        canAfford ? '' : ' · LOCKED'
                      }</button>`
                }
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;
  }

  _renderGearTab(rpg) {
    const invMap = new Map((rpg.inventory || []).map((it) => [it.uid, it]));
    const availCores = rpg.socketCores || [];

    return `
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px;margin-bottom:16px;">
        ${GEAR_SLOTS.map((slot) => {
          const item = invMap.get(rpg.equipped?.[slot]);
          const tpl = item ? GEAR_CATALOG_MAP[item.catalogId] : null;
          const rar = item ? RARITY_META[item.rarity] || RARITY_META.common : RARITY_META.common;
          const openSockets = item ? Math.max(0, (item.maxSockets || 0) - (item.sockets?.length || 0)) : 0;
          return `
            <div style="padding:11px;border-radius:10px;border:1px solid ${rar.color};background:rgba(15,23,42,0.72);">
              <div style="font-size:9px;letter-spacing:0.12em;color:${rar.color};">${slot.toUpperCase()} · ${rar.label}</div>
              <div style="font-size:12px;font-weight:700;margin:4px 0;">${item?.name || 'Empty'}</div>
              <div style="font-size:10px;color:#94a3b8;">${tpl?.summary || ''}</div>
              <div style="margin-top:8px;font-size:10px;color:#cbd5e1;">
                Sockets (${item?.sockets?.length || 0}/${item?.maxSockets || 0}):
                ${(item?.sockets || [])
                  .map((cid) => `<span style="display:inline-block;margin:2px 3px 0 0;padding:2px 6px;border-radius:999px;background:rgba(56,189,248,0.2);color:#7dd3fc;">${SOCKET_CORE_MAP[cid]?.name || cid}</span>`)
                  .join('')}
              </div>
              ${
                openSockets > 0 && availCores.length > 0
                  ? `<div style="margin-top:8px;display:flex;gap:4px;flex-wrap:wrap;">
                      ${[...new Set(availCores)]
                        .map(
                          (cid) => {
                            const isHlCore = this._highlightCoreId && cid === this._highlightCoreId;
                            return `<button type="button" data-focus-id="socket:${slot}:${cid}" data-socket-item="${item.uid}" data-socket-core="${cid}"${
                              isHlCore ? ' data-autofocus="true"' : ''
                            } style="cursor:pointer;padding:4px 7px;border-radius:6px;border:1px solid ${
                              isHlCore ? '#fde047' : '#38bdf8'
                            };background:${
                              isHlCore ? 'rgba(217,119,6,0.38)' : 'rgba(14,116,144,0.3)'
                            };color:${isHlCore ? '#fef08a' : '#e0f2fe'};font-family:inherit;font-size:9px;font-weight:${
                              isHlCore ? '800' : '600'
                            };">+ ${SOCKET_CORE_MAP[cid]?.name || cid}${isHlCore ? ' ★ NEW' : ''}</button>`;
                          }
                        )
                        .join('')}
                    </div>`
                  : `<div style="margin-top:8px;">
                      <button type="button" data-focus-id="gear-slot:${slot}" data-gear-slot="${slot}" data-feedback-msg="${
                        !item
                          ? `No ${slot.toUpperCase()} gear equipped.`
                          : (item.maxSockets || 0) === 0
                          ? `No sockets available on ${item.name}. Equip Rare/Apex gear for socket slots.`
                          : openSockets === 0
                          ? `All ${item.maxSockets} socket(s) on ${item.name} are already filled.`
                          : `${openSockets} open socket(s) on ${item.name}, but no loose Socket Cores in inventory — forge one in CRAFT & DRONES.`
                      }" style="width:100%;cursor:pointer;opacity:0.72;padding:4px 7px;border-radius:6px;border:1px solid rgba(148,163,184,0.35);background:rgba(15,23,42,0.72);color:#94a3b8;font-family:inherit;font-size:9px;">${
                        (item?.maxSockets || 0) === 0
                          ? 'NO SOCKETS ON ITEM'
                          : openSockets === 0
                          ? 'SOCKETS FULL'
                          : 'NO LOOSE CORES TO SOCKET'
                      }</button>
                    </div>`
              }
            </div>
          `;
        }).join('')}
      </div>
      <div style="font-size:11px;font-weight:700;color:#5eead4;margin-bottom:8px;">INVENTORY (${rpg.inventory.length} ITEMS) · LOOSE CORES: ${availCores.length}</div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:8px;">
        ${rpg.inventory
          .map((it) => {
            const isEq = rpg.equipped?.[it.slot] === it.uid;
            const isHl = Boolean(this._highlightUid && it.uid === this._highlightUid);
            const tpl = GEAR_CATALOG_MAP[it.catalogId];
            const rar = RARITY_META[it.rarity] || RARITY_META.common;
            return `
              <div style="padding:9px;border-radius:8px;border:${isHl ? '2px' : '1px'} solid ${
                isHl ? '#fde047' : isEq ? '#34d399' : 'rgba(148,163,184,0.22)'
              };background:${
                isHl ? 'rgba(69,26,3,0.42)' : 'rgba(15,23,42,0.5)'
              };box-shadow:${
                isHl ? '0 0 18px rgba(250,204,21,0.35)' : 'none'
              };display:flex;justify-content:space-between;align-items:center;gap:8px;">
                <div>
                  <div style="font-size:9px;color:${rar.color};">${it.slot.toUpperCase()} · ${rar.label}${
                    isHl ? ' · <strong style="color:#fde047;">★ NEW DROP</strong>' : ''
                  }</div>
                  <div style="font-size:11px;font-weight:700;">${it.name}</div>
                  <div style="font-size:9px;color:#94a3b8;">${tpl?.summary || ''}</div>
                </div>
                ${
                  isEq
                    ? `<button type="button" data-focus-id="inv:${it.uid}" data-feedback-msg="${it.name} is already equipped in your ${it.slot.toUpperCase()} slot." style="cursor:pointer;padding:5px 9px;border-radius:6px;border:1px solid rgba(52,211,153,0.6);background:rgba(6,78,59,0.35);color:#34d399;font-family:inherit;font-size:10px;font-weight:700;">EQUIPPED</button>`
                    : `<button type="button" data-focus-id="inv:${it.uid}" data-equip-uid="${it.uid}"${
                        isHl ? ' data-autofocus="true"' : ''
                      } style="cursor:pointer;padding:5px 9px;border-radius:6px;border:1px solid ${
                        isHl ? '#fde047' : '#5eead4'
                      };background:${
                        isHl ? 'rgba(217,119,6,0.42)' : 'rgba(20,184,166,0.2)'
                      };color:${isHl ? '#fef08a' : '#ccfbf1'};font-family:inherit;font-size:10px;font-weight:700;">EQUIP</button>`
                }
              </div>
            `;
          })
          .join('')}
      </div>
    `;
  }

  _renderCraftTab(s) {
    const rpg = s.rpg;
    const cat = rpg.catalysts;
    const craftables = GEAR_CATALOG.filter((g) => Boolean(g.craftCost));

    return `
      <div style="display:flex;gap:14px;flex-wrap:wrap;margin-bottom:14px;padding:9px 12px;border-radius:9px;background:rgba(15,23,42,0.7);font-size:11px;">
        <span style="color:#22d3ee;">Abyssal Pearls: <strong>${cat.abyssal_pearl}</strong></span>
        <span style="color:#fb923c;">Caldera Shards: <strong>${cat.caldera_shard}</strong></span>
        <span style="color:#c084fc;">Tempest Crystals: <strong>${cat.tempest_crystal}</strong></span>
      </div>

      <div style="font-size:11px;font-weight:700;color:#34d399;margin-bottom:8px;">HELPER DRONE SQUAD (EARNED UNLOCKS &amp; T1 → T3 VISUAL EVOLUTION)</div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:10px;margin-bottom:16px;">
        ${['bulwark', 'striker', 'siphon']
          .map((id) => {
            const bp = DRONE_BLUEPRINTS[id];
            const unlockedDrones = Array.isArray(s.unlockedDrones) ? s.unlockedDrones : [];
            const isUnlocked = unlockedDrones.includes(id);
            const tier = rpg.droneTiers?.[id] || 1;
            const nextCost = DRONE_UPGRADE_COSTS[tier + 1];
            const catKey =
              id === 'bulwark' ? 'abyssal_pearl' : id === 'striker' ? 'caldera_shard' : 'tempest_crystal';
            const canUp =
              isUnlocked && nextCost && s.shards >= nextCost.shards && (cat[catKey] || 0) >= nextCost.catalyst;
            const catLabel = catKey.replace('_', ' ').toUpperCase();
            const missingDroneParts = [];
            if (nextCost) {
              if (s.shards < nextCost.shards) {
                missingDroneParts.push(`${nextCost.shards - s.shards} more Resonance Shards`);
              }
              if ((cat[catKey] || 0) < nextCost.catalyst) {
                missingDroneParts.push(`${nextCost.catalyst - (cat[catKey] || 0)} more ${catLabel}`);
              }
            }
            return `
              <div style="padding:11px;border-radius:10px;border:1px solid ${
                isUnlocked ? bp.accent : 'rgba(148,163,184,0.28)'
              };background:${isUnlocked ? 'rgba(15,23,42,0.68)' : 'rgba(10,16,28,0.55)'};">
                <div style="display:flex;justify-content:space-between;font-size:10px;color:${
                  isUnlocked ? bp.accent : '#64748b'
                };">
                  <strong>${bp.name} (${bp.role})</strong>
                  <span>${isUnlocked ? `TIER ${tier}/3` : 'LOCKED'}</span>
                </div>
                <div style="font-size:10px;color:#94a3b8;margin:4px 0 8px;">${
                  isUnlocked ? `${bp.specialty} · Combo: ${bp.comboName}` : DRONE_UNLOCK_HINTS[id]
                }</div>
                ${
                  !isUnlocked
                    ? `<button type="button" data-focus-id="drone:${id}" data-drone-status="${id}" data-feedback-msg="${bp.name} is locked — ${DRONE_UNLOCK_HINTS[id]}." style="width:100%;cursor:pointer;font-size:9px;color:#fbbf24;text-align:center;padding:6px;border-radius:6px;border:1px dashed rgba(251,191,36,0.45);background:rgba(30,20,10,0.45);font-family:inherit;">COMPLETE MILESTONE TO DEPLOY</button>`
                    : nextCost
                    ? `<button type="button" data-focus-id="drone:${id}" data-upgrade-drone="${id}" data-can-afford="${
                        canUp ? 'true' : 'false'
                      }" data-feedback-msg="${
                        canUp
                          ? ''
                          : `Cannot upgrade ${bp.name} to T${tier + 1} yet — need ${missingDroneParts.join(' & ')}.`
                      }" style="width:100%;cursor:pointer;opacity:${canUp ? 1 : 0.6};padding:6px;border-radius:7px;border:1px solid ${bp.accent};background:rgba(30,41,59,0.8);color:#f8fafc;font-family:inherit;font-size:10px;">
                        UPGRADE TO T${tier + 1} (${nextCost.shards}✦ + ${nextCost.catalyst} ${catLabel})
                      </button>`
                    : `<button type="button" data-focus-id="drone:${id}" data-drone-status="${id}" data-feedback-msg="${bp.name} is already at Maximum Tier (T3/3)." style="width:100%;cursor:pointer;font-size:10px;color:#34d399;text-align:center;padding:6px;border-radius:6px;border:1px solid rgba(52,211,153,0.45);background:rgba(6,78,59,0.28);font-family:inherit;">MAX TIER REACHED</button>`
                }
              </div>
            `;
          })
          .join('')}
      </div>

      <div style="font-size:11px;font-weight:700;color:#fbbf24;margin-bottom:8px;">FORGE RELIC &amp; APEX EQUIPMENT</div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:9px;margin-bottom:16px;">
        ${craftables
          .map((g) => {
            const rar = RARITY_META[g.rarity] || RARITY_META.rare;
            const c = g.craftCost;
            const ok =
              s.shards >= (c.shards || 0) &&
              (cat.abyssal_pearl || 0) >= (c.abyssal_pearl || 0) &&
              (cat.caldera_shard || 0) >= (c.caldera_shard || 0) &&
              (cat.tempest_crystal || 0) >= (c.tempest_crystal || 0);
            const costParts = [`${c.shards}✦`];
            if (c.abyssal_pearl) costParts.push(`${c.abyssal_pearl} Pearl`);
            if (c.caldera_shard) costParts.push(`${c.caldera_shard} Caldera`);
            if (c.tempest_crystal) costParts.push(`${c.tempest_crystal} Tempest`);
            const missingGear = [];
            if (s.shards < (c.shards || 0)) missingGear.push(`${(c.shards || 0) - s.shards} more Resonance Shards`);
            if ((cat.abyssal_pearl || 0) < (c.abyssal_pearl || 0)) {
              missingGear.push(`${(c.abyssal_pearl || 0) - (cat.abyssal_pearl || 0)} more Abyssal Pearl`);
            }
            if ((cat.caldera_shard || 0) < (c.caldera_shard || 0)) {
              missingGear.push(`${(c.caldera_shard || 0) - (cat.caldera_shard || 0)} more Caldera Shard`);
            }
            if ((cat.tempest_crystal || 0) < (c.tempest_crystal || 0)) {
              missingGear.push(`${(c.tempest_crystal || 0) - (cat.tempest_crystal || 0)} more Tempest Crystal`);
            }
            return `
              <div style="padding:10px;border-radius:9px;border:1px solid ${rar.color};background:rgba(15,23,42,0.58);">
                <div style="font-size:9px;color:${rar.color};">${g.slot.toUpperCase()} · ${rar.label}</div>
                <div style="font-size:11px;font-weight:700;margin:2px 0;">${g.name}</div>
                <div style="font-size:10px;color:#94a3b8;margin-bottom:7px;">${g.summary}</div>
                <button type="button" data-focus-id="craft-gear:${g.id}" data-craft-gear="${g.id}" data-can-afford="${
                  ok ? 'true' : 'false'
                }" data-feedback-msg="${
                  ok ? '' : `Cannot craft ${g.name} yet — need ${missingGear.join(' & ')}.`
                }" style="width:100%;cursor:pointer;opacity:${ok ? 1 : 0.6};padding:5px;border-radius:6px;border:1px solid ${rar.color};background:rgba(30,41,59,0.78);color:#f8fafc;font-family:inherit;font-size:10px;">
                  CRAFT (${costParts.join(' · ')})
                </button>
              </div>
            `;
          })
          .join('')}
      </div>

      <div style="font-size:11px;font-weight:700;color:#7dd3fc;margin-bottom:8px;">FORGE SOCKETABLE BIOME CORES</div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:8px;">
        ${SOCKET_CORES.map((core) => {
          const c = core.craftCost;
          const ok =
            s.shards >= (c.shards || 0) &&
            (cat.abyssal_pearl || 0) >= (c.abyssal_pearl || 0) &&
            (cat.caldera_shard || 0) >= (c.caldera_shard || 0) &&
            (cat.tempest_crystal || 0) >= (c.tempest_crystal || 0);
          const missingCore = [];
          if (s.shards < (c.shards || 0)) missingCore.push(`${(c.shards || 0) - s.shards} more Resonance Shards`);
          if ((cat.abyssal_pearl || 0) < (c.abyssal_pearl || 0)) {
            missingCore.push(`${(c.abyssal_pearl || 0) - (cat.abyssal_pearl || 0)} more Abyssal Pearl`);
          }
          if ((cat.caldera_shard || 0) < (c.caldera_shard || 0)) {
            missingCore.push(`${(c.caldera_shard || 0) - (cat.caldera_shard || 0)} more Caldera Shard`);
          }
          if ((cat.tempest_crystal || 0) < (c.tempest_crystal || 0)) {
            missingCore.push(`${(c.tempest_crystal || 0) - (cat.tempest_crystal || 0)} more Tempest Crystal`);
          }
          return `
            <div style="padding:9px;border-radius:8px;border:1px solid ${core.accent};background:rgba(15,23,42,0.55);">
              <div style="font-size:11px;font-weight:700;color:${core.accent};">${core.name}</div>
              <div style="font-size:10px;color:#cbd5e1;margin:3px 0 6px;">${core.summary}</div>
              <button type="button" data-focus-id="craft-core:${core.id}" data-craft-core="${core.id}" data-can-afford="${
                ok ? 'true' : 'false'
              }" data-feedback-msg="${
                ok ? '' : `Not enough resources to forge ${core.name} — need ${missingCore.join(' & ')}.`
              }" style="width:100%;cursor:pointer;opacity:${ok ? 1 : 0.6};padding:5px;border-radius:6px;border:1px solid ${core.accent};background:rgba(30,41,59,0.75);color:#f8fafc;font-family:inherit;font-size:10px;">FORGE CORE (${c.shards}✦)</button>
            </div>
          `;
        }).join('')}
      </div>
    `;
  }

  _renderWorldTab(s) {
    const cs = s.rpg.clearedStrongholds || {};
    const clearedCount = Object.values(cs).filter(Boolean).length;
    return `
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px;margin-bottom:16px;">
        ${[
          { key: 'fluid', name: '01 · ABYSSAL VENT', biome: 'UNDERFLUID', color: '#22d3ee' },
          { key: 'land', name: '02 · CALDERA RIDGE', biome: 'LAND ATOLL', color: '#fb923c' },
          { key: 'air', name: '03 · SKY SPIRE', biome: 'AIR STRATOSPHERE', color: '#c084fc' },
        ]
          .map(
            (sh) => `
          <div style="padding:12px;border-radius:10px;border:1px solid ${
            cs[sh.key] ? '#34d399' : sh.color
          };background:rgba(15,23,42,0.68);">
            <div style="font-size:9px;color:${sh.color};">${sh.biome} STRONGHOLD</div>
            <div style="font-size:12px;font-weight:700;margin:4px 0;">${sh.name}</div>
            <div style="font-size:10px;color:${cs[sh.key] ? '#34d399' : '#fde047'};margin-bottom:8px;">
              ${cs[sh.key] ? '✓ CLEARED' : '● ACTIVE SEAL'}
            </div>
            <button data-tp-biome="${sh.key}" style="width:100%;cursor:pointer;padding:6px;border-radius:7px;border:1px solid ${sh.color};background:rgba(30,41,59,0.8);color:#f8fafc;font-family:inherit;font-size:10px;">FAST-TRAVEL TO BIOME →</button>
          </div>
        `
          )
          .join('')}
      </div>

      <div style="padding:12px;border-radius:10px;border:1px solid rgba(251,191,36,0.45);background:rgba(69,26,3,0.28);margin-bottom:16px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
        <div>
          <div style="font-size:10px;color:#fbbf24;letter-spacing:0.12em;">TRI-BIOME APEX ENCOUNTER (${clearedCount}/3 STRONGHOLDS CLEARED)</div>
          <div style="font-size:13px;font-weight:700;margin-top:2px;">AETHER-KHAR · FLUID → LAND → AIR SOVEREIGN</div>
          <div style="font-size:10px;color:#cbd5e1;">${
            s.rpg.apexDefeated
              ? 'VICTORY RECORDED · Sovereign Tri-Biome Core Unlocked'
              : clearedCount >= 3
              ? 'AWAKENED at East Convergence — Engage across Fluid, Land & Sky!'
              : 'Clear Strongholds (or challenge directly at East Convergence)!'
          }</div>
        </div>
        <button data-tp-biome="apex" style="cursor:pointer;padding:7px 13px;border-radius:8px;border:1px solid #fbbf24;background:rgba(217,119,6,0.28);color:#fef08a;font-family:inherit;font-size:11px;font-weight:700;">DEPLOY TO CONVERGENCE →</button>
      </div>

      <div style="font-size:11px;font-weight:700;color:#5eead4;margin-bottom:8px;">PERSISTENT SAVE SLOTS (localStorage)</div>
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px;">
        ${(s.saveSlots || [])
          .map(
            (sl) => `
          <button data-save-slot="${sl.slot}" style="cursor:pointer;text-align:left;padding:11px;border-radius:10px;border:1px solid ${
            sl.active ? '#5eead4' : 'rgba(148,163,184,0.25)'
          };background:${sl.active ? 'rgba(20,184,166,0.2)' : 'rgba(15,23,42,0.6)'};color:#f8fafc;font-family:inherit;">
            <div style="font-size:11px;font-weight:700;">SLOT 0${sl.slot} ${sl.active ? '(ACTIVE)' : ''}</div>
            <div style="font-size:10px;color:#94a3b8;margin-top:4px;">${
              sl.empty
                ? 'Empty Profile'
                : `${sl.shards}✦ · ${sl.strongholds}/3 Strongholds · ${sl.traits} Traits`
            }</div>
          </button>
        `
          )
          .join('')}
      </div>
    `;
  }

  _showStatus(text, accent = '#fbbf24') {
    this._statusBanner = { text, accent };
    this._render();
  }

  _bindTabActions() {
    this.card.querySelectorAll('[data-unlock-trait]').forEach((b) =>
      b.addEventListener('click', () => {
        if (b.dataset.canAfford === 'false') {
          this._showStatus(b.dataset.feedbackMsg || 'Not enough Essence to evolve this trait.', '#fbbf24');
          return;
        }
        this._statusBanner = { text: 'Trait evolved & added to your Hybrid pool!', accent: '#34d399' };
        this.callbacks.onUnlockTrait?.(b.dataset.unlockTrait);
      })
    );
    this.card.querySelectorAll('[data-toggle-trait]').forEach((b) =>
      b.addEventListener('click', () => {
        const isUn = b.dataset.traitActive === 'true';
        const slottedCount = (this._snapshot?.rpg?.slottedTraits || []).length;
        if (!isUn && slottedCount >= 3) {
          this._showStatus('All 3 Hybrid Evolution slots are full — unslot an active trait first.', '#fbbf24');
          return;
        }
        this._statusBanner = {
          text: isUn
            ? `Unslotted ${b.dataset.traitName || 'trait'}.`
            : `Slotted ${b.dataset.traitName || 'trait'} — 3D silhouette updated!`,
          accent: '#5eead4',
        };
        this.callbacks.onToggleTrait?.(b.dataset.toggleTrait);
      })
    );
    this.card.querySelectorAll('[data-equip-uid]').forEach((b) =>
      b.addEventListener('click', () => {
        this._highlightUid = null;
        this._statusBanner = { text: 'Equipment updated on your 3D chassis!', accent: '#34d399' };
        this.callbacks.onEquipItem?.(b.dataset.equipUid);
      })
    );
    this.card.querySelectorAll('[data-socket-item]').forEach((b) =>
      b.addEventListener('click', () => {
        this._highlightCoreId = null;
        this._statusBanner = { text: 'Biome Core socketed into equipped gear!', accent: '#38bdf8' };
        this.callbacks.onSocketCore?.(b.dataset.socketItem, b.dataset.socketCore);
      })
    );
    this.card.querySelectorAll('[data-craft-gear]').forEach((b) =>
      b.addEventListener('click', () => {
        if (b.dataset.canAfford === 'false') {
          this._showStatus(b.dataset.feedbackMsg || 'Not enough resources to craft this gear.', '#fbbf24');
          return;
        }
        this._statusBanner = { text: 'Gear forged! Check GEAR & SOCKETS to equip.', accent: '#34d399' };
        this.callbacks.onCraftGear?.(b.dataset.craftGear);
      })
    );
    this.card.querySelectorAll('[data-craft-core]').forEach((b) =>
      b.addEventListener('click', () => {
        if (b.dataset.canAfford === 'false') {
          this._showStatus(b.dataset.feedbackMsg || 'Not enough resources to forge this core.', '#fbbf24');
          return;
        }
        this._statusBanner = { text: 'Socketable Core forged! Socket it in GEAR & SOCKETS.', accent: '#38bdf8' };
        this.callbacks.onCraftCore?.(b.dataset.craftCore);
      })
    );
    this.card.querySelectorAll('[data-upgrade-drone]').forEach((b) =>
      b.addEventListener('click', () => {
        if (b.dataset.canAfford === 'false') {
          this._showStatus(b.dataset.feedbackMsg || 'Not enough resources to upgrade this drone.', '#fbbf24');
          return;
        }
        this._statusBanner = { text: 'Helper Drone evolved to the next Tier!', accent: '#34d399' };
        this.callbacks.onUpgradeDrone?.(b.dataset.upgradeDrone);
      })
    );
    // Informational / locked / already-equipped / no-sockets buttons
    this.card.querySelectorAll('[data-feedback-msg]').forEach((b) => {
      if (
        b.dataset.unlockTrait ||
        b.dataset.craftGear ||
        b.dataset.craftCore ||
        b.dataset.upgradeDrone
      ) {
        return; // already handled above
      }
      b.addEventListener('click', () => {
        this._showStatus(b.dataset.feedbackMsg, '#fbbf24');
      });
    });
    this.card.querySelectorAll('[data-save-slot]').forEach((b) =>
      b.addEventListener('click', () => {
        this._statusBanner = { text: `Switched to Save Slot 0${b.dataset.saveSlot}.`, accent: '#5eead4' };
        this.callbacks.onSwitchSaveSlot?.(Number(b.dataset.saveSlot));
      })
    );
    this.card.querySelectorAll('[data-tp-biome]').forEach((b) =>
      b.addEventListener('click', () => {
        this.callbacks.onTeleportBiome?.(b.dataset.tpBiome);
        this.close();
      })
    );
  }

  dispose() {
    this._stopPreviewLoop();
    this._previewRenderer?.dispose();
    this._previewRenderer = null;
    if (this.root && this.root.parentNode) {
      this.root.parentNode.removeChild(this.root);
    }
  }
}
