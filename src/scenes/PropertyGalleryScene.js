/**
 * PropertyGalleryScene — 3D Grid Visualization for Every Hypergraph Property & (D/O/S) Class
 *
 * Displays all n = 0, 1, 2, 3 hypergraphs satisfying any selected property (or any of
 * the 8 fundamental (D/O/S) relation-cube classes) arranged on a crisp 3D Cartesian
 * lattice with live rotating 3D Euler models, hover inspection, 1-click entry into
 * HypergraphScene, and non-intrusive toggleable 3D Relation Overlays:
 *  - ±1 / ±2 Vertex Deletion Hasse Kinship Arcs (with directional pulse beads)
 *  - Exact 2-ary Directed Pairwise Relation Profile Bundles (MST ribbons + pedestal rings)
 *  - Exact 3-ary Higher-Order Nerve Complex N(H) Bundles (Helly 3-Core vs Non-Helly 3-Cycle)
 *  - Dual-Pair Symmetry Arcs (H ↔ H*) & Self-Dual Crowns
 *  - Pin-and-Diff Reference Bridge with live 3D differing-vertex pulsing
 */

import * as THREE from 'three';
import {
  computeGrid3DLayout,
  getPropertyGalleryById,
} from '../math/propertyGalleries.js';
import { HYPERGRAPH_CATALOG } from '../math/hypergraphs.js';
import {
  buildGalleryRelationGraph,
  compareHypergraphs,
} from '../math/hypergraphRelations.js';
import { filterHypergraphsByQuery } from '../math/hypergraphQuery.js';
import { getN4SliceGallery } from '../math/hypergraphSlices4.js';
import {
  copyTextToClipboard,
  downloadTextFile,
  exportToJSON,
} from '../math/hypergraphExport.js';
import { achievements } from '../services/achievements.js';
import { buildHypergraphModel } from './components/HypergraphMeshBuilder.js';
import { PropertyGalleryHUD } from '../ui/PropertyGalleryHUD.js';
import { audioEngine, NOTE_FREQUENCIES } from '../services/audioEngine.js';

const COLOR_PARENT_GOLD = new THREE.Color(0xfbbf24);
const COLOR_CHILD_CYAN = new THREE.Color(0x22d3ee);
const COLOR_KINSHIP_IDLE = new THREE.Color(0x67e8f9);
const COLOR_KINSHIP2_IDLE = new THREE.Color(0x94a3b8);
const COLOR_DUAL_ARC = new THREE.Color(0xc084fc);
const COLOR_SELF_DUAL = new THREE.Color(0xfbbf24);
const COLOR_PIN_EMERALD = new THREE.Color(0x34d399);
const COLOR_DIFF_BRIDGE = new THREE.Color(0x6ee7b7);

const SHARED_BEAD_GEO = new THREE.SphereGeometry(0.062, 12, 10);
const SHARED_PIN_GEM_GEO = new THREE.OctahedronGeometry(0.11, 0);

/**
 * Computes a clean 3D Minimum Spanning Tree over a set of cell indices
 * so equivalence bundles connect nearest spatial neighbors without visual clutter.
 */
function buildSpatialMST(indices, positions) {
  if (!indices || indices.length < 2) return [];
  const inTree = new Set([indices[0]]);
  const remaining = new Set(indices.slice(1));
  const edges = [];

  while (remaining.size > 0) {
    let bestA = -1;
    let bestB = -1;
    let bestDistSq = Infinity;
    for (const a of inTree) {
      const pA = positions[a];
      for (const b of remaining) {
        const pB = positions[b];
        const dx = pA[0] - pB[0];
        const dy = pA[1] - pB[1];
        const dz = pA[2] - pB[2];
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 < bestDistSq) {
          bestDistSq = d2;
          bestA = a;
          bestB = b;
        }
      }
    }
    if (bestB === -1) break;
    inTree.add(bestB);
    remaining.delete(bestB);
    edges.push([bestA, bestB]);
  }
  return edges;
}

/**
 * Creates a smooth arched quadratic Bézier curve between two 3D grid cell centers,
 * bowed gently into open lattice channels so arcs never slice straight through models.
 */
function createArchedCurve(pA, pB, { archSign = 1, liftScale = 0.28, lateralJitter = 0 } = {}) {
  const start = new THREE.Vector3(pA[0], pA[1], pA[2]);
  const end = new THREE.Vector3(pB[0], pB[1], pB[2]);
  const mid = start.clone().add(end).multiplyScalar(0.5);
  const delta = end.clone().sub(start);
  const dist = Math.max(delta.length(), 0.5);

  const up = new THREE.Vector3(0, 1, 0);
  const dir = delta.clone().normalize();
  let side = new THREE.Vector3().crossVectors(dir, up);
  if (side.lengthSq() < 0.01) {
    side.set(1, 0, 0);
  } else {
    side.normalize();
  }

  const lift = Math.min(1.65, dist * liftScale);
  mid.y += lift * archSign;
  mid.addScaledVector(side, lateralJitter * Math.min(0.65, dist * 0.16));

  return new THREE.QuadraticBezierCurve3(start, mid, end);
}

export class PropertyGalleryScene {
  constructor(width, height) {
    this.sceneName = 'PropertyGallery';
    this.parentScene = null;
    this.hypergraphScene = null;
    this.relationCubeScene = null;
    this.onNavigate = null;
    this.onStateSnapshot = null;

    this.viewportWidth = Math.max(width || window.innerWidth, 1);
    this.viewportHeight = Math.max(height || window.innerHeight, 1);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x060913);

    this.camera = new THREE.PerspectiveCamera(
      62,
      this.viewportWidth / this.viewportHeight,
      0.1,
      140
    );
    this.camera.position.set(0, 0.8, 8.8);

