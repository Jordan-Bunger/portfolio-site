import * as THREE from 'three';

export class HomeCube {
  constructor(width, height, foyerScene) {
    this.foyerScene = foyerScene; // Save reference to the nested scene
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(75, width / height, 0.1, 100);
    this.camera.position.z = 5;

    const ambientLight = new THREE.AmbientLight(0xffffff, 0.5);
    this.scene.add(ambientLight);
    
    const pointLight = new THREE.PointLight(0xffffff, 1);
    pointLight.position.set(5, 5, 5);
    this.scene.add(pointLight);

    // --- NEW: Render Target for Nesting ---
    this.renderTarget = new THREE.WebGLRenderTarget(1024, 1024);

    const geometry = new THREE.BoxGeometry(2, 2, 2);
    const material = new THREE.MeshStandardMaterial({ 
      color: 0xffffff, // White so the texture colors aren't tinted
      map: this.renderTarget.texture, // Map the live foyer to the cube
      emissive: 0x000000, 
      roughness: 0.2,
      metalness: 0.8
    });
    
    this.cube = new THREE.Mesh(geometry, material);
    this.cube.userData.isInteractable = true;
    this.scene.add(this.cube);

    this.targetScale = 1;
    this.hovered = false;
    
    // --- NEW: Web Audio API Context ---
    this.audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }
  
  playHoverSound() {
    // Browsers block audio until user interaction. Resume context if suspended.
    if (this.audioCtx.state === 'suspended') this.audioCtx.resume();
    
    const oscillator = this.audioCtx.createOscillator();
    const gainNode = this.audioCtx.createGain();
    
    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(440, this.audioCtx.currentTime); // A4 note
    oscillator.frequency.exponentialRampToValueAtTime(880, this.audioCtx.currentTime + 0.1); // Slide up an octave
    
    gainNode.gain.setValueAtTime(0.1, this.audioCtx.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(0.001, this.audioCtx.currentTime + 0.1); // Fade out
    
    oscillator.connect(gainNode);
    gainNode.connect(this.audioCtx.destination);
    
    oscillator.start();
    oscillator.stop(this.audioCtx.currentTime + 0.1);
  }

  resize(width, height) {
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  // --- NEW: Trigger Scene Transition ---
  onClick(raycaster, navigate) {
    if (!raycaster) return;
    const intersects = raycaster.intersectObject(this.cube);
    if (intersects.length > 0) {
      document.body.style.cursor = 'default'; // Reset cursor
      navigate(this.foyerScene); // Swap the active scene in SceneManager
    }
  }

  update(elapsedTime, deltaTime, renderer, raycaster) {
    // --- NEW: Off-Screen Rendering ---
    // 1. Redirect rendering to our texture memory buffer
    renderer.setRenderTarget(this.renderTarget);
    renderer.clear();
    
    // 2. Update and render the Foyer Sphere into the texture
    // (Pass null for raycaster so we don't trigger hover events inside the texture)
    this.foyerScene.update(elapsedTime, deltaTime, renderer, null);
    
    // 3. Restore rendering to the main canvas
    renderer.setRenderTarget(null);

    // Standard cube animation
    this.cube.rotation.x = elapsedTime * 0.2;
    this.cube.rotation.y = elapsedTime * 0.3;

    if (raycaster) {
      const intersects = raycaster.intersectObject(this.cube);
      
      if (intersects.length > 0) {
        if (!this.hovered) {
          this.hovered = true;
          this.targetScale = 1.2;
          this.cube.material.emissive.setHex(0x225544);
          document.body.style.cursor = 'pointer';
          this.playHoverSound(); // Trigger Audio
        }
      } else {
        if (this.hovered) {
          this.hovered = false;
          this.targetScale = 1.0;
          this.cube.material.emissive.setHex(0x000000);
          document.body.style.cursor = 'default';
        }
      }
    }

    const scaleVec = new THREE.Vector3(this.targetScale, this.targetScale, this.targetScale);
    this.cube.scale.lerp(scaleVec, 0.1);

    renderer.render(this.scene, this.camera);
  }
}