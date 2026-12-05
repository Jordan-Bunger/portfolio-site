/**
 * SiteAtlasScene — Interactive 3D Temporal Site Atlas & Living Docs Hypergraph
 *
 * Renders the portfolio's Past (Shipped), Present (Active Sprint), and Future
 * (Planned & Creative Backlog) milestones from `src/data/siteAtlas.js` as a
 * navigable 3D hypergraph with:
 *  - Shipped nodes: solid luminous polyhedra
 *  - Active sprint nodes: pulsing highlight beacons with radiating halos
 *  - Planned / Backlog nodes: translucent wireframe "ghost" nodes
 *  - Semantic architecture hyperedges: overlapping PCA 3D ellipsoid envelopes
 *
 * Strictly uses SceneManager's EffectComposer (never calls renderer.render when active)
 * and preserves AestheticEngine material/sprite ink overrides across all 8 aesthetics.
 */

import * as THREE from 'three';
import {
  ATLAS_TEMPORAL_BANDS,
  SITE_ATLAS_NODES,
  computeAtlasHyperedgeEnvelopes,
  filterAtlasNodes,
  getAtlasHyperedgesForNode,
  getAtlasNodeById,
  nodeMatchesAtlasFilter,
  normalizeAtlasFilter,
} from '../data/siteAtlas.js';
import { SiteAtlasHUD } from '../ui/SiteAtlasHUD.js';
import { audioEngine, NOTE_FREQUENCIES } from '../services/audioEngine.js';

function createAtlasGeometry(shape) {
  switch (shape) {
    case 'tetrahedron':
      return new THREE.TetrahedronGeometry(0.32, 0);
    case 'box':
      return new THREE.BoxGeometry(0.42, 0.42, 0.42);
    case 'icosahedron':
      return new THREE.IcosahedronGeometry(0.28, 0);
    case 'dodecahedron':
      return new THREE.DodecahedronGeometry(0.29, 0);
    case 'cylinder':
      return new THREE.CylinderGeometry(0.2, 0.2, 0.4, 8);
    case 'torus':
      return new THREE.TorusGeometry(0.23, 0.075, 10, 22);
    case 'octahedron':
    default:
      return new THREE.OctahedronGeometry(0.29, 0);
  }
}

function createUnitRimGeometry() {
  const segs = 56;
  const pts = [];
  for (let i = 0; i < segs; i += 1) {
    const a0 = (i / segs) * Math.PI * 2;
    const a1 = ((i + 1) / segs) * Math.PI * 2;
    pts.push(new THREE.Vector3(Math.cos(a0), Math.sin(a0), 0));
    pts.push(new THREE.Vector3(Math.cos(a1), Math.sin(a1), 0));
    pts.push(new THREE.Vector3(Math.cos(a0), 0, Math.sin(a0)));
    pts.push(new THREE.Vector3(Math.cos(a1), 0, Math.sin(a1)));
  }
  return new THREE.BufferGeometry().setFromPoints(pts);
}

