/**
 * GamesScene — 3D Playable Projects Hypergraph Hub (/games)
 *
 * Renders a logically ordered 3D hypergraph of playable projects inside a
 * translucent PCA ellipsoid envelope:
 *   01. Hypergraph Puzzle Portal: rotating 3D hypergraph that continuously
 *       self-animates solving canonical puzzles live inside the hub, clicking
 *       through to PuzzleHubScene (/games/puzzles).
 *   02. CLASSIFIED // PROTOTYPE 02: sealed, redacted geometric lockbox node
 *       revealing ZERO details about the unannounced project.
 *
 * Strictly uses SceneManager's EffectComposer when active and renders cleanly
 * into HomeCube's live WebGLRenderTarget when in preview mode (`isActive === false`).
 */

import * as THREE from 'three';
import gsap from 'gsap';
import { getHypergraphById } from '../math/hypergraphs.js';
import { fitPCAEllipsoid } from '../math/hypergraphLayout3D.js';
import { buildHypergraphModel } from './components/HypergraphMeshBuilder.js';
import {
  getPuzzleProgressSnapshot,
  subscribePuzzleProgress,
} from '../data/puzzleLadder.js';
import { GamesHUD } from '../ui/GamesHUD.js';
import { audioEngine, NOTE_FREQUENCIES } from '../services/audioEngine.js';

const DEMO_PUZZLE_IDS = ['e2-overlapping', 'e3-03', 'e3-29'];
const PUZZLE_NODE_POS = new THREE.Vector3(-2.12, 0.14, 0.16);
const SEALED_NODE_POS = new THREE.Vector3(2.12, -0.1, -0.14);

