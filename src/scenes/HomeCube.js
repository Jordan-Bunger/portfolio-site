import * as THREE from 'three';
import gsap from 'gsap';
import { audioEngine, NOTE_FREQUENCIES } from '../services/audioEngine.js';
import { visitorStream } from '../services/visitorStream.js';
import { subscribeLocale, t } from '../services/i18n.js';
import { a11yService } from '../services/a11yService.js';
import {
  HOME_HYPEREDGE_CLUSTERS,
  HOME_PORTAL_POSITIONS,
  RECURSIVE_MAX_DEPTH,
  RECURSIVE_SCALE,
} from '../math/homeLayout.js';
import { buildNeuralAttentionLatticeMini } from './dataAI/sharedPrimitives.js';
import { buildContactParabolicBeacon } from './components/contactBeaconBuilder.js';
import {
  buildD20ArcadeCore,
  buildMiniGeoJsonGlobe,
  buildMiniLiveConstellation,
  buildMiniStructuresConstellation,
} from './components/homePortalMiniatures.js';

const ABOUT_POS = new THREE.Vector3(...HOME_PORTAL_POSITIONS.about);
const CONTACT_POS = new THREE.Vector3(...HOME_PORTAL_POSITIONS.contact);
const STRUCTURES_POS = new THREE.Vector3(...HOME_PORTAL_POSITIONS.structures);
const GAMES_POS = new THREE.Vector3(...HOME_PORTAL_POSITIONS.games);
const DATA_AI_POS = new THREE.Vector3(...HOME_PORTAL_POSITIONS.dataAI);
const VISITORS_POS = new THREE.Vector3(...HOME_PORTAL_POSITIONS.visitors);
const RECURSIVE_PORTAL_POS = new THREE.Vector3(...HOME_PORTAL_POSITIONS.recursiveSelf);

function createSphereRimGeometry(radius) {
  const segs = 56;
  const pts = [];
  for (let i = 0; i < segs; i += 1) {
    const a0 = (i / segs) * Math.PI * 2;
    const a1 = ((i + 1) / segs) * Math.PI * 2;
    pts.push(new THREE.Vector3(Math.cos(a0) * radius, Math.sin(a0) * radius, 0));
    pts.push(new THREE.Vector3(Math.cos(a1) * radius, Math.sin(a1) * radius, 0));
    pts.push(new THREE.Vector3(Math.cos(a0) * radius, 0, Math.sin(a0) * radius));
    pts.push(new THREE.Vector3(Math.cos(a1) * radius, 0, Math.sin(a1) * radius));
  }
  return new THREE.BufferGeometry().setFromPoints(pts);
}

export class HomeCube {
  constructor(
    width,
    height,
    aboutScene,
    contactScene,
    visitorsScene = null,
    hypergraphScene = null,
    gamesScene = null,
    structuresScene = null,
    dataAIHubScene = null
  ) {
    this.sceneName = 'Home';

    // 1. Store child scenes
    this.aboutScene = aboutScene;
    this.contactScene = contactScene;
    this.visitorsScene = visitorsScene;
    this.hypergraphScene = hypergraphScene;
    this.gamesScene = gamesScene;
    this.structuresScene = structuresScene || hypergraphScene;
    this.dataAIHubScene = dataAIHubScene;

    // 2. Initialize scene & camera on deep midnight backdrop
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x060913);

    this.viewportWidth = Math.max(width || window.innerWidth, 1);
    this.viewportHeight = Math.max(height || window.innerHeight, 1);
    this.baseCameraZ = 6.4;
    this.camera = new THREE.PerspectiveCamera(
      70,
      this.viewportWidth / this.viewportHeight,
      0.02,
      100
    );

    // 3. Scale-invariant studio lighting so nested fractal copies match Depth 0 seamlessly
    const ambientLight = new THREE.AmbientLight(0xdbeafe, 0.84);
    this.scene.add(ambientLight);

