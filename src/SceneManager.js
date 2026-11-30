import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { visitorStream } from './services/visitorStream.js';
import { audioEngine } from './services/audioEngine.js';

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
};

export class SceneManager {
  constructor(canvas) {
    this.canvas = canvas;

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      alpha: true,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);

    this.composer = new EffectComposer(this.renderer);

    // Dummy RenderPass; updated whenever scenes swap
    this.renderPass = new RenderPass(new THREE.Scene(), new THREE.PerspectiveCamera());
    this.composer.addPass(this.renderPass);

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

    this.clock = new THREE.Clock();
    this.activeScene = null;

    // Cache global HUD chrome nodes
    this.eyebrowEl = document.getElementById('ui-eyebrow');
    this.titleEl = document.getElementById('ui-title');
    this.subtitleEl = document.getElementById('ui-subtitle');
    this.footerEl = document.getElementById('ui-footer');
    this.descriptionEl = document.getElementById('ui-description');

    this._initAudioToggle();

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

  _navigateTo(newScene, title, desc) {
    this.setScene(newScene, title, desc);
    this.onWindowResize();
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
    // Normalize mouse coordinates to -1 to +1 for Three.js
    this.mouse.x = (event.clientX / window.innerWidth) * 2 - 1;
    this.mouse.y = -(event.clientY / window.innerHeight) * 2 + 1;
  }

  setScene(sceneInstance, title, desc) {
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

    if (sceneInstance && typeof sceneInstance.onEnter === 'function') {
      sceneInstance.onEnter();
    }

    // Emit local user navigation into the clickstream after onEnter() so
    // VisitorsScene immediately renders the user's gold pulse on arrival
    visitorStream.recordLocalEvent(fromSceneName, toSceneName);
  }

  onWindowResize() {
    const width = window.innerWidth;
    const height = window.innerHeight;

    this.renderer.setSize(width, height);
    this.composer.setSize(width, height);

    if (this.activeScene && typeof this.activeScene.resize === 'function') {
      this.activeScene.resize(width, height);
    }
  }

  onClick(event) {
    // Ignore clicks on interactive HTML overlays (HUD buttons, nav links, modals)
    if (event && event.target !== this.canvas) return;

    if (this.activeScene && typeof this.activeScene.onClick === 'function') {
      this.activeScene.onClick(this.raycaster, (newScene, title, desc) => {
        this._navigateTo(newScene, title, desc);
      });
    }
  }

  onKeyDown(event) {
    if (event.key !== 'Escape' || !this.activeScene) return;

    // Let active scene close any open modal/overlay first
    if (typeof this.activeScene.handleEscape === 'function' && this.activeScene.handleEscape()) {
      return;
    }

    // Otherwise navigate back to parent scene (Home) from any sub-scene
    if (this.activeScene.parentScene) {
      if (typeof this.activeScene.returnHome === 'function') {
        this.activeScene.returnHome((newScene, title, desc) => {
          this._navigateTo(newScene, title, desc);
        });
      } else {
        this._navigateTo(this.activeScene.parentScene);
      }
    }
  }

  update() {
    requestAnimationFrame(this.update.bind(this));

    const deltaTime = Math.min(this.clock.getDelta(), 0.1);
    const elapsedTime = this.clock.elapsedTime;

    if (this.activeScene) {
      if (this.activeScene.camera) {
        this.raycaster.setFromCamera(this.mouse, this.activeScene.camera);
      }

      // 1. Run active scene logic (and nested render targets)
      this.activeScene.update(elapsedTime, deltaTime, this.renderer, this.raycaster, true);

      // 2. Render active scene exclusively through EffectComposer (UnrealBloomPass + OutputPass)
      this.composer.render();
    }
  }
}