function createUnitRimGeometry(segs = 64) {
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

function getAestheticEmissiveScale() {
  const id =
    typeof document !== 'undefined' ? document.documentElement?.dataset?.aesthetic : 'midnight';
  if (id === 'risograph') return 0.14;
  if (id === 'atelier-light') return 0.32;
  if (id === 'blueprint') return 0.42;
  if (id === 'neon-mesh' || id === 'synthwave' || id === 'bioluminescent') return 1.3;
  return 1.0;
}

export class GamesScene {
  constructor(width, height) {
    this.sceneName = 'Games';
    this.parentScene = null;
    this.puzzleHubScene = null;
    this.onNavigate = null;
    this.onCameraFocus = null;
    this.onStateSnapshot = null;
    this.onLaunchPrivatePrototype = null;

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
    this.baseCameraZ = 7.4;
    this.camera.position.set(0, 0.25, this.baseCameraZ);
    this.camera.lookAt(0, 0, 0);

    // Studio lighting balanced across all 8 aesthetics
    this.scene.add(new THREE.AmbientLight(0xdbeafe, 0.84));
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.35);
    keyLight.position.set(5, 6, 7);
    this.scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight(0x34d399, 0.72);
    rimLight.position.set(-5, -2, -4);
    this.scene.add(rimLight);
    const accentLight = new THREE.PointLight(0x38bdf8, 1.15, 24);
    accentLight.position.set(0, 2.5, 4);
    this.scene.add(accentLight);

    this.rootGroup = new THREE.Group();
    this.scene.add(this.rootGroup);

    this._isActive = false;
    this._isTransitioning = false;
    this.selectedProjectId = 'hypergraph-puzzles';
    this._hoveredId = null;
    this._sealedPulse = 0;
    this._demoIndex = 0;
    this._demoTimer = 0;
    this._demoModel = null;
    this._projVec = new THREE.Vector3();
    this._worldPos = new THREE.Vector3();

    this._buildAmbientStars();
    this._buildHubEnvelope();
    this._buildPuzzlePortalNode();
    this._buildSealedNode();
    this._buildLabels();

    this.interactables = [this.puzzleNodeRoot, this.sealedNodeRoot];

    this.hud = new GamesHUD({
      onSelectProject: (projectId) => this.selectProject(projectId, { focusCamera: true }),
      onEnterPuzzleHub: () => this._enterPuzzleHub(),
      onLaunchPrivatePrototype: () => this.onLaunchPrivatePrototype?.(),
    });

    this._unsubProgress = subscribePuzzleProgress((snap) => {
      this.hud.setProgress(snap);
      this._syncPuzzleLabel(snap);
    });

    this.updateResponsiveFraming();
  }

  _buildAmbientStars() {
    const count = 110;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      pos[i * 3] = (Math.random() - 0.5) * 22;
      pos[i * 3 + 1] = (Math.random() - 0.5) * 14;
      pos[i * 3 + 2] = -3.5 - Math.random() * 10;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.stars = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        color: 0x64748b,
        size: 0.045,
        transparent: true,
        opacity: 0.48,
        depthWrite: false,
      })
    );
    this.scene.add(this.stars);
  }

  _buildHubEnvelope() {
    const pts = [
      [PUZZLE_NODE_POS.x, PUZZLE_NODE_POS.y, PUZZLE_NODE_POS.z],
      [SEALED_NODE_POS.x, SEALED_NODE_POS.y, SEALED_NODE_POS.z],
    ];
    const shape = fitPCAEllipsoid(pts, 0, 1.55);

    const group = new THREE.Group();
    group.position.set(shape.center[0], shape.center[1], shape.center[2]);
    if (shape.basis) {
      const b = shape.basis;
      const m4 = new THREE.Matrix4().set(
        b[0][0], b[1][0], b[2][0], 0,
        b[0][1], b[1][1], b[2][1], 0,
        b[0][2], b[1][2], b[2][2], 0,
        0, 0, 0, 1
      );
      group.quaternion.setFromRotationMatrix(m4);
    }

    this.envelopeShellMat = new THREE.MeshPhysicalMaterial({
      color: 0x34d399,
      emissive: 0x064e3b,
      emissiveIntensity: 0.18,
      roughness: 0.22,
      metalness: 0.06,
      clearcoat: 0.45,
      transparent: true,
      opacity: 0.085,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const shell = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), this.envelopeShellMat);
    shell.scale.set(shape.radii[0], shape.radii[1], shape.radii[2]);
    shell.renderOrder = 1;
    shell.raycast = () => {};
    group.add(shell);

    this.envelopeRimMat = new THREE.LineBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    });
    const rim = new THREE.LineSegments(createUnitRimGeometry(64), this.envelopeRimMat);
    rim.scale.set(shape.radii[0] * 1.006, shape.radii[1] * 1.006, shape.radii[2] * 1.006);
    rim.raycast = () => {};
    group.add(rim);

    // Directed ordered spine connecting Project 01 -> Project 02
    const curve = new THREE.CatmullRomCurve3([
      PUZZLE_NODE_POS.clone(),
      new THREE.Vector3(0, 0.36, -0.35),
      SEALED_NODE_POS.clone(),
    ]);
    const spineGeo = new THREE.BufferGeometry().setFromPoints(curve.getPoints(36));
    const spineMat = new THREE.LineDashedMaterial({
      color: 0x38bdf8,
      dashSize: 0.18,
      gapSize: 0.12,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });
    this.spineLine = new THREE.Line(spineGeo, spineMat);
    this.spineLine.computeLineDistances();
    this.spineLine.raycast = () => {};
    this.rootGroup.add(this.spineLine);

    this.envelopeGroup = group;
    this.rootGroup.add(group);
  }

  _buildPuzzlePortalNode() {
    const root = new THREE.Group();
    root.position.copy(PUZZLE_NODE_POS);

    // Outer emerald orbital ring + counter-rotating cyan solve pulse ring
    this.puzzleOuterRingMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0x34d399),
      transparent: true,
      opacity: 0.8,
      toneMapped: false,
    });
    this.puzzleOuterRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.36, 0.022, 12, 72),
      this.puzzleOuterRingMat
    );
    this.puzzleOuterRing.raycast = () => {};
    root.add(this.puzzleOuterRing);

    this.puzzleInnerRingMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0x22d3ee),
      transparent: true,
      opacity: 0.54,
      toneMapped: false,
    });
    this.puzzleInnerRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.18, 0.012, 10, 64),
      this.puzzleInnerRingMat
    );
    this.puzzleInnerRing.rotation.x = Math.PI * 0.34;
    this.puzzleInnerRing.raycast = () => {};
    root.add(this.puzzleInnerRing);

    // Expanding solve completion halo
    this.solveHaloMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0x6ee7b7),
      transparent: true,
      opacity: 0.0,
      toneMapped: false,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.solveHalo = new THREE.Mesh(new THREE.RingGeometry(1.22, 1.32, 48), this.solveHaloMat);
    this.solveHalo.raycast = () => {};
    root.add(this.solveHalo);

    // Live self-solving hypergraph model container
    this.puzzleModelPivot = new THREE.Group();
    root.add(this.puzzleModelPivot);
    this._loadDemoHypergraph(0);

    // Invisible generous hit sphere for easy clicking & touch taps
    const hitSphere = new THREE.Mesh(
      new THREE.SphereGeometry(1.42, 16, 16),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
    );
    hitSphere.userData.projectId = 'hypergraph-puzzles';
    root.add(hitSphere);

    root.userData = {
      projectId: 'hypergraph-puzzles',
      labelOffsetY: -1.72,
      hoverBlend: 0,
      labelEl: null,
    };

    this.puzzleNodeRoot = root;
    this.rootGroup.add(root);
  }

  _loadDemoHypergraph(index) {
    if (this._demoModel) {
      this.puzzleModelPivot.remove(this._demoModel.group);
      this._demoModel.dispose?.();
      this._demoModel = null;
    }
    this._demoIndex = ((index % DEMO_PUZZLE_IDS.length) + DEMO_PUZZLE_IDS.length) % DEMO_PUZZLE_IDS.length;
    const hg = getHypergraphById(DEMO_PUZZLE_IDS[this._demoIndex]);
    this._demoHg = hg;
    this._demoModel = buildHypergraphModel(hg, {
      scale: 0.56,
      interactive: false,
      vertexScale: 1.05,
    });
    this.puzzleModelPivot.add(this._demoModel.group);
  }

  _buildSealedNode() {
    const root = new THREE.Group();
    root.position.copy(SEALED_NODE_POS);

    // Dark obsidian sealed geometric core (abstract lockbox — zero thematic hints)
    const coreGeo = new THREE.DodecahedronGeometry(0.76, 0);
    this.sealedCoreMat = new THREE.MeshStandardMaterial({
      color: 0x111827,
      emissive: 0x334155,
      emissiveIntensity: 0.32,
      roughness: 0.42,
      metalness: 0.68,
    });
    this.sealedCore = new THREE.Mesh(coreGeo, this.sealedCoreMat);
    this.sealedCore.raycast = () => {};
    root.add(this.sealedCore);

    const coreEdges = new THREE.LineSegments(
      new THREE.EdgesGeometry(coreGeo),
      new THREE.LineBasicMaterial({
        color: 0x94a3b8,
        transparent: true,
        opacity: 0.62,
      })
    );
    coreEdges.scale.setScalar(1.01);
    coreEdges.raycast = () => {};
    this.sealedCore.add(coreEdges);

    // Counter-rotating cryptographic containment cages
    const cageGeo = new THREE.IcosahedronGeometry(1.16, 0);
    this.sealedCageMat = new THREE.LineBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    this.sealedCage = new THREE.LineSegments(new THREE.EdgesGeometry(cageGeo), this.sealedCageMat);
    this.sealedCage.raycast = () => {};
    root.add(this.sealedCage);

    this.sealedBandMat = new THREE.MeshBasicMaterial({
      color: 0x94a3b8,
      transparent: true,
      opacity: 0.52,
      toneMapped: false,
    });
    this.sealedBand = new THREE.Mesh(
      new THREE.TorusGeometry(1.32, 0.016, 10, 64),
      this.sealedBandMat
    );
    this.sealedBand.rotation.x = Math.PI * 0.44;
    this.sealedBand.raycast = () => {};
    root.add(this.sealedBand);

    const hitSphere = new THREE.Mesh(
      new THREE.SphereGeometry(1.36, 16, 16),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
    );
    hitSphere.userData.projectId = 'prototype-02';
    root.add(hitSphere);

    root.userData = {
      projectId: 'prototype-02',
      labelOffsetY: -1.72,
      hoverBlend: 0,
      labelEl: null,
    };

    this.sealedNodeRoot = root;
    this.rootGroup.add(root);
  }

  _buildLabels() {
    this.labelsLayer = document.createElement('div');
    this.labelsLayer.className = 'scene-labels-layer';
    this.labelsLayer.hidden = true;

    const puzLabel = document.createElement('div');
    puzLabel.className = 'portal-label portal-label--interactive portal-label--games';
    puzLabel.setAttribute('role', 'button');
    puzLabel.setAttribute('tabindex', '0');
    puzLabel.setAttribute('aria-label', 'Enter Hypergraph Puzzle Constellation');
    puzLabel.addEventListener('pointerdown', (e) => e.stopPropagation());
    puzLabel.addEventListener('click', (e) => {
      e.stopPropagation();
      this._enterPuzzleHub();
    });
    puzLabel.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        this._enterPuzzleHub();
      }
    });
    this.labelsLayer.appendChild(puzLabel);
    this.puzzleNodeRoot.userData.labelEl = puzLabel;

    const sealedLabel = document.createElement('div');
    sealedLabel.className = 'portal-label portal-label--interactive portal-label--sealed';
    sealedLabel.setAttribute('role', 'button');
    sealedLabel.setAttribute('tabindex', '0');
    sealedLabel.setAttribute('aria-label', 'Inspect CLASSIFIED PROTOTYPE 02 status');
    sealedLabel.innerHTML = `<span class="portal-label__lock" aria-hidden="true">&#x1F512;</span><span>CLASSIFIED // PROTOTYPE 02</span>`;
    sealedLabel.addEventListener('pointerdown', (e) => e.stopPropagation());
    sealedLabel.addEventListener('click', (e) => {
      e.stopPropagation();
      this._triggerSealedFeedback();
    });
    sealedLabel.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        this._triggerSealedFeedback();
      }
    });
    this.labelsLayer.appendChild(sealedLabel);
    this.sealedNodeRoot.userData.labelEl = sealedLabel;

    this._syncPuzzleLabel(getPuzzleProgressSnapshot());
    document.body.appendChild(this.labelsLayer);
  }

  _syncPuzzleLabel(snap) {
    const el = this.puzzleNodeRoot?.userData?.labelEl;
    const sealedEl = this.sealedNodeRoot?.userData?.labelEl;
    const isCompact = (this.viewportWidth || window.innerWidth) <= 640;
    if (el) {
      const s = snap || getPuzzleProgressSnapshot();
      el.innerHTML = isCompact
        ? `<span>PUZZLES &middot; ${s.solvedCount}/${s.total}</span>`
        : `<span>01 &middot; HYPERGRAPH PUZZLES &middot; ${s.solvedCount}/${s.total}</span>`;
    }
    if (sealedEl) {
      sealedEl.innerHTML = isCompact
        ? `<span class="portal-label__lock" aria-hidden="true">&#x1F512;</span><span>PROTOTYPE 02</span>`
        : `<span class="portal-label__lock" aria-hidden="true">&#x1F512;</span><span>CLASSIFIED // PROTOTYPE 02</span>`;
    }
  }

  _updateLabels() {
    if (!this._isActive || !this.labelsLayer || this.labelsLayer.hidden) return;
    this.camera.updateMatrixWorld();
    const width = window.innerWidth;
    const height = window.innerHeight;
    const margin = 12;

    for (const node of [this.puzzleNodeRoot, this.sealedNodeRoot]) {
      const el = node.userData.labelEl;
      if (!el) continue;
      node.getWorldPosition(this._worldPos);
      this._projVec.set(
        this._worldPos.x,
        this._worldPos.y + node.userData.labelOffsetY,
        this._worldPos.z
      );
      this._projVec.project(this.camera);

      if (this._projVec.z > 1 || this._isTransitioning) {
        el.style.opacity = '0';
        continue;
      }

      const rawX = (this._projVec.x * 0.5 + 0.5) * width;
      const halfW = (el.offsetWidth || 100) * 0.5;
      const x = THREE.MathUtils.clamp(rawX, halfW + margin, width - halfW - margin);
      const rawY = (-this._projVec.y * 0.5 + 0.5) * height;
      const y = THREE.MathUtils.clamp(rawY, 72, height - 96);

      el.style.opacity = '1';
      el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, 0)`;
    }
  }

  selectProject(projectId, { focusCamera = false } = {}) {
    this.selectedProjectId = projectId === 'prototype-02' ? 'prototype-02' : 'hypergraph-puzzles';
    this.hud.setSelectedProject(this.selectedProjectId);
    this.onStateSnapshot?.(this.getHistorySnapshot(), `Games · ${this.selectedProjectId}`);

    if (focusCamera && this.onCameraFocus) {
      const targetPos =
        this.selectedProjectId === 'prototype-02' ? SEALED_NODE_POS : PUZZLE_NODE_POS;
      this.onCameraFocus(
        new THREE.Vector3(targetPos.x * 0.58, targetPos.y + 0.28, this.baseCameraZ * 0.86),
        targetPos.clone().multiplyScalar(0.55),
        0.7
      );
    }
  }

  _triggerSealedFeedback() {
    this._sealedPulse = 1.0;
    audioEngine.unlock();
    // Low muted cryptographic lock pulse
    audioEngine.playNote(146.83, { fromGesture: true });
    this.selectProject('prototype-02', { focusCamera: true });
  }

  _enterPuzzleHub() {
    if (this._isTransitioning || !this.puzzleHubScene || !this.onNavigate) return;
    audioEngine.unlock();
    audioEngine.playNote(NOTE_FREQUENCIES.PUZZLE_HUB, { fromGesture: true });

    this._isTransitioning = true;
    document.body.style.cursor = 'default';
    if (this.labelsLayer) this.labelsLayer.hidden = true;

    const target = PUZZLE_NODE_POS.clone();
    const lookObj = { x: 0, y: 0, z: 0 };
    gsap.killTweensOf(this.camera.position);

    const tl = gsap.timeline({
      onComplete: () => {
        this._isTransitioning = false;
        this.onNavigate(this.puzzleHubScene);
      },
    });
    tl.to(
      this.camera.position,
      {
        x: target.x,
        y: target.y,
        z: target.z + 1.55,
        duration: 0.62,
        ease: 'power2.inOut',
      },
      0
    );
    tl.to(
      lookObj,
      {
        x: target.x,
        y: target.y,
        z: target.z,
        duration: 0.62,
        ease: 'power2.inOut',
        onUpdate: () => this.camera.lookAt(lookObj.x, lookObj.y, lookObj.z),
      },
      0
    );
  }

  updateResponsiveFraming() {
    const width = Math.max(this.viewportWidth || window.innerWidth, 1);
    const height = Math.max(this.viewportHeight || window.innerHeight, 1);
    const aspect = Math.max(width / height, 0.35);
    const tanHalfFov = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));

    const reqHalfW = 4.35;
    const reqHalfH = 2.85;
    const zW = reqHalfW / (aspect * tanHalfFov);
    const zH = reqHalfH / tanHalfFov;

    this.baseCameraZ = THREE.MathUtils.clamp(Math.max(6.8, zW, zH), 6.8, 15.5);
    if (!this._isTransitioning) {
      this.camera.position.set(0, 0.22, this.baseCameraZ);
      this.camera.lookAt(0, 0, 0);
      this.camera.updateMatrixWorld();
      this._updateLabels();
    }
  }

  getHistorySnapshot() {
    return {
      selectedProjectId: this.selectedProjectId,
      name: this.selectedProjectId === 'prototype-02' ? 'Prototype 02' : 'Puzzles',
    };
  }

  restoreHistorySnapshot(snap) {
    if (!snap) return;
    if (snap.selectedProjectId) {
      this.selectedProjectId = snap.selectedProjectId;
      this.hud.setSelectedProject(this.selectedProjectId);
    }
  }

  onEnter() {
    this._isActive = true;
    this._isTransitioning = false;
    gsap.killTweensOf(this.camera.position);

    this.viewportWidth = window.innerWidth;
    this.viewportHeight = window.innerHeight;
    this.camera.aspect = this.viewportWidth / Math.max(this.viewportHeight, 1);
    this.camera.updateProjectionMatrix();

    this._syncPuzzleLabel(getPuzzleProgressSnapshot());
    this.labelsLayer.hidden = false;
    this.hud.show();
    this.updateResponsiveFraming();
  }

  onExit() {
    this._isActive = false;
    this._isTransitioning = false;
    gsap.killTweensOf(this.camera.position);
    this.labelsLayer.hidden = true;
    this.hud.hide();
    document.body.style.cursor = 'default';
  }

  resize(width, height) {
    this.viewportWidth = Math.max(width, 1);
    this.viewportHeight = Math.max(height, 1);
    this.camera.aspect = this.viewportWidth / this.viewportHeight;
    this.camera.updateProjectionMatrix();
    this._syncPuzzleLabel(getPuzzleProgressSnapshot());
    this.updateResponsiveFraming();
  }

  onClick(raycaster) {
    if (!raycaster || this._isTransitioning) return;
    const hits = raycaster.intersectObjects(this.interactables, true);
    if (hits.length === 0) return;

    const projectId = hits[0].object?.userData?.projectId;
    if (projectId === 'hypergraph-puzzles') {
      this._enterPuzzleHub();
    } else if (projectId === 'prototype-02') {
      this._triggerSealedFeedback();
    }
  }

  update(elapsedTime, deltaTime, renderer, raycaster, isActive) {
    const dt = Number.isFinite(deltaTime) ? THREE.MathUtils.clamp(deltaTime, -0.1, 0.1) : 0.016;
    const absDt = Math.max(Math.abs(dt), 0.008);
    const emScale = getAestheticEmissiveScale();

    // 1. Continuous self-solving canonical puzzle animation inside Node 01
    this._demoTimer += absDt;
    const cycleDuration = 4.6;
    if (this._demoTimer >= cycleDuration) {
      this._demoTimer -= cycleDuration;
      this._loadDemoHypergraph(this._demoIndex + 1);
    }

    const numEdges = Math.max(1, this._demoHg?.numEdges || 1);
    const stepWindow = 3.1;
    let activeRow = -1;
    let activeVerts = [];
    let solvePulse = 0;

    if (this._demoTimer < stepWindow) {
      const phase = Math.floor((this._demoTimer / stepWindow) * numEdges);
      activeRow = Math.min(numEdges - 1, Math.max(0, phase));
      const row = this._demoHg?.matrix?.[activeRow] || [];
      for (let c = 0; c < row.length; c += 1) {
        if (row[c]) activeVerts.push(c);
      }
    } else {
      // Celebratory self-solve pulse phase
      const tSolve = (this._demoTimer - stepWindow) / (cycleDuration - stepWindow);
      solvePulse = Math.sin(Math.min(1, tSolve) * Math.PI);
    }

    this.puzzleModelPivot.rotation.y = elapsedTime * 0.48;
    this.puzzleModelPivot.rotation.x = Math.sin(elapsedTime * 0.36) * 0.22;
    this.puzzleOuterRing.rotation.z = elapsedTime * 0.32;
    this.puzzleOuterRing.rotation.y = Math.sin(elapsedTime * 0.4) * 0.25;
    this.puzzleInnerRing.rotation.z = -elapsedTime * 0.54;

    if (this.solveHalo && this.solveHaloMat) {
      const s = 1 + solvePulse * 0.22;
      this.solveHalo.scale.setScalar(s);
      this.solveHaloMat.opacity = solvePulse * 0.72 * Math.min(1, emScale + 0.25);
    }

    this._demoModel?.updateVisuals({
      elapsedTime,
      dt: absDt,
      activeRow,
      activeVertices: activeVerts,
      pulseEnergy: solvePulse * 1.15,
      camera: this.camera,
    });

    // 2. Sealed Prototype 02 lockbox idle counter-rotation & lock pulse decay
    this._sealedPulse = Math.max(0, this._sealedPulse - absDt * 1.6);
    this.sealedCore.rotation.y = -elapsedTime * 0.24;
    this.sealedCore.rotation.x = elapsedTime * 0.14;
    this.sealedCage.rotation.y = elapsedTime * 0.19;
    this.sealedCage.rotation.z = Math.sin(elapsedTime * 0.3) * 0.18;
    this.sealedBand.rotation.z = -elapsedTime * 0.35;
    this.sealedCoreMat.emissiveIntensity = (0.28 + this._sealedPulse * 0.75) * emScale;
    this.sealedCageMat.opacity = 0.38 + this._sealedPulse * 0.48;

    // 3. Hover raycasting
    let hoveredId = null;
    if (isActive && !this._isTransitioning && raycaster) {
      const hits = raycaster.intersectObjects(this.interactables, true);
      if (hits.length > 0) {
        hoveredId = hits[0].object?.userData?.projectId || null;
      }
    }

    if (hoveredId && hoveredId !== this._hoveredId) {
      audioEngine.playNote(
        hoveredId === 'hypergraph-puzzles' ? NOTE_FREQUENCIES.GAMES : 196.0
      );
    }
    this._hoveredId = hoveredId;

    for (const node of [this.puzzleNodeRoot, this.sealedNodeRoot]) {
      const isHov = node.userData.projectId === hoveredId;
      node.userData.hoverBlend += ((isHov ? 1 : 0) - node.userData.hoverBlend) * Math.min(1, absDt * 9);
      const scale = 1 + node.userData.hoverBlend * 0.1;
      node.scale.setScalar(scale);
      node.userData.labelEl?.classList.toggle('is-hovered', isHov);
    }

    if (isActive && !this._isTransitioning && raycaster) {
      document.body.style.cursor = hoveredId ? 'pointer' : 'default';
    }

    // Subtle envelope breathing
    const breath = 1 + Math.sin(elapsedTime * 1.05) * 0.012;
    this.envelopeGroup.scale.setScalar(breath);

    if (isActive) {
      this._updateLabels();
    } else {
      // Preview mode inside HomeCube's live Games portal RenderTarget
      this.camera.position.set(Math.sin(elapsedTime * 0.35) * 0.65, 0.22, 6.2);
      this.camera.lookAt(0, 0, 0);
      renderer.render(this.scene, this.camera);
    }
  }

  dispose() {
    this.onExit();
    this._unsubProgress?.();
    this._demoModel?.dispose?.();
    this.hud.dispose();
    if (this.labelsLayer && this.labelsLayer.parentNode) {
      this.labelsLayer.parentNode.removeChild(this.labelsLayer);
    }
  }
}
