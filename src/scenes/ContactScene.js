import * as THREE from 'three';
import gsap from 'gsap';
import { BackButton } from '../ui/BackButton.js';
import { ContactHUD } from '../ui/ContactHUD.js';
import { audioEngine, NOTE_FREQUENCIES } from '../services/audioEngine.js';
import { a11yService } from '../services/a11yService.js';
import { buildContactParabolicBeacon } from './components/contactBeaconBuilder.js';

const RING_INDIGO_COLOR = new THREE.Color(0.75, 0.85, 2.35);
const RING_CYAN_COLOR = new THREE.Color(0.32, 1.75, 2.25);

export class ContactScene {
  constructor(width, height) {
    this.sceneName = 'Contact';
    this.parentScene = null; // Set via main.js

    this.viewportWidth = Math.max(width || window.innerWidth, 1);
    this.viewportHeight = Math.max(height || window.innerHeight, 1);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x060913);

    this.defaultCameraZ = 5.2;
    this.previewCameraZ = 3.4;
    this.camera = new THREE.PerspectiveCamera(75, 1, 0.1, 100);
    this.camera.position.set(0, 0, this.previewCameraZ);

    this._disposables = [];

    // Multi-point studio lighting sculpted for the parabolic dish & gimbal rings
    const ambientLight = new THREE.AmbientLight(0x94a3b8, 0.7);
    this.scene.add(ambientLight);

    const hemiLight = new THREE.HemisphereLight(0x818cf8, 0x0b1224, 1.08);
    this.scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xc7d2fe, 1.85);
    keyLight.position.set(4, 5, 6);
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x818cf8, 2.25);
    rimLight.position.set(-5.5, 1.5, -4.5);
    this.scene.add(rimLight);

    const lowerRimLight = new THREE.DirectionalLight(0x6366f1, 1.5);
    lowerRimLight.position.set(3.5, -4, -3.5);
    this.scene.add(lowerRimLight);

    const accentLight = new THREE.PointLight(0x38bdf8, 1.55, 24);
    accentLight.position.set(-3.5, 3.2, 4.2);
    this.scene.add(accentLight);

    // Subtle deep-space starfield backdrop
    this._buildAmbientStars();

    // Hierarchy: knotRig handles responsive framing; knotGroup handles interactive parallax & scale
    this.knotRig = new THREE.Group();
    this.scene.add(this.knotRig);

    this.knotGroup = new THREE.Group();
    this.knotRig.add(this.knotGroup);

    // Articulated 3D Parabolic Satellite Dish + Emitter Mast + Orbital Azimuth Rings (P10.2)
    this.beacon = buildContactParabolicBeacon({
      variant: 'hero',
      scale: 0.96,
      primaryHex: 0x4f6af6,
      accentHex: 0x38bdf8,
      emissiveHex: 0x242080,
    });
    this.knotGroup.add(this.beacon.group);

    // Directional RF shockwave group mounted inside the dish gimbal so waves travel straight along the beam
    this.shockwaveGroup = new THREE.Group();
    this.beacon.dishGimbal.add(this.shockwaveGroup);

    // Forgiving invisible hit sphere for smooth hover & click-to-transmit feedback
    const hitGeo = this._trackDisposable(new THREE.SphereGeometry(1.62, 16, 16));
    const hitMat = this._trackDisposable(
      new THREE.MeshBasicMaterial({
        transparent: true,
        opacity: 0,
        depthWrite: false,
      })
    );
    this.knotHitTarget = new THREE.Mesh(hitGeo, hitMat);
    this.knotHitTarget.userData.isInteractable = true;
    this.knotGroup.add(this.knotHitTarget);

    // Shared sleek geometry for expanding directional RF radio-wave shockwaves
    this._shockwaveGeo = this._trackDisposable(new THREE.RingGeometry(0.955, 1.0, 72));
    this._shockwaveInnerGeo = this._trackDisposable(new THREE.RingGeometry(0.89, 0.92, 72));
    this._activeShockwaves = [];

    // Reusable 3D Back Button
    this.backButton = new BackButton(this.scene, {
      position: new THREE.Vector3(0, -2.85, 0),
      labelOffsetY: -0.52,
    });
    this.backButton.group.visible = false;

    // Direct Signal HTML HUD (mounted only while Contact is active)
    this.hud = new ContactHUD({
      onCopyEmail: () => {
        this.triggerSignalPulse({ intensity: 1.0 });
        audioEngine.playConfirmChime();
      },
      onSendEmail: () => {
        this.triggerSignalPulse({ intensity: 0.72 });
        audioEngine.playNote(NOTE_FREQUENCIES.CONTACT);
      },
    });

    // Interaction & gimbal state
    this.isSceneActive = false;
    this._isTransitioning = false;
    this.isKnotHovered = false;
    this._hoverBlend = 0;

    this._pulseEnergy = 0;
    this._gimbalCurrent = { x: -0.2, y: 0.3 };

    this._pointerNdc = { x: 0, y: 0 };
    this._parallaxCurrent = { x: 0, y: 0 };
    this._onPointerMove = this._handlePointerMove.bind(this);
  }

  _trackDisposable(resource) {
    if (resource && typeof resource.dispose === 'function') {
      this._disposables.push(resource);
    }
    return resource;
  }

  _buildAmbientStars() {
    const count = 95;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      positions[i * 3] = (Math.random() - 0.5) * 18;
      positions[i * 3 + 1] = (Math.random() - 0.5) * 14;
      positions[i * 3 + 2] = -2.8 - Math.random() * 8.5;
    }

    const starGeo = this._trackDisposable(new THREE.BufferGeometry());
    starGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    const starMat = this._trackDisposable(
      new THREE.PointsMaterial({
        color: 0x6366f1,
        size: 0.04,
        transparent: true,
        opacity: 0.48,
        depthWrite: false,
      })
    );

    this.stars = new THREE.Points(starGeo, starMat);
    this.scene.add(this.stars);
  }

  _handlePointerMove(event) {
    if (!this.isSceneActive) return;
    const w = Math.max(window.innerWidth, 1);
    const h = Math.max(window.innerHeight, 1);
    this._pointerNdc.x = (event.clientX / w) * 2 - 1;
    this._pointerNdc.y = -(event.clientY / h) * 2 + 1;
  }

  _spawnShockwaveRing({
    color,
    geometry,
    duration,
    maxScale,
    startScale,
    peakOpacity,
    travelDist = 2.6,
  }) {
    const material = new THREE.MeshBasicMaterial({
      color: color.clone(),
      side: THREE.DoubleSide,
      transparent: true,
      opacity: peakOpacity,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });

    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(0, 0, this.beacon.feedTipZ);
    mesh.scale.setScalar(startScale);
    this.shockwaveGroup.add(mesh);

    this._activeShockwaves.push({
      mesh,
      material,
      elapsed: 0,
      duration,
      startScale,
      maxScale,
      startZ: this.beacon.feedTipZ,
      travelDist,
      peakOpacity,
    });
  }

  _clearShockwaves() {
    while (this._activeShockwaves.length > 0) {
      const wave = this._activeShockwaves.pop();
      this.shockwaveGroup.remove(wave.mesh);
      wave.material.dispose();
    }
  }

  /**
   * Fires a directional RF transmission burst from the parabolic dish feed horn:
   * illuminates the transmission beam cone and emits concentric expanding radio shockwaves.
   */
  triggerSignalPulse({ intensity = 1.0 } = {}) {
    const strength = THREE.MathUtils.clamp(Number(intensity) || 1.0, 0.35, 1.25);
    this._pulseEnergy = Math.min(1.3, Math.max(this._pulseEnergy, strength));

    // Primary luminous indigo-violet directional RF wavefront
    this._spawnShockwaveRing({
      color: RING_INDIGO_COLOR,
      geometry: this._shockwaveGeo,
      duration: 0.95,
      startScale: 0.42,
      maxScale: 2.35 + 0.5 * strength,
      travelDist: 2.5 + 0.55 * strength,
      peakOpacity: 0.72 * Math.min(1, strength + 0.12),
    });

    // Crisp secondary cyan inner echo wavefront on strong pulses (e.g., Copy Email)
    if (strength >= 0.7) {
      this._spawnShockwaveRing({
        color: RING_CYAN_COLOR,
        geometry: this._shockwaveInnerGeo,
        duration: 0.74,
        startScale: 0.28,
        maxScale: 1.85 + 0.38 * strength,
        travelDist: 1.9 + 0.4 * strength,
        peakOpacity: 0.54,
      });
    }
  }

  updateResponsiveFraming(animate = false) {
    if (!this.isSceneActive || this._isTransitioning) return;

    const width = Math.max(this.viewportWidth || window.innerWidth, 1);
    const height = Math.max(this.viewportHeight || window.innerHeight, 1);
    const aspect = Math.max(width / height, 0.35);
    const tanHalfFov = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const isMobile = this.hud.isMobileLayout(width);

    let targetX = 0;
    let targetY = 0.16;
    let targetZ = this.defaultCameraZ;
    let backButtonY = -2.85;

    if (isMobile) {
      const requiredZWidth = 2.25 / (0.88 * aspect * tanHalfFov);
      targetZ = THREE.MathUtils.clamp(Math.max(5.8, requiredZWidth), 5.8, 9.4);
      const visibleHalfHeight = targetZ * tanHalfFov;
      targetX = 0;
      targetY = visibleHalfHeight * 0.36;
      backButtonY = -visibleHalfHeight * 0.76;
    } else {
      const reservedRightPx = this.hud.getReservedRightWidth(width);
      const effectiveReservedPx =
        reservedRightPx > 0 ? Math.min(reservedRightPx, width * 0.44) : 0;
      const freeFraction = Math.max((width - effectiveReservedPx) / width, 0.52);

      const requiredZWidth = 2.15 / (0.85 * freeFraction * aspect * tanHalfFov);
      const requiredZHeight = 2.95 / tanHalfFov;
      targetZ = THREE.MathUtils.clamp(
        Math.max(this.defaultCameraZ, requiredZWidth, requiredZHeight),
        this.defaultCameraZ,
        8.0
      );

      const worldHalfWidth = targetZ * tanHalfFov * aspect;
      const rawShiftX =
        effectiveReservedPx > 0 ? -(effectiveReservedPx / width) * worldHalfWidth : 0;
      const maxLeftShift = Math.max(0, worldHalfWidth - 2.35);
      targetX = Math.max(rawShiftX, -maxLeftShift);
      targetY = 0.14;

      const visibleHalfHeight = targetZ * tanHalfFov;
      backButtonY = -Math.min(visibleHalfHeight * 0.74, 2.95);
    }

    gsap.killTweensOf(this.knotRig.position);
    gsap.killTweensOf(this.camera.position);
    gsap.killTweensOf(this.backButton.group.position);

    if (animate) {
      gsap.to(this.knotRig.position, {
        x: targetX,
        y: targetY,
        duration: 0.5,
        ease: 'power2.out',
      });
      gsap.to(this.camera.position, {
        z: targetZ,
        duration: 0.5,
        ease: 'power2.out',
      });
      gsap.to(this.backButton.group.position, {
        y: backButtonY,
        duration: 0.45,
        ease: 'power2.out',
      });
    } else {
      this.knotRig.position.set(targetX, targetY, 0);
      this.camera.position.set(0, 0, targetZ);
      this.backButton.group.position.y = backButtonY;
    }
  }

  onEnter() {
    this.isSceneActive = true;
    this._isTransitioning = false;
    this.isKnotHovered = false;
    this._hoverBlend = 0;
    this._pointerNdc.x = 0;
    this._pointerNdc.y = 0;

    gsap.killTweensOf(this.camera.position);
    gsap.killTweensOf(this.knotRig.position);
    gsap.killTweensOf(this.backButton.group.position);

    this.viewportWidth = window.innerWidth;
    this.viewportHeight = window.innerHeight;
    this.camera.aspect = this.viewportWidth / Math.max(this.viewportHeight, 1);
    this.camera.updateProjectionMatrix();
    this.backButton.group.visible = false;

    this.hud.mount();
    window.addEventListener('pointermove', this._onPointerMove, { passive: true });

    this.updateResponsiveFraming(false);
  }

  onExit() {
    this.isSceneActive = false;
    this._isTransitioning = false;
    this.isKnotHovered = false;
    this._hoverBlend = 0;
    this._pulseEnergy = 0;
    this._pointerNdc.x = 0;
    this._pointerNdc.y = 0;
    this._parallaxCurrent.x = 0;
    this._parallaxCurrent.y = 0;

    window.removeEventListener('pointermove', this._onPointerMove);
    gsap.killTweensOf(this.camera.position);
    gsap.killTweensOf(this.knotRig.position);
    gsap.killTweensOf(this.backButton.group.position);

    this._clearShockwaves();
    this.hud.unmount();
    this.backButton.hide();

    this.knotRig.position.set(0, 0, 0);
    this.knotGroup.rotation.set(0, 0, 0);
    this.knotGroup.scale.setScalar(1);
    this.camera.aspect = 1;
    this.camera.updateProjectionMatrix();
    this.camera.position.set(0, 0, this.previewCameraZ);
    this.backButton.group.visible = false;
    document.body.style.cursor = 'default';
  }

  resize(width, height) {
    this.viewportWidth = Math.max(width, 1);
    this.viewportHeight = Math.max(height, 1);
    this.camera.aspect = this.viewportWidth / this.viewportHeight;
    this.camera.updateProjectionMatrix();

    if (this.isSceneActive) {
      this.updateResponsiveFraming(false);
      this.backButton.updateLabelPosition(this.camera);
    }
  }

  returnHome(navigate) {
    if (this._isTransitioning || !this.parentScene) return;
    this._isTransitioning = true;
    this.hud.setExiting(true);
    this.backButton.hide();
    document.body.style.cursor = 'default';
    gsap.killTweensOf(this.camera.position);

    if (a11yService.isReducedMotion()) {
      navigate(this.parentScene);
      this._isTransitioning = false;
      return;
    }

    gsap.to(this.camera.position, {
      z: 10,
      duration: 0.75,
      ease: 'power2.inOut',
      onComplete: () => {
        navigate(this.parentScene);
        this._isTransitioning = false;
      },
    });
  }

  onClick(raycaster, navigate) {
    if (!raycaster || this._isTransitioning) return;

    if (this.backButton.isHit(raycaster)) {
      this.returnHome(navigate);
      return;
    }

    const hits = raycaster.intersectObject(this.knotHitTarget, false);
    if (hits.length > 0) {
      this.triggerSignalPulse({ intensity: 0.9 });
      audioEngine.playNote(NOTE_FREQUENCIES.CONTACT);
    }
  }

  _updateShockwaves(dt) {
    for (let i = this._activeShockwaves.length - 1; i >= 0; i -= 1) {
      const wave = this._activeShockwaves[i];
      wave.elapsed += dt;
      const t = Math.min(1, wave.elapsed / wave.duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const scale = wave.startScale + (wave.maxScale - wave.startScale) * eased;

      wave.mesh.scale.setScalar(scale);
      wave.mesh.position.z = wave.startZ + wave.travelDist * eased;
      wave.material.opacity = wave.peakOpacity * Math.pow(1 - t, 1.4);

      if (t >= 1) {
        this._activeShockwaves.splice(i, 1);
        this.shockwaveGroup.remove(wave.mesh);
        wave.material.dispose();
      }
    }
  }

  update(elapsedTime, deltaTime, renderer, raycaster, isActive = true) {
    const dt = Number.isFinite(deltaTime) ? THREE.MathUtils.clamp(deltaTime, -0.1, 0.1) : 0.016;
    const uiDt = Math.max(Math.abs(dt), 0.016);
    const reducedMotion = a11yService.isReducedMotion();

    if (this.stars) {
      this.stars.rotation.y = reducedMotion ? 0 : elapsedTime * 0.014;
    }

    this.backButton.update(
      dt,
      this.camera,
      raycaster,
      isActive,
      !this._isTransitioning
    );

    let nextKnotHover = false;
    if (isActive && !this._isTransitioning && !this.backButton.hovered && raycaster) {
      nextKnotHover = raycaster.intersectObject(this.knotHitTarget, false).length > 0;
    }
    this.isKnotHovered = nextKnotHover;

    if (isActive && !this._isTransitioning) {
      document.body.style.cursor =
        this.backButton.hovered || this.isKnotHovered ? 'pointer' : 'default';
    }

    const blendStep = Math.min(1, uiDt * 8.5);
    this._hoverBlend += ((this.isKnotHovered ? 1 : 0) - this._hoverBlend) * blendStep;
    this._pulseEnergy = Math.max(0, this._pulseEnergy - Math.abs(dt) * 1.25);

    // Articulated parabolic dish gently tracks cursor azimuth & elevation
    const idleSweepY = reducedMotion ? 0.28 : 0.24 + Math.sin(elapsedTime * 0.42) * 0.22;
    const idleSweepX = reducedMotion ? -0.18 : -0.18 + Math.cos(elapsedTime * 0.31) * 0.1;
    const targetGimbalY = isActive && !reducedMotion
      ? THREE.MathUtils.clamp(this._pointerNdc.x * 0.58 + 0.18, -0.62, 0.78)
      : idleSweepY;
    const targetGimbalX = isActive && !reducedMotion
      ? THREE.MathUtils.clamp(-this._pointerNdc.y * 0.44 - 0.12, -0.58, 0.42)
      : idleSweepX;

    const gimbalStep = Math.min(1, uiDt * 4.8);
    this._gimbalCurrent.x += (targetGimbalX - this._gimbalCurrent.x) * gimbalStep;
    this._gimbalCurrent.y += (targetGimbalY - this._gimbalCurrent.y) * gimbalStep;
    this.beacon.dishGimbal.rotation.set(this._gimbalCurrent.x, this._gimbalCurrent.y, 0);

    // Subtle whole-rig pointer parallax
    const targetParallaxX = isActive && !reducedMotion ? -this._pointerNdc.y * 0.12 : 0;
    const targetParallaxY = isActive && !reducedMotion ? this._pointerNdc.x * 0.15 : 0;
    const parallaxStep = Math.min(1, uiDt * 5.2);
    this._parallaxCurrent.x += (targetParallaxX - this._parallaxCurrent.x) * parallaxStep;
    this._parallaxCurrent.y += (targetParallaxY - this._parallaxCurrent.y) * parallaxStep;
    this.knotGroup.rotation.x = this._parallaxCurrent.x;
    this.knotGroup.rotation.y = this._parallaxCurrent.y;

    const targetScale = 1 + this._hoverBlend * 0.045 + Math.min(1, this._pulseEnergy) * 0.06;
    this.knotGroup.scale.setScalar(targetScale);

    // Animate dish orbital rings, propagating radio arcs, and RF transmission beam
    this.beacon.animate(elapsedTime, {
      hoverBlend: this._hoverBlend,
      pulseEnergy: Math.min(1, this._pulseEnergy),
      reducedMotion,
    });

    this._updateShockwaves(Math.abs(dt));

    if (!isActive && renderer) {
      renderer.render(this.scene, this.camera);
    }
  }

  dispose() {
    this.onExit();
    this.backButton.dispose();
    this.hud.dispose();
    this.beacon.dispose();
    for (const resource of this._disposables) {
      try {
        resource.dispose();
      } catch {
        // Ignore cleanup errors
      }
    }
    this._disposables = [];
  }
}
