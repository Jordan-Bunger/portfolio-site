/**
 * PropertyGalleryScene — 3D Grid Visualization for Every Hypergraph Property & (D/O/S) Class
 *
 * Displays all n = 0, 1, 2, 3 hypergraphs satisfying any selected property (or any of
 * the 8 fundamental (D/O/S) relation-cube classes) arranged on a crisp 3D Cartesian
 * lattice with live rotating 3D Euler models, hover inspection, and 1-click entry
 * into HypergraphScene.
 */

import * as THREE from 'three';
import {
  computeGrid3DLayout,
  getPropertyGalleryById,
} from '../math/propertyGalleries.js';
import { buildHypergraphModel } from './components/HypergraphMeshBuilder.js';
import { PropertyGalleryHUD } from '../ui/PropertyGalleryHUD.js';
import { audioEngine, NOTE_FREQUENCIES } from '../services/audioEngine.js';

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

    this.currentGallery = getPropertyGalleryById('cube-010');
    this.gridDims = [0, 0, 0];
    this.cells = [];
    this.hitTargets = [];
    this._latticeLines = null;
    this._hoveredIndex = -1;
    this.isSceneActive = false;

    this._buildAmbientStars();

    this.hud = new PropertyGalleryHUD({
      onSelectGallery: (id) => {
        this.setGallery(id);
        this.onStateSnapshot?.(
          this.getHistorySnapshot(),
          `Property · ${this.currentGallery.shortLabel}`
        );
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

  _clearGrid() {
    while (this.cells.length > 0) {
      const c = this.cells.pop();
      this.gridGroup.remove(c.holder);
      c.model.dispose();
      c.frameGeo.dispose();
      c.frameMat.dispose();
      c.hitGeo.dispose();
      c.hitMat.dispose();
    }
    if (this._latticeLines) {
      this.gridGroup.remove(this._latticeLines);
      this._latticeLines.geometry?.dispose?.();
      this._latticeLines.material?.dispose?.();
      this._latticeLines = null;
    }
    this.hitTargets = [];
    this._hoveredIndex = -1;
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

    const accentColor = new THREE.Color(this.currentGallery.accent || '#38bdf8');

    // Subtle 3D Cartesian lattice lines connecting grid neighbors
    if (count > 1) {
      const [cols, rows] = layout.dims;
      const linePts = [];
      for (let i = 0; i < count; i += 1) {
        const layer = Math.floor(i / (cols * rows));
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
            opacity: 0.22,
          })
        );
        this._latticeLines.raycast = () => {};
        this.gridGroup.add(this._latticeLines);
      }
    }

    // Build live 3D Euler model cell at every (x, y, z) lattice point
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
        hitGeo,
        hitMat,
        hoverBlend: 0,
      });
    });

    this.hud.setGallery(this.currentGallery, this.gridDims);
    if (this.isSceneActive) {
      this._updateCameraFraming();
    }
  }

  setGallery(galleryId) {
    this.currentGallery = getPropertyGalleryById(galleryId);
    this._rebuildGrid();
  }

  getHistorySnapshot() {
    return {
      galleryId: this.currentGallery?.id,
      name: this.currentGallery?.shortLabel,
    };
  }

  restoreHistorySnapshot(snap) {
    if (snap?.galleryId) {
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
    this.resize(window.innerWidth, window.innerHeight);
    this.hud.mount();
    this.hud.setGallery(this.currentGallery, this.gridDims);
  }

  onExit() {
    this.isSceneActive = false;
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

  onClick(raycaster) {
    if (!raycaster || !this.isSceneActive) return;
    const hits = raycaster.intersectObjects(this.hitTargets, false);
    if (hits.length > 0) {
      const idx = hits[0].object.userData?.cellIndex;
      const cell = this.cells[idx];
      if (cell) {
        this._openHypergraph(cell.hg);
      }
    }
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
      this.hud.setHoveredHypergraph(cell ? cell.hg : null);
      if (cell) audioEngine.playNote(392 + (nextHover % 7) * 38);
    }

    if (isActive && raycaster) {
      document.body.style.cursor = nextHover !== -1 ? 'pointer' : 'default';
    }

    for (const c of this.cells) {
      const isHov = c.index === this._hoveredIndex;
      c.hoverBlend += ((isHov ? 1 : 0) - c.hoverBlend) * Math.min(1, uiDt * 10);
      c.holder.scale.setScalar(1 + c.hoverBlend * 0.18);
      c.frameMat.opacity = 0.22 + c.hoverBlend * 0.75;
      c.model.group.rotation.y = elapsedTime * 0.35 + c.index * 0.35;
      c.model.updateVisuals({ elapsedTime, dt, camera: this.camera });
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
