/**
 * ArcadeScene — Unified Parameterized 3D Math & CS Mini-Games & Daily Gauntlet Scene (P11.2)
 *
 * Hosts 4 clean SPA routes inside a single lightweight SceneManager scene:
 *   - `/games/dfa-builder`         (6 progressive DFA Builder stages)
 *   - `/games/cellular-challenges` (6 progressive Game of Life / Cellular Automata stages)
 *   - `/games/nash-duel`           (6 progressive Nash Equilibrium Duel stages)
 *   - `/games/daily-challenge`     (UTC-seeded 3-Stage Daily Timed Gauntlet: DFA → Cellular → Nash)
 */

import * as THREE from 'three';
import gsap from 'gsap';
import {
  CELLULAR_GRID_SIZE,
  CELLULAR_STAGES,
  DFA_STAGES,
  NASH_STAGES,
  arcadeStore,
  createEmptyGrid,
  evaluateCellularStage,
  evaluateDfaStage,
  evaluateNashSubmission,
  getDailyGauntlet,
  getUtcDateKey,
} from '../math/arcade/arcadeEngines.js';
import { ArcadeHUD } from '../ui/ArcadeHUD.js';
import { audioEngine, NOTE_FREQUENCIES } from '../services/audioEngine.js';
import { achievements } from '../services/achievements.js';
import { a11yService } from '../services/a11yService.js';

function cloneDfa(dfa) {
  return {
    start: dfa.start,
    states: dfa.states.map((s) => ({ ...s })),
  };
}

function makeSpriteText(text, accent = '#38bdf8', track) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.font = '800 32px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 7;
    ctx.strokeStyle = 'rgba(4, 8, 18, 0.94)';
    ctx.strokeText(String(text), 128, 32, 240);
    ctx.fillStyle = accent;
    ctx.fillText(String(text), 128, 32, 240);
  }
  const tex = track(new THREE.CanvasTexture(c));
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = track(
    new THREE.SpriteMaterial({
      map: tex,
      color: new THREE.Color(0.78, 0.8, 0.82),
      transparent: true,
      depthWrite: false,
    })
  );
  const sp = new THREE.Sprite(mat);
  sp.scale.set(0.95, 0.24, 1);
  sp.raycast = () => {};
  return sp;
}

export class ArcadeScene {
  constructor(width, height) {
    this.sceneName = 'Arcade';
    this.parentScene = null;
    this.gamesScene = null;
    this.onNavigate = null;
    this.onStateSnapshot = null;

    this.viewportWidth = Math.max(width || window.innerWidth, 1);
    this.viewportHeight = Math.max(height || window.innerHeight, 1);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x060913);

    this.defaultCameraZ = 7.4;
    this.camera = new THREE.PerspectiveCamera(
      58,
      this.viewportWidth / this.viewportHeight,
      0.1,
      100
    );
    this.camera.position.set(0, 1.9, this.defaultCameraZ);
    this.camera.lookAt(0, 0, 0);

    this.scene.add(new THREE.AmbientLight(0xdbeafe, 0.88));
    const key = new THREE.DirectionalLight(0xffffff, 1.45);
    key.position.set(5, 8, 6);
    this.scene.add(key);
    const rim = new THREE.PointLight(0x38bdf8, 1.2, 24);
    rim.position.set(-5, 3, 4);
    this.scene.add(rim);

    this.stageRig = new THREE.Group();
    this.scene.add(this.stageRig);
    this.visualGroup = new THREE.Group();
    this.stageRig.add(this.visualGroup);

    this._disposables = [];
    this._hitTargets = [];
    this._isSceneActive = false;

    // Mode & puzzle state
    this.mode = 'dfa-builder'; // 'dfa-builder' | 'cellular-challenges' | 'nash-duel' | 'daily-challenge'
    this.activeEngine = 'dfa-builder';
    this.stageIndex = 0;
    this.stage = DFA_STAGES[0];
    this.dfa = cloneDfa(DFA_STAGES[0].initialDfa);
    this.lifeGrid = createEmptyGrid(CELLULAR_GRID_SIZE);
    this.lifeHistory = null;
    this.nashRow = 0;
    this.nashCol = 0;
    this.nashProb = 0.5;
    this.evalResult = null;
    this.solved = false;
    this.statusText = '';
    this.showHint = false;

    // Daily Gauntlet state
    this.dailyGauntlet = getDailyGauntlet();
    this.dailyLegIndex = 0;
    this.dailyStartTimeMs = 0;
    this.dailyElapsedMs = 0;
    this.dailyAccumScore = 0;
    this.dailyComplete = false;
    this.dailyResult = null;

    this._tokenOrb = null;
    this._tokenPath = [];
    this._tokenTimer = 0;

    this.hud = new ArcadeHUD({
      onBackGames: () => this.backToGames(),
      onSelectStage: (idx) => this.selectStage(idx),
      onToggleDfaAccept: (id) => this.toggleDfaAccept(id),
      onSetDfaTransition: (id, sym, target) => this.setDfaTransition(id, sym, target),
      onAddDfaState: () => this.addDfaState(),
      onToggleLifeCell: (r, c) => this.toggleLifeCell(r, c),
      onSelectNashCell: (r, c) => this.selectNashCell(r, c),
      onNashProbChange: (p) => this.setNashProb(p),
      onVerify: () => this.verifyCurrent(),
      onReset: () => this.resetCurrent(),
      onNextStage: () => this.nextStage(),
      onToggleHint: () => {
        this.showHint = !this.showHint;
        this._syncHud();
      },
      onLayoutChange: (anim) => this.updateResponsiveFraming(anim),
    });

    this._loadStageState();
  }

  setMode(mode, { stageIndex = 0, silent = false } = {}) {
    const cleanMode =
      ['dfa-builder', 'cellular-challenges', 'nash-duel', 'daily-challenge'].includes(mode)
        ? mode
        : 'dfa-builder';
    this.mode = cleanMode;
    this.showHint = false;
    this.dailyComplete = false;
    this.dailyResult = null;

    if (cleanMode === 'daily-challenge') {
      this.dailyGauntlet = getDailyGauntlet(getUtcDateKey());
      this.dailyLegIndex = 0;
      this.dailyAccumScore = 0;
      this.dailyStartTimeMs = performance.now();
      this.dailyElapsedMs = 0;
      const leg = this.dailyGauntlet.stages[0];
      this.activeEngine = leg.mode;
      this.stage = leg.stage;
      this.stageIndex = 0;
    } else {
      this.activeEngine = cleanMode;
      const list = this._getStageList(cleanMode);
      this.stageIndex = Math.max(0, Math.min(list.length - 1, Number(stageIndex) || 0));
      this.stage = list[this.stageIndex];
    }

    this._loadStageState();
    this._rebuild3D();
    this._syncHud();
    if (!silent) this._emitSnapshot();
  }

  _getStageList(engine) {
    if (engine === 'dfa-builder') return DFA_STAGES;
    if (engine === 'cellular-challenges') return CELLULAR_STAGES;
    return NASH_STAGES;
  }

  _loadStageState() {
    this.evalResult = null;
    this.solved = false;
    this.statusText = '';
    this.lifeHistory = null;
    this._tokenPath = [];
    this._tokenTimer = 0;

    if (this.activeEngine === 'dfa-builder') {
      this.dfa = cloneDfa(this.stage.initialDfa);
    } else if (this.activeEngine === 'cellular-challenges') {
      this.lifeGrid = createEmptyGrid(CELLULAR_GRID_SIZE);
    } else {
      this.nashRow = 0;
      this.nashCol = 0;
      this.nashProb = 0.5;
    }
  }

  selectStage(idx) {
    if (this.mode === 'daily-challenge') return;
    const list = this._getStageList(this.activeEngine);
    this.stageIndex = Math.max(0, Math.min(list.length - 1, idx));
    this.stage = list[this.stageIndex];
    this.showHint = false;
    this._loadStageState();
    this._rebuild3D();
    this._syncHud();
    this._emitSnapshot();
  }

  resetCurrent() {
    audioEngine.unlock();
    audioEngine.playNote(NOTE_FREQUENCIES.PORTAL * 0.85, { fromGesture: true });
    this._loadStageState();
    this._rebuild3D();
    this._syncHud();
  }

  toggleDfaAccept(stateId) {
    const st = this.dfa?.states?.find((x) => x.id === stateId);
    if (!st) return;
    st.accept = !st.accept;
    audioEngine.unlock();
    audioEngine.playNote(NOTE_FREQUENCIES.PORTAL, { fromGesture: true });
    this._rebuild3D();
    this._syncHud();
  }

  setDfaTransition(stateId, sym, targetId) {
    const st = this.dfa?.states?.find((x) => x.id === stateId);
    if (!st) return;
    if (sym === '1') st.on1 = targetId;
    else st.on0 = targetId;
    this._rebuild3D();
    this._syncHud();
  }

  addDfaState() {
    if (!this.dfa || this.dfa.states.length >= (this.stage?.maxStates || 4)) return;
    const id = this.dfa.states.length;
    this.dfa.states.push({ id, label: `q${id}`, accept: false, on0: id, on1: id });
    this._rebuild3D();
    this._syncHud();
  }

  toggleLifeCell(r, c) {
    if (!this.lifeGrid?.[r] || this.lifeGrid[r][c] === undefined) return;
    audioEngine.unlock();
    audioEngine.playNote(NOTE_FREQUENCIES.PORTAL * 1.15, { fromGesture: true });
    this.lifeGrid[r][c] = this.lifeGrid[r][c] ? 0 : 1;
    this.lifeHistory = null;
    this._rebuild3D();
    this._syncHud();
  }

  selectNashCell(r, c) {
    this.nashRow = r;
    this.nashCol = c;
    audioEngine.unlock();
    audioEngine.playNote(NOTE_FREQUENCIES.PORTAL, { fromGesture: true });
    this._rebuild3D();
    this._syncHud();
  }

  setNashProb(p) {
    this.nashProb = THREE.MathUtils.clamp(Number(p) || 0, 0, 1);
    this._rebuild3D();
  }

  verifyCurrent() {
    audioEngine.unlock();
    if (this.activeEngine === 'dfa-builder') {
      const res = evaluateDfaStage(this.dfa, this.stage);
      this.evalResult = res;
      this.solved = res.solved;
      this.statusText = res.solved
        ? `✓ All ${res.totalCount}/${res.totalCount} strings passed! Score: ${res.score}${res.metPar ? ' (Par Bonus!)' : ''}`
        : `${res.passedCount}/${res.totalCount} test strings passed — adjust transitions or accept states.`;
      const firstTrace = res.results?.[0]?.trace || [];
      this._tokenPath = firstTrace;
      this._tokenTimer = 0.001;
      this._onVerifyOutcome(res.solved, res.score);
    } else if (this.activeEngine === 'cellular-challenges') {
      const res = evaluateCellularStage(this.lifeGrid, this.stage);
      this.evalResult = res;
      this.lifeHistory = res.history;
      this.solved = res.solved;
      this.statusText = res.summary;
      this._rebuild3D();
      this._onVerifyOutcome(res.solved, res.score);
    } else {
      const res = evaluateNashSubmission(this.stage, {
        row: this.nashRow,
        col: this.nashCol,
        probP: this.nashProb,
      });
      this.evalResult = res;
      this.solved = res.solved;
      this.statusText = res.summary;
      this._onVerifyOutcome(res.solved, res.score);
    }
    this._syncHud();
  }

  _onVerifyOutcome(solved, score) {
    if (!solved) {
      audioEngine.playNote(NOTE_FREQUENCIES.PORTAL * 0.72, { fromGesture: true });
      return;
    }
    audioEngine.playSolveChord?.();
    arcadeStore.recordStageSolved(this.activeEngine, this.stage.id);
    achievements.recordArcadeSolve?.(this.activeEngine, arcadeStore.getSnapshot());

    if (this.mode === 'daily-challenge' && !this.dailyComplete) {
      this.dailyAccumScore += score || 1000;
      if (this.dailyLegIndex >= this.dailyGauntlet.stages.length - 1) {
        this.dailyElapsedMs = performance.now() - this.dailyStartTimeMs;
        this.dailyComplete = true;
        this.dailyResult = arcadeStore.recordDailyGauntletComplete({
          dateKey: this.dailyGauntlet.dateKey,
          elapsedMs: this.dailyElapsedMs,
          score: this.dailyAccumScore,
        });
        achievements.recordDailyGauntletComplete?.(this.dailyResult);
      }
    }
  }

  nextStage() {
    if (this.mode === 'daily-challenge') {
      if (this.dailyLegIndex < this.dailyGauntlet.stages.length - 1) {
        this.dailyLegIndex += 1;
        const leg = this.dailyGauntlet.stages[this.dailyLegIndex];
        this.activeEngine = leg.mode;
        this.stage = leg.stage;
        this.showHint = false;
        this._loadStageState();
        this._rebuild3D();
        this._syncHud();
      }
      return;
    }
    const list = this._getStageList(this.activeEngine);
    this.selectStage((this.stageIndex + 1) % list.length);
  }

  backToGames() {
    if (this.gamesScene && this.onNavigate) {
      this.onNavigate(this.gamesScene);
    }
  }

  _clear3D() {
    while (this.visualGroup.children.length > 0) {
      this.visualGroup.remove(this.visualGroup.children[0]);
    }
    for (const d of this._disposables) {
      if (typeof d?.dispose === 'function') d.dispose();
    }
    this._disposables = [];
    this._hitTargets = [];
    this._tokenOrb = null;
    this._statePositions = [];
  }

  _rebuild3D() {
    this._clear3D();
    const track = (obj) => {
      this._disposables.push(obj);
      return obj;
    };

    if (this.activeEngine === 'dfa-builder') {
      this._buildDfa3D(track);
    } else if (this.activeEngine === 'cellular-challenges') {
      this._buildCellular3D(track);
    } else {
      this._buildNash3D(track);
    }
  }

  _buildDfa3D(track) {
    const states = this.dfa?.states || [];
    const n = states.length;
    const radius = n <= 2 ? 1.55 : 1.95;
    this._statePositions = states.map((_, i) => {
      const a = (i / Math.max(n, 1)) * Math.PI * 2 - Math.PI * 0.5;
      return new THREE.Vector3(Math.cos(a) * radius, Math.sin(a) * radius * 0.65, 0);
    });

    const nodeGeo = track(new THREE.SphereGeometry(0.36, 20, 16));
    const ringGeo = track(new THREE.TorusGeometry(0.49, 0.032, 10, 40));

    states.forEach((st, i) => {
      const pos = this._statePositions[i];
      const col = st.accept ? 0x34d399 : 0x38bdf8;
      const mesh = new THREE.Mesh(
        nodeGeo,
        track(
          new THREE.MeshStandardMaterial({
            color: col,
            emissive: col,
            emissiveIntensity: st.accept ? 0.55 : 0.3,
            roughness: 0.25,
          })
        )
      );
      mesh.position.copy(pos);
      mesh.userData = { dfaStateId: st.id };
      this.visualGroup.add(mesh);
      this._hitTargets.push(mesh);

      if (st.accept) {
        const acceptRing = new THREE.Mesh(
          ringGeo,
          track(new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.85 }))
        );
        acceptRing.position.copy(pos);
        this.visualGroup.add(acceptRing);
      }

      const lbl = makeSpriteText(st.label, st.accept ? '#6ee7b7' : '#bae6fd', track);
      if (lbl) {
        lbl.position.set(pos.x, pos.y + 0.62, pos.z);
        this.visualGroup.add(lbl);
      }

      // Draw transitions on 0 (cyan) and 1 (amber)
      for (const [sym, targetId, hex, lift] of [
        ['0', st.on0, 0x38bdf8, 0.42],
        ['1', st.on1, 0xf59e0b, -0.42],
      ]) {
        const targetPos = this._statePositions[targetId] || pos;
        const mat = track(
          new THREE.LineBasicMaterial({ color: hex, transparent: true, opacity: 0.72 })
        );
        if (targetId === st.id) {
          const loop = new THREE.Mesh(
            track(new THREE.TorusGeometry(0.32, 0.015, 8, 28)),
            track(new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: 0.75 }))
          );
          loop.position.set(pos.x, pos.y + (sym === '0' ? 0.46 : -0.46), 0.12);
          this.visualGroup.add(loop);
        } else {
          const mid = pos.clone().add(targetPos).multiplyScalar(0.5);
          mid.z += lift;
          mid.y += lift * 0.35;
          const curve = new THREE.QuadraticBezierCurve3(pos, mid, targetPos);
          const geo = track(new THREE.BufferGeometry().setFromPoints(curve.getPoints(24)));
          this.visualGroup.add(new THREE.Line(geo, mat));
        }
      }
    });

    // Animated tape token orb
    this._tokenOrb = new THREE.Mesh(
      track(new THREE.SphereGeometry(0.16, 12, 10)),
      track(new THREE.MeshBasicMaterial({ color: 0xfde047 }))
    );
    this._tokenOrb.visible = false;
    this.visualGroup.add(this._tokenOrb);
  }

  _buildCellular3D(track) {
    const n = CELLULAR_GRID_SIZE;
    const step = 0.56;
    const offset = ((n - 1) * step) / 2;
    const beaconSet = new Set((this.stage?.beacons || []).map(([r, c]) => `${r},${c}`));

    const tileGeo = track(new THREE.BoxGeometry(0.46, 0.14, 0.46));
    const aliveGeo = track(new THREE.BoxGeometry(0.44, 0.36, 0.44));
    const beaconGeo = track(new THREE.TorusGeometry(0.26, 0.032, 8, 24));

    for (let r = 0; r < n; r += 1) {
      for (let c = 0; c < n; c += 1) {
        const x = c * step - offset;
        const z = r * step - offset;
        const alive = Boolean(this.lifeGrid[r][c]);
        const isBeacon = beaconSet.has(`${r},${c}`);
        const inZone = this.stage?.seedZone
          ? r <= this.stage.seedZone.maxRow && c <= this.stage.seedZone.maxCol
          : false;

        const baseMat = track(
          new THREE.MeshStandardMaterial({
            color: alive ? 0x34d399 : inZone ? 0x1e3a5f : 0x0f172a,
            emissive: alive ? 0x10b981 : inZone ? 0x0ea5e9 : 0x000000,
            emissiveIntensity: alive ? 0.55 : inZone ? 0.18 : 0.05,
            roughness: 0.32,
          })
        );
        const tile = new THREE.Mesh(alive ? aliveGeo : tileGeo, baseMat);
        tile.position.set(x, alive ? 0.12 : 0, z);
        tile.userData = { lifeRow: r, lifeCol: c };
        this.visualGroup.add(tile);
        this._hitTargets.push(tile);

        if (isBeacon) {
          const ring = new THREE.Mesh(
            beaconGeo,
            track(new THREE.MeshBasicMaterial({ color: 0xfbbf24 }))
          );
          ring.rotation.x = Math.PI * 0.5;
          ring.position.set(x, 0.22, z);
          ring.raycast = () => {};
          this.visualGroup.add(ring);
        }
      }
    }

    // Translucent rising spacetime history layers after Simulate!
    if (Array.isArray(this.lifeHistory) && this.lifeHistory.length > 1) {
      const ghostGeo = track(new THREE.BoxGeometry(0.34, 0.16, 0.34));
      const maxLayers = Math.min(this.lifeHistory.length, 7);
      for (let g = 1; g < maxLayers; g += 1) {
        const layer = this.lifeHistory[g];
        const ghostMat = track(
          new THREE.MeshStandardMaterial({
            color: 0x38bdf8,
            emissive: 0x38bdf8,
            emissiveIntensity: 0.35,
            transparent: true,
            opacity: Math.max(0.16, 0.58 - g * 0.06),
          })
        );
        for (let r = 0; r < n; r += 1) {
          for (let c = 0; c < n; c += 1) {
            if (!layer[r][c]) continue;
            const m = new THREE.Mesh(ghostGeo, ghostMat);
            m.position.set(c * step - offset, g * 0.36 + 0.18, r * step - offset);
            m.raycast = () => {};
            this.visualGroup.add(m);
          }
        }
      }
    }
  }

  _buildNash3D(track) {
    const st = this.stage;
    const rows = st.rowLabels.length;
    const cols = st.colLabels.length;
    const step = 1.45;
    const offR = ((rows - 1) * step) / 2;
    const offC = ((cols - 1) * step) / 2;

    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const [pR, pC] = st.payoffs[r][c];
        const x = c * step - offC;
        const z = r * step - offR;
        const selected = st.kind !== 'mixed' && this.nashRow === r && this.nashCol === c;

        const base = new THREE.Mesh(
          track(new THREE.BoxGeometry(1.16, 0.14, 1.16)),
          track(
            new THREE.MeshStandardMaterial({
              color: selected ? 0x38bdf8 : 0x1e293b,
              emissive: selected ? 0x0284c7 : 0x000000,
              emissiveIntensity: selected ? 0.45 : 0.05,
              roughness: 0.3,
            })
          )
        );
        base.position.set(x, 0, z);
        base.userData = { nashRow: r, nashCol: c };
        this.visualGroup.add(base);
        this._hitTargets.push(base);

        // Dual payoff pillars (Row = cyan, Col = rose)
        const hR = Math.max(0.18, (pR + 3) * 0.22);
        const hC = Math.max(0.18, (pC + 3) * 0.22);
        const barR = new THREE.Mesh(
          track(new THREE.BoxGeometry(0.36, hR, 0.36)),
          track(new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.4 }))
        );
        barR.position.set(x - 0.24, hR / 2 + 0.07, z);
        barR.raycast = () => {};
        this.visualGroup.add(barR);

        const barC = new THREE.Mesh(
          track(new THREE.BoxGeometry(0.36, hC, 0.36)),
          track(new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0xbe123c, emissiveIntensity: 0.4 }))
        );
        barC.position.set(x + 0.24, hC / 2 + 0.07, z);
        barC.raycast = () => {};
        this.visualGroup.add(barC);
      }
    }

    // Floating Mixed Strategy Balance Beam when mixed stage is active
    if (st.kind === 'mixed') {
      const beam = new THREE.Mesh(
        track(new THREE.BoxGeometry(3.2, 0.08, 0.16)),
        track(new THREE.MeshBasicMaterial({ color: 0x94a3b8 }))
      );
      beam.position.set(0, 2.25, 0);
      this.visualGroup.add(beam);

      const orb = new THREE.Mesh(
        track(new THREE.SphereGeometry(0.24, 16, 12)),
        track(new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xf59e0b, emissiveIntensity: 0.65 }))
      );
      orb.position.set((this.nashProb - 0.5) * 3.0, 2.25, 0);
      this.visualGroup.add(orb);
    }
  }

  _syncHud() {
    this.hud.setState({
      mode: this.mode,
      activeEngine: this.activeEngine,
      stageIndex: this.stageIndex,
      stage: this.stage,
      dfa: this.dfa,
      lifeGrid: this.lifeGrid,
      nashRow: this.nashRow,
      nashCol: this.nashCol,
      nashProb: this.nashProb,
      evalResult: this.evalResult,
      solved: this.solved,
      statusText: this.statusText,
      showHint: this.showHint,
      dailyDateKey: this.dailyGauntlet?.dateKey,
      dailyLegIndex: this.dailyLegIndex,
      dailyElapsedMs: this.dailyElapsedMs,
      dailyComplete: this.dailyComplete,
      dailyResult: this.dailyResult,
    });
  }

  _emitSnapshot() {
    if (!this._isSceneActive) return;
    this.onStateSnapshot?.(this.getHistorySnapshot(), `Arcade · ${this.mode}`);
  }

  getHistorySnapshot() {
    return {
      mode: this.mode,
      stageIndex: this.stageIndex,
    };
  }

  restoreHistorySnapshot(snap) {
    if (!snap) return;
    this.setMode(snap.mode || 'dfa-builder', {
      stageIndex: snap.stageIndex || 0,
      silent: true,
    });
  }

  updateResponsiveFraming(animate = false) {
    if (!this._isSceneActive) return;
    const width = Math.max(this.viewportWidth || window.innerWidth, 1);
    const height = Math.max(this.viewportHeight || window.innerHeight, 1);
    const aspect = Math.max(width / height, 0.35);
    const tanHalfFov = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));

    const reservedRightPx = this.hud.getReservedRightWidth(width);
    const effRight = reservedRightPx > 0 ? Math.min(reservedRightPx, width * 0.44) : 0;
    const targetZ = THREE.MathUtils.clamp(
      Math.max(this.defaultCameraZ, 3.6 / (0.85 * Math.max(0.5, (width - effRight) / width) * aspect * tanHalfFov)),
      this.defaultCameraZ,
      11.5
    );
    const worldHalfW = targetZ * tanHalfFov * aspect;
    const targetX = effRight > 0 ? -(effRight / width) * worldHalfW * 0.92 : 0;

    gsap.killTweensOf(this.stageRig.position);
    gsap.killTweensOf(this.camera.position);
    if (animate && !a11yService.isReducedMotion()) {
      gsap.to(this.stageRig.position, { x: targetX, y: 0, duration: 0.45, ease: 'power2.out' });
      gsap.to(this.camera.position, { x: 0, y: 2.35, z: targetZ, duration: 0.45, ease: 'power2.out' });
    } else {
      this.stageRig.position.set(targetX, 0, 0);
      this.camera.position.set(0, 2.35, targetZ);
      this.camera.lookAt(0, 0, 0);
    }
  }

  onEnter() {
    this._isSceneActive = true;
    this.viewportWidth = window.innerWidth;
    this.viewportHeight = window.innerHeight;
    this.camera.aspect = this.viewportWidth / Math.max(this.viewportHeight, 1);
    this.camera.updateProjectionMatrix();
    this._rebuild3D();
    this.hud.mount();
    this._syncHud();
    this.updateResponsiveFraming(false);
  }

  onExit() {
    this._isSceneActive = false;
    gsap.killTweensOf(this.stageRig.position);
    gsap.killTweensOf(this.camera.position);
    this.hud.unmount();
    document.body.style.cursor = 'default';
  }

  resize(width, height) {
    this.viewportWidth = Math.max(width || window.innerWidth, 1);
    this.viewportHeight = Math.max(height || window.innerHeight, 1);
    this.camera.aspect = this.viewportWidth / this.viewportHeight;
    this.camera.updateProjectionMatrix();
    this.updateResponsiveFraming(false);
  }

  onClick(raycaster) {
    if (!this._isSceneActive || !raycaster || !this._hitTargets.length) return;
    const hits = raycaster.intersectObjects(this._hitTargets, false);
    if (hits.length === 0) return;
    const ud = hits[0].object?.userData || {};
    if (ud.dfaStateId !== undefined) {
      this.toggleDfaAccept(ud.dfaStateId);
    } else if (ud.lifeRow !== undefined && ud.lifeCol !== undefined) {
      this.toggleLifeCell(ud.lifeRow, ud.lifeCol);
    } else if (ud.nashRow !== undefined && ud.nashCol !== undefined) {
      this.selectNashCell(ud.nashRow, ud.nashCol);
    }
  }

  update(elapsedTime, delta, renderer, raycaster, isActive) {
    const dt = Number.isFinite(delta) ? THREE.MathUtils.clamp(delta, -0.1, 0.1) : 0.016;
    const uiDt = Math.max(Math.abs(dt), 0.016);
    const reduced = a11yService.isReducedMotion();

    if (!reduced) {
      const targetRotY =
        this.activeEngine === 'dfa-builder'
          ? Math.sin(elapsedTime * 0.35) * 0.16
          : Math.sin(elapsedTime * 0.25) * 0.14;
      this.visualGroup.rotation.y += (targetRotY - this.visualGroup.rotation.y) * Math.min(1, uiDt * 4);
    }

    // Animate DFA token along trace
    if (this._tokenOrb && this._tokenPath.length >= 2 && this._tokenTimer > 0) {
      this._tokenOrb.visible = true;
      this._tokenTimer += uiDt * 1.8;
      const segIdx = Math.floor(this._tokenTimer);
      if (segIdx >= this._tokenPath.length - 1) {
        this._tokenTimer = 0;
        this._tokenOrb.visible = false;
      } else {
        const frac = this._tokenTimer - segIdx;
        const p0 = this._statePositions[this._tokenPath[segIdx]] || new THREE.Vector3();
        const p1 = this._statePositions[this._tokenPath[segIdx + 1]] || p0;
        this._tokenOrb.position.lerpVectors(p0, p1, frac);
        this._tokenOrb.position.z += Math.sin(frac * Math.PI) * 0.45;
      }
    }

    if (isActive && this.mode === 'daily-challenge' && !this.dailyComplete) {
      this.dailyElapsedMs = performance.now() - this.dailyStartTimeMs;
      this.hud.updateTimerDisplay(this.dailyElapsedMs);
    }

    if (isActive && raycaster && this._hitTargets.length) {
      const hits = raycaster.intersectObjects(this._hitTargets, false);
      document.body.style.cursor = hits.length > 0 ? 'pointer' : 'default';
    }

    if (!isActive && renderer) {
      renderer.render(this.scene, this.camera);
    }
  }

  dispose() {
    this.onExit();
    this._clear3D();
    this.hud.dispose();
  }
}
