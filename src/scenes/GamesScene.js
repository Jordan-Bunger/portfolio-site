/**
 * GamesScene — 5-Node 3D Playable Projects Hypergraph Hub (/games) (P11.2)
 *
 * Renders an interactive 5-portal 3D playable projects constellation inside a
 * translucent PCA ellipsoid envelope:
 *   01. Hypergraph Puzzles     (/games/puzzles)             — live self-solving 3D hypergraph
 *   02. Silicate // Underfluid (/games/silicate-underfluid) — abyssal crystal + cavitation rings
 *   03. DFA Builder            (/games/dfa-builder)         — orbiting automaton state ring
 *   04. Game of Life           (/games/cellular-challenges) — 3D animated voxel glider cluster
 *   05. Nash Equilibrium Duel  (/games/nash-duel)           — luminous 3D payoff simplex prism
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
import { GAMES_ROSTER, GamesHUD } from '../ui/GamesHUD.js';
import { audioEngine, NOTE_FREQUENCIES } from '../services/audioEngine.js';
import { a11yService } from '../services/a11yService.js';

const DEMO_PUZZLE_IDS = ['e2-overlapping', 'e3-03', 'e3-29'];

const NODE_LAYOUT = Object.freeze([
  { id: 'hypergraph-puzzles', pos: [-2.85, 0.72, 0.35], hex: 0x34d399, label: '01 · HYPERGRAPH PUZZLES' },
  { id: 'silicate-underfluid', pos: [0.0, 1.05, 0.78], hex: 0x22d3ee, label: '02 · SILICATE // UNDERFLUID' },
  { id: 'dfa-builder', pos: [2.85, 0.72, 0.35], hex: 0x38bdf8, label: '03 · DFA BUILDER' },
  { id: 'cellular-challenges', pos: [-1.75, -1.25, -0.25], hex: 0xa78bfa, label: '04 · GAME OF LIFE' },
  { id: 'nash-duel', pos: [1.75, -1.25, -0.25], hex: 0xfb7185, label: '05 · NASH DUEL' },
]);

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

function makeSubBloomSprite(text, colorHex) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 420;
  c.height = 72;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.font = '800 26px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 7;
    ctx.strokeStyle = 'rgba(4, 8, 18, 0.94)';
    ctx.strokeText(text, 210, 32, 400);
    ctx.fillStyle = '#dce6f2';
    ctx.fillText(text, 210, 32, 400);
    ctx.fillStyle = `#${colorHex.toString(16).padStart(6, '0')}`;
    ctx.fillRect(110, 58, 200, 4);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: tex,
      color: new THREE.Color(0.78, 0.8, 0.82),
      transparent: true,
      depthWrite: false,
    })
  );
  sp.scale.set(2.05, 0.35, 1);
  sp.raycast = () => {};
  return sp;
}

export class GamesScene {
  constructor(width, height) {
    this.sceneName = 'Games';
    this.parentScene = null;
    this.puzzleHubScene = null;
    this.arcadeScene = null;
    this.onNavigate = null;
    this.onLaunchSilicate = null;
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
    this.baseCameraZ = 8.4;
    this.camera.position.set(0, 0.25, this.baseCameraZ);
    this.camera.lookAt(0, 0, 0);

    this.scene.add(new THREE.AmbientLight(0xdbeafe, 0.85));
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.4);
    keyLight.position.set(5, 6, 7);
    this.scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight(0x34d399, 0.72);
    rimLight.position.set(-5, -2, -4);
    this.scene.add(rimLight);
    const accentLight = new THREE.PointLight(0x38bdf8, 1.2, 26);
    accentLight.position.set(0, 2.5, 4);
    this.scene.add(accentLight);

    this.rootGroup = new THREE.Group();
    this.scene.add(this.rootGroup);

    this._isActive = false;
    this._isTransitioning = false;
    this.selectedProjectId = 'hypergraph-puzzles';
    this._hoveredId = null;
    this._demoIndex = 0;
    this._demoTimer = 0;
    this._demoModel = null;
    this._nodeEntries = [];
    this._hitTargets = [];
    this._lastClickMeta = { id: null, time: 0 };

    this._buildAmbientStars();
    this._buildHubEnvelope();
    this._buildConstellationNodes();

    this.hud = new GamesHUD({
      onSelectProject: (projectId) => this.selectProject(projectId, { focusCamera: false }),
      onEnterPuzzleHub: () => this._enterPuzzleHub(),
      onLaunchSilicate: () => this._launchSilicate(),
      onLaunchArcade: (mode) => this._launchArcade(mode),
      onLaunchDailyGauntlet: () => this._launchArcade('daily-challenge'),
      onLaunchPrivatePrototype: () => this.onLaunchPrivatePrototype?.(),
    });

    this._unsubProgress = subscribePuzzleProgress((snap) => {
      this.hud.setProgress(snap);
    });

    this.updateResponsiveFraming();
  }

  _buildAmbientStars() {
    const count = 120;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      pos[i * 3] = (Math.random() - 0.5) * 24;
      pos[i * 3 + 1] = (Math.random() - 0.5) * 16;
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
    const pts = NODE_LAYOUT.map((n) => n.pos);
    const shape = fitPCAEllipsoid(pts, 0, 1.38);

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
      emissiveIntensity: 0.16,
      roughness: 0.22,
      metalness: 0.06,
      clearcoat: 0.42,
      transparent: true,
      opacity: 0.075,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const shell = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), this.envelopeShellMat);
    shell.scale.set(shape.radii[0], shape.radii[1], shape.radii[2]);
    shell.raycast = () => {};
    group.add(shell);

    this.envelopeRimMat = new THREE.LineBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.26,
      depthWrite: false,
    });
    const rim = new THREE.LineSegments(createUnitRimGeometry(64), this.envelopeRimMat);
    rim.scale.set(shape.radii[0] * 1.006, shape.radii[1] * 1.006, shape.radii[2] * 1.006);
    rim.raycast = () => {};
    group.add(rim);

    // Constellation filament loop linking all 5 portals
    const loopPts = NODE_LAYOUT.map((n) => new THREE.Vector3(...n.pos));
    loopPts.push(new THREE.Vector3(...NODE_LAYOUT[0].pos));
    const spine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(loopPts),
      new THREE.LineBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.24,
        depthWrite: false,
      })
    );
    spine.raycast = () => {};
    this.rootGroup.add(spine);
    this.rootGroup.add(group);
  }

  _buildConstellationNodes() {
    const hitGeo = new THREE.SphereGeometry(1.12, 12, 10);
    const hitMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });

    for (let idx = 0; idx < NODE_LAYOUT.length; idx += 1) {
      const cfg = NODE_LAYOUT[idx];
      const root = new THREE.Group();
      root.position.set(cfg.pos[0], cfg.pos[1], cfg.pos[2]);

      const col = new THREE.Color(cfg.hex);
      const outerRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.95, 0.022, 10, 56),
        new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.78 })
      );
      outerRing.raycast = () => {};
      root.add(outerRing);

      const emblem = new THREE.Group();
      if (cfg.id === 'hypergraph-puzzles') {
        this._puzzleModelSlot = emblem;
        this._mountDemoHypergraph(0);
      } else if (cfg.id === 'silicate-underfluid') {
        // Abyssal silicate crystal core + dual counter-rotating cavitation rings
        const core = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.52, 0),
          new THREE.MeshStandardMaterial({
            color: 0x0e7490,
            emissive: 0x22d3ee,
            emissiveIntensity: 0.55,
            roughness: 0.18,
            metalness: 0.35,
          })
        );
        core.scale.set(0.85, 1.32, 0.85);
        const cavRing = new THREE.Mesh(
          new THREE.TorusGeometry(0.72, 0.028, 10, 48),
          new THREE.MeshBasicMaterial({ color: 0x5eead4, transparent: true, opacity: 0.85 })
        );
        cavRing.rotation.x = Math.PI * 0.42;
        emblem.add(core, cavRing);
      } else if (cfg.id === 'dfa-builder') {
        const sGeo = new THREE.SphereGeometry(0.16, 14, 12);
        const sMat = new THREE.MeshStandardMaterial({
          color: 0x38bdf8,
          emissive: 0x0284c7,
          emissiveIntensity: 0.5,
        });
        for (let i = 0; i < 3; i += 1) {
          const a = (i / 3) * Math.PI * 2;
          const m = new THREE.Mesh(sGeo, sMat);
          m.position.set(Math.cos(a) * 0.44, Math.sin(a) * 0.44, 0);
          emblem.add(m);
        }
        const acceptHalo = new THREE.Mesh(
          new THREE.TorusGeometry(0.24, 0.02, 8, 28),
          new THREE.MeshBasicMaterial({ color: 0xfbbf24 })
        );
        acceptHalo.position.set(0.44, 0, 0);
        emblem.add(acceptHalo);
      } else if (cfg.id === 'cellular-challenges') {
        const vGeo = new THREE.BoxGeometry(0.2, 0.2, 0.2);
        const vMat = new THREE.MeshStandardMaterial({
          color: 0xa78bfa,
          emissive: 0x7c3aed,
          emissiveIntensity: 0.5,
        });
        // Classic 5-cell glider pattern in 3D
        const coords = [
          [0, 0.26, 0],
          [0.26, 0, 0],
          [-0.26, -0.26, 0],
          [0, -0.26, 0],
          [0.26, -0.26, 0],
        ];
        for (const [vx, vy, vz] of coords) {
          const v = new THREE.Mesh(vGeo, vMat);
          v.position.set(vx, vy, vz);
          emblem.add(v);
        }
      } else {
        // Nash Duel payoff prism + simplex
        const prism = new THREE.Mesh(
          new THREE.TetrahedronGeometry(0.54, 0),
          new THREE.MeshStandardMaterial({
            color: 0xfb7185,
            emissive: 0xe11d48,
            emissiveIntensity: 0.48,
            roughness: 0.25,
          })
        );
        const wire = new THREE.LineSegments(
          new THREE.EdgesGeometry(new THREE.TetrahedronGeometry(0.66, 0)),
          new THREE.LineBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.8 })
        );
        emblem.add(prism, wire);
      }
      emblem.traverse((o) => {
        o.raycast = () => {};
      });
      root.add(emblem);

      const label = makeSubBloomSprite(cfg.label, cfg.hex);
      if (label) {
        label.position.set(0, -1.24, 0);
        root.add(label);
      }

      const hit = new THREE.Mesh(hitGeo, hitMat);
      hit.userData = { projectId: cfg.id };
      root.add(hit);
      this._hitTargets.push(hit);

      this.rootGroup.add(root);
      this._nodeEntries.push({
        id: cfg.id,
        root,
        outerRing,
        emblem,
        baseY: cfg.pos[1],
        phase: idx * 0.9,
      });
    }
  }

  _mountDemoHypergraph(idx) {
    if (!this._puzzleModelSlot) return;
    if (this._demoModel) {
      this._puzzleModelSlot.remove(this._demoModel.group);
      this._demoModel.dispose?.();
      this._demoModel = null;
    }
    const hg = getHypergraphById(DEMO_PUZZLE_IDS[idx % DEMO_PUZZLE_IDS.length]);
    if (!hg) return;
    this._demoModel = buildHypergraphModel(hg, { scale: 0.56, interactive: false });
    this._demoModel.group.traverse((o) => {
      o.raycast = () => {};
    });
    this._puzzleModelSlot.add(this._demoModel.group);
  }

  selectProject(projectId, { silent = false } = {}) {
    if (!GAMES_ROSTER.some((g) => g.id === projectId)) return;
    this.selectedProjectId = projectId;
    this.hud.setSelectedProject(projectId);
    if (!silent) {
      this.onStateSnapshot?.(this.getHistorySnapshot(), 'Games Hub');
    }
  }

  _enterPuzzleHub() {
    if (this.puzzleHubScene && this.onNavigate) {
      audioEngine.unlock();
      audioEngine.playNote(NOTE_FREQUENCIES.PORTAL, { fromGesture: true });
      this.onNavigate(this.puzzleHubScene);
    }
  }

  _launchSilicate() {
    audioEngine.unlock();
    audioEngine.playNote(NOTE_FREQUENCIES.PORTAL, { fromGesture: true });
    this.onLaunchSilicate?.();
  }

  _launchArcade(mode) {
    if (this.arcadeScene && this.onNavigate) {
      audioEngine.unlock();
      audioEngine.playNote(NOTE_FREQUENCIES.PORTAL, { fromGesture: true });
      this.arcadeScene.setMode(mode, { silent: true });
      this.onNavigate(this.arcadeScene);
    }
  }

  _launchById(projectId) {
    if (projectId === 'hypergraph-puzzles') this._enterPuzzleHub();
    else if (projectId === 'silicate-underfluid') this._launchSilicate();
    else this._launchArcade(projectId);
  }

  getHistorySnapshot() {
    return { selectedProjectId: this.selectedProjectId };
  }

  restoreHistorySnapshot(snap) {
    if (snap?.selectedProjectId) {
      this.selectProject(snap.selectedProjectId, { silent: true });
    }
  }

  updateResponsiveFraming() {
    const w = Math.max(this.viewportWidth || window.innerWidth, 1);
    const h = Math.max(this.viewportHeight || window.innerHeight, 1);
    const aspect = Math.max(w / h, 0.35);
    const targetZ = THREE.MathUtils.clamp(this.baseCameraZ / Math.min(aspect, 1.25), 7.8, 12.6);
    this.camera.position.set(0, 0.2, targetZ);
    this.camera.lookAt(0, 0, 0);
    const shiftX = w > 860 ? -0.95 : 0;
    this.rootGroup.position.set(shiftX, 0.1, 0);
  }

  onEnter() {
    this._isActive = true;
    this.viewportWidth = window.innerWidth;
    this.viewportHeight = window.innerHeight;
    this.camera.aspect = this.viewportWidth / Math.max(this.viewportHeight, 1);
    this.camera.updateProjectionMatrix();
    this.updateResponsiveFraming();
    this.hud.show();
    this.hud.setProgress(getPuzzleProgressSnapshot());
  }

  onExit() {
    this._isActive = false;
    this.hud.hide();
    document.body.style.cursor = 'default';
    // Reset centered framing for HomeCube preview
    this.rootGroup.position.set(0, 0, 0);
    this.camera.position.set(0, 0.25, 7.6);
    this.camera.lookAt(0, 0, 0);
  }

  resize(width, height) {
    this.viewportWidth = Math.max(width || window.innerWidth, 1);
    this.viewportHeight = Math.max(height || window.innerHeight, 1);
    this.camera.aspect = this.viewportWidth / this.viewportHeight;
    this.camera.updateProjectionMatrix();
    this.updateResponsiveFraming();
  }

  onClick(raycaster) {
    if (!this._isActive || !raycaster) return;
    const hits = raycaster.intersectObjects(this._hitTargets, false);
    if (hits.length === 0) return;
    const id = hits[0].object?.userData?.projectId;
    if (!id) return;

    audioEngine.unlock();
    audioEngine.playNote(NOTE_FREQUENCIES.PORTAL, { fromGesture: true });

    const now = performance.now();
    const isLaunch =
      id === this.selectedProjectId ||
      (this._lastClickMeta.id === id && now - this._lastClickMeta.time < 550);
    this._lastClickMeta = { id, time: now };
    if (isLaunch) {
      this._launchById(id);
    } else {
      this.selectProject(id);
    }
  }

  update(elapsedTime, delta, renderer, raycaster, isActive) {
    const dt = Number.isFinite(delta) ? THREE.MathUtils.clamp(delta, -0.1, 0.1) : 0.016;
    const uiDt = Math.max(Math.abs(dt), 0.016);
    const reduced = a11yService.isReducedMotion();

    if (this.stars && !reduced) {
      this.stars.rotation.y = elapsedTime * 0.014;
    }

    this._demoTimer += uiDt;
    if (this._demoTimer >= 5.5) {
      this._demoTimer = 0;
      this._demoIndex = (this._demoIndex + 1) % DEMO_PUZZLE_IDS.length;
      this._mountDemoHypergraph(this._demoIndex);
    }

    let nextHover = null;
    if (isActive && raycaster) {
      const hits = raycaster.intersectObjects(this._hitTargets, false);
      if (hits.length > 0) nextHover = hits[0].object?.userData?.projectId || null;
      document.body.style.cursor = nextHover ? 'pointer' : 'default';
    }
    if (nextHover && nextHover !== this._hoveredId) {
      audioEngine.playNote(NOTE_FREQUENCIES.PORTAL * 1.1);
    }
    this._hoveredId = nextHover;

    for (const entry of this._nodeEntries) {
      const isSel = entry.id === this.selectedProjectId;
      const isHov = entry.id === this._hoveredId;
      const s = isHov ? 1.18 : isSel ? 1.1 : 0.96;
      entry.root.scale.lerp(new THREE.Vector3(s, s, s), Math.min(1, uiDt * 8));
      if (!reduced) {
        entry.root.position.y = entry.baseY + Math.sin(elapsedTime * 1.3 + entry.phase) * 0.08;
        entry.outerRing.rotation.z += uiDt * (isHov ? 1.1 : 0.35);
        entry.outerRing.rotation.x = Math.sin(elapsedTime * 0.6 + entry.phase) * 0.35;
        entry.emblem.rotation.y += uiDt * (isHov ? 1.25 : 0.55);
      }
    }

    if (!isActive && renderer) {
      this.rootGroup.rotation.y = elapsedTime * 0.22;
      renderer.render(this.scene, this.camera);
    } else {
      this.rootGroup.rotation.y += (0 - this.rootGroup.rotation.y) * Math.min(1, uiDt * 5);
    }
  }

  dispose() {
    this.onExit();
    this._unsubProgress?.();
    this._demoModel?.dispose?.();
    this.hud.dispose();
  }
}
