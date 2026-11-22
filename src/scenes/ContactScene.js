import * as THREE from 'three';
import gsap from 'gsap';

export class ContactScene {
  constructor(width, height) {
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(75, width / height, 0.1, 100);
    this.camera.position.z = 5;

    const ambientLight = new THREE.AmbientLight(0xffffff, 1);
    this.scene.add(ambientLight);

    // Complex mathematical knot
    const geometry = new THREE.TorusKnotGeometry(1, 0.3, 150, 20);
    const material = new THREE.MeshPhysicalMaterial({ 
      color: 0x2266cc, 
      metalness: 0.9, 
      roughness: 0.1,
      clearcoat: 1.0,
      clearcoatRoughness: 0.1
    });
    this.knot = new THREE.Mesh(geometry, material);
    this.scene.add(this.knot);

    // 3D Back Button
    const btnGeo = new THREE.OctahedronGeometry(0.3);
    const btnMat = new THREE.MeshBasicMaterial({ color: 0xff4444 });
    this.backButton = new THREE.Mesh(btnGeo, btnMat);
    this.backButton.position.set(0, -3, 0);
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
      gsap.to(this.camera.position, {
        z: 10, duration: 0.8, ease: "power2.inOut",
        onComplete: () => {
          navigate(this.parentScene, "Home", "Select a geometric primitive to traverse spaces.");
          this.camera.position.z = 5; 
        }
      });
    }
  }

  update(elapsedTime, deltaTime, renderer, raycaster) {
    this.knot.rotation.x = elapsedTime * 0.15;
    this.knot.rotation.y = elapsedTime * 0.2;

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
    
    this.backButton.scale.lerp(new THREE.Vector3(this.targetScale, this.targetScale, this.targetScale), 0.1);

    renderer.render(this.scene, this.camera);
  }
}