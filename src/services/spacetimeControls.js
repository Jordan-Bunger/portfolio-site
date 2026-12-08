/**
 * Global Spacetime & 3D Camera Control Engine
 *
 * Extends every scene across the portfolio with:
 * - Full 3D spatial navigation:
 *     * 'orbit' mode: Left-drag 360° spherical orbit, Right/Shift-drag pan, Scroll zoom, WASD+QE glide
 *     * 'fly' mode:   6-DOF first-person drone flight (Left-drag look, WASD forward/strafe, QE vertical, ZC roll, Right-drag pan)
 *     * 'cinematic' mode: Automated orbital turntable around the scene with live speed/elevation & instant drag handoff
 * - Physical Time Manipulation:
 *     * timeScale (-3.0x reverse ← 0.0x frozen → +4.0x hyper-time)
 *     * Pause/Freeze time while keeping 60fps camera exploration fully live
 *     * Frame/time step scrubbing (±0.25s) while frozen
 *     * Optional Audio BPM lock synced to |timeScale|
 * - Physical Space & Visual Field Parameters:
 *     * Live FOV / lens control (35° telephoto ↔ 115° wide hyperspace)
 *     * Flight speed multiplier
 *     * UnrealBloomPass strength & threshold
 *     * Global Wireframe / X-Ray topology mode (cleanly reversible across all scenes)
 *     * Spatial world scale (0.5x – 1.8x)
 */

import * as THREE from 'three';
import gsap from 'gsap';
import { hypergraphAudio, CANONICAL_AUDIO_DEFAULTS } from '../audio/hypergraphAudio.js';
import { achievements } from './achievements.js';
import { a11yService } from './a11yService.js';

export const CONTROL_MODES = {
  orbit: {
    id: 'orbit',
    label: 'Orbit',
    hint: 'Drag: Rotate · Right/Shift-Drag: Pan · Scroll: Zoom · WASD+QE: Glide',
  },
  fly: {
    id: 'fly',
    label: 'Free Fly',
    hint: 'Drag: Look · WASD: Fly · Q/E: Down/Up · Z/C: Roll · Shift: Boost',
  },
  cinematic: {
    id: 'cinematic',
    label: 'Auto-Orbit',
    hint: 'Turntable Sweep · Scroll: Zoom · Drag to steer manually',
  },
};

export const SPACETIME_DEFAULTS = Object.freeze({
  mode: 'orbit',
  timeScale: 1.0,
  frozen: false,
  syncAudioTempo: false,
  moveSpeed: 1.0,
  autoOrbitSpeed: 0.35,
  bloomStrength: 1.5,
  bloomThreshold: 0.85,
  wireframeMode: false,
  worldScale: 1.0,
});

const DRAG_THRESHOLD_MOUSE_PX = 5;
const DRAG_THRESHOLD_TOUCH_PX = 10;

function isTextInputFocused(target) {
  const el = target || document.activeElement;
  if (!el) return false;
  const tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
}

export class SpacetimeController {
  constructor(canvas, { bloomPass = null } = {}) {
    this.canvas = canvas;
    this.bloomPass = bloomPass;

    this.state = {
      ...SPACETIME_DEFAULTS,
      fov: 70,
    };

    // Virtual simulation clock
    this.simElapsedTime = 0;
    this._lastPreFreezeScale = 1.0;

    // Active scene / camera binding
    this.activeScene = null;
    this.camera = null;
    this.defaultPose = {
      position: new THREE.Vector3(0, 0, 6),
      target: new THREE.Vector3(0, 0, 0),
      fov: 70,
    };

    // Orbit spherical coordinates + damped targets
    this.target = new THREE.Vector3(0, 0, 0);
    this.desiredTarget = new THREE.Vector3(0, 0, 0);
    this.spherical = new THREE.Spherical(6, Math.PI / 2, 0);
    this.desiredSpherical = new THREE.Spherical(6, Math.PI / 2, 0);

    // Free-Fly orientation (Euler YXZ) + damped position
    this.flyPos = new THREE.Vector3(0, 0, 6);
    this.desiredFlyPos = new THREE.Vector3(0, 0, 6);
    this.flyEuler = new THREE.Euler(0, 0, 0, 'YXZ');
    this.desiredFlyEuler = new THREE.Euler(0, 0, 0, 'YXZ');

    // Track whether the user has manually manipulated the camera in the current scene
    this._userModifiedCamera = false;
    this._suppressNextClick = false;

    // Pointer drag & multi-touch pinch tracking
    this._isDragging = false;
    this._dragPointerId = null;
    this._dragPointerType = 'mouse';
    this._dragButton = 0;
    this._dragShift = false;
    this._downX = 0;
    this._downY = 0;
    this._lastX = 0;
    this._lastY = 0;
    this._dragDistance = 0;
    this._activeTouches = new Map();
    this._lastPinchDist = 0;

    // Active keyboard state (WASD + QE + ZC + Shift)
    this._keys = new Set();

    // Wireframe material cache so toggling wireframe off restores exact original state
    this._wireframeBackup = new WeakMap();
    this._scaledSceneRoot = null;

    // Scratch math objects
    this._offset = new THREE.Vector3();
    this._forward = new THREE.Vector3();
    this._right = new THREE.Vector3();
    this._up = new THREE.Vector3();
    this._moveVec = new THREE.Vector3();
    this._quat = new THREE.Quaternion();

    this.listeners = new Set();

    this._bindEvents();
  }

  subscribe(listener) {
    if (typeof listener !== 'function') return () => {};
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  _notify() {
    const snap = this.getSnapshot();
    for (const fn of this.listeners) {
      try {
        fn(snap);
      } catch {
        // Ignore subscriber UI errors
      }
    }
  }

  getSnapshot() {
    const camPos = this.camera ? this.camera.position : this.defaultPose.position;
    return {
      ...this.state,
      simElapsedTime: this.simElapsedTime,
      cameraPos: {
        x: Number(camPos.x.toFixed(2)),
        y: Number(camPos.y.toFixed(2)),
        z: Number(camPos.z.toFixed(2)),
      },
      userModifiedCamera: this._userModifiedCamera,
    };
  }

  /**
   * Returns true if the last pointer gesture was a camera drag (to prevent accidental portal clicks).
   */
  consumeDragClickSuppression() {
    if (this._suppressNextClick) {
      this._suppressNextClick = false;
      return true;
    }
    return false;
  }

  _bindEvents() {
    this._onPointerDown = (e) => {
      if (this.activeScene?.ownsInput) return;
      if (e.target !== this.canvas) return;
      if (e.pointerType === 'touch') {
        this._activeTouches.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (this._activeTouches.size === 2) {
          const pts = Array.from(this._activeTouches.values());
          this._lastPinchDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
          this._isDragging = false;
          this._dragPointerId = null;
          this._suppressNextClick = true;
          return;
        }
      } else if (e.button !== 0 && e.button !== 1 && e.button !== 2) {
        return;
      }
      this._isDragging = true;
      this._dragPointerId = e.pointerId;
      this._dragPointerType = e.pointerType || 'mouse';
      this._dragButton = e.button;
      this._dragShift = e.shiftKey;
      this._downX = e.clientX;
      this._downY = e.clientY;
      this._lastX = e.clientX;
      this._lastY = e.clientY;
      this._dragDistance = 0;
    };

    this._onPointerMove = (e) => {
      if (!this.camera || this.activeScene?._isTransitioning || this.activeScene?.ownsInput) return;

      // Two-finger pinch-to-zoom on touch screens
      if (e.pointerType === 'touch' && this._activeTouches.has(e.pointerId)) {
        this._activeTouches.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (this._activeTouches.size === 2) {
          const pts = Array.from(this._activeTouches.values());
          const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
          if (this._lastPinchDist > 4 && dist > 4) {
            const ratio = this._lastPinchDist / dist;
            this._userModifiedCamera = true;
            this._suppressNextClick = true;
            if (this.state.mode === 'cinematic') {
              this.state.mode = 'orbit';
              this._notify();
            }
            if (this.state.mode === 'fly') {
              this.camera.getWorldDirection(this._forward);
              this.desiredFlyPos.addScaledVector(
                this._forward,
                (1 - ratio) * 2.2 * this.state.moveSpeed
              );
            } else {
              this.desiredSpherical.radius = THREE.MathUtils.clamp(
                this.desiredSpherical.radius * ratio,
                1.2,
                34.0
              );
            }
          }
          this._lastPinchDist = dist;
          return;
        }
      }

      if (!this._isDragging) return;
      if (this._dragPointerId !== null && e.pointerId !== this._dragPointerId) return;

      const dx = e.clientX - this._lastX;
      const dy = e.clientY - this._lastY;
      this._lastX = e.clientX;
      this._lastY = e.clientY;
      this._dragDistance += Math.hypot(dx, dy);

      const threshold =
        this._dragPointerType === 'touch' ? DRAG_THRESHOLD_TOUCH_PX : DRAG_THRESHOLD_MOUSE_PX;
      if (this._dragDistance < threshold) return;

      this._userModifiedCamera = true;
      this._suppressNextClick = true;

      // Dragging in Cinematic Auto-Orbit smoothly switches into Orbit so the user takes control
      if (this.state.mode === 'cinematic') {
        this.state.mode = 'orbit';
        this._notify();
      }

      const isPan = this._dragButton === 2 || this._dragButton === 1 || this._dragShift;

      if (this.state.mode === 'orbit') {
        if (isPan) {
          this._panOrbit(dx, dy);
        } else {
          const rotSpeed = this._dragPointerType === 'touch' ? 0.0082 : 0.0068;
          this.desiredSpherical.theta -= dx * rotSpeed;
          this.desiredSpherical.phi = THREE.MathUtils.clamp(
            this.desiredSpherical.phi - dy * rotSpeed,
            0.08,
            Math.PI - 0.08
          );
        }
      } else if (this.state.mode === 'fly') {
        if (isPan) {
          this._panFly(dx, dy);
        } else {
          const lookSpeed = 0.0042;
          this.desiredFlyEuler.y -= dx * lookSpeed;
          this.desiredFlyEuler.x = THREE.MathUtils.clamp(
            this.desiredFlyEuler.x - dy * lookSpeed,
            -Math.PI * 0.47,
            Math.PI * 0.47
          );
        }
      }
    };

    this._onPointerUp = (e) => {
      if (e?.pointerType === 'touch') {
        this._activeTouches.delete(e.pointerId);
        if (this._activeTouches.size < 2) {
          this._lastPinchDist = 0;
        }
      }
      if (!this._isDragging) return;
      if (e && this._dragPointerId !== null && e.pointerId !== this._dragPointerId) return;
      this._isDragging = false;
      this._dragPointerId = null;
      // Clear suppression on next macrotask if browser doesn't fire a click event (e.g. right-click / pinch)
      if (this._suppressNextClick) {
        setTimeout(() => {
          this._suppressNextClick = false;
        }, 80);
      }
    };

    this._onWheel = (e) => {
      if (e.target !== this.canvas || !this.camera) return;
      if (this.activeScene?._isTransitioning || this.activeScene?.ownsInput) return;
      e.preventDefault();

      this._userModifiedCamera = true;
      const delta = Math.sign(e.deltaY) * Math.min(Math.abs(e.deltaY), 140);

      if (this.state.mode === 'fly') {
        this.camera.getWorldDirection(this._forward);
        this.desiredFlyPos.addScaledVector(this._forward, -delta * 0.012 * this.state.moveSpeed);
      } else {
        const zoomFactor = 1 + delta * 0.0014;
        this.desiredSpherical.radius = THREE.MathUtils.clamp(
          this.desiredSpherical.radius * zoomFactor,
          1.2,
          34.0
        );
      }
    };

    this._onContextMenu = (e) => {
      if (e.target === this.canvas) {
        e.preventDefault();
      }
    };

    this._onKeyDown = (e) => {
      if (this.activeScene?.ownsInput) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (isTextInputFocused(e.target)) return;

      const code = e.code;
      const lower = e.key.toLowerCase();

      if (
        code === 'KeyW' ||
        code === 'KeyA' ||
        code === 'KeyS' ||
        code === 'KeyD' ||
        code === 'KeyQ' ||
        code === 'KeyE' ||
        code === 'KeyZ' ||
        code === 'KeyC' ||
        code === 'ShiftLeft' ||
        code === 'ShiftRight'
      ) {
        if (code !== 'ShiftLeft' && code !== 'ShiftRight' && !a11yService.allowSingleKeyShortcuts()) {
          return;
        }
        this._keys.add(code);
        return;
      }

      if (lower === 'r') {
        if (!a11yService.canHandleSingleKey(e)) return;
        e.preventDefault();
        this.resetCamera(true);
        return;
      }

      if (code === 'Space') {
        // Only intercept Space when not focused on a button
        if (document.activeElement?.tagName === 'BUTTON') return;
        if (!a11yService.canHandleSingleKey(e)) return;
        e.preventDefault();
        this.toggleFreeze();
      }
    };

    this._onKeyUp = (e) => {
      this._keys.delete(e.code);
    };

    this._onBlur = () => {
      this._keys.clear();
      this._isDragging = false;
      this._dragPointerId = null;
      this._activeTouches.clear();
      this._lastPinchDist = 0;
    };

    window.addEventListener('pointerdown', this._onPointerDown);
    window.addEventListener('pointermove', this._onPointerMove);
    window.addEventListener('pointerup', this._onPointerUp);
    window.addEventListener('pointercancel', this._onPointerUp);
    window.addEventListener('wheel', this._onWheel, { passive: false });
    window.addEventListener('contextmenu', this._onContextMenu);
    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('blur', this._onBlur);
  }

  _panOrbit(dx, dy) {
    const panScale = this.desiredSpherical.radius * 0.0018;
    this.camera.updateMatrixWorld();
    this._right.setFromMatrixColumn(this.camera.matrixWorld, 0).normalize();
    this._up.setFromMatrixColumn(this.camera.matrixWorld, 1).normalize();
    this.desiredTarget.addScaledVector(this._right, -dx * panScale);
    this.desiredTarget.addScaledVector(this._up, dy * panScale);
  }

  _panFly(dx, dy) {
    const panScale = 0.012 * this.state.moveSpeed;
    this.camera.updateMatrixWorld();
    this._right.setFromMatrixColumn(this.camera.matrixWorld, 0).normalize();
    this._up.setFromMatrixColumn(this.camera.matrixWorld, 1).normalize();
    this.desiredFlyPos.addScaledVector(this._right, -dx * panScale);
    this.desiredFlyPos.addScaledVector(this._up, dy * panScale);
  }

  /**
   * Attaches the controller to a newly active scene, capturing its default camera framing.
   */
  attachScene(sceneInstance) {
    // Restore wireframe/worldScale cleanly on previous scene before detaching
    if (this.activeScene) {
      this._applyWireframeToScene(this.activeScene.scene, false);
      this._applyWorldScaleToScene(this.activeScene, 1.0);
    }

    this.activeScene = sceneInstance;
    this.camera = sceneInstance?.camera || null;
    this._userModifiedCamera = false;
    this._keys.clear();
    this._isDragging = false;
    this._dragPointerId = null;
    this._activeTouches.clear();
    this._lastPinchDist = 0;

    if (!this.camera) return;

    this.captureDefaultPose();

    // Carry over global spatial visual parameters (wireframe, worldScale, bloom) cleanly,
    // except for isolated fullscreen game scenes that own their own art direction & display settings.
    const isIsolatedScene = Boolean(
      sceneInstance?.isolatePortfolioAesthetic ||
      sceneInstance?.hidePortfolioChrome ||
      sceneInstance?.ownsInput
    );
    if (!isIsolatedScene) {
      if (this.state.wireframeMode) {
        this._applyWireframeToScene(this.activeScene.scene, true);
      }
      if (Math.abs(this.state.worldScale - 1.0) > 0.005) {
        this._applyWorldScaleToScene(this.activeScene, this.state.worldScale);
      }
      this._applyBloom();
    }
    this._notify();
  }

  /**
   * Captures the active scene's current camera position/FOV as its canonical default pose.
   */
  captureDefaultPose() {
    if (!this.camera) return;

    const lookAtTarget = new THREE.Vector3(
      0,
      this.activeScene?.sceneName === 'Home' ? -0.05 : 0,
      0
    );

    this.defaultPose.position.copy(this.camera.position);
    this.defaultPose.target.copy(lookAtTarget);
    this.defaultPose.fov = this.camera.fov;
    this.state.fov = Math.round(this.camera.fov);

    this._syncInternalFromCamera(lookAtTarget);
  }

  /**
   * Called after window resize so default pose stays accurate if user hasn't orbited yet.
   */
  onSceneResized() {
    if (!this.camera || this._userModifiedCamera) return;
    this.captureDefaultPose();
  }

  _syncInternalFromCamera(targetVec = this.target) {
    if (!this.camera) return;

    this.target.copy(targetVec);
    this.desiredTarget.copy(targetVec);

    this._offset.copy(this.camera.position).sub(this.target);
    if (this._offset.lengthSq() < 1e-4) this._offset.set(0, 0, 5);
    this.spherical.setFromVector3(this._offset);
    this.desiredSpherical.copy(this.spherical);

    this.flyPos.copy(this.camera.position);
    this.desiredFlyPos.copy(this.camera.position);
    this.camera.lookAt(this.target);
    this.flyEuler.setFromQuaternion(this.camera.quaternion, 'YXZ');
    this.desiredFlyEuler.copy(this.flyEuler);
  }

  setMode(mode) {
    if (!CONTROL_MODES[mode] || mode === this.state.mode) return;
    const prev = this.state.mode;
    this.state.mode = mode;
    achievements.recordSpacetimeModeSwitch(mode);

    if (this.camera) {
      if (mode === 'fly') {
        this.flyPos.copy(this.camera.position);
        this.desiredFlyPos.copy(this.camera.position);
        this.flyEuler.setFromQuaternion(this.camera.quaternion, 'YXZ');
        this.desiredFlyEuler.copy(this.flyEuler);
      } else if (prev === 'fly') {
        // Re-anchor orbit target 5 units ahead of current fly view direction
        this.camera.getWorldDirection(this._forward);
        const dist = Math.max(2.5, Math.min(8.5, this.camera.position.length() || 5.5));
        const newTarget = this.camera.position.clone().addScaledVector(this._forward, dist);
        this._syncInternalFromCamera(newTarget);
      }
    }

    this._notify();
  }

  setTimeScale(scale) {
    const val = THREE.MathUtils.clamp(Number(scale), -3.0, 4.0);
    this.state.timeScale = Number(val.toFixed(2));
    this.state.frozen = Math.abs(this.state.timeScale) < 0.001;
    if (!this.state.frozen) {
      this._lastPreFreezeScale = this.state.timeScale;
    }
    if (Math.abs(this.state.timeScale - 1.0) > 0.05) {
      achievements.recordSpacetimeTimeBend();
    }
    this._syncAudioTempo();
    this._notify();
  }

  toggleFreeze() {
    if (this.state.frozen || Math.abs(this.state.timeScale) < 0.001) {
      this.state.frozen = false;
      this.state.timeScale = Math.abs(this._lastPreFreezeScale) >= 0.05 ? this._lastPreFreezeScale : 1.0;
    } else {
      this._lastPreFreezeScale = this.state.timeScale;
      this.state.frozen = true;
      this.state.timeScale = 0;
      achievements.recordSpacetimeTimeBend();
    }
    this._syncAudioTempo();
    this._notify();
  }

  stepTime(deltaSeconds = 0.25) {
    this.simElapsedTime += deltaSeconds;
    this._pendingStepDelta = (this._pendingStepDelta || 0) + deltaSeconds;
    this._notify();
  }

  setSyncAudioTempo(enabled) {
    this.state.syncAudioTempo = Boolean(enabled);
    this._syncAudioTempo();
    this._notify();
  }

  _syncAudioTempo() {
    if (!this.state.syncAudioTempo) return;
    const mag = Math.abs(this.state.timeScale);
    if (mag < 0.01) {
      if (hypergraphAudio.isPlaying) hypergraphAudio.stop();
      return;
    }
    const targetBpm = Math.round(
      THREE.MathUtils.clamp(CANONICAL_AUDIO_DEFAULTS.bpm * mag, 45, 160)
    );
    hypergraphAudio.setParams({ bpm: targetBpm });
  }

  setFov(fov) {
    const clamped = THREE.MathUtils.clamp(Math.round(Number(fov) || 70), 35, 115);
    this.state.fov = clamped;
    if (this.camera) {
      this.camera.fov = clamped;
      this.camera.updateProjectionMatrix();
    }
    this._notify();
  }

  setMoveSpeed(speed) {
    this.state.moveSpeed = Number(THREE.MathUtils.clamp(Number(speed) || 1, 0.3, 3.0).toFixed(2));
    this._notify();
  }

  setAutoOrbitSpeed(speed) {
    this.state.autoOrbitSpeed = Number(
      THREE.MathUtils.clamp(Number(speed) || 0, -1.6, 1.6).toFixed(2)
    );
    this._notify();
  }

  setBloom({ strength, threshold } = {}) {
    if (Number.isFinite(Number(strength))) {
      this.state.bloomStrength = Number(
        THREE.MathUtils.clamp(Number(strength), 0, 3.0).toFixed(2)
      );
    }
    if (Number.isFinite(Number(threshold))) {
      this.state.bloomThreshold = Number(
        THREE.MathUtils.clamp(Number(threshold), 0.25, 1.0).toFixed(2)
      );
    }
    this._applyBloom();
    this._notify();
  }

  _applyBloom() {
    if (!this.bloomPass) return;
    const reduced = a11yService.isReducedMotion();
    this.bloomPass.strength = reduced
      ? Math.min(this.state.bloomStrength, 0.55)
      : this.state.bloomStrength;
    this.bloomPass.threshold = this.state.bloomThreshold;
  }

  setWireframeMode(enabled) {
    const next = Boolean(enabled);
    this.state.wireframeMode = next;
    if (this.activeScene?.scene) {
      this._applyWireframeToScene(this.activeScene.scene, next);
    }
    this._notify();
  }

  _applyWireframeToScene(threeScene, enabled) {
    if (!threeScene) return;
    threeScene.traverse((obj) => {
      if (!obj.isMesh || !obj.material) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const mat of mats) {
        if (!('wireframe' in mat) || mat.opacity === 0) continue;
        if (enabled) {
          if (!this._wireframeBackup.has(mat)) {
            this._wireframeBackup.set(mat, Boolean(mat.wireframe));
          }
          mat.wireframe = true;
        } else if (this._wireframeBackup.has(mat)) {
          mat.wireframe = this._wireframeBackup.get(mat);
        }
      }
    });
  }

  setWorldScale(scale) {
    const next = Number(THREE.MathUtils.clamp(Number(scale) || 1, 0.5, 1.8).toFixed(2));
    this.state.worldScale = next;
    if (this.activeScene) {
      this._applyWorldScaleToScene(this.activeScene, next);
    }
    this._notify();
  }

  _applyWorldScaleToScene(sceneInst, scale) {
    if (!sceneInst?.scene) return;
    // Scale the scene's primary content rig/group cleanly without touching cameras or lights
    const candidate =
      sceneInst.stageRig ||
      sceneInst.stageGroup ||
      sceneInst.globeRig ||
      sceneInst.knotRig ||
      sceneInst.constellationGroup ||
      sceneInst.galleryRig ||
      sceneInst.timelineRig ||
      null;
    if (candidate) {
      candidate.scale.setScalar(scale);
    } else if (sceneInst.sceneName === 'Home' && Array.isArray(sceneInst.interactables)) {
      // On HomeCube, gently adjust base camera distance inversely for spatial zoom feel
      if (this.camera && !this._userModifiedCamera) {
        this.desiredSpherical.radius = this.defaultPose.position.length() / scale;
      }
    }
  }

  /**
   * Smoothly resets the camera back to the active scene's default pose & FOV.
   */
  resetCamera(animate = true) {
    if (!this.camera) return;
    this._userModifiedCamera = false;

    const targetPos = this.defaultPose.position.clone();
    const targetLook = this.defaultPose.target.clone();
    const targetFov = this.defaultPose.fov;

    this.state.fov = Math.round(targetFov);
    this.camera.fov = targetFov;
    this.camera.updateProjectionMatrix();

    if (!animate || a11yService.isReducedMotion()) {
      this.camera.position.copy(targetPos);
      this.camera.lookAt(targetLook);
      this._syncInternalFromCamera(targetLook);
      this._notify();
      return;
    }

    const startSph = this.spherical.clone();
    const endOffset = targetPos.clone().sub(targetLook);
    const endSph = new THREE.Spherical().setFromVector3(endOffset);
    const proxy = {
      tx: this.target.x,
      ty: this.target.y,
      tz: this.target.z,
      r: startSph.radius,
      phi: startSph.phi,
      theta: startSph.theta,
      roll: this.flyEuler.z,
    };

    gsap.killTweensOf(proxy);
    gsap.to(proxy, {
      tx: targetLook.x,
      ty: targetLook.y,
      tz: targetLook.z,
      r: endSph.radius,
      phi: endSph.phi,
      theta: endSph.theta,
      roll: 0,
      duration: 0.65,
      ease: 'power3.out',
      onUpdate: () => {
        this.target.set(proxy.tx, proxy.ty, proxy.tz);
        this.desiredTarget.copy(this.target);
        this.spherical.set(proxy.r, proxy.phi, proxy.theta);
        this.desiredSpherical.copy(this.spherical);
        this._offset.setFromSpherical(this.spherical);
        this.camera.position.copy(this.target).add(this._offset);
        this.camera.lookAt(this.target);
        this.flyPos.copy(this.camera.position);
        this.desiredFlyPos.copy(this.camera.position);
        this.flyEuler.setFromQuaternion(this.camera.quaternion, 'YXZ');
        this.flyEuler.z = proxy.roll;
        this.desiredFlyEuler.copy(this.flyEuler);
      },
      onComplete: () => this._notify(),
    });
  }

  /**
   * Smoothly guides the camera to a choreography pose (e.g., Visual Proof step)
   * while keeping Orbit / Free Fly spherical coordinates cleanly synchronized.
   */
  focusCamera(posArr, lookArr = [0, 0, 0], duration = 0.55) {
    if (!this.camera || !Array.isArray(posArr)) return;
    const targetPos = new THREE.Vector3(posArr[0], posArr[1], posArr[2]);
    const targetLook = new THREE.Vector3(lookArr[0] || 0, lookArr[1] || 0, lookArr[2] || 0);
    this.defaultPose.position.copy(targetPos);
    this.defaultPose.target.copy(targetLook);
    this._userModifiedCamera = false;

    if (!duration || duration <= 0 || a11yService.isReducedMotion()) {
      this.camera.position.copy(targetPos);
      this.camera.lookAt(targetLook);
      this._syncInternalFromCamera(targetLook);
      this._notify();
      return;
    }

    const startSph = this.spherical.clone();
    const endSph = new THREE.Spherical().setFromVector3(targetPos.clone().sub(targetLook));
    const proxy = {
      tx: this.target.x,
      ty: this.target.y,
      tz: this.target.z,
      r: startSph.radius,
      phi: startSph.phi,
      theta: startSph.theta,
    };

    gsap.to(proxy, {
      tx: targetLook.x,
      ty: targetLook.y,
      tz: targetLook.z,
      r: endSph.radius,
      phi: endSph.phi,
      theta: endSph.theta,
      duration,
      ease: 'power2.out',
      onUpdate: () => {
        if (this._userModifiedCamera) return;
        this.target.set(proxy.tx, proxy.ty, proxy.tz);
        this.desiredTarget.copy(this.target);
        this.spherical.set(proxy.r, proxy.phi, proxy.theta);
        this.desiredSpherical.copy(this.spherical);
        this._offset.setFromSpherical(this.spherical);
        this.camera.position.copy(this.target).add(this._offset);
        this.camera.lookAt(this.target);
        this.flyPos.copy(this.camera.position);
        this.desiredFlyPos.copy(this.camera.position);
        this.flyEuler.setFromQuaternion(this.camera.quaternion, 'YXZ');
        this.desiredFlyEuler.copy(this.flyEuler);
      },
      onComplete: () => this._notify(),
    });
  }

  /**
   * Resets all Spacetime parameters (Time, Mode, Camera, Bloom, Wireframe, Scale) to defaults.
   */
  resetAll() {
    this.state.mode = SPACETIME_DEFAULTS.mode;
    this.state.timeScale = SPACETIME_DEFAULTS.timeScale;
    this.state.frozen = false;
    this.state.syncAudioTempo = false;
    this.state.moveSpeed = SPACETIME_DEFAULTS.moveSpeed;
    this.state.autoOrbitSpeed = SPACETIME_DEFAULTS.autoOrbitSpeed;
    this.state.bloomStrength = SPACETIME_DEFAULTS.bloomStrength;
    this.state.bloomThreshold = SPACETIME_DEFAULTS.bloomThreshold;
    this._applyBloom();
    this.setWireframeMode(false);
    this.setWorldScale(1.0);
    this.resetCamera(true);
    this._notify();
  }

  /**
   * Advances virtual simulation time and smoothly updates camera physics every animation frame.
   * Returns `{ simElapsedTime, simDeltaTime, rawDeltaTime }` for SceneManager.
   */
  tick(rawDeltaTime) {
    const safeRawDt = Math.min(Math.max(rawDeltaTime || 0.016, 0), 0.1);

    // 1. Advance virtual Spacetime clock (supports reverse, freeze, slow-mo, hyper-time, & step scrub)
    const reducedMotion = a11yService.isReducedMotion();
    let simDeltaTime = 0;
    if (this._pendingStepDelta) {
      simDeltaTime = this._pendingStepDelta;
      this._pendingStepDelta = 0;
    } else if (!this.state.frozen) {
      const motionMult = reducedMotion ? 0.14 : 1.0;
      simDeltaTime = safeRawDt * this.state.timeScale * motionMult;
      this.simElapsedTime += simDeltaTime;
    }

    // 2. Skip camera overrides while a scene's own GSAP portal fly-to or active gameplay input is running
    if (!this.camera || this.activeScene?._isTransitioning || this.activeScene?.ownsInput) {
      return { simElapsedTime: this.simElapsedTime, simDeltaTime, rawDeltaTime: safeRawDt };
    }

    // Keep wireframe synchronized if scene dynamically rebuilt meshes (e.g., switching hypergraphs!)
    if (this.state.wireframeMode && this.activeScene?.scene) {
      this._applyWireframeToScene(this.activeScene.scene, true);
    }

    // 3. Process continuous WASD + QE (+ ZC roll in Fly mode) keyboard flight
    const boost = this._keys.has('ShiftLeft') || this._keys.has('ShiftRight') ? 2.25 : 1.0;
    const speed = 3.6 * this.state.moveSpeed * boost * safeRawDt;

    const fwdInput = (this._keys.has('KeyW') ? 1 : 0) - (this._keys.has('KeyS') ? 1 : 0);
    const rightInput = (this._keys.has('KeyD') ? 1 : 0) - (this._keys.has('KeyA') ? 1 : 0);
    const upInput = (this._keys.has('KeyE') ? 1 : 0) - (this._keys.has('KeyQ') ? 1 : 0);
    const rollInput = (this._keys.has('KeyQ') && false ? 0 : 0) +
      ((this._keys.has('KeyC') ? 1 : 0) - (this._keys.has('KeyZ') ? 1 : 0));

    const hasMoveInput = fwdInput !== 0 || rightInput !== 0 || upInput !== 0 || rollInput !== 0;
    if (hasMoveInput) {
      this._userModifiedCamera = true;
      this.camera.updateMatrixWorld();
      this.camera.getWorldDirection(this._forward).normalize();
      this._right.setFromMatrixColumn(this.camera.matrixWorld, 0).normalize();
      this._up.set(0, 1, 0);

      this._moveVec
        .set(0, 0, 0)
        .addScaledVector(this._forward, fwdInput * speed)
        .addScaledVector(this._right, rightInput * speed)
        .addScaledVector(this._up, upInput * speed);

      if (this.state.mode === 'fly') {
        this.desiredFlyPos.add(this._moveVec);
        if (rollInput !== 0) {
          this.desiredFlyEuler.z -= rollInput * 1.45 * safeRawDt;
        }
      } else {
        // In Orbit/Cinematic, WASD+QE smoothly glides the orbit focal point in 3D space!
        this.desiredTarget.add(this._moveVec);
      }
    }

    // 4. Cinematic auto-orbit sweep (suppressed under reduced-motion preference)
    if (this.state.mode === 'cinematic' && !reducedMotion) {
      this._userModifiedCamera = true;
      this.desiredSpherical.theta += this.state.autoOrbitSpeed * safeRawDt;
    }

    // 5. Apply smooth critically-damped camera integration when user has engaged spatial controls
    const damp = Math.min(1, safeRawDt * 10);

    if (this.state.mode === 'fly') {
      this.flyPos.lerp(this.desiredFlyPos, damp);
      this.flyEuler.x += (this.desiredFlyEuler.x - this.flyEuler.x) * damp;
      this.flyEuler.y += (this.desiredFlyEuler.y - this.flyEuler.y) * damp;
      this.flyEuler.z += (this.desiredFlyEuler.z - this.flyEuler.z) * damp;

      this.camera.position.copy(this.flyPos);
      this._quat.setFromEuler(this.flyEuler);
      this.camera.quaternion.copy(this._quat);
    } else if (this._userModifiedCamera) {
      this.target.lerp(this.desiredTarget, damp);
      this.spherical.radius += (this.desiredSpherical.radius - this.spherical.radius) * damp;
      this.spherical.phi += (this.desiredSpherical.phi - this.spherical.phi) * damp;
      this.spherical.theta += (this.desiredSpherical.theta - this.spherical.theta) * damp;

      this._offset.setFromSpherical(this.spherical);
      this.camera.position.copy(this.target).add(this._offset);
      this.camera.lookAt(this.target);
    }

    return { simElapsedTime: this.simElapsedTime, simDeltaTime, rawDeltaTime: safeRawDt };
  }

  dispose() {
    window.removeEventListener('pointerdown', this._onPointerDown);
    window.removeEventListener('pointermove', this._onPointerMove);
    window.removeEventListener('pointerup', this._onPointerUp);
    window.removeEventListener('pointercancel', this._onPointerUp);
    window.removeEventListener('wheel', this._onWheel);
    window.removeEventListener('contextmenu', this._onContextMenu);
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    window.removeEventListener('blur', this._onBlur);
  }
}
