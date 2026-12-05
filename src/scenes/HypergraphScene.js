/**
 * Scene A: 3D Hypergraph Encyclopedia, Dual Comparison, Puzzle & DB Audiovisualizer
 *
 * - Defaults to Overlapping Pair {{1, 2}, {2, 3}} (translucent red & blue 2-spheres + 3 grey vertices)
 * - Plays deterministic canonical sound loop on click (gesture-unlocking AudioContext, respecting Mute)
 * - Side-by-side T_0 Dual H* comparison with duality bridge + Audition H vs. H*
 * - Embedded animated 3D Quasicrystal Favorite toggle
 * - Direct clickable 3D render-target portal ("SOUND PROOF →") flying smoothly into SoundProofScene
 */

import * as THREE from 'three';
import gsap from 'gsap';
import {
  HYPERGRAPH_CATALOG,
  createHypergraphRecord,
  getDefaultHypergraph,
  getHypergraphById,
} from '../math/hypergraphs.js';
import { CONJECTURE_BENCHMARKS } from '../math/conjectures.js';
import {
  RANDOM_MODE_DEFAULTS,
  sampleRepeatCount,
  sampleWithReplacement,
} from '../math/stochasticRhythm.js';
import {
  buildWitnessOverlay,
  getInvariantsForHypergraph,
} from '../math/hypergraphInvariants.js';
import { buildHypergraphModel } from './components/HypergraphMeshBuilder.js';
import { hypergraphAudio } from '../audio/hypergraphAudio.js';
import { audioEngine, NOTE_FREQUENCIES } from '../services/audioEngine.js';
import { hypergraphBookmarks } from '../services/hypergraphBookmarks.js';
import { achievements } from '../services/achievements.js';
import { FavoriteQuasicrystal } from '../ui/FavoriteQuasicrystal.js';
import { HypergraphHUD } from '../ui/HypergraphHUD.js';

export class HypergraphScene {
  constructor(width, height) {
    this.sceneName = 'Hypergraphs';
    this.parentScene = null;
    this.soundProofScene = null;
    this.opsScene = null;
    this.relationCubeScene = null;
    this.propertyGalleryScene = null;
    this.favoritesScene = null;
    this.conjecturesScene = null;
    this.visualProofsScene = null;
    this.puzzleHubScene = null;
    this.gamesScene = null;
    this.onNavigate = null; // Wired by SceneManager / main.js
    this.onStateSnapshot = null;

    this.viewportWidth = Math.max(width || window.innerWidth, 1);
    this.viewportHeight = Math.max(height || window.innerHeight, 1);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x060913);

    this.defaultCameraZ = 5.9;
    this.previewCameraZ = 4.25;
    this.camera = new THREE.PerspectiveCamera(70, 1, 0.1, 100);
    this.camera.position.set(0, 0, this.previewCameraZ);