    this.scene.add(new THREE.AmbientLight(0xdbeafe, 0.8));
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.5);
    keyLight.position.set(6, 8, 9);
    this.scene.add(keyLight);
    const accentLight = new THREE.PointLight(0x00b4ff, 1.25, 36);
    accentLight.position.set(-6, 3, 6);
    this.scene.add(accentLight);

    this.stageRig = new THREE.Group();
    this.scene.add(this.stageRig);

    this.gridGroup = new THREE.Group();
    this.stageRig.add(this.gridGroup);

    // Non-intrusive 3D relation overlay layer anchored directly to the untouched grid
    this.overlayGroup = new THREE.Group();
    this.gridGroup.add(this.overlayGroup);

    this.currentGallery = getPropertyGalleryById('cube-010');
    this.activeQuery = '';
    this.queryError = null;
    this.activeSlice4Id = null;
    this.gridDims = [0, 0, 0];
    this.cellPositions = [];
    this.cells = [];
    this.hitTargets = [];
    this._latticeLines = null;

    // Relation Overlay & Pin-and-Diff state
    this.relationGraph = null;
    this.overlayMode = 'kinship'; // 'off' | 'kinship' | 'binary' | 'tertiary' | 'duals'
    this.showTwoStep = false;
    this.overlayScope = 'all'; // 'all' | 'focused'
    this.focusedGroupKey = null;

    this._hoveredIndex = -1;
    this._pinnedIndex = -1;
    this._activeDiff = null;

    // Active overlay GPU resources
    this._kinshipArcs = [];
    this._bundleArcs = [];
    this._dualArcs = [];
    this._pulseBeads = [];
    this._overlayDisposables = [];

    // Direct Pin-and-Diff Comparison Bridge (A ↔ B)
    this._diffBridgeLine = null;
    this._diffBridgeMat = null;
    this._diffBridgeCurve = null;
    this._diffBridgeBead = null;

    this.isSceneActive = false;

    this._onKeyDown = (event) => this._handleKeyDown(event);

    this._buildAmbientStars();

    this.hud = new PropertyGalleryHUD({
      onSelectGallery: (id) => {
        this.setGallery(id);
        this.onStateSnapshot?.(
          this.getHistorySnapshot(),
          `Property · ${this.currentGallery.shortLabel}`
        );
      },
      onSelectSlice4: (sliceId) => {
        this.setN4Slice(sliceId);
        this.onStateSnapshot?.(
          this.getHistorySnapshot(),
          `n=4 · ${this.currentGallery.shortLabel}`
        );
      },
      onRunBooleanQuery: (expr) => {
        this.setBooleanQuery(expr);
      },
      onClearBooleanQuery: () => {
        this.activeQuery = '';
        this.queryError = null;
        this.setGallery('all-catalog');
        this.onStateSnapshot?.(
          this.getHistorySnapshot(),
          `Property · ${this.currentGallery.shortLabel}`
        );
      },
      onExportGalleryJSON: async () => {
        const json = exportToJSON(this.currentGallery?.members || [], {
          includeInvariants: true,
          query: this.activeQuery || this.currentGallery?.id,
        });
        await copyTextToClipboard(json);
        downloadTextFile(
          `${this.currentGallery?.id || 'query-results'}.json`,
          json,
          'application/json'
        );
        achievements.recordResearchExport?.();
      },
      onSelectHypergraph: (hg) => this._openHypergraph(hg),
      onOpenRelationCube: () => {
        if (this.relationCubeScene && this.onNavigate) {
          this.onNavigate(this.relationCubeScene);
        }
      },
      onBackEncyclopedia: () => {
        if (this.hypergraphScene && this.onNavigate) {
          this.onNavigate(this.hypergraphScene);
        }
      },
      onSetOverlayMode: (mode) => this.setOverlayMode(mode),
      onToggleTwoStep: () => this.toggleTwoStep(),
      onSetOverlayScope: (scope) => this.setOverlayScope(scope),
      onHoverGroupKey: (key) => {
        this.focusedGroupKey = key || null;
      },
      onPinIndex: (idx) => this.togglePinCell(idx),
      onClearPin: () => this.clearPin(),
    });

    this._rebuildGrid();
  }

  _buildAmbientStars() {
    const count = 130;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      pos[i * 3] = (Math.random() - 0.5) * 28;
      pos[i * 3 + 1] = (Math.random() - 0.5) * 20;
      pos[i * 3 + 2] = -6 - Math.random() * 14;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.stars = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        color: 0x64748b,
        size: 0.045,
        transparent: true,
        opacity: 0.45,
        depthWrite: false,
      })
    );
    this.scene.add(this.stars);
  }

  _clearOverlays() {
    while (this.overlayGroup.children.length > 0) {
      this.overlayGroup.remove(this.overlayGroup.children[0]);
    }
    for (const d of this._overlayDisposables) {
      d?.dispose?.();
    }
    this._overlayDisposables = [];
    this._kinshipArcs = [];
    this._bundleArcs = [];
    this._dualArcs = [];
    this._pulseBeads = [];

    if (this._diffBridgeLine) {
      this._diffBridgeLine.geometry?.dispose?.();
      this._diffBridgeMat?.dispose?.();
      this._diffBridgeLine = null;
      this._diffBridgeMat = null;
      this._diffBridgeCurve = null;
    }
    if (this._diffBridgeBead) {
      this._diffBridgeBead.material?.dispose?.();
      this._diffBridgeBead = null;
    }
  }

  _clearGrid() {
    this._clearOverlays();
    while (this.cells.length > 0) {
      const c = this.cells.pop();
      this.gridGroup.remove(c.holder);
      c.model.dispose();
      c.frameGeo.dispose();
      c.frameMat.dispose();
      c.hitGeo.dispose();
      c.hitMat.dispose();
      c.badgeRingGeo.dispose();
      c.badgeRingMat.dispose();
      c.crownGeo.dispose();
      c.crownMat.dispose();
      c.pinGemMat.dispose();
      c.pinRingGeo.dispose();
      c.pinRingMat.dispose();
    }
    if (this._latticeLines) {
      this.gridGroup.remove(this._latticeLines);
      this._latticeLines.geometry?.dispose?.();
      this._latticeLines.material?.dispose?.();
      this._latticeLines = null;
    }
    this.hitTargets = [];
    this.cellPositions = [];
    this._hoveredIndex = -1;
    this._pinnedIndex = -1;
    this._activeDiff = null;
    this.focusedGroupKey = null;
  }

  _rebuildGrid() {
    this._clearGrid();
    const members = this.currentGallery?.members || [];
    const count = members.length;
    const spacing = count > 18 ? 2.25 : count > 8 ? 2.45 : 2.75;
    const modelScale = count > 18 ? 0.34 : count > 8 ? 0.38 : 0.44;
    const cellBoxSize = count > 18 ? 1.55 : 1.75;

    const layout = computeGrid3DLayout(count, {
      spacingX: spacing,
      spacingY: spacing * 0.92,
      spacingZ: spacing,
    });
    this.gridDims = layout.dims;
    this.cellPositions = layout.positions;
    this.relationGraph = buildGalleryRelationGraph(members);

    // Keep dense 34-cell grids extra airy by defaulting scope to focused when count > 16
    this.overlayScope = count > 16 ? 'focused' : 'all';

    const accentColor = new THREE.Color(this.currentGallery.accent || '#38bdf8');

    // Subtle 3D Cartesian lattice lines connecting grid neighbors
    if (count > 1) {
      const [cols, rows] = layout.dims;
      const linePts = [];
      for (let i = 0; i < count; i += 1) {
        const rem = i % (cols * rows);
        const row = Math.floor(rem / cols);
        const col = rem % cols;
        const pA = layout.positions[i];
        const vA = new THREE.Vector3(pA[0], pA[1], pA[2]);

        const connect = (j) => {
          if (j >= count) return;
          const pB = layout.positions[j];
          linePts.push(vA, new THREE.Vector3(pB[0], pB[1], pB[2]));
        };
        if (col + 1 < cols) connect(i + 1);
        if (row + 1 < rows) connect(i + cols);
        connect(i + cols * rows);
      }
      if (linePts.length > 0) {
        this._latticeLines = new THREE.LineSegments(
          new THREE.BufferGeometry().setFromPoints(linePts),
          new THREE.LineBasicMaterial({
            color: accentColor.clone(),
            transparent: true,
            opacity: 0.2,
          })
        );
        this._latticeLines.raycast = () => {};
        this.gridGroup.add(this._latticeLines);
      }
    }

    // Build live 3D Euler model cell at every untouched (x, y, z) lattice point
    members.forEach((hg, idx) => {
      const p = layout.positions[idx];
      const holder = new THREE.Group();
      holder.position.set(p[0], p[1], p[2]);

      const model = buildHypergraphModel(hg, {
        layoutMode: 'auto',
        scale: modelScale,
        interactive: false,
      });
      holder.add(model.group);

      const frameGeo = new THREE.EdgesGeometry(
        new THREE.BoxGeometry(cellBoxSize, cellBoxSize, cellBoxSize)
      );
      const frameMat = new THREE.LineBasicMaterial({
        color: accentColor.clone(),
        transparent: true,
        opacity: 0.24,
        toneMapped: false,
      });
      const frame = new THREE.LineSegments(frameGeo, frameMat);
      frame.raycast = () => {};
      holder.add(frame);

      // Subtle semantic base halo ring (lights up in 2-ary / 3-ary / Duals overlay modes)
      const badgeRingGeo = new THREE.RingGeometry(
        cellBoxSize * 0.41,
        cellBoxSize * 0.47,
        36
      );
      const badgeRingMat = new THREE.MeshBasicMaterial({
        color: accentColor.clone(),
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        toneMapped: false,
      });
      const badgeRing = new THREE.Mesh(badgeRingGeo, badgeRingMat);
      badgeRing.rotation.x = -Math.PI / 2;
      badgeRing.position.y = -cellBoxSize * 0.51;
      badgeRing.visible = false;
      badgeRing.raycast = () => {};
      badgeRing.userData.isAestheticDecor = true;
      holder.add(badgeRing);

      // Self-Dual golden equatorial crown ring (shown in Duals mode on fixed points H ≅ H*)
      const crownGeo = new THREE.TorusGeometry(cellBoxSize * 0.55, 0.018, 10, 44);
      const crownMat = new THREE.MeshBasicMaterial({
        color: COLOR_SELF_DUAL.clone(),
        transparent: true,
        opacity: 0,
        toneMapped: false,
      });
      const crown = new THREE.Mesh(crownGeo, crownMat);
      crown.rotation.x = Math.PI * 0.42;
      crown.visible = false;
      crown.raycast = () => {};
      crown.userData.isAestheticDecor = true;
      holder.add(crown);

      // Pin Reference (A) emerald diamond beacon & halo ring
      const pinGemMat = new THREE.MeshBasicMaterial({
        color: COLOR_PIN_EMERALD.clone(),
        transparent: true,
        opacity: 0.95,
        toneMapped: false,
      });
      const pinGem = new THREE.Mesh(SHARED_PIN_GEM_GEO, pinGemMat);
      pinGem.position.set(0, cellBoxSize * 0.62, 0);
      pinGem.visible = false;
      pinGem.raycast = () => {};
      pinGem.userData.isAestheticDecor = true;
      holder.add(pinGem);

      const pinRingGeo = new THREE.RingGeometry(
        cellBoxSize * 0.49,
        cellBoxSize * 0.56,
        4
      );
      const pinRingMat = new THREE.MeshBasicMaterial({
        color: COLOR_PIN_EMERALD.clone(),
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
        toneMapped: false,
      });
      const pinRing = new THREE.Mesh(pinRingGeo, pinRingMat);
      pinRing.rotation.x = -Math.PI / 2;
      pinRing.rotation.z = Math.PI / 4;
      pinRing.position.y = -cellBoxSize * 0.52;
      pinRing.visible = false;
      pinRing.raycast = () => {};
      pinRing.userData.isAestheticDecor = true;
      holder.add(pinRing);

      const hitGeo = new THREE.BoxGeometry(cellBoxSize, cellBoxSize, cellBoxSize);
      const hitMat = new THREE.MeshBasicMaterial({
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const hit = new THREE.Mesh(hitGeo, hitMat);
      hit.userData.cellIndex = idx;
      holder.add(hit);
      this.hitTargets.push(hit);

      this.gridGroup.add(holder);
      this.cells.push({
        index: idx,
        hg,
        holder,
        model,
        frameGeo,
        frameMat,
        baseFrameColor: accentColor.clone(),
        hitGeo,
        hitMat,
        badgeRing,
        badgeRingGeo,
        badgeRingMat,
        crown,
        crownGeo,
        crownMat,
        pinGem,
        pinGemMat,
        pinRing,
        pinRingGeo,
        pinRingMat,
        hoverBlend: 0,
        meta: this.relationGraph.cellMeta[idx],
      });
    });

    this._rebuildOverlayGeometry();
    this._syncHUD();

    if (this.isSceneActive) {
      this._updateCameraFraming();
    }
  }

  _trackOverlay(res) {
    if (res && typeof res.dispose === 'function') {
      this._overlayDisposables.push(res);
    }
    return res;
  }

  _rebuildOverlayGeometry() {
    this._clearOverlays();
    if (!this.relationGraph || this.cells.length === 0) return;

    const mode = this.overlayMode;
    const positions = this.cellPositions;

    // 1. ±1 / ±2 Vertex Kinship Hasse Arcs
    if (mode === 'kinship') {
      const edges = this.showTwoStep
        ? [...this.relationGraph.kinship1, ...this.relationGraph.kinship2]
        : this.relationGraph.kinship1;

      edges.forEach((edge, idx) => {
        const pChild = positions[edge.childIdx];
        const pParent = positions[edge.parentIdx];
        if (!pChild || !pParent) return;

        const isStep2 = edge.step === 2;
        const laneSign = idx % 2 === 0 ? 1 : -1;
        const jitter = ((idx % 5) - 2) * 0.25;
        const curve = createArchedCurve(pChild, pParent, {
          archSign: isStep2 ? -laneSign : laneSign,
          liftScale: isStep2 ? 0.34 : 0.24,
          lateralJitter: jitter,
        });
        const pts = curve.getPoints(24);
        const geo = this._trackOverlay(new THREE.BufferGeometry().setFromPoints(pts));
        const mat = this._trackOverlay(
          new THREE.LineBasicMaterial({
            color: isStep2 ? COLOR_KINSHIP2_IDLE.clone() : COLOR_KINSHIP_IDLE.clone(),
            transparent: true,
            opacity: isStep2 ? 0.14 : 0.28,
            toneMapped: false,
          })
        );
        const line = new THREE.Line(geo, mat);
        line.raycast = () => {};
        line.userData.isAestheticDecor = true;
        this.overlayGroup.add(line);

        // Create a lightweight directional energy bead for focused animation
        const beadMat = this._trackOverlay(
          new THREE.MeshBasicMaterial({
            color: COLOR_PARENT_GOLD.clone(),
            transparent: true,
            opacity: 0.92,
            toneMapped: false,
          })
        );
        const bead = new THREE.Mesh(SHARED_BEAD_GEO, beadMat);
        bead.visible = false;
        bead.raycast = () => {};
        bead.userData.isAestheticDecor = true;
        this.overlayGroup.add(bead);

        this._kinshipArcs.push({
          edge,
          curve,
          line,
          mat,
          bead,
          beadMat,
          phase: (idx * 0.23) % 1,
        });
      });
    }

    // 2. Exact 2-ary Directed Pairwise Profile OR 3-ary Nerve Bundles
    if (mode === 'binary' || mode === 'tertiary') {
      const groups =
        mode === 'binary'
          ? this.relationGraph.binaryGroups
          : this.relationGraph.tertiaryGroups;

      groups.forEach((grp, gIdx) => {
        if (grp.memberIndices.length < 2) return;
        const mstEdges = buildSpatialMST(grp.memberIndices, positions);
        const baseColor = new THREE.Color(grp.colorHex);

        mstEdges.forEach(([aIdx, bIdx], eIdx) => {
          const curve = createArchedCurve(positions[aIdx], positions[bIdx], {
            archSign: (gIdx + eIdx) % 2 === 0 ? 1 : -1,
            liftScale: 0.24,
            lateralJitter: ((gIdx % 3) - 1) * 0.35,
          });
          const pts = curve.getPoints(24);
          const geo = this._trackOverlay(new THREE.BufferGeometry().setFromPoints(pts));
          const mat = this._trackOverlay(
            new THREE.LineBasicMaterial({
              color: baseColor.clone(),
              transparent: true,
              opacity: 0.42,
              toneMapped: false,
            })
          );
          const line = new THREE.Line(geo, mat);
          line.raycast = () => {};
          line.userData.isAestheticDecor = true;
          this.overlayGroup.add(line);

          this._bundleArcs.push({
            groupKey: grp.key,
            aIdx,
            bIdx,
            baseColor,
            line,
            mat,
          });
        });
      });
    }

    // 3. Transpose Dual Pairs (H ↔ H*) & Self-Dual Crowns
    if (mode === 'duals') {
      this.relationGraph.dualPairs.forEach((pair, pIdx) => {
        const curve = createArchedCurve(positions[pair.aIdx], positions[pair.bIdx], {
          archSign: pIdx % 2 === 0 ? 1 : -1,
          liftScale: 0.34,
          lateralJitter: 0.2,
        });
        const pts = curve.getPoints(28);
        const geo = this._trackOverlay(new THREE.BufferGeometry().setFromPoints(pts));
        const mat = this._trackOverlay(
          new THREE.LineBasicMaterial({
            color: COLOR_DUAL_ARC.clone(),
            transparent: true,
            opacity: 0.78,
            toneMapped: false,
          })
        );
        const line = new THREE.Line(geo, mat);
        line.raycast = () => {};
        line.userData.isAestheticDecor = true;
        this.overlayGroup.add(line);

        const beadA = new THREE.Mesh(
          SHARED_BEAD_GEO,
          this._trackOverlay(
            new THREE.MeshBasicMaterial({
              color: COLOR_DUAL_ARC.clone(),
              transparent: true,
              opacity: 0.95,
              toneMapped: false,
            })
          )
        );
        const beadB = new THREE.Mesh(
          SHARED_BEAD_GEO,
          this._trackOverlay(
            new THREE.MeshBasicMaterial({
              color: COLOR_SELF_DUAL.clone(),
              transparent: true,
              opacity: 0.95,
              toneMapped: false,
            })
          )
        );
        beadA.raycast = () => {};
        beadB.raycast = () => {};
        beadA.userData.isAestheticDecor = true;
        beadB.userData.isAestheticDecor = true;
        this.overlayGroup.add(beadA, beadB);

        this._dualArcs.push({
          aIdx: pair.aIdx,
          bIdx: pair.bIdx,
          curve,
          line,
          mat,
          beadA,
          beadB,
          phase: (pIdx * 0.37) % 1,
        });
      });
    }

    // 4. Direct Pin-and-Diff Comparison Bridge (always rebuilt if a pin & hover exist)
    this._rebuildDiffBridge();
  }

  _rebuildDiffBridge() {
    if (this._diffBridgeLine) {
      this.overlayGroup.remove(this._diffBridgeLine);
      this._diffBridgeLine.geometry?.dispose?.();
      this._diffBridgeMat?.dispose?.();
      this._diffBridgeLine = null;
      this._diffBridgeMat = null;
      this._diffBridgeCurve = null;
    }
    if (this._diffBridgeBead) {
      this.overlayGroup.remove(this._diffBridgeBead);
      this._diffBridgeBead.material?.dispose?.();
      this._diffBridgeBead = null;
    }

    if (
      this._pinnedIndex < 0 ||
      this._hoveredIndex < 0 ||
      this._pinnedIndex === this._hoveredIndex
    ) {
      return;
    }

    const pA = this.cellPositions[this._pinnedIndex];
    const pB = this.cellPositions[this._hoveredIndex];
    if (!pA || !pB) return;

    const curve = createArchedCurve(pA, pB, {
      archSign: 1,
      liftScale: 0.32,
      lateralJitter: 0.12,
    });
    const pts = curve.getPoints(32);
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineBasicMaterial({
      color: COLOR_DIFF_BRIDGE.clone(),
      transparent: true,
      opacity: 0.95,
      toneMapped: false,
    });
    const line = new THREE.Line(geo, mat);
    line.raycast = () => {};
    line.userData.isAestheticDecor = true;
    this.overlayGroup.add(line);

    const beadMat = new THREE.MeshBasicMaterial({
      color: COLOR_PIN_EMERALD.clone(),
      transparent: true,
      opacity: 1,
      toneMapped: false,
    });
    const bead = new THREE.Mesh(SHARED_BEAD_GEO, beadMat);
    bead.scale.setScalar(1.35);
    bead.raycast = () => {};
    bead.userData.isAestheticDecor = true;
    this.overlayGroup.add(bead);

    this._diffBridgeCurve = curve;
    this._diffBridgeLine = line;
    this._diffBridgeMat = mat;
    this._diffBridgeBead = bead;
  }

  _recomputeDiff() {
    if (this._pinnedIndex >= 0 && this.cells[this._pinnedIndex]) {
      const pinnedHg = this.cells[this._pinnedIndex].hg;
      const targetHg =
        this._hoveredIndex >= 0 && this.cells[this._hoveredIndex]
          ? this.cells[this._hoveredIndex].hg
          : pinnedHg;
      this._activeDiff = compareHypergraphs(pinnedHg, targetHg);
    } else {
      this._activeDiff = null;
    }
    this._rebuildDiffBridge();
  }

  _syncHUD() {
    this.hud.setGallery(this.currentGallery, this.gridDims, {
      relationGraph: this.relationGraph,
      overlayMode: this.overlayMode,
      showTwoStep: this.showTwoStep,
      overlayScope: this.overlayScope,
      pinnedIndex: this._pinnedIndex,
      pinnedHg: this._pinnedIndex >= 0 ? this.cells[this._pinnedIndex]?.hg : null,
      hoveredIndex: this._hoveredIndex,
      hoveredHg: this._hoveredIndex >= 0 ? this.cells[this._hoveredIndex]?.hg : null,
      diff: this._activeDiff,
      activeQuery: this.activeQuery,
      queryError: this.queryError,
    });
  }

  setOverlayMode(mode) {
    if (this.overlayMode === mode) return;
    this.overlayMode = mode;
    this.focusedGroupKey = null;
    this._rebuildOverlayGeometry();
    this._syncHUD();
    if (this.isSceneActive) {
      this.onStateSnapshot?.(
        this.getHistorySnapshot(),
        `Property · ${this.currentGallery.shortLabel}`
      );
    }
  }

  toggleTwoStep() {
    this.showTwoStep = !this.showTwoStep;
    if (this.overlayMode === 'kinship') {
      this._rebuildOverlayGeometry();
    }
    this._syncHUD();
  }

  setOverlayScope(scope) {
    if (this.overlayScope === scope) return;
    this.overlayScope = scope;
    this._syncHUD();
  }

  togglePinCell(index) {
    if (index === undefined || index < 0 || index >= this.cells.length) return;
    if (this._pinnedIndex === index) {
      this._pinnedIndex = -1;
    } else {
      this._pinnedIndex = index;
      audioEngine.unlock();
      audioEngine.playNote(587.33, { fromGesture: true }); // D5 crystalline pin chime
    }
    this._recomputeDiff();
    this._syncHUD();
  }

  clearPin() {
    if (this._pinnedIndex === -1) return;
    this._pinnedIndex = -1;
    this._recomputeDiff();
    this._syncHUD();
  }

  _handleKeyDown(event) {
    if (!this.isSceneActive) return;
    const tag = event.target?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    if (event.key.toLowerCase() === 'p' && !event.ctrlKey && !event.metaKey && !event.altKey) {
      if (this._hoveredIndex >= 0) {
        event.preventDefault();
        this.togglePinCell(this._hoveredIndex);
      } else if (this._pinnedIndex >= 0) {
        event.preventDefault();
        this.clearPin();
      }
    }
  }

  setGallery(galleryId) {
    this.activeQuery = '';
    this.queryError = null;
    this.activeSlice4Id = null;
    this.currentGallery = getPropertyGalleryById(galleryId);
    this._rebuildGrid();
  }

  setN4Slice(sliceId) {
    const slice = getN4SliceGallery(sliceId);
    if (!slice) return;
    this.activeQuery = '';
    this.queryError = null;
    this.activeSlice4Id = sliceId;
    this.currentGallery = slice;
    this._rebuildGrid();
  }

  setBooleanQuery(expr) {
    const trimmed = String(expr || '').trim();
    this.activeQuery = trimmed;
    if (!trimmed) {
      this.queryError = null;
      this.setGallery('all-catalog');
      return;
    }

    // If currently exploring an n=4 slice, sieve within that slice; otherwise sieve the complete T_0 catalog!
    const pool =
      this.activeSlice4Id && getN4SliceGallery(this.activeSlice4Id)
        ? getN4SliceGallery(this.activeSlice4Id).members
        : HYPERGRAPH_CATALOG;
    const poolLabel = this.activeSlice4Id ? `n=4 Slice` : `T₀ Catalog`;

    const res = filterHypergraphsByQuery(pool, trimmed);
    if (!res.ok) {
      this.queryError = res.error;
      this._syncHUD();
      return;
    }

    this.queryError = null;
    this.currentGallery = {
      id: 'boolean-query',
      group: `Boolean Query Sieve (${poolLabel})`,
      title: `Query: ${trimmed}`,
      shortLabel: `Query (${res.matches.length})`,
      accent: '#34d399',
      algorithm: 'Pure-JS Recursive-Descent AST + Cached Invariants Sieve',
      description: `Matched ${res.matches.length} of ${pool.length} hypergraphs in ${poolLabel} with full 3D Relation Overlays & Pin-and-Diff.`,
      members: res.matches.slice(0, 36),
    };
    this._rebuildGrid();
    achievements.recordBooleanSieve?.();
    if (this.isSceneActive) {
      this.onStateSnapshot?.(this.getHistorySnapshot(), `Sieve · ${res.matches.length} H`);
    }
  }

  focusQueryInput() {
    this.hud?.openSieve?.();
    setTimeout(() => {
      const inp = document.querySelector('#pg-boolean-query-input');
      if (inp) inp.focus();
    }, 60);
  }

  getHistorySnapshot() {
    return {
      galleryId: this.activeQuery ? null : this.activeSlice4Id ? null : this.currentGallery?.id,
      slice4Id: this.activeSlice4Id,
      query: this.activeQuery || null,
      name: this.currentGallery?.shortLabel,
      overlayMode: this.overlayMode,
    };
  }

  restoreHistorySnapshot(snap) {
    if (snap?.overlayMode) {
      this.overlayMode = snap.overlayMode;
    }
    if (snap?.slice4Id && !snap?.query) {
      this.setN4Slice(snap.slice4Id);
    } else if (snap?.query) {
      this.activeSlice4Id = snap.slice4Id || null;
      this.setBooleanQuery(snap.query);
    } else if (snap?.galleryId) {
      this.setGallery(snap.galleryId);
    }
  }

  _openHypergraph(hg) {
    if (!this.hypergraphScene || !this.onNavigate || !hg) return;
    audioEngine.unlock();
    audioEngine.playNote(NOTE_FREQUENCIES.PORTAL, { fromGesture: true });
    this.hypergraphScene.setHypergraph(hg, {
      resetLayoutMode: true,
      openTab: 'encyclopedia',
    });
    this.onNavigate(this.hypergraphScene);
  }

  _updateCameraFraming() {
    const isNarrow = this.viewportWidth <= 920;
    const [cols, rows, layers] = this.gridDims;
    const maxDim = Math.max(cols, rows, layers, 1);
    const dist = THREE.MathUtils.clamp(4.4 + maxDim * 2.15 + (isNarrow ? 1.8 : 0), 6.2, 14.5);

    this.stageRig.position.set(isNarrow ? 0 : -1.45, isNarrow ? 0.65 : 0.15, 0);
    // Slight 3/4 oblique angle reveals the 3D Z-layers of the grid immediately!
    const obliqueX = layers > 1 ? dist * 0.34 : 0;
    const obliqueY = layers > 1 ? dist * 0.24 : 0.35;
    this.camera.position.set(obliqueX, obliqueY, dist);
    this.camera.lookAt(0, 0, 0);
  }

  onEnter() {
    this.isSceneActive = true;
    this._hoveredIndex = -1;
    window.addEventListener('keydown', this._onKeyDown);
    this.resize(window.innerWidth, window.innerHeight);
    this.hud.mount();
    this._syncHUD();
  }

  onExit() {
    this.isSceneActive = false;
    window.removeEventListener('keydown', this._onKeyDown);
    this.hud.unmount();
    document.body.style.cursor = 'default';
  }

  resize(width, height) {
    this.viewportWidth = Math.max(width || window.innerWidth, 1);
    this.viewportHeight = Math.max(height || window.innerHeight, 1);
    this.camera.aspect = this.viewportWidth / this.viewportHeight;
    this.camera.updateProjectionMatrix();
    if (this.isSceneActive) {
      this._updateCameraFraming();
    }
  }

  onClick(raycaster, _navigate, event) {
    if (!raycaster || !this.isSceneActive) return;
    const hits = raycaster.intersectObjects(this.hitTargets, false);
    if (hits.length > 0) {
      const idx = hits[0].object.userData?.cellIndex;
      const cell = this.cells[idx];
      if (!cell) return;
      // Shift+Click pins/unpins the cell as Pin-and-Diff Reference (A) without leaving the grid
      if (event?.shiftKey) {
        this.togglePinCell(idx);
        return;
      }
      this._openHypergraph(cell.hg);
    }
  }

  _updateOverlayVisuals(elapsedTime) {
    const mode = this.overlayMode;
    const focusIdx = this._hoveredIndex >= 0 ? this._hoveredIndex : this._pinnedIndex;
    const hasFocus = focusIdx >= 0;
    const isFocusedScope = this.overlayScope === 'focused';

    // Determine focused group key (from hovered/pinned cell or HUD legend hover)
    let activeGroupKey = this.focusedGroupKey;
    if (!activeGroupKey && hasFocus && this.cells[focusIdx]?.meta) {
      const m = this.cells[focusIdx].meta;
      if (mode === 'binary') activeGroupKey = m.binary?.key || null;
      if (mode === 'tertiary') activeGroupKey = m.tertiary?.key || null;
    }

    // Track highlighted kinship neighbor sets for crisp frame emphasis
    const parentNeighbors = new Set();
    const childNeighbors = new Set();

    // 1. Update ±1 / ±2 Vertex Kinship Hasse Arcs
    if (mode === 'kinship') {
      for (const arc of this._kinshipArcs) {
        const { edge, curve, line, mat, bead, beadMat, phase } = arc;
        const isStep2 = edge.step === 2;
        const isOutgoingParent = hasFocus && edge.childIdx === focusIdx;
        const isIncomingChild = hasFocus && edge.parentIdx === focusIdx;
        const isDirect = isOutgoingParent || isIncomingChild;

        if (isOutgoingParent) parentNeighbors.add(edge.parentIdx);
        if (isIncomingChild) childNeighbors.add(edge.childIdx);

        if (isDirect) {
          line.visible = true;
          mat.color.copy(isOutgoingParent ? COLOR_PARENT_GOLD : COLOR_CHILD_CYAN);
          mat.opacity = isStep2 ? 0.68 : 0.94;
          bead.visible = true;
          beadMat.color.copy(isOutgoingParent ? COLOR_PARENT_GOLD : COLOR_CHILD_CYAN);
          const rawT = ((elapsedTime * (isStep2 ? 0.42 : 0.62) + phase) % 1 + 1) % 1;
          const t = isOutgoingParent ? rawT : 1 - rawT;
          curve.getPoint(t, bead.position);
        } else {
          bead.visible = false;
          if (isFocusedScope) {
            line.visible = false;
          } else {
            line.visible = true;
            mat.color.copy(isStep2 ? COLOR_KINSHIP2_IDLE : COLOR_KINSHIP_IDLE);
            mat.opacity = hasFocus
              ? isStep2
                ? 0.04
                : 0.07
              : isStep2
                ? 0.13
                : 0.28;
          }
        }
      }
    }

    // 2. Update 2-ary / 3-ary Equivalence Bundle Ribbons
    if (mode === 'binary' || mode === 'tertiary') {
      for (const arc of this._bundleArcs) {
        const matchesGroup = activeGroupKey && arc.groupKey === activeGroupKey;
        if (activeGroupKey) {
          arc.line.visible = matchesGroup || !isFocusedScope;
          arc.mat.opacity = matchesGroup ? 0.92 : 0.07;
        } else {
          arc.line.visible = !isFocusedScope;
          arc.mat.opacity = 0.42;
        }
      }
    }

    // 3. Update Dual-Pair Symmetry Arcs (H ↔ H*)
    if (mode === 'duals') {
      for (const arc of this._dualArcs) {
        const isDirect = hasFocus && (arc.aIdx === focusIdx || arc.bIdx === focusIdx);
        arc.line.visible = true;
        arc.mat.opacity = hasFocus ? (isDirect ? 0.98 : 0.18) : 0.78;
        const tA = ((elapsedTime * 0.45 + arc.phase) % 1 + 1) % 1;
        const tB = (1 - tA + 1) % 1;
        arc.curve.getPoint(tA, arc.beadA.position);
        arc.curve.getPoint(tB, arc.beadB.position);
        arc.beadA.visible = !hasFocus || isDirect;
        arc.beadB.visible = !hasFocus || isDirect;
      }
    }

    // 4. Update Direct Pin-and-Diff Comparison Bridge bead
    if (this._diffBridgeCurve && this._diffBridgeBead) {
      const t = ((elapsedTime * 0.72) % 1 + 1) % 1;
      this._diffBridgeCurve.getPoint(t, this._diffBridgeBead.position);
    }

    return { activeGroupKey, parentNeighbors, childNeighbors };
  }

  update(elapsedTime, deltaTime, renderer, raycaster, isActive = true) {
    const dt = Number.isFinite(deltaTime) ? THREE.MathUtils.clamp(deltaTime, -0.1, 0.1) : 0.016;
    const uiDt = Math.max(Math.abs(dt), 0.016);

    if (this.stars) this.stars.rotation.y = elapsedTime * 0.012;
    this.gridGroup.rotation.y = Math.sin(elapsedTime * 0.15) * 0.16;

    let nextHover = -1;
    if (isActive && raycaster) {
      const hits = raycaster.intersectObjects(this.hitTargets, false);
      if (hits.length > 0) {
        nextHover = hits[0].object.userData?.cellIndex ?? -1;
      }
    }

    if (nextHover !== this._hoveredIndex) {
      this._hoveredIndex = nextHover;
      const cell = this.cells[nextHover];
      this._recomputeDiff();
      this.hud.setHoverState({
        hoveredIndex: nextHover,
        hoveredHg: cell ? cell.hg : null,
        diff: this._activeDiff,
      });
      if (cell) audioEngine.playNote(392 + (nextHover % 7) * 38);
    }

    if (isActive && raycaster) {
      document.body.style.cursor = nextHover !== -1 ? 'pointer' : 'default';
    }

    const { activeGroupKey, parentNeighbors, childNeighbors } =
      this._updateOverlayVisuals(elapsedTime);

    const mode = this.overlayMode;
    const highlightColsA = this._activeDiff?.kinship?.highlightColsA || [];
    const highlightColsB = this._activeDiff?.kinship?.highlightColsB || [];

    for (const c of this.cells) {
      const isHov = c.index === this._hoveredIndex;
      const isPinned = c.index === this._pinnedIndex;
      c.hoverBlend += ((isHov ? 1 : 0) - c.hoverBlend) * Math.min(1, uiDt * 10);
      c.holder.scale.setScalar(1 + c.hoverBlend * 0.16 + (isPinned ? 0.06 : 0));

      // Per-cell Pin Beacon
      c.pinGem.visible = isPinned;
      c.pinRing.visible = isPinned;
      if (isPinned) {
        c.pinGem.rotation.y = elapsedTime * 1.9;
        c.pinGem.position.y = (this.cells.length > 18 ? 1.55 : 1.75) * 0.61 + Math.sin(elapsedTime * 3.2) * 0.05;
        c.pinRingMat.opacity = 0.65 + Math.sin(elapsedTime * 3.6) * 0.25;
      }

      // Per-cell Semantic Overlay Badge Ring & Self-Dual Crown
      let frameColor = c.baseFrameColor;
      let frameOpacity = 0.22 + c.hoverBlend * 0.72;

      if (mode === 'binary' && c.meta?.binary) {
        const matches = !activeGroupKey || c.meta.binary.key === activeGroupKey;
        c.badgeRing.visible = true;
        c.badgeRingMat.color.setHex(c.meta.binary.colorHex);
        c.badgeRingMat.opacity = matches ? (activeGroupKey ? 0.88 : 0.62) : 0.1;
        c.crown.visible = false;
        if (activeGroupKey) {
          frameOpacity = matches ? 0.72 + c.hoverBlend * 0.25 : 0.08;
        }
      } else if (mode === 'tertiary' && c.meta?.tertiary) {
        const matches = !activeGroupKey || c.meta.tertiary.key === activeGroupKey;
        c.badgeRing.visible = true;
        c.badgeRingMat.color.setHex(c.meta.tertiary.colorHex);
        c.badgeRingMat.opacity = matches ? (activeGroupKey ? 0.9 : 0.65) : 0.1;
        c.crown.visible = false;
        if (activeGroupKey) {
          frameOpacity = matches ? 0.74 + c.hoverBlend * 0.24 : 0.08;
        }
      } else if (mode === 'duals' && c.meta) {
        c.crown.visible = c.meta.isSelfDual;
        if (c.meta.isSelfDual) {
          c.crown.rotation.z = elapsedTime * 0.55 + c.index * 0.4;
          c.crownMat.opacity = 0.76 + Math.sin(elapsedTime * 2.2 + c.index) * 0.16;
          c.badgeRing.visible = true;
          c.badgeRingMat.color.copy(COLOR_SELF_DUAL);
          c.badgeRingMat.opacity = 0.55;
        } else if (c.meta.dualIdx >= 0) {
          c.badgeRing.visible = true;
          c.badgeRingMat.color.copy(COLOR_DUAL_ARC);
          c.badgeRingMat.opacity = 0.72;
        } else {
          c.badgeRing.visible = false;
        }
      } else if (mode === 'kinship') {
        c.crown.visible = false;
        if (parentNeighbors.has(c.index)) {
          c.badgeRing.visible = true;
          c.badgeRingMat.color.copy(COLOR_PARENT_GOLD);
          c.badgeRingMat.opacity = 0.82;
          frameColor = COLOR_PARENT_GOLD;
          frameOpacity = 0.78;
        } else if (childNeighbors.has(c.index)) {
          c.badgeRing.visible = true;
          c.badgeRingMat.color.copy(COLOR_CHILD_CYAN);
          c.badgeRingMat.opacity = 0.82;
          frameColor = COLOR_CHILD_CYAN;
          frameOpacity = 0.78;
        } else {
          c.badgeRing.visible = false;
        }
      } else {
        c.badgeRing.visible = false;
        c.crown.visible = false;
      }

      if (isPinned) {
        frameColor = COLOR_PIN_EMERALD;
        frameOpacity = 0.95;
      }

      c.frameMat.color.copy(frameColor);
      c.frameMat.opacity = frameOpacity;

      // Live 3D differing-vertex pulsing during Pin-and-Diff!
      let activeVerts = [];
      if (isPinned && highlightColsA.length > 0) {
        activeVerts = highlightColsA;
      } else if (isHov && !isPinned && highlightColsB.length > 0) {
        activeVerts = highlightColsB;
      }

      c.model.group.rotation.y = elapsedTime * 0.35 + c.index * 0.35;
      c.model.updateVisuals({
        elapsedTime,
        dt,
        activeVertices: activeVerts,
        camera: this.camera,
      });
    }

    if (!isActive) {
      renderer.render(this.scene, this.camera);
    }
  }

  dispose() {
    this.onExit();
    this._clearGrid();
    this.hud.dispose();
  }
}
