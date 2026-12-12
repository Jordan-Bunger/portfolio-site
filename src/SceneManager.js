import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { visitorStream } from './services/visitorStream.js';
import { audioEngine } from './services/audioEngine.js';
import { navigationHistory } from './services/navigationHistory.js';
import { GlobalNavDock } from './ui/GlobalNavDock.js';
import { SpacetimeController } from './services/spacetimeControls.js';
import { SpacetimeHUD } from './ui/SpacetimeHUD.js';
import { AestheticEngine } from './services/aestheticEngine.js';
import { AestheticPicker } from './ui/AestheticPicker.js';
import { achievements } from './services/achievements.js';
import { AchievementsHUD } from './ui/AchievementsHUD.js';
import {
  normalizeCanonicalRouteInput,
  resolveInitialDeepLink,
  syncBrowserUrl,
} from './services/deepLinkRouter.js';
import { rankNextDestinations } from './math/navigationHypergraph.js';
import { SpatialNavPrompts } from './ui/SpatialNavPrompts.js';
import { CommandNavigatorHUD } from './ui/CommandNavigatorHUD.js';
import { ambientSoundtrack } from './audio/ambientSoundtrack.js';
import { HarmonicResonator3D } from './ui/HarmonicResonator3D.js';
import { HolographicAgentAvatar } from './ui/HolographicAgentAvatar.js';
import {
  SUPPORTED_LOCALES,
  i18n,
  setLocale,
  subscribeLocale,
  t,
} from './services/i18n.js';
import { BreadcrumbHUD } from './ui/BreadcrumbHUD.js';
import { A11yMenu } from './ui/A11yMenu.js';
import { a11yService, createFocusTrap } from './services/a11yService.js';
import { speechNarrator } from './services/speechNarrator.js';
import { tourAgent } from './services/tourAgent.js';

const SCENE_METADATA = {
  Home: {
    eyebrow: '',
    title: 'JORDAN BUNGER',
    subtitle: 'DATA & AI ENGINEER // INTERACTIVE 3D PORTFOLIO',
    subtitleMono: true,
    description: 'Click a portal to enter \u00b7 Hover to preview',
    accent: '#38bdf8',
  },
  About: {
    eyebrow: '01 // ABOUT',
    title: 'ABOUT',
    subtitle: 'Interactive 3D GeoJSON career globe, stack & creative engineering',
    subtitleMono: false,
    description: 'Click a 3D globe pin or scrub the timeline \u00b7 \u2190 / \u2192 to cycle',
    accent: '#ec4899',
  },
  Contact: {
    eyebrow: '02 // CONTACT',
    title: 'CONTACT',
    subtitle: 'Direct channels & availability',
    subtitleMono: false,
    description: '',
    accent: '#818cf8',
  },
  Visitors: {
    eyebrow: '03 // VISITORS',
    title: 'VISITORS',
    subtitle: 'Live Confluent Kafka \u2192 Firestore & BigQuery clickstream',
    subtitleMono: false,
    description: '',
    accent: '#22d3ee',
  },
  Structures: {
    eyebrow: '04 // DATA STRUCTURES SUITE',
    title: 'STRUCTURES',
    subtitle: 'Unified 3D Audiovisualization Lab, Canonical Soundproofs & Cross-Structure Interop',
    subtitleMono: false,
    description: 'Click the 3D structure to play canonical sound \u00b7 Switch presets or open the Full T\u2080 Workbench',
    accent: '#38bdf8',
  },
  StructureTypeHub: {
    eyebrow: '04A // STRUCTURE TYPE HUB',
    title: 'STRUCTURE HUB',
    subtitle: 'Per-type 3D hub of curated presets, operations, Soundproof loom & typed relations',
    subtitleMono: false,
    description: 'Hover a 3D preset to preview live \u00b7 Click again to enter the interactive Lab',
    accent: '#38bdf8',
  },
  Hypergraphs: {
    eyebrow: '04 // HYPERGRAPHS',
    title: 'HYPERGRAPHS',
    subtitle: '3D T\u2080 Encyclopedia, Dual Comparison, Puzzle & DB Engine',
    subtitleMono: false,
    description: 'Click 3D spheres to play canonical sound \u00b7 Toggle Dual H* or Sound Proof',
    accent: '#ff2a5f',
  },
  SoundProof: {
    eyebrow: '04B // ACOUSTIC LOOM',
    title: 'SOUND PROOF',
    subtitle: 'Geometric proof of canonical sound & time\u2013pitch duality (M \u2194 M\u1d40)',
    subtitleMono: false,
    description: '',
    accent: '#00b4ff',
  },
  HypergraphOps: {
    eyebrow: '04C // COMBINATORIAL ALGEBRA',
    title: 'OPERATIONS',
    subtitle: 'Combine 2+ hypergraphs via Direct Sum, Cartesian, Tensor & Composition',
    subtitleMono: false,
    description: '',
    accent: '#34d399',
  },
  Favorites: {
    eyebrow: '04D // QUASICRYSTAL VAULT',
    title: 'FAVORITES',
    subtitle: 'Bookmarked hypergraphs, uploaded databases & operation results',
    subtitleMono: false,
    description: '',
    accent: '#fbbf24',
  },
  RelationCube: {
    eyebrow: '04E // RELATION CUBE',
    title: '(D / O / S) CUBE',
    subtitle: '8 fundamental hypergraph classes arranged as a 3D cube hypergraph',
    subtitleMono: false,
    description: 'Click any corner chamber to inspect its 3D Property Grid',
    accent: '#00b4ff',
  },
  PropertyGallery: {
    eyebrow: '04F // PROPERTY GRID',
    title: 'PROPERTY GRID',
    subtitle: '3D Cartesian lattice, Boolean Query Sieve & bounded n = 4 slices',
    subtitleMono: false,
    description: 'Click any 3D hypergraph cell to open it in the Encyclopedia',
    accent: '#38bdf8',
  },
  Conjectures: {
    eyebrow: '04G // CONJECTURES LAB',
    title: 'CONJECTURES',
    subtitle: 'Live counterexample sieve for Frankl, Ryser, Property B, Sunflowers & Reconstruction',
    subtitleMono: false,
    description: 'Test catalog, ops, DB & extremal benchmarks live in 3D',
    accent: '#fbbf24',
  },
  VisualProofs: {
    eyebrow: '04H // VISUAL PROOFS',
    title: 'VISUAL PROOFS',
    subtitle: 'Animated 3D theorem walkthroughs & cross-linked combinatorial definitions atlas',
    subtitleMono: false,
    description: 'Step through live 3D proofs or jump from formal definitions to witnesses',
    accent: '#c084fc',
  },
  History: {
    eyebrow: 'SESSION // TIMELINE',
    title: 'HISTORY',
    subtitle: '3D spatial hypergraphical trail of your navigation session',
    subtitleMono: false,
    description: '',
    accent: '#a78bfa',
  },
  SiteAtlas: {
    eyebrow: '00 // SITE ATLAS',
    title: 'SITE ATLAS',
    subtitle: 'Interactive 3D map of shipped systems, active sprint & roadmap',
    subtitleMono: false,
    description: 'Click any 3D node to inspect docs & teleport live · Filter by Past, Present & Future',
    accent: '#38bdf8',
  },
  Games: {
    eyebrow: '05 // GAMES HUB',
    title: 'GAMES',
    subtitle: 'Playable 3D hypergraph puzzles & interactive projects',
    subtitleMono: false,
    description: 'Click a 3D project portal to enter · Hover to preview',
    accent: '#34d399',
  },
  PuzzleHub: {
    eyebrow: '05A // PUZZLE CONSTELLATION',
    title: 'PUZZLES',
    subtitle: '12-stage 3D Hypergraph Reconstruction Constellation across 4 complexity tiers',
    subtitleMono: false,
    description: 'Click any 3D hypergraph stage to launch directly into Puzzle Mode',
    accent: '#22d3ee',
  },
  Arcade: {
    eyebrow: '05B // MATH & CS ARCADE',
    title: 'ARCADE',
    subtitle: 'DFA Builder, Game of Life Challenges, Nash Equilibrium Duel & Daily Timed Gauntlet',
    subtitleMono: false,
    description: 'Interact directly in 3D space or via controls \u00b7 Beat the daily UTC gauntlet',
    accent: '#38bdf8',
  },
  SilicateUnderfluid: {
    eyebrow: '05C // PLAYABLE 3D ACTION RPG',
    title: 'SILICATE // UNDERFLUID',
    subtitle: 'Tri-biome 3D bio-tech action RPG with standalone 15-step Level 0 calibration',
    subtitleMono: false,
    description: 'Full-screen playable vertical slice · Press Esc / P for Pause & Return to Games Hub',
    accent: '#22d3ee',
  },
  DataAIHub: {
    eyebrow: '08 // DATA & AI ENCYCLOPEDIA',
    title: 'DATA & AI',
    subtitle: 'Interactive 3D Senior Data & AI Engineering Encyclopedia · 14 Groups · 84 Topics',
    subtitleMono: false,
    description: 'Click any 3D domain node to explore topics, traces & mastery challenges',
    accent: '#e879f9',
  },
  DataAIGroup: {
    eyebrow: '08A // TOPIC GROUP',
    title: 'TOPIC GROUP',
    subtitle: 'Interactive 3D topic constellation, Basic/Intermediate/Advanced tracks & related portals',
    subtitleMono: false,
    description: 'Click a 3D topic crystal to launch its step-through code & architecture lab',
    accent: '#38bdf8',
  },
  DataAITopic: {
    eyebrow: '08B // INTERACTIVE 3D LAB',
    title: 'DATA & AI LAB',
    subtitle: 'Step-through SQL/Python trace, 3D architecture blueprint & mastery challenge',
    subtitleMono: false,
    description: 'Step code, tune parameters, toggle Trace/Arch view or launch Sound Proof Loom',
    accent: '#22d3ee',
  },
  AchievementsHall: {
    eyebrow: '09 // HALL OF ACHIEVEMENTS',
    title: 'ACHIEVEMENTS',
    subtitle: 'Circular 3D Trophy Rotunda · Click to inspect · Double-click to teleport to unlock scene',
    subtitleMono: false,
    description: 'Explore locked wireframe beacons & luminous unlocked trophies across 6 galleries',
    accent: '#fbbf24',
  },
};