    // Lighting tuned for translucent red/blue/gold glass spheres & metallic grey vertices
    this.scene.add(new THREE.AmbientLight(0xdbeafe, 0.78));
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.55);
    keyLight.position.set(5, 6, 7);
    this.scene.add(keyLight);

    const redRim = new THREE.PointLight(0xff2a5f, 1.15, 24);
    redRim.position.set(-5, 2.5, 4);
    this.scene.add(redRim);

    const blueRim = new THREE.PointLight(0x00b4ff, 1.25, 24);
    blueRim.position.set(5, -2, 4);
    this.scene.add(blueRim);

    this._buildAmbientStars();

    // Scene rigs
    this.stageRig = new THREE.Group();
    this.scene.add(this.stageRig);

    this.primaryRig = new THREE.Group();
    this.stageRig.add(this.primaryRig);

    this.dualRig = new THREE.Group();
    this.dualRig.visible = false;
    this.stageRig.add(this.dualRig);

    this._buildDualBridge();
    this._buildSoundProofPortal();

    // Animated 3D Quasicrystal Favorite toggle (upper-left of 3D stage)
    this.favoriteCrystal = new FavoriteQuasicrystal(this.scene, {
      position: new THREE.Vector3(-3.3, 1.65, 0.2),
      onToggle: () => this._toggleFavoriteCurrent(),
    });
    this.favoriteCrystal.hide();

    // State
    this.currentHypergraph = getDefaultHypergraph();
    this.layoutMode = 'auto';
    this.dualCompareOpen = false;
    this.isSceneActive = false;
    this._isTransitioning = false;
    this._hoveredRow = -1;
    this._hoveredCol = -1;
    this._pulseEnergy = 0;
    this._blindAudio = false;
    this._activeStepRow = -1;
    this._activeStepVertices = [];
    this._auditionPhase = null;
    this.activeWitnessKey = null;
    this._activeWitnessOverlay = null;

    // Random Hypergraphs Mode (sampled with replacement, N ~ chosen distribution)
    this.randomConfig = { ...RANDOM_MODE_DEFAULTS };
    this._randomTargetN = this.randomConfig.fixedN;
    this._randomLoopsDone = 0;
    this._randomSampleCount = 0;
    this._unsubCycle = null;

    this.primaryModel = null;
    this.dualModel = null;

    this._pointerNdc = { x: 0, y: 0 };
    this._projVec = new THREE.Vector3();
    this._worldPos = new THREE.Vector3();

    this._onPointerMove = (e) => {
      if (!this.isSceneActive) return;
      this._pointerNdc.x = (e.clientX / Math.max(window.innerWidth, 1)) * 2 - 1;
      this._pointerNdc.y = -(e.clientY / Math.max(window.innerHeight, 1)) * 2 + 1;
    };

    // Build default landing hypergraph {{1, 2}, {2, 3}} immediately for HomeCube preview
    this._rebuildPrimaryModel();

    this.hud = new HypergraphHUD({
      onSelectHypergraph: (hg) => this.setHypergraph(hg, { resetLayoutMode: true }),
      onToggleDual: (open) => this.setDualCompare(open),
      onTogglePlay: () => this.toggleAudio(),
      onAuditionDual: () => this.auditionDualPair(),
      onHoverRow: (idx) => {
        this._hoveredRow = idx;
      },
      onHoverCol: (idx) => {
        this._hoveredCol = idx;
      },
      onPuzzleStateChange: ({ active, blindAudio }) => {
        this._blindAudio = Boolean(active && blindAudio);
        this.primaryRig.visible = !this._blindAudio;
        if (active && this.dualCompareOpen) {
          this.setDualCompare(false);
        }
      },
      onPuzzleSolved: () => {
        this._blindAudio = false;
        this.primaryRig.visible = true;
        this._pulseEnergy = 1.4;
        audioEngine.playSolveChord();
      },
      onLoadDatabase: (dbRecord, mode) => {
        this.layoutMode = mode || 'force-hull-3d';
        this.setHypergraph(dbRecord, { resetLayoutMode: false });
        achievements.recordDatabaseLoad();
      },
      onLayoutModeChange: (mode) => {
        this.layoutMode = mode;
        this._rebuildPrimaryModel();
      },
      onNavigateOps: () => {
        if (this.opsScene && this.onNavigate) {
          this.opsScene.setPrimaryOperand?.(this.currentHypergraph);
          this.onNavigate(this.opsScene);
        }
      },
      onNavigateCube: () => {
        if (this.relationCubeScene && this.onNavigate) {
          this.onNavigate(this.relationCubeScene);
        }
      },
      onNavigatePropertyGrid: (galleryId) => {
        if (this.propertyGalleryScene && this.onNavigate) {
          this.propertyGalleryScene.setGallery(galleryId);
          this.onNavigate(this.propertyGalleryScene);
        }
      },
      onNavigateFavorites: () => {
        if (this.favoritesScene && this.onNavigate) {
          this.onNavigate(this.favoritesScene);
        }
      },
      onNavigateSoundProof: () => this._flyToSoundProof(this.onNavigate),
      onNavigateConjectures: (conjectureId = null) => {
        if (this.conjecturesScene && this.onNavigate) {
          this.conjecturesScene.setHypergraph?.(this.currentHypergraph, {
            conjectureId: conjectureId || undefined,
          });
          this.onNavigate(this.conjecturesScene);
        }
      },
      onNavigateVisualProofs: (proofId = null) => {
        if (this.visualProofsScene && this.onNavigate) {
          if (proofId) this.visualProofsScene.setProof?.(proofId, 0);
          this.onNavigate(this.visualProofsScene);
        }
      },
      onNavigateTransversalOp: () => {
        if (this.opsScene && this.onNavigate) {
          this.opsScene.setUnaryOperation?.('transversal', this.currentHypergraph);
          this.onNavigate(this.opsScene);
        }
      },
      onNavigateBooleanSieve: () => {
        if (this.propertyGalleryScene && this.onNavigate) {
          this.onNavigate(this.propertyGalleryScene);
          this.propertyGalleryScene.focusQueryInput?.();
        }
      },
      onNavigatePuzzleHub: () => {
        if (this.puzzleHubScene && this.onNavigate) {
          this.onNavigate(this.puzzleHubScene);
        }
      },
      onNavigateGamesHub: () => {
        if (this.gamesScene && this.onNavigate) {
          this.onNavigate(this.gamesScene);
        }
      },
      onSelectWitness: (witnessKey) => this.setWitness(witnessKey),
      onRandomConfigChange: (patch) => this.updateRandomConfig(patch),
      onToggleRandomMode: () => this.toggleRandomMode(),
      onResampleRandomNow: () => this.resampleRandomHypergraph({ startAudio: true }),
      onLayoutChange: (animate) => this.updateResponsiveFraming(animate),
    });

    this._unsubStep = null;
    this._unsubAudioState = null;
  }

  _buildAmbientStars() {
    const count = 120;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      pos[i * 3] = (Math.random() - 0.5) * 20;
      pos[i * 3 + 1] = (Math.random() - 0.5) * 14;
      pos[i * 3 + 2] = -3 - Math.random() * 9;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.stars = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        color: 0x64748b,
        size: 0.042,
        transparent: true,
        opacity: 0.5,
        depthWrite: false,
      })
    );
    this.scene.add(this.stars);
  }

  _buildDualBridge() {
    const curve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(-0.75, 0.35, 0),
      new THREE.Vector3(0, 0.95, 0.35),
      new THREE.Vector3(0.75, 0.35, 0)
    );
    const geo = new THREE.BufferGeometry().setFromPoints(curve.getPoints(28));
    const mat = new THREE.LineDashedMaterial({
      color: 0x38bdf8,
      dashSize: 0.12,
      gapSize: 0.08,
      transparent: true,
      opacity: 0.72,
    });
    this.dualBridge = new THREE.Line(geo, mat);
    this.dualBridge.computeLineDistances();
    this.dualBridge.visible = false;
    this.stageRig.add(this.dualBridge);
  }

  _buildSoundProofPortal() {
    this.soundProofRenderTarget = new THREE.WebGLRenderTarget(512, 512);
    this.portalGroup = new THREE.Group();
    this.portalGroup.position.set(-3.3, -1.55, 0.25);

    const geo = new THREE.IcosahedronGeometry(0.56, 0);
    this.portalMat = new THREE.MeshStandardMaterial({
      map: this.soundProofRenderTarget.texture,
      emissive: new THREE.Color(0x06253b),
      emissiveIntensity: 0.55,
      roughness: 0.3,
      metalness: 0.18,
    });
    this.portalMesh = new THREE.Mesh(geo, this.portalMat);
    this.portalMesh.userData.isSoundProofPortal = true;
    this.portalGroup.add(this.portalMesh);

    this.portalEdgeMat = new THREE.LineBasicMaterial({
      color: new THREE.Color(0.15, 0.85, 1.3),
      transparent: true,
      opacity: 0.85,
      toneMapped: false,
    });
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo), this.portalEdgeMat);
    edges.scale.setScalar(1.02);
    edges.raycast = () => {};
    this.portalMesh.add(edges);

    const hit = new THREE.Mesh(
      new THREE.SphereGeometry(0.72, 12, 12),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
    );
    hit.userData.isSoundProofPortal = true;
    this.portalGroup.add(hit);
    this.portalHitTarget = hit;

    this.portalGroup.visible = false;
    this.scene.add(this.portalGroup);

    this.portalLabelEl = document.createElement('button');
    this.portalLabelEl.type = 'button';
    this.portalLabelEl.className = 'scene-portal-label scene-portal-label--loom';
    this.portalLabelEl.textContent = 'SOUND PROOF →';
    this.portalLabelEl.hidden = true;
    this.portalLabelEl.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.portalLabelEl.addEventListener('click', (e) => {
      e.stopPropagation();
      audioEngine.unlock();
      audioEngine.playNote(NOTE_FREQUENCIES.PORTAL, { fromGesture: true });
      this._keepAudioOnExit = true;
      this._flyToSoundProof(this.onNavigate);
    });
    document.body.appendChild(this.portalLabelEl);

    this._portalHovered = false;
    this._portalHoverBlend = 0;
  }

  _clearGroup(group, modelRef) {
    if (modelRef) {
      group.remove(modelRef.group);
      modelRef.dispose();
    }
  }

  _rebuildPrimaryModel() {
    this._clearGroup(this.primaryRig, this.primaryModel);
    const effectiveMode =
      this.currentHypergraph.source === 'database' ? this.layoutMode : 'auto';
    this.primaryModel = buildHypergraphModel(this.currentHypergraph, {
      layoutMode: effectiveMode,
      scale: 1.0,
      interactive: true,
    });
    this.primaryRig.add(this.primaryModel.group);

    if (this.dualCompareOpen) {
      this._rebuildDualModel();
    }
  }

  _rebuildDualModel() {
    this._clearGroup(this.dualRig, this.dualModel);
    if (!this.currentHypergraph?.dual) {
      this.dualModel = null;
      return;
    }
    const dualRecord = createHypergraphRecord({
      id: `${this.currentHypergraph.id}-dual`,
      name: `${this.currentHypergraph.name} Dual H*`,
      matrix: this.currentHypergraph.dual.matrix,
      canonicalize: false,
    });
    this.dualModel = buildHypergraphModel(dualRecord, {
      layoutMode: 'auto',
      scale: 0.92,
      interactive: false,
    });
    this.dualRig.add(this.dualModel.group);
  }

  _toggleFavoriteCurrent() {
    if (!this.currentHypergraph) return;
    const nowFav = hypergraphBookmarks.toggleFavorite(this.currentHypergraph);
    this.favoriteCrystal.setFavorited(nowFav, { celebrate: true });
  }

  setWitness(witnessKey, { silent = false } = {}) {
    const nextKey = witnessKey && witnessKey === this.activeWitnessKey ? null : witnessKey || null;
    this.activeWitnessKey = nextKey;
    if (nextKey) {
      const inv = getInvariantsForHypergraph(this.currentHypergraph);
      this._activeWitnessOverlay = buildWitnessOverlay(nextKey, inv, this.currentHypergraph?.matrix || []);
      if (!silent) {
        this._pulseEnergy = 0.35;
        achievements.recordWitnessHighlight?.();
      }
    } else {
      this._activeWitnessOverlay = null;
    }
    this.hud.setHypergraph(this.currentHypergraph, {
      dualCompareOpen: this.dualCompareOpen,
      activeWitnessKey: this.activeWitnessKey,
      witnessOverlay: this._activeWitnessOverlay,
    });
    if (this.isSceneActive && !silent) {
      this.onStateSnapshot?.(this.getHistorySnapshot(), `Hypergraphs · ${this.currentHypergraph.name}`);
    }
  }

  setHypergraph(hypergraph, { resetLayoutMode = false, openTab = null, witnessKey = null } = {}) {
    if (!hypergraph) return;
    this.currentHypergraph = hypergraph;
    if (resetLayoutMode && hypergraph.source !== 'database') {
      this.layoutMode = 'auto';
    }
    this._hoveredRow = -1;
    this._hoveredCol = -1;
    this._pulseEnergy = 0.45;
    this.activeWitnessKey = witnessKey || null;
    this._activeWitnessOverlay = this.activeWitnessKey
      ? buildWitnessOverlay(
          this.activeWitnessKey,
          getInvariantsForHypergraph(this.currentHypergraph),
          this.currentHypergraph.matrix
        )
      : null;
    this._rebuildPrimaryModel();
    this.favoriteCrystal.setFavorited(hypergraphBookmarks.isFavorited(this.currentHypergraph));

    if (hypergraphAudio.isPlaying) {
      hypergraphAudio.setMatrix(this.currentHypergraph.matrix, { preservePlayback: true });
    }

    if (openTab) {
      this.hud.setTab(openTab);
    }
    this.hud.setHypergraph(this.currentHypergraph, {
      dualCompareOpen: this.dualCompareOpen,
      activeWitnessKey: this.activeWitnessKey,
      witnessOverlay: this._activeWitnessOverlay,
    });

    if (this.isSceneActive) {
      achievements.recordHypergraphInspect(this.currentHypergraph);
      this.onStateSnapshot?.(this.getHistorySnapshot(), `Hypergraphs · ${this.currentHypergraph.name}`);
      this.updateResponsiveFraming(true);
    }
  }

  openPuzzleStage(stageId, { returnToHub = false } = {}) {
    this._returnToPuzzleHub = Boolean(returnToHub);
    this.hud.openPuzzleStageById(stageId);
    if (this.isSceneActive) {
      this.onStateSnapshot?.(
        this.getHistorySnapshot(),
        `Hypergraphs · Puzzle (${this.currentHypergraph?.name || stageId})`
      );
    }
  }

  getHistorySnapshot() {
    return {
      hypergraphId: this.currentHypergraph?.id,
      source: this.currentHypergraph?.source,
      word: this.currentHypergraph?.word,
      matrix: this.currentHypergraph?.source !== 'catalog' ? this.currentHypergraph?.matrix : null,
      name: this.currentHypergraph?.name,
      dualCompareOpen: this.dualCompareOpen,
      layoutMode: this.layoutMode,
      activeWitnessKey: this.activeWitnessKey,
      tab: this.hud?.activeTab || 'encyclopedia',
      puzzleStageId: this.hud?.activeTab === 'puzzle' ? this.currentHypergraph?.id : null,
    };
  }

  restoreHistorySnapshot(snap) {
    if (!snap) return;
    if (snap.tab === 'puzzle' && (snap.puzzleStageId || snap.hypergraphId)) {
      this.hud.openPuzzleStageById(snap.puzzleStageId || snap.hypergraphId);
      return;
    }
    if (snap.source === 'catalog' && snap.hypergraphId) {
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
    this.layoutMode = snap.layoutMode || 'auto';
    this.dualCompareOpen = Boolean(snap.dualCompareOpen);
    this.activeWitnessKey = snap.activeWitnessKey || null;
    this._activeWitnessOverlay = this.activeWitnessKey
      ? buildWitnessOverlay(
          this.activeWitnessKey,
          getInvariantsForHypergraph(this.currentHypergraph),
          this.currentHypergraph.matrix
        )
      : null;
    this._rebuildPrimaryModel();
    if (this.isSceneActive) {
      this.hud.setHypergraph(this.currentHypergraph, {
        dualCompareOpen: this.dualCompareOpen,
        activeWitnessKey: this.activeWitnessKey,
        witnessOverlay: this._activeWitnessOverlay,
      });
      this.setDualCompare(this.dualCompareOpen, false);
    }
  }

  setDualCompare(open, animate = true) {
    const next = Boolean(open);
    this.dualCompareOpen = next;
    this.hud.setHypergraph(this.currentHypergraph, {
      dualCompareOpen: next,
      activeWitnessKey: this.activeWitnessKey,
      witnessOverlay: this._activeWitnessOverlay,
    });
    if (this.isSceneActive) {
      this.onStateSnapshot?.(this.getHistorySnapshot(), `Hypergraphs · ${this.currentHypergraph.name}`);
    }

    gsap.killTweensOf(this.primaryRig.position);
    gsap.killTweensOf(this.primaryRig.scale);
    gsap.killTweensOf(this.dualRig.position);
    gsap.killTweensOf(this.dualRig.scale);

    if (next) {
      achievements.recordDualComparison();
      this._rebuildDualModel();
      this.dualRig.visible = true;
      this.dualBridge.visible = true;

      if (animate) {
        this.dualRig.position.set(1.95, 0, 0);
        this.dualRig.scale.setScalar(0.01);
        gsap.to(this.primaryRig.position, { x: -1.95, duration: 0.6, ease: 'power3.out' });
        gsap.to(this.primaryRig.scale, { x: 0.78, y: 0.78, z: 0.78, duration: 0.6, ease: 'power3.out' });
        gsap.to(this.dualRig.scale, { x: 0.78, y: 0.78, z: 0.78, duration: 0.65, ease: 'back.out(1.35)' });
      } else {
        this.primaryRig.position.set(-1.95, 0, 0);
        this.primaryRig.scale.setScalar(0.78);
        this.dualRig.position.set(1.95, 0, 0);
        this.dualRig.scale.setScalar(0.78);
      }
    } else {
      this.dualBridge.visible = false;
      if (animate) {
        gsap.to(this.primaryRig.position, { x: 0, duration: 0.55, ease: 'power3.out' });
        gsap.to(this.primaryRig.scale, { x: 1, y: 1, z: 1, duration: 0.55, ease: 'power3.out' });
        gsap.to(this.dualRig.scale, {
          x: 0.01,
          y: 0.01,
          z: 0.01,
          duration: 0.35,
          ease: 'power2.in',
          onComplete: () => {
            if (!this.dualCompareOpen) this.dualRig.visible = false;
          },
        });
      } else {
        this.primaryRig.position.set(0, 0, 0);
        this.primaryRig.scale.setScalar(1);
        this.dualRig.visible = false;
      }
    }

    this.updateResponsiveFraming(animate);
  }

  toggleAudio() {
    audioEngine.unlock();
    const playing = hypergraphAudio.toggle(this.currentHypergraph.matrix);
    if (playing) {
      this._pulseEnergy = 0.55;
    } else if (this.randomConfig.enabled) {
      this.randomConfig.enabled = false;
      this._syncRandomHUD();
    }
  }

  _getRandomPool() {
    switch (this.randomConfig.pool) {
      case 'catalog-all':
        return HYPERGRAPH_CATALOG;
      case 'catalog-3e':
        return HYPERGRAPH_CATALOG.filter((h) => h.numEdges === 3);
      case 'non-helly':
        return HYPERGRAPH_CATALOG.filter((h) => !h.properties.isHelly);
      case 'self-dual':
        return HYPERGRAPH_CATALOG.filter((h) => h.properties.isSelfDual);
      case 'catalog-plus-benchmarks':
        return [
          ...HYPERGRAPH_CATALOG.filter((h) => h.numEdges > 0),
          ...CONJECTURE_BENCHMARKS.map((b) => b.record),
        ];
      case 'catalog-nonempty':
      default:
        return HYPERGRAPH_CATALOG.filter((h) => h.numEdges > 0);
    }
  }

  _syncRandomHUD() {
    this.hud.setRandomState({
      config: { ...this.randomConfig },
      currentLoop: this._randomLoopsDone + 1,
      targetN: this._randomTargetN,
      sampleCount: this._randomSampleCount,
    });
  }

  updateRandomConfig(patch = {}) {
    this.randomConfig = { ...this.randomConfig, ...patch };
    if (patch.fixedN !== undefined && this.randomConfig.distType === 'fixed') {
      this._randomTargetN = Math.max(1, Math.round(Number(this.randomConfig.fixedN) || 1));
    }
    this._syncRandomHUD();
  }

  toggleRandomMode() {
    audioEngine.unlock();
    if (this.randomConfig.enabled) {
      this.randomConfig.enabled = false;
      hypergraphAudio.stop();
      this._syncRandomHUD();
      return;
    }
    this.randomConfig.enabled = true;
    this.resampleRandomHypergraph({ startAudio: true });
  }

  resampleRandomHypergraph({ startAudio = false } = {}) {
    const pool = this._getRandomPool();
    const picked = sampleWithReplacement(pool);
    if (!picked) return false;

    this._randomTargetN = sampleRepeatCount(this.randomConfig);
    this._randomLoopsDone = 0;
    this._randomSampleCount += 1;

    const useForce = picked.numEdges > 3 && picked.numVertices > 3;
    if (useForce) this.layoutMode = 'force-hull-3d';
    else this.layoutMode = 'auto';

    this.setHypergraph(picked, { resetLayoutMode: false });

    if (startAudio && !hypergraphAudio.isPlaying) {
      hypergraphAudio.start(picked.matrix, { fromGesture: true });
    }
    this._syncRandomHUD();
    return true;
  }

  _handleAudioCycleComplete() {
    if (!this.isSceneActive || !this.randomConfig.enabled) return false;
    this._randomLoopsDone += 1;
    if (this._randomLoopsDone >= this._randomTargetN) {
      return this.resampleRandomHypergraph({ startAudio: false });
    }
    this._syncRandomHUD();
    return false;
  }

  auditionDualPair() {
    if (!this.dualCompareOpen) this.setDualCompare(true);
    hypergraphAudio.auditionPair(
      this.currentHypergraph.matrix,
      this.currentHypergraph.dual?.matrix || [],
      {
        cyclesPerMatrix: 2,
        onPhaseChange: (phase) => {
          this._auditionPhase = phase;
        },
        onComplete: () => {
          this._auditionPhase = null;
        },
      }
    );
  }

  _flyToSoundProof(navigate) {
    if (this._isTransitioning || !this.soundProofScene || !navigate) return;
    this._isTransitioning = true;
    this.portalLabelEl.hidden = true;
    this.favoriteCrystal.hide();
    document.body.style.cursor = 'default';

    this.soundProofScene.setHypergraph(this.currentHypergraph, {
      keepPlaying: hypergraphAudio.isPlaying,
    });

    const targetPos = new THREE.Vector3();
    this.portalGroup.getWorldPosition(targetPos);
    const lookTarget = { x: 0, y: 0, z: 0 };

    gsap.killTweensOf(this.camera.position);
    const tl = gsap.timeline({
      onComplete: () => {
        this._isTransitioning = false;
        navigate(this.soundProofScene);
      },
    });
    tl.to(
      this.camera.position,
      {
        x: targetPos.x,
        y: targetPos.y,
        z: targetPos.z + 1.15,
        duration: 0.72,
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
        duration: 0.72,
        ease: 'power2.inOut',
        onUpdate: () => this.camera.lookAt(lookTarget.x, lookTarget.y, lookTarget.z),
      },
      0
    );
  }

  updateResponsiveFraming(animate = false) {
    if (!this.isSceneActive || this._isTransitioning) return;

    const width = Math.max(this.viewportWidth || window.innerWidth, 1);
    const height = Math.max(this.viewportHeight || window.innerHeight, 1);
    const aspect = Math.max(width / height, 0.35);
    const tanHalfFov = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));

    const reservedRightPx = this.hud.getReservedRightWidth(width);
    const effectiveReservedPx = reservedRightPx > 0 ? Math.min(reservedRightPx, width * 0.44) : 0;
    const freeFraction = Math.max((width - effectiveReservedPx) / width, 0.5);

    const spanHalfW = this.dualCompareOpen ? 4.1 : 2.75;
    const requiredZWidth = spanHalfW / (0.82 * freeFraction * aspect * tanHalfFov);
    const requiredZHeight = 3.1 / tanHalfFov;
    const targetZ = THREE.MathUtils.clamp(
      Math.max(this.defaultCameraZ, requiredZWidth, requiredZHeight),
      this.defaultCameraZ,
      10.8
    );

    const worldHalfW = targetZ * tanHalfFov * aspect;
    const worldHalfH = targetZ * tanHalfFov;

    const rawShiftX = effectiveReservedPx > 0 ? -(effectiveReservedPx / width) * worldHalfW : 0;
    const maxShift = Math.max(0, worldHalfW - 2.4);
    const targetX = Math.max(rawShiftX, -maxShift);
    const targetY = 0.25;

    // Anchor 3D Sound Proof portal & 3D Quasicrystal cleanly on left edge, clear of header & bottom Nav Dock
    const leftEdgeX = -worldHalfW * 0.74;
    const portalY = -worldHalfH * 0.36;
    const favY = worldHalfH * 0.36;

    gsap.killTweensOf(this.stageRig.position);
    gsap.killTweensOf(this.camera.position);

    if (animate) {
      gsap.to(this.stageRig.position, { x: targetX, y: targetY, duration: 0.55, ease: 'power2.out' });
      gsap.to(this.camera.position, { x: 0, y: 0, z: targetZ, duration: 0.55, ease: 'power2.out' });
    } else {
      this.stageRig.position.set(targetX, targetY, 0);
      this.camera.position.set(0, 0, targetZ);
      this.camera.lookAt(0, 0, 0);
    }

    this.portalGroup.position.set(leftEdgeX, portalY, 0.3);
    this.favoriteCrystal.group.position.set(leftEdgeX, favY, 0.3);
  }

  onEnter() {
    this.isSceneActive = true;
    this._isTransitioning = false;
    this._blindAudio = false;
    this.primaryRig.visible = true;

    this.viewportWidth = window.innerWidth;
    this.viewportHeight = window.innerHeight;
    this.camera.aspect = this.viewportWidth / Math.max(this.viewportHeight, 1);
    this.camera.updateProjectionMatrix();
    this.camera.position.set(0, 0, this.defaultCameraZ);
    this.camera.lookAt(0, 0, 0);

    this.portalGroup.visible = true;
    this.portalLabelEl.hidden = false;
    this.favoriteCrystal.setFavorited(hypergraphBookmarks.isFavorited(this.currentHypergraph));
    this.favoriteCrystal.show(this.camera);

    this.hud.mount();
    this.hud.setHypergraph(this.currentHypergraph, {
      dualCompareOpen: this.dualCompareOpen,
      activeWitnessKey: this.activeWitnessKey,
      witnessOverlay: this._activeWitnessOverlay,
    });

    this._unsubStep = hypergraphAudio.subscribeStep((rowIdx, activeVerts, meta) => {
      this._activeStepRow = rowIdx;
      this._activeStepVertices = activeVerts;
      this._auditionPhase = meta?.auditionPhase || null;
      this.hud.setStepHighlight(rowIdx, activeVerts, meta?.timing || null);
    });

    this._unsubCycle = hypergraphAudio.subscribeCycle(() => this._handleAudioCycleComplete());
    this._syncRandomHUD();

    this._unsubAudioState = hypergraphAudio.subscribeState(({ isPlaying, auditionPhase }) => {
      if (!isPlaying) {
        this._activeStepRow = -1;
        this._activeStepVertices = [];
        this._auditionPhase = null;
      } else {
        this._auditionPhase = auditionPhase;
      }
    });

    window.addEventListener('pointermove', this._onPointerMove, { passive: true });
    this.updateResponsiveFraming(false);
    this._updatePortalLabel();
  }

  onExit() {
    this.isSceneActive = false;
    this._isTransitioning = false;
    window.removeEventListener('pointermove', this._onPointerMove);

    this._unsubStep?.();
    this._unsubStep = null;
    this._unsubCycle?.();
    this._unsubCycle = null;
    this._unsubAudioState?.();
    this._unsubAudioState = null;
    this.randomConfig.enabled = false;

    // Stop audio when leaving unless SoundProofScene explicitly takes over
    if (!this._keepAudioOnExit) {
      hypergraphAudio.stop();
    }
    this._keepAudioOnExit = false;

    this.hud.unmount();
    this.favoriteCrystal.hide();
    this.portalGroup.visible = false;
    this.portalLabelEl.hidden = true;
    this.dualRig.visible = false;
    this.dualBridge.visible = false;
    this.dualCompareOpen = false;

    // Restore clean centered square framing for HomeCube's live off-screen portal preview
    this.stageRig.position.set(0, 0, 0);
    this.stageRig.rotation.set(0, 0, 0);
    this.primaryRig.position.set(0, 0, 0);
    this.primaryRig.scale.setScalar(1);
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
      this.updateResponsiveFraming(false);
      this._updatePortalLabel();
      this.favoriteCrystal.updateLabelPosition(this.camera);
    }
  }

  handleEscape() {
    if (this.activeWitnessKey) {
      this.setWitness(null);
      return true;
    }
    if (this.dualCompareOpen) {
      this.setDualCompare(false);
      return true;
    }
    if (this.hud.activeTab !== 'encyclopedia') {
      this.hud.setTab('encyclopedia');
      return true;
    }
    return false;
  }

  onClick(raycaster, navigate) {
    if (!raycaster || !this.isSceneActive || this._isTransitioning) return;

    audioEngine.unlock();

    if (this.favoriteCrystal.isHit(raycaster)) {
      this.favoriteCrystal.triggerClick();
      return;
    }

    if (raycaster.intersectObject(this.portalHitTarget, false).length > 0) {
      audioEngine.playNote(NOTE_FREQUENCIES.PORTAL, { fromGesture: true });
      this._keepAudioOnExit = true;
      this._flyToSoundProof(navigate);
      return;
    }

    if (this.primaryModel && this.primaryRig.visible) {
      const hits = raycaster.intersectObjects(this.primaryModel.hitTargets, false);
      if (hits.length > 0) {
        this.toggleAudio();
      }
    }
  }

  _updatePortalLabel() {
    if (!this.isSceneActive || !this.portalGroup.visible || this._isTransitioning) return;
    this.camera.updateMatrixWorld();
    this.portalGroup.getWorldPosition(this._worldPos);
    this._projVec.set(this._worldPos.x, this._worldPos.y - 0.72, this._worldPos.z);
    this._projVec.project(this.camera);

    if (this._projVec.z > 1) {
      this.portalLabelEl.style.opacity = '0';
      return;
    }
    const w = window.innerWidth;
    const h = window.innerHeight;
    const margin = 10;
    const halfW = Math.min(this.portalLabelEl.offsetWidth || 92, w * 0.44) * 0.5;
    const rawX = (this._projVec.x * 0.5 + 0.5) * w;
    const rawY = (-this._projVec.y * 0.5 + 0.5) * h;
    const x = THREE.MathUtils.clamp(rawX, halfW + margin, w - halfW - margin);
    const y = THREE.MathUtils.clamp(rawY, w <= 860 ? 114 : 92, h - (w <= 860 ? 164 : 96));
    this.portalLabelEl.style.opacity = '1';
    this.portalLabelEl.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, 0)`;
  }

  update(elapsedTime, deltaTime, renderer, raycaster, isActive = true) {
    const dt = Number.isFinite(deltaTime) ? THREE.MathUtils.clamp(deltaTime, -0.1, 0.1) : 0.016;
    const uiDt = Math.max(Math.abs(dt), 0.016);
    if (this.stars) this.stars.rotation.y = elapsedTime * 0.014;

    // Render live preview of SoundProofScene into the 3D icosahedral portal texture
    if (isActive && this.soundProofScene && this.portalGroup.visible && !this._isTransitioning) {
      renderer.setRenderTarget(this.soundProofRenderTarget);
      renderer.clear();
      this.soundProofScene.update(elapsedTime, deltaTime, renderer, null, false);
      renderer.setRenderTarget(null);
    }

    this._pulseEnergy = Math.max(0, this._pulseEnergy - dt * 1.45);

    // Smooth gentle orbital sway + subtle pointer parallax
    if (isActive) {
      const targetRotY = Math.sin(elapsedTime * 0.35) * 0.22 + this._pointerNdc.x * 0.32;
      const targetRotX = Math.cos(elapsedTime * 0.24) * 0.08 - this._pointerNdc.y * 0.22;
      this.primaryRig.rotation.y += (targetRotY - this.primaryRig.rotation.y) * Math.min(1, dt * 5);
      this.primaryRig.rotation.x += (targetRotX - this.primaryRig.rotation.x) * Math.min(1, dt * 5);
      if (this.dualRig.visible) {
        this.dualRig.rotation.y = this.primaryRig.rotation.y;
        this.dualRig.rotation.x = this.primaryRig.rotation.x;
      }
    } else {
      // Preview mode inside HomeCube's 2-sphere portal
      this.primaryRig.rotation.y = elapsedTime * 0.42;
      this.primaryRig.rotation.x = Math.sin(elapsedTime * 0.35) * 0.18;
    }

    // Update 3D Euler / DB visuals in lockstep with hypergraphAudio
    const primaryRow = this._auditionPhase === 'H*' ? -1 : this._activeStepRow;
    const primaryVerts = this._auditionPhase === 'H*' ? [] : this._activeStepVertices;
    this.primaryModel?.updateVisuals({
      elapsedTime,
      dt,
      activeRow: primaryRow,
      activeVertices: primaryVerts,
      hoveredRow: this._hoveredRow,
      hoveredCol: this._hoveredCol,
      pulseEnergy: this._pulseEnergy,
      camera: this.camera,
      witness: this._activeWitnessOverlay,
    });

    if (this.dualModel && this.dualRig.visible) {
      const dualRow = this._auditionPhase === 'H*' ? this._activeStepRow : -1;
      const dualVerts = this._auditionPhase === 'H*' ? this._activeStepVertices : [];
      this.dualModel.updateVisuals({
        elapsedTime: elapsedTime + 1.2,
        dt,
        activeRow: dualRow,
        activeVertices: dualVerts,
        pulseEnergy: this._auditionPhase === 'H*' ? 0.25 : 0,
        camera: this.camera,
      });
    }

    // Update Quasicrystal Favorite toggle & SoundProof 3D portal
    const favHovered = this.favoriteCrystal.update(
      uiDt,
      this.camera,
      raycaster,
      isActive,
      !this._isTransitioning
    );

    let portalHovered = false;
    let bodyHovered = false;
    if (isActive && !this._isTransitioning && raycaster && !favHovered) {
      portalHovered = raycaster.intersectObject(this.portalHitTarget, false).length > 0;
      if (!portalHovered && this.primaryModel && this.primaryRig.visible) {
        bodyHovered = raycaster.intersectObjects(this.primaryModel.hitTargets, false).length > 0;
      }
    }

    if (portalHovered && !this._portalHovered) {
      audioEngine.playNote(NOTE_FREQUENCIES.PORTAL);
    }
    this._portalHovered = portalHovered;
    this.portalLabelEl.classList.toggle('is-hovered', portalHovered);

    this._portalHoverBlend += ((portalHovered ? 1 : 0) - this._portalHoverBlend) * Math.min(1, dt * 10);
    this.portalMesh.rotation.y += dt * (0.45 + this._portalHoverBlend * 1.4);
    this.portalMesh.rotation.x += dt * (0.22 + this._portalHoverBlend * 0.65);
    this.portalGroup.scale.setScalar(1 + this._portalHoverBlend * 0.18);

    if (isActive && !this._isTransitioning && raycaster) {
      document.body.style.cursor = favHovered || portalHovered || bodyHovered ? 'pointer' : 'default';
    }

    if (isActive) {
      this._updatePortalLabel();
    } else {
      renderer.render(this.scene, this.camera);
    }
  }

  dispose() {
    this.onExit();
    this._clearGroup(this.primaryRig, this.primaryModel);
    this._clearGroup(this.dualRig, this.dualModel);
    this.favoriteCrystal.dispose();
    this.hud.dispose();
    this.soundProofRenderTarget?.dispose();
    if (this.portalLabelEl && this.portalLabelEl.parentNode) {
      this.portalLabelEl.parentNode.removeChild(this.portalLabelEl);
    }
  }
}
