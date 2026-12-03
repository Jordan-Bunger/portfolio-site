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
    subtitle: 'Career, stack & creative engineering',
    subtitleMono: false,
    description: 'Click an orbital node \u00b7 \u2190 / \u2192 to cycle',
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
    subtitle: '3D Cartesian lattice of all n = 0, 1, 2, 3 hypergraphs sharing a property',
    subtitleMono: false,
    description: 'Click any 3D hypergraph cell to open it in the Encyclopedia',
    accent: '#38bdf8',
  },
  History: {
    eyebrow: 'SESSION // TIMELINE',
    title: 'HISTORY',
    subtitle: '3D spatial hypergraphical trail of your navigation session',
    subtitleMono: false,
    description: '',
    accent: '#a78bfa',
  },
};

export class SceneManager {
  constructor(canvas) {
    this.canvas = canvas;
    this.homeScene = null;
    this.historyScene = null;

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
      },
    });
    this.aestheticPicker = new AestheticPicker(this.aestheticEngine, {
      onOpen: () => {
        this.spacetimeHUD?.setOpen(false);
        this.achievementsHUD?.setOpen(false);
      },
    });
    this.achievementsHUD = new AchievementsHUD({
      onOpen: () => {
        this.spacetimeHUD?.setOpen(false);
        this.aestheticPicker?.setOpen(false);
      },
    });
    this.aestheticEngine._applyBloomPreset();

    this.clock = new THREE.Clock();
    this.activeScene = null;

    // Cache global HUD chrome nodes
    this.eyebrowEl = document.getElementById('ui-eyebrow');
    this.titleEl = document.getElementById('ui-title');
    this.subtitleEl = document.getElementById('ui-subtitle');
    this.footerEl = document.getElementById('ui-footer');
    this.descriptionEl = document.getElementById('ui-description');

    this._initAudioToggle();
    this._initHomeButton();

    // Raycasting & Pointer Setup (start off-screen so center mesh isn't pre-hovered on load)
    this.raycaster = new THREE.Raycaster();
    this.mouse = new THREE.Vector2(-99, -99);

    window.addEventListener('mousemove', this.onMouseMove.bind(this));
    window.addEventListener('resize', this.onWindowResize.bind(this));
    window.addEventListener('click', this.onClick.bind(this));
    window.addEventListener('keydown', this.onKeyDown.bind(this));
    window.addEventListener('pointerdown', () => audioEngine.unlock(), {
      once: true,
      passive: true,
    });
  }

  registerScene(sceneInstance) {
    this.aestheticEngine.registerScene(sceneInstance);
  }

  setHomeScene(homeScene) {
    this.homeScene = homeScene;
  }

  _initHomeButton() {
    this.homeBtn = document.getElementById('home-btn');
    if (!this.homeBtn) return;
    this.homeBtn.addEventListener('click', (event) => {
      event.stopPropagation();
      audioEngine.unlock();
      this.goHome();
    });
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
    }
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

  navigateTo(newScene, title, desc) {
    this._navigateTo(newScene, title, desc);
  }

  _navigateTo(newScene, title, desc, options = {}) {
    this.setScene(newScene, title, desc, options);
    this.onWindowResize();
  }

  goBack() {
    const prevEntry = navigationHistory.back();
    if (!prevEntry || !prevEntry.sceneInstance) return false;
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

  openHistoryScene() {
    if (!this.historyScene) return;
    if (this.activeScene === this.historyScene) {
      this.goBack();
      return;
    }
    this._navigateTo(this.historyScene);
  }

  _updateGlobalHUD(sceneName, titleOverride, descOverride) {
    const meta = SCENE_METADATA[sceneName] || {
      eyebrow: '',
      title: (titleOverride || sceneName || 'HOME').toUpperCase(),
      subtitle: descOverride || '',
      subtitleMono: false,
      description: '',
      accent: '#38bdf8',
    };

    if (this.eyebrowEl) {
      this.eyebrowEl.textContent = meta.eyebrow;
      this.eyebrowEl.hidden = !meta.eyebrow;
      this.eyebrowEl.style.color = meta.accent;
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

  onMouseMove(event) {
    this.mouse.x = (event.clientX / window.innerWidth) * 2 - 1;
    this.mouse.y = -(event.clientY / window.innerHeight) * 2 + 1;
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

    if (restoreSnapshot && typeof sceneInstance.restoreHistorySnapshot === 'function') {
      sceneInstance.restoreHistorySnapshot(restoreSnapshot);
    }

    if (sceneInstance && typeof sceneInstance.onEnter === 'function') {
      sceneInstance.onEnter();
    }

    // Bind global Spacetime camera & visual physics to the newly entered scene
    this.aestheticEngine.registerScene(sceneInstance);
    this.spacetime.attachScene(sceneInstance);

    if (recordHistory) {
      const meta = SCENE_METADATA[toSceneName] || {};
      const snap =
        typeof sceneInstance.getHistorySnapshot === 'function'
          ? sceneInstance.getHistorySnapshot()
          : null;
      const customLabel = snap?.name ? `${toSceneName} · ${snap.name}` : meta.title || toSceneName;
      navigationHistory.push({
        sceneName: toSceneName,
        sceneInstance,
        label: customLabel,
        accent: meta.accent || '#38bdf8',
        stateSnapshot: snap,
      });
    }

    // Emit local user navigation into the clickstream (contract untouched)
    visitorStream.recordLocalEvent(fromSceneName, toSceneName);

    // Update Home icon state & record scene visit for Achievements
    if (this.homeBtn) {
      const isHome = toSceneName === 'Home';
      this.homeBtn.classList.toggle('is-current-home', isHome);
      if (isHome) this.homeBtn.setAttribute('aria-current', 'page');
      else this.homeBtn.removeAttribute('aria-current');
    }
    achievements.recordSceneVisit(toSceneName);
  }

  onWindowResize() {
    const width = window.innerWidth;
    const height = window.innerHeight;

    this.renderer.setSize(width, height);
    this.composer.setSize(width, height);
    this.navDock.resize(width, height);

    if (this.activeScene && typeof this.activeScene.resize === 'function') {
      this.activeScene.resize(width, height);
    }

    this.spacetime.onSceneResized();
  }

  onClick(event) {
    // Ignore clicks on interactive HTML overlays (HUD buttons, nav links, inputs)
    if (event && event.target !== this.canvas) return;

    // Suppress click if pointer gesture was a camera Orbit / Pan / Fly drag
    if (this.spacetime.consumeDragClickSuppression()) return;

    audioEngine.unlock();

    // Persistent 3D Back / History / Forward dock has top click priority
    if (this.navDock.handleClick(this.mouse)) {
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

    if (event.key !== 'Escape') return;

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
      const navHovered = this.navDock.update(rawDeltaTime, this.mouse, !isTransitioning);

      if (this.activeScene.camera) {
        this.raycaster.setFromCamera(this.mouse, this.activeScene.camera);
      }

      // 1. Run active scene logic on virtual Spacetime clock (supports freeze, reverse & hyper-time)
      this.activeScene.update(
        simElapsedTime,
        simDeltaTime,
        this.renderer,
        navHovered ? null : this.raycaster,
        true
      );

      // Style any newly built dynamic meshes (e.g., hypergraph switches, DB uploads) with zero per-frame allocations
      if (this.aestheticEngine.currentId !== 'midnight' && this.activeScene.scene) {
        this.aestheticEngine.syncDynamicMeshes(this.activeScene.scene);
      }

      if (navHovered && !isTransitioning) {
        document.body.style.cursor = 'pointer';
      }

      // 2. Render active scene + persistent 3D Nav Dock exclusively through EffectComposer
      this.composer.render();
    }
  }
}