function createLabelSprite(text, { color = '#e2f2ff', fontSize = 24, width = 320, height = 64 } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.font = `600 ${fontSize}px "JetBrains Mono", Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(text, canvas.width / 2, canvas.height / 2);

  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;

  const material = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
  });

  const sprite = new THREE.Sprite(material);
  sprite.raycast = () => {};
  return sprite;
}

const NOTE_POOL = [
  NOTE_FREQUENCIES.ABOUT,
  NOTE_FREQUENCIES.CONTACT,
  NOTE_FREQUENCIES.VISITORS,
  NOTE_FREQUENCIES.HYPERGRAPHS,
  NOTE_FREQUENCIES.HISTORY,
];

function getAestheticEmissiveScale() {
  const id = typeof document !== 'undefined' ? document.documentElement?.dataset?.aesthetic : 'midnight';
  if (id === 'risograph') return 0.1;
  if (id === 'atelier-light') return 0.28;
  if (id === 'blueprint') return 0.38;
  if (id === 'neon-mesh' || id === 'synthwave' || id === 'bioluminescent') return 1.35;
  return 1.0;
}

export class SiteAtlasScene {
  constructor(width, height) {
    this.sceneName = 'SiteAtlas';
    this.parentScene = null;
    this.onNavigate = null;
    this.onTeleportQuery = null;
    this.onStartTour = null;
    this.onCameraFocus = null;
    this.onStateSnapshot = null;

    this.viewportWidth = Math.max(width || window.innerWidth, 1);
    this.viewportHeight = Math.max(height || window.innerHeight, 1);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x060913);

    this.camera = new THREE.PerspectiveCamera(
      58,
      this.viewportWidth / this.viewportHeight,
      0.1,
      100
    );
    this.camera.position.set(0, 0.4, 8.1);

    this.scene.add(new THREE.AmbientLight(0xdbeafe, 0.78));
    const keyLight = new THREE.PointLight(0x7dd3fc, 1.55, 34);
    keyLight.position.set(4, 5, 7);
    this.scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight(0xc084fc, 0.78);
    rimLight.position.set(-5, -2, -4);
    this.scene.add(rimLight);

    this.atlasRig = new THREE.Group();
    this.scene.add(this.atlasRig);

    this.disposables = [];
    this.nodeItems = [];
    this.nodeById = new Map();
    this.hyperedgeItems = [];
    this.hitTargets = [];

    this.activeFilter = 'all';
    this.selectedNodeId = null;
    this.focusedHyperedgeId = null;
    this.hoveredNodeId = null;
    this.isSceneActive = false;

    this._pointerNdc = { x: 0, y: 0 };
    this._onPointerMove = (e) => {
      if (!this.isSceneActive) return;
      this._pointerNdc.x = (e.clientX / Math.max(window.innerWidth, 1)) * 2 - 1;
      this._pointerNdc.y = -(e.clientY / Math.max(window.innerHeight, 1)) * 2 + 1;
    };
    this._worldPos = new THREE.Vector3();

    this._buildAmbientStars();
    this._buildTemporalAxis();
    this._buildHyperedgeEnvelopes();
    this._buildAtlasNodes();

    this.hud = new SiteAtlasHUD({
      onSelectFilter: (filterId) => this.setFilter(filterId),
      onSelectNode: (nodeId) => this.selectNode(nodeId, { focusCamera: true }),
      onClearNode: () => this.selectNode(null, { focusCamera: false }),
      onFocusHyperedge: (heId) => this.toggleHyperedgeFocus(heId),
      onTeleport: (node) => this._handleTeleport(node),
      onStartTour: () => this.onStartTour?.(),
      onStepNode: (delta) => this.stepNode(delta),
    });

    this.resize(this.viewportWidth, this.viewportHeight);
  }

  _track(res) {
    if (res && typeof res.dispose === 'function') this.disposables.push(res);
    return res;
  }

  _buildAmbientStars() {
    const count = 135;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      pos[i * 3] = (Math.random() - 0.5) * 24;
      pos[i * 3 + 1] = (Math.random() - 0.5) * 15;
      pos[i * 3 + 2] = -3 - Math.random() * 10;
    }
    const geo = this._track(new THREE.BufferGeometry());
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = this._track(
      new THREE.PointsMaterial({
        color: 0x64748b,
        size: 0.042,
        transparent: true,
        opacity: 0.52,
        depthWrite: false,
      })
    );
    this.stars = new THREE.Points(geo, mat);
    this.stars.raycast = () => {};
    this.scene.add(this.stars);
  }

  _buildTemporalAxis() {
    const axisGroup = new THREE.Group();

    // Subtle temporal axis line running Past -> Present -> Future
    const spineGeo = this._track(
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(-3.45, -2.25, 0),
        new THREE.Vector3(3.45, -2.25, 0),
      ])
    );
    const spineMat = this._track(
      new THREE.LineBasicMaterial({
        color: 0x475569,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
      })
    );
    const spine = new THREE.Line(spineGeo, spineMat);
    spine.raycast = () => {};
    axisGroup.add(spine);

    // Subtle band boundary dividers separating Past | Present | Future
    for (const dividerX of [-0.35, 1.32]) {
      const divGeo = this._track(
        new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(dividerX, -2.35, 0),
          new THREE.Vector3(dividerX, 2.55, 0),
        ])
      );
      const divMat = this._track(
        new THREE.LineDashedMaterial({
          color: 0x475569,
          dashSize: 0.16,
          gapSize: 0.16,
          transparent: true,
          opacity: 0.28,
          depthWrite: false,
        })
      );
      const divLine = new THREE.Line(divGeo, divMat);
      divLine.computeLineDistances();
      divLine.raycast = () => {};
      axisGroup.add(divLine);
    }

    // Floating 3D temporal column headers
    for (const band of ATLAS_TEMPORAL_BANDS) {
      const sprite = createLabelSprite(band.label, {
        color: band.accent,
        fontSize: 22,
        width: 384,
        height: 64,
      });
      sprite.position.set(band.x, 2.72, 0);
      sprite.scale.set(2.1, 0.35, 1);
      axisGroup.add(sprite);
      this._track(sprite.material.map);
      this._track(sprite.material);
    }

    this.atlasRig.add(axisGroup);
  }

  _buildHyperedgeEnvelopes() {
    const unitSphereGeo = this._track(new THREE.SphereGeometry(1, 28, 20));
    const unitRimGeo = this._track(createUnitRimGeometry());
    const envelopes = computeAtlasHyperedgeEnvelopes(0.64);

    for (const env of envelopes) {
      const { shape } = env;
      const holder = new THREE.Group();
      holder.position.set(shape.center[0], shape.center[1], shape.center[2]);

      if (shape.basis) {
        const b = shape.basis;
        const m4 = new THREE.Matrix4().set(
          b[0][0], b[1][0], b[2][0], 0,
          b[0][1], b[1][1], b[2][1], 0,
          b[0][2], b[1][2], b[2][2], 0,
          0, 0, 0, 1
        );
        holder.quaternion.setFromRotationMatrix(m4);
      }

      const color = new THREE.Color(env.colorHex);
      const shellMat = this._track(
        new THREE.MeshPhysicalMaterial({
          color: color.clone(),
          emissive: color.clone(),
          emissiveIntensity: 0.18,
          roughness: 0.22,
          clearcoat: 0.55,
          transparent: true,
          opacity: 0.08,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      );
      const shell = new THREE.Mesh(unitSphereGeo, shellMat);
      shell.scale.set(shape.radii[0], shape.radii[1], shape.radii[2]);
      shell.renderOrder = 1;
      shell.raycast = () => {};
      holder.add(shell);

      const rimMat = this._track(
        new THREE.LineBasicMaterial({
          color: color.clone(),
          transparent: true,
          opacity: 0.34,
          depthWrite: false,
        })
      );
      const rim = new THREE.LineSegments(unitRimGeo, rimMat);
      rim.scale.set(shape.radii[0] * 1.008, shape.radii[1] * 1.008, shape.radii[2] * 1.008);
      rim.raycast = () => {};
      holder.add(rim);

      this.atlasRig.add(holder);
      this.hyperedgeItems.push({
        id: env.id,
        name: env.name,
        members: env.members,
        holder,
        shell,
        rim,
        shellMat,
        rimMat,
        baseRadii: [...shape.radii],
        baseShellOpacity: 0.08,
        baseRimOpacity: 0.34,
        energy: 0,
      });
    }
  }

  _buildAtlasNodes() {
    const sharedSelectionRingGeo = this._track(new THREE.RingGeometry(0.41, 0.47, 36));
    const sharedBeaconPulseGeo = this._track(new THREE.RingGeometry(0.28, 0.33, 36));
    const sharedBeaconTorusGeo = this._track(new THREE.TorusGeometry(0.4, 0.015, 8, 40));
    const sharedGhostRingGeo = this._track(new THREE.TorusGeometry(0.36, 0.008, 6, 36));
    const sharedHitGeo = this._track(new THREE.SphereGeometry(0.46, 10, 10));

    SITE_ATLAS_NODES.forEach((node, idx) => {
      const group = new THREE.Group();
      group.position.set(node.position[0], node.position[1], node.position[2]);

      const isShipped = node.status === 'shipped';
      const isActive = node.status === 'active';
      const isFuture = node.status === 'planned' || node.status === 'backlog';
      const color = new THREE.Color(node.accent);

      const geo = this._track(createAtlasGeometry(node.shape));
      const mat = this._track(
        new THREE.MeshStandardMaterial({
          color: color.clone(),
          emissive: color.clone(),
          emissiveIntensity: isActive ? 1.1 : isShipped ? 0.62 : 0.2,
          roughness: isFuture ? 0.45 : 0.24,
          metalness: isFuture ? 0.08 : 0.25,
          transparent: true,
          opacity: isFuture ? 0.14 : isActive ? 0.96 : 0.92,
          depthWrite: !isFuture,
        })
      );

      const mesh = new THREE.Mesh(geo, mat);
      mesh.renderOrder = isFuture ? 4 : 6;
      group.add(mesh);

      const edgeMat = this._track(
        new THREE.LineBasicMaterial({
          color: isFuture ? color.clone() : new THREE.Color(0xe2f6ff).lerp(color, 0.42),
          transparent: true,
          opacity: isFuture ? 0.84 : isActive ? 0.94 : 0.72,
          depthWrite: false,
        })
      );
      const edges = new THREE.LineSegments(this._track(new THREE.EdgesGeometry(geo)), edgeMat);
      edges.scale.setScalar(1.03);
      edges.raycast = () => {};
      mesh.add(edges);

      let beaconTorus = null;
      let beaconPulse = null;
      let beaconPulseMat = null;
      let ghostRing = null;
      let ghostRingMat = null;

      if (isActive) {
        const torusMat = this._track(
          new THREE.MeshBasicMaterial({
            color: color.clone(),
            transparent: true,
            opacity: 0.72,
            depthWrite: false,
            toneMapped: false,
          })
        );
        beaconTorus = new THREE.Mesh(sharedBeaconTorusGeo, torusMat);
        beaconTorus.rotation.x = Math.PI * 0.38;
        beaconTorus.raycast = () => {};
        group.add(beaconTorus);

        beaconPulseMat = this._track(
          new THREE.MeshBasicMaterial({
            color: color.clone(),
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.75,
            depthWrite: false,
            toneMapped: false,
          })
        );
        beaconPulse = new THREE.Mesh(sharedBeaconPulseGeo, beaconPulseMat);
        beaconPulse.raycast = () => {};
        group.add(beaconPulse);
      } else if (isFuture) {
        ghostRingMat = this._track(
          new THREE.MeshBasicMaterial({
            color: color.clone(),
            transparent: true,
            opacity: 0.34,
            depthWrite: false,
          })
        );
        ghostRing = new THREE.Mesh(sharedGhostRingGeo, ghostRingMat);
        ghostRing.rotation.x = Math.PI * 0.42;
        ghostRing.raycast = () => {};
        group.add(ghostRing);
      }

      // Selection / hover halo ring
      const selHaloMat = this._track(
        new THREE.MeshBasicMaterial({
          color: color.clone(),
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0,
          depthWrite: false,
          toneMapped: false,
        })
      );
      const selHalo = new THREE.Mesh(sharedSelectionRingGeo, selHaloMat);
      selHalo.raycast = () => {};
      group.add(selHalo);

      // 3D Floating Label Sprite (automatically dark-inked on Drafting Light / Risograph by AestheticEngine)
      const labelSprite = createLabelSprite(node.shortLabel, {
        color: isFuture ? '#cbd5e1' : '#e2f2ff',
        fontSize: 22,
        width: 320,
        height: 56,
      });
      labelSprite.position.set(0, -0.49, 0);
      labelSprite.scale.set(1.52, 0.27, 1);
      group.add(labelSprite);
      this._track(labelSprite.material.map);
      this._track(labelSprite.material);

      // Invisible generous raycast hit sphere
      const hitMat = this._track(
        new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
      );
      const hitMesh = new THREE.Mesh(sharedHitGeo, hitMat);
      hitMesh.userData.atlasNodeId = node.id;
      group.add(hitMesh);

      this.atlasRig.add(group);
      this.hitTargets.push(hitMesh);

      const item = {
        index: idx,
        node,
        isShipped,
        isActive,
        isFuture,
        group,
        mesh,
        mat,
        edgeMat,
        hitMesh,
        selHalo,
        selHaloMat,
        beaconTorus,
        beaconPulse,
        beaconPulseMat,
        ghostRing,
        ghostRingMat,
        labelSprite,
        baseOpacity: isFuture ? 0.14 : isActive ? 0.96 : 0.92,
        baseEdgeOpacity: isFuture ? 0.84 : isActive ? 0.94 : 0.72,
        baseEmissive: isActive ? 1.1 : isShipped ? 0.62 : 0.2,
        hoverBlend: 0,
        visibilityBlend: 1,
      };
      this.nodeItems.push(item);
      this.nodeById.set(node.id, item);
    });
  }

  _emitSnapshot() {
    if (typeof this.onStateSnapshot === 'function') {
      const snap = this.getHistorySnapshot();
      const label = snap.name ? `SiteAtlas · ${snap.name}` : 'Site Atlas';
      this.onStateSnapshot(snap, label);
    }
  }

  _syncHUD() {
    this.hud.render({
      activeFilter: this.activeFilter,
      selectedNode: getAtlasNodeById(this.selectedNodeId),
      focusedHyperedgeId: this.focusedHyperedgeId,
      filteredNodes: filterAtlasNodes(this.activeFilter),
    });
  }

  setFilter(filterId, { silent = false } = {}) {
    const next = normalizeAtlasFilter(filterId);
    this.activeFilter = next;

    // Clear selected node if it no longer matches the active filter
    if (this.selectedNodeId) {
      const cur = getAtlasNodeById(this.selectedNodeId);
      if (!nodeMatchesAtlasFilter(cur, this.activeFilter)) {
        this.selectedNodeId = null;
      }
    }

    // Update raycastable targets so filtered-out nodes cannot be accidentally clicked
    this.hitTargets = this.nodeItems
      .filter((item) => nodeMatchesAtlasFilter(item.node, this.activeFilter))
      .map((item) => item.hitMesh);

    this._syncHUD();
    if (!silent) {
      this._emitSnapshot();
    }
  }

  selectNode(nodeId, { focusCamera = true, silent = false } = {}) {
    if (!nodeId) {
      this.selectedNodeId = null;
      this._syncHUD();
      if (!silent) this._emitSnapshot();
      return;
    }

    const node = getAtlasNodeById(nodeId);
    if (!node) return;

    // Ensure the node is visible under the current filter
    if (!nodeMatchesAtlasFilter(node, this.activeFilter)) {
      this.activeFilter = 'all';
      this.hitTargets = this.nodeItems.map((item) => item.hitMesh);
    }

    this.selectedNodeId = node.id;
    this.focusedHyperedgeId = null;

    if (!silent) {
      const freq = NOTE_POOL[this.nodeById.get(node.id)?.index % NOTE_POOL.length || 0];
      audioEngine.playNote(freq, { fromGesture: true });
    }

    if (focusCamera && this.isSceneActive && typeof this.onCameraFocus === 'function') {
      const item = this.nodeById.get(node.id);
      if (item) {
        this.atlasRig.updateMatrixWorld(true);
        item.group.getWorldPosition(this._worldPos);
        const isNarrow = this.viewportWidth <= 860;
        const camPos = new THREE.Vector3(
          this._worldPos.x + (isNarrow ? 0 : 0.75),
          this._worldPos.y + 0.4,
          this._worldPos.z + (isNarrow ? 4.8 : 4.2)
        );
        this.onCameraFocus(camPos, this._worldPos.clone(), 0.75);
      }
    }

    this._syncHUD();
    if (!silent) {
      this._emitSnapshot();
    }
  }

  toggleHyperedgeFocus(heId) {
    this.focusedHyperedgeId = this.focusedHyperedgeId === heId ? null : heId;
    if (this.focusedHyperedgeId) {
      this.selectedNodeId = null;
    }
    this._syncHUD();
  }

  stepNode(delta = 1) {
    const visible = filterAtlasNodes(this.activeFilter);
    if (visible.length === 0) return;
    const curIdx = visible.findIndex((n) => n.id === this.selectedNodeId);
    const nextIdx =
      curIdx === -1
        ? delta >= 0
          ? 0
          : visible.length - 1
        : (curIdx + delta + visible.length) % visible.length;
    this.selectNode(visible[nextIdx].id, { focusCamera: true });
  }

  _handleTeleport(node) {
    if (!node || node.canonicalQuery === null || node.canonicalQuery === undefined) return;
    audioEngine.playNote(NOTE_FREQUENCIES.FORWARD, { fromGesture: true });
    this.onTeleportQuery?.(node.canonicalQuery);
  }

  getHistorySnapshot() {
    const selected = getAtlasNodeById(this.selectedNodeId);
    return {
      filter: this.activeFilter,
      nodeId: this.selectedNodeId,
      name: selected ? selected.shortLabel : this.activeFilter !== 'all' ? this.activeFilter.toUpperCase() : null,
    };
  }

  restoreHistorySnapshot(snap) {
    if (!snap) return;
    if (snap.filter) {
      this.setFilter(snap.filter, { silent: true });
    } else {
      this.setFilter('all', { silent: true });
    }
    if (snap.nodeId) {
      this.selectNode(snap.nodeId, { focusCamera: false, silent: true });
    } else {
      this.selectedNodeId = null;
      this._syncHUD();
    }
  }

  handleEscape() {
    if (this.selectedNodeId || this.focusedHyperedgeId) {
      this.selectedNodeId = null;
      this.focusedHyperedgeId = null;
      this._syncHUD();
      this._emitSnapshot();
      return true;
    }
    if (this.activeFilter !== 'all') {
      this.setFilter('all');
      return true;
    }
    return false;
  }

  onEnter() {
    this.isSceneActive = true;
    this.viewportWidth = window.innerWidth;
    this.viewportHeight = window.innerHeight;
    this.resize(this.viewportWidth, this.viewportHeight);

    this.hud.mount();
    this._syncHUD();
    window.addEventListener('pointermove', this._onPointerMove, { passive: true });
  }

  onExit() {
    this.isSceneActive = false;
    window.removeEventListener('pointermove', this._onPointerMove);
    this.hud.unmount();
    document.body.style.cursor = 'default';
  }

  resize(width, height) {
    this.viewportWidth = Math.max(width || window.innerWidth, 1);
    this.viewportHeight = Math.max(height || window.innerHeight, 1);
    const aspect = this.viewportWidth / this.viewportHeight;
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();

    const isNarrow = this.viewportWidth <= 860;
    if (isNarrow) {
      const horizFitZ = 4.55 / Math.max(aspect, 0.42);
      this.atlasRig.scale.setScalar(0.68);
      this.atlasRig.position.set(0, 0.72, 0);
      this.camera.position.set(0, 0.32, Math.max(10.0, horizFitZ));
      this.camera.lookAt(0, 0.32, 0);
    } else {
      // Shift rig cleanly into the left ~68% of the viewport so the right-hand HUD never overlaps Future nodes
      const wideScale = aspect < 1.45 ? 0.76 : 0.84;
      this.atlasRig.scale.setScalar(wideScale);
      this.atlasRig.position.set(aspect < 1.45 ? -1.85 : -1.68, 0.08, 0);
      this.camera.position.set(0, 0.35, 9.0);
      this.camera.lookAt(-0.1, 0.05, 0);
    }
  }

  onClick(raycaster) {
    if (!raycaster || !this.isSceneActive) return;
    const hits = raycaster.intersectObjects(this.hitTargets, false);
    if (hits.length > 0) {
      const nodeId = hits[0].object.userData?.atlasNodeId;
      if (nodeId) {
        this.selectNode(nodeId, { focusCamera: true });
        return;
      }
    }
    // Clicking empty space clears selection gently
    if (this.selectedNodeId || this.focusedHyperedgeId) {
      this.selectedNodeId = null;
      this.focusedHyperedgeId = null;
      this._syncHUD();
      this._emitSnapshot();
    }
  }

  update(elapsedTime, deltaTime, renderer, raycaster, isActive = true) {
    const dt = Number.isFinite(deltaTime) ? THREE.MathUtils.clamp(deltaTime, -0.1, 0.1) : 0.016;
    const absDt = Math.max(Math.abs(dt), 0.008);

    if (this.stars) {
      this.stars.rotation.y = elapsedTime * 0.012;
    }

    // Gentle parallax tilt when active (subtle so Spacetime Orbit/Fly stays smooth)
    if (isActive && !this.selectedNodeId) {
      const targetRotY = this._pointerNdc.x * 0.14;
      const targetRotX = -this._pointerNdc.y * 0.08;
      this.atlasRig.rotation.y += (targetRotY - this.atlasRig.rotation.y) * Math.min(1, absDt * 3.5);
      this.atlasRig.rotation.x += (targetRotX - this.atlasRig.rotation.x) * Math.min(1, absDt * 3.5);
    }

    // Hover raycast
    let nextHoverId = null;
    if (isActive && raycaster) {
      const hits = raycaster.intersectObjects(this.hitTargets, false);
      if (hits.length > 0) {
        nextHoverId = hits[0].object.userData?.atlasNodeId || null;
      }
    }
    if (nextHoverId && nextHoverId !== this.hoveredNodeId) {
      const idx = this.nodeById.get(nextHoverId)?.index || 0;
      audioEngine.playNote(NOTE_POOL[idx % NOTE_POOL.length]);
    }
    this.hoveredNodeId = nextHoverId;
    if (isActive && raycaster) {
      document.body.style.cursor = nextHoverId ? 'pointer' : 'default';
    }

    const activeFocusNodeId = this.hoveredNodeId || this.selectedNodeId;
    const activeNodeHyperedges = activeFocusNodeId
      ? new Set(getAtlasHyperedgesForNode(activeFocusNodeId).map((he) => he.id))
      : null;

    const emissiveScale = getAestheticEmissiveScale();
    const isLightTheme =
      typeof document !== 'undefined' &&
      (document.documentElement?.dataset?.aesthetic === 'atelier-light' ||
        document.documentElement?.dataset?.aesthetic === 'risograph');

    // Update semantic hyperedge envelopes
    for (const he of this.hyperedgeItems) {
      const hasVisibleMember = he.members.some((mId) =>
        nodeMatchesAtlasFilter(getAtlasNodeById(mId), this.activeFilter)
      );
      const isFocusedHe =
        this.focusedHyperedgeId === he.id ||
        Boolean(activeNodeHyperedges && activeNodeHyperedges.has(he.id));
      const hasAnyFocus = Boolean(this.focusedHyperedgeId || activeFocusNodeId);

      const targetEnergy = !hasVisibleMember ? -1 : isFocusedHe ? 1 : hasAnyFocus ? -0.55 : 0;
      he.energy += (targetEnergy - he.energy) * Math.min(1, absDt * 7);

      const breath = 1 + Math.sin(elapsedTime * 1.1 + he.baseRadii[0]) * 0.015;
      const scaleBoost = breath + Math.max(0, he.energy) * 0.035;
      he.shell.scale.set(
        he.baseRadii[0] * scaleBoost,
        he.baseRadii[1] * scaleBoost,
        he.baseRadii[2] * scaleBoost
      );
      he.rim.scale.set(
        he.baseRadii[0] * scaleBoost * 1.008,
        he.baseRadii[1] * scaleBoost * 1.008,
        he.baseRadii[2] * scaleBoost * 1.008
      );

      if (!hasVisibleMember) {
        he.shellMat.opacity = 0.012;
        he.rimMat.opacity = 0.05;
      } else {
        const lightBoost = isLightTheme ? 1.4 : 1.0;
        const shellOp =
          he.energy >= 0
            ? (he.baseShellOpacity + he.energy * 0.1) * lightBoost
            : he.baseShellOpacity * (1 + he.energy * 0.65) * lightBoost;
        const rimOp =
          he.energy >= 0
            ? Math.min(0.86, (he.baseRimOpacity + he.energy * 0.44) * lightBoost)
            : Math.max(0.08, he.baseRimOpacity * (1 + he.energy * 0.72));
        he.shellMat.opacity = THREE.MathUtils.clamp(shellOp, 0.01, 0.34);
        he.rimMat.opacity = THREE.MathUtils.clamp(rimOp, 0.05, 0.9);
        he.shellMat.emissiveIntensity = (0.16 + Math.max(0, he.energy) * 0.34) * emissiveScale;
      }
    }

    // Update Atlas nodes (solid shipped, pulsing active beacons, translucent wireframe future ghosts)
    for (const item of this.nodeItems) {
      const matchesFilter = nodeMatchesAtlasFilter(item.node, this.activeFilter);
      const isSelected = item.node.id === this.selectedNodeId;
      const isHovered = item.node.id === this.hoveredNodeId;
      const inFocusedHyperedge = this.focusedHyperedgeId
        ? this.hyperedgeItems
            .find((h) => h.id === this.focusedHyperedgeId)
            ?.members.includes(item.node.id)
        : true;

      const targetVis = matchesFilter ? (inFocusedHyperedge ? 1 : 0.32) : 0.08;
      item.visibilityBlend += (targetVis - item.visibilityBlend) * Math.min(1, absDt * 9);
      item.hoverBlend += ((isHovered || isSelected ? 1 : 0) - item.hoverBlend) * Math.min(1, absDt * 10);

      const spinSpeed = item.isActive ? 0.72 : item.isFuture ? 0.24 : 0.42;
      item.mesh.rotation.y = elapsedTime * spinSpeed + item.index * 0.55;
      item.mesh.rotation.x = elapsedTime * (spinSpeed * 0.48) + item.index * 0.25;

      const bobY = Math.sin(elapsedTime * (item.isActive ? 2.1 : 1.15) + item.index * 0.9) * 0.045;
      item.group.position.y = item.node.position[1] + bobY;

      const beaconPulseWave = item.isActive ? Math.sin(elapsedTime * 3.2 + item.index) * 0.08 : 0;
      const scale =
        (0.55 + item.visibilityBlend * 0.45) *
        (1 + item.hoverBlend * 0.24 + (isSelected ? 0.14 : 0) + beaconPulseWave);
      item.mesh.scale.setScalar(scale);

      const opacityMult = isLightTheme ? 1.32 : 1.0;
      item.mat.opacity = THREE.MathUtils.clamp(
        item.baseOpacity * item.visibilityBlend * (item.isFuture ? opacityMult : 1),
        0.02,
        0.98
      );
      item.edgeMat.opacity = THREE.MathUtils.clamp(
        item.baseEdgeOpacity * item.visibilityBlend + item.hoverBlend * 0.22,
        0.05,
        1.0
      );
      item.mat.emissiveIntensity =
        (item.baseEmissive + item.hoverBlend * 0.75 + (item.isActive ? Math.max(0, beaconPulseWave) * 3.2 : 0)) *
        item.visibilityBlend *
        emissiveScale;

      if (item.labelSprite?.material) {
        item.labelSprite.material.opacity = THREE.MathUtils.clamp(
          (item.visibilityBlend > 0.25 ? 0.92 : 0.1) * (isHovered || isSelected ? 1.0 : 0.86),
          0.06,
          1.0
        );
      }

      // Active sprint beacon radar animation
      if (item.beaconTorus && item.beaconPulse && item.beaconPulseMat) {
        item.beaconTorus.rotation.z = elapsedTime * 1.15 + item.index;
        item.beaconTorus.scale.setScalar(0.85 + item.visibilityBlend * 0.25);
        item.beaconTorus.material.opacity = 0.7 * item.visibilityBlend;

        const cycle = ((elapsedTime * 0.75 + item.index * 0.37) % 1 + 1) % 1;
        const pulseScale = 1.0 + cycle * 1.25;
        item.beaconPulse.scale.setScalar(pulseScale * (0.6 + item.visibilityBlend * 0.4));
        item.beaconPulseMat.opacity = (1 - cycle) * 0.78 * item.visibilityBlend;
        item.beaconPulse.lookAt(this.camera.position);
      }

      if (item.ghostRing && item.ghostRingMat) {
        item.ghostRing.rotation.z = -elapsedTime * 0.35 + item.index;
        item.ghostRingMat.opacity = 0.36 * item.visibilityBlend * (isLightTheme ? 1.5 : 1);
      }

      // Selection / hover halo
      item.selHaloMat.opacity = (isSelected ? 0.85 : item.hoverBlend * 0.55) * item.visibilityBlend;
      item.selHalo.scale.setScalar(1.0 + item.hoverBlend * 0.18);
      item.selHalo.lookAt(this.camera.position);
    }

    if (!isActive) {
      renderer.render(this.scene, this.camera);
    }
  }

  dispose() {
    this.onExit();
    this.hud.dispose();
    for (const res of this.disposables) {
      res?.dispose?.();
    }
    this.disposables = [];
  }
}
