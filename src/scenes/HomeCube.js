import * as THREE from 'three';
import gsap from 'gsap';
import { audioEngine, NOTE_FREQUENCIES } from '../services/audioEngine.js';
import { visitorStream } from '../services/visitorStream.js';
import { subscribeLocale, t } from '../services/i18n.js';
import { a11yService } from '../services/a11yService.js';
import { buildNeuralAttentionLatticeMini } from './dataAI/sharedPrimitives.js';

const PORTAL_EDGE_IDLE_OPACITY = 0.78;
const PORTAL_EDGE_HOVER_OPACITY = 1.0;

// Affine self-similarity parameters for the infinite Droste fractal portal inside PROJECTS
const RECURSIVE_PORTAL_POS = new THREE.Vector3(0.92, 0.08, 0.24);
const GAMES_PORTAL_POS = new THREE.Vector3(1.94, 0.94, -0.06);
const DATA_AI_PORTAL_POS = new THREE.Vector3(1.56, -0.88, -0.18);
const RECURSIVE_SCALE = 0.138;
const RECURSIVE_MAX_DEPTH = 3;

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
    this.baseCameraZ = 6.2;
    this.camera = new THREE.PerspectiveCamera(
      70,
      this.viewportWidth / this.viewportHeight,
      0.02,
      100
    );

    // 3. Scale-invariant studio lighting so nested fractal copies match Depth 0 seamlessly
    const ambientLight = new THREE.AmbientLight(0xdbeafe, 0.78);
    this.scene.add(ambientLight);

    const keyLight = new THREE.DirectionalLight(0xffffff, 1.38);
    keyLight.position.set(5, 6, 7);
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x60a5fa, 0.62);
    rimLight.position.set(-4, -2, -3);
    this.scene.add(rimLight);

    // Subtle 3D tetrahedral constellation guide wires linking apex to lower triangle
    this._buildPyramidGuides();

    // 4. About Scene Portal — Lower-Left of 3D Pyramid (Cube, magenta #ec4899)
    this.aboutRenderTarget = new THREE.WebGLRenderTarget(512, 512);
    const cubeGeo = new THREE.BoxGeometry(1.42, 1.42, 1.42);
    const cubeMat = new THREE.MeshStandardMaterial({
      map: this.aboutRenderTarget.texture,
      roughness: 0.44,
      metalness: 0.12,
    });
    this.cube = new THREE.Mesh(cubeGeo, cubeMat);
    this.cube.position.set(-2.55, -0.78, 0.25);
    this._setupPolyPortalMeta(this.cube, {
      geometry: cubeGeo,
      targetScene: this.aboutScene,
      name: 'About',
      slug: 'about',
      accentHex: 0xec4899,
      hoverEmissiveHex: 0x3b0c27,
      hoverFreq: NOTE_FREQUENCIES.ABOUT,
      labelOffsetY: -1.42,
    });
    this.scene.add(this.cube);

    // 5. Contact Scene Portal — Lower-Center Forward Vertex (Icosahedron, indigo #818cf8)
    this.contactRenderTarget = new THREE.WebGLRenderTarget(512, 512);
    const icosaGeo = new THREE.IcosahedronGeometry(0.92, 0);
    const icosaMat = new THREE.MeshStandardMaterial({
      map: this.contactRenderTarget.texture,
      roughness: 0.44,
      metalness: 0.12,
    });
    this.icosa = new THREE.Mesh(icosaGeo, icosaMat);
    this.icosa.position.set(0, -1.06, 0.62);
    this._setupPolyPortalMeta(this.icosa, {
      geometry: icosaGeo,
      targetScene: this.contactScene,
      name: 'Contact',
      slug: 'contact',
      accentHex: 0x818cf8,
      hoverEmissiveHex: 0x1e1d4b,
      hoverFreq: NOTE_FREQUENCIES.CONTACT,
      labelOffsetY: -1.36,
    });
    this.scene.add(this.icosa);

    // 6. Visitors Scene Portal — Lower-Right of 3D Pyramid (Dodecahedron, cyan #22d3ee)
    this.visitorsRenderTarget = new THREE.WebGLRenderTarget(512, 512);
    const visitorsGeo = new THREE.DodecahedronGeometry(0.92, 0);
    const visitorsMat = new THREE.MeshStandardMaterial({
      map: this.visitorsRenderTarget.texture,
      roughness: 0.44,
      metalness: 0.12,
    });
    this.visitorsPortal = new THREE.Mesh(visitorsGeo, visitorsMat);
    this.visitorsPortal.position.set(2.55, -0.78, 0.25);
    this._setupPolyPortalMeta(this.visitorsPortal, {
      geometry: visitorsGeo,
      targetScene: this.visitorsScene,
      name: 'Visitors',
      slug: 'visitors',
      accentHex: 0x22d3ee,
      hoverEmissiveHex: 0x083344,
      hoverFreq: NOTE_FREQUENCIES.VISITORS,
      labelOffsetY: -1.42,
    });
    this.scene.add(this.visitorsPortal);

    // 7. Hypergraphs Scene Portal — Upper Apex of 3D Pyramid (Translucent 2-Sphere Venn!)
    this.hypergraphsRenderTarget = new THREE.WebGLRenderTarget(512, 512);
    this.hypergraphsPortal = this._buildHypergraphsVennPortal();
    this.hypergraphsPortal.position.set(0, 1.56, -0.32);
    this.scene.add(this.hypergraphsPortal);

    // 7b. Games Hub Scene Portal — Upper-Right of PROJECTS Hyperedge (Octahedron Crystal, emerald #34d399)
    this.gamesRenderTarget = new THREE.WebGLRenderTarget(512, 512);
    const gamesGeo = new THREE.OctahedronGeometry(0.84, 0);
    const gamesMat = new THREE.MeshStandardMaterial({
      map: this.gamesRenderTarget.texture,
      roughness: 0.38,
      metalness: 0.16,
    });
    this.gamesPortal = new THREE.Mesh(gamesGeo, gamesMat);
    this.gamesPortal.position.copy(GAMES_PORTAL_POS);
    this._setupPolyPortalMeta(this.gamesPortal, {
      geometry: gamesGeo,
      targetScene: this.gamesScene,
      name: 'Games',
      slug: 'games',
      accentHex: 0x34d399,
      hoverEmissiveHex: 0x064e3b,
      hoverFreq: NOTE_FREQUENCIES.GAMES,
      labelOffsetY: -1.16,
    });
    this.scene.add(this.gamesPortal);

    // 7c. Data & AI Encyclopedia Portal — Upper-Left of PROJECTS Hyperedge (Bespoke 3D Neural Attention Lattice!)
    this.dataAIPortal = this._buildDataAILatticePortal();
    this.dataAIPortal.position.copy(DATA_AI_PORTAL_POS);
    this.scene.add(this.dataAIPortal);

    // 8. Recursive Fractal Self-Portal — jordanbunger.info nested inside its own PROJECTS hyperedge!
    this.recursionDepth = 0;
    this.recursiveLoopMode = 'preserve'; // 'preserve' (loop from current viewpoint) | 'reset' (canonical front reset)
    this.onRecursiveDiveComplete = null;
    this.onNavigate = null;
    this._fractalAnimLayers = [];
    this._diveFade = 0; // 0 = idle, 0..1 during Droste fly-in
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

    // 3D Hypergraph Cluster Envelopes: translucent PROJECTS hyperedge {Hypergraphs, Visitors, This Site ∞}
    // + subtle PROFILE hyperedge {About, Contact} — a self-referential 3D Euler hypergraph!
    this.clusterHyperedges = [];
    this._buildHyperedgeClusters();

    this._buildPortalLabels();
    this._unsubLocale = subscribeLocale(() => {
      this._syncLocalizedPortalLabels();
    });
    this._syncLocalizedPortalLabels();
    this.updateResponsiveFraming();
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

    // Camera-facing billboard container for the portal mouth & void disc so the aperture
    // reads cleanly from any 360° orbit angle while `nestedRoot` stays strictly world-aligned!
    const apertureBillboard = new THREE.Group();
    root.add(apertureBillboard);

    // Subtle dark portal aperture void behind the nested miniature universe
    const voidMat = new THREE.MeshBasicMaterial({
      color: 0x03060f,
      transparent: true,
      opacity: 0.46,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const voidDisc = new THREE.Mesh(new THREE.CircleGeometry(0.51, 48), voidMat);
    voidDisc.position.set(0, 0, -0.24);
    voidDisc.renderOrder = 2;
    voidDisc.raycast = () => {};
    apertureBillboard.add(voidDisc);

    // Outer glowing wormhole aperture ring
    const outerRingMat = new THREE.MeshBasicMaterial({
      color: outerRingColor.clone(),
      transparent: true,
      opacity: 0.82,
      toneMapped: false,
    });
    const outerRing = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.014, 12, 64), outerRingMat);
    outerRing.renderOrder = 5;
    outerRing.raycast = () => {};
    apertureBillboard.add(outerRing);

    // Inner counter-rotating subtle aperture ring
    const innerRingMat = new THREE.MeshBasicMaterial({
      color: innerRingColor.clone(),
      transparent: true,
      opacity: 0.48,
      toneMapped: false,
    });
    const innerRing = new THREE.Mesh(new THREE.TorusGeometry(0.47, 0.007, 8, 56), innerRingMat);
    innerRing.renderOrder = 5;
    innerRing.raycast = () => {};
    apertureBillboard.add(innerRing);

    // Recursive 3D self-similar miniature Home hierarchy (Depth 1 → Depth 2 → Depth 3)
    const nestedRoot = this._buildRecursiveHomeLayer(1);
    nestedRoot.scale.setScalar(RECURSIVE_SCALE);
    root.add(nestedRoot);

    // Generous invisible raycast hit sphere for effortless clicking
    const hitSphere = new THREE.Mesh(
      new THREE.SphereGeometry(0.54, 14, 14),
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
      labelOffsetY: -0.74,
      isHovered: false,
      targetScale: 1.0,
      hoverBlend: 0,
      labelEl: null,
      updateHoverVisual: (hovered, blend) => {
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
   * at recursion `depth` (1..RECURSIVE_MAX_DEPTH). Depth 1 shares the live
   * portal RenderTarget textures so the Droste fly-in transition is 1:1 seamless!
   */
  _buildRecursiveHomeLayer(depth) {
    const group = new THREE.Group();

    // Depth 3: luminous fractal seed singularity inside Depth 2's PROJECTS hyperedge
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

    const useLiveTextures = depth === 1;

    // 1. Mini pyramid guide wires (exact coordinates!)
    const apex = new THREE.Vector3(0, 1.56, -0.32);
    const left = new THREE.Vector3(-2.55, -0.78, 0.25);
    const center = new THREE.Vector3(0, -1.06, 0.62);
    const right = new THREE.Vector3(2.55, -0.78, 0.25);
    const guideGeo = new THREE.BufferGeometry().setFromPoints([
      apex, left,
      apex, center,
      apex, right,
      left, center,
      center, right,
      left, right,
    ]);
    const guides = new THREE.LineSegments(
      guideGeo,
      new THREE.LineBasicMaterial({
        color: 0x1e3a5f,
        transparent: true,
        opacity: 0.24,
        depthWrite: false,
      })
    );
    guides.raycast = () => {};
    group.add(guides);

    // Helper for miniature polyhedral portals
    const makeMiniPoly = (geo, pos, accentHex, texture) => {
      const mat = new THREE.MeshStandardMaterial({
        map: texture || null,
        color: texture ? 0xffffff : accentHex,
        emissive: texture ? 0x000000 : accentHex,
        emissiveIntensity: texture ? 0 : 0.35,
        roughness: 0.44,
        metalness: 0.12,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(pos);
      mesh.raycast = () => {};

      const edges = new THREE.LineSegments(
        new THREE.EdgesGeometry(geo),
        new THREE.LineBasicMaterial({
          color: accentHex,
          transparent: true,
          opacity: PORTAL_EDGE_IDLE_OPACITY,
          toneMapped: false,
        })
      );
      edges.scale.setScalar(1.006);
      edges.raycast = () => {};
      mesh.add(edges);
      group.add(mesh);
      return mesh;
    };

    const miniCube = makeMiniPoly(
      new THREE.BoxGeometry(1.42, 1.42, 1.42),
      left,
      0xec4899,
      useLiveTextures ? this.aboutRenderTarget.texture : null
    );
    const miniIcosa = makeMiniPoly(
      new THREE.IcosahedronGeometry(0.92, 0),
      center,
      0x818cf8,
      useLiveTextures ? this.contactRenderTarget.texture : null
    );
    const miniVisitors = makeMiniPoly(
      new THREE.DodecahedronGeometry(0.92, 0),
      right,
      0x22d3ee,
      useLiveTextures ? this.visitorsRenderTarget.texture : null
    );
    const miniGames = makeMiniPoly(
      new THREE.OctahedronGeometry(0.84, 0),
      GAMES_PORTAL_POS,
      0x34d399,
      useLiveTextures ? this.gamesRenderTarget.texture : null
    );
    const miniDataAI = buildNeuralAttentionLatticeMini({
      scale: 0.72,
      interactive: false,
    });
    miniDataAI.group.position.copy(DATA_AI_PORTAL_POS);
    group.add(miniDataAI.group);

    // Mini Hypergraphs Twin-Sphere Venn portal
    const miniHg = new THREE.Group();
    miniHg.position.copy(apex);
    const sGeo = new THREE.SphereGeometry(0.76, useLiveTextures ? 22 : 12, useLiveTextures ? 16 : 10);
    const rGeo = createSphereRimGeometry(0.768);

    const lSphere = new THREE.Mesh(
      sGeo,
      new THREE.MeshPhysicalMaterial({
        map: useLiveTextures ? this.hypergraphsRenderTarget.texture : null,
        color: 0xff6b8f,
        emissive: 0x3a0718,
        emissiveIntensity: 0.55,
        roughness: 0.22,
        metalness: 0.1,
        transparent: true,
        opacity: 0.78,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    lSphere.position.set(-0.42, 0, 0);
    lSphere.raycast = () => {};
    miniHg.add(lSphere);

    const rSphere = new THREE.Mesh(
      sGeo,
      new THREE.MeshPhysicalMaterial({
        map: useLiveTextures ? this.hypergraphsRenderTarget.texture : null,
        color: 0x5ccdff,
        emissive: 0x06253b,
        emissiveIntensity: 0.55,
        roughness: 0.22,
        metalness: 0.1,
        transparent: true,
        opacity: 0.78,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    rSphere.position.set(0.42, 0, 0);
    rSphere.raycast = () => {};
    miniHg.add(rSphere);

    if (useLiveTextures) {
      const lRim = new THREE.LineSegments(
        rGeo,
        new THREE.LineBasicMaterial({ color: 0xff2a5f, transparent: true, opacity: PORTAL_EDGE_IDLE_OPACITY, toneMapped: false })
      );
      lRim.position.copy(lSphere.position);
      lRim.raycast = () => {};
      miniHg.add(lRim);

      const rRim = new THREE.LineSegments(
        rGeo,
        new THREE.LineBasicMaterial({ color: 0x00b4ff, transparent: true, opacity: PORTAL_EDGE_IDLE_OPACITY, toneMapped: false })
      );
      rRim.position.copy(rSphere.position);
      rRim.raycast = () => {};
      miniHg.add(rRim);

      // Miniature 3-ring constellation halo mirroring Depth 0's P8.6 Structures apex portal
      const miniHalo = new THREE.Mesh(
        new THREE.TorusGeometry(1.16, 0.014, 8, 42),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.56, toneMapped: false })
      );
      miniHalo.rotation.set(Math.PI * 0.36, 0.24, 0);
      miniHalo.raycast = () => {};
      miniHg.add(miniHalo);

      const miniHalo2 = new THREE.Mesh(
        new THREE.TorusGeometry(1.3, 0.01, 8, 42),
        new THREE.MeshBasicMaterial({ color: 0xc084fc, transparent: true, opacity: 0.38, toneMapped: false })
      );
      miniHalo2.rotation.set(Math.PI * 0.42, -0.5, 0.2);
      miniHalo2.raycast = () => {};
      miniHg.add(miniHalo2);

      const miniHalo3 = new THREE.Mesh(
        new THREE.TorusGeometry(1.44, 0.008, 8, 42),
        new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.34, toneMapped: false })
      );
      miniHalo3.rotation.set(Math.PI * 0.28, 0.62, -0.35);
      miniHalo3.raycast = () => {};
      miniHg.add(miniHalo3);

      const miniHalo4 = new THREE.Mesh(
        new THREE.TorusGeometry(1.56, 0.007, 8, 42),
        new THREE.MeshBasicMaterial({ color: 0x10b981, transparent: true, opacity: 0.28, toneMapped: false })
      );
      miniHalo4.rotation.set(Math.PI * 0.52, -0.38, 0.42);
      miniHalo4.raycast = () => {};
      miniHg.add(miniHalo4);
    }
    group.add(miniHg);

    // Mini translucent PROJECTS & PROFILE hyperedge envelopes
    const makeMiniCluster = (pA, pB, colorHex, emissiveHex, baseOpacity, radii) => {
      const c = pA.clone().add(pB).multiplyScalar(0.5);
      const ax = pB.clone().sub(pA).normalize();
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), ax);
      const cg = new THREE.Group();
      cg.position.copy(c);
      cg.quaternion.copy(q);

      const sh = new THREE.Mesh(
        new THREE.SphereGeometry(1, useLiveTextures ? 24 : 14, useLiveTextures ? 18 : 10),
        new THREE.MeshPhysicalMaterial({
          color: colorHex,
          emissive: emissiveHex,
          emissiveIntensity: 0.22,
          roughness: 0.2,
          transparent: true,
          opacity: baseOpacity,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      );
      sh.scale.set(radii[0], radii[1], radii[2]);
      sh.raycast = () => {};
      cg.add(sh);

      const rm = new THREE.LineSegments(
        createSphereRimGeometry(1.008),
        new THREE.LineBasicMaterial({ color: colorHex, transparent: true, opacity: 0.34, depthWrite: false })
      );
      rm.scale.set(radii[0], radii[1], radii[2]);
      rm.raycast = () => {};
      cg.add(rm);
      group.add(cg);
    };

    makeMiniCluster(apex, right, 0x22d3ee, 0x064e63, 0.11, [3.26, 1.88, 1.62]);
    makeMiniCluster(left, center, 0xc084fc, 0x3b0764, 0.065, [2.52, 1.46, 1.38]);

    // Mini inner portal ring + next fractal recursion layer sitting inside this layer's PROJECTS hyperedge!
    const nextHolder = new THREE.Group();
    nextHolder.position.copy(RECURSIVE_PORTAL_POS);

    const nextRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.52, 0.018, 10, 42),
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
      miniCube,
      miniIcosa,
      miniVisitors,
      miniGames,
      miniDataAI,
      miniHg,
      nextRing,
    });

    return group;
  }

  _buildHyperedgeClusters() {
    const sphereGeo = new THREE.SphereGeometry(1, 32, 24);
    const rimGeo = createSphereRimGeometry(1.008);

    const makeHyperedgeCluster = ({
      id,
      label,
      compactLabel = label,
      memberPortals,
      colorHex,
      emissiveHex,
      baseOpacity,
      radii,
      badgeWorldOffset,
    }) => {
      const pA = memberPortals[0].position;
      const pB = memberPortals[1].position;
      const center = pA.clone().add(pB).multiplyScalar(0.5);
      const axis = pB.clone().sub(pA).normalize();

      // Orient local +X axis strictly along the chord joining the two member portals
      const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), axis);

      const group = new THREE.Group();
      group.position.copy(center);
      group.quaternion.copy(quat);

      const shellMat = new THREE.MeshPhysicalMaterial({
        color: colorHex,
        emissive: emissiveHex,
        emissiveIntensity: 0.22,
        roughness: 0.2,
        metalness: 0.05,
        clearcoat: 0.55,
        transparent: true,
        opacity: baseOpacity,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const shell = new THREE.Mesh(sphereGeo, shellMat);
      shell.scale.set(radii[0], radii[1], radii[2]);
      shell.renderOrder = 1;
      shell.raycast = () => {};
      group.add(shell);

      const rimMat = new THREE.LineBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.36,
        depthWrite: false,
      });
      const rim = new THREE.LineSegments(rimGeo, rimMat);
      rim.scale.set(radii[0], radii[1], radii[2]);
      rim.raycast = () => {};
      group.add(rim);

      this.scene.add(group);

      const badgeAnchor = center.clone().add(badgeWorldOffset);

      this.clusterHyperedges.push({
        id,
        label,
        compactLabel,
        memberPortals,
        group,
        shell,
        rim,
        shellMat,
        rimMat,
        baseRadii: radii,
        baseOpacity,
        badgeAnchor,
        badgeEl: null,
        energy: 0,
      });
    };

    // Primary translucent PROJECTS hyperedge wrapping { Structures, Data & AI, Games, Visitors, This Site ∞ }
    makeHyperedgeCluster({
      id: 'projects',
      label: 'PROJECTS · { STRUCTURES, DATA & AI, GAMES, VISITORS, THIS SITE ∞ }',
      compactLabel: 'PROJECTS',
      memberPortals: [
        this.hypergraphsPortal,
        this.visitorsPortal,
        this.gamesPortal,
        this.dataAIPortal,
        this.recursiveHomePortal,
      ],
      colorHex: 0x22d3ee,
      emissiveHex: 0x064e63,
      baseOpacity: 0.11,
      radii: [3.26, 1.88, 1.62],
      badgeWorldOffset: new THREE.Vector3(1.58, 1.66, 0),
    });

    // Subtle companion PROFILE hyperedge wrapping { About, Contact }
    makeHyperedgeCluster({
      id: 'profile',
      label: 'PROFILE · { ABOUT, CONTACT }',
      compactLabel: 'PROFILE',
      memberPortals: [this.cube, this.icosa],
      colorHex: 0xc084fc,
      emissiveHex: 0x3b0764,
      baseOpacity: 0.065,
      radii: [2.52, 1.46, 1.38],
      badgeWorldOffset: new THREE.Vector3(-1.35, 1.38, 0.15),
    });
  }

  _buildPyramidGuides() {
    const apex = new THREE.Vector3(0, 1.56, -0.32);
    const left = new THREE.Vector3(-2.55, -0.78, 0.25);
    const center = new THREE.Vector3(0, -1.06, 0.62);
    const right = new THREE.Vector3(2.55, -0.78, 0.25);

    const pts = [
      apex, left,
      apex, center,
      apex, right,
      left, center,
      center, right,
      left, right,
    ];
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineBasicMaterial({
      color: 0x1e3a5f,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
    });
    const guides = new THREE.LineSegments(geo, mat);
    guides.raycast = () => {};
    this.scene.add(guides);
  }

  _buildDataAILatticePortal() {
    const root = new THREE.Group();
    const lattice = buildNeuralAttentionLatticeMini({ scale: 0.74, interactive: true });
    root.add(lattice.group);
    this._dataAILattice = lattice;

    const hitSphere = new THREE.Mesh(
      new THREE.SphereGeometry(0.64, 14, 14),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
    );
    root.add(hitSphere);

    const ringBase = new THREE.Color(0x38bdf8);
    const ringHover = new THREE.Color(0xf5d0fe).multiplyScalar(1.4);

    root.userData = {
      isPortalRoot: true,
      isInteractable: true,
      targetScene: this.dataAIHubScene,
      name: 'Data & AI',
      slug: 'data-ai',
      hoverFreq: NOTE_FREQUENCIES.DATA_AI || NOTE_FREQUENCIES.PORTAL,
      labelOffsetY: -0.92,
      isHovered: false,
      targetScale: 1.0,
      hoverBlend: 0,
      labelEl: null,
      updateHoverVisual: (hovered, blend) => {
        lattice.ringAMat.color.copy(ringBase).lerp(ringHover, blend);
        lattice.ringAMat.opacity = 0.68 + blend * 0.32;
        lattice.ringBMat.opacity = 0.58 + blend * 0.38;
        lattice.lineMat.opacity = 0.52 + blend * 0.44;
      },
    };
    return root;
  }

  _buildHypergraphsVennPortal() {
    const group = new THREE.Group();
    const sphereGeo = new THREE.SphereGeometry(0.76, 30, 22);
    const rimGeo = createSphereRimGeometry(0.768);

    const redBase = new THREE.Color(0xff2a5f);
    const redHover = redBase.clone().multiplyScalar(1.65);
    const blueBase = new THREE.Color(0x00b4ff);
    const blueHover = blueBase.clone().multiplyScalar(1.65);

    // Fruit-punch red translucent sphere (left) textured with live HypergraphScene preview
    const leftMat = new THREE.MeshPhysicalMaterial({
      map: this.hypergraphsRenderTarget.texture,
      color: 0xff6b8f,
      emissive: new THREE.Color(0x3a0718),
      emissiveIntensity: 0.55,
      roughness: 0.22,
      metalness: 0.1,
      clearcoat: 0.65,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const leftSphere = new THREE.Mesh(sphereGeo, leftMat);
    leftSphere.position.set(-0.42, 0, 0);
    leftSphere.renderOrder = 3;
    group.add(leftSphere);

    const leftRimMat = new THREE.LineBasicMaterial({
      color: redBase.clone(),
      transparent: true,
      opacity: PORTAL_EDGE_IDLE_OPACITY,
      toneMapped: false,
    });
    const leftRim = new THREE.LineSegments(rimGeo, leftRimMat);
    leftRim.position.copy(leftSphere.position);
    leftRim.raycast = () => {};
    group.add(leftRim);

    // Freeze-pop blue translucent sphere (right) textured with live HypergraphScene preview
    const rightMat = new THREE.MeshPhysicalMaterial({
      map: this.hypergraphsRenderTarget.texture,
      color: 0x5ccdff,
      emissive: new THREE.Color(0x06253b),
      emissiveIntensity: 0.55,
      roughness: 0.22,
      metalness: 0.1,
      clearcoat: 0.65,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const rightSphere = new THREE.Mesh(sphereGeo, rightMat);
    rightSphere.position.set(0.42, 0, 0);
    rightSphere.renderOrder = 4;
    group.add(rightSphere);

    const rightRimMat = new THREE.LineBasicMaterial({
      color: blueBase.clone(),
      transparent: true,
      opacity: PORTAL_EDGE_IDLE_OPACITY,
      toneMapped: false,
    });
    const rightRim = new THREE.LineSegments(rimGeo, rightRimMat);
    rightRim.position.copy(rightSphere.position);
    rightRim.raycast = () => {};
    group.add(rightRim);

    // Subtle central metallic grey intersection vertex + lens halo
    const centerDot = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 14, 14),
      new THREE.MeshStandardMaterial({
        color: 0xd1d5db,
        emissive: 0x38bdf8,
        emissiveIntensity: 0.6,
        metalness: 0.6,
        roughness: 0.28,
      })
    );
    centerDot.raycast = () => {};
    group.add(centerDot);

    // P8.6 Wave 2 Multi-Structure Constellation Halo: 4-ring crest carrying 12 emblems across all 25 hubs
    const haloBase = new THREE.Color(0x38bdf8);
    const haloHover = new THREE.Color(0x7dd3fc).multiplyScalar(1.55);
    const haloGroup = new THREE.Group();
    haloGroup.rotation.set(Math.PI * 0.36, 0.24, 0);

    const haloRingMat = new THREE.MeshBasicMaterial({
      color: haloBase.clone(),
      transparent: true,
      opacity: 0.62,
      toneMapped: false,
    });
    const haloRing = new THREE.Mesh(new THREE.TorusGeometry(1.14, 0.013, 10, 64), haloRingMat);
    haloRing.raycast = () => {};
    haloGroup.add(haloRing);

    const haloRing2Mat = new THREE.MeshBasicMaterial({
      color: 0xc084fc,
      transparent: true,
      opacity: 0.38,
      toneMapped: false,
    });
    const haloRing2 = new THREE.Mesh(new THREE.TorusGeometry(1.28, 0.009, 8, 64), haloRing2Mat);
    haloRing2.rotation.set(Math.PI * 0.42, -0.5, 0.2);
    haloRing2.raycast = () => {};
    haloGroup.add(haloRing2);

    const haloRing3Mat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.34,
      toneMapped: false,
    });
    const haloRing3 = new THREE.Mesh(new THREE.TorusGeometry(1.42, 0.008, 8, 64), haloRing3Mat);
    haloRing3.rotation.set(Math.PI * 0.28, 0.62, -0.35);
    haloRing3.raycast = () => {};
    haloGroup.add(haloRing3);

    const haloRing4Mat = new THREE.MeshBasicMaterial({
      color: 0x10b981,
      transparent: true,
      opacity: 0.3,
      toneMapped: false,
    });
    const haloRing4 = new THREE.Mesh(new THREE.TorusGeometry(1.55, 0.007, 8, 64), haloRing4Mat);
    haloRing4.rotation.set(Math.PI * 0.52, -0.38, 0.42);
    haloRing4.raycast = () => {};
    haloGroup.add(haloRing4);

    const satConfigs = [
      { angle: 0, r: 1.14, z: 0, geo: new THREE.BoxGeometry(0.125, 0.125, 0.125), color: 0x34d399 },             // Data Cubes & Octrees
      { angle: Math.PI / 6, r: 1.55, z: 0.14, geo: new THREE.TorusKnotGeometry(0.064, 0.018, 24, 6, 2, 3), color: 0xec4899 }, // Topology & Hyperbolic
      { angle: Math.PI / 3, r: 1.28, z: -0.1, geo: new THREE.SphereGeometry(0.076, 10, 8), color: 0x0ea5e9 },    // Geographies & Stochastic
      { angle: Math.PI / 2, r: 1.42, z: 0.12, geo: new THREE.OctahedronGeometry(0.09, 0), color: 0xf59e0b },     // Groups, Rings & Categories
      { angle: (2 * Math.PI) / 3, r: 1.14, z: 0, geo: new THREE.DodecahedronGeometry(0.08, 0), color: 0xf43f5e }, // Polytopes, Matroids & LP
      { angle: (5 * Math.PI) / 6, r: 1.55, z: -0.14, geo: new THREE.ConeGeometry(0.075, 0.14, 6), color: 0xa855f7 }, // Trees, Turing & Neural
      { angle: Math.PI, r: 1.28, z: 0.08, geo: new THREE.TetrahedronGeometry(0.095, 0), color: 0x38bdf8 },       // Numbers, Orders & Logic
      { angle: (7 * Math.PI) / 6, r: 1.42, z: -0.12, geo: new THREE.TorusGeometry(0.068, 0.018, 8, 20), color: 0x06b6d4 }, // Analysis & Spectra
      { angle: (4 * Math.PI) / 3, r: 1.14, z: 0, geo: new THREE.IcosahedronGeometry(0.078, 0), color: 0xc084fc }, // Automata & Qubits
      { angle: (3 * Math.PI) / 2, r: 1.55, z: 0.12, geo: new THREE.TorusKnotGeometry(0.058, 0.016, 20, 6, 2, 5), color: 0x6366f1 }, // Curves & Lattices
      { angle: (5 * Math.PI) / 3, r: 1.28, z: -0.08, geo: new THREE.TorusGeometry(0.068, 0.018, 8, 20), color: 0xfbbf24 }, // Time & Games
      { angle: (11 * Math.PI) / 6, r: 1.42, z: 0.1, geo: new THREE.OctahedronGeometry(0.08, 0), color: 0x10b981 }, // Markov, CA & Fractals
    ];
    for (const sat of satConfigs) {
      const sMesh = new THREE.Mesh(
        sat.geo,
        new THREE.MeshBasicMaterial({
          color: sat.color,
          transparent: true,
          opacity: 0.92,
          toneMapped: false,
        })
      );
      sMesh.position.set(Math.cos(sat.angle) * sat.r, Math.sin(sat.angle) * sat.r, sat.z);
      sMesh.raycast = () => {};
      haloGroup.add(sMesh);
    }
    group.add(haloGroup);
    this._structuresHalo = haloGroup;

    group.userData = {
      isPortalRoot: true,
      isInteractable: true,
      targetScene: this.structuresScene || this.hypergraphScene,
      name: 'Structures',
      slug: 'structures',
      hoverFreq: NOTE_FREQUENCIES.STRUCTURES || NOTE_FREQUENCIES.HYPERGRAPHS,
      labelOffsetY: -1.24,
      isHovered: false,
      targetScale: 1.0,
      hoverBlend: 0,
      labelEl: null,
      updateHoverVisual: (hovered, blend) => {
        leftMat.emissiveIntensity = 0.55 + blend * 0.95;
        rightMat.emissiveIntensity = 0.55 + blend * 0.95;
        leftMat.opacity = 0.78 + blend * 0.14;
        rightMat.opacity = 0.78 + blend * 0.14;
        leftRimMat.color.copy(redBase).lerp(redHover, blend);
        rightRimMat.color.copy(blueBase).lerp(blueHover, blend);
        leftRimMat.opacity =
          PORTAL_EDGE_IDLE_OPACITY +
          (PORTAL_EDGE_HOVER_OPACITY - PORTAL_EDGE_IDLE_OPACITY) * blend;
        rightRimMat.opacity = leftRimMat.opacity;
        haloRingMat.color.copy(haloBase).lerp(haloHover, blend);
        haloRingMat.opacity = 0.52 + blend * 0.44;
      },
    };

    return group;
  }

  _setupPolyPortalMeta(
    mesh,
    {
      geometry,
      targetScene,
      name,
      slug,
      accentHex,
      hoverEmissiveHex,
      hoverFreq,
      labelOffsetY = -1.45,
    }
  ) {
    const baseEdgeColor = new THREE.Color(accentHex);
    const hoverEdgeColor = baseEdgeColor.clone().multiplyScalar(1.65);

    const edgeMaterial = new THREE.LineBasicMaterial({
      color: baseEdgeColor.clone(),
      transparent: true,
      opacity: PORTAL_EDGE_IDLE_OPACITY,
      toneMapped: false,
    });
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geometry), edgeMaterial);
    edges.scale.setScalar(1.005);
    edges.raycast = () => {};
    mesh.add(edges);

    mesh.userData = {
      isPortalRoot: true,
      isInteractable: true,
      targetScene,
      name,
      slug,
      hoverFreq,
      hoverEmissiveHex,
      labelOffsetY,
      isHovered: false,
      targetScale: 1.0,
      hoverBlend: 0,
      edgeMaterial,
      baseEdgeColor,
      hoverEdgeColor,
      labelEl: null,
      updateHoverVisual: (hovered, blend) => {
        mesh.material.emissive.setHex(hovered ? hoverEmissiveHex : 0x000000);
        edgeMaterial.color.copy(baseEdgeColor).lerp(hoverEdgeColor, blend);
        edgeMaterial.opacity =
          PORTAL_EDGE_IDLE_OPACITY +
          (PORTAL_EDGE_HOVER_OPACITY - PORTAL_EDGE_IDLE_OPACITY) * blend;
      },
    };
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
        this._worldPos.y + (portal.userData.labelOffsetY ?? -1.42),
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

    // Pyramid spans x=-3.65..+3.65, y=-2.45..+2.55 + breathing room for top header & bottom GlobalNavDock
    const requiredHalfWidth = 4.45;
    const requiredHalfHeight = 3.55;
    const zForWidth = requiredHalfWidth / (aspect * tanHalfFov);
    const zForHeight = requiredHalfHeight / tanHalfFov;

    this.baseCameraZ = THREE.MathUtils.clamp(
      Math.max(5.8, zForWidth, zForHeight),
      5.8,
      15.2
    );

    if (!this._isTransitioning) {
      // Slight upward look-center keeps pyramid comfortably clear of the bottom persistent 3D Nav Dock
      this.camera.position.set(0, -0.05, this.baseCameraZ);
      this.camera.lookAt(0, -0.05, 0);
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
      this._recursiveAperture.outerRingMat.opacity = 0.82;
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
    this.visitorsScene?.setPreviewMode?.(true);
  }

  onExit() {
    this._isActive = false;
    this._isTransitioning = false;
    gsap.killTweensOf(this.camera.position);
    this._resetRecursiveAperture();
    this.visitorsScene?.setPreviewMode?.(false);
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
    const depthSuffix = this.recursionDepth > 0 ? (isCompact ? ` · D${this.recursionDepth}` : ` &middot; DEPTH ${this.recursionDepth}`) : '';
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

  /**
   * Executes an infinite, mathematically self-similar Droste fly-in through the
   * `jordanbunger.info` portal hole inside the PROJECTS hyperedge:
   * - 'preserve' mode: flies along the exact affine fixed-point ray from ANY current
   *   camera pose (C_start, Q_start) to (P_rec + s*C_start, Q_start) and loops right
   *   back to (C_start, Q_start) — letting the user orbit/fly to redefine the loop start!
   * - 'reset' mode: flies into Depth 1's canonical front view and resets to Home front.
   */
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

    const canonicalCam = new THREE.Vector3(0, -0.05, this.baseCameraZ);
    const canonicalLook = new THREE.Vector3(0, -0.05, 0);

    // Compute exact self-similar Depth 1 landing pose
    const endCam = preserveViewpoint
      ? RECURSIVE_PORTAL_POS.clone().addScaledVector(startCam, RECURSIVE_SCALE)
      : RECURSIVE_PORTAL_POS.clone().addScaledVector(canonicalCam, RECURSIVE_SCALE);

    // For 'reset' mode, compute the target quaternion facing Depth 1's canonical center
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

    // Reduced-motion mode completes the Droste strange-loop step cleanly without rapid zoom dive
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
        const t = state.t;
        // Exact exponential Droste trajectory: u(t) = (1 - s^t) / (1 - s)
        const s = RECURSIVE_SCALE;
        const u = (1 - Math.pow(s, t)) / (1 - s);

        this.camera.position.lerpVectors(startCam, endCam, u);
        if (preserveViewpoint) {
          this.camera.quaternion.copy(startQuat);
        } else {
          this.camera.quaternion.slerpQuaternions(startQuat, endQuat, Math.min(1, u * 1.12));
        }

        const pScale = THREE.MathUtils.lerp(startPortalScale, 1.0, Math.min(1, t * 2.2));
        this.recursiveHomePortal.scale.setScalar(pScale);

        const fade = THREE.MathUtils.smoothstep(t, 0.36, 0.88);
        this._diveFade = fade;
        if (this._recursiveAperture) {
          const ringExpand = 1 + fade * 0.42;
          this._recursiveAperture.outerRing.scale.setScalar(ringExpand);
          this._recursiveAperture.innerRing.scale.setScalar(ringExpand);
          this._recursiveAperture.outerRingMat.opacity = 0.82 * (1 - fade);
          this._recursiveAperture.innerRingMat.opacity = 0.48 * (1 - fade);
          this._recursiveAperture.voidMat.opacity = 0.46 * (1 - fade);
        }
      },
      onComplete: () => {
        this._diveTween = null;
        this._diveFade = 0;
        this.recursionDepth += 1;
        this._syncRecursiveLabel();

        // Seamless infinite fractal reset:
        // - In 'preserve' mode, Depth 1 at (P_rec + s*startCam, startQuat) is pixel-congruent
        //   with Depth 0 at (startCam, startQuat), so landing preserves the user's loop start!
        // - In 'reset' mode, lands cleanly on Home's canonical front framing.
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
          this._recursiveAperture.outerRingMat.opacity = 0.82;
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

    const lookTarget = { x: 0, y: -0.05, z: 0 };
    gsap.killTweensOf(this.camera.position);

    if (a11yService.isReducedMotion()) {
      navFn(clickedObj.userData.targetScene);
      this.camera.position.set(0, -0.05, this.baseCameraZ);
      this.camera.lookAt(0, -0.05, 0);
      this._isTransitioning = false;
      this.interactables.forEach((obj) => {
        obj.userData.isInteractable = true;
      });
      return;
    }

    const timeline = gsap.timeline({
      onComplete: () => {
        navFn(clickedObj.userData.targetScene);
        this.camera.position.set(0, -0.05, this.baseCameraZ);
        this.camera.lookAt(0, -0.05, 0);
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

  update(elapsedTime, deltaTime, renderer, raycaster, isActive) {
    const dt = Number.isFinite(deltaTime) ? THREE.MathUtils.clamp(deltaTime, -0.1, 0.1) : 0.016;
    const uiDt = Math.max(Math.abs(dt), 0.016);

    if (isActive) {
      // Populate all 5 portal textures on initial frame, then stagger 1 per frame (~12fps each) to slash GPU fill-rate!
      const frame = (this._portalRenderFrame = (this._portalRenderFrame || 0) + 1);
      const renderAll = frame <= 2;
      const slot = (frame - 3) % 5;

      if (renderAll || slot === 0) {
        renderer.setRenderTarget(this.aboutRenderTarget);
        renderer.clear();
        this.aboutScene.update(elapsedTime, deltaTime, renderer, null, false);
      }
      if (renderAll || slot === 1) {
        renderer.setRenderTarget(this.contactRenderTarget);
        renderer.clear();
        this.contactScene.update(elapsedTime, deltaTime, renderer, null, false);
      }
      if (this.visitorsScene && (renderAll || slot === 2)) {
        renderer.setRenderTarget(this.visitorsRenderTarget);
        renderer.clear();
        this.visitorsScene.update(elapsedTime, deltaTime, renderer, null, false);
      }
      const apexPreviewScene = this.structuresScene || this.hypergraphScene;
      if (apexPreviewScene && (renderAll || slot === 3)) {
        renderer.setRenderTarget(this.hypergraphsRenderTarget);
        renderer.clear();
        apexPreviewScene.update(elapsedTime, deltaTime, renderer, null, false);
      }
      if (this.gamesScene && (renderAll || slot === 4)) {
        renderer.setRenderTarget(this.gamesRenderTarget);
        renderer.clear();
        this.gamesScene.update(elapsedTime, deltaTime, renderer, null, false);
      }

      // 5. Restore main output (SceneManager renders via EffectComposer)
      renderer.setRenderTarget(null);
    }

    // Continuous idle rotation across all primary portals (calmed under reduced motion)
    const rotTime = a11yService.isReducedMotion() ? 0.35 : elapsedTime;
    this.cube.rotation.x = rotTime * 0.2;
    this.cube.rotation.y = rotTime * 0.3;
    this.icosa.rotation.x = rotTime * -0.15;
    this.icosa.rotation.y = rotTime * -0.25;
    this.visitorsPortal.rotation.x = rotTime * 0.18;
    this.visitorsPortal.rotation.y = rotTime * -0.22;
    this.hypergraphsPortal.rotation.y = rotTime * 0.34;
    this.hypergraphsPortal.rotation.x = Math.sin(rotTime * 0.5) * 0.18;
    if (this._structuresHalo) {
      this._structuresHalo.rotation.z = rotTime * 0.45;
    }
    if (this.gamesPortal) {
      this.gamesPortal.rotation.y = rotTime * 0.32;
      this.gamesPortal.rotation.x = rotTime * 0.16;
    }
    if (this._dataAILattice) {
      this._dataAILattice.animate(rotTime, 1.0);
    }

    for (const layer of this._fractalAnimLayers) {
      layer.miniCube.rotation.copy(this.cube.rotation);
      layer.miniIcosa.rotation.copy(this.icosa.rotation);
      layer.miniVisitors.rotation.copy(this.visitorsPortal.rotation);
      if (layer.miniGames && this.gamesPortal) {
        layer.miniGames.rotation.copy(this.gamesPortal.rotation);
      }
      if (layer.miniDataAI) {
        layer.miniDataAI.animate(rotTime, 1.0);
      }
      layer.miniHg.rotation.copy(this.hypergraphsPortal.rotation);
      layer.nextRing.rotation.z = -rotTime * 0.42;
    }

    if (this._recursiveAperture) {
      // Billboard portal aperture rings & void disc toward camera from any 360° angle
      this._recursiveAperture.billboard.lookAt(this.camera.position);
      this._recursiveAperture.outerRing.rotation.z = rotTime * 0.28;
      this._recursiveAperture.innerRing.rotation.z = -rotTime * 0.46;
    }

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
                obj.userData.targetScale = 1.18;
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

    // Smooth scale & edge glow transitions (skip overriding recursiveHomePortal scale during Droste dive)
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

    // Subtle breathing & member-hover illumination on the 3D PROJECTS & PROFILE hyperedge shells
    const shellFade = 1 - this._diveFade;
    for (const cluster of this.clusterHyperedges) {
      const memberHovered = cluster.memberPortals.some((p) => p.userData?.isHovered);
      cluster.energy += ((memberHovered ? 1 : 0) - cluster.energy) * Math.min(1, uiDt * 7);
      const breath = 1 + Math.sin(elapsedTime * 1.15 + (cluster.id === 'projects' ? 0 : 2.1)) * 0.015;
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