export class SceneManager {
  constructor(canvas) {
    this.canvas = canvas;
    this.homeScene = null;
    this.historyScene = null;
    this.atlasScene = null;
    this.sceneRegistry = {};
    this._crowdTransitions = new Map(); // Map<fromScene, Map<toScene, count>>

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      alpha: true,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);

    this.composer = new EffectComposer(this.renderer);

    // Primary active-scene RenderPass; updated whenever scenes swap
    this.renderPass = new RenderPass(new THREE.Scene(), new THREE.PerspectiveCamera());
    this.composer.addPass(this.renderPass);

    // Persistent Global 3D Navigation Dock (← BACK · HISTORY · FORWARD →) rendered on top before Bloom
    this.navDock = new GlobalNavDock({
      onBack: () => this.goBack(),
      onForward: () => this.goForward(),
      onHistory: () => this.openHistoryScene(),
    });
    this.navRenderPass = new RenderPass(this.navDock.scene, this.navDock.camera);
    this.navRenderPass.clear = false;
    this.navRenderPass.clearDepth = true;
    this.composer.addPass(this.navRenderPass);

    // Persistent 3D-Embedded Plain-Text Navigational Signposts (Hypergraph PPR + Crowd Telemetry)
    this.spatialPrompts = new SpatialNavPrompts({
      onSelectDestination: (dest) => this._handleSpatialPromptSelect(dest),
      onOpenCommandPalette: () => this.commandHUD?.open(),
    });
    this.promptsRenderPass = new RenderPass(this.spatialPrompts.scene, this.spatialPrompts.camera);
    this.promptsRenderPass.clear = false;
    this.promptsRenderPass.clearDepth = true;
    this.composer.addPass(this.promptsRenderPass);

    // Toggleable Global 3D Harmonic Resonator Overlay (Ambient Soundtrack 3D orbital controls)
    this.harmonicResonator = new HarmonicResonator3D(this.canvas, {
      onOpen: () => {
        this.spacetimeHUD?.setOpen(false);
        this.aestheticPicker?.setOpen(false);
        this.achievementsHUD?.setOpen(false);
        this.a11yMenu?.setOpen(false);
        this.holographicAgent?.setMode('minimized');
        this._setLocalePopoverOpen(false);
        this._setMoreMenuOpen(false);
        this._syncResonatorButtonState();
      },
    });
    this.resonatorRenderPass = new RenderPass(
      this.harmonicResonator.scene,
      this.harmonicResonator.camera
    );
    this.resonatorRenderPass.clear = false;
    this.resonatorRenderPass.clearDepth = true;
    this.resonatorRenderPass.enabled = false;
    this.composer.addPass(this.resonatorRenderPass);

    // Persistent Minimizable/Maximizable 3D Holographic Live Agent Avatar Overlay (P6.4)
    this.holographicAgent = new HolographicAgentAvatar(this.canvas, {
      onOpenCommandPalette: () => this.commandHUD?.open(),
      onMaximize: () => {
        this.spacetimeHUD?.setOpen(false);
        this.aestheticPicker?.setOpen(false);
        this.achievementsHUD?.setOpen(false);
        this.a11yMenu?.setOpen(false);
        this.harmonicResonator?.setOpen(false);
        this._setLocalePopoverOpen(false);
        this._setMoreMenuOpen(false);
        this._syncResonatorButtonState();
      },
    });
    this.avatarRenderPass = new RenderPass(
      this.holographicAgent.scene,
      this.holographicAgent.camera
    );
    this.avatarRenderPass.clear = false;
    this.avatarRenderPass.clearDepth = true;
    this.composer.addPass(this.avatarRenderPass);

    // ⌘K / Ctrl+K Natural-Language & Agentic Navigator Modal
    this.commandHUD = new CommandNavigatorHUD({
      onExecuted: () => this.refreshSpatialPrompts(),
    });

    // Passive read-only subscription to live crowd clickstream for empirical transition weights
    this._unsubCrowd = visitorStream.subscribe((ev) => {
      const fromSc = ev?.from_scene;
      const toSc = ev?.to_scene;
      if (!fromSc || !toSc || fromSc === toSc) return;
      if (!this._crowdTransitions.has(fromSc)) {
        this._crowdTransitions.set(fromSc, new Map());
      }
      const row = this._crowdTransitions.get(fromSc);
      row.set(toSc, (row.get(toSc) || 0) + 1);
    });

    // Unreal Bloom (Resolution, strength, radius, threshold)
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      1.5,
      0.4,
      0.85
    );
    this.composer.addPass(this.bloomPass);

    // Final color correction pass
    this.outputPass = new OutputPass();
    this.composer.addPass(this.outputPass);

    // Global Spacetime Camera, Time & Visual Physics Engine across every scene
    this.spacetime = new SpacetimeController(this.canvas, { bloomPass: this.bloomPass });
    this.aestheticEngine = new AestheticEngine({
      canvas: this.canvas,
      bloomPass: this.bloomPass,
      spacetime: this.spacetime,
    });
    this.spacetimeHUD = new SpacetimeHUD(this.spacetime, {
      aestheticEngine: this.aestheticEngine,
      onOpen: () => {
        this.aestheticPicker?.setOpen(false);
        this.achievementsHUD?.setOpen(false);
        this.a11yMenu?.setOpen(false);
        this.holographicAgent?.setMode('minimized');
        this._setLocalePopoverOpen(false);
        this.harmonicResonator?.setOpen(false);
        this._syncResonatorButtonState();
        this._setMoreMenuOpen(false);
      },
    });
    this.aestheticPicker = new AestheticPicker(this.aestheticEngine, {
      onOpen: () => {
        this.spacetimeHUD?.setOpen(false);
        this.achievementsHUD?.setOpen(false);
        this.a11yMenu?.setOpen(false);
        this.holographicAgent?.setMode('minimized');
        this._setLocalePopoverOpen(false);
        this.harmonicResonator?.setOpen(false);
        this._syncResonatorButtonState();
        this._setMoreMenuOpen(false);
      },
    });
    this.achievementsHUD = new AchievementsHUD({
      onOpen: () => {
        this.spacetimeHUD?.setOpen(false);
        this.aestheticPicker?.setOpen(false);
        this.a11yMenu?.setOpen(false);
        this.holographicAgent?.setMode('minimized');
        this._setLocalePopoverOpen(false);
        this.harmonicResonator?.setOpen(false);
        this._syncResonatorButtonState();
        this._setMoreMenuOpen(false);
      },
      onEnterHall: () => {
        this.navigateByCanonicalQuery('/achievements');
      },
    });
    this.a11yMenu = new A11yMenu({
      onOpen: () => {
        this.spacetimeHUD?.setOpen(false);
        this.aestheticPicker?.setOpen(false);
        this.achievementsHUD?.setOpen(false);
        this.holographicAgent?.setMode('minimized');
        this._setLocalePopoverOpen(false);
        this.harmonicResonator?.setOpen(false);
        this._syncResonatorButtonState();
        this._setMoreMenuOpen(false);
      },
      onNavigateQuery: (query) => this.navigateByCanonicalQuery(query),
      onStartAudioTour: () => {
        speechNarrator.setEnabled(true, { fromGesture: true });
        tourAgent.startTour('spoken-full', { spoken: true });
      },
    });
    this.breadcrumbHUD = new BreadcrumbHUD({
      onNavigateQuery: (query) => this.navigateByCanonicalQuery(query),
    });
    this.aestheticEngine._applyBloomPreset();
    ambientSoundtrack.setAesthetic(this.aestheticEngine.currentId);
    this.harmonicResonator.setAesthetic(this.aestheticEngine.currentId);
    this.holographicAgent.setAesthetic(this.aestheticEngine.currentId);
    this._unsubAestheticAudio = this.aestheticEngine.subscribe((aesthetic) => {
      const id = aesthetic?.id || this.aestheticEngine.currentId;
      ambientSoundtrack.setAesthetic(id);
      this.harmonicResonator?.setAesthetic(id);
      this.holographicAgent?.setAesthetic(id);
      this._syncReducedMotionBloom();
    });
    this._unsubA11y = a11yService.subscribe(() => {
      this._syncReducedMotionBloom();
    });
    this._syncReducedMotionBloom();

    this.clock = new THREE.Clock();
    this.activeScene = null;

    // Cache global HUD chrome nodes
    this.eyebrowEl = document.getElementById('ui-eyebrow');
    this.titleEl = document.getElementById('ui-title');
    this.subtitleEl = document.getElementById('ui-subtitle');
    this.footerEl = document.getElementById('ui-footer');
    this.descriptionEl = document.getElementById('ui-description');

    this._initAudioToggle();
    this._initMusicControls();
    this._initLocalePicker();
    this._initHomeButton();
    this._initCommandNavButton();
    this._initAtlasButton();
    this._initMobileMoreMenu();

    this._unsubLocale = subscribeLocale(() => {
      this._syncLocalizedChrome();
      if (this.activeScene?.sceneName) {
        this._updateGlobalHUD(this.activeScene.sceneName);
      }
    });
    this._syncLocalizedChrome();

    // Raycasting & Pointer Setup (start off-screen so center mesh isn't pre-hovered on load)
    this.raycaster = new THREE.Raycaster();
    this.mouse = new THREE.Vector2(-99, -99);

    window.addEventListener('pointermove', this.onMouseMove.bind(this), { passive: true });
    window.addEventListener('pointerdown', this.onPointerDown.bind(this), { passive: true });
    window.addEventListener('resize', this.onWindowResize.bind(this));
    window.addEventListener('click', this.onClick.bind(this));
    window.addEventListener('keydown', this.onKeyDown.bind(this));
    window.addEventListener('pointerdown', () => {
      audioEngine.unlock();
      ambientSoundtrack.onUserGestureUnlock();
    }, {
      once: true,
      passive: true,
    });
    window.addEventListener('portfolio:open-tutor-quiz', (e) => {
      const domain = e?.detail?.domain || 'auto';
      this.openTutorQuiz(domain);
    });
  }

  openTutorQuiz(domain = 'auto') {
    this.commandHUD?.openWithTutorQuiz?.(domain);
  }

  getActiveAgentContext() {
    const scene = this.activeScene;
    const sceneName = scene?.sceneName || 'Home';
    const snap = scene?.getHistorySnapshot?.() || null;
    const ctx = {
      sceneName,
      aesthetic: this.aestheticEngine?.currentId || 'midnight',
      locale: i18n.getLocale?.() || 'en',
    };
    if (sceneName === 'DataAITopic' || sceneName === 'DataAIGroup') {
      ctx.dataAI = {
        groupId: snap?.groupId || null,
        topicId: snap?.topicId || null,
        tier: snap?.tier || null,
        viewMode: snap?.viewMode || 'trace',
        stepIndex: snap?.stepIndex ?? 0,
      };
    } else if (sceneName === 'Structures') {
      ctx.structure = {
        viewMode: snap?.viewMode || 'hub',
        structureId: snap?.structureId || null,
        presetId: snap?.presetId || null,
      };
    } else if (sceneName === 'Hypergraphs') {
      const hg = scene?.currentHypergraph;
      ctx.hypergraph = {
        id: hg?.id || snap?.hypergraphId || null,
        name: hg?.name || null,
        witness: snap?.activeWitnessKey || null,
      };
    } else if (sceneName === 'About') {
      ctx.about = { stopId: snap?.stopId || null };
    } else if (sceneName === 'Visitors') {
      ctx.visitors = { archOpen: Boolean(snap?.archOpen) };
    } else if (sceneName === 'AchievementsHall') {
      ctx.achievements = {
        category: snap?.category || 'all',
        achievementId: snap?.achievementId || null,
      };
    }
    return ctx;
  }

  registerScene(sceneInstance) {
    if (!sceneInstance?.isolatePortfolioAesthetic && !sceneInstance?.hidePortfolioChrome) {
      this.aestheticEngine.registerScene(sceneInstance);
    }
    if (sceneInstance?.sceneName) {
      this.sceneRegistry[sceneInstance.sceneName] = sceneInstance;
    }
  }

  setSceneRegistry(registry) {
    this.sceneRegistry = registry || {};
  }

  navigateByCanonicalQuery(query = '') {
    const normalized = normalizeCanonicalRouteInput(query);
    if (!normalized) {
      this.goHome();
      return;
    }
    if (
      normalized === '/games/silicate-underfluid' ||
      normalized === '/demo' ||
      normalized.includes('scene=silicate-underfluid') ||
      normalized.includes('scene=silicate')
    ) {
      if (typeof this.onLazyLaunchScene === 'function') {
        this.onLazyLaunchScene('SilicateUnderfluid');
        return;
      }
    }
    const target = resolveInitialDeepLink(normalized, this.sceneRegistry);
    if (target) {
      this._navigateTo(target);
    }
  }

  _syncReducedMotionBloom() {
    if (!this.bloomPass) return;
    if (this.activeScene?.isolatePortfolioAesthetic || this.activeScene?.hidePortfolioChrome) return;
    const baseStrength = this.spacetime?.state?.bloomStrength ?? 1.5;
    if (a11yService.isReducedMotion()) {
      this.bloomPass.strength = Math.min(baseStrength, 0.55);
    } else {
      this.bloomPass.strength = baseStrength;
    }
  }

  _handleSpatialPromptSelect(dest) {
    if (!dest?.query) return;
    const normalized = normalizeCanonicalRouteInput(dest.query);
    const target = normalized ? resolveInitialDeepLink(normalized, this.sceneRegistry) : null;
    if (target) {
      achievements.recordHypergraphPPRJump();
      this._navigateTo(target);
    }
  }

  refreshSpatialPrompts() {
    if (!this.spatialPrompts || !this.activeScene) return;
    const sceneName = this.activeScene.sceneName || 'Home';
    const currentSnap =
      typeof this.activeScene.getHistorySnapshot === 'function'
        ? this.activeScene.getHistorySnapshot()
        : null;
    const currentHypergraph =
      this.activeScene.currentHypergraph || this.activeScene.lastResult || null;
    const historyEntries = navigationHistory.getSnapshot()?.entries || [];

    const ranked = rankNextDestinations({
      currentScene: sceneName,
      currentSnapshot: currentSnap,
      currentHypergraph,
      historyEntries,
      crowdTransitions: this._crowdTransitions,
      crowdSubRoutes: visitorStream.getTopSubRoutes(12),
      limit: 3,
    });
    this.spatialPrompts.setDestinations(ranked);
    const isolateAudio = Boolean(
      this.activeScene?.isolatePortfolioAesthetic || this.activeScene?.hidePortfolioChrome
    );
    if (!isolateAudio) {
      ambientSoundtrack.setSceneContext({
        sceneName,
        snapshot: currentSnap,
        hypergraph: currentHypergraph,
      });
    }
  }

  setHomeScene(homeScene) {
    this.homeScene = homeScene;
  }

  setAtlasScene(atlasScene) {
    this.atlasScene = atlasScene;
  }

  openAtlasScene() {
    if (!this.atlasScene) return;
    if (this.activeScene === this.atlasScene) {
      if (navigationHistory.canGoBack()) {
        this.goBack();
      } else if (this.homeScene) {
        this._navigateTo(this.homeScene);
      }
      return;
    }
    this._navigateTo(this.atlasScene);
  }

  _initAtlasButton() {
    this.atlasBtn = document.getElementById('atlas-toggle');
    if (!this.atlasBtn) return;
    this.atlasBtn.addEventListener('click', (event) => {
      event.stopPropagation();
      audioEngine.unlock();
    if (!this.activeScene?.hidePortfolioChrome && !this.activeScene?.isolatePortfolioAesthetic) {
      ambientSoundtrack.onUserGestureUnlock();
    }
      this._setMoreMenuOpen(false);
      this.spacetimeHUD?.setOpen(false);
      this.aestheticPicker?.setOpen(false);
      this.achievementsHUD?.setOpen(false);
      this.harmonicResonator?.setOpen(false);
      this._syncResonatorButtonState();
      this.openAtlasScene();
    });
  }

  _initHomeButton() {
    this.homeBtn = document.getElementById('home-btn');
    if (!this.homeBtn) return;
    this.homeBtn.addEventListener('click', (event) => {
      event.stopPropagation();
      audioEngine.unlock();
    if (!this.activeScene?.hidePortfolioChrome && !this.activeScene?.isolatePortfolioAesthetic) {
      ambientSoundtrack.onUserGestureUnlock();
    }
      this._setMoreMenuOpen(false);
      this.goHome();
    });
  }

  _initCommandNavButton() {
    this.commandNavBtn = document.getElementById('command-nav-toggle');
    if (!this.commandNavBtn) return;
    this.commandNavBtn.addEventListener('click', (event) => {
      event.stopPropagation();
      audioEngine.unlock();
    if (!this.activeScene?.hidePortfolioChrome && !this.activeScene?.isolatePortfolioAesthetic) {
      ambientSoundtrack.onUserGestureUnlock();
    }
      this._setMoreMenuOpen(false);
      this.spacetimeHUD?.setOpen(false);
      this.aestheticPicker?.setOpen(false);
      this.achievementsHUD?.setOpen(false);
      this.harmonicResonator?.setOpen(false);
      this._syncResonatorButtonState();
      this.commandHUD?.toggle();
    });
  }

  _initMobileMoreMenu() {
    this.moreMenuBtn = document.getElementById('hud-more-toggle');
    this.moreMenuEl = document.getElementById('hud-secondary-menu');
    this._moreMenuOpen = false;
    if (!this.moreMenuBtn || !this.moreMenuEl) return;

    this.moreMenuBtn.addEventListener('click', (event) => {
      event.stopPropagation();
      audioEngine.unlock();
    if (!this.activeScene?.hidePortfolioChrome && !this.activeScene?.isolatePortfolioAesthetic) {
      ambientSoundtrack.onUserGestureUnlock();
    }
      const next = !this._moreMenuOpen;
      if (next) {
        this.spacetimeHUD?.setOpen(false);
        this.aestheticPicker?.setOpen(false);
        this.achievementsHUD?.setOpen(false);
        this.harmonicResonator?.setOpen(false);
        this._syncResonatorButtonState();
      }
      this._setMoreMenuOpen(next);
    });

    this.moreMenuEl.addEventListener('click', (event) => {
      if (event.target.closest('a, button')) {
        // Close mobile overflow menu cleanly after selecting an item
        this._setMoreMenuOpen(false);
      }
    });

    window.addEventListener('click', (event) => {
      if (!this._moreMenuOpen) return;
      if (
        !this.moreMenuEl.contains(event.target) &&
        event.target !== this.moreMenuBtn &&
        !this.moreMenuBtn.contains(event.target)
      ) {
        this._setMoreMenuOpen(false);
      }
    });
  }

  _setMoreMenuOpen(open) {
    this._moreMenuOpen = Boolean(open);
    if (this.moreMenuEl) {
      this.moreMenuEl.classList.toggle('is-open', this._moreMenuOpen);
    }
    if (this.moreMenuBtn) {
      this.moreMenuBtn.setAttribute('aria-expanded', String(this._moreMenuOpen));
      this.moreMenuBtn.setAttribute('aria-pressed', String(this._moreMenuOpen));
    }
  }

  goHome() {
    if (!this.homeScene) return;
    if (this.activeScene === this.homeScene) {
      // Idempotent on Home: smoothly return camera to canonical Home pyramid framing
      this.spacetime.resetCamera(true);
      return;
    }
    this._navigateTo(this.homeScene);
  }

  setHistoryScene(historyScene) {
    this.historyScene = historyScene;
    if (historyScene) {
      historyScene.onJumpToHistory = (idx) => this.jumpToHistory(idx);
      historyScene.onJumpToHistoryNode = (nodeId) => this.jumpToHistoryNode(nodeId);
    }
  }

  _setLocalePopoverOpen(open) {
    const next = Boolean(open);
    if (next === this._localeMenuOpen) return;
    this._localeMenuOpen = next;
    if (this.localePopover) this.localePopover.hidden = !this._localeMenuOpen;
    if (this.localeToggleBtn) {
      this.localeToggleBtn.setAttribute('aria-expanded', String(this._localeMenuOpen));
    }
    if (this._localeMenuOpen) {
      this._localeFocusTrap?.activate(this.localeToggleBtn);
    } else {
      this._localeFocusTrap?.deactivate({ restoreFocus: true });
    }
  }

  _initLocalePicker() {
    this.localeToggleBtn = document.getElementById('locale-toggle');
    this.localeCodeEl = document.getElementById('locale-toggle-code');
    this.localePopover = document.getElementById('locale-popover');
    this._localeMenuOpen = false;
    if (!this.localeToggleBtn || !this.localePopover) return;
    this._localeFocusTrap = createFocusTrap(this.localePopover, {
      onEscape: () => this._setLocalePopoverOpen(false),
      returnFocusEl: this.localeToggleBtn,
    });

    const renderOptions = () => {
      const current = i18n.getLocale();
      const meta = i18n.getMeta();
      if (this.localeCodeEl) this.localeCodeEl.textContent = meta.shortLabel;
      this.localeToggleBtn.dataset.tooltip = t('hud.localeTooltip', { lang: meta.nativeName });
      this.localePopover.setAttribute('aria-label', t('hud.localeLabel'));
      this.localePopover.innerHTML = SUPPORTED_LOCALES.map(
        (loc) => `
          <button
            type="button"
            role="menuitemradio"
            aria-checked="${loc.code === current}"
            class="hud-locale-option ${loc.code === current ? 'is-active' : ''}"
            data-locale-code="${loc.code}"
          >
            <span>${loc.nativeName}</span>
            <span class="hud-locale-option__code">${loc.shortLabel}</span>
          </button>`
      ).join('');

      this.localePopover.querySelectorAll('[data-locale-code]').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          setLocale(btn.dataset.localeCode);
          achievements.recordLocaleSwitch?.(btn.dataset.localeCode);
          this._setLocalePopoverOpen(false);
          this._setMoreMenuOpen(false);
        });
      });
    };

    renderOptions();
    subscribeLocale(renderOptions);

    this.localeToggleBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const next = !this._localeMenuOpen;
      if (next) {
        this.spacetimeHUD?.setOpen(false);
        this.aestheticPicker?.setOpen(false);
        this.achievementsHUD?.setOpen(false);
        this.a11yMenu?.setOpen(false);
      }
      this._setLocalePopoverOpen(next);
    });

    window.addEventListener('pointerdown', (e) => {
      if (!this._localeMenuOpen) return;
      if (e.target?.closest?.('.hud-locale-wrap')) return;
      this._setLocalePopoverOpen(false);
    });
  }

  _syncLocalizedChrome() {
    const setTip = (id, key) => {
      const el = document.getElementById(id);
      if (el) el.dataset.tooltip = t(key);
    };
    setTip('home-btn', 'hud.homeTooltip');
    setTip('command-nav-toggle', 'hud.commandTooltip');
    setTip('atlas-toggle', 'hud.atlasTooltip');
    setTip('spacetime-toggle', 'hud.spacetimeTooltip');
    setTip('achievements-toggle', 'hud.achievementsTooltip');
    setTip('a11y-toggle', 'hud.a11yTooltip');
    setTip('hud-more-toggle', 'hud.moreTooltip');
  }

  _initAudioToggle() {
    const toggleBtn = document.getElementById('audio-toggle');
    if (!toggleBtn) return;

    const iconOn = toggleBtn.querySelector('[data-audio-icon="on"]');
    const iconOff = toggleBtn.querySelector('[data-audio-icon="off"]');

    const syncUI = (muted) => {
      toggleBtn.setAttribute('aria-pressed', String(muted));
      toggleBtn.setAttribute('aria-label', muted ? 'Unmute audio' : 'Mute audio');
      toggleBtn.dataset.tooltip = muted ? 'Sound Muted' : 'Sound On';
      if (iconOn) iconOn.hidden = muted;
      if (iconOff) iconOff.hidden = !muted;
    };

    syncUI(audioEngine.isMuted());
    audioEngine.subscribe(syncUI);

    toggleBtn.addEventListener('click', (event) => {
      event.stopPropagation();
      audioEngine.toggleMute();
    });
  }

  openHarmonicResonator(forceState = null) {
    if (!this.harmonicResonator) return;
    if (typeof forceState === 'boolean') {
      this.harmonicResonator.setOpen(forceState);
    } else {
      this.harmonicResonator.toggle();
    }
    this._syncResonatorButtonState();
  }

  _syncResonatorButtonState() {
    const open = Boolean(this.harmonicResonator?.isOpen);
    if (this.resonatorRenderPass) {
      this.resonatorRenderPass.enabled = open;
    }
    if (!this.resonatorBtn) return;
    this.resonatorBtn.setAttribute('aria-pressed', String(open));
  }

  _initMusicControls() {
    const pillEl = document.getElementById('music-pill');
    const toggleBtn = document.getElementById('music-toggle');
    const labelEl = document.getElementById('music-toggle-label');
    this.resonatorBtn = document.getElementById('resonator-toggle');
    if (!pillEl || !toggleBtn) return;

    const syncUI = (snap) => {
      const enabled = Boolean(snap?.enabled);
      const muted = Boolean(snap?.muted);
      const ducked = Boolean(enabled && !muted && snap?.harmonicLocked);
      const activeSound = Boolean(enabled && !muted);
      const chord = snap?.harmony?.chordLabel || 'Music';

      pillEl.classList.toggle('is-playing', activeSound);
      pillEl.classList.toggle('is-ducked', ducked);
      pillEl.classList.toggle('is-muted-override', Boolean(enabled && muted));

      toggleBtn.setAttribute('aria-pressed', String(enabled));
      if (enabled && muted) {
        toggleBtn.dataset.tooltip = 'Music Armed (Global Mute On) [Shift+M]';
        if (labelEl) labelEl.textContent = 'Muted';
      } else if (ducked) {
        toggleBtn.dataset.tooltip = `Ambient Locked · ${chord} (-11 dB) [Shift+M]`;
        if (labelEl) labelEl.textContent = chord.split(' ')[0];
      } else if (enabled) {
        toggleBtn.dataset.tooltip = `Ambient On · ${snap?.harmony?.primaryTrailName || ''} (${chord}) [Shift+M]`;
        if (labelEl) labelEl.textContent = chord;
      } else {
        toggleBtn.dataset.tooltip = 'Ambient Music Off [Shift+M]';
        if (labelEl) labelEl.textContent = 'Music';
      }
      this._syncResonatorButtonState();
    };

    syncUI(ambientSoundtrack.getState());
    ambientSoundtrack.subscribe(syncUI);

    toggleBtn.addEventListener('click', (event) => {
      event.stopPropagation();
      ambientSoundtrack.toggle({ fromGesture: true });
    });

    this.resonatorBtn?.addEventListener('click', (event) => {
      event.stopPropagation();
      audioEngine.unlock();
      ambientSoundtrack.onUserGestureUnlock();
      this._setMoreMenuOpen(false);
      this.openHarmonicResonator();
    });
  }

  navigateTo(newScene, title, desc) {
    this._navigateTo(newScene, title, desc);
  }

  _navigateTo(newScene, title, desc, options = {}) {
    this.setScene(newScene, title, desc, options);
    this.onWindowResize();
  }

  goBack() {
    const prevEntry = navigationHistory.back();
    if (!prevEntry || !prevEntry.sceneInstance) {
      if (this.activeScene && this.activeScene !== this.homeScene && this.homeScene) {
        this.goHome();
        return true;
      }
      return false;
    }
    achievements.recordHistoryNavigation();
    this._navigateTo(prevEntry.sceneInstance, undefined, undefined, {
      recordHistory: false,
      restoreSnapshot: prevEntry.stateSnapshot,
    });
    return true;
  }

  goForward() {
    const nextEntry = navigationHistory.forward();
    if (!nextEntry || !nextEntry.sceneInstance) return false;
    achievements.recordHistoryNavigation();
    this._navigateTo(nextEntry.sceneInstance, undefined, undefined, {
      recordHistory: false,
      restoreSnapshot: nextEntry.stateSnapshot,
    });
    return true;
  }

  jumpToHistory(index) {
    const entry = navigationHistory.jumpTo(index);
    if (!entry || !entry.sceneInstance) return false;
    achievements.recordHistoryNavigation();
    this._navigateTo(entry.sceneInstance, undefined, undefined, {
      recordHistory: false,
      restoreSnapshot: entry.stateSnapshot,
    });
    return true;
  }

  jumpToHistoryNode(nodeId) {
    const node = navigationHistory.jumpToNode(nodeId);
    if (!node || !node.sceneInstance) return false;
    achievements.recordHistoryNavigation();
    this._navigateTo(node.sceneInstance, undefined, undefined, {
      recordHistory: false,
      restoreSnapshot: node.stateSnapshot,
    });
    return true;
  }

  openHistoryScene() {
    if (!this.historyScene) return;
    if (this.activeScene === this.historyScene) {
      this.goBack();
      return;
    }
    this._navigateTo(this.historyScene);
  }

  _updateGlobalHUD(sceneName, titleOverride, descOverride) {
    const baseMeta = SCENE_METADATA[sceneName] || {
      eyebrow: '',
      title: (titleOverride || sceneName || 'HOME').toUpperCase(),
      subtitle: descOverride || '',
      subtitleMono: false,
      description: '',
      accent: '#38bdf8',
    };
    const meta = SCENE_METADATA[sceneName]
      ? {
          ...baseMeta,
          eyebrow: baseMeta.eyebrow ? t(`scene.${sceneName}.eyebrow`, null, baseMeta.eyebrow) : '',
          title: t(`scene.${sceneName}.title`, null, baseMeta.title),
          subtitle: baseMeta.subtitle ? t(`scene.${sceneName}.subtitle`, null, baseMeta.subtitle) : '',
          description: baseMeta.description
            ? t(`scene.${sceneName}.description`, null, baseMeta.description)
            : '',
        }
      : baseMeta;

    if (this.eyebrowEl) {
      this.eyebrowEl.textContent = meta.eyebrow;
      this.eyebrowEl.hidden = !meta.eyebrow;
      this.eyebrowEl.style.setProperty('--scene-accent', meta.accent);
    }

    if (this.titleEl) {
      this.titleEl.textContent =
        titleOverride !== undefined && !SCENE_METADATA[sceneName]
          ? titleOverride
          : meta.title;
    }

    if (this.subtitleEl) {
      this.subtitleEl.textContent = meta.subtitle;
      this.subtitleEl.hidden = !meta.subtitle;
      this.subtitleEl.classList.toggle('hud-subtitle--mono', Boolean(meta.subtitleMono));
    }

    const resolvedDescription =
      descOverride !== undefined && !SCENE_METADATA[sceneName]
        ? descOverride
        : meta.description;

    if (this.descriptionEl) {
      this.descriptionEl.textContent = resolvedDescription;
    }
    if (this.footerEl) {
      this.footerEl.hidden = !resolvedDescription;
    }
  }

  _setPointerFromEvent(event) {
    if (!event || !Number.isFinite(event.clientX) || !Number.isFinite(event.clientY)) return;
    this.mouse.x = (event.clientX / Math.max(window.innerWidth, 1)) * 2 - 1;
    this.mouse.y = -(event.clientY / Math.max(window.innerHeight, 1)) * 2 + 1;
  }

  onMouseMove(event) {
    // Avoid snapping hover raycast during touch drag; touch taps update on pointerdown/click
    if (event?.pointerType === 'touch') return;
    this._setPointerFromEvent(event);
  }

  onPointerDown(event) {
    if (event?.target === this.canvas) {
      this._setPointerFromEvent(event);
    }
  }

  setScene(sceneInstance, title, desc, { recordHistory = true, restoreSnapshot = null } = {}) {
    const previousScene = this.activeScene;
    const fromSceneName = previousScene?.sceneName ?? null;
    const toSceneName = sceneInstance?.sceneName ?? title ?? 'Home';

    if (previousScene && typeof previousScene.onExit === 'function') {
      previousScene.onExit();
    }

    document.body.style.cursor = 'default';
    this.activeScene = sceneInstance;

    // Update the global HTML HUD chrome
    this._updateGlobalHUD(toSceneName, title, desc);

    // Route the scene to the EffectComposer RenderPass
    if (this.renderPass) {
      this.renderPass.scene = sceneInstance.scene;
      this.renderPass.camera = sceneInstance.camera;
    }

    const isolateAesthetic = Boolean(
      sceneInstance?.isolatePortfolioAesthetic || sceneInstance?.hidePortfolioChrome
    );
    const sceneOwnsInput = Boolean(
      sceneInstance?.ownsInput || sceneInstance?.hidePortfolioChrome
    );

    // Suspend portfolio render aesthetic, site ambient music & global shortcuts BEFORE onEnter()
    // so isolated fullscreen game scenes apply their own art direction, bloom, audio, and controls cleanly.
    this.aestheticEngine.setSuspended(isolateAesthetic);
    ambientSoundtrack.setSuspended(isolateAesthetic);
    a11yService.setGlobalShortcutsSuspended(sceneOwnsInput);
    if (isolateAesthetic && this.bloomPass) {
      this.bloomPass.threshold = 0.85;
      this.bloomPass.radius = 0.45;
    }

    if (restoreSnapshot && typeof sceneInstance.restoreHistorySnapshot === 'function') {
      sceneInstance.restoreHistorySnapshot(restoreSnapshot);
    }

    if (sceneInstance && typeof sceneInstance.onEnter === 'function') {
      sceneInstance.onEnter();
    }

    // Bind global Spacetime camera & visual physics to the newly entered scene
    if (!isolateAesthetic) {
      this.aestheticEngine.registerScene(sceneInstance);
    }
    this.spacetime.attachScene(sceneInstance);

    const currentSnap =
      typeof sceneInstance.getHistorySnapshot === 'function'
        ? sceneInstance.getHistorySnapshot()
        : null;

    if (recordHistory) {
      const meta = SCENE_METADATA[toSceneName] || {};
      const customLabel = currentSnap?.name
        ? `${toSceneName} · ${currentSnap.name}`
        : meta.title || toSceneName;
      navigationHistory.push({
        sceneName: toSceneName,
        sceneInstance,
        label: customLabel,
        accent: meta.accent || '#38bdf8',
        stateSnapshot: currentSnap,
      });
    }

    // Keep browser URL canonically synchronized 1:1 with the active scene & state
    const isUnlisted = Boolean(sceneInstance?.isUnlistedScene || sceneInstance?.isPrivateDevScene);
    syncBrowserUrl(toSceneName, currentSnap, { preservePath: isUnlisted });
    this._syncUnlistedDocumentMeta(isUnlisted, sceneInstance?.unlistedTitle);

    // Optional clean full-screen gameplay chrome toggle for interactive game scenes
    const hideChrome = Boolean(sceneInstance?.hidePortfolioChrome);
    if (hideChrome) {
      this.spacetimeHUD?.setOpen(false);
      this.aestheticPicker?.setOpen(false);
      this.achievementsHUD?.setOpen(false);
      this.a11yMenu?.setOpen(false);
      this.harmonicResonator?.setOpen(false);
      this._syncResonatorButtonState();
      this.commandHUD?.close?.();
      this._setLocalePopoverOpen(false);
      this._setMoreMenuOpen(false);
    }
    document.body.classList.toggle('is-gameplay-fullscreen', hideChrome);
    const uiLayer = document.getElementById('ui-layer');
    if (uiLayer) uiLayer.hidden = hideChrome;
    this.navDock.setVisible(!hideChrome);
    if (this.navRenderPass) this.navRenderPass.enabled = !hideChrome;
    if (this.promptsRenderPass) this.promptsRenderPass.enabled = !hideChrome;
    if (this.avatarRenderPass) this.avatarRenderPass.enabled = !hideChrome;
    this.holographicAgent?.setVisible(!hideChrome);
    if (this.spatialPrompts?.layerEl) {
      this.spatialPrompts.layerEl.hidden = hideChrome;
    }

    // Emit local user navigation into the clickstream with canonical zero-PII sub_route
    if (!isUnlisted) {
      const snap = sceneInstance?.getHistorySnapshot?.() || null;
      let subRoute = null;
      if (toSceneName === 'DataAITopic' && snap?.groupId && snap?.topicId) {
        subRoute = `/data-ai/${snap.groupId}/${snap.topicId}`;
      } else if (toSceneName === 'DataAIGroup' && snap?.groupId) {
        subRoute = `/data-ai/${snap.groupId}`;
      } else if (toSceneName === 'Structures' && snap?.structureId) {
        subRoute = `/structures?type=${snap.structureId}`;
      } else if (toSceneName === 'About' && snap?.stopId) {
        subRoute = `?scene=about&stop=${snap.stopId}`;
      }
      visitorStream.recordLocalEvent(fromSceneName, toSceneName, 'scene_enter', { subRoute });
    }

    // Update Home & Atlas icon states & record scene visit for Achievements
    if (this.homeBtn) {
      const isHome = toSceneName === 'Home';
      this.homeBtn.classList.toggle('is-current-home', isHome);
      if (isHome) this.homeBtn.setAttribute('aria-current', 'page');
      else this.homeBtn.removeAttribute('aria-current');
    }
    if (this.atlasBtn) {
      const isAtlas = toSceneName === 'SiteAtlas';
      this.atlasBtn.classList.toggle('is-current-atlas', isAtlas);
      this.atlasBtn.setAttribute('aria-pressed', String(isAtlas));
      if (isAtlas) this.atlasBtn.setAttribute('aria-current', 'page');
      else this.atlasBtn.removeAttribute('aria-current');
    }
    if (!isUnlisted) {
      achievements.recordSceneVisit(toSceneName);
      this.refreshSpatialPrompts();
      this.breadcrumbHUD?.setScene(toSceneName, currentSnap);
      this.a11yMenu?.setActiveScene(toSceneName);
      const announcedTitle = t(`scene.${toSceneName}.title`, null, toSceneName);
      const announcedSub = t(`scene.${toSceneName}.subtitle`, null, '');
      a11yService.announce(
        announcedSub
          ? t('a11y.sceneEnteredWithSub', { title: announcedTitle, subtitle: announcedSub }, `Entered ${announcedTitle}. ${announcedSub}`)
          : t('a11y.sceneEntered', { title: announcedTitle }, `Entered ${announcedTitle}`)
      );
      if (fromSceneName && fromSceneName !== toSceneName && !tourAgent.activeTour && !hideChrome) {
        speechNarrator.announceScene(toSceneName, announcedTitle, announcedSub);
      }
    }
  }

  _syncUnlistedDocumentMeta(isUnlisted, customTitle = null) {
    if (typeof document === 'undefined') return;
    if (!this._defaultDocumentTitle) {
      this._defaultDocumentTitle = document.title;
    }
    let robotsMeta = document.querySelector('meta[name="robots"][data-unlisted-robots="true"]');
    if (isUnlisted) {
      if (!robotsMeta) {
        robotsMeta = document.createElement('meta');
        robotsMeta.setAttribute('name', 'robots');
        robotsMeta.setAttribute('data-unlisted-robots', 'true');
        document.head.appendChild(robotsMeta);
      }
      robotsMeta.setAttribute('content', 'noindex, nofollow');
      document.title = customTitle || 'SILICATE // UNDERFLUID — Playable Vertical Slice';
    } else {
      if (robotsMeta) robotsMeta.remove();
      if (this._defaultDocumentTitle) {
        document.title = this._defaultDocumentTitle;
      }
    }
  }

  setBloomStrength(strength) {
    if (!this.bloomPass) return;
    const clamped = Math.max(0, Math.min(2.2, Number(strength)));
    if (Number.isFinite(clamped)) {
      this.bloomPass.strength = clamped;
    }
  }

  setGraphicsQuality(preset = 'balanced') {
    const mode = preset === 'performance' || preset === 'ultra' ? preset : 'balanced';
    const dpr = Math.max(1, window.devicePixelRatio || 1);
    const targetPr =
      mode === 'performance' ? 1.0 : mode === 'ultra' ? Math.min(dpr, 2.0) : Math.min(dpr, 1.5);
    this.renderer.setPixelRatio(targetPr);
    this.composer.setPixelRatio?.(targetPr);
    this.renderer.toneMapping =
      mode === 'performance' ? THREE.LinearToneMapping : THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = mode === 'ultra' ? 1.18 : mode === 'balanced' ? 1.1 : 1.0;
    if (this.bloomPass) {
      this.bloomPass.radius = mode === 'ultra' ? 0.68 : mode === 'balanced' ? 0.48 : 0.25;
      this.bloomPass.threshold = mode === 'ultra' ? 0.22 : mode === 'balanced' ? 0.3 : 0.45;
    }
    this.onWindowResize();
  }

  onWindowResize() {
    const width = window.innerWidth;
    const height = window.innerHeight;

    this.renderer.setSize(width, height);
    this.composer.setSize(width, height);
    this.navDock.resize(width, height);
    this.spatialPrompts?.resize(width, height);
    this.harmonicResonator?.resize(width, height);
    this.holographicAgent?.resize(width, height);

    if (this.activeScene && typeof this.activeScene.resize === 'function') {
      this.activeScene.resize(width, height);
    }

    this.spacetime.onSceneResized();
  }

  onClick(event) {
    // Ignore clicks on interactive HTML overlays (HUD buttons, nav links, inputs)
    if (event && event.target !== this.canvas) return;

    // Suppress click if pointer gesture was a camera Orbit / Pan / Fly drag or 3D overlay click
    if (this.holographicAgent?.consumeClickSuppression()) return;
    if (this.harmonicResonator?.consumeClickSuppression()) return;
    if (this.spacetime.consumeDragClickSuppression()) return;

    // Refresh NDC & raycaster from click coordinates so touch taps (without mousemove) hit accurately
    this._setPointerFromEvent(event);
    if (this.activeScene?.camera) {
      this.raycaster.setFromCamera(this.mouse, this.activeScene.camera);
    }

    audioEngine.unlock();
    if (!this.activeScene?.hidePortfolioChrome && !this.activeScene?.isolatePortfolioAesthetic) {
      ambientSoundtrack.onUserGestureUnlock();
    }

    // Persistent 3D Back / History / Forward dock has top click priority (when visible)
    if (this.navDock.visible && this.navDock.handleClick(this.mouse)) {
      return;
    }

    if (this.activeScene && typeof this.activeScene.onClick === 'function') {
      this.activeScene.onClick(
        this.raycaster,
        (newScene, title, desc) => {
          this._navigateTo(newScene, title, desc);
        },
        event
      );
    }
  }

  onKeyDown(event) {
    if (!this.activeScene) return;

    // Fullscreen gameplay scenes own all keyboard input; only forward Escape to the scene
    if (this.activeScene.ownsInput || this.activeScene.hidePortfolioChrome) {
      if (event.key === 'Escape' && typeof this.activeScene.handleEscape === 'function') {
        this.activeScene.handleEscape();
      }
      return;
    }

    // ⌘K / Ctrl+K toggles the Natural-Language & Agentic Command Navigator from anywhere
    if ((event.metaKey || event.ctrlKey) && !event.altKey && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      this.commandHUD?.toggle();
      return;
    }

    if (event.key === 'Escape' && this.commandHUD?.isOpen()) {
      event.preventDefault();
      this.commandHUD.close();
      return;
    }

    const tag = event.target?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    if (event.altKey && event.key === 'ArrowLeft') {
      event.preventDefault();
      this.goBack();
      return;
    }
    if (event.altKey && event.key === 'ArrowRight') {
      event.preventDefault();
      this.goForward();
      return;
    }

    if (event.shiftKey && !event.ctrlKey && !event.metaKey && !event.altKey && event.key.toLowerCase() === 'h') {
      event.preventDefault();
      this.goHome();
      return;
    }

    if (event.shiftKey && !event.ctrlKey && !event.metaKey && !event.altKey && event.key.toLowerCase() === 'm') {
      event.preventDefault();
      ambientSoundtrack.toggle({ fromGesture: true });
      return;
    }

    if (!event.shiftKey && !event.ctrlKey && !event.metaKey && !event.altKey && event.key.toLowerCase() === 'm') {
      if (!a11yService.canHandleSingleKey(event)) return;
      event.preventDefault();
      audioEngine.unlock();
      ambientSoundtrack.onUserGestureUnlock();
      this.openHarmonicResonator();
      return;
    }

    if (event.key === '?' && !event.ctrlKey && !event.metaKey && !event.altKey) {
      if (!a11yService.canHandleSingleKey(event)) return;
      event.preventDefault();
      this.spacetimeHUD?.setOpen(false);
      this.aestheticPicker?.setOpen(false);
      this.achievementsHUD?.setOpen(false);
      this.a11yMenu?.setOpen(false);
      this._setLocalePopoverOpen(false);
      this.harmonicResonator?.setOpen(false);
      this._syncResonatorButtonState();
      this._setMoreMenuOpen(false);
      this.openAtlasScene();
      return;
    }

    if (event.key !== 'Escape') return;

    if (this.breadcrumbHUD?.closePopover()) {
      return;
    }

    if (this._localeMenuOpen) {
      this._setLocalePopoverOpen(false);
      return;
    }

    if (this.a11yMenu?.isOpen) {
      this.a11yMenu.setOpen(false);
      return;
    }

    if (this.harmonicResonator?.isOpen) {
      this.openHarmonicResonator(false);
      return;
    }

    if (this.holographicAgent?.isMaximized()) {
      this.holographicAgent.setMode('minimized');
      return;
    }

    if (this._moreMenuOpen) {
      this._setMoreMenuOpen(false);
      return;
    }

    if (this.achievementsHUD.isOpen) {
      this.achievementsHUD.setOpen(false);
      return;
    }

    if (this.aestheticPicker.isOpen) {
      this.aestheticPicker.setOpen(false);
      return;
    }

    if (this.spacetimeHUD.isOpen) {
      this.spacetimeHUD.setOpen(false);
      return;
    }

    // Let active scene close any open modal/drawer/mode first
    if (typeof this.activeScene.handleEscape === 'function' && this.activeScene.handleEscape()) {
      return;
    }

    // Otherwise step back through history (or return to parent Home scene)
    if (this.activeScene.sceneName !== 'Home') {
      if (navigationHistory.canGoBack()) {
        this.goBack();
      } else if (this.activeScene.parentScene) {
        this._navigateTo(this.activeScene.parentScene);
      }
    }
  }

  update() {
    requestAnimationFrame(this.update.bind(this));

    const rawDelta = Math.min(this.clock.getDelta(), 0.1);
    const { simElapsedTime, simDeltaTime, rawDeltaTime } = this.spacetime.tick(rawDelta);

    if (this.activeScene) {
      const isTransitioning = Boolean(this.activeScene._isTransitioning);
      const navHovered = this.navDock.visible
        ? this.navDock.update(rawDeltaTime, this.mouse, !isTransitioning)
        : false;
      if (this.promptsRenderPass?.enabled !== false) {
        this.spatialPrompts?.update(rawDeltaTime, simElapsedTime);
      }
      const resonatorHovered = this.harmonicResonator?.update(rawDeltaTime, simElapsedTime, this.mouse);
      const avatarHovered = this.holographicAgent?.update(rawDeltaTime, simElapsedTime, this.mouse);

      if (this.activeScene.camera) {
        this.raycaster.setFromCamera(this.mouse, this.activeScene.camera);
      }

      // 1. Run active scene logic on virtual Spacetime clock (supports freeze, reverse & hyper-time)
      this.activeScene.update(
        simElapsedTime,
        simDeltaTime,
        this.renderer,
        navHovered || resonatorHovered || avatarHovered ? null : this.raycaster,
        true
      );

      // Style any newly built dynamic meshes (e.g., hypergraph switches, DB uploads) with zero per-frame allocations
      if (
        !this.aestheticEngine.suspended &&
        this.aestheticEngine.currentId !== 'midnight' &&
        this.activeScene.scene &&
        !this.activeScene.isolatePortfolioAesthetic &&
        !this.activeScene.hidePortfolioChrome
      ) {
        this.aestheticEngine.syncDynamicMeshes(this.activeScene.scene);
      }

      if ((navHovered || resonatorHovered || avatarHovered) && !isTransitioning) {
        document.body.style.cursor = 'pointer';
      }

      // 2. Render active scene + persistent 3D overlays exclusively through EffectComposer
      this.composer.render();
    }
  }
}
