/**
 * HypergraphOpsScene — 3D Combinatorial Hypergraph Operations Engine
 *
 * Combines 2+ hypergraphs visually in 3D: miniature operand models feed luminous
 * conduits through a central geometric operator core into the Result Stage.
 * - Results with |E| <= 3 render full exact 3D Euler geometry.
 * - Results with |E| > 3 render a sleek 3D Holographic Combinatorial Placeholder.
 * - Includes the embedded animated 3D Quasicrystal Favorite toggle.
 */

import * as THREE from 'three';
import { getHypergraphById } from '../math/hypergraphs.js';
import {
  UNARY_HYPERGRAPH_OPERATIONS,
  applyUnaryOperation,
  combineHypergraphs,
} from '../math/hypergraphOps.js';
import {
  buildHolographicPlaceholder,
  buildHypergraphModel,
} from './components/HypergraphMeshBuilder.js';
import { hypergraphAudio } from '../audio/hypergraphAudio.js';
import { audioEngine } from '../services/audioEngine.js';
import { hypergraphBookmarks } from '../services/hypergraphBookmarks.js';
import { achievements } from '../services/achievements.js';
import { FavoriteQuasicrystal } from '../ui/FavoriteQuasicrystal.js';
import { HypergraphOpsHUD } from '../ui/HypergraphOpsHUD.js';

export class HypergraphOpsScene {
  constructor(width, height) {
    this.sceneName = 'HypergraphOps';
    this.parentScene = null;
    this.hypergraphScene = null;
    this.soundProofScene = null;
    this.conjecturesScene = null;
    this.onNavigate = null;
    this.onStateSnapshot = null;

    this.viewportWidth = Math.max(width || window.innerWidth, 1);
    this.viewportHeight = Math.max(height || window.innerHeight, 1);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x060913);

    this.camera = new THREE.PerspectiveCamera(
      66,
      this.viewportWidth / this.viewportHeight,
      0.1,
      100
    );
    this.camera.position.set(0, 0, 7.6);

    this.scene.add(new THREE.AmbientLight(0xdbeafe, 0.74));
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.5);
    keyLight.position.set(5, 6, 7);
    this.scene.add(keyLight);
    const emeraldLight = new THREE.PointLight(0x34d399, 1.35, 26);
    emeraldLight.position.set(-4, 2, 5);
    this.scene.add(emeraldLight);

    this.stageGroup = new THREE.Group();
    this.scene.add(this.stageGroup);

    this.operandsGroup = new THREE.Group();
    this.stageGroup.add(this.operandsGroup);

    this.conduitsGroup = new THREE.Group();
    this.stageGroup.add(this.conduitsGroup);

    this.resultRig = new THREE.Group();
    this.resultRig.position.set(1.35, 0.1, 0);
    this.stageGroup.add(this.resultRig);

    // Central rotating operator core prism
    const coreGeo = new THREE.OctahedronGeometry(0.32, 0);
    this.operatorCore = new THREE.Mesh(
      coreGeo,
      new THREE.MeshStandardMaterial({
        color: 0x34d399,
        emissive: 0x10b981,
        emissiveIntensity: 1.15,
        roughness: 0.25,
        metalness: 0.3,
      })
    );
    this.operatorCore.position.set(-0.78, 0.1, 0);
    this.stageGroup.add(this.operatorCore);

    this.favoriteCrystal = new FavoriteQuasicrystal(this.scene, {
      position: new THREE.Vector3(-3.8, 1.85, 0.2),
      onToggle: () => this._toggleFavoriteResult(),
    });
    this.favoriteCrystal.hide();

    // Default: Direct Sum of Singleton ⊕ Overlapping = 3-edge exact Euler result!
    this.opMode = 'binary'; // 'binary' | 'unary'
    this.opId = 'direct-sum';
    this.unaryOpId = 'transversal';
    this.reduceT0 = true;
    this.operands = [
      getHypergraphById('e1-singleton'),
      getHypergraphById('e2-overlapping'),
    ];
    this.combined = null;
    this.operandModels = [];
    this.resultModel = null;
    this._activeRow = -1;
    this._activeVertices = [];
    this.isSceneActive = false;

    this.hud = new HypergraphOpsHUD({
      onModeChange: (mode) => {
        this.opMode = mode === 'unary' ? 'unary' : 'binary';
        this._recomputeAndBuild();
      },
      onOperationChange: (id) => {
        if (this.opMode === 'unary') this.unaryOpId = id;
        else this.opId = id;
        this._recomputeAndBuild();
        achievements.recordHypergraphOperation();
      },
      onOperandChange: (idx, hgId) => {
        this.operands[idx] = getHypergraphById(hgId);
        this._recomputeAndBuild();
      },
      onAddOperand: () => {
        if (this.operands.length < 4) {
          this.operands.push(getHypergraphById('e1-singleton'));
          this._recomputeAndBuild();
        }
      },
      onRemoveOperand: (idx) => {
        if (this.operands.length > 2) {
          this.operands.splice(idx, 1);
          this._recomputeAndBuild();
        }
      },
      onToggleReduceT0: (val) => {
        this.reduceT0 = val;
        this._recomputeAndBuild();
      },
      onTogglePlay: () => {
        audioEngine.unlock();
        if (this.combined?.result) {
          hypergraphAudio.toggle(this.combined.result.matrix);
        }
      },
      onOpenInEncyclopedia: (res) => {
        if (this.hypergraphScene && this.onNavigate) {
          const target = res.catalogMatchId ? getHypergraphById(res.catalogMatchId) : res;
          this.hypergraphScene.setHypergraph(target, { resetLayoutMode: true, openTab: 'encyclopedia' });
          this.onNavigate(this.hypergraphScene);
        }
      },
      onOpenInDBEngine: (res) => {
        if (this.hypergraphScene && this.onNavigate) {
          this.hypergraphScene.layoutMode = 'force-hull-3d';
          this.hypergraphScene.setHypergraph({ ...res, source: 'database' }, { openTab: 'database' });
          this.onNavigate(this.hypergraphScene);
        }
      },
      onOpenInLoom: (res) => {
        if (this.soundProofScene && this.onNavigate) {
          this.soundProofScene.setHypergraph(res, { keepPlaying: false });
          this.onNavigate(this.soundProofScene);
        }
      },
      onOpenInConjectures: (res) => {
        if (this.conjecturesScene && this.onNavigate) {
          this.conjecturesScene.setHypergraph?.(res);
          this.onNavigate(this.conjecturesScene);
        }
      },
    });

    this._unsubStep = null;
    this._recomputeAndBuild();
  }

  setPrimaryOperand(hg) {
    if (!hg) return;
    this.operands[0] = hg;
    this._recomputeAndBuild();
  }

  setUnaryOperation(unaryOpId, operandHg = null) {
    this.opMode = 'unary';
    if (UNARY_HYPERGRAPH_OPERATIONS.some((o) => o.id === unaryOpId)) {
      this.unaryOpId = unaryOpId;
    }
    if (operandHg) {
      this.operands[0] = operandHg;
    }
    this._recomputeAndBuild();
  }

  getHistorySnapshot() {
    return {
      opMode: this.opMode,
      opId: this.opMode === 'unary' ? this.unaryOpId : this.opId,
      operandIds: this.operands.map((o) => o.id),
      reduceT0: this.reduceT0,
      name: this.combined?.operation?.symbol || 'Ops',
    };
  }

  restoreHistorySnapshot(snap) {
    if (!snap) return;
    this.opMode = snap.opMode === 'unary' ? 'unary' : 'binary';
    if (this.opMode === 'unary' && snap.opId) this.unaryOpId = snap.opId;
    else if (snap.opId) this.opId = snap.opId;
    if (Array.isArray(snap.operandIds) && snap.operandIds.length >= 1) {
      this.operands = snap.operandIds.map((id) => getHypergraphById(id));
      if (this.operands.length < 2) this.operands.push(getHypergraphById('e2-overlapping'));
    }
    if (snap.reduceT0 !== undefined) this.reduceT0 = Boolean(snap.reduceT0);
    this._recomputeAndBuild();
  }

  _clearMeshes() {
    while (this.operandModels.length > 0) {
      const m = this.operandModels.pop();
      this.operandsGroup.remove(m.group);
      m.dispose();
    }
    while (this.conduitsGroup.children.length > 0) {
      const c = this.conduitsGroup.children.pop();
      c.geometry?.dispose?.();
      c.material?.dispose?.();
    }
    if (this.resultModel) {
      this.resultRig.remove(this.resultModel.group);
      this.resultModel.dispose();
      this.resultModel = null;
    }
  }

  _recomputeAndBuild() {
    this._clearMeshes();
    const activeOperands = this.opMode === 'unary' ? [this.operands[0]] : this.operands;
    this.combined =
      this.opMode === 'unary'
        ? applyUnaryOperation(this.operands[0], this.unaryOpId, { reduceT0: this.reduceT0 })
        : combineHypergraphs(this.operands, this.opId, { reduceT0: this.reduceT0 });

    const count = activeOperands.length;
    const spacingY = count <= 2 ? 2.15 : 1.55;
    const startY = ((count - 1) * spacingY) * 0.5 + 0.1;

    activeOperands.forEach((hg, idx) => {
      const y = startY - idx * spacingY;
      const model = buildHypergraphModel(hg, {
        layoutMode: 'auto',
        scale: count === 1 ? 0.62 : count <= 2 ? 0.44 : 0.34,
        interactive: false,
      });
      model.group.position.set(-2.55, y, 0);
      this.operandsGroup.add(model.group);
      this.operandModels.push(model);

      // Luminous energy conduit from operand -> operator core
      const curve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(-2.1, y, 0),
        new THREE.Vector3(-1.45, y * 0.55, 0.35),
        new THREE.Vector3(-0.78, 0.1, 0)
      );
      const line = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(curve.getPoints(20)),
        new THREE.LineBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.52 })
      );
      this.conduitsGroup.add(line);
    });

    // Conduit from operator core -> Result Stage
    const outLine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(-0.45, 0.1, 0),
        new THREE.Vector3(0.45, 0.1, 0),
      ]),
      new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.72 })
    );
    this.conduitsGroup.add(outLine);

    if (this.combined.requiresPlaceholder) {
      this.resultModel = buildHolographicPlaceholder({
        numEdges: this.combined.result.numEdges,
        numVertices: this.combined.result.numVertices,
      });
    } else {
      this.resultModel = buildHypergraphModel(this.combined.result, {
        layoutMode: 'auto',
        scale: 0.85,
        interactive: false,
      });
    }
    this.resultRig.add(this.resultModel.group);

    this.favoriteCrystal.setFavorited(hypergraphBookmarks.isFavorited(this.combined.result));

    if (hypergraphAudio.isPlaying) {
      hypergraphAudio.setMatrix(this.combined.result.matrix, { preservePlayback: true });
    }

    this.hud.setState({
      opMode: this.opMode,
      opId: this.opMode === 'unary' ? this.unaryOpId : this.opId,
      operands: activeOperands,
      reduceT0: this.reduceT0,
      combined: this.combined,
    });
    if (this.isSceneActive) {
      this.onStateSnapshot?.(this.getHistorySnapshot(), `Ops · ${this.combined.operation.symbol}`);
    }
  }

  _toggleFavoriteResult() {
    if (!this.combined?.result) return;
    const nowFav = hypergraphBookmarks.toggleFavorite(this.combined.result);
    this.favoriteCrystal.setFavorited(nowFav, { celebrate: true });
  }

  onEnter() {
    this.isSceneActive = true;
    this.resize(window.innerWidth, window.innerHeight);
    this.favoriteCrystal.setFavorited(hypergraphBookmarks.isFavorited(this.combined?.result));
    this.favoriteCrystal.show(this.camera);
    this.hud.mount();
    this.hud.setState({
      opId: this.opId,
      operands: this.operands,
      reduceT0: this.reduceT0,
      combined: this.combined,
    });

    this._unsubStep = hypergraphAudio.subscribeStep((rowIdx, activeVerts) => {
      this._activeRow = rowIdx;
      this._activeVertices = activeVerts;
    });
  }

  onExit() {
    this.isSceneActive = false;
    this._unsubStep?.();
    this._unsubStep = null;
    hypergraphAudio.stop();
    this.hud.unmount();
    this.favoriteCrystal.hide();
    document.body.style.cursor = 'default';
  }

  resize(width, height) {
    this.viewportWidth = Math.max(width || window.innerWidth, 1);
    this.viewportHeight = Math.max(height || window.innerHeight, 1);
    this.camera.aspect = this.viewportWidth / this.viewportHeight;
    this.camera.updateProjectionMatrix();

    const isNarrow = this.viewportWidth <= 920;
    const z = isNarrow ? 9.4 : 7.6;
    this.camera.position.set(0, 0, z);
    const tanHalf = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const halfW = z * tanHalf * this.camera.aspect;
    const halfH = z * tanHalf;

    this.stageGroup.position.set(isNarrow ? 0 : -halfW * 0.22, isNarrow ? 0.9 : 0.22, 0);
    this.favoriteCrystal.group.position.set(-halfW * 0.78, halfH * 0.36, 0.2);
  }

  onClick(raycaster) {
    if (!raycaster || !this.isSceneActive) return;
    audioEngine.unlock();
    if (this.favoriteCrystal.isHit(raycaster)) {
      this.favoriteCrystal.triggerClick();
    }
  }

  update(elapsedTime, deltaTime, renderer, raycaster, isActive = true) {
    const dt = Number.isFinite(deltaTime) ? THREE.MathUtils.clamp(deltaTime, -0.1, 0.1) : 0.016;
    const uiDt = Math.max(Math.abs(dt), 0.016);

    this.operatorCore.rotation.y = elapsedTime * 0.9;
    this.operatorCore.rotation.x = elapsedTime * 0.55;

    this.operandModels.forEach((m, idx) => {
      m.group.rotation.y = elapsedTime * 0.35 + idx * 0.8;
      m.updateVisuals({ elapsedTime, dt, camera: this.camera });
    });

    this.resultRig.rotation.y = elapsedTime * 0.28;
    this.resultModel?.updateVisuals({
      elapsedTime,
      dt,
      activeRow: hypergraphAudio.isPlaying ? this._activeRow : -1,
      activeVertices: hypergraphAudio.isPlaying ? this._activeVertices : [],
      camera: this.camera,
    });

    const favHovered = this.favoriteCrystal.update(uiDt, this.camera, raycaster, isActive, true);
    if (isActive && raycaster) {
      document.body.style.cursor = favHovered ? 'pointer' : 'default';
    }

    if (!isActive) {
      renderer.render(this.scene, this.camera);
    }
  }

  dispose() {
    this.onExit();
    this._clearMeshes();
    this.favoriteCrystal.dispose();
    this.hud.dispose();
  }
}
