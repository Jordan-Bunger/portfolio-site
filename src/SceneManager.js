import * as THREE from 'three';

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

  setScene(sceneInstance) {
    this.activeScene = sceneInstance;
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
      // --- NEW: Update Raycaster before passing it to the scene ---
      if (this.activeScene.camera) {
        this.raycaster.setFromCamera(this.mouse, this.activeScene.camera);
      }
      
      // Pass the raycaster down so the scene can detect intersections
      this.activeScene.update(elapsedTime, deltaTime, this.renderer, this.raycaster);
    }
  }
}