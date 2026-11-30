import * as THREE from 'three';
import gsap from 'gsap';
import { BackButton } from '../ui/BackButton.js';

export class ContactScene {
  constructor(width, height) {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x060913);

    this.defaultCameraZ = 5;
    this.camera = new THREE.PerspectiveCamera(75, width / height, 0.1, 100);
    this.camera.position.z = this.defaultCameraZ;

    // Multi-point studio lighting so the metallic Torus Knot reads cleanly against #060913
    const ambientLight = new THREE.AmbientLight(0x94a3b8, 0.6);
    this.scene.add(ambientLight);

    const hemiLight = new THREE.HemisphereLight(0x818cf8, 0x0b1224, 0.9);
    this.scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xe0e7ff, 2.8);
    keyLight.position.set(4, 5, 6);
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x6366f1, 2.4);
    rimLight.position.set(-5, -2, -4);
    this.scene.add(rimLight);

    const accentLight = new THREE.PointLight(0x38bdf8, 2.0, 22);
    accentLight.position.set(-3.5, 3, 4);
    this.scene.add(accentLight);

    // Sculpted indigo-cobalt Torus Knot with subtle wireframe sheen
    const geometry = new THREE.TorusKnotGeometry(1, 0.3, 150, 20);
    const material = new THREE.MeshPhysicalMaterial({
      color: 0x3b6ef5,
      emissive: 0x1e1b6e,
      emissiveIntensity: 0.65,
      metalness: 0.68,
      roughness: 0.22,
      clearcoat: 1.0,
      clearcoatRoughness: 0.14,
    });
    this.knot = new THREE.Mesh(geometry, material);

    const wireOverlay = new THREE.Mesh(
      geometry,
      new THREE.MeshBasicMaterial({
        color: 0x818cf8,
        wireframe: true,
        transparent: true,
        opacity: 0.14,
      })
    );
    wireOverlay.scale.setScalar(1.006);
    this.knot.add(wireOverlay);
    this.scene.add(this.knot);

    // Reusable 3D Back Button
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
    this.knot.rotation.x = elapsedTime * 0.15;
    this.knot.rotation.y = elapsedTime * 0.2;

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
