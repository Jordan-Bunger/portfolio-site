/**
 * Unified 3D Data Structures Laboratory Scene (P8.1)
 *
 * Canonical route: `/structures` (with `?type=<pluginId>&preset=<id>&tab=<tab>`)
 * Supersedes and supersets the Home `Hypergraphs` portal while preserving 100%
 * backward compatibility and 1-click access to the full 13-scene Hypergraph Researcher Workbench.
 *
 * Hosts any structure plugin registered in `structureRegistry` + its 3D visualizer
 * in `rendererRegistry`, with generalized Canonical Soundproof audio playback,
 * 3D Sound Proof Acoustic Loom portal fly-in, Favorite toggle, and unified Interop.
 */

import * as THREE from 'three';
import gsap from 'gsap';
import {
  buildWitnessOverlay,
  getInvariantsForHypergraph,
} from '../math/hypergraphInvariants.js';
import { structureRegistry } from '../math/structures/index.js';
import {
  applyBinaryStructureOp,
  applyUnaryStructureOp,
} from '../math/structureOperations.js';
import { HYPERGRAPH_PLUGIN_ID } from '../math/structures/hypergraphPlugin.js';
import {
  buildFallbackStructureModel,
  getStructureRenderer,
} from './structures/index.js';
import { buildStructuresHubModel } from './structures/structuresHubView.js';
import { hypergraphAudio } from '../audio/hypergraphAudio.js';
import { audioEngine, NOTE_FREQUENCIES } from '../services/audioEngine.js';
import { hypergraphBookmarks } from '../services/hypergraphBookmarks.js';
import { achievements } from '../services/achievements.js';
import { FavoriteQuasicrystal } from '../ui/FavoriteQuasicrystal.js';
import { StructuresHUD } from '../ui/StructuresHUD.js';

export class StructuresScene {
  constructor(width, height) {
    this.sceneName = 'Structures';
    this.parentScene = null;
    this.typeHubScene = null;
    this.hypergraphScene = null;
    this.soundProofScene = null;
    this.onNavigate = null;
    this.onNavigateQuery = null;
    this.onStateSnapshot = null;

    this.viewportWidth = Math.max(width || window.innerWidth, 1);
    this.viewportHeight = Math.max(height || window.innerHeight, 1);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x060913);

    this.defaultCameraZ = 5.95;
    this.previewCameraZ = 4.35;
    this.camera = new THREE.PerspectiveCamera(70, 1, 0.1, 100);
    this.camera.position.set(0, 0, this.previewCameraZ);

