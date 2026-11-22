import * as THREE from 'three';
import gsap from 'gsap'; // --- NEW ---

export class HomeCube {
  // ADD contactScene to the arguments list right here:
  constructor(width, height, foyerScene, contactScene) {
    // 1. Store the incoming scenes
    this.foyerScene = foyerScene;
    this.contactScene = contactScene;

    // 2. CRITICAL RESTORE: Initialize the scene and camera
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(75, width / height, 0.1, 100);
    this.camera.position.z = 5;

    // 3. Lighting
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.5);
    this.scene.add(ambientLight); // This is line 17 where it was crashing!
    
    const pointLight = new THREE.PointLight(0xffffff, 1);
    pointLight.position.set(5, 5, 5);
    this.scene.add(pointLight);

    // 4. About Scene Portal (Cube)
    this.foyerRenderTarget = new THREE.WebGLRenderTarget(1024, 1024);
    const cubeGeo = new THREE.BoxGeometry(2, 2, 2);
    const cubeMat = new THREE.MeshStandardMaterial({ map: this.foyerRenderTarget.texture });
    this.cube = new THREE.Mesh(cubeGeo, cubeMat);
    this.cube.position.x = -1.5; 
    this.cube.userData = { isInteractable: true, targetScene: this.foyerScene, name: "About" };
    this.scene.add(this.cube);

    // 5. Contact Scene Portal (Icosahedron)
    this.contactRenderTarget = new THREE.WebGLRenderTarget(1024, 1024);
    const icosaGeo = new THREE.IcosahedronGeometry(1.2, 0);
    const icosaMat = new THREE.MeshStandardMaterial({ map: this.contactRenderTarget.texture });
    this.icosa = new THREE.Mesh(icosaGeo, icosaMat);
    this.icosa.position.x = 1.5; 
    this.icosa.userData = { isInteractable: true, targetScene: this.contactScene, name: "Contact" };
    this.scene.add(this.icosa);
    
    this.interactables = [this.cube, this.icosa];
    this.audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }
  
  playHoverSound() {
    if (this.audioCtx.state === 'suspended') this.audioCtx.resume();
    
    const oscillator = this.audioCtx.createOscillator();
    const gainNode = this.audioCtx.createGain();
    
    // Changed to a low, gritty sawtooth wave
    oscillator.type = 'sawtooth';
    oscillator.frequency.setValueAtTime(55, this.audioCtx.currentTime); // Very low pitch
    oscillator.frequency.linearRampToValueAtTime(60, this.audioCtx.currentTime + 0.3); // Slight pitch bend up
    
    gainNode.gain.setValueAtTime(0.01, this.audioCtx.currentTime);
    gainNode.gain.linearRampToValueAtTime(0.08, this.audioCtx.currentTime + 0.1); // Swell up
    gainNode.gain.exponentialRampToValueAtTime(0.001, this.audioCtx.currentTime + 0.4); // Fade out
    
    oscillator.connect(gainNode);
    gainNode.connect(this.audioCtx.destination);
    
    oscillator.start();
    oscillator.stop(this.audioCtx.currentTime + 0.5);
  }

  resize(width, height) {
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  onClick(raycaster, navigate) {
    if (!raycaster) return;
    const intersects = raycaster.intersectObjects(this.interactables);
    
    if (intersects.length > 0) {
      const clickedObj = intersects[0].object;
      document.body.style.cursor = 'default';
      
      // Disable clicks during animation
      this.interactables.forEach(obj => obj.userData.isInteractable = false); 

      gsap.to(this.camera.position, {
        z: 1.5,
        duration: 0.8,
        ease: "power2.inOut",
        onComplete: () => {
          // Route dynamically based on which object was clicked
          const targetName = clickedObj.userData.name;
          navigate(clickedObj.userData.targetScene, targetName, `Exploring the ${targetName} space.`);
          
          this.camera.position.z = 5;
          this.interactables.forEach(obj => obj.userData.isInteractable = true);
        }
      });
    }
  }

  update(elapsedTime, deltaTime, renderer, raycaster, isActive) {
    if (isActive) {
      // 1. Render Foyer to its texture
      renderer.setRenderTarget(this.foyerRenderTarget);
      renderer.clear();
      this.foyerScene.update(elapsedTime, deltaTime, renderer, null, false);
      
      // 2. Render Contact to its texture
      renderer.setRenderTarget(this.contactRenderTarget);
      renderer.clear();
      this.contactScene.update(elapsedTime, deltaTime, renderer, null, false);
      
      // 3. Restore main output
      renderer.setRenderTarget(null);
    }

    // Continuous Idle Rotation
    this.cube.rotation.x = elapsedTime * 0.2;
    this.cube.rotation.y = elapsedTime * 0.3;
    this.icosa.rotation.x = elapsedTime * -0.15;
    this.icosa.rotation.y = elapsedTime * -0.25;

    let isAnythingHovered = false;

    // 4. Raycast against the array of objects
    if (raycaster) {
      const intersects = raycaster.intersectObjects(this.interactables);
      
      if (intersects.length > 0) {
        const hoveredObj = intersects[0].object;
        isAnythingHovered = true;
        
        this.interactables.forEach(obj => {
          if (obj === hoveredObj) {
            if (!obj.userData.isHovered) {
              obj.userData.isHovered = true;
              obj.userData.targetScale = 1.2;
              obj.material.emissive.setHex(0x225544);
              this.playHoverSound();
            }
          } else {
            // Reset objects that were just un-hovered
            if (obj.userData.isHovered) {
              obj.userData.isHovered = false;
              obj.userData.targetScale = 1.0;
              obj.material.emissive.setHex(0x000000);
            }
          }
        });
      }
    }

    // If mouse moved off all interactables, reset them
    if (!isAnythingHovered) {
      this.interactables.forEach(obj => {
        if (obj.userData.isHovered) {
          obj.userData.isHovered = false;
          obj.userData.targetScale = 1.0;
          obj.material.emissive.setHex(0x000000);
        }
      });
    }

    // Manage cursor state
    document.body.style.cursor = isAnythingHovered ? 'pointer' : 'default';

    // 5. Smoothly scale all objects toward their target size
    this.interactables.forEach(obj => {
      const s = obj.userData.targetScale || 1.0;
      obj.scale.lerp(new THREE.Vector3(s, s, s), 0.1);
    });
  }
}