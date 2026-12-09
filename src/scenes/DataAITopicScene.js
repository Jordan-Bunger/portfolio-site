/**
 * DataAITopicScene — Interactive 3D Topic Lab (/data-ai/<group>/<topic>) (P9.1)
 *
 * Lazy-loads the active group's pure-JS simulator, bespoke 3D topic renderer,
 * and active locale's translation pack on demand via Vite dynamic import().
 *
 * Features:
 * - Synchronized step-through SQL/Python trace + bespoke 3D audiovisual renderer
 * - 1-click 3D Trace ↔ 3D System Architecture Blueprint stage toggle
 * - Perimeter clickable Related-Topics & /structures Math Foundation 3D jump portals
 * - dataAIAudio.js scale-locked sonifier with -11 dB ambientSoundtrack ducking
 * - Canonical Soundproof IR bridge launching straight into SoundProofScene Loom
 * - Gamified Predict-the-Output / Fix-the-Pipeline micro-challenges feeding mastery & achievements
 */

import * as THREE from 'three';
import {
  DATA_AI_TIERS,
  getDataAITopicById,
} from '../data/dataAI/manifest.js';
import { loadDataAITopicModule } from '../data/dataAI/groups/loader.js';
import {
  loadDataAIGroupLocalePack,
  resolveLocalizedTopic,
} from '../data/dataAI/locales/loader.js';
import {
  buildDataAISoundproofSpec,
  evaluateTopicChallenge,
  getDefaultTopicParams,
} from '../data/dataAI/engineSchema.js';
import { getRelatedPortalsForTopic } from '../data/dataAI/relatedHypergraph.js';
import { dataAIMastery } from '../data/dataAI/masteryStore.js';
import { dataAIAudio } from '../audio/dataAIAudio.js';
import { audioEngine, NOTE_FREQUENCIES } from '../services/audioEngine.js';
import { a11yService } from '../services/a11yService.js';
import { achievements } from '../services/achievements.js';
import {
  getSandboxRuntimeStatus,
  isSandboxRuntimeReady,
  runDataAISandbox,
  subscribeSandboxStatus,
} from '../services/dataAISandbox.js';
import { getLocale, subscribeLocale } from '../services/i18n.js';
import { DataAITopicHUD } from '../ui/DataAITopicHUD.js';
import { loadDataAITopicRendererFactory } from './dataAI/rendererLoader.js';
import {
  buildArchitectureDiagram3D,
  buildNeuralAttentionLatticeMini,
  createSubBloomLabelSprite,
  disposeObject3D,
} from './dataAI/sharedPrimitives.js';

export class DataAITopicScene {
  constructor(width, height) {
    this.sceneName = 'DataAITopic';
    this.parentScene = null;
    this.hubScene = null;
    this.groupScene = null;
    this.soundProofScene = null;
    this.onNavigate = null;
    this.onNavigateQuery = null;
    this.onStateSnapshot = null;

    this.viewportWidth = Math.max(width || window.innerWidth, 1);
    this.viewportHeight = Math.max(height || window.innerHeight, 1);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x060913);

    this.defaultCameraZ = 6.35;
    this.previewCameraZ = 5.2;
    this.camera = new THREE.PerspectiveCamera(62, this.viewportWidth / this.viewportHeight, 0.1, 100);
    this.camera.position.set(0, 0.35, this.previewCameraZ);

    this.scene.add(new THREE.AmbientLight(0xdbeafe, 0.85));
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.55);
    keyLight.position.set(5, 7, 7);
    this.scene.add(keyLight);
    const cyan = new THREE.PointLight(0x22d3ee, 1.15, 24);
    cyan.position.set(-5, 2, 4);
    this.scene.add(cyan);
    const pink = new THREE.PointLight(0xe879f9, 1.15, 24);
    pink.position.set(5, -2, 4);
    this.scene.add(pink);

    this.traceStage = new THREE.Group();
    this.archStage = new THREE.Group();
    this.portalsStage = new THREE.Group();
    this.scene.add(this.traceStage, this.archStage, this.portalsStage);

    // State
    this.groupId = 'sql-query-internals';
    this.topicId = 'joins-execution-plans';
    this.tier = 'basic';
    this.viewMode = 'trace'; // 'trace' | 'arch'
    this.tab = 'code';
    this.stepIndex = 0;
    this.isPlaying = false;
    this.showPortals = typeof window === 'undefined' || window.innerWidth > 860;

    this.manifestTopic = getDataAITopicById(this.groupId, this.topicId);
    this.rawTopic = null;
    this.localizedTopic = null;
    this.params = {};
    this.sim = null;
    this.relatedPortals = [];
    this.loading = false;
    this.sandboxCode = null;
    this.sandboxRunning = false;
    this.sandboxResult = null;

    this._activeRenderer = null;
    this._activeArchDiagram = null;
    this._portalHits = [];
    this._hoveredPortalQuery = null;
    this._playAccum = 0;
    this._loadSeq = 0;
    this.isSceneActive = false;

    this.hud = new DataAITopicHUD({
      onBackGroup: () => this.backToGroup(),
      onSetTier: (tier) => this.setTier(tier),
      onSetViewMode: (mode) => this.setViewMode(mode),
      onStepDelta: (delta) => this.stepBy(delta, { fromGesture: true }),
      onTogglePlay: () => this.togglePlay(),
      onParamChange: (id, val) => this.setParam(id, val),
      onTabChange: (tab) => this.setTab(tab),
      onVerifyChallenge: (payload) => this.verifyChallenge(payload),
      onRunSandbox: (code) => this.runSandbox(code),
      onResetSandbox: () => this.resetSandbox(),
      onSandboxCodeInput: (code) => {
        this.sandboxCode = code;
      },
      onOpenLoom: () => this.openInSoundProofLoom(),
      onTogglePortals: () => this.togglePortals(),
      onNavigateQuery: (query) => this.onNavigateQuery?.(query),
    });

    this._unsubLocale = subscribeLocale(() => {
      if (this.rawTopic) {
        this._refreshLocalizedOverlay();
      }
    });
    this._unsubSandbox = subscribeSandboxStatus(() => {
      if (this.isSceneActive && this.tab === 'sandbox') {
        this._syncHud();
      }
    });
  }

  async setTopic(
    groupId,
    topicId,
    { tier = null, viewMode = 'trace', stepIndex = 0, tab = 'code' } = {}
  ) {
    const manifest = getDataAITopicById(groupId, topicId);
    if (!manifest) return;

    const seq = ++this._loadSeq;
    this._stopPlayback();
    this.groupId = manifest.groupId;
    this.topicId = manifest.id;
    this.manifestTopic = manifest;
    this.tier = DATA_AI_TIERS.includes(tier) ? tier : manifest.primaryTier || 'basic';
    this.viewMode = viewMode === 'arch' ? 'arch' : 'trace';
    this.tab = ['code', 'params', 'challenge', 'sandbox', 'links'].includes(tab) ? tab : 'code';
    this.stepIndex = Math.max(0, Number(stepIndex) || 0);
    this.sandboxCode = null;
    this.sandboxRunning = false;
    this.sandboxResult = null;
    this.relatedPortals = getRelatedPortalsForTopic(this.groupId, this.topicId, { maxPortals: 6 });

    this.loading = true;
    this.rawTopic = null;
    this.localizedTopic = null;
    this.sim = null;
    this._syncHud();

    // Load lazy per-group simulator + renderer + locale pack in parallel
    const [topicMod, rendererFactory, localePack] = await Promise.all([
      loadDataAITopicModule(this.groupId, this.topicId),
      loadDataAITopicRendererFactory(this.groupId, this.topicId),
      loadDataAIGroupLocalePack(this.groupId, getLocale()),
    ]);

    if (seq !== this._loadSeq) return; // superseded by newer navigation

    this.loading = false;
    this.rawTopic = topicMod;
    this.localizedTopic = topicMod ? resolveLocalizedTopic(topicMod, localePack) : null;

    this._disposeStages();

    if (this.localizedTopic) {
      this.params = getDefaultTopicParams(this.localizedTopic, this.tier);
      this.sim = this.localizedTopic.simulate(this.params, this.tier);
      this.stepIndex = Math.min(this.stepIndex, Math.max(0, (this.sim.steps?.length || 1) - 1));

      if (typeof rendererFactory === 'function') {
        try {
          const inst = rendererFactory();
          if (inst?.group) {
            this._activeRenderer = inst;
            this.traceStage.add(inst.group);
            inst.sync?.(this.sim, this.stepIndex);
          }
        } catch (err) {
          console.error(`[DataAITopicScene] Failed to initialize renderer for ${this.groupId}/${this.topicId}:`, err);
        }
      }

      if (this.localizedTopic.architecture) {
        try {
          this._activeArchDiagram = buildArchitectureDiagram3D(this.localizedTopic.architecture);
          this.archStage.add(this._activeArchDiagram.group);
          const curStep = this.sim.steps?.[this.stepIndex];
          this._activeArchDiagram.setActiveNode(curStep?.archNodeId || null);
        } catch (err) {
          console.error(`[DataAITopicScene] Failed to build 3D architecture for ${this.groupId}/${this.topicId}:`, err);
        }
      }

      dataAIMastery.recordVisit(this.groupId, this.topicId);
    } else {
      // Planned Wave 1/2/3 topic beacon placeholder
      const mini = buildNeuralAttentionLatticeMini({ scale: 1.15 });
      const beaconLbl = createSubBloomLabelSprite(manifest.fallbackTitle, {
        subtext: `Planned in Wave ${manifest.wave} · Explore Related Portals`,
        accent: manifest.accent,
        scale: 0.92,
        maxWidth: 420,
      });
      beaconLbl.position.set(0, 1.35, 0);
      this.traceStage.add(mini.group, beaconLbl);
      this._activeRenderer = {
        group: mini.group,
        sync() {},
        update(elapsed, reduced) {
          mini.animate(elapsed, reduced ? 0.14 : 1.0);
        },
        dispose() {
          disposeObject3D(mini.group);
        },
      };
    }

    this._rebuildPerimeterPortals();
    this._applyViewModeVisibility();
    this._syncHud();
    if (this.isSceneActive) {
      this._emitSnapshot();
    }
  }

  async _refreshLocalizedOverlay() {
    if (!this.rawTopic) return;
    const pack = await loadDataAIGroupLocalePack(this.groupId, getLocale());
    this.localizedTopic = resolveLocalizedTopic(this.rawTopic, pack);
    // Refresh localized Architecture labels
    if (this.localizedTopic?.architecture) {
      if (this._activeArchDiagram) {
        this.archStage.remove(this._activeArchDiagram.group);
        this._activeArchDiagram.dispose();
      }
      this._activeArchDiagram = buildArchitectureDiagram3D(this.localizedTopic.architecture);
      this.archStage.add(this._activeArchDiagram.group);
      const curStep = this.sim?.steps?.[this.stepIndex];
      this._activeArchDiagram.setActiveNode(curStep?.archNodeId || null);
    }
    this._syncHud();
  }

  _disposeStages() {
    if (this._activeRenderer) {
      this.traceStage.remove(this._activeRenderer.group);
      this._activeRenderer.dispose?.();
      this._activeRenderer = null;
    }
    disposeObject3D(this.traceStage);
    while (this.traceStage.children.length > 0) {
      this.traceStage.remove(this.traceStage.children[0]);
    }
    if (this._activeArchDiagram) {
      this.archStage.remove(this._activeArchDiagram.group);
      this._activeArchDiagram.dispose?.();
      this._activeArchDiagram = null;
    }
    while (this.archStage.children.length > 0) {
      this.archStage.remove(this.archStage.children[0]);
    }
  }

  _rebuildPerimeterPortals() {
    disposeObject3D(this.portalsStage);
    while (this.portalsStage.children.length > 0) {
      this.portalsStage.remove(this.portalsStage.children[0]);
    }
    this._portalHits = [];

    const count = this.relatedPortals.length;
    if (count === 0) return;

    // Position related-topic & /structures portals along a crisp lower arc above the floating transport bar
    this.relatedPortals.forEach((p, idx) => {
      const u = count === 1 ? 0.5 : idx / (count - 1);
      const x = -3.05 + u * 6.1;
      const y = -1.78 + Math.sin(u * Math.PI) * 0.2;
      const z = 0.28;

      const holder = new THREE.Group();
      holder.position.set(x, y, z);

      const col = new THREE.Color(p.accent || '#38bdf8');
      const gate = new THREE.Mesh(
        new THREE.TorusGeometry(0.18, 0.026, 10, 26),
        new THREE.MeshBasicMaterial({
          color: col,
          transparent: true,
          opacity: p.status === 'live' ? 0.92 : 0.5,
        })
      );
      gate.userData = { query: p.query };
      holder.add(gate);

      const lbl = createSubBloomLabelSprite(`${p.glyph} ${p.title}`, {
        subtext: p.relationLabel,
        accent: p.accent || '#38bdf8',
        scale: 0.48,
        maxWidth: 260,
      });
      lbl.position.set(0, -0.32, 0);
      holder.add(lbl);

      // Generous invisible hit box covering both the 3D portal ring and its floating label pill
      const hit = new THREE.Mesh(
        new THREE.BoxGeometry(0.96, 0.72, 0.45),
        new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
      );
      hit.position.set(0, -0.14, 0);
      hit.userData = { query: p.query };
      holder.add(hit);
      this._portalHits.push(hit, gate);

      this.portalsStage.add(holder);
    });

    this.portalsStage.visible = this.showPortals;
  }

  _applyViewModeVisibility() {
    const showArch = this.viewMode === 'arch' && Boolean(this._activeArchDiagram);
    this.traceStage.visible = !showArch;
    this.archStage.visible = showArch;
  }

  setTier(nextTier) {
    if (!DATA_AI_TIERS.includes(nextTier) || !this.localizedTopic) return;
    this.tier = nextTier;
    this.params = getDefaultTopicParams(this.localizedTopic, this.tier);
    this._resimulate({ playAudio: true });
    this._emitSnapshot();
  }

  setViewMode(mode) {
    this.viewMode = mode === 'arch' ? 'arch' : 'trace';
    this._applyViewModeVisibility();
    this._syncHud();
    this._emitSnapshot();
  }

  setTab(tab) {
    this.tab = tab;
    this._syncHud();
    this._emitSnapshot();
  }

  setParam(paramId, value) {
    if (!this.localizedTopic) return;
    this.params = { ...this.params, [paramId]: value };
    this._resimulate({ playAudio: false });
  }

  togglePortals() {
    this.showPortals = !this.showPortals;
    this.portalsStage.visible = this.showPortals;
    this._syncHud();
  }

  stepBy(delta, { fromGesture = false } = {}) {
    if (!this.sim?.steps?.length) return;
    const len = this.sim.steps.length;
    this.stepIndex = (this.stepIndex + delta + len) % len;
    this._syncVisualStep();
    const curStep = this.sim.steps[this.stepIndex];
    dataAIAudio.playStepEvent(curStep, { wave: this.manifestTopic?.wave || 1, fromGesture });
    this._syncHud();
    this._emitSnapshot();
  }

  togglePlay() {
    if (!this.sim?.steps?.length) return;
    audioEngine.unlock();
    this.isPlaying = !this.isPlaying;
    this._playAccum = 0;
    dataAIAudio.setPlaying(this.isPlaying, { wave: this.manifestTopic?.wave || 1 });
    if (this.isPlaying) {
      dataAIAudio.playStepEvent(this.sim.steps[this.stepIndex], {
        wave: this.manifestTopic?.wave || 1,
        fromGesture: true,
      });
    }
    this._syncHud();
  }

  _stopPlayback() {
    if (this.isPlaying) {
      this.isPlaying = false;
      dataAIAudio.setPlaying(false);
    }
  }

  _resimulate({ playAudio = false } = {}) {
    if (!this.localizedTopic) return;
    this.sim = this.localizedTopic.simulate(this.params, this.tier);
    this.stepIndex = Math.min(this.stepIndex, Math.max(0, (this.sim.steps?.length || 1) - 1));
    this._syncVisualStep();
    if (playAudio && this.sim.steps?.[this.stepIndex]) {
      dataAIAudio.playStepEvent(this.sim.steps[this.stepIndex], {
        wave: this.manifestTopic?.wave || 1,
        fromGesture: true,
      });
    }
    this._syncHud();
  }

  _syncVisualStep() {
    if (!this.sim) return;
    this._activeRenderer?.sync(this.sim, this.stepIndex);
    const curStep = this.sim.steps?.[this.stepIndex];
    this._activeArchDiagram?.setActiveNode(curStep?.archNodeId || null);
  }

  verifyChallenge({ choiceId = null } = {}) {
    const ch = this.localizedTopic?.tiers?.[this.tier]?.challenge;
    if (!ch) return null;
    audioEngine.unlock();
    const res = evaluateTopicChallenge(ch, {
      choiceId,
      params: this.params,
      simResult: this.sim,
    });
    dataAIAudio.playChallengeResult(res.correct, { fromGesture: true });
    if (res.correct) {
      const { snapshot } = dataAIMastery.recordTierSolved(this.groupId, this.topicId, this.tier);
      achievements.recordDataAIChallengeMastered?.(snapshot);
    }
    return res;
  }

  _buildSandboxHudState() {
    const sb = this.localizedTopic?.sandbox || this.rawTopic?.sandbox;
    if (!sb) return null;
    const rt = String(sb.runtime || '').toLowerCase();
    const st = getSandboxRuntimeStatus()?.[rt] || { status: 'idle', ready: false };
    return {
      runtime: rt,
      runtimeReady: Boolean(st.ready || isSandboxRuntimeReady(rt)),
      runtimeLoading: st.status === 'loading',
      running: this.sandboxRunning,
      code: this.sandboxCode !== null ? this.sandboxCode : sb.runnableCode || '',
      result: this.sandboxResult,
    };
  }

  resetSandbox() {
    const sb = this.localizedTopic?.sandbox || this.rawTopic?.sandbox;
    this.sandboxCode = sb?.runnableCode || '';
    this.sandboxResult = null;
    this._syncHud();
  }

  async runSandbox(editedCode = null) {
    const sb = this.localizedTopic?.sandbox || this.rawTopic?.sandbox;
    if (!sb || this.sandboxRunning) return;
    audioEngine.unlock();
    if (editedCode !== null && editedCode !== undefined) {
      this.sandboxCode = String(editedCode);
    }
    const seq = this._loadSeq;
    this.sandboxRunning = true;
    this._syncHud();

    const res = await runDataAISandbox(sb, {
      customCode: this.sandboxCode !== null ? this.sandboxCode : sb.runnableCode,
    });
    if (seq !== this._loadSeq) return;

    this.sandboxRunning = false;
    this.sandboxResult = res;
    dataAIAudio.playChallengeResult(Boolean(res.ok && res.checkPassed), { fromGesture: true });
    if (res.ok) {
      achievements.recordDataAISandboxRun?.(res);
    }
    this._syncHud();
  }

  openInSoundProofLoom() {
    if (!this.soundProofScene || !this.onNavigate || !this.localizedTopic || !this.sim) return;
    this._stopPlayback();
    audioEngine.unlock();
    const spec = buildDataAISoundproofSpec(this.localizedTopic, this.sim, {
      tier: this.tier,
      titleOverride: `${this.localizedTopic.title || this.localizedTopic.fallbackTitle} (${this.tier})`,
    });
    this.soundProofScene.setSoundproofSpec(spec, {
      returnScene: this,
      returnLabel: '← DATA & AI LAB',
      returnButtonLabel: '← Data & AI Topic',
      keepPlaying: false,
    });
    dataAIMastery.recordLoomLaunch();
    achievements.recordDataAILoom?.();
    this.onNavigate(this.soundProofScene);
  }

  backToGroup() {
    if (this.groupScene && this.onNavigate) {
      this.groupScene.setGroup(this.groupId);
      this.onNavigate(this.groupScene);
    }
  }

  _syncHud() {
    this.hud.setState({
      manifestTopic: this.manifestTopic,
      topic: this.localizedTopic,
      tier: this.tier,
      viewMode: this.viewMode,
      tab: this.tab,
      stepIndex: this.stepIndex,
      isPlaying: this.isPlaying,
      showPortals: this.showPortals,
      params: this.params,
      sim: this.sim,
      relatedPortals: this.relatedPortals,
      loading: this.loading,
      sandboxState: this._buildSandboxHudState(),
    });
  }

  _emitSnapshot() {
    const label =
      this.localizedTopic?.title || this.manifestTopic?.fallbackTitle || 'Data & AI Topic';
    this.onStateSnapshot?.(this.getHistorySnapshot(), label);
  }

  getHistorySnapshot() {
    return {
      groupId: this.groupId,
      topicId: this.topicId,
      tier: this.tier,
      viewMode: this.viewMode,
      stepIndex: this.stepIndex,
      tab: this.tab,
    };
  }

  restoreHistorySnapshot(snap = {}) {
    this.setTopic(snap?.groupId || this.groupId, snap?.topicId || this.topicId, {
      tier: snap?.tier || null,
      viewMode: snap?.viewMode || 'trace',
      stepIndex: snap?.stepIndex || 0,
      tab: snap?.tab || 'code',
    });
  }

  getSpatialPromptContext() {
    return {
      sceneName: 'DataAITopic',
      snapshot: this.getHistorySnapshot(),
    };
  }

  onEnter() {
    this.isSceneActive = true;
    this.camera.position.set(0, 0.35, this.defaultCameraZ);
    this.camera.lookAt(0, 0, 0);
    if (!this.rawTopic && !this.loading) {
      this.setTopic(this.groupId, this.topicId, {
        tier: this.tier,
        viewMode: this.viewMode,
        stepIndex: this.stepIndex,
        tab: this.tab,
      });
    }
    this.hud.show({
      manifestTopic: this.manifestTopic,
      topic: this.localizedTopic,
      tier: this.tier,
      viewMode: this.viewMode,
      tab: this.tab,
      stepIndex: this.stepIndex,
      isPlaying: this.isPlaying,
      showPortals: this.showPortals,
      params: this.params,
      sim: this.sim,
      relatedPortals: this.relatedPortals,
      loading: this.loading,
      sandboxState: this._buildSandboxHudState(),
    });
    achievements.recordDataAIVisit?.(`${this.groupId}/${this.topicId}`);
    this._emitSnapshot();
  }

  onExit() {
    this.isSceneActive = false;
    this._stopPlayback();
    this._hoveredPortalQuery = null;
    this.hud.hide();
    if (document.body.style.cursor === 'pointer') {
      document.body.style.cursor = 'default';
    }
  }

  resize(width, height) {
    this.onResize(width, height);
  }

  onResize(width, height) {
    this.viewportWidth = Math.max(width || window.innerWidth, 1);
    this.viewportHeight = Math.max(height || window.innerHeight, 1);
    this.camera.aspect = this.viewportWidth / this.viewportHeight;
    this.camera.updateProjectionMatrix();
  }

  onPointerMove(raycaster) {
    if (!this.isSceneActive || !this.showPortals) return;
    const hits = raycaster.intersectObjects(this._portalHits, false);
    const nextQ = hits.length > 0 ? hits[0].object.userData.query : null;
    if (nextQ !== this._hoveredPortalQuery) {
      this._hoveredPortalQuery = nextQ;
      document.body.style.cursor = nextQ ? 'pointer' : 'default';
      if (nextQ) audioEngine.playNote(NOTE_FREQUENCIES.PORTAL, { fromGesture: false });
    }
  }

  onClick(raycaster) {
    if (!this.isSceneActive || !this.showPortals || !raycaster) return;
    const hits = raycaster.intersectObjects(this._portalHits, false);
    if (hits.length === 0) return;
    const query = hits[0].object.userData.query;
    if (query) {
      audioEngine.unlock();
      audioEngine.playNote(NOTE_FREQUENCIES.PORTAL, { fromGesture: true });
      this.onNavigateQuery?.(query);
    }
  }

  onPointerClick(raycaster) {
    this.onClick(raycaster);
  }

  update(elapsed, delta = 0.016, renderer = null, raycaster = null, isActive = true) {
    if (isActive && raycaster) {
      this.onPointerMove(raycaster);
    }
    const reduced = a11yService.isReducedMotion();
    if (this.viewMode === 'arch') {
      this._activeArchDiagram?.update(elapsed, reduced);
    } else {
      this._activeRenderer?.update(elapsed, reduced);
    }

    if (this.isSceneActive && this.isPlaying && this.sim?.steps?.length) {
      const curStep = this.sim.steps[this.stepIndex];
      const stepDur = 1.65 * (curStep?.durationMult || 1.0);
      this._playAccum += Math.min(delta, 0.1);
      if (this._playAccum >= stepDur) {
        this._playAccum = 0;
        this.stepBy(1, { fromGesture: false });
      }
    }
  }
}