    // Balanced studio lighting across all 8 aesthetics
    this.scene.add(new THREE.AmbientLight(0xdbeafe, 0.8));
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.55);
    keyLight.position.set(5, 6, 7);
    this.scene.add(keyLight);

    const pinkRim = new THREE.PointLight(0xff2a5f, 1.15, 24);
    pinkRim.position.set(-5, 2.5, 4);
    this.scene.add(pinkRim);

    const cyanRim = new THREE.PointLight(0x38bdf8, 1.25, 24);
    cyanRim.position.set(5, -2, 4);
    this.scene.add(cyanRim);

    this._buildAmbientStars();

    this.stageRig = new THREE.Group();
    this.scene.add(this.stageRig);

    this.modelRig = new THREE.Group();
    this.stageRig.add(this.modelRig);

    // Subtle orbital structural halo ring around the primary specimen
    this._buildStageHalo();
    this._buildSoundProofPortal();

    // Animated 3D Quasicrystal Favorite toggle (shown for bookmarkable hypergraph instances)
    this.favoriteCrystal = new FavoriteQuasicrystal(this.scene, {
      position: new THREE.Vector3(-3.3, 1.65, 0.2),
      onToggle: () => this._toggleFavoriteCurrent(),
    });
    this.favoriteCrystal.hide();

    // State (defaults to P8.5 3D Structures Hub Constellation!)
    this.viewMode = 'hub'; // 'hub' | 'lab'
    this.hubModel = null;
    this._hoveredHubPortalId = null;

    this.activePlugin = structureRegistry.getDefault();
    this.activeInstance = this.activePlugin ? this.activePlugin.createDefault() : null;
    this.activeParams = this._getDefaultParamsForPlugin(this.activePlugin);
    this.activeWitnessKey = null;
    this._activeWitnessOverlay = null;
    this.currentSoundproofSpec = this.activeInstance
      ? structureRegistry.buildSoundproof(this.activeInstance)
      : null;

    // Expose `currentHypergraph` when viewing a hypergraph in Lab mode
    this.currentHypergraph = null;

    this.isSceneActive = false;
    this._isTransitioning = false;
    this._keepAudioOnExit = false;
    this._pulseEnergy = 0;
    this._activeStepRow = -1;
    this._activeStepVertices = [];
    this.currentModel = null;

    this._projVec = new THREE.Vector3();
    this._worldPos = new THREE.Vector3();
    this._unsubStep = null;

    this._rebuildModel();

    this.hud = new StructuresHUD({
      onEnterHub: () => this.enterHub(),
      onEnterTypeHub: (id) => this.openTypeHub(id || this.activePlugin?.id),
      onSelectStructure: (id, opts) => {
        if (this.viewMode === 'hub' && this.typeHubScene && !opts?.presetId && !opts?.forceLab) {
          this.openTypeHub(id);
        } else {
          this.selectStructure(id, opts || {});
        }
      },
      onSelectPreset: (presetId) => this.selectPreset(presetId),
      onParamChange: (paramId, value, opts) => this.setParam(paramId, value, opts || {}),
      onPluginAction: (action, arg) => this.handlePluginAction(action, arg),
      onSelectWitness: (key) => this.setWitness(key),
      onToggleAudio: () => this.toggleAudio(),
      onAuditionDuality: () => this.auditionDuality(),
      onOpenSoundProof: () => this._flyToSoundProof(this.onNavigate),
      onLaunchWorkbench: () => this.launchFullWorkbench(),
      onNavigateQuery: (query) => this.onNavigateQuery?.(query),
      onImportInstance: (inst) => this.loadInstance(inst),
      onConvertStructure: (targetId) => this.convertActiveTo(targetId),
      onApplyUnaryOp: (opId) => this.applyUnaryOp(opId),
      onApplyBinaryOp: (opId, targetId) => this.applyBinaryOp(opId, targetId),
      onFollowRelation: (targetId, preferConvert) => this.followRelation(targetId, preferConvert),
      onTabChange: () => this._emitSnapshot(),
      onLayoutChange: (animate) => this.updateResponsiveFraming(animate),
    });
  }

  _getDefaultParamsForPlugin(plugin) {
    const out = {};
    for (const p of plugin?.paramSchema || []) {
      out[p.id] = p.defaultValue;
    }
    return out;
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

  _buildStageHalo() {
    const pts = [];
    const r = 2.05;
    for (let i = 0; i <= 72; i += 1) {
      const a = (i / 72) * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r));
    }
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.2,
      depthWrite: false,
    });
    this.stageHalo = new THREE.Line(geo, mat);
    this.stageHalo.position.y = -1.48;
    this.stageHalo.raycast = () => {};
    this.stageRig.add(this.stageHalo);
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

  _rebuildModel() {
    if (this.currentModel) {
      this.modelRig.remove(this.currentModel.group);
      this.currentModel.dispose();
      this.currentModel = null;
    }
    if (this.hubModel) {
      this.modelRig.remove(this.hubModel.group);
      this.hubModel.dispose();
      this.hubModel = null;
    }

    if (this.viewMode === 'hub') {
      this.currentHypergraph = null;
      const livePlugins = structureRegistry.list({ status: 'live' });
      this.hubModel = buildStructuresHubModel(livePlugins, { registry: structureRegistry, scale: 1.0 });
      this.modelRig.add(this.hubModel.group);
      return;
    }

    if (!this.activeInstance) return;

    this.currentSoundproofSpec = structureRegistry.buildSoundproof(this.activeInstance);
    this.currentHypergraph =
      this.activeInstance.structureId === HYPERGRAPH_PLUGIN_ID ? this.activeInstance.data : null;

    const renderer = getStructureRenderer(this.activeInstance.structureId);
    if (renderer) {
      this.currentModel = renderer.buildModel(this.activeInstance, {
        params: this.activeParams,
        scale: 1.0,
        interactive: true,
        witnessOverlay: this._activeWitnessOverlay,
      });
    } else {
      this.currentModel = buildFallbackStructureModel(this.activeInstance, {
        soundproofSpec: this.currentSoundproofSpec,
        scale: 1.0,
        interactive: true,
      });
    }
    this.modelRig.add(this.currentModel.group);
  }

  _syncHUD({ preserveFocus = false } = {}) {
    this.hud.setState({
      viewMode: this.viewMode,
      plugin: this.activePlugin,
      instance: this.activeInstance,
      params: this.activeParams,
      activeWitnessKey: this.activeWitnessKey,
      soundproofSpec: this.currentSoundproofSpec,
      preserveFocus,
    });
    if (this.viewMode === 'lab' && this.currentHypergraph) {
      this.favoriteCrystal.setFavorited(hypergraphBookmarks.isFavorited(this.currentHypergraph));
      if (this.isSceneActive) this.favoriteCrystal.show(this.camera);
    } else {
      this.favoriteCrystal.hide();
    }
  }

  _emitSnapshot() {
    if (!this.isSceneActive) return;
    const label =
      this.viewMode === 'hub'
        ? 'Structures Hub'
        : this.activeInstance?.name
          ? `Structures · ${this.activeInstance.name}`
          : 'Structures';
    this.onStateSnapshot?.(this.getHistorySnapshot(), label);
  }

  enterHub({ silent = false } = {}) {
    this.viewMode = 'hub';
    this._hoveredHubPortalId = null;
    this.activeWitnessKey = null;
    this._activeWitnessOverlay = null;
    if (hypergraphAudio.isPlaying) {
      hypergraphAudio.stop();
    }
    this._pulseEnergy = 0.45;
    this._rebuildModel();
    this._syncHUD();
    if (!silent) this._emitSnapshot();
  }

  openTypeHub(structureId) {
    const targetId = structureId || this.activePlugin?.id || HYPERGRAPH_PLUGIN_ID;
    if (this.typeHubScene && this.onNavigate) {
      this.typeHubScene.setStructureType(targetId, {
        presetId:
          this.activePlugin?.id === targetId ? this.activeInstance?.presetId || null : null,
        silent: true,
      });
      this.onNavigate(this.typeHubScene);
      return;
    }
    this.selectStructure(targetId);
  }

  selectStructure(structureId, { presetId = null, params = null, silent = false } = {}) {
    const plugin = structureRegistry.get(structureId) || structureRegistry.getDefault();
    if (!plugin) return;
    this.viewMode = 'lab';
    this.activePlugin = plugin;
    this.activeParams = {
      ...this._getDefaultParamsForPlugin(plugin),
      ...(params && typeof params === 'object' ? params : {}),
    };
    this.activeWitnessKey = null;
    this._activeWitnessOverlay = null;
    this.activeInstance = structureRegistry.resolveInstance(plugin.id, presetId, this.activeParams);
    this._pulseEnergy = 0.5;
    this._rebuildModel();
    if (hypergraphAudio.isPlaying && this.currentSoundproofSpec) {
      hypergraphAudio.setSoundproofSpec(this.currentSoundproofSpec, { preservePlayback: true });
    }
    this._syncHUD();
    if (this.isSceneActive) {
      achievements.recordStructureHubVisited?.(plugin.id);
      this._recordWave2Milestones(plugin.id, this.activeInstance);
    }
    if (!silent) this._emitSnapshot();
  }

  _recordWave2Milestones(structureId, instance) {
    if (!instance) return;
    if (instance.data?.mode === 'quantum') {
      achievements.recordQuantumEntanglement?.(instance.data.entanglementEntropy);
    }
    achievements.recordWave2Milestone?.(structureId, instance);
  }

  selectPreset(presetId, { silent = false } = {}) {
    if (!this.activePlugin) return;
    if (Array.isArray(this.activePlugin.resetParamsOnPresetChange)) {
      const nextParams = { ...this.activeParams };
      for (const k of this.activePlugin.resetParamsOnPresetChange) {
        nextParams[k] = '';
      }
      this.activeParams = nextParams;
    }
    const next = structureRegistry.resolveInstance(this.activePlugin.id, presetId, this.activeParams);
    if (!next) return;
    this.activeInstance = next;
    this.activeWitnessKey = null;
    this._activeWitnessOverlay = null;
    this._pulseEnergy = 0.45;
    this._rebuildModel();
    if (hypergraphAudio.isPlaying && this.currentSoundproofSpec) {
      hypergraphAudio.setSoundproofSpec(this.currentSoundproofSpec, { preservePlayback: true });
    }
    this._syncHUD();
    if (this.isSceneActive) {
      this._recordWave2Milestones(this.activePlugin.id, this.activeInstance);
    }
    if (!silent) this._emitSnapshot();
  }

  loadInstance(instance, { silent = false } = {}) {
    if (!instance?.structureId) return;
    const plugin = structureRegistry.get(instance.structureId);
    if (!plugin) return;
    this.viewMode = 'lab';
    this.activePlugin = plugin;
    this.activeInstance = instance;
    this.activeWitnessKey = null;
    this._activeWitnessOverlay = null;
    this._pulseEnergy = 0.55;
    this._rebuildModel();
    if (hypergraphAudio.isPlaying && this.currentSoundproofSpec) {
      hypergraphAudio.setSoundproofSpec(this.currentSoundproofSpec, { preservePlayback: true });
    }
    this._syncHUD();
    if (this.currentHypergraph && this.isSceneActive) {
      achievements.recordDatabaseLoad?.();
    }
    if (!silent) this._emitSnapshot();
  }

  convertActiveTo(targetStructureId) {
    if (!this.activeInstance) return;
    try {
      const res = structureRegistry.convert(this.activeInstance, targetStructureId);
      if (res?.instance) {
        this.loadInstance(res.instance);
      }
    } catch {
      // Ignore unsupported conversion
    }
  }

  applyUnaryOp(opId) {
    if (!this.activeInstance) return;
    try {
      const res = applyUnaryStructureOp(opId, this.activeInstance, structureRegistry);
      if (res?.instance) {
        audioEngine.unlock();
        audioEngine.playNote(NOTE_FREQUENCIES.PORTAL, { fromGesture: true });
        this.loadInstance(res.instance);
        achievements.recordStructureOperation?.();
        this.hud.setOpsStatus({ formula: res.formula, summary: res.summary, isError: false });
      }
    } catch (err) {
      this.hud.setOpsStatus({ formula: opId, summary: err?.message || 'Operation failed.', isError: true });
    }
  }

  applyBinaryOp(opId, targetStructureId) {
    if (!this.activeInstance) return;
    try {
      const instB = structureRegistry.resolveInstance(targetStructureId);
      if (!instB) throw new Error(`Unable to resolve operand '${targetStructureId}'.`);
      const res = applyBinaryStructureOp(opId, this.activeInstance, instB, structureRegistry);
      if (res?.instance) {
        audioEngine.unlock();
        audioEngine.playNote(NOTE_FREQUENCIES.PORTAL, { fromGesture: true });
        this.loadInstance(res.instance);
        achievements.recordStructureOperation?.();
        this.hud.setOpsStatus({ formula: res.formula, summary: res.summary, isError: false });
      }
    } catch (err) {
      this.hud.setOpsStatus({ formula: opId, summary: err?.message || 'Binary operation failed.', isError: true });
    }
  }

  followRelation(targetStructureId, preferConvert = true) {
    if (!targetStructureId) return;
    audioEngine.unlock();
    audioEngine.playNote(NOTE_FREQUENCIES.PORTAL, { fromGesture: true });
    achievements.recordStructureOperation?.();
    if (preferConvert && this.activeInstance && structureRegistry.canConvert(this.activeInstance.structureId, targetStructureId)) {
      try {
        const res = structureRegistry.convert(this.activeInstance, targetStructureId);
        if (res?.instance) {
          this.loadInstance(res.instance);
          this.hud.setOpsStatus({
            formula: `${this.activeInstance.structureId} (${res.mode})`,
            summary: `Followed relation via ${res.hops.join(' → ') || targetStructureId}.`,
            isError: false,
          });
          return;
        }
      } catch {
        // Fall through to direct hub navigation
      }
    }
    this.selectStructure(targetStructureId);
    this.hud.setOpsStatus({
      formula: `→ ${targetStructureId}`,
      summary: `Navigated along typed relation to ${this.activePlugin?.name || targetStructureId}.`,
      isError: false,
    });
  }

  setParam(paramId, value, { live = false } = {}) {
    this.activeParams = { ...this.activeParams, [paramId]: value };
    const applyRebuild = () => {
      this._pendingLiveRebuild = false;
      if (this.activePlugin && this.activeInstance?.presetId) {
        const regenerated = structureRegistry.resolveInstance(
          this.activePlugin.id,
          this.activeInstance.presetId,
          this.activeParams
        );
        if (regenerated) {
          this.activeInstance = regenerated;
        }
      }
      this._rebuildModel();
      if (hypergraphAudio.isPlaying && this.currentSoundproofSpec) {
        hypergraphAudio.setSoundproofSpec(this.currentSoundproofSpec, { preservePlayback: true });
      }
      this._syncHUD({ preserveFocus: live });
      if (!live) this._emitSnapshot();
    };

    if (live && typeof requestAnimationFrame === 'function') {
      if (!this._pendingLiveRebuild) {
        this._pendingLiveRebuild = true;
        requestAnimationFrame(applyRebuild);
      }
      return;
    }
    applyRebuild();
  }

  handlePluginAction(action, arg) {
    if (!this.activePlugin) return;
    if (typeof this.activePlugin.handleAction === 'function') {
      const result = this.activePlugin.handleAction(action, arg, {
        instance: this.activeInstance,
        params: this.activeParams,
      });
      if (result?.params) {
        this.activeParams = { ...this.activeParams, ...result.params };
      }
      if (result?.instance) {
        this.activeInstance = result.instance;
      } else if (this.activeInstance?.presetId && result?.rebuild !== false) {
        const regen = structureRegistry.resolveInstance(
          this.activePlugin.id,
          this.activeInstance.presetId,
          this.activeParams
        );
        if (regen) this.activeInstance = regen;
      }
      if (result?.playChime) {
        audioEngine.unlock();
        audioEngine.playNote(result.playChime, { fromGesture: true });
      }
      if (result?.rebuild !== false) {
        this._rebuildModel();
      }
      this._syncHUD();
      if (this.isSceneActive) {
        this._recordWave2Milestones(this.activePlugin.id, this.activeInstance);
      }
      if (!result?.skipSnapshot) this._emitSnapshot();
    }
  }

  setWitness(witnessKey, { silent = false } = {}) {
    const nextKey = witnessKey && witnessKey === this.activeWitnessKey ? null : witnessKey || null;
    this.activeWitnessKey = nextKey;
    if (nextKey && this.currentHypergraph) {
      const inv = getInvariantsForHypergraph(this.currentHypergraph);
      this._activeWitnessOverlay = buildWitnessOverlay(nextKey, inv, this.currentHypergraph.matrix || []);
      if (!silent) {
        this._pulseEnergy = 0.38;
        achievements.recordWitnessHighlight?.();
      }
    } else {
      this._activeWitnessOverlay = null;
    }
    this._syncHUD();
    if (!silent) this._emitSnapshot();
  }

  toggleAudio() {
    if (!this.currentSoundproofSpec) return;
    audioEngine.unlock();
    const playing = hypergraphAudio.toggleSoundproof(this.currentSoundproofSpec);
    if (playing) this._pulseEnergy = 0.55;
  }

  auditionDuality() {
    if (!this.currentSoundproofSpec) return;
    hypergraphAudio.auditionSoundproofDuality(this.currentSoundproofSpec, {
      cyclesPerSpec: 2,
    });
  }

  launchFullWorkbench() {
    if (!this.activePlugin?.workbenchQuery) return;
    if (this.activePlugin.id === HYPERGRAPH_PLUGIN_ID && this.hypergraphScene && this.onNavigate) {
      if (this.currentHypergraph) {
        this.hypergraphScene.setHypergraph(this.currentHypergraph, {
          resetLayoutMode: false,
          witnessKey: this.activeWitnessKey,
        });
      }
      this.onNavigate(this.hypergraphScene);
      return;
    }
    const query = this.activePlugin.workbenchQuery(this.activeInstance);
    if (query) this.onNavigateQuery?.(query);
  }

  _toggleFavoriteCurrent() {
    if (!this.currentHypergraph) return;
    const nowFav = hypergraphBookmarks.toggleFavorite(this.currentHypergraph);
    this.favoriteCrystal.setFavorited(nowFav, { celebrate: true });
  }

  _flyToSoundProof(navigate) {
    if (this._isTransitioning || !this.soundProofScene || !navigate) return;
    this._isTransitioning = true;
    this.portalLabelEl.hidden = true;
    this.favoriteCrystal.hide();
    document.body.style.cursor = 'default';

    if (this.currentSoundproofSpec) {
      this.soundProofScene.setSoundproofSpec(this.currentSoundproofSpec, {
        sourceHypergraph: this.currentHypergraph,
        returnScene: this,
        returnLabel: '← STRUCTURES',
        returnButtonLabel: '← Structures Lab',
        keepPlaying: hypergraphAudio.isPlaying,
      });
    }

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

  getHistorySnapshot() {
    if (this.viewMode === 'hub') {
      return { viewMode: 'hub', name: '3D Structures Hub' };
    }
    return {
      viewMode: 'lab',
      structureId: this.activePlugin?.id || HYPERGRAPH_PLUGIN_ID,
      presetId: this.activeInstance?.presetId || null,
      instanceId: this.activeInstance?.id || null,
      name: this.activeInstance?.name || null,
      tab: this.hud?.activeTab || 'inspect',
      witnessKey: this.activeWitnessKey || null,
      params: { ...this.activeParams },
    };
  }

  restoreHistorySnapshot(snap) {
    if (!snap) return;
    if (snap.viewMode === 'hub') {
      this.enterHub({ silent: true });
      return;
    }
    const typeId = snap.structureId || HYPERGRAPH_PLUGIN_ID;
    const presetId = snap.presetId || null;
    this.selectStructure(typeId, { presetId, silent: true });
    if (snap.params && typeof snap.params === 'object') {
      this.activeParams = { ...this.activeParams, ...snap.params };
      this._rebuildModel();
    }
    if (snap.witnessKey) {
      this.setWitness(snap.witnessKey, { silent: true });
    }
    if (snap.tab) {
      this.hud.setTab(snap.tab);
    }
    this._syncHUD();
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

    const hubPad = this.viewMode === 'hub' ? 1.18 : 1.0;
    const requiredZWidth = (2.75 * hubPad) / (0.82 * freeFraction * aspect * tanHalfFov);
    const requiredZHeight = (3.1 * hubPad) / tanHalfFov;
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
    this._keepAudioOnExit = false;

    this.viewportWidth = window.innerWidth;
    this.viewportHeight = window.innerHeight;
    this.camera.aspect = this.viewportWidth / Math.max(this.viewportHeight, 1);
    this.camera.updateProjectionMatrix();
    this.camera.position.set(0, 0, this.defaultCameraZ);
    this.camera.lookAt(0, 0, 0);

    this.portalGroup.visible = true;
    this.portalLabelEl.hidden = false;

    this.hud.mount();
    this._syncHUD();

    this._unsubStep = hypergraphAudio.subscribeStep((rowIdx, activeVerts) => {
      this._activeStepRow = rowIdx;
      this._activeStepVertices = activeVerts;
      this._pulseEnergy = Math.max(this._pulseEnergy, 0.35);
    });

    this.updateResponsiveFraming(false);
    this._updatePortalLabel();
  }

  onExit() {
    this.isSceneActive = false;
    this._isTransitioning = false;
    gsap.killTweensOf(this.stageRig.position);
    gsap.killTweensOf(this.camera.position);

    this._unsubStep?.();
    this._unsubStep = null;

    if (!this._keepAudioOnExit) {
      hypergraphAudio.stop();
    }
    this._keepAudioOnExit = false;

    this.portalGroup.visible = false;
    this.portalLabelEl.hidden = true;
    this.favoriteCrystal.hide();
    this.hud.unmount();

    // Reset camera cleanly for HomeCube live RenderTarget portal preview!
    this.stageRig.position.set(0, 0, 0);
    this.camera.aspect = 1;
    this.camera.updateProjectionMatrix();
    this.camera.position.set(0, 0, this.previewCameraZ);
    this.camera.lookAt(0, 0, 0);
  }

  resize(width, height) {
    this.viewportWidth = Math.max(width || window.innerWidth, 1);
    this.viewportHeight = Math.max(height || window.innerHeight, 1);
    this.camera.aspect = this.viewportWidth / this.viewportHeight;
    this.camera.updateProjectionMatrix();
    this.updateResponsiveFraming(false);
  }

  _updatePortalLabel() {
    if (!this.portalLabelEl || !this.isSceneActive || this._isTransitioning) return;
    this.portalGroup.getWorldPosition(this._worldPos);
    this._worldPos.y -= 0.76;
    this._projVec.copy(this._worldPos).project(this.camera);
    if (this._projVec.z > 1) {
      this.portalLabelEl.hidden = true;
      return;
    }
    const x = (this._projVec.x * 0.5 + 0.5) * this.viewportWidth;
    const y = (-this._projVec.y * 0.5 + 0.5) * this.viewportHeight;
    this.portalLabelEl.hidden = false;
    this.portalLabelEl.style.left = `${Math.max(76, Math.min(this.viewportWidth - 76, x))}px`;
    this.portalLabelEl.style.top = `${Math.max(88, Math.min(this.viewportHeight - 96, y))}px`;
  }

  onClick(raycaster, navigate) {
    if (!this.isSceneActive || this._isTransitioning || !raycaster) return;

    // 0. P8.5 3D Structures Hub Portal Constellation Click
    if (this.viewMode === 'hub' && this.hubModel?.portalHitTargets?.length) {
      const hubHits = raycaster.intersectObjects(this.hubModel.portalHitTargets, false);
      if (hubHits.length > 0) {
        const targetId = hubHits[0].object?.userData?.structureId;
        if (targetId) {
          audioEngine.unlock();
          audioEngine.playNote(NOTE_FREQUENCIES.PORTAL, { fromGesture: true });
          this.openTypeHub(targetId);
          return;
        }
      }
    }

    // 1. 3D Quasicrystal Favorite toggle
    if (this.currentHypergraph && this.favoriteCrystal.handleClick(raycaster)) {
      return;
    }

    // 2. 3D Sound Proof Acoustic Loom Portal
    const portalHits = raycaster.intersectObject(this.portalHitTarget, false);
    if (portalHits.length > 0) {
      audioEngine.unlock();
      audioEngine.playNote(NOTE_FREQUENCIES.PORTAL, { fromGesture: true });
      this._keepAudioOnExit = true;
      this._flyToSoundProof(navigate);
      return;
    }

    // 3. Click active 3D structure model -> toggle canonical Soundproof playback!
    const targets = this.currentModel?.hitTargets || [];
    if (targets.length > 0 && raycaster.intersectObjects(targets, true).length > 0) {
      this.toggleAudio();
    }
  }

  update(elapsedTime, delta, renderer, raycaster, isActive) {
    const dt = Number.isFinite(delta) ? THREE.MathUtils.clamp(delta, -0.1, 0.1) : 0.016;
    const uiDt = Math.max(Math.abs(dt), 0.016);
    this._pulseEnergy = Math.max(0, this._pulseEnergy - uiDt * 1.45);

    if (this.stars) {
      this.stars.rotation.y = elapsedTime * 0.014;
    }
    if (this.stageHalo) {
      this.stageHalo.rotation.y = elapsedTime * 0.14;
    }

    if (!isActive) {
      this.modelRig.rotation.y = elapsedTime * 0.42;
      this.modelRig.rotation.x = Math.sin(elapsedTime * 0.35) * 0.18;
    } else {
      this.modelRig.rotation.y += (Math.sin(elapsedTime * 0.35) * 0.2 - this.modelRig.rotation.y) * Math.min(1, uiDt * 5);
      this.modelRig.rotation.x += (Math.cos(elapsedTime * 0.24) * 0.08 - this.modelRig.rotation.x) * Math.min(1, uiDt * 5);
    }

    if (this.viewMode === 'hub' && this.hubModel) {
      this.hubModel.updateVisuals({
        elapsedTime,
        dt: uiDt,
        hoveredId: this._hoveredHubPortalId,
        reducedMotion: false,
      });
    } else if (this.currentModel) {
      this.currentModel.updateVisuals({
        elapsedTime,
        dt: uiDt,
        delta: uiDt,
        activeStep: hypergraphAudio.isPlaying ? this._activeStepRow : -1,
        activeRow: hypergraphAudio.isPlaying ? this._activeStepRow : -1,
        activeVertices: hypergraphAudio.isPlaying ? this._activeStepVertices : [],
        pulseEnergy: this._pulseEnergy,
        camera: this.camera,
        witnessOverlay: this._activeWitnessOverlay,
        params: this.activeParams,
        onTimerComplete: () => {
          audioEngine.playSolveChord?.();
          this._pulseEnergy = 1.2;
        },
        onTickSound: (freq) => {
          if (this.isSceneActive && audioEngine.isUnlocked() && !audioEngine.isMuted()) {
            audioEngine.playNote(freq || 880);
          }
        },
      });
    }

    if (isActive && this.viewMode === 'lab' && typeof this.activePlugin?.getLiveReadout === 'function') {
      this._liveReadoutAccum = (this._liveReadoutAccum || 0) + uiDt;
      if (this._liveReadoutAccum >= 0.08) {
        this._liveReadoutAccum = 0;
        this.hud.updateLiveReadout(this.activePlugin.getLiveReadout(this.activeInstance, this.activeParams));
      }
    }

    if (!isActive) {
      if (renderer) renderer.render(this.scene, this.camera);
      return;
    }

    // Render live SoundProofScene preview onto the lower-left icosahedral portal (~20fps throttle to reduce GPU overhead)
    if (renderer && this.soundProofScene && this.portalGroup.visible) {
      this._portalPreviewFrame = (this._portalPreviewFrame || 0) + 1;
      if (this._portalPreviewFrame === 1 || this._portalPreviewFrame % 3 === 0) {
        renderer.setRenderTarget(this.soundProofRenderTarget);
        renderer.clear();
        this.soundProofScene.update(elapsedTime, delta, renderer, null, false);
        renderer.setRenderTarget(null);
      }
    }

    // Hover interactions
    const favHovered = this.currentHypergraph
      ? this.favoriteCrystal.update(uiDt, this.camera, raycaster, isActive, !this._isTransitioning)
      : false;

    let portalHovered = false;
    let bodyHovered = false;
    let nextHubHoverId = null;
    if (raycaster && !this._isTransitioning && !favHovered) {
      portalHovered = raycaster.intersectObject(this.portalHitTarget, false).length > 0;
      if (!portalHovered) {
        if (this.viewMode === 'hub' && this.hubModel?.portalHitTargets?.length) {
          const hHits = raycaster.intersectObjects(this.hubModel.portalHitTargets, false);
          if (hHits.length > 0) {
            nextHubHoverId = hHits[0].object?.userData?.structureId || null;
            bodyHovered = Boolean(nextHubHoverId);
          }
        } else {
          const targets = this.currentModel?.hitTargets || [];
          if (targets.length > 0) {
            bodyHovered = raycaster.intersectObjects(targets, true).length > 0;
          }
        }
      }
    }
    if (nextHubHoverId && nextHubHoverId !== this._hoveredHubPortalId) {
      audioEngine.playNote(NOTE_FREQUENCIES.PORTAL * 1.12);
    }
    this._hoveredHubPortalId = nextHubHoverId;

    if (portalHovered && !this._portalHovered) {
      audioEngine.playNote(NOTE_FREQUENCIES.PORTAL);
    }
    this._portalHovered = portalHovered;
    this.portalLabelEl?.classList.toggle('is-hovered', portalHovered);

    if (!this._isTransitioning && raycaster) {
      document.body.style.cursor = favHovered || portalHovered || bodyHovered ? 'pointer' : 'default';
    }

    this._portalHoverBlend += ((this._portalHovered ? 1 : 0) - this._portalHoverBlend) * Math.min(1, uiDt * 10);
    this.portalMesh.rotation.y += uiDt * (0.45 + this._portalHoverBlend * 1.4);
    this.portalMesh.rotation.x += uiDt * (0.22 + this._portalHoverBlend * 0.65);
    this.portalGroup.scale.setScalar(1 + this._portalHoverBlend * 0.18);

    this._updatePortalLabel();
  }

  dispose() {
    this.onExit();
    if (this.currentModel) {
      this.modelRig.remove(this.currentModel.group);
      this.currentModel.dispose();
      this.currentModel = null;
    }
    if (this.hubModel) {
      this.modelRig.remove(this.hubModel.group);
      this.hubModel.dispose();
      this.hubModel = null;
    }
    this.favoriteCrystal.dispose();
    this.hud.dispose();
    this.soundProofRenderTarget?.dispose();
    if (this.portalLabelEl && this.portalLabelEl.parentNode) {
      this.portalLabelEl.parentNode.removeChild(this.portalLabelEl);
    }
  }
}