    const keyLight = new THREE.DirectionalLight(0xffffff, 1.42);
    keyLight.position.set(5, 6, 7);
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x60a5fa, 0.72);
    rimLight.position.set(-4, -2, -3);
    this.scene.add(rimLight);

    // Disjoint intra-hyperedge constellation guide wires
    this._buildClusterGuides(this.scene, 0.24);

    // 4. PROFILE HYPEREDGE (Left) — Bespoke 3D Miniatures
    // 4a. About Portal — Mini 3D GeoJSON Globe
    this._aboutMini = buildMiniGeoJsonGlobe({ scale: 1.0, detail: 'full' });
    this.cube = this._wrapPortalMiniature(this._aboutMini.group, {
      position: ABOUT_POS,
      hitRadius: 0.72,
      targetScene: this.aboutScene,
      name: 'About',
      slug: 'about',
      hoverFreq: NOTE_FREQUENCIES.ABOUT,
      labelOffsetY: -0.92,
    });
    this.scene.add(this.cube);

    // 4b. Contact Portal — Mini 3D Parabolic Satellite Dish / Signal Beacon
    this._contactMini = buildContactParabolicBeacon({
      variant: 'mini',
      scale: 1.02,
      primaryHex: 0x6366f1,
      accentHex: 0x38bdf8,
      emissiveHex: 0x1e1d4b,
    });
    this.icosa = this._wrapPortalMiniature(this._contactMini.group, {
      position: CONTACT_POS,
      hitRadius: 0.72,
      targetScene: this.contactScene,
      name: 'Contact',
      slug: 'contact',
      hoverFreq: NOTE_FREQUENCIES.CONTACT,
      labelOffsetY: -0.92,
    });
    this.scene.add(this.icosa);

    // 5. PROJECTS HYPEREDGE (Right) — Bespoke 3D Miniatures
    // 5a. Structures Portal — Mini 3D Structures Hub Graph Constellation
    this._structuresMini = buildMiniStructuresConstellation({ scale: 0.94, detail: 'full' });
    this.hypergraphsPortal = this._wrapPortalMiniature(this._structuresMini.group, {
      position: STRUCTURES_POS,
      hitRadius: 0.82,
      targetScene: this.structuresScene || this.hypergraphScene,
      name: 'Structures',
      slug: 'structures',
      hoverFreq: NOTE_FREQUENCIES.STRUCTURES || NOTE_FREQUENCIES.HYPERGRAPHS,
      labelOffsetY: -0.94,
    });
    this.scene.add(this.hypergraphsPortal);

    // 5b. Games Portal — Floating 3D D20 Polyhedral Die / Arcade Core
    this._gamesMini = buildD20ArcadeCore({ scale: 0.94, detail: 'full' });
    this.gamesPortal = this._wrapPortalMiniature(this._gamesMini.group, {
      position: GAMES_POS,
      hitRadius: 0.74,
      targetScene: this.gamesScene,
      name: 'Games',
      slug: 'games',
      hoverFreq: NOTE_FREQUENCIES.GAMES,
      labelOffsetY: -0.92,
    });
    this.scene.add(this.gamesPortal);

    // 5c. Data & AI Portal — 3D Neural Attention Lattice
    this._dataAILattice = buildNeuralAttentionLatticeMini({ scale: 0.76, interactive: true });
    this.dataAIPortal = this._wrapPortalMiniature(this._dataAILattice.group, {
      position: DATA_AI_POS,
      hitRadius: 0.7,
      targetScene: this.dataAIHubScene,
      name: 'Data & AI',
      slug: 'data-ai',
      hoverFreq: NOTE_FREQUENCIES.DATA_AI || NOTE_FREQUENCIES.PORTAL,
      labelOffsetY: -0.9,
      updateHoverVisual: (_hovered, blend) => {
        const ringBase = new THREE.Color(0x38bdf8);
        const ringHover = new THREE.Color(0xf5d0fe).multiplyScalar(1.4);
        this._dataAILattice.ringAMat.color.copy(ringBase).lerp(ringHover, blend);
        this._dataAILattice.ringAMat.opacity = 0.68 + blend * 0.32;
        this._dataAILattice.ringBMat.opacity = 0.58 + blend * 0.38;
        this._dataAILattice.lineMat.opacity = 0.52 + blend * 0.44;
      },
    });
    this.scene.add(this.dataAIPortal);

    // 5d. Visitors Portal — Mini Live Constellation with glowing nodes & pulse arcs
    this._visitorsMini = buildMiniLiveConstellation({ scale: 0.98, detail: 'full' });
    this.visitorsPortal = this._wrapPortalMiniature(this._visitorsMini.group, {
      position: VISITORS_POS,
      hitRadius: 0.72,
      targetScene: this.visitorsScene,
      name: 'Visitors',
      slug: 'visitors',
      hoverFreq: NOTE_FREQUENCIES.VISITORS,
      labelOffsetY: -0.92,
    });
    this.scene.add(this.visitorsPortal);

    // 5e. Recursive Fractal Self-Portal — jordanbunger.info nested inside PROJECTS!
    this.recursionDepth = 0;
    this.recursiveLoopMode = 'preserve';
    this.onRecursiveDiveComplete = null;
    this.onNavigate = null;
    this._fractalAnimLayers = [];
    this._diveFade = 0;
    this.recursiveHomePortal = this._buildRecursiveSelfPortal();
    this.recursiveHomePortal.position.copy(RECURSIVE_PORTAL_POS);
    this.scene.add(this.recursiveHomePortal);

    this.interactables = [
      this.cube,
      this.icosa,
      this.visitorsPortal,
      this.hypergraphsPortal,
      this.gamesPortal,
      this.dataAIPortal,
      this.recursiveHomePortal,
    ];
    this._isTransitioning = false;
    this._isActive = false;
    this._scaleVec = new THREE.Vector3(1, 1, 1);
    this._projVec = new THREE.Vector3();
    this._worldPos = new THREE.Vector3();

    // 6. Disjoint 3D Hypergraph Cluster Envelopes (Left PROFILE & Right PROJECTS)
    this.clusterHyperedges = [];
    this._buildHyperedgeClusters();

    this._buildPortalLabels();
    this._unsubLocale = subscribeLocale(() => {
      this._syncLocalizedPortalLabels();
    });
    this._syncLocalizedPortalLabels();
    this.updateResponsiveFraming();
  }

  _wrapPortalMiniature(
    miniGroup,
    {
      position,
      hitRadius = 0.72,
      targetScene,
      name,
      slug,
      hoverFreq,
      labelOffsetY = -0.92,
      updateHoverVisual = null,
    }
  ) {
    const root = new THREE.Group();
    root.position.copy(position);
    root.add(miniGroup);

    const hitSphere = new THREE.Mesh(
      new THREE.SphereGeometry(hitRadius, 14, 14),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
    );
    root.add(hitSphere);

    root.userData = {
      isPortalRoot: true,
      isInteractable: true,
      targetScene,
      name,
      slug,
      hoverFreq,
      labelOffsetY,
      isHovered: false,
      targetScale: 1.0,
      hoverBlend: 0,
      labelEl: null,
      updateHoverVisual,
    };
    return root;
  }

  _buildClusterGuides(targetGroup, opacity = 0.24) {
    // Disjoint intra-cluster guide edges (zero crossing lines between PROFILE and PROJECTS!)
    const profilePts = [ABOUT_POS, CONTACT_POS];
    const projectPts = [
      STRUCTURES_POS,
      GAMES_POS,
      GAMES_POS,
      VISITORS_POS,
      VISITORS_POS,
      DATA_AI_POS,
      DATA_AI_POS,
      STRUCTURES_POS,
      RECURSIVE_PORTAL_POS,
      STRUCTURES_POS,
      RECURSIVE_PORTAL_POS,
      GAMES_POS,
      RECURSIVE_PORTAL_POS,
      DATA_AI_POS,
      RECURSIVE_PORTAL_POS,
      VISITORS_POS,
    ];

    const profileGuides = new THREE.LineSegments(
      new THREE.BufferGeometry().setFromPoints(profilePts),
      new THREE.LineBasicMaterial({
        color: 0x6d28d9,
        transparent: true,
        opacity: opacity * 1.1,
        depthWrite: false,
      })
    );
    profileGuides.raycast = () => {};
    targetGroup.add(profileGuides);

    const projectGuides = new THREE.LineSegments(
      new THREE.BufferGeometry().setFromPoints(projectPts),
      new THREE.LineBasicMaterial({
        color: 0x1e3a5f,
        transparent: true,
        opacity,
        depthWrite: false,
      })
    );
    projectGuides.raycast = () => {};
    targetGroup.add(projectGuides);
  }

  /**
   * Builds the clickable fractal portal hole representing `jordanbunger.info`
   * nested recursively inside its own PROJECTS hyperedge (3 nested 3D scales).
   */
  _buildRecursiveSelfPortal() {
    const root = new THREE.Group();

    const outerRingColor = new THREE.Color(0x38bdf8);
    const outerRingHover = new THREE.Color(0xfde68a).multiplyScalar(1.35);
    const innerRingColor = new THREE.Color(0xa78bfa);

    const apertureBillboard = new THREE.Group();
    root.add(apertureBillboard);

    const voidMat = new THREE.MeshBasicMaterial({
      color: 0x03060f,
      transparent: true,
      opacity: 0.46,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const voidDisc = new THREE.Mesh(new THREE.CircleGeometry(0.56, 48), voidMat);
    voidDisc.position.set(0, 0, -0.24);
    voidDisc.renderOrder = 2;
    voidDisc.raycast = () => {};
    apertureBillboard.add(voidDisc);

    const outerRingMat = new THREE.MeshBasicMaterial({
      color: outerRingColor.clone(),
      transparent: true,
      opacity: 0.84,
      toneMapped: false,
    });
    const outerRing = new THREE.Mesh(new THREE.TorusGeometry(0.57, 0.015, 12, 64), outerRingMat);
    outerRing.renderOrder = 5;
    outerRing.raycast = () => {};
    apertureBillboard.add(outerRing);

    const innerRingMat = new THREE.MeshBasicMaterial({
      color: innerRingColor.clone(),
      transparent: true,
      opacity: 0.48,
      toneMapped: false,
    });
    const innerRing = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.008, 8, 56), innerRingMat);
    innerRing.renderOrder = 5;
    innerRing.raycast = () => {};
    apertureBillboard.add(innerRing);

    const nestedRoot = this._buildRecursiveHomeLayer(1);
    nestedRoot.scale.setScalar(RECURSIVE_SCALE);
    root.add(nestedRoot);

    const hitSphere = new THREE.Mesh(
      new THREE.SphereGeometry(0.58, 14, 14),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
    );
    root.add(hitSphere);

    this._recursiveAperture = {
      billboard: apertureBillboard,
      voidDisc,
      voidMat,
      outerRing,
      outerRingMat,
      innerRing,
      innerRingMat,
      nestedRoot,
    };

    root.userData = {
      isPortalRoot: true,
      isInteractable: true,
      isRecursiveSelf: true,
      targetScene: this,
      name: 'jordanbunger.info',
      slug: 'self-loop',
      hoverFreq: NOTE_FREQUENCIES.PORTAL * 1.25,
      labelOffsetY: -0.78,
      isHovered: false,
      targetScale: 1.0,
      hoverBlend: 0,
      labelEl: null,
      updateHoverVisual: (_hovered, blend) => {
        const fadeOut = 1 - this._diveFade;
        outerRingMat.color.copy(outerRingColor).lerp(outerRingHover, blend);
        outerRingMat.opacity = (0.76 + blend * 0.24) * fadeOut;
        innerRingMat.opacity = (0.44 + blend * 0.42) * fadeOut;
        voidMat.opacity = (0.44 + blend * 0.14) * fadeOut;
      },
    };

    return root;
  }

  /**
   * Constructs a geometrically exact self-similar miniature copy of HomeCube
   * (with the Left/Right separated hyperedges and bespoke 3D miniatures)
   * at recursion `depth` (1..RECURSIVE_MAX_DEPTH).
   */
  _buildRecursiveHomeLayer(depth) {
    const group = new THREE.Group();

    if (depth >= RECURSIVE_MAX_DEPTH) {
      const seedRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.62, 0.06, 8, 28),
        new THREE.MeshBasicMaterial({
          color: new THREE.Color(1.4, 2.0, 2.3),
          transparent: true,
          opacity: 0.9,
          toneMapped: false,
        })
      );
      seedRing.raycast = () => {};
      group.add(seedRing);

      const core = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.32, 0),
        new THREE.MeshBasicMaterial({
          color: new THREE.Color(2.2, 1.8, 0.8),
          toneMapped: false,
        })
      );
      core.raycast = () => {};
      group.add(core);
      return group;
    }

    const detail = depth === 1 ? 'low' : 'low';
    this._buildClusterGuides(group, 0.22);

    const miniAbout = buildMiniGeoJsonGlobe({ scale: 1.0, detail });
    miniAbout.group.position.copy(ABOUT_POS);
    group.add(miniAbout.group);

    const miniContact = buildContactParabolicBeacon({
      variant: 'mini',
      scale: 1.02,
      primaryHex: 0x6366f1,
      accentHex: 0x38bdf8,
      emissiveHex: 0x1e1d4b,
    });
    miniContact.group.position.copy(CONTACT_POS);
    group.add(miniContact.group);

    const miniStructures = buildMiniStructuresConstellation({ scale: 0.94, detail });
    miniStructures.group.position.copy(STRUCTURES_POS);
    group.add(miniStructures.group);

    const miniGames = buildD20ArcadeCore({ scale: 0.94, detail });
    miniGames.group.position.copy(GAMES_POS);
    group.add(miniGames.group);

    const miniDataAI = buildNeuralAttentionLatticeMini({ scale: 0.76, interactive: false });
    miniDataAI.group.position.copy(DATA_AI_POS);
    group.add(miniDataAI.group);

    const miniVisitors = buildMiniLiveConstellation({ scale: 0.98, detail });
    miniVisitors.group.position.copy(VISITORS_POS);
    group.add(miniVisitors.group);

    // Disjoint miniature PROFILE & PROJECTS hyperedge shells
    const makeMiniCluster = (spec) => {
      const cg = new THREE.Group();
      cg.position.set(...spec.center);

      const sh = new THREE.Mesh(
        new THREE.SphereGeometry(1, depth === 1 ? 22 : 12, depth === 1 ? 16 : 10),
        new THREE.MeshPhysicalMaterial({
          color: spec.colorHex,
          emissive: spec.emissiveHex,
          emissiveIntensity: 0.22,
          roughness: 0.2,
          transparent: true,
          opacity: spec.baseOpacity,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      );
      sh.scale.set(...spec.radii);
      sh.raycast = () => {};
      cg.add(sh);

      const rm = new THREE.LineSegments(
        createSphereRimGeometry(1.008),
        new THREE.LineBasicMaterial({
          color: spec.colorHex,
          transparent: true,
          opacity: 0.34,
          depthWrite: false,
        })
      );
      rm.scale.set(...spec.radii);
      rm.raycast = () => {};
      cg.add(rm);
      group.add(cg);
    };

    makeMiniCluster(HOME_HYPEREDGE_CLUSTERS.projects);
    makeMiniCluster(HOME_HYPEREDGE_CLUSTERS.profile);

    // Recursive inner aperture + Depth + 1 layer
    const nextHolder = new THREE.Group();
    nextHolder.position.copy(RECURSIVE_PORTAL_POS);

    const nextRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.57, 0.02, 10, 40),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.82,
        toneMapped: false,
      })
    );
    nextRing.raycast = () => {};
    nextHolder.add(nextRing);

    const nextChild = this._buildRecursiveHomeLayer(depth + 1);
    nextChild.scale.setScalar(RECURSIVE_SCALE);
    nextHolder.add(nextChild);
    group.add(nextHolder);

    this._fractalAnimLayers.push({
      miniAbout,
      miniContact,
      miniStructures,
      miniGames,
      miniDataAI,
      miniVisitors,
      nextRing,
    });

    return group;
  }

  _buildHyperedgeClusters() {
    const sphereGeo = new THREE.SphereGeometry(1, 36, 26);
    const rimGeo = createSphereRimGeometry(1.008);

    const makeHyperedgeCluster = (spec, memberPortals) => {
      const center = new THREE.Vector3(...spec.center);
      const group = new THREE.Group();
      group.position.copy(center);

      const shellMat = new THREE.MeshPhysicalMaterial({
        color: spec.colorHex,
        emissive: spec.emissiveHex,
        emissiveIntensity: 0.22,
        roughness: 0.2,
        metalness: 0.05,
        clearcoat: 0.55,
        transparent: true,
        opacity: spec.baseOpacity,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const shell = new THREE.Mesh(sphereGeo, shellMat);
      shell.scale.set(...spec.radii);
      shell.renderOrder = 1;
      shell.raycast = () => {};
      group.add(shell);

      const rimMat = new THREE.LineBasicMaterial({
        color: spec.colorHex,
        transparent: true,
        opacity: 0.36,
        depthWrite: false,
      });
      const rim = new THREE.LineSegments(rimGeo, rimMat);
      rim.scale.set(...spec.radii);
      rim.raycast = () => {};
      group.add(rim);

      this.scene.add(group);

      const badgeAnchor = center.clone().add(new THREE.Vector3(...spec.badgeWorldOffset));

      this.clusterHyperedges.push({
        id: spec.id,
        label: spec.label,
        compactLabel: spec.compactLabel,
        memberPortals,
        group,
        shell,
        rim,
        shellMat,
        rimMat,
        baseRadii: spec.radii,
        baseOpacity: spec.baseOpacity,
        badgeAnchor,
        badgeEl: null,
        energy: 0,
      });
    };

    makeHyperedgeCluster(HOME_HYPEREDGE_CLUSTERS.projects, [
      this.hypergraphsPortal,
      this.gamesPortal,
      this.dataAIPortal,
      this.visitorsPortal,
      this.recursiveHomePortal,
    ]);

    makeHyperedgeCluster(HOME_HYPEREDGE_CLUSTERS.profile, [this.cube, this.icosa]);
  }

  _resolvePortalRoot(object) {
    let cur = object;
    while (cur) {
      if (cur.userData?.isPortalRoot) return cur;
      cur = cur.parent;
    }
    return null;
  }

  _buildPortalLabels() {
    this.labelsLayer = document.createElement('div');
    this.labelsLayer.className = 'scene-labels-layer';
    this.labelsLayer.hidden = true;

    const isLive = visitorStream.getTelemetry().mode === 'live';

    for (const portal of this.interactables) {
      const label = document.createElement('div');
      label.className = `portal-label portal-label--interactive portal-label--${portal.userData.slug}`;
      label.setAttribute('role', 'button');
      label.setAttribute('tabindex', '0');
      label.setAttribute('aria-label', `Enter ${portal.userData.name}`);

      if (portal.userData.name === 'Visitors' && isLive) {
        label.innerHTML = `<span class="portal-label__live-dot" aria-hidden="true"></span><span>VISITORS &middot; LIVE</span>`;
      } else if (portal.userData.isRecursiveSelf) {
        label.innerHTML = `<span class="portal-label__inf" aria-hidden="true">&infin;</span><span>JORDANBUNGER.INFO</span>`;
      } else {
        label.textContent = portal.userData.name.toUpperCase();
      }

      label.addEventListener('pointerdown', (e) => e.stopPropagation());
      label.addEventListener('click', (e) => {
        if (e.target.closest('[data-loop-mode-toggle]') || e.target.closest('[data-open-arch]')) return;
        e.stopPropagation();
        this._enterPortal(portal, this.onNavigate);
      });
      label.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          this._enterPortal(portal, this.onNavigate);
        }
      });

      this.labelsLayer.appendChild(label);
      portal.userData.labelEl = label;
    }

    for (const cluster of this.clusterHyperedges) {
      const badge = document.createElement('div');
      badge.className = `portal-label home-hyperedge-badge home-hyperedge-badge--${cluster.id}`;
      badge.textContent = window.innerWidth <= 640 ? cluster.compactLabel : cluster.label;
      this.labelsLayer.appendChild(badge);
      cluster.badgeEl = badge;
    }

    document.body.appendChild(this.labelsLayer);
  }

  _syncLocalizedPortalLabels() {
    const keyMap = {
      About: 'portal.about',
      Contact: 'portal.contact',
      Structures: 'portal.structures',
      Hypergraphs: 'portal.hypergraphs',
      Games: 'portal.games',
      'Data & AI': 'portal.dataAI',
    };
    for (const portal of this.interactables) {
      const labelEl = portal.userData?.labelEl;
      const name = portal.userData?.name;
      if (!labelEl || !name) continue;
      if (keyMap[name]) {
        const text = t(keyMap[name]);
        labelEl.textContent = text;
        labelEl.setAttribute('aria-label', text);
      }
    }
    this._syncVisitorsLabelMode();
    this._syncRecursiveLabel();
    this._syncClusterBadges();
  }

  _syncClusterBadges() {
    const isCompact = (this.viewportWidth || window.innerWidth) <= 640;
    for (const cluster of this.clusterHyperedges) {
      if (cluster.badgeEl) {
        if (cluster.id === 'projects') {
          cluster.badgeEl.textContent = isCompact
            ? t('portal.clusterProjectsCompact')
            : t('portal.clusterProjects');
        } else if (cluster.id === 'profile') {
          cluster.badgeEl.textContent = isCompact
            ? t('portal.clusterProfileCompact')
            : t('portal.clusterProfile');
        } else {
          cluster.badgeEl.textContent = isCompact ? cluster.compactLabel : cluster.label;
        }
      }
    }
  }

  _syncVisitorsLabelMode() {
    const isLive = visitorStream.getTelemetry().mode === 'live';
    const isCompact = (this.viewportWidth || window.innerWidth) <= 640;
    const labelEl = this.visitorsPortal?.userData?.labelEl;
    if (!labelEl) return;

    const visitorsTxt = t('portal.visitors');
    const visitorsLiveTxt = t('portal.visitorsLive');
    if (isLive) {
      labelEl.innerHTML = isCompact
        ? `<span class="portal-label__live-dot" aria-hidden="true"></span><span>${visitorsTxt}</span>`
        : `<span class="portal-label__live-dot" aria-hidden="true"></span><span>${visitorsLiveTxt}</span>`;
    } else {
      labelEl.textContent = visitorsTxt;
    }
  }

  _updatePortalLabels() {
    if (!this._isActive || !this.labelsLayer || this.labelsLayer.hidden) return;

    this.camera.updateMatrixWorld();
    const width = window.innerWidth;
    const height = window.innerHeight;
    const margin = 10;

    for (const portal of this.interactables) {
      const labelEl = portal.userData.labelEl;
      if (!labelEl) continue;

      portal.getWorldPosition(this._worldPos);
      this._projVec.set(
        this._worldPos.x,
        this._worldPos.y + (portal.userData.labelOffsetY ?? -0.92),
        this._worldPos.z
      );
      this._projVec.project(this.camera);

      if (this._projVec.z > 1 || this._isTransitioning) {
        labelEl.style.opacity = '0';
        continue;
      }

      const rawX = (this._projVec.x * 0.5 + 0.5) * width;
      const halfW = Math.min(labelEl.offsetWidth || 84, width * 0.45) * 0.5;
      const x = THREE.MathUtils.clamp(rawX, halfW + margin, width - halfW - margin);
      const rawY = (-this._projVec.y * 0.5 + 0.5) * height;
      const y = THREE.MathUtils.clamp(rawY, 68, height - 92);
      labelEl.style.opacity = '1';
      labelEl.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, 0)`;
    }

    for (const cluster of this.clusterHyperedges) {
      const el = cluster.badgeEl;
      if (!el) continue;
      this._projVec.copy(cluster.badgeAnchor).project(this.camera);
      if (this._projVec.z > 1 || this._isTransitioning) {
        el.style.opacity = '0';
        continue;
      }
      const rawX = (this._projVec.x * 0.5 + 0.5) * width;
      const halfW = Math.min(el.offsetWidth || 96, width * 0.48) * 0.5;
      const x = THREE.MathUtils.clamp(rawX, halfW + margin, width - halfW - margin);
      const rawY = (-this._projVec.y * 0.5 + 0.5) * height;
      const y = THREE.MathUtils.clamp(rawY, 72, height - 96);
      el.style.opacity = String((0.72 + cluster.energy * 0.28).toFixed(2));
      el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%)`;
    }
  }

  updateResponsiveFraming() {
    const width = Math.max(this.viewportWidth || window.innerWidth, 1);
    const height = Math.max(this.viewportHeight || window.innerHeight, 1);
    const aspect = Math.max(width / height, 0.35);
    const tanHalfFov = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));

    // Left/Right disjoint clusters span x=-4.03..+4.06, y=-2.02..+2.42 + clearance for header & dock
    const requiredHalfWidth = 4.65;
    const requiredHalfHeight = 3.25;
    const zForWidth = requiredHalfWidth / (aspect * tanHalfFov);
    const zForHeight = requiredHalfHeight / tanHalfFov;

    this.baseCameraZ = THREE.MathUtils.clamp(
      Math.max(6.0, zForWidth, zForHeight),
      6.0,
      15.8
    );

    if (!this._isTransitioning) {
      this.camera.position.set(0, 0.02, this.baseCameraZ);
      this.camera.lookAt(0, 0.02, 0);
      this.camera.updateMatrixWorld();
      this._updatePortalLabels();
    }
  }

  _resetHoverState(obj) {
    obj.userData.isHovered = false;
    obj.userData.targetScale = 1.0;
    obj.userData.updateHoverVisual?.(false, 0);
    obj.userData.labelEl?.classList.remove('is-hovered');
  }

  _resetRecursiveAperture() {
    if (this._diveTween) {
      this._diveTween.kill();
      this._diveTween = null;
    }
    this._diveFade = 0;
    if (this.recursiveHomePortal) {
      this.recursiveHomePortal.scale.setScalar(1.0);
    }
    if (this._recursiveAperture) {
      this._recursiveAperture.outerRing.scale.setScalar(1.0);
      this._recursiveAperture.innerRing.scale.setScalar(1.0);
      this._recursiveAperture.outerRingMat.opacity = 0.84;
      this._recursiveAperture.innerRingMat.opacity = 0.48;
      this._recursiveAperture.voidMat.opacity = 0.46;
    }
  }

  onEnter() {
    this._isActive = true;
    this._isTransitioning = false;
    gsap.killTweensOf(this.camera.position);
    this._resetRecursiveAperture();

    this.viewportWidth = window.innerWidth;
    this.viewportHeight = window.innerHeight;
    this.camera.aspect = this.viewportWidth / Math.max(this.viewportHeight, 1);
    this.camera.updateProjectionMatrix();

    this.interactables.forEach((obj) => {
      obj.userData.isInteractable = true;
      this._resetHoverState(obj);
    });

    this._syncVisitorsLabelMode();
    this._syncRecursiveLabel();
    this._syncClusterBadges();
    this.labelsLayer.hidden = false;
    this.updateResponsiveFraming();
  }

  onExit() {
    this._isActive = false;
    this._isTransitioning = false;
    gsap.killTweensOf(this.camera.position);
    this._resetRecursiveAperture();
    document.body.style.cursor = 'default';
    this.labelsLayer.hidden = true;

    this.interactables.forEach((obj) => {
      this._resetHoverState(obj);
    });
  }

  resize(width, height) {
    this.viewportWidth = Math.max(width, 1);
    this.viewportHeight = Math.max(height, 1);
    this.camera.aspect = this.viewportWidth / this.viewportHeight;
    this.camera.updateProjectionMatrix();
    this._syncVisitorsLabelMode();
    this._syncRecursiveLabel();
    this._syncClusterBadges();
    this.updateResponsiveFraming();
  }

  toggleRecursiveLoopMode() {
    this.recursiveLoopMode = this.recursiveLoopMode === 'preserve' ? 'reset' : 'preserve';
    audioEngine.unlock();
    audioEngine.playNote(
      this.recursiveLoopMode === 'preserve'
        ? NOTE_FREQUENCIES.PORTAL * 1.18
        : NOTE_FREQUENCIES.PORTAL * 0.94,
      { fromGesture: true }
    );
    this._syncRecursiveLabel();
  }

  _syncRecursiveLabel() {
    const labelEl = this.recursiveHomePortal?.userData?.labelEl;
    if (!labelEl) return;
    const isPreserve = this.recursiveLoopMode === 'preserve';
    const isCompact = (this.viewportWidth || window.innerWidth) <= 640;
    const depthSuffix =
      this.recursionDepth > 0
        ? isCompact
          ? ` · D${this.recursionDepth}`
          : ` &middot; DEPTH ${this.recursionDepth}`
        : '';
    const siteName = isCompact ? t('portal.thisSite') : 'JORDANBUNGER.INFO';
    const modeLabel = isCompact
      ? isPreserve
        ? `&#x21BB; ${t('portal.loopHereCompact')}`
        : `&#x2316; ${t('portal.loopResetCompact')}`
      : isPreserve
        ? `&#x21BB; ${t('portal.loopHere')}`
        : `&#x2316; ${t('portal.loopReset')}`;
    const modeTitle = isPreserve
      ? 'Loop starts & lands at your current camera angle — orbit/fly anywhere to move the loop origin! Click to switch to Reset Cam.'
      : 'Loop flies in and resets camera to Home front view. Click to switch to From-Here Viewpoint Loop.';

    labelEl.innerHTML = `
      <span class="portal-label__inf" aria-hidden="true">&infin;</span>
      <span>${siteName}${depthSuffix}</span>
      <button type="button" class="portal-loop-mode-btn ${isPreserve ? 'is-preserve' : ''}" data-loop-mode-toggle title="${modeTitle}" aria-label="${isPreserve ? 'Switch loop mode to Reset Camera' : 'Switch loop mode to From Here'}">${modeLabel}</button>
      <button type="button" class="portal-loop-mode-btn" data-open-arch title="${t('wb.viewArchitecture', null, 'View 3D Architecture')}" aria-label="${t('wb.viewArchitecture', null, 'View 3D Architecture')}">⬡ ${t('portal.viewArch', null, '3D ARCH')}</button>
    `;

    const toggleBtn = labelEl.querySelector('[data-loop-mode-toggle]');
    toggleBtn?.addEventListener('pointerdown', (e) => e.stopPropagation());
    toggleBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.toggleRecursiveLoopMode();
    });

    const archBtn = labelEl.querySelector('[data-open-arch]');
    archBtn?.addEventListener('pointerdown', (e) => e.stopPropagation());
    archBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.onOpenArchitecture?.();
    });
  }

  triggerRecursiveDive() {
    if (this._isTransitioning || !this.recursiveHomePortal) return;

    audioEngine.unlock();
    const semitoneShift = Math.pow(2, (this.recursionDepth % 6) / 12);
    audioEngine.playNote(NOTE_FREQUENCIES.PORTAL * 1.15 * semitoneShift, { fromGesture: true });

    this._isTransitioning = true;
    document.body.style.cursor = 'default';
    this.interactables.forEach((obj) => {
      obj.userData.isInteractable = false;
      obj.userData.isHovered = false;
      obj.userData.targetScale = 1.0;
      obj.userData.labelEl?.classList.remove('is-hovered');
      if (obj.userData.labelEl) obj.userData.labelEl.style.opacity = '0';
    });

    gsap.killTweensOf(this.camera.position);
    gsap.killTweensOf(this.recursiveHomePortal.scale);

    const preserveViewpoint = this.recursiveLoopMode === 'preserve';
    const startCam = this.camera.position.clone();
    const startQuat = this.camera.quaternion.clone();

    const canonicalCam = new THREE.Vector3(0, 0.02, this.baseCameraZ);
    const canonicalLook = new THREE.Vector3(0, 0.02, 0);

    const endCam = preserveViewpoint
      ? RECURSIVE_PORTAL_POS.clone().addScaledVector(startCam, RECURSIVE_SCALE)
      : RECURSIVE_PORTAL_POS.clone().addScaledVector(canonicalCam, RECURSIVE_SCALE);

    const endQuat = startQuat.clone();
    if (!preserveViewpoint) {
      const endLook = RECURSIVE_PORTAL_POS.clone().addScaledVector(canonicalLook, RECURSIVE_SCALE);
      const tempCam = this.camera.clone();
      tempCam.position.copy(endCam);
      tempCam.lookAt(endLook);
      endQuat.copy(tempCam.quaternion);
    }

    const startPortalScale = this.recursiveHomePortal.scale.x;
    const state = { t: 0 };

    if (a11yService.isReducedMotion()) {
      this.recursionDepth += 1;
      this._syncRecursiveLabel();
      if (preserveViewpoint) {
        this.camera.position.copy(startCam);
        this.camera.quaternion.copy(startQuat);
      } else {
        this.camera.position.copy(canonicalCam);
        this.camera.lookAt(canonicalLook);
      }
      this.camera.updateMatrixWorld();
      this._isTransitioning = false;
      this.interactables.forEach((obj) => {
        obj.userData.isInteractable = true;
        this._resetHoverState(obj);
      });
      this.onRecursiveDiveComplete?.({
        depth: this.recursionDepth,
        resetCamera: !preserveViewpoint,
      });
      this._updatePortalLabels();
      return;
    }

    if (this._diveTween) this._diveTween.kill();
    this._diveTween = gsap.to(state, {
      t: 1,
      duration: 1.15,
      ease: 'power2.inOut',
      onUpdate: () => {
        const tVal = state.t;
        const s = RECURSIVE_SCALE;
        const u = (1 - Math.pow(s, tVal)) / (1 - s);

        this.camera.position.lerpVectors(startCam, endCam, u);
        if (preserveViewpoint) {
          this.camera.quaternion.copy(startQuat);
        } else {
          this.camera.quaternion.slerpQuaternions(startQuat, endQuat, Math.min(1, u * 1.12));
        }

        const pScale = THREE.MathUtils.lerp(startPortalScale, 1.0, Math.min(1, tVal * 2.2));
        this.recursiveHomePortal.scale.setScalar(pScale);

        const fade = THREE.MathUtils.smoothstep(tVal, 0.36, 0.88);
        this._diveFade = fade;
        if (this._recursiveAperture) {
          const ringExpand = 1 + fade * 0.42;
          this._recursiveAperture.outerRing.scale.setScalar(ringExpand);
          this._recursiveAperture.innerRing.scale.setScalar(ringExpand);
          this._recursiveAperture.outerRingMat.opacity = 0.84 * (1 - fade);
          this._recursiveAperture.innerRingMat.opacity = 0.48 * (1 - fade);
          this._recursiveAperture.voidMat.opacity = 0.46 * (1 - fade);
        }
      },
      onComplete: () => {
        this._diveTween = null;
        this._diveFade = 0;
        this.recursionDepth += 1;
        this._syncRecursiveLabel();

        if (preserveViewpoint) {
          this.camera.position.copy(startCam);
          this.camera.quaternion.copy(startQuat);
        } else {
          this.camera.position.copy(canonicalCam);
          this.camera.lookAt(canonicalLook);
        }
        this.camera.updateMatrixWorld();

        this.recursiveHomePortal.scale.setScalar(1.0);
        if (this._recursiveAperture) {
          this._recursiveAperture.outerRing.scale.setScalar(1.0);
          this._recursiveAperture.innerRing.scale.setScalar(1.0);
          this._recursiveAperture.outerRingMat.opacity = 0.84;
          this._recursiveAperture.innerRingMat.opacity = 0.48;
          this._recursiveAperture.voidMat.opacity = 0.46;
        }

        this._isTransitioning = false;
        this.interactables.forEach((obj) => {
          obj.userData.isInteractable = true;
          this._resetHoverState(obj);
        });

        this.onRecursiveDiveComplete?.({
          depth: this.recursionDepth,
          resetCamera: !preserveViewpoint,
        });
        this._updatePortalLabels();
      },
    });
  }

  _enterPortal(clickedObj, navigate) {
    if (!clickedObj || !clickedObj.userData?.isInteractable || this._isTransitioning) {
      return;
    }

    if (clickedObj.userData.isRecursiveSelf) {
      this.triggerRecursiveDive();
      return;
    }

    const navFn = typeof navigate === 'function' ? navigate : this.onNavigate;
    if (!clickedObj.userData.targetScene || !navFn) {
      return;
    }

    audioEngine.unlock();
    audioEngine.playNote(clickedObj.userData.hoverFreq, { fromGesture: true });

    this._isTransitioning = true;
    document.body.style.cursor = 'default';
    this.interactables.forEach((obj) => {
      obj.userData.isInteractable = false;
      obj.userData.labelEl?.classList.remove('is-hovered');
      if (obj.userData.labelEl) {
        obj.userData.labelEl.style.opacity = '0';
      }
    });

    const targetPos = new THREE.Vector3();
    clickedObj.getWorldPosition(targetPos);

    const lookTarget = { x: 0, y: 0.02, z: 0 };
    gsap.killTweensOf(this.camera.position);

    if (a11yService.isReducedMotion()) {
      navFn(clickedObj.userData.targetScene);
      this.camera.position.set(0, 0.02, this.baseCameraZ);
      this.camera.lookAt(0, 0.02, 0);
      this._isTransitioning = false;
      this.interactables.forEach((obj) => {
        obj.userData.isInteractable = true;
      });
      return;
    }

    const timeline = gsap.timeline({
      onComplete: () => {
        navFn(clickedObj.userData.targetScene);
        this.camera.position.set(0, 0.02, this.baseCameraZ);
        this.camera.lookAt(0, 0.02, 0);
        this._isTransitioning = false;
        this.interactables.forEach((obj) => {
          obj.userData.isInteractable = true;
        });
      },
    });

    timeline.to(
      this.camera.position,
      {
        x: targetPos.x,
        y: targetPos.y,
        z: targetPos.z + 1.45,
        duration: 0.78,
        ease: 'power2.inOut',
      },
      0
    );

    timeline.to(
      lookTarget,
      {
        x: targetPos.x,
        y: targetPos.y,
        z: targetPos.z,
        duration: 0.78,
        ease: 'power2.inOut',
        onUpdate: () => {
          this.camera.lookAt(lookTarget.x, lookTarget.y, lookTarget.z);
        },
      },
      0
    );
  }

  onClick(raycaster, navigate) {
    if (!raycaster || this._isTransitioning) return;
    const intersects = raycaster.intersectObjects(this.interactables, true);

    if (intersects.length > 0) {
      const clickedObj = this._resolvePortalRoot(intersects[0].object);
      this._enterPortal(clickedObj, navigate);
    }
  }

  update(elapsedTime, deltaTime, _renderer, raycaster, isActive) {
    const dt = Number.isFinite(deltaTime) ? THREE.MathUtils.clamp(deltaTime, -0.1, 0.1) : 0.016;
    const uiDt = Math.max(Math.abs(dt), 0.016);

    const reducedMotion = a11yService.isReducedMotion();
    const rotTime = reducedMotion ? 0.35 : elapsedTime;

    // Hover detection first so miniatures respond smoothly on the same frame
    let isAnythingHovered = false;
    if (raycaster && !this._isTransitioning) {
      const intersects = raycaster.intersectObjects(this.interactables, true);
      if (intersects.length > 0) {
        const hoveredObj = this._resolvePortalRoot(intersects[0].object);
        if (hoveredObj) {
          isAnythingHovered = true;
          this.interactables.forEach((obj) => {
            if (obj === hoveredObj) {
              if (!obj.userData.isHovered) {
                obj.userData.isHovered = true;
                obj.userData.targetScale = 1.16;
                obj.userData.labelEl?.classList.add('is-hovered');
                audioEngine.playNote(obj.userData.hoverFreq);
              }
            } else if (obj.userData.isHovered) {
              this._resetHoverState(obj);
            }
          });
        }
      }
    }

    if (!isAnythingHovered) {
      this.interactables.forEach((obj) => {
        if (obj.userData.isHovered) {
          this._resetHoverState(obj);
        }
      });
    }

    if (isActive && !this._isTransitioning && raycaster) {
      document.body.style.cursor = isAnythingHovered ? 'pointer' : 'default';
    }

    const blendStep = Math.min(1, uiDt * 10);
    this.interactables.forEach((obj) => {
      if (!(this._isTransitioning && obj.userData.isRecursiveSelf)) {
        const s = obj.userData.targetScale || 1.0;
        this._scaleVec.set(s, s, s);
        obj.scale.lerp(this._scaleVec, 0.12);
      }
      const targetBlend = obj.userData.isHovered ? 1 : 0;
      obj.userData.hoverBlend += (targetBlend - obj.userData.hoverBlend) * blendStep;
      obj.userData.updateHoverVisual?.(obj.userData.isHovered, obj.userData.hoverBlend);
    });

    // Animate all 6 bespoke 3D portal miniatures
    this._aboutMini.animate(rotTime, this.cube.userData.hoverBlend);
    this._contactMini.animate(rotTime, {
      hoverBlend: this.icosa.userData.hoverBlend,
      reducedMotion,
    });
    this._contactMini.dishGimbal.rotation.y = 0.28 + Math.sin(rotTime * 0.45) * 0.22;
    this._structuresMini.animate(rotTime, this.hypergraphsPortal.userData.hoverBlend);
    this._gamesMini.animate(rotTime, this.gamesPortal.userData.hoverBlend);
    this._visitorsMini.animate(rotTime, this.visitorsPortal.userData.hoverBlend);
    this._dataAILattice.animate(rotTime, 1.0 + this.dataAIPortal.userData.hoverBlend * 0.35);

    // Sync nested Droste fractal layers
    for (const layer of this._fractalAnimLayers) {
      layer.miniAbout.animate(rotTime, 0);
      layer.miniContact.animate(rotTime, { hoverBlend: 0, reducedMotion });
      layer.miniContact.dishGimbal.rotation.y = this._contactMini.dishGimbal.rotation.y;
      layer.miniStructures.animate(rotTime, 0);
      layer.miniGames.animate(rotTime, 0);
      layer.miniVisitors.animate(rotTime, 0);
      layer.miniDataAI.animate(rotTime, 1.0);
      layer.nextRing.rotation.z = -rotTime * 0.42;
    }

    if (this._recursiveAperture) {
      this._recursiveAperture.billboard.lookAt(this.camera.position);
      this._recursiveAperture.outerRing.rotation.z = rotTime * 0.28;
      this._recursiveAperture.innerRing.rotation.z = -rotTime * 0.46;
    }

    // Breathing & member-hover illumination on the disjoint 3D PROFILE & PROJECTS hyperedges
    const shellFade = 1 - this._diveFade;
    for (const cluster of this.clusterHyperedges) {
      const memberHovered = cluster.memberPortals.some((p) => p.userData?.isHovered);
      cluster.energy += ((memberHovered ? 1 : 0) - cluster.energy) * Math.min(1, uiDt * 7);
      const breath = reducedMotion
        ? 1
        : 1 + Math.sin(elapsedTime * 1.15 + (cluster.id === 'projects' ? 0 : 2.1)) * 0.015;
      const scaleMult = breath + cluster.energy * 0.04;
      cluster.shell.scale.set(
        cluster.baseRadii[0] * scaleMult,
        cluster.baseRadii[1] * scaleMult,
        cluster.baseRadii[2] * scaleMult
      );
      cluster.rim.scale.set(
        cluster.baseRadii[0] * scaleMult,
        cluster.baseRadii[1] * scaleMult,
        cluster.baseRadii[2] * scaleMult
      );
      cluster.shellMat.opacity = (cluster.baseOpacity + cluster.energy * 0.11) * shellFade;
      cluster.shellMat.emissiveIntensity = (0.2 + cluster.energy * 0.55) * shellFade;
      cluster.rimMat.opacity = (0.34 + cluster.energy * 0.52) * shellFade;
      cluster.badgeEl?.classList.toggle('is-hovered', memberHovered);
    }

    if (isActive) {
      this._updatePortalLabels();
    }
  }
}
