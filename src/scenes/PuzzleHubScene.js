/**
 * PuzzleHubScene — 3D Hypergraph Puzzle Constellation (/games/puzzles)
 *
 * Arranges all 12 canonical puzzle stages from `src/data/puzzleLadder.js` in 3D space
 * grouped inside 4 color-coded PCA hyperedge tier envelopes (Foundations, Binary Relations,
 * 3-Edge Structures, Extremal & Venn Mastery), visually distinguishing solved (emerald),
 * strict-canonical solved (gold double-halo), next recommended (pulsing cyan), and
 * unsolved stages. Clicking any stage launches directly into HypergraphScene Puzzle Mode.
 */

import * as THREE from 'three';
import gsap from 'gsap';
import {
  computePuzzleTierEnvelopes,
  getEnrichedPuzzleStages,
  getPuzzleProgressSnapshot,
  normalizePuzzleTierFilter,
  subscribePuzzleProgress,
} from '../data/puzzleLadder.js';
import { buildHypergraphModel } from './components/HypergraphMeshBuilder.js';
import { PuzzleHubHUD } from '../ui/PuzzleHubHUD.js';
import { audioEngine, NOTE_FREQUENCIES } from '../services/audioEngine.js';

const TIER_NOTES = {
  'tier-foundations': 261.63, // C4
  'tier-binary': 329.63,      // E4
  'tier-structures': 392.0,   // G4
  'tier-extremal': 523.25,    // C5
};

function createUnitRimGeometry(segs = 56) {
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
  if (id === 'atelier-light') return 0.3;
  if (id === 'blueprint') return 0.42;
  if (id === 'neon-mesh' || id === 'synthwave' || id === 'bioluminescent') return 1.3;
  return 1.0;
}

export class PuzzleHubScene {
  constructor(width, height) {
    this.sceneName = 'PuzzleHub';
    this.parentScene = null;
    this.gamesScene = null;
    this.hypergraphScene = null;
    this.onNavigate = null;
    this.onCameraFocus = null;
    this.onStateSnapshot = null;

    this.viewportWidth = Math.max(width || window.innerWidth, 1);
    this.viewportHeight = Math.max(height || window.innerHeight, 1);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x060913);

    this.camera = new THREE.PerspectiveCamera(
      56,
      this.viewportWidth / this.viewportHeight,
      0.1,
      120
    );
    this.baseCameraZ = 10.6;
    this.camera.position.set(0, 0.42, this.baseCameraZ);
    this.camera.lookAt(0, 0.12, 0);

    // Balanced lighting
    this.scene.add(new THREE.AmbientLight(0xdbeafe, 0.85));
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.35);
    keyLight.position.set(6, 7, 8);
    this.scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight(0x22d3ee, 0.72);
    rimLight.position.set(-6, -3, -5);
    this.scene.add(rimLight);

    this.rootGroup = new THREE.Group();
    this.scene.add(this.rootGroup);

    this.stages = getEnrichedPuzzleStages();
    this.progress = getPuzzleProgressSnapshot();
    this.activeTier = 'all';
    this.selectedStageId = this.progress.nextUnsolvedId || this.stages[0].id;
    this._hoveredStageId = null;
    this._isActive = false;
    this._isTransitioning = false;

    this.tierEnvelopes = [];
    this.stageNodes = [];
    this.stageNodeById = new Map();
    this.hitTargets = [];
    this._projVec = new THREE.Vector3();
    this._worldPos = new THREE.Vector3();
    this._tmpScale = new THREE.Vector3(1, 1, 1);

    this._buildAmbientStars();
    this._buildTierEnvelopes();
    this._buildProgressionSpine();
    this._buildStageNodes();
    this._buildLabels();

    this.hud = new PuzzleHubHUD({
      onSelectTier: (tierId) => this.setTierFilter(tierId, { focusCamera: true }),
      onSelectStage: (stageId) => this.selectStage(stageId, { focusCamera: true }),
      onLaunchStage: (stageId) => this.launchStage(stageId),
      onBackToGames: () => {
        if (this.gamesScene && this.onNavigate) {
          this.onNavigate(this.gamesScene);
        }
      },
    });

    this._unsubProgress = subscribePuzzleProgress((snap) => {
      this.progress = snap;
      this._syncSolvedVisuals();
      this.hud.setState({ progress: snap });
    });

    this._syncSolvedVisuals();
    this.updateResponsiveFraming();
  }

  _buildAmbientStars() {
    const count = 140;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      pos[i * 3] = (Math.random() - 0.5) * 28;
      pos[i * 3 + 1] = (Math.random() - 0.5) * 16;
      pos[i * 3 + 2] = -4 - Math.random() * 12;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.stars = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        color: 0x64748b,
        size: 0.048,
        transparent: true,
        opacity: 0.48,
        depthWrite: false,
      })
    );
    this.scene.add(this.stars);
  }

  _buildTierEnvelopes() {
    const envelopes = computePuzzleTierEnvelopes(0.84);
    const sphereGeo = new THREE.SphereGeometry(1, 28, 20);
    const rimGeo = createUnitRimGeometry(56);

    for (const env of envelopes) {
      const group = new THREE.Group();
      const s = env.shape;
      group.position.set(s.center[0], s.center[1], s.center[2]);

      if (s.basis) {
        const b = s.basis;
        const m4 = new THREE.Matrix4().set(
          b[0][0], b[1][0], b[2][0], 0,
          b[0][1], b[1][1], b[2][1], 0,
          b[0][2], b[1][2], b[2][2], 0,
          0, 0, 0, 1
        );
        group.quaternion.setFromRotationMatrix(m4);
      }

      const shellMat = new THREE.MeshPhysicalMaterial({
        color: env.colorHex,
        emissive: env.colorHex,
        emissiveIntensity: 0.14,
        roughness: 0.25,
        metalness: 0.05,
        transparent: true,
        opacity: 0.085,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const shell = new THREE.Mesh(sphereGeo, shellMat);
      shell.scale.set(s.radii[0], s.radii[1], s.radii[2]);
      shell.renderOrder = 1;
      shell.raycast = () => {};
      group.add(shell);

      const rimMat = new THREE.LineBasicMaterial({
        color: env.colorHex,
        transparent: true,
        opacity: 0.26,
        depthWrite: false,
      });
      const rim = new THREE.LineSegments(rimGeo, rimMat);
      rim.scale.set(s.radii[0] * 1.008, s.radii[1] * 1.008, s.radii[2] * 1.008);
      rim.raycast = () => {};
      group.add(rim);

      this.rootGroup.add(group);
      this.tierEnvelopes.push({
        id: env.id,
        shortLabel: env.shortLabel,
        accent: env.accent,
        center: new THREE.Vector3(s.center[0], s.center[1], s.center[2]),
        radii: s.radii,
        group,
        shellMat,
        rimMat,
        badgeEl: null,
      });
    }
  }

  _buildProgressionSpine() {
    const pts = this.stages.map((st) => new THREE.Vector3(...st.position));
    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal', 0.4);
    const geo = new THREE.BufferGeometry().setFromPoints(curve.getPoints(120));
    const mat = new THREE.LineDashedMaterial({
      color: 0x38bdf8,
      dashSize: 0.16,
      gapSize: 0.11,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });
    this.progressionSpine = new THREE.Line(geo, mat);
    this.progressionSpine.computeLineDistances();
    this.progressionSpine.raycast = () => {};
    this.rootGroup.add(this.progressionSpine);
  }

  _buildStageNodes() {
    const cageGeo = new THREE.EdgesGeometry(new THREE.OctahedronGeometry(0.56, 0));
    const ringGeo = new THREE.TorusGeometry(0.52, 0.016, 10, 48);
    const crownGeo = new THREE.TorusGeometry(0.62, 0.012, 8, 48);
    const hitGeo = new THREE.SphereGeometry(0.62, 14, 14);

    for (const stage of this.stages) {
      const group = new THREE.Group();
      group.position.set(stage.position[0], stage.position[1], stage.position[2]);

      // Miniature live 3D hypergraph sculpture
      const modelPivot = new THREE.Group();
      const hgModel = buildHypergraphModel(stage.hypergraph, {
        scale: 0.27,
        interactive: false,
        vertexScale: 1.15,
      });
      modelPivot.add(hgModel.group);
      group.add(modelPivot);

      // Status orbital halo ring (changes color for solved / strict / next / unsolved)
      const haloMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(stage.accent),
        transparent: true,
        opacity: 0.62,
        toneMapped: false,
      });
      const haloRing = new THREE.Mesh(ringGeo, haloMat);
      haloRing.rotation.x = Math.PI * 0.42;
      haloRing.raycast = () => {};
      group.add(haloRing);

      // Strict-canonical golden crown ring (visible only when strict-solved)
      const crownMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(0xfbbf24),
        transparent: true,
        opacity: 0.85,
        toneMapped: false,
      });
      const crownRing = new THREE.Mesh(crownGeo, crownMat);
      crownRing.rotation.x = -Math.PI * 0.32;
      crownRing.visible = false;
      crownRing.raycast = () => {};
      group.add(crownRing);

      // Unsolved translucent wireframe containment cage
      const cageMat = new THREE.LineBasicMaterial({
        color: 0x64748b,
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
      });
      const cage = new THREE.LineSegments(cageGeo, cageMat);
      cage.raycast = () => {};
      group.add(cage);

      // Invisible hit target for crisp clicking & touch taps
      const hitMesh = new THREE.Mesh(
        hitGeo,
        new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
      );
      hitMesh.userData.stageId = stage.id;
      group.add(hitMesh);
      this.hitTargets.push(hitMesh);

      this.rootGroup.add(group);

      const entry = {
        stage,
        group,
        baseY: stage.position[1],
        modelPivot,
        hgModel,
        haloRing,
        haloMat,
        crownRing,
        crownMat,
        cage,
        cageMat,
        hoverBlend: 0,
        labelEl: null,
      };
      this.stageNodes.push(entry);
      this.stageNodeById.set(stage.id, entry);
    }
  }

  _buildLabels() {
    this.labelsLayer = document.createElement('div');
    this.labelsLayer.className = 'scene-labels-layer';
    this.labelsLayer.hidden = true;

    for (const entry of this.stageNodes) {
      const st = entry.stage;
      const el = document.createElement('div');
      el.className = 'portal-label portal-label--interactive puzzle-stage-label';
      el.setAttribute('role', 'button');
      el.setAttribute('tabindex', '0');
      el.setAttribute('aria-label', `Launch Stage ${st.stageNumber}: ${st.shortTitle}`);
      el.addEventListener('pointerdown', (e) => e.stopPropagation());
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        this.launchStage(st.id);
      });
      el.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          this.launchStage(st.id);
        }
      });
      this.labelsLayer.appendChild(el);
      entry.labelEl = el;
    }

    for (const env of this.tierEnvelopes) {
      const badge = document.createElement('div');
      badge.className = 'portal-label puzzle-tier-badge';
      badge.textContent = env.shortLabel;
      badge.style.setProperty('--tier-accent', env.accent);
      this.labelsLayer.appendChild(badge);
      env.badgeEl = badge;
    }

    document.body.appendChild(this.labelsLayer);
  }

  _syncSolvedVisuals() {
    const p = this.progress;
    const isCompact = (this.viewportWidth || window.innerWidth) <= 720;

    for (const entry of this.stageNodes) {
      const id = entry.stage.id;
      const solved = p.solvedSet.has(id);
      const strict = p.strictSet.has(id);
      const isNext = id === p.nextUnsolvedId && !solved;

      entry.crownRing.visible = strict;
      entry.cage.visible = !solved;

      if (strict) {
        entry.haloMat.color.setHex(0xfbbf24);
        entry.haloMat.opacity = 0.92;
      } else if (solved) {
        entry.haloMat.color.setHex(0x34d399);
        entry.haloMat.opacity = 0.88;
      } else if (isNext) {
        entry.haloMat.color.setHex(0x22d3ee);
        entry.haloMat.opacity = 0.86;
        entry.cageMat.color.setHex(0x38bdf8);
        entry.cageMat.opacity = 0.45;
      } else {
        entry.haloMat.color.set(entry.stage.accent);
        entry.haloMat.opacity = 0.42;
        entry.cageMat.color.setHex(0x64748b);
        entry.cageMat.opacity = 0.34;
      }

      const el = entry.labelEl;
      if (el) {
        el.classList.toggle('is-solved', solved);
        el.classList.toggle('is-strict', strict);
        el.classList.toggle('is-next', isNext);
        const prefix = strict ? '★ ' : solved ? '✓ ' : '';
        const num = String(entry.stage.stageNumber).padStart(2, '0');
        el.textContent = isCompact ? `${prefix}${num}` : `${prefix}${num} · ${entry.stage.shortTitle}`;
      }
    }
  }

  _updateLabels() {
    if (!this._isActive || !this.labelsLayer || this.labelsLayer.hidden) return;
    this.camera.updateMatrixWorld();
    const width = window.innerWidth;
    const height = window.innerHeight;
    const margin = 10;

    for (const entry of this.stageNodes) {
      const el = entry.labelEl;
      if (!el) continue;

      const matchesTier =
        this.activeTier === 'all' || entry.stage.tierId === this.activeTier;

      entry.group.getWorldPosition(this._worldPos);
      this._projVec.set(this._worldPos.x, this._worldPos.y - 0.72, this._worldPos.z);
      this._projVec.project(this.camera);

      if (this._projVec.z > 1 || this._isTransitioning || !matchesTier) {
        el.style.opacity = '0';
        el.style.pointerEvents = 'none';
        continue;
      }

      const rawX = (this._projVec.x * 0.5 + 0.5) * width;
      const halfW = Math.min(el.offsetWidth || 64, width * 0.38) * 0.5;
      const x = THREE.MathUtils.clamp(rawX, halfW + margin, width - halfW - margin);
      const rawY = (-this._projVec.y * 0.5 + 0.5) * height;
      const y = THREE.MathUtils.clamp(rawY, 68, height - 92);

      el.style.opacity = '1';
      el.style.pointerEvents = 'auto';
      el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, 0)`;
    }

    for (const env of this.tierEnvelopes) {
      const el = env.badgeEl;
      if (!el) continue;
      const matches = this.activeTier === 'all' || env.id === this.activeTier;
      this._projVec.set(
        env.center.x,
        env.center.y + Math.max(1.45, env.radii[1] * 0.82),
        env.center.z
      );
      this._projVec.project(this.camera);

      if (this._projVec.z > 1 || this._isTransitioning || !matches) {
        el.style.opacity = '0';
        continue;
      }

      const rawX = (this._projVec.x * 0.5 + 0.5) * width;
      const halfW = Math.min(el.offsetWidth || 72, width * 0.4) * 0.5;
      const x = THREE.MathUtils.clamp(rawX, halfW + margin, width - halfW - margin);
      const rawY = (-this._projVec.y * 0.5 + 0.5) * height;
      const y = THREE.MathUtils.clamp(rawY, 72, height - 98);

      el.style.opacity = '0.86';
      el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%)`;
    }
  }

  setTierFilter(tierId, { focusCamera = false } = {}) {
    this.activeTier = normalizePuzzleTierFilter(tierId);
    const firstInTier =
      this.activeTier === 'all'
        ? this.stages.find((s) => s.id === this.selectedStageId) || this.stages[0]
        : this.stages.find((s) => s.tierId === this.activeTier) || this.stages[0];
    this.selectedStageId = firstInTier.id;

    this.hud.setState({ tier: this.activeTier, stageId: this.selectedStageId });
    this.onStateSnapshot?.(this.getHistorySnapshot(), `Puzzles · ${this.activeTier}`);

    if (focusCamera && this.onCameraFocus) {
      if (this.activeTier === 'all') {
        this.onCameraFocus(
          new THREE.Vector3(0, 0.42, this.baseCameraZ),
          new THREE.Vector3(0, 0.12, 0),
          0.72
        );
      } else {
        const env = this.tierEnvelopes.find((e) => e.id === this.activeTier);
        if (env) {
          this.onCameraFocus(
            new THREE.Vector3(env.center.x, env.center.y + 0.35, env.center.z + 5.2),
            env.center.clone(),
            0.72
          );
        }
      }
    }
  }

  selectStage(stageId, { focusCamera = false } = {}) {
    const entry = this.stageNodeById.get(stageId);
    if (!entry) return;
    this.selectedStageId = stageId;
    this.hud.setState({ stageId });
    this.onStateSnapshot?.(this.getHistorySnapshot(), `Puzzles · ${entry.stage.shortTitle}`);

    if (focusCamera && this.onCameraFocus) {
      const p = entry.group.position;
      this.onCameraFocus(
        new THREE.Vector3(p.x * 0.82, p.y + 0.32, p.z + 4.8),
        p.clone(),
        0.65
      );
    }
  }

  launchStage(stageId) {
    if (this._isTransitioning || !this.hypergraphScene || !this.onNavigate) return;
    const entry = this.stageNodeById.get(stageId);
    if (!entry) return;

    this.selectedStageId = stageId;
    audioEngine.unlock();
    audioEngine.playNote(TIER_NOTES[entry.stage.tierId] || NOTE_FREQUENCIES.PUZZLE_HUB, {
      fromGesture: true,
    });

    this._isTransitioning = true;
    document.body.style.cursor = 'default';
    if (this.labelsLayer) this.labelsLayer.hidden = true;

    const target = entry.group.position.clone();
    const lookObj = { x: 0, y: 0.12, z: 0 };
    gsap.killTweensOf(this.camera.position);

    const tl = gsap.timeline({
      onComplete: () => {
        this._isTransitioning = false;
        this.hypergraphScene.openPuzzleStage?.(stageId, { returnToHub: true });
        this.onNavigate(this.hypergraphScene);
      },
    });
    tl.to(
      this.camera.position,
      {
        x: target.x,
        y: target.y,
        z: target.z + 1.4,
        duration: 0.56,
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
        duration: 0.56,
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

    const reqHalfW = 5.8;
    const reqHalfH = 3.2;
    const zW = reqHalfW / (aspect * tanHalfFov);
    const zH = reqHalfH / tanHalfFov;

    this.baseCameraZ = THREE.MathUtils.clamp(Math.max(8.8, zW, zH), 8.8, 19.5);
    if (!this._isTransitioning) {
      this.camera.position.set(0, 0.42, this.baseCameraZ);
      this.camera.lookAt(0, 0.12, 0);
      this.camera.updateMatrixWorld();
      this._updateLabels();
    }
  }

  getHistorySnapshot() {
    const st = this.stageNodeById.get(this.selectedStageId)?.stage;
    return {
      tier: this.activeTier,
      stageId: this.selectedStageId,
      name: st ? st.shortTitle : 'Constellation',
    };
  }

  restoreHistorySnapshot(snap) {
    if (!snap) return;
    if (snap.tier) this.activeTier = normalizePuzzleTierFilter(snap.tier);
    if (snap.stageId && this.stageNodeById.has(snap.stageId)) {
      this.selectedStageId = snap.stageId;
    }
    this.hud.setState({ tier: this.activeTier, stageId: this.selectedStageId });
  }

  onEnter() {
    this._isActive = true;
    this._isTransitioning = false;
    gsap.killTweensOf(this.camera.position);

    this.viewportWidth = window.innerWidth;
    this.viewportHeight = window.innerHeight;
    this.camera.aspect = this.viewportWidth / Math.max(this.viewportHeight, 1);
    this.camera.updateProjectionMatrix();

    this.progress = getPuzzleProgressSnapshot();
    this._syncSolvedVisuals();
    this.labelsLayer.hidden = false;
    this.hud.setState({
      tier: this.activeTier,
      stageId: this.selectedStageId,
      progress: this.progress,
    });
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
    this._syncSolvedVisuals();
    this.updateResponsiveFraming();
  }

  onClick(raycaster) {
    if (!raycaster || this._isTransitioning) return;
    const hits = raycaster.intersectObjects(this.hitTargets, false);
    if (hits.length === 0) return;
    const stageId = hits[0].object?.userData?.stageId;
    if (stageId) {
      this.launchStage(stageId);
    }
  }

  update(elapsedTime, deltaTime, renderer, raycaster, isActive) {
    const dt = Number.isFinite(deltaTime) ? THREE.MathUtils.clamp(deltaTime, -0.1, 0.1) : 0.016;
    const absDt = Math.max(Math.abs(dt), 0.008);
    const emScale = getAestheticEmissiveScale();

    let hoveredStageId = null;
    if (isActive && !this._isTransitioning && raycaster) {
      const hits = raycaster.intersectObjects(this.hitTargets, false);
      if (hits.length > 0) {
        const candId = hits[0].object?.userData?.stageId;
        const cand = this.stageNodeById.get(candId);
        if (cand && (this.activeTier === 'all' || cand.stage.tierId === this.activeTier)) {
          hoveredStageId = candId;
        }
      }
    }

    if (hoveredStageId && hoveredStageId !== this._hoveredStageId) {
      const st = this.stageNodeById.get(hoveredStageId)?.stage;
      audioEngine.playNote(TIER_NOTES[st?.tierId] || NOTE_FREQUENCIES.PUZZLE_HUB);
    }
    this._hoveredStageId = hoveredStageId;

    for (let i = 0; i < this.stageNodes.length; i += 1) {
      const entry = this.stageNodes[i];
      const id = entry.stage.id;
      const matchesTier =
        this.activeTier === 'all' || entry.stage.tierId === this.activeTier;
      const isHovered = id === hoveredStageId;
      const isSelected = id === this.selectedStageId;
      const isNext = id === this.progress.nextUnsolvedId && !this.progress.solvedSet.has(id);

      entry.hoverBlend += ((isHovered ? 1 : 0) - entry.hoverBlend) * Math.min(1, absDt * 9);

      const floatOffset = Math.sin(elapsedTime * 1.15 + i * 0.72) * 0.08;
      entry.group.position.y = entry.baseY + floatOffset;

      const baseScale = matchesTier ? (isSelected ? 1.12 : 1.0) : 0.64;
      const targetScale = baseScale + entry.hoverBlend * 0.18;
      this._tmpScale.setScalar(targetScale);
      entry.group.scale.lerp(this._tmpScale, Math.min(1, absDt * 10));

      entry.modelPivot.rotation.y = elapsedTime * (0.38 + (i % 3) * 0.09) + i * 0.4;
      entry.modelPivot.rotation.x = Math.sin(elapsedTime * 0.32 + i) * 0.16;
      entry.haloRing.rotation.z = elapsedTime * (isNext ? 0.85 : 0.36);
      if (entry.crownRing.visible) {
        entry.crownRing.rotation.z = -elapsedTime * 0.48;
      }
      if (entry.cage.visible) {
        entry.cage.rotation.y = -elapsedTime * 0.22;
      }

      if (isNext) {
        const pulse = 1 + Math.sin(elapsedTime * 3.4) * 0.09;
        entry.haloRing.scale.setScalar(pulse);
      } else {
        entry.haloRing.scale.setScalar(1);
      }

      entry.labelEl?.classList.toggle('is-hovered', isHovered || isSelected);
    }

    for (const env of this.tierEnvelopes) {
      const matches = this.activeTier === 'all' || env.id === this.activeTier;
      const targetOpacity = matches ? 0.085 : 0.02;
      env.shellMat.opacity += (targetOpacity - env.shellMat.opacity) * Math.min(1, absDt * 7);
      env.shellMat.emissiveIntensity = (matches ? 0.14 : 0.03) * emScale;
      env.rimMat.opacity += ((matches ? 0.28 : 0.06) - env.rimMat.opacity) * Math.min(1, absDt * 7);
    }

    if (isActive && !this._isTransitioning && raycaster) {
      document.body.style.cursor = hoveredStageId ? 'pointer' : 'default';
    }

    if (isActive) {
      this._updateLabels();
    } else {
      renderer.render(this.scene, this.camera);
    }
  }

  dispose() {
    this.onExit();
    this._unsubProgress?.();
    for (const entry of this.stageNodes) {
      entry.hgModel?.dispose?.();
    }
    this.hud.dispose();
    if (this.labelsLayer && this.labelsLayer.parentNode) {
      this.labelsLayer.parentNode.removeChild(this.labelsLayer);
    }
  }
}
