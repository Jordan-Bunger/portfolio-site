/**
 * ConjecturesScene — Open Problems & Conjectures Lab (3D Counterexample Sieve)
 *
 * Tests any catalog hypergraph, Operations Engine result, uploaded DB, or classic
 * extremal benchmark (Fano F_7, K_4^(3), Pasch, Non-Balanced Helly Wheel, Twin-Deck)
 * live in 3D across:
 *  - Frankl's Union-Closed Sets Conjecture (1979)
 *  - Ryser's Conjecture
 *  - Erdős–Lovász Property B (m(k))
 *  - Erdős–Rado Sunflower (Δ-System) & Chvátal's Conjecture
 *  - Hypergraph Reconstruction Conjecture (Interactive 3D Orbital Deck Ring {H - v} & Twin-Deck Pair)
 */

import * as THREE from 'three';
import gsap from 'gsap';
import {
  createHypergraphRecord,
  getHypergraphById,
} from '../math/hypergraphs.js';
import {
  CONJECTURE_BENCHMARKS,
  compareReconstructionDecks,
  evaluateFrankl,
  evaluatePropertyB,
  evaluateReconstructionDeck,
  evaluateRyser,
  evaluateSunflowerAndChvatal,
  getBenchmarkById,
} from '../math/conjectures.js';
import { buildHypergraphModel } from './components/HypergraphMeshBuilder.js';
import { ConjecturesHUD } from '../ui/ConjecturesHUD.js';
import { FavoriteQuasicrystal } from '../ui/FavoriteQuasicrystal.js';
import { hypergraphBookmarks } from '../services/hypergraphBookmarks.js';
import { audioEngine, NOTE_FREQUENCIES } from '../services/audioEngine.js';
import { achievements } from '../services/achievements.js';

const MAX_ORBITAL_DECK_CARDS = 12;

export class ConjecturesScene {
  constructor(width, height) {
    this.sceneName = 'Conjectures';
    this.parentScene = null;
    this.hypergraphScene = null;
    this.visualProofsScene = null;
    this.propertyGalleryScene = null;
    this.onNavigate = null;
    this.onStateSnapshot = null;

    this.viewportWidth = Math.max(width || window.innerWidth, 1);
    this.viewportHeight = Math.max(height || window.innerHeight, 1);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x060913);

    this.camera = new THREE.PerspectiveCamera(
      64,
      this.viewportWidth / this.viewportHeight,
      0.1,
      120
    );
    this.camera.position.set(0, 0.35, 7.2);

    this.scene.add(new THREE.AmbientLight(0xdbeafe, 0.8));
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.5);
    keyLight.position.set(6, 7, 8);
    this.scene.add(keyLight);

    const goldLight = new THREE.PointLight(0xfbbf24, 1.15, 28);
    goldLight.position.set(-5, 3, 5);
    this.scene.add(goldLight);

    const cyanLight = new THREE.PointLight(0x38bdf8, 1.1, 28);
    cyanLight.position.set(5, -2.5, 5);
    this.scene.add(cyanLight);

    this._buildAmbientStars();

    this.stageRig = new THREE.Group();
    this.scene.add(this.stageRig);

    this.primaryRig = new THREE.Group();
    this.stageRig.add(this.primaryRig);

    this.deckRig = new THREE.Group();
    this.stageRig.add(this.deckRig);

    this.twinRig = new THREE.Group();
    this.twinRig.visible = false;
    this.stageRig.add(this.twinRig);

    // Embedded 3D Quasicrystal Favorite button
    this.favoriteCrystal = new FavoriteQuasicrystal(this.scene, {
      position: new THREE.Vector3(-3.6, 1.75, 0.25),
      onToggle: () => this._toggleFavoriteCurrent(),
    });
    this.favoriteCrystal.hide();

    // State
    this.conjectureId = 'frankl';
    this.currentHypergraph = getBenchmarkById('bench-fano').record;
    this.layoutMode = 'auto';
    this.franklAutoClose = true;
    this.franklIncludeEmpty = false;
    this.ryserWitnessMode = 'both';
    this.deckMode = 'weak';
    this.twinMode = false;
    this._hoveredCardIdx = -1;
    this._selectedCardIdx = -1;

    this.evaluation = null;
    this.activeWitness = null;
    this.primaryModel = null;
    this.twinModel = null;
    this.deckCards = [];
    this.deckHitTargets = [];
    this._deckDecorDisposables = [];
    this._twinBridgeLine = null;

    this.isSceneActive = false;

    this.hud = new ConjecturesHUD({
      onSelectConjecture: (tabId) => {
        this.conjectureId = tabId;
        this._hoveredCardIdx = -1;
        this._selectedCardIdx = -1;
        if (tabId !== 'reconstruction') this.twinMode = false;
        this._evaluateAndRebuild();
        achievements.recordConjectureLab?.();
      },
      onSelectBenchmark: (benchId) => {
        const b = getBenchmarkById(benchId);
        if (!b) return;
        this.twinMode = false;
        this.currentHypergraph = b.record;
        this._hoveredCardIdx = -1;
        this._selectedCardIdx = -1;
        this._evaluateAndRebuild();
      },
      onSelectCatalog: (hgId) => {
        const hg = getHypergraphById(hgId);
        if (!hg) return;
        this.twinMode = false;
        this.currentHypergraph = hg;
        this._hoveredCardIdx = -1;
        this._selectedCardIdx = -1;
        this._evaluateAndRebuild();
      },
      onToggleFranklClosure: (val) => {
        this.franklAutoClose = Boolean(val);
        this._evaluateAndRebuild();
      },
      onToggleFranklEmpty: (val) => {
        this.franklIncludeEmpty = Boolean(val);
        this._evaluateAndRebuild();
      },
      onSetRyserWitness: (mode) => {
        this.ryserWitnessMode = mode;
        this._evaluateAndRebuild();
      },
      onSetDeckMode: (mode) => {
        this.deckMode = mode === 'strong' ? 'strong' : 'weak';
        this._hoveredCardIdx = -1;
        this._selectedCardIdx = -1;
        this._evaluateAndRebuild();
      },
      onToggleTwinMode: () => {
        this.twinMode = !this.twinMode;
        if (this.twinMode) {
          this.currentHypergraph = getBenchmarkById('bench-k43').record;
        }
        this._hoveredCardIdx = -1;
        this._selectedCardIdx = -1;
        this._evaluateAndRebuild();
      },
      onHoverDeckCard: (idx) => {
        this._hoveredCardIdx = idx;
        this._updateReconstructionWitness();
      },
      onInspectDeckCard: (idx) => {
        const card = this.evaluation?.cards?.[idx];
        if (!card) return;
        this._selectedCardIdx = idx;
        this._updateReconstructionWitness();
        this._syncHUD();
      },
      onLoadDeckCardAsTarget: (idx) => {
        const card = this.evaluation?.cards?.[idx];
        if (!card?.record) return;
        this.twinMode = false;
        this.currentHypergraph = card.record;
        this._hoveredCardIdx = -1;
        this._selectedCardIdx = -1;
        this._evaluateAndRebuild();
      },
      onLayoutModeChange: (mode) => {
        this.layoutMode = mode;
        this._evaluateAndRebuild();
      },
      onOpenInEncyclopedia: (hg) => {
        if (this.hypergraphScene && this.onNavigate && hg) {
          this.hypergraphScene.setHypergraph(hg, { resetLayoutMode: false, openTab: 'encyclopedia' });
          this.onNavigate(this.hypergraphScene);
        }
      },
      onOpenVisualProofs: () => {
        if (this.visualProofsScene && this.onNavigate) {
          this.onNavigate(this.visualProofsScene);
        }
      },
    });

    this._evaluateAndRebuild();
  }

  _buildAmbientStars() {
    const count = 120;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      pos[i * 3] = (Math.random() - 0.5) * 24;
      pos[i * 3 + 1] = (Math.random() - 0.5) * 16;
      pos[i * 3 + 2] = -4 - Math.random() * 10;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.stars = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        color: 0x64748b,
        size: 0.044,
        transparent: true,
        opacity: 0.45,
        depthWrite: false,
      })
    );
    this.scene.add(this.stars);
  }

  _clearModels() {
    if (this.primaryModel) {
      this.primaryRig.remove(this.primaryModel.group);
      this.primaryModel.dispose();
      this.primaryModel = null;
    }
    if (this.twinModel) {
      this.twinRig.remove(this.twinModel.group);
      this.twinModel.dispose();
      this.twinModel = null;
    }
    if (this._twinBridgeLine) {
      this.stageRig.remove(this._twinBridgeLine);
      this._twinBridgeLine.geometry?.dispose?.();
      this._twinBridgeLine.material?.dispose?.();
      this._twinBridgeLine = null;
    }
    while (this.deckCards.length > 0) {
      const c = this.deckCards.pop();
      this.deckRig.remove(c.holder);
      c.model.dispose();
      c.ringGeo.dispose();
      c.ringMat.dispose();
      c.hitGeo.dispose();
      c.hitMat.dispose();
    }
    while (this.deckRig.children.length > 0) {
      this.deckRig.remove(this.deckRig.children[0]);
    }
    for (const d of this._deckDecorDisposables) d?.dispose?.();
    this._deckDecorDisposables = [];
    this.deckHitTargets = [];
  }

  setHypergraph(hg, { conjectureId = null, presetId = null, twinMode = null } = {}) {
    if (presetId) {
      const b = getBenchmarkById(presetId);
      if (b) this.currentHypergraph = b.record;
    } else if (hg) {
      this.currentHypergraph = hg;
    }
    if (conjectureId) this.conjectureId = conjectureId;
    if (twinMode !== null) this.twinMode = Boolean(twinMode);
    this._hoveredCardIdx = -1;
    this._selectedCardIdx = -1;
    this._evaluateAndRebuild();
  }

  _getDisplayHypergraph() {
    if (this.conjectureId === 'frankl' && this.franklAutoClose && this.evaluation?.closedMatrix) {
      if (this.evaluation.addedEdges > 0) {
        return createHypergraphRecord({
          id: `${this.currentHypergraph.id}-union-closed`,
          name: `Cl∪(${this.currentHypergraph.name})`,
          matrix: this.evaluation.closedMatrix,
          source: 'operation',
          vertexLabels: this.currentHypergraph.vertexLabels,
          canonicalize: false,
        });
      }
    }
    return this.currentHypergraph;
  }

  _evaluateAndRebuild() {
    this._clearModels();

    const hg = this.currentHypergraph;
    if (this.conjectureId === 'frankl') {
      this.evaluation = evaluateFrankl(hg.matrix, {
        autoClose: this.franklAutoClose,
        includeEmptySet: this.franklIncludeEmpty,
      });
      this.activeWitness = this.evaluation.witness;
    } else if (this.conjectureId === 'ryser') {
      this.evaluation = evaluateRyser(hg, { witnessMode: this.ryserWitnessMode });
      this.activeWitness = this.evaluation.witness;
    } else if (this.conjectureId === 'property-b') {
      this.evaluation = evaluatePropertyB(hg);
      this.activeWitness = this.evaluation.witness;
    } else if (this.conjectureId === 'sunflower') {
      this.evaluation = evaluateSunflowerAndChvatal(hg.matrix);
      this.activeWitness = this.evaluation.witness;
    } else {
      // Reconstruction Conjecture
      if (this.twinMode) {
        const k43 = getBenchmarkById('bench-k43').record;
        const k43Plus = getBenchmarkById('bench-k43-plus').record;
        this.evaluation = {
          ...evaluateReconstructionDeck(k43, { mode: this.deckMode }),
          twinComparison: compareReconstructionDecks(k43.matrix, k43Plus.matrix, {
            mode: this.deckMode,
          }),
          twinA: k43,
          twinB: k43Plus,
        };
      } else {
        this.evaluation = evaluateReconstructionDeck(hg, { mode: this.deckMode });
      }
      this.activeWitness = null;
    }

    const displayHg = this._getDisplayHypergraph();
    const isRecon = this.conjectureId === 'reconstruction';

    // Reset positions
    this.primaryRig.position.set(0, 0, 0);
    this.twinRig.visible = false;
    this.deckRig.visible = false;

    const effectiveLayout =
      this.layoutMode === 'auto'
        ? displayHg.numEdges > 3 && displayHg.numVertices > 3
          ? 'force-hull-3d'
          : 'auto'
        : this.layoutMode;

    if (isRecon && this.twinMode && this.evaluation.twinA && this.evaluation.twinB) {
      // Side-by-side non-reconstructible twin pair (K_4^(3) vs K_4^(3) ∪ {V})
      this.primaryModel = buildHypergraphModel(this.evaluation.twinA, {
        layoutMode: effectiveLayout,
        scale: 0.78,
        interactive: false,
      });
      this.primaryRig.position.set(-1.95, 0.1, 0);
      this.primaryRig.add(this.primaryModel.group);

      this.twinModel = buildHypergraphModel(this.evaluation.twinB, {
        layoutMode: effectiveLayout,
        scale: 0.78,
        interactive: false,
      });
      this.twinRig.position.set(1.95, 0.1, 0);
      this.twinRig.visible = true;
      this.twinRig.add(this.twinModel.group);

      const bridgeCurve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(-1.35, 0.9, 0),
        new THREE.Vector3(0, 1.65, 0.4),
        new THREE.Vector3(1.35, 0.9, 0)
      );
      this._twinBridgeLine = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(bridgeCurve.getPoints(32)),
        new THREE.LineDashedMaterial({
          color: 0xc084fc,
          dashSize: 0.14,
          gapSize: 0.08,
          transparent: true,
          opacity: 0.85,
        })
      );
      this._twinBridgeLine.computeLineDistances();
      this.stageRig.add(this._twinBridgeLine);
    } else if (isRecon) {
      // Central Hero H + Interactive 3D Orbital Deletion Deck Ring {H - v_i}
      this.primaryModel = buildHypergraphModel(displayHg, {
        layoutMode: effectiveLayout,
        scale: 0.74,
        interactive: false,
      });
      this.primaryRig.add(this.primaryModel.group);
      this.deckRig.visible = true;
      this._buildOrbitalDeckRing(this.evaluation.cards || []);
    } else {
      // Standard single hero specimen with live 3D witness overlay
      this.primaryModel = buildHypergraphModel(displayHg, {
        layoutMode: effectiveLayout,
        scale: 1.0,
        interactive: false,
      });
      this.primaryRig.add(this.primaryModel.group);
    }

    this.favoriteCrystal.setFavorited(hypergraphBookmarks.isFavorited(displayHg));
    this._updateReconstructionWitness();
    this._syncHUD();
    this._updateCameraFraming(false);

    if (this.isSceneActive) {
      this.onStateSnapshot?.(
        this.getHistorySnapshot(),
        `Conjectures · ${this.conjectureId}`
      );
    }
  }

  _buildOrbitalDeckRing(cards) {
    const visibleCards = cards.slice(0, MAX_ORBITAL_DECK_CARDS);
    const count = visibleCards.length;
    if (count === 0) return;

    const radius = count <= 4 ? 2.65 : count <= 7 ? 2.95 : 3.25;
    const cardScale = count <= 4 ? 0.36 : count <= 7 ? 0.3 : 0.24;

    // Subtle orbital track torus
    const orbitGeo = new THREE.TorusGeometry(radius, 0.012, 8, 72);
    const orbitMat = new THREE.MeshBasicMaterial({
      color: 0xc084fc,
      transparent: true,
      opacity: 0.3,
      toneMapped: false,
    });
    const orbitMesh = new THREE.Mesh(orbitGeo, orbitMat);
    orbitMesh.rotation.x = Math.PI * 0.44;
    orbitMesh.raycast = () => {};
    orbitMesh.userData.isAestheticDecor = true;
    this.deckRig.add(orbitMesh);
    this._deckDecorDisposables.push(orbitGeo, orbitMat);

    const CLASS_COLORS = [0xc084fc, 0x38bdf8, 0xfbbf24, 0x34d399, 0xff2a5f, 0xf97316];
    const spokePts = [];

    visibleCards.forEach((card, idx) => {
      const angle = (idx / count) * Math.PI * 2 + Math.PI / 2;
      const x = Math.cos(angle) * radius;
      const y = Math.sin(angle) * radius * 0.42;
      const z = Math.sin(angle) * radius * 0.88;

      const holder = new THREE.Group();
      holder.position.set(x, y, z);

      const model = buildHypergraphModel(card.record, {
        layoutMode: 'auto',
        scale: cardScale,
        interactive: false,
      });
      holder.add(model.group);

      const clsColorHex = CLASS_COLORS[card.classIndex % CLASS_COLORS.length];
      const ringGeo = new THREE.RingGeometry(0.62, 0.7, 32);
      const ringMat = new THREE.MeshBasicMaterial({
        color: clsColorHex,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.5,
        depthWrite: false,
        toneMapped: false,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = -Math.PI * 0.42;
      ring.position.y = -0.58;
      ring.raycast = () => {};
      ring.userData.isAestheticDecor = true;
      holder.add(ring);

      const hitGeo = new THREE.SphereGeometry(0.75, 10, 10);
      const hitMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });
      const hit = new THREE.Mesh(hitGeo, hitMat);
      hit.userData = { deckCardIndex: idx };
      holder.add(hit);
      this.deckHitTargets.push(hit);

      this.deckRig.add(holder);
      this.deckCards.push({
        index: idx,
        card,
        holder,
        model,
        ringGeo,
        ringMat,
        hitGeo,
        hitMat,
        hoverBlend: 0,
      });

      spokePts.push(new THREE.Vector3(0, 0, 0), new THREE.Vector3(x, y, z));
    });

    if (spokePts.length > 0) {
      const spokeGeo = new THREE.BufferGeometry().setFromPoints(spokePts);
      const spokeMat = new THREE.LineBasicMaterial({
        color: 0xa78bfa,
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
      });
      const spokes = new THREE.LineSegments(spokeGeo, spokeMat);
      spokes.raycast = () => {};
      this.deckRig.add(spokes);
      this._deckDecorDisposables.push(spokeGeo, spokeMat);
    }
  }

  _updateReconstructionWitness() {
    if (this.conjectureId !== 'reconstruction' || this.twinMode) return;
    const focusIdx = this._hoveredCardIdx >= 0 ? this._hoveredCardIdx : this._selectedCardIdx;
    if (focusIdx >= 0 && this.evaluation?.cards?.[focusIdx]) {
      const card = this.evaluation.cards[focusIdx];
      this.activeWitness = {
        kind: 'reconstruction-del',
        title: `Deleting Vertex ${card.deletedLabel} → ${card.numVertices}V × ${card.numEdges}E`,
        detail: `Deleted vertex illuminated in pulsing crimson on central H (isomorphism class #${card.classIndex + 1}, mult ×${card.multiplicity}).`,
        vertexIndices: [card.deletedVertex],
        edgeIndices: [],
        dimOthers: false,
        highlightColorHex: 0xff2a5f,
      };
    } else {
      this.activeWitness = null;
    }
  }

  _syncHUD() {
    this.hud.setState({
      conjectureId: this.conjectureId,
      hypergraph: this.currentHypergraph,
      displayHypergraph: this._getDisplayHypergraph(),
      evaluation: this.evaluation,
      franklAutoClose: this.franklAutoClose,
      franklIncludeEmpty: this.franklIncludeEmpty,
      ryserWitnessMode: this.ryserWitnessMode,
      deckMode: this.deckMode,
      twinMode: this.twinMode,
      selectedCardIdx: this._selectedCardIdx,
      layoutMode: this.layoutMode,
      witness: this.activeWitness,
    });
  }

  _toggleFavoriteCurrent() {
    const displayHg = this._getDisplayHypergraph();
    if (!displayHg) return;
    const nowFav = hypergraphBookmarks.toggleFavorite(displayHg);
    this.favoriteCrystal.setFavorited(nowFav, { celebrate: true });
  }

  getHistorySnapshot() {
    const isBench = CONJECTURE_BENCHMARKS.some((b) => b.id === this.currentHypergraph?.id);
    return {
      conjectureId: this.conjectureId,
      hypergraphId: this.currentHypergraph?.id,
      presetId: isBench ? this.currentHypergraph.id : null,
      source: this.currentHypergraph?.source,
      word: this.currentHypergraph?.word,
      matrix:
        !isBench && this.currentHypergraph?.source !== 'catalog'
          ? this.currentHypergraph?.matrix
          : null,
      name: `${this.conjectureId} · ${this.currentHypergraph?.name || ''}`,
      franklAutoClose: this.franklAutoClose,
      ryserWitnessMode: this.ryserWitnessMode,
      deckMode: this.deckMode,
      twinMode: this.twinMode,
    };
  }

  restoreHistorySnapshot(snap) {
    if (!snap) return;
    this.conjectureId = snap.conjectureId || 'frankl';
    this.franklAutoClose = snap.franklAutoClose !== undefined ? Boolean(snap.franklAutoClose) : true;
    this.ryserWitnessMode = snap.ryserWitnessMode || 'both';
    this.deckMode = snap.deckMode || 'weak';
    this.twinMode = Boolean(snap.twinMode);

    if (snap.presetId) {
      this.currentHypergraph = getBenchmarkById(snap.presetId).record;
    } else if (snap.source === 'catalog' && snap.hypergraphId) {
      this.currentHypergraph = getHypergraphById(snap.hypergraphId);
    } else if (Array.isArray(snap.matrix)) {
      this.currentHypergraph = createHypergraphRecord({
        id: snap.hypergraphId,
        name: snap.name,
        matrix: snap.matrix,
        source: snap.source || 'custom',
        canonicalize: false,
      });
    }
    this._evaluateAndRebuild();
  }

  _updateCameraFraming(animate = false) {
    if (!this.isSceneActive) return;
    const isNarrow = this.viewportWidth <= 960;
    const isRecon = this.conjectureId === 'reconstruction';
    const targetZ = isRecon ? (isNarrow ? 9.4 : 8.1) : isNarrow ? 7.6 : 6.4;
    const targetX = isNarrow ? 0 : -1.45;
    const targetY = isRecon ? 0.35 : 0.15;

    gsap.killTweensOf(this.stageRig.position);
    if (animate) {
      gsap.to(this.stageRig.position, { x: targetX, y: targetY, duration: 0.45, ease: 'power2.out' });
    } else {
      this.stageRig.position.set(targetX, targetY, 0);
      this.camera.position.set(0, isRecon ? 0.85 : 0.2, targetZ);
      this.camera.lookAt(0, 0, 0);
    }

    const aspect = Math.max(this.viewportWidth / Math.max(this.viewportHeight, 1), 0.35);
    const tanHalfFov = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const worldHalfW = targetZ * tanHalfFov * aspect;
    const worldHalfH = targetZ * tanHalfFov;
    this.favoriteCrystal.group.position.set(-worldHalfW * 0.74, worldHalfH * 0.36, 0.25);
  }

  onEnter() {
    this.isSceneActive = true;
    this.viewportWidth = window.innerWidth;
    this.viewportHeight = window.innerHeight;
    this.camera.aspect = this.viewportWidth / Math.max(this.viewportHeight, 1);
    this.camera.updateProjectionMatrix();
    this.hud.mount();
    this._syncHUD();
    this.favoriteCrystal.setFavorited(hypergraphBookmarks.isFavorited(this._getDisplayHypergraph()));
    this.favoriteCrystal.show(this.camera);
    this._updateCameraFraming(false);
    achievements.recordConjectureLab?.();
  }

  onExit() {
    this.isSceneActive = false;
    this.hud.unmount();
    this.favoriteCrystal.hide();
    document.body.style.cursor = 'default';
  }

  resize(width, height) {
    this.viewportWidth = Math.max(width || window.innerWidth, 1);
    this.viewportHeight = Math.max(height || window.innerHeight, 1);
    this.camera.aspect = this.viewportWidth / this.viewportHeight;
    this.camera.updateProjectionMatrix();
    if (this.isSceneActive) {
      this._updateCameraFraming(false);
      this.favoriteCrystal.updateLabelPosition(this.camera);
    }
  }

  handleEscape() {
    if (this.twinMode) {
      this.twinMode = false;
      this._evaluateAndRebuild();
      return true;
    }
    if (this._selectedCardIdx >= 0) {
      this._selectedCardIdx = -1;
      this._updateReconstructionWitness();
      this._syncHUD();
      return true;
    }
    return false;
  }

  onClick(raycaster) {
    if (!raycaster || !this.isSceneActive) return;
    audioEngine.unlock();

    if (this.favoriteCrystal.isHit(raycaster)) {
      this.favoriteCrystal.triggerClick();
      return;
    }

    if (this.deckRig.visible && this.deckHitTargets.length > 0) {
      const hits = raycaster.intersectObjects(this.deckHitTargets, false);
      if (hits.length > 0) {
        const idx = hits[0].object.userData?.deckCardIndex ?? -1;
        if (idx >= 0) {
          this._selectedCardIdx = this._selectedCardIdx === idx ? -1 : idx;
          audioEngine.playNote(NOTE_FREQUENCIES.PORTAL, { fromGesture: true });
          this._updateReconstructionWitness();
          this._syncHUD();
        }
      }
    }
  }

  update(elapsedTime, deltaTime, renderer, raycaster, isActive = true) {
    const dt = Number.isFinite(deltaTime) ? THREE.MathUtils.clamp(deltaTime, -0.1, 0.1) : 0.016;
    const uiDt = Math.max(Math.abs(dt), 0.016);

    if (this.stars) this.stars.rotation.y = elapsedTime * 0.012;

    this.primaryRig.rotation.y = elapsedTime * 0.24;
    this.primaryRig.rotation.x = Math.sin(elapsedTime * 0.28) * 0.12;
    this.primaryModel?.updateVisuals({
      elapsedTime,
      dt,
      camera: this.camera,
      witness: this.activeWitness,
    });

    if (this.twinRig.visible && this.twinModel) {
      this.twinRig.rotation.y = elapsedTime * 0.24;
      this.twinRig.rotation.x = Math.sin(elapsedTime * 0.28) * 0.12;
      this.twinModel.updateVisuals({
        elapsedTime: elapsedTime + 1.1,
        dt,
        camera: this.camera,
      });
    }

    let deckHovered = -1;
    if (this.deckRig.visible) {
      this.deckRig.rotation.y = elapsedTime * 0.12;
      if (isActive && raycaster && this.deckHitTargets.length > 0) {
        const hits = raycaster.intersectObjects(this.deckHitTargets, false);
        if (hits.length > 0) {
          deckHovered = hits[0].object.userData?.deckCardIndex ?? -1;
        }
      }
      if (deckHovered !== this._hoveredCardIdx) {
        this._hoveredCardIdx = deckHovered;
        this._updateReconstructionWitness();
      }
      for (const c of this.deckCards) {
        const isFocus = c.index === this._hoveredCardIdx || c.index === this._selectedCardIdx;
        c.hoverBlend += ((isFocus ? 1 : 0) - c.hoverBlend) * Math.min(1, uiDt * 10);
        c.holder.scale.setScalar(1 + c.hoverBlend * 0.28);
        c.ringMat.opacity = 0.42 + c.hoverBlend * 0.55;
        c.model.group.rotation.y = elapsedTime * 0.48 + c.index * 0.6;
        c.model.updateVisuals({ elapsedTime, dt, camera: this.camera });
      }
    }

    const favHovered = this.favoriteCrystal.update(uiDt, this.camera, raycaster, isActive, true);
    if (isActive && raycaster) {
      document.body.style.cursor = favHovered || deckHovered >= 0 ? 'pointer' : 'default';
    }

    if (!isActive) {
      renderer.render(this.scene, this.camera);
    }
  }

  dispose() {
    this.onExit();
    this._clearModels();
    this.favoriteCrystal.dispose();
    this.hud.dispose();
  }
}
