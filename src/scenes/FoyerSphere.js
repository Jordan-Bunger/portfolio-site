import * as THREE from 'three';
import gsap from 'gsap';
import { BackButton } from '../ui/BackButton.js';

export class FoyerSphere {
  constructor(width, height) {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x060913);

    this.defaultCameraZ = 5;
    this.camera = new THREE.PerspectiveCamera(75, width / height, 0.1, 100);
    this.camera.position.z = this.defaultCameraZ;

    const ambientLight = new THREE.AmbientLight(0xffffff, 0.8);
    this.scene.add(ambientLight);

    const geometry = new THREE.SphereGeometry(2, 32, 32);
    const material = new THREE.MeshBasicMaterial({ color: 0xcc5599, wireframe: true });
    this.sphere = new THREE.Mesh(geometry, material);
    this.scene.add(this.sphere);

    this.backButton = new BackButton(this.scene, {
      position: new THREE.Vector3(0, -2.85, 0),
      labelOffsetY: -0.52,
    });

    this.parentScene = null; // Set via main.js
    this._isTransitioning = false;
  }

  onEnter() {
    this._isTransitioning = false;
    gsap.killTweensOf(this.camera.position);
    this.camera.position.set(0, 0, this.defaultCameraZ);
    this.backButton.show(this.camera);
  }

  onExit() {
    this._isTransitioning = false;
    gsap.killTweensOf(this.camera.position);
    this.camera.position.set(0, 0, this.defaultCameraZ);
    this.backButton.hide();
  }

  resize(width, height) {
    this.camera.aspect = width / Math.max(height, 1);
    this.camera.updateProjectionMatrix();
    this.backButton.updateLabelPosition(this.camera);
  }

  returnHome(navigate) {
    if (this._isTransitioning || !this.parentScene) return;
    this._isTransitioning = true;
    this.backButton.hide();
    document.body.style.cursor = 'default';
    gsap.killTweensOf(this.camera.position);

    gsap.to(this.camera.position, {
      z: 10,
      duration: 0.75,
      ease: 'power2.inOut',
      onComplete: () => {
        navigate(this.parentScene);
        this.camera.position.z = this.defaultCameraZ;
        this._isTransitioning = false;
      },
    });
  }

  onClick(raycaster, navigate) {
    if (!raycaster || this._isTransitioning) return;
    if (this.backButton.isHit(raycaster)) {
      this.returnHome(navigate);
    }
  }

  update(elapsedTime, deltaTime, renderer, raycaster, isActive = true) {
    this.sphere.rotation.y = elapsedTime * 0.1;
    this.sphere.rotation.z = Math.sin(elapsedTime * 0.5) * 0.2;

    this.backButton.update(
      deltaTime,
      this.camera,
      raycaster,
      isActive,
      !this._isTransitioning
    );

    if (!isActive) {
      renderer.render(this.scene, this.camera);
    }
  }
}
