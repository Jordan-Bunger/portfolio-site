import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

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

  setScene(sceneInstance, title = "Home", desc = "") {
    this.activeScene = sceneInstance;
    
    // Update the HTML UI Layer
    document.getElementById('ui-title').innerText = title;
    document.getElementById('ui-description').innerText = desc;
    
    // --- CRITICAL FIX: Route the scene to the composer ---
    if (this.renderPass) {
      this.renderPass.scene = sceneInstance.scene;
      this.renderPass.camera = sceneInstance.camera;
    }
  }

  onWindowResize() {
    const width = window.innerWidth;
    const height = window.innerHeight;
    
    this.renderer.setSize(width, height);
    
    if (this.activeScene && typeof this.activeScene.resize === 'function') {
      this.activeScene.resize(width, height);
    }
  }

  onClick() {
    // If the active scene has an onClick method, call it and pass a navigation callback
    if (this.activeScene && typeof this.activeScene.onClick === 'function') {
      this.activeScene.onClick(this.raycaster, (newScene) => {
        this.setScene(newScene);
        this.onWindowResize(); // Force camera aspect update for the new scene
      });
    }
  }

  update() {
    requestAnimationFrame(this.update.bind(this));

    const elapsedTime = this.clock.getElapsedTime();
    const deltaTime = this.clock.getDelta();

    if (this.activeScene) {
      if (this.activeScene.camera) {
        this.raycaster.setFromCamera(this.mouse, this.activeScene.camera);
      }
      
      // 1. Run the active scene logic (and nested render targets)
      this.activeScene.update(elapsedTime, deltaTime, this.renderer, this.raycaster, true);
      
      // 2. RESTORE COMPOSER: Delete the standard renderer line and use the composer
      // DELETE THIS: this.renderer.render(this.activeScene.scene, this.activeScene.camera);
      this.composer.render(); // <-- ADD THIS
    }
  }
}