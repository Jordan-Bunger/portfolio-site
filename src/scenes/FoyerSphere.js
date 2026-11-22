import * as THREE from 'three';
import gsap from 'gsap';

export class FoyerSphere {
  constructor(width, height) {
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(75, width / height, 0.1, 100);
    this.camera.position.z = 5;

    const ambientLight = new THREE.AmbientLight(0xffffff, 0.8);
    this.scene.add(ambientLight);

    const geometry = new THREE.SphereGeometry(2, 32, 32);
    const material = new THREE.MeshBasicMaterial({ color: 0xaa4488, wireframe: true });
    this.sphere = new THREE.Mesh(geometry, material);
    this.scene.add(this.sphere);

    // --- NEW: 3D Back Button ---
    const btnGeo = new THREE.OctahedronGeometry(0.3);
    const btnMat = new THREE.MeshBasicMaterial({ color: 0xff4444 });
    this.backButton = new THREE.Mesh(btnGeo, btnMat);
    this.backButton.position.set(0, -3, 0); // Position below the main sphere
    this.backButton.userData.isInteractable = true;
    this.scene.add(this.backButton);

    this.hovered = false;
    this.targetScale = 1;
    this.parentScene = null; // Set via main.js
  }

  resize(width, height) {
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  onClick(raycaster, navigate) {
    if (!raycaster) return;
    const intersects = raycaster.intersectObject(this.backButton);
    
    if (intersects.length > 0 && this.parentScene) {
      document.body.style.cursor = 'default';
      
      // Animate flying backward out of the space
      gsap.to(this.camera.position, {
        z: 10,
        duration: 0.8,
        ease: "power2.inOut",
        onComplete: () => {
          navigate(this.parentScene);
          this.camera.position.z = 5; // Reset camera
        }
      });
    }
  }

  update(elapsedTime, deltaTime, renderer, raycaster) {
    this.sphere.rotation.y = elapsedTime * 0.1;
    this.sphere.rotation.z = Math.sin(elapsedTime * 0.5) * 0.2;

    // --- NEW: Back Button Hover Logic ---
    if (raycaster) {
      const intersects = raycaster.intersectObject(this.backButton);
      if (intersects.length > 0) {
        if (!this.hovered) {
          this.hovered = true;
          this.targetScale = 1.5;
          document.body.style.cursor = 'pointer';
        }
      } else {
        if (this.hovered) {
          this.hovered = false;
          this.targetScale = 1.0;
          document.body.style.cursor = 'default';
        }
      }
    }
    
    // Smooth scale the back button
    const scaleVec = new THREE.Vector3(this.targetScale, this.targetScale, this.targetScale);
    this.backButton.scale.lerp(scaleVec, 0.1);

    renderer.render(this.scene, this.camera);
  }
}