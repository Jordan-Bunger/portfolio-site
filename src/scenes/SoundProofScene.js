/**
 * Scene B: Geometric Sound-Proof "Acoustic Loom"
 *
 * "Topology over Typography" 3D visualization of canonical sound derivation:
 * - X-axis: Vertical glowing pitch strings (vibrating in real time when plucked)
 * - Y-axis: Horizontal orbital phase rings (one per hyperedge)
 * - Nodes: Glowing crystal beads at every (j, i) where M_{i,j} = 1
 * - Sweeping luminous Scan Plane synced to hypergraphAudio.getStepProgress()
 * - Glowing splines pulsing from active beads into a synchronized miniature 3D Euler model
 * - Interactive 90° Geometric Transpose Proof (M <-> M^T) rotating the loom & inverting time/pitch
 * - Clickable 3D render-target portal ("← HYPERGRAPH") + animated 3D Quasicrystal Favorite toggle
 */

import * as THREE from 'three';
import gsap from 'gsap';
import { createHypergraphRecord, getDefaultHypergraph } from '../math/hypergraphs.js';
import {
  normalizeSoundproofSpec,
  soundproofSpecToIncidenceMatrix,
  transposeSoundproofSpec,
} from '../math/structureRegistry.js';
import { getEdgeColorHex } from '../math/hypergraphLayout3D.js';
import { buildHypergraphModel } from './components/HypergraphMeshBuilder.js';
import { hypergraphAudio } from '../audio/hypergraphAudio.js';
import { ambientSoundtrack } from '../audio/ambientSoundtrack.js';
import { audioEngine, NOTE_FREQUENCIES } from '../services/audioEngine.js';
import { hypergraphBookmarks } from '../services/hypergraphBookmarks.js';
import { achievements } from '../services/achievements.js';
import { FavoriteQuasicrystal } from '../ui/FavoriteQuasicrystal.js';
import { SoundProofHUD } from '../ui/SoundProofHUD.js';

const STRING_SEGMENTS = 28;
const MAX_LOOM_COLS = 14;
const MAX_LOOM_ROWS = 12;

export class SoundProofScene {
  constructor(width, height) {
    this.sceneName = 'SoundProof';
    this.parentScene = null;
    this.hypergraphScene = null;
    this.structuresScene = null;
    this.returnScene = null;
    this.returnLabel = '← HYPERGRAPH';
    this.onNavigate = null;
    this.onOpenResonator = null;

    this.viewportWidth = Math.max(width || window.innerWidth, 1);
    this.viewportHeight = Math.max(height || window.innerHeight, 1);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x060913);

    this.defaultCameraZ = 6.8;
    this.previewCameraZ = 4.6;
    this.camera = new THREE.PerspectiveCamera(66, 1, 0.1, 100);
    this.camera.position.set(0, 0, this.previewCameraZ);

    this.scene.add(new THREE.AmbientLight(0xdbeafe, 0.72));
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.45);
    keyLight.position.set(5, 6, 8);
    this.scene.add(keyLight);
    const cyanLight = new THREE.PointLight(0x00b4ff, 1.4, 26);
    cyanLight.position.set(-4, 2, 5);
    this.scene.add(cyanLight);
    const pinkLight = new THREE.PointLight(0xff2a5f, 1.1, 24);
    pinkLight.position.set(4, -2, 5);
    this.scene.add(pinkLight);

    this._buildAmbientStars();

    this.stageGroup = new THREE.Group();
    this.scene.add(this.stageGroup);

    // Acoustic Loom container (rotates 90° during Transpose proof!)
    this.loomPivot = new THREE.Group();
    this.loomPivot.position.set(-0.9, 0.15, 0);
    this.stageGroup.add(this.loomPivot);

    // Synchronized miniature 3D Euler model floating beside the loom
    this.miniEulerRig = new THREE.Group();
    this.miniEulerRig.position.set(2.45, 0.25, 0.25);
    this.stageGroup.add(this.miniEulerRig);

    // Pulsing energy splines from active loom beads -> miniature Euler vertices
    this.splinesGroup = new THREE.Group();
    this.stageGroup.add(this.splinesGroup);
    this._activeSplines = [];

    this._buildReturnPortal();
    this._buildAmbientCompanionOrb();

    // Animated 3D Quasicrystal Favorite toggle
    this.favoriteCrystal = new FavoriteQuasicrystal(this.scene, {
      position: new THREE.Vector3(-3.8, 1.75, 0.25),
      onToggle: () => this._toggleFavoriteCurrent(),
    });
    this.favoriteCrystal.hide();

    // State
    this.currentHypergraph = getDefaultHypergraph();
    this.currentSoundproofSpec = null;
    this.isTransposed = false;
    this.isSceneActive = false;
    this._isTransitioning = false;
    this._isTransposing = false;

    this.loomStrings = [];
    this.loomRings = [];
    this.loomBeads = [];
    this.scanPlane = null;
    this._loomBounds = { minY: -1.4, maxY: 1.4, minX: -1.6, maxX: 1.6, rowYs: [] };
    this._loomDisposables = [];

    this.miniModel = null;
    this._activeRow = -1;
    this._activeVertices = [];

    this._projVec = new THREE.Vector3();
    this._worldPos = new THREE.Vector3();
    this._tmpVecA = new THREE.Vector3();
    this._tmpVecB = new THREE.Vector3();

    this._rebuildLoomAndMini();

    this.hud = new SoundProofHUD({
      onTogglePlay: () => this._togglePlayback(),
      onTranspose: () => this.toggleTransposeProof(),
      onBackToHypergraph: () => this._flyToHypergraph(this.onNavigate),
    });

    this._unsubStep = null;
  }

  _buildAmbientStars() {
    const count = 110;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      pos[i * 3] = (Math.random() - 0.5) * 20;
      pos[i * 3 + 1] = (Math.random() - 0.5) * 14;
      pos[i * 3 + 2] = -3.2 - Math.random() * 9;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.stars = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        color: 0x3b82f6,
        size: 0.04,
        transparent: true,
        opacity: 0.48,
        depthWrite: false,
      })
    );
    this.scene.add(this.stars);
  }

  _buildReturnPortal() {
    this.hypergraphRenderTarget = new THREE.WebGLRenderTarget(512, 512);
    this.portalGroup = new THREE.Group();
    this.portalGroup.position.set(-3.8, -1.65, 0.25);

    const sphereGeo = new THREE.SphereGeometry(0.36, 22, 16);
    const matA = new THREE.MeshStandardMaterial({
      map: this.hypergraphRenderTarget.texture,
      color: 0xff6b8f,
      emissive: 0x3b0c27,
      transparent: true,
      opacity: 0.8,
      roughness: 0.25,
    });
    const matB = new THREE.MeshStandardMaterial({
      map: this.hypergraphRenderTarget.texture,
      color: 0x5ccdff,
      emissive: 0x06253b,
      transparent: true,
      opacity: 0.8,
      roughness: 0.25,
    });

    this.portalSpin = new THREE.Group();
    const sA = new THREE.Mesh(sphereGeo, matA);
    sA.position.x = -0.2;
    const sB = new THREE.Mesh(sphereGeo, matB);
    sB.position.x = 0.2;
    this.portalSpin.add(sA, sB);
    this.portalGroup.add(this.portalSpin);

    const hit = new THREE.Mesh(
      new THREE.SphereGeometry(0.68, 12, 12),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
    );
    this.portalHitTarget = hit;
    this.portalGroup.add(hit);

    this.portalGroup.visible = false;
    this.scene.add(this.portalGroup);

    this.portalLabelEl = document.createElement('button');
    this.portalLabelEl.type = 'button';
    this.portalLabelEl.className = 'scene-portal-label scene-portal-label--hg';
    this.portalLabelEl.textContent = '← HYPERGRAPH';
    this.portalLabelEl.hidden = true;
    this.portalLabelEl.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.portalLabelEl.addEventListener('click', (e) => {
      e.stopPropagation();
      audioEngine.unlock();
      audioEngine.playNote(NOTE_FREQUENCIES.PORTAL, { fromGesture: true });
      this._flyToHypergraph(this.onNavigate);
    });
    document.body.appendChild(this.portalLabelEl);

    this._portalHovered = false;
    this._portalHoverBlend = 0;
  }

  _buildAmbientCompanionOrb() {
    this.ambientOrbGroup = new THREE.Group();
    this.ambientOrbGroup.position.set(-3.8, 0, 0.25);

    const coreGeo = new THREE.IcosahedronGeometry(0.24, 1);
    this.ambientOrbCoreMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.45,
      roughness: 0.25,
      metalness: 0.2,
      transparent: true,
      opacity: 0.85,
    });
    this.ambientOrbCore = new THREE.Mesh(coreGeo, this.ambientOrbCoreMat);
    this.ambientOrbGroup.add(this.ambientOrbCore);

    const ringAGeo = new THREE.TorusGeometry(0.36, 0.012, 10, 48);
    this.ambientOrbRingAMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.72,
      toneMapped: false,
    });
    this.ambientOrbRingA = new THREE.Mesh(ringAGeo, this.ambientOrbRingAMat);
    this.ambientOrbRingA.rotation.x = 0.65;
    this.ambientOrbGroup.add(this.ambientOrbRingA);

    const ringBGeo = new THREE.TorusGeometry(0.45, 0.01, 10, 48);
    this.ambientOrbRingBMat = new THREE.MeshBasicMaterial({
      color: 0xc084fc,
      transparent: true,
      opacity: 0.55,
      toneMapped: false,
    });
    this.ambientOrbRingB = new THREE.Mesh(ringBGeo, this.ambientOrbRingBMat);
    this.ambientOrbRingB.rotation.set(-0.55, 0.6, 0);
    this.ambientOrbGroup.add(this.ambientOrbRingB);

    const hit = new THREE.Mesh(
      new THREE.SphereGeometry(0.56, 12, 12),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
    );
    this.ambientOrbHitTarget = hit;
    this.ambientOrbGroup.add(hit);

    this.ambientOrbGroup.visible = false;
    this.scene.add(this.ambientOrbGroup);

    this.ambientOrbLabelEl = document.createElement('div');
    this.ambientOrbLabelEl.className = 'sp-ambient-label';
    this.ambientOrbLabelEl.hidden = true;
    this.ambientOrbLabelEl.innerHTML = `
      <span data-sp-ambient-text>♪ AMBIENT OFF</span>
      <button type="button" class="sp-ambient-label__tune" data-action="open-resonator" title="Open 3D Harmonic Resonator [M]">⚙</button>
    `;
    this.ambientOrbLabelEl.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.ambientOrbLabelEl.addEventListener('click', (e) => {
      e.stopPropagation();
      audioEngine.unlock();
      if (e.target.closest('[data-action="open-resonator"]')) {
        this.onOpenResonator?.();
        return;
      }
      ambientSoundtrack.toggle({ fromGesture: true });
    });
    document.body.appendChild(this.ambientOrbLabelEl);

    this._ambientOrbHovered = false;
    this._ambientOrbHoverBlend = 0;

    const syncOrbLabel = (snap) => {
      const txt = this.ambientOrbLabelEl?.querySelector('[data-sp-ambient-text]');
      const active = Boolean(snap?.enabled && !snap?.muted);
      const locked = Boolean(active && snap?.harmonicLocked);
      this.ambientOrbLabelEl?.classList.toggle('is-on', active);
      this.ambientOrbLabelEl?.classList.toggle('is-locked', locked);
      if (txt) {
        if (locked) txt.textContent = '♪ AMBIENT · LOCKED';
        else if (active) txt.textContent = '♪ AMBIENT ON';
        else txt.textContent = '♪ AMBIENT OFF';
      }
    };
    syncOrbLabel(ambientSoundtrack.getState());
    this._unsubAmbient = ambientSoundtrack.subscribe(syncOrbLabel);
  }

  _getActiveSpec() {
    if (!this.currentSoundproofSpec) return null;
    return this.isTransposed
      ? transposeSoundproofSpec(this.currentSoundproofSpec)
      : this.currentSoundproofSpec;
  }

  _getActiveMatrix() {
    const spec = this._getActiveSpec();
    if (spec) {
      return soundproofSpecToIncidenceMatrix(spec);
    }
    if (!this.currentHypergraph) return [];
    return this.isTransposed
      ? this.currentHypergraph.dual?.matrix || []
      : this.currentHypergraph.matrix || [];
  }

  _getActiveRecord() {
    if (this.currentSoundproofSpec) {
      const spec = this._getActiveSpec();
      const mat = soundproofSpecToIncidenceMatrix(spec);
      return createHypergraphRecord({
        id: spec.instanceId || 'soundproof-spec',
        name: spec.title || 'Canonical Soundproof',
        matrix: mat,
        canonicalize: false,
      });
    }
    if (!this.isTransposed) return this.currentHypergraph;
    return createHypergraphRecord({
      id: `${this.currentHypergraph.id}-dual`,
      name: `${this.currentHypergraph.name} (H*)`,
      matrix: this.currentHypergraph.dual?.matrix || [],
      canonicalize: false,
    });
  }

  _clearLoom() {
    while (this.loomPivot.children.length > 0) {
      this.loomPivot.remove(this.loomPivot.children[0]);
    }
    for (const r of this._loomDisposables) {
      try {
        r.dispose();
      } catch {
        // Ignore cleanup errors
      }
    }
    this._loomDisposables = [];
    this.loomStrings = [];
    this.loomRings = [];
    this.loomBeads = [];
    this.scanPlane = null;
  }

  _clearSplines() {
    while (this._activeSplines.length > 0) {
      const sp = this._activeSplines.pop();
      this.splinesGroup.remove(sp.line);
      sp.geo.dispose();
      sp.mat.dispose();
    }
  }

  _rebuildLoomAndMini() {
    this._clearLoom();
    this._clearSplines();

    const fullMat = this._getActiveMatrix();
    const numRows = Math.min(fullMat.length, MAX_LOOM_ROWS);
    const numCols = Math.min(fullMat[0]?.length || 0, MAX_LOOM_COLS);
    const track = (r) => {
      if (r && typeof r.dispose === 'function') this._loomDisposables.push(r);
      return r;
    };

    // Build miniature synchronized 3D Euler model
    if (this.miniModel) {
      this.miniEulerRig.remove(this.miniModel.group);
      this.miniModel.dispose();
      this.miniModel = null;
    }
    this.miniModel = buildHypergraphModel(this._getActiveRecord(), {
      layoutMode: 'auto',
      scale: 0.56,
      interactive: false,
    });
    this.miniEulerRig.add(this.miniModel.group);

    // Handle empty hypergraph gracefully
    if (numRows === 0 || numCols === 0) {
      const emptyFrame = new THREE.LineSegments(
        track(new THREE.EdgesGeometry(track(new THREE.BoxGeometry(2.6, 2.2, 0.25)))),
        track(new THREE.LineBasicMaterial({ color: 0x475569, transparent: true, opacity: 0.45 }))
      );
      this.loomPivot.add(emptyFrame);
      this._loomBounds = { minY: -1.1, maxY: 1.1, minX: -1.3, maxX: 1.3, rowYs: [] };
      return;
    }

    const spanX = Math.min(3.4, Math.max(1.4, (numCols - 1) * 0.72));
    const spanY = Math.min(2.9, Math.max(1.2, (numRows - 1) * 0.78));
    const padX = 0.55;
    const padY = 0.55;
    const minY = -spanY * 0.5 - padY;
    const maxY = spanY * 0.5 + padY;
    const minX = -spanX * 0.5 - padX;
    const maxX = spanX * 0.5 + padX;

    const colXs = Array.from({ length: numCols }, (_, j) =>
      numCols === 1 ? 0 : -spanX * 0.5 + (j / (numCols - 1)) * spanX
    );
    // Top-to-bottom row ordering (row 0 at top, sweeping downward!)
    const rowYs = Array.from({ length: numRows }, (_, i) =>
      numRows === 1 ? 0 : spanY * 0.5 - (i / (numRows - 1)) * spanY
    );
    this._loomBounds = { minY, maxY, minX, maxX, rowYs };

    // Sleek loom outer frame rails
    const frameGeo = track(
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(minX, maxY, 0),
        new THREE.Vector3(maxX, maxY, 0),
        new THREE.Vector3(minX, minY, 0),
        new THREE.Vector3(maxX, minY, 0),
      ])
    );
    const frameMat = track(
      new THREE.LineBasicMaterial({ color: 0x334155, transparent: true, opacity: 0.7 })
    );
    this.loomPivot.add(new THREE.LineSegments(frameGeo, frameMat));

    // 1. X-axis: Vertical glowing pitch strings (vibrating BufferGeometry!)
    for (let j = 0; j < numCols; j += 1) {
      const x = colXs[j];
      const positions = new Float32Array((STRING_SEGMENTS + 1) * 3);
      for (let s = 0; s <= STRING_SEGMENTS; s += 1) {
        const t = s / STRING_SEGMENTS;
        positions[s * 3] = x;
        positions[s * 3 + 1] = minY + t * (maxY - minY);
        positions[s * 3 + 2] = 0;
      }
      const strGeo = track(new THREE.BufferGeometry());
      strGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      const strMat = track(
        new THREE.LineBasicMaterial({
          color: new THREE.Color(0x64748b),
          transparent: true,
          opacity: 0.65,
          toneMapped: false,
        })
      );
      const line = new THREE.Line(strGeo, strMat);
      this.loomPivot.add(line);

      // Anchor tuning pegs at top & bottom of each string
      const pegGeo = track(new THREE.SphereGeometry(0.048, 10, 10));
      const pegMat = track(new THREE.MeshBasicMaterial({ color: 0x94a3b8 }));
      const topPeg = new THREE.Mesh(pegGeo, pegMat);
      topPeg.position.set(x, maxY, 0);
      const botPeg = new THREE.Mesh(pegGeo, pegMat);
      botPeg.position.set(x, minY, 0);
      this.loomPivot.add(topPeg, botPeg);

      this.loomStrings.push({
        colIndex: j,
        baseX: x,
        minY,
        maxY,
        geo: strGeo,
        mat: strMat,
        energy: 0,
      });
    }

    // 2. Y-axis: Horizontal orbital phase rings / loom bars (one per hyperedge)
    for (let i = 0; i < numRows; i += 1) {
      const y = rowYs[i];
      const colorHex = getEdgeColorHex(i);
      const baseColor = new THREE.Color(colorHex);

      // Sleek elliptical phase ring encircling the loom width at row y
      const pts = [];
      const halfW = (maxX - minX) * 0.52;
      const depthZ = 0.34;
      for (let s = 0; s <= 48; s += 1) {
        const a = (s / 48) * Math.PI * 2;
        pts.push(new THREE.Vector3(Math.cos(a) * halfW, y, Math.sin(a) * depthZ));
      }
      const ringGeo = track(new THREE.BufferGeometry().setFromPoints(pts));
      const ringMat = track(
        new THREE.LineBasicMaterial({
          color: baseColor.clone(),
          transparent: true,
          opacity: 0.38,
          toneMapped: false,
        })
      );
      const ring = new THREE.Line(ringGeo, ringMat);
      this.loomPivot.add(ring);

      this.loomRings.push({ rowIndex: i, y, baseColor, mat: ringMat, energy: 0 });
    }

    // 3. Nodes: Glowing crystal beads at every (j, i) where M_{i,j} = 1
    const beadGeo = track(new THREE.OctahedronGeometry(0.135, 0));
    const ghostGeo = track(new THREE.SphereGeometry(0.036, 8, 8));
    const ghostMat = track(
      new THREE.MeshBasicMaterial({ color: 0x334155, transparent: true, opacity: 0.55 })
    );

    for (let i = 0; i < numRows; i += 1) {
      const rowColor = new THREE.Color(getEdgeColorHex(i));
      for (let j = 0; j < numCols; j += 1) {
        const x = colXs[j];
        const y = rowYs[i];
        if (fullMat[i][j]) {
          const beadMat = track(
            new THREE.MeshStandardMaterial({
              color: rowColor.clone(),
              emissive: rowColor.clone(),
              emissiveIntensity: 0.72,
              roughness: 0.18,
              metalness: 0.3,
            })
          );
          const bead = new THREE.Mesh(beadGeo, beadMat);
          bead.position.set(x, y, 0);
          this.loomPivot.add(bead);

          this.loomBeads.push({
            rowIndex: i,
            colIndex: j,
            mesh: bead,
            mat: beadMat,
            baseColor: rowColor,
            energy: 0,
          });
        } else {
          const ghost = new THREE.Mesh(ghostGeo, ghostMat);
          ghost.position.set(x, y, 0);
          this.loomPivot.add(ghost);
        }
      }
    }

    // 4. Sweeping luminous Scan Plane
    const planeW = maxX - minX + 0.35;
    const scanGroup = new THREE.Group();
    const sheetGeo = track(new THREE.PlaneGeometry(planeW, 0.22));
    const sheetMat = track(
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(0.2, 1.35, 1.9),
        transparent: true,
        opacity: 0.22,
        side: THREE.DoubleSide,
        depthWrite: false,
        toneMapped: false,
      })
    );
    const sheet = new THREE.Mesh(sheetGeo, sheetMat);
    sheet.rotation.x = Math.PI * 0.42;
    scanGroup.add(sheet);

    const beamGeo = track(
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(-planeW * 0.5, 0, 0.08),
        new THREE.Vector3(planeW * 0.5, 0, 0.08),
      ])
    );
    const beamMat = track(
      new THREE.LineBasicMaterial({
        color: new THREE.Color(0.45, 1.75, 2.3),
        transparent: true,
        opacity: 0.9,
        toneMapped: false,
      })
    );
    scanGroup.add(new THREE.Line(beamGeo, beamMat));
    scanGroup.position.y = rowYs[0] ?? 0;

    this.loomPivot.add(scanGroup);
    this.scanPlane = scanGroup;
  }

  _spawnBeatSplines(rowIndex, activeVertices) {
    if (!this.isSceneActive || !this.miniModel) return;
    this.stageGroup.updateWorldMatrix(true, true);

    const colorHex = getEdgeColorHex(rowIndex);
    for (const colIdx of activeVertices) {
      const bead = this.loomBeads.find((b) => b.rowIndex === rowIndex && b.colIndex === colIdx);
      if (!bead) continue;
      bead.energy = 1.35;

      const startWorld = bead.mesh.getWorldPosition(this._tmpVecA).clone();
      const endWorld = this.miniModel.getVertexWorldPosition(colIdx, this._tmpVecB).clone();
      // Convert into stageGroup local coordinates
      this.stageGroup.worldToLocal(startWorld);
      this.stageGroup.worldToLocal(endWorld);

      const mid = startWorld.clone().add(endWorld).multiplyScalar(0.5);
      mid.y += 0.42;
      mid.z += 0.55;

      const curve = new THREE.QuadraticBezierCurve3(startWorld, mid, endWorld);
      const geo = new THREE.BufferGeometry().setFromPoints(curve.getPoints(22));
      const mat = new THREE.LineBasicMaterial({
        color: new THREE.Color(colorHex).multiplyScalar(1.4),
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
        toneMapped: false,
      });
      const line = new THREE.Line(geo, mat);
      this.splinesGroup.add(line);
      this._activeSplines.push({ line, geo, mat, age: 0, duration: 0.62 });
    }
  }

  setHypergraph(hypergraph, { keepPlaying = false } = {}) {
    if (!hypergraph) return;
    this.currentHypergraph = hypergraph;
    this.currentSoundproofSpec = null;
    this.returnScene = this.hypergraphScene;
    this.returnLabel = '← HYPERGRAPH';
    if (this.portalLabelEl) this.portalLabelEl.textContent = this.returnLabel;
    this.isTransposed = false;
    this.loomPivot.rotation.z = 0;
    this._rebuildLoomAndMini();
    this.favoriteCrystal.setFavorited(hypergraphBookmarks.isFavorited(this.currentHypergraph));

    if (this.isSceneActive) {
      this.hud.setState({
        hypergraph: this.currentHypergraph,
        soundproofSpec: null,
        returnButtonLabel: '← Encyclopedia',
        isTransposed: this.isTransposed,
        isPlaying: hypergraphAudio.isPlaying,
      });
      if (keepPlaying) {
        hypergraphAudio.setMatrix(this._getActiveMatrix(), { preservePlayback: true });
      }
    }
  }

  /**
   * Loads ANY P8 Data Structure plugin's Canonical Soundproof IR into the 3D Acoustic Loom.
   */
  setSoundproofSpec(
    rawSpec,
    {
      sourceHypergraph = null,
      returnScene = null,
      returnLabel = '← STRUCTURES',
      returnButtonLabel = '← Structures Lab',
      keepPlaying = false,
    } = {}
  ) {
    if (!rawSpec) return;
    this.currentSoundproofSpec = normalizeSoundproofSpec(rawSpec);
    if (sourceHypergraph) {
      this.currentHypergraph = sourceHypergraph;
    } else {
      const m = soundproofSpecToIncidenceMatrix(this.currentSoundproofSpec);
      this.currentHypergraph = createHypergraphRecord({
        id: this.currentSoundproofSpec.instanceId || 'structure-soundproof',
        name: this.currentSoundproofSpec.title || 'Canonical Soundproof',
        matrix: m,
        canonicalize: false,
      });
    }
    this.returnScene = returnScene || this.structuresScene || this.hypergraphScene;
    this.returnLabel = returnLabel;
    this._returnButtonLabel = returnButtonLabel;
    if (this.portalLabelEl) this.portalLabelEl.textContent = this.returnLabel;
    this.isTransposed = false;
    this.loomPivot.rotation.z = 0;
    this._rebuildLoomAndMini();
    this.favoriteCrystal.setFavorited(hypergraphBookmarks.isFavorited(this.currentHypergraph));

    if (this.isSceneActive) {
      this.hud.setState({
        hypergraph: this.currentHypergraph,
        soundproofSpec: this._getActiveSpec(),
        returnButtonLabel: this._returnButtonLabel,
        isTransposed: this.isTransposed,
        isPlaying: hypergraphAudio.isPlaying,
      });
      if (keepPlaying) {
        hypergraphAudio.setSoundproofSpec(this._getActiveSpec(), { preservePlayback: true });
      }
    }
  }

  _toggleFavoriteCurrent() {
    const active = this._getActiveRecord();
    const target = this.isTransposed ? active : this.currentHypergraph;
    const nowFav = hypergraphBookmarks.toggleFavorite(target);
    this.favoriteCrystal.setFavorited(nowFav, { celebrate: true });
  }

  _togglePlayback() {
    audioEngine.unlock();
    const activeSpec = this._getActiveSpec();
    if (activeSpec) {
      hypergraphAudio.toggleSoundproof(activeSpec);
    } else {
      hypergraphAudio.toggle(this._getActiveMatrix());
    }
  }

  /**
   * Interactive Geometric Proof of Duality:
   * Rotates the 3D Acoustic Loom 90° while swapping playback & miniature Euler model between M and M^T!
   */
  toggleTransposeProof() {
    if (this._isTransposing) return;
    this._isTransposing = true;
    audioEngine.unlock();
    audioEngine.playConfirmChime();
    achievements.recordAcousticLoomTranspose();

    const nextTransposed = !this.isTransposed;
    const rotTarget = nextTransposed ? -Math.PI / 2 : Math.PI / 2;

    gsap.killTweensOf(this.loomPivot.rotation);
    gsap.to(this.loomPivot.rotation, {
      z: rotTarget,
      duration: 0.62,
      ease: 'power3.inOut',
      onComplete: () => {
        this.isTransposed = nextTransposed;
        this.loomPivot.rotation.z = 0;
        this._rebuildLoomAndMini();
        this.favoriteCrystal.setFavorited(
          hypergraphBookmarks.isFavorited(this.isTransposed ? this._getActiveRecord() : this.currentHypergraph)
        );
        this.hud.setState({
          hypergraph: this.currentHypergraph,
          soundproofSpec: this._getActiveSpec(),
          returnButtonLabel: this._returnButtonLabel || '← Encyclopedia',
          isTransposed: this.isTransposed,
          isPlaying: hypergraphAudio.isPlaying,
        });

        // Switch audio seamlessly to transposed dual (or start it so user hears duality!)
        const activeSpec = this._getActiveSpec();
        if (activeSpec) {
          if (hypergraphAudio.isPlaying) {
            hypergraphAudio.setSoundproofSpec(activeSpec, { preservePlayback: true });
          } else {
            hypergraphAudio.startSoundproof(activeSpec, { fromGesture: true });
          }
        } else if (hypergraphAudio.isPlaying) {
          hypergraphAudio.setMatrix(this._getActiveMatrix(), { preservePlayback: true });
        } else {
          hypergraphAudio.start(this._getActiveMatrix(), { fromGesture: true });
        }

        // Crisp settle bounce
        gsap.fromTo(
          this.loomPivot.scale,
          { x: 0.92, y: 0.92, z: 0.92 },
          {
            x: 1,
            y: 1,
            z: 1,
            duration: 0.35,
            ease: 'back.out(1.6)',
            onComplete: () => {
              this._isTransposing = false;
            },
          }
        );
      },
    });
  }

  _flyToHypergraph(navigate) {
    const targetDest = this.returnScene || this.hypergraphScene;
    if (this._isTransitioning || !targetDest || !navigate) return;
    this._isTransitioning = true;
    this.portalLabelEl.hidden = true;
    this.favoriteCrystal.hide();

    const targetPos = new THREE.Vector3();
    this.portalGroup.getWorldPosition(targetPos);
    const lookTarget = { x: 0, y: 0, z: 0 };

    gsap.killTweensOf(this.camera.position);
    const tl = gsap.timeline({
      onComplete: () => {
        this._isTransitioning = false;
        navigate(targetDest);
      },
    });
    tl.to(
      this.camera.position,
      {
        x: targetPos.x,
        y: targetPos.y,
        z: targetPos.z + 1.15,
        duration: 0.7,
        ease: 'power2.inOut',
      },
      0
    );
    tl.to(
      lookTarget,
      {
        x: targetPos.x,
        y: targetPos.y,
        z: targetPos.z,
        duration: 0.7,
        ease: 'power2.inOut',
        onUpdate: () => this.camera.lookAt(lookTarget.x, lookTarget.y, lookTarget.z),
      },
      0
    );
  }

  updateResponsiveFraming() {
    if (!this.isSceneActive || this._isTransitioning) return;

    const width = Math.max(this.viewportWidth || window.innerWidth, 1);
    const height = Math.max(this.viewportHeight || window.innerHeight, 1);
    const aspect = Math.max(width / height, 0.35);
    const tanHalfFov = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const isNarrow = width <= 900;

    const targetZ = THREE.MathUtils.clamp(
      isNarrow ? 8.8 : Math.max(this.defaultCameraZ, 4.9 / (aspect * tanHalfFov)),
      6.4,
      10.8
    );

    this.camera.position.set(0, 0, targetZ);
    this.camera.lookAt(0, 0, 0);

    const worldHalfW = targetZ * tanHalfFov * aspect;
    const worldHalfH = targetZ * tanHalfFov;

    // Shift stage left on desktop so right-hand HUD never overlaps the Loom or mini Euler model
    this.stageGroup.position.set(isNarrow ? 0 : -worldHalfW * 0.22, isNarrow ? 0.85 : 0.22, 0);
    this.loomPivot.position.set(isNarrow ? -0.6 : -0.95, 0, 0);
    this.miniEulerRig.position.set(isNarrow ? 1.85 : 2.25, 0.15, 0.15);

    const leftX = -worldHalfW * 0.78;
    this.portalGroup.position.set(leftX, -worldHalfH * 0.42, 0.25);
    this.ambientOrbGroup.position.set(leftX, 0, 0.25);
    this.favoriteCrystal.group.position.set(leftX, worldHalfH * 0.42, 0.25);
  }

  onEnter() {
    this.isSceneActive = true;
    this._isTransitioning = false;
    this._isTransposing = false;
    this.loomPivot.rotation.z = 0;

    this.viewportWidth = window.innerWidth;
    this.viewportHeight = window.innerHeight;
    this.camera.aspect = this.viewportWidth / Math.max(this.viewportHeight, 1);
    this.camera.updateProjectionMatrix();

    this._rebuildLoomAndMini();

    this.portalGroup.visible = true;
    this.portalLabelEl.hidden = false;
    this.ambientOrbGroup.visible = true;
    this.ambientOrbLabelEl.hidden = false;
    this.favoriteCrystal.setFavorited(hypergraphBookmarks.isFavorited(this.currentHypergraph));
    this.favoriteCrystal.show(this.camera);

    this.hud.mount();
    this.hud.setState({
      hypergraph: this.currentHypergraph,
      soundproofSpec: this._getActiveSpec(),
      returnButtonLabel: this._returnButtonLabel || '← Encyclopedia',
      isTransposed: this.isTransposed,
      isPlaying: hypergraphAudio.isPlaying,
    });

    this._unsubStep = hypergraphAudio.subscribeStep((rowIdx, activeVerts) => {
      this._activeRow = rowIdx;
      this._activeVertices = activeVerts;
      this.hud.setActiveRow(rowIdx);

      // Pluck active pitch strings and illuminate phase ring
      for (const s of this.loomStrings) {
        if (activeVerts.includes(s.colIndex)) s.energy = 1.0;
      }
      const ring = this.loomRings[rowIdx];
      if (ring) ring.energy = 1.0;
      this._spawnBeatSplines(rowIdx, activeVerts);
    });

    // If user already unlocked AudioContext (e.g. clicked portal from Hypergraph/Structures), start playing!
    const activeSpec = this._getActiveSpec();
    if (audioEngine.isUnlocked() && !hypergraphAudio.isPlaying) {
      if (activeSpec) hypergraphAudio.startSoundproof(activeSpec, { fromGesture: false });
      else hypergraphAudio.start(this._getActiveMatrix(), { fromGesture: false });
    } else if (hypergraphAudio.isPlaying) {
      if (activeSpec) hypergraphAudio.setSoundproofSpec(activeSpec, { preservePlayback: true });
      else hypergraphAudio.setMatrix(this._getActiveMatrix(), { preservePlayback: true });
    }

    this.updateResponsiveFraming();
    this._updatePortalLabel();
    this._updateAmbientOrbLabel();
  }

  onExit() {
    this.isSceneActive = false;
    this._isTransitioning = false;
    this._isTransposing = false;
    gsap.killTweensOf(this.loomPivot.rotation);
    gsap.killTweensOf(this.camera.position);

    this._unsubStep?.();
    this._unsubStep = null;
    hypergraphAudio.stop();

    this._clearSplines();
    this.hud.unmount();
    this.favoriteCrystal.hide();
    this.portalGroup.visible = false;
    this.portalLabelEl.hidden = true;
    this.ambientOrbGroup.visible = false;
    this.ambientOrbLabelEl.hidden = true;

    // Reset clean square preview framing for HypergraphScene's 3D render-target prism
    this.stageGroup.position.set(0, 0, 0);
    this.loomPivot.position.set(0, 0, 0);
    this.loomPivot.rotation.z = 0;
    this.camera.aspect = 1;
    this.camera.updateProjectionMatrix();
    this.camera.position.set(0, 0, this.previewCameraZ);
    this.camera.lookAt(0, 0, 0);
    document.body.style.cursor = 'default';
  }

  resize(width, height) {
    this.viewportWidth = Math.max(width || window.innerWidth, 1);
    this.viewportHeight = Math.max(height || window.innerHeight, 1);
    this.camera.aspect = this.viewportWidth / this.viewportHeight;
    this.camera.updateProjectionMatrix();
    if (this.isSceneActive) {
      this.updateResponsiveFraming();
      this._updatePortalLabel();
      this._updateAmbientOrbLabel();
      this.favoriteCrystal.updateLabelPosition(this.camera);
    }
  }

  onClick(raycaster, navigate) {
    if (!raycaster || !this.isSceneActive || this._isTransitioning) return;
    audioEngine.unlock();

    if (this.favoriteCrystal.isHit(raycaster)) {
      this.favoriteCrystal.triggerClick();
      return;
    }

    if (
      this.ambientOrbGroup.visible &&
      raycaster.intersectObject(this.ambientOrbHitTarget, false).length > 0
    ) {
      const nextOn = ambientSoundtrack.toggle({ fromGesture: true });
      audioEngine.playNote(nextOn ? NOTE_FREQUENCIES.PORTAL : NOTE_FREQUENCIES.BACK, {
        fromGesture: true,
      });
      return;
    }

    if (raycaster.intersectObject(this.portalHitTarget, false).length > 0) {
      audioEngine.playNote(NOTE_FREQUENCIES.PORTAL, { fromGesture: true });
      this._flyToHypergraph(navigate);
      return;
    }

    // Clicking anywhere on canvas toggles Loom playback if not started
    this._togglePlayback();
  }

  _updatePortalLabel() {
    if (!this.isSceneActive || !this.portalGroup.visible || this._isTransitioning) return;
    this.camera.updateMatrixWorld();
    this.portalGroup.getWorldPosition(this._worldPos);
    this._projVec.set(this._worldPos.x, this._worldPos.y - 0.68, this._worldPos.z);
    this._projVec.project(this.camera);
    if (this._projVec.z > 1) {
      this.portalLabelEl.style.opacity = '0';
      return;
    }
    const w = window.innerWidth;
    const h = window.innerHeight;
    const margin = 10;
    const halfW = Math.min(this.portalLabelEl.offsetWidth || 88, w * 0.44) * 0.5;
    const rawX = (this._projVec.x * 0.5 + 0.5) * w;
    const rawY = (-this._projVec.y * 0.5 + 0.5) * h;
    const x = THREE.MathUtils.clamp(rawX, halfW + margin, w - halfW - margin);
    const y = THREE.MathUtils.clamp(rawY, w <= 860 ? 114 : 92, h - (w <= 860 ? 164 : 96));
    this.portalLabelEl.style.opacity = '1';
    this.portalLabelEl.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, 0)`;
  }

  _updateAmbientOrbLabel() {
    if (!this.isSceneActive || !this.ambientOrbGroup.visible || this._isTransitioning) return;
    this.camera.updateMatrixWorld();
    this.ambientOrbGroup.getWorldPosition(this._worldPos);
    this._projVec.set(this._worldPos.x, this._worldPos.y - 0.56, this._worldPos.z);
    this._projVec.project(this.camera);
    if (this._projVec.z > 1) {
      this.ambientOrbLabelEl.style.opacity = '0';
      return;
    }
    const w = window.innerWidth;
    const h = window.innerHeight;
    const margin = 10;
    const halfW = Math.min(this.ambientOrbLabelEl.offsetWidth || 108, w * 0.44) * 0.5;
    const rawX = (this._projVec.x * 0.5 + 0.5) * w;
    const rawY = (-this._projVec.y * 0.5 + 0.5) * h;
    const x = THREE.MathUtils.clamp(rawX, halfW + margin, w - halfW - margin);
    const y = THREE.MathUtils.clamp(rawY, w <= 860 ? 114 : 92, h - (w <= 860 ? 164 : 96));
    this.ambientOrbLabelEl.style.opacity = '1';
    this.ambientOrbLabelEl.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, 0)`;
  }

  update(elapsedTime, deltaTime, renderer, raycaster, isActive = true) {
    const dt = Number.isFinite(deltaTime) ? THREE.MathUtils.clamp(deltaTime, -0.1, 0.1) : 0.016;
    const uiDt = Math.max(Math.abs(dt), 0.016);
    if (this.stars) this.stars.rotation.y = elapsedTime * 0.015;

    // Render live preview of HypergraphScene into the return 2-sphere portal
    if (isActive && this.hypergraphScene && this.portalGroup.visible && !this._isTransitioning) {
      renderer.setRenderTarget(this.hypergraphRenderTarget);
      renderer.clear();
      this.hypergraphScene.update(elapsedTime, deltaTime, renderer, null, false);
      renderer.setRenderTarget(null);
    }

    // Smoothly sweep Scan Plane along the hyperedge Y-axis in exact audio lockstep
    const progress = hypergraphAudio.getStepProgress();
    const { rowYs, minY, maxY } = this._loomBounds;
    if (this.scanPlane) {
      if (progress.isPlaying && rowYs.length > 0) {
        const idx = Math.min(progress.rowIndex, rowYs.length - 1);
        const curY = rowYs[idx];
        const nextY = idx + 1 < rowYs.length ? rowYs[idx + 1] : rowYs[0];
        // Dwell briefly on the row then glide smoothly toward the next row
        const glide = Math.pow(progress.stepFraction, 2.2);
        this.scanPlane.position.y = idx + 1 < rowYs.length
          ? THREE.MathUtils.lerp(curY, nextY, glide)
          : curY - glide * 0.25;
      } else {
        // Gentle idle scan sweep (great for preview portal too!)
        const t = (Math.sin(elapsedTime * 1.1) + 1) * 0.5;
        this.scanPlane.position.y = THREE.MathUtils.lerp(maxY - 0.35, minY + 0.35, t);
      }
    }

    // Vibrate active pitch strings with physical standing-wave sine displacement!
    for (const s of this.loomStrings) {
      s.energy = Math.max(0, s.energy - dt * 1.65);
      const posAttr = s.geo.getAttribute('position');
      const amp = s.energy * 0.11;
      for (let k = 0; k <= STRING_SEGMENTS; k += 1) {
        const u = k / STRING_SEGMENTS;
        const envelope = Math.sin(u * Math.PI); // pinned ends at tuning pegs
        const wave = Math.sin(u * Math.PI * 3) * Math.sin(elapsedTime * 54 + s.colIndex * 1.3);
        posAttr.setX(k, s.baseX + wave * amp * envelope);
      }
      posAttr.needsUpdate = true;

      s.mat.color.setRGB(
        0.38 + s.energy * 0.85,
        0.52 + s.energy * 1.15,
        0.72 + s.energy * 1.35
      );
      s.mat.opacity = 0.55 + s.energy * 0.45;
    }

    // Decay orbital phase ring glow
    for (const r of this.loomRings) {
      r.energy = Math.max(0, r.energy - dt * 1.8);
      r.mat.opacity = 0.32 + r.energy * 0.65;
    }

    // Animate crystal beads
    for (const b of this.loomBeads) {
      b.energy = Math.max(0, b.energy - dt * 2.2);
      b.mesh.rotation.y = elapsedTime * 0.8 + b.colIndex * 0.3;
      b.mesh.scale.setScalar(1 + b.energy * 0.55);
      b.mat.emissiveIntensity = 0.68 + b.energy * 2.1;
    }

    // Animate pulsing splines from loom -> miniature Euler model
    for (let i = this._activeSplines.length - 1; i >= 0; i -= 1) {
      const sp = this._activeSplines[i];
      sp.age += dt;
      const t = sp.age / sp.duration;
      if (t >= 1) {
        this.splinesGroup.remove(sp.line);
        sp.geo.dispose();
        sp.mat.dispose();
        this._activeSplines.splice(i, 1);
      } else {
        sp.mat.opacity = (1 - t) * 0.85;
      }
    }

    // Update miniature Euler model
    this.miniEulerRig.rotation.y = elapsedTime * 0.36;
    this.miniModel?.updateVisuals({
      elapsedTime,
      dt,
      activeRow: progress.isPlaying ? this._activeRow : -1,
      activeVertices: progress.isPlaying ? this._activeVertices : [],
      camera: this.camera,
    });

    // Subtle idle tilt on loom for 3D depth
    this.loomPivot.rotation.y = Math.sin(elapsedTime * 0.32) * 0.14;

    const favHovered = this.favoriteCrystal.update(
      uiDt,
      this.camera,
      raycaster,
      isActive,
      !this._isTransitioning
    );

    let portalHovered = false;
    let ambientOrbHovered = false;
    if (isActive && !this._isTransitioning && raycaster && !favHovered) {
      ambientOrbHovered =
        this.ambientOrbGroup.visible &&
        raycaster.intersectObject(this.ambientOrbHitTarget, false).length > 0;
      if (!ambientOrbHovered) {
        portalHovered = raycaster.intersectObject(this.portalHitTarget, false).length > 0;
      }
    }
    if (portalHovered && !this._portalHovered) {
      audioEngine.playNote(NOTE_FREQUENCIES.PORTAL);
    }
    this._portalHovered = portalHovered;
    this._ambientOrbHovered = ambientOrbHovered;
    this.portalLabelEl.classList.toggle('is-hovered', portalHovered);
    this.ambientOrbLabelEl.classList.toggle('is-hovered', ambientOrbHovered);
    this._portalHoverBlend += ((portalHovered ? 1 : 0) - this._portalHoverBlend) * Math.min(1, dt * 10);
    this._ambientOrbHoverBlend +=
      ((ambientOrbHovered ? 1 : 0) - this._ambientOrbHoverBlend) * Math.min(1, dt * 10);
    this.portalSpin.rotation.y += dt * (0.42 + this._portalHoverBlend * 1.4);
    this.portalGroup.scale.setScalar(1 + this._portalHoverBlend * 0.18);

    // Animate compact 3D Ambient Companion Orb in sync with ambientSoundtrack telemetry
    if (this.ambientOrbGroup.visible) {
      const amb = ambientSoundtrack.getVisualTelemetry();
      const spin = amb.isAudible ? 0.65 + amb.density * 0.8 : 0.22;
      this.ambientOrbCore.rotation.y += dt * spin;
      this.ambientOrbCore.rotation.x += dt * spin * 0.5;
      this.ambientOrbRingA.rotation.z += dt * (amb.isAudible ? 0.72 : 0.2);
      this.ambientOrbRingB.rotation.y -= dt * (amb.isAudible ? 0.58 : 0.16);
      const pulse = amb.isAudible ? amb.energy * 0.22 + amb.motifPulse * 0.16 : 0;
      this.ambientOrbGroup.scale.setScalar(1 + this._ambientOrbHoverBlend * 0.16 + pulse);
      this.ambientOrbCoreMat.emissiveIntensity = amb.isAudible
        ? amb.harmonicLocked
          ? 0.95 + amb.energy * 0.9
          : 0.68 + amb.energy * 0.95
        : 0.2;
      const lockedHex = amb.harmonicLocked ? 0xc084fc : 0x38bdf8;
      this.ambientOrbRingAMat.color.setHex(lockedHex);
      this.ambientOrbRingAMat.opacity = amb.isAudible ? 0.88 : 0.34;
      this.ambientOrbRingBMat.opacity = amb.isAudible ? 0.72 : 0.22;
    }

    if (isActive && !this._isTransitioning && raycaster) {
      document.body.style.cursor =
        favHovered || portalHovered || ambientOrbHovered ? 'pointer' : 'default';
    }

    if (isActive) {
      this._updatePortalLabel();
      this._updateAmbientOrbLabel();
    } else {
      renderer.render(this.scene, this.camera);
    }
  }

  dispose() {
    this.onExit();
    this._clearLoom();
    this._clearSplines();
    if (this.miniModel) this.miniModel.dispose();
    this.favoriteCrystal.dispose();
    this.hud.dispose();
    this.hypergraphRenderTarget?.dispose();
    this._unsubAmbient?.();
    if (this.portalLabelEl && this.portalLabelEl.parentNode) {
      this.portalLabelEl.parentNode.removeChild(this.portalLabelEl);
    }
    if (this.ambientOrbLabelEl && this.ambientOrbLabelEl.parentNode) {
      this.ambientOrbLabelEl.parentNode.removeChild(this.ambientOrbLabelEl);
    }
  }
}
