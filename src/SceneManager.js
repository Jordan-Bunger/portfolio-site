import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { visitorStream } from './services/visitorStream.js';

export class SceneManager {
  constructor(canvas) {
    this.canvas = canvas;
    
    this.renderer = new THREE.WebGLRenderer({ 
      canvas: this.canvas, 
      antialias: true,
      alpha: true 
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);

    // ... after setting up this.renderer ...
    this.composer = new EffectComposer(this.renderer);

    // We create a dummy RenderPass for now; we will update its scene/camera when scenes swap
    this.renderPass = new RenderPass(new THREE.Scene(), new THREE.PerspectiveCamera());
    this.composer.addPass(this.renderPass);

    // Add Unreal Bloom (Resolution, strength, radius, threshold)
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 1.5, 0.4, 0.85);
    this.composer.addPass(this.bloomPass);

    // Final color correction pass
    this.outputPass = new OutputPass();
    this.composer.addPass(this.outputPass);

    this.clock = new THREE.Clock();
    this.activeScene = null;

    // --- NEW: Raycasting & Mouse Setup ---
    this.raycaster = new THREE.Raycaster();
    this.mouse = new THREE.Vector2();
    window.addEventListener('mousemove', this.onMouseMove.bind(this));
    
    window.addEventListener('resize', this.onWindowResize.bind(this));

    window.addEventListener('click', this.onClick.bind(this));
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

    const resolvedTitle = title ?? toSceneName;
    const resolvedDesc =
      desc !== undefined
        ? desc
        : toSceneName === 'Home'
          ? 'Select a geometric primitive to traverse spaces.'
          : `Exploring the ${toSceneName} space.`;

    if (previousScene && typeof previousScene.onExit === 'function') {
      previousScene.onExit();
    }

    this.activeScene = sceneInstance;
    
    // Update the HTML UI Layer
    document.getElementById('ui-title').innerText = resolvedTitle;
    document.getElementById('ui-description').innerText = resolvedDesc;
    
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

    // If the active scene has an onClick method, call it and pass a navigation callback
    if (this.activeScene && typeof this.activeScene.onClick === 'function') {
      this.activeScene.onClick(this.raycaster, (newScene, title, desc) => {
        this.setScene(newScene, title, desc);
        this.onWindowResize(); // Force camera aspect update for the new scene
      });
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
      
      // 1. Run the active scene logic (and nested render targets)
      this.activeScene.update(elapsedTime, deltaTime, this.renderer, this.raycaster, true);
      
      // 2. Render active scene exclusively through EffectComposer (UnrealBloomPass + OutputPass)
      this.composer.render();
    }
  }
}