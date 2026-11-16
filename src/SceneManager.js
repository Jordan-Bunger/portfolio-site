import * as THREE from 'three';

export class SceneManager {
  constructor(canvas) {
    this.canvas = canvas;
    
    // Initialize the renderer with alpha for smooth blending and antialiasing for clean geometry edges
    this.renderer = new THREE.WebGLRenderer({ 
      canvas: this.canvas, 
      antialias: true,
      alpha: true 
    });
    
    // Cap pixel ratio at 2 to save performance on high-DPI mobile screens
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);

    this.clock = new THREE.Clock();
    this.activeScene = null;

    // Bind the resize context so 'this' remains the SceneManager
    window.addEventListener('resize', this.onWindowResize.bind(this));
  }

  // Swap the currently active scene
  setScene(sceneInstance) {
    this.activeScene = sceneInstance;
  }

  onWindowResize() {
    const width = window.innerWidth;
    const height = window.innerHeight;
    
    this.renderer.setSize(width, height);
    
    // Delegate camera resizing to the active scene
    if (this.activeScene && typeof this.activeScene.resize === 'function') {
      this.activeScene.resize(width, height);
    }
  }

  update() {
    // Keep the animation loop running
    requestAnimationFrame(this.update.bind(this));

    const elapsedTime = this.clock.getElapsedTime();
    const deltaTime = this.clock.getDelta();

    // The active scene handles its own logic, camera, and render calls
    if (this.activeScene) {
      this.activeScene.update(elapsedTime, deltaTime, this.renderer);
    }
  }
}