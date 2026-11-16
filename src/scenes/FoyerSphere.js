import * as THREE from 'three';

export class FoyerSphere {
  constructor(width, height) {
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(75, width / height, 0.1, 100);
    this.camera.position.z = 5;

    // Distinct lighting
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.8);
    this.scene.add(ambientLight);

    const geometry = new THREE.SphereGeometry(2, 32, 32);
    // Wireframe makes it look highly structural and abstract
    const material = new THREE.MeshBasicMaterial({ 
      color: 0xaa4488, 
      wireframe: true 
    });
    
    this.sphere = new THREE.Mesh(geometry, material);
    this.scene.add(this.sphere);
  }

  resize(width, height) {
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  update(elapsedTime, deltaTime, renderer, raycaster) {
    // Complex abstract rotation pattern
    this.sphere.rotation.y = elapsedTime * 0.1;
    this.sphere.rotation.z = Math.sin(elapsedTime * 0.5) * 0.2;

    renderer.render(this.scene, this.camera);
  }
}