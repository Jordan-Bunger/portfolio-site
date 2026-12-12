/**
 * Unified InputController — Keyboard/Mouse (Pointer-Lock) + Native Xbox Gamepad API
 *
 * Uses W3C "standard" Gamepad mapping (works natively with Xbox controllers on Windows
 * in Chrome/Edge via `navigator.getGamepads()`), modeled directly on Dark Souls 3 muscle memory:
 *   - Left Stick:        Camera-relative 3D horizontal fluid thrust
 *   - Right Stick:       360° camera look (with radial deadzone & quadratic curve)
 *   - R3 (btn 11):       Toggle Spatial Lock-On
 *   - B  (btn 1):        Hydro-Impulse Dodge (i-frames)
 *   - RB (btn 5):        Light Piezo-Slash (3-Hit Combo / Dash-Strike)
 *   - RT (btn 7):        Heavy Shatter-Pulse / Droste Plunge Slam
 *   - LB (btn 4):        Piezo-Deflect / Resonant Parry
 *   - A  (btn 0):        Ascend (vertical trim up)
 *   - LT (btn 6):        Descend (vertical trim down)
 *   - X  (btn 2):        Attune at Monolith / Recover Fracture-Drop
 *   - View/Back (btn 8): Toggle Live Feel Tuner ([F1])
 *   - Menu/Start(btn 9): Toggle Tutorial Mode ([H])
 */

import * as THREE from 'three';

const DEADZONE = 0.16;

function applyStickDeadzone(x, y) {
  const mag = Math.hypot(x, y);
  if (mag < DEADZONE) return { x: 0, y: 0 };
  const scaled = Math.min(1, (mag - DEADZONE) / (1 - DEADZONE));
  const curved = scaled * scaled; // smooth fine aim near center
  return {
    x: (x / mag) * curved,
    y: (y / mag) * curved,
  };
}

export class InputController {
  constructor() {
    this.activeDevice = 'kbm'; // 'kbm' | 'gamepad'
    this.gamepadConnected = false;
    this.gamepadLabel = '';
    this.lookSensitivity = 1.0;
    this.invertY = false;

    this.keys = new Set();
    this._prevButtons = new Array(18).fill(false);
    this._actions = {};
    this._lookDeltaX = 0;
    this._lookDeltaY = 0;
    this._draggingLook = false;
    this._lastMouseX = 0;
    this._lastMouseY = 0;
    this._mouseInitialized = false;
    this._enabled = false;
    this._canvas = null;
    this.uiModalOpen = false;

    this._bindDOMEvents();
  }

  _bindDOMEvents() {
    this._onKeyDown = (e) => {
      if (!this._enabled) return;
      if (e.target?.tagName === 'INPUT' || e.target?.tagName === 'TEXTAREA') return;

      this.activeDevice = 'kbm';
      const firstDown = !this.keys.has(e.code);
      this.keys.add(e.code);

      if (e.code === 'F1') {
        e.preventDefault();
        if (firstDown) this._actions.toggleTuner = true;
        return;
      }
      if (!firstDown) return;

      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
        e.preventDefault();
        this._actions.dodge = true;
      } else if (e.code === 'Tab') {
        e.preventDefault();
        this._actions.lockOn = true;
      } else if (e.code === 'KeyE') {
        this._actions.parry = true;
      } else if (e.code === 'KeyF') {
        this._actions.heavyAttack = true;
      } else if (e.code === 'KeyR') {
        this._actions.interact = true;
      } else if (e.code === 'KeyH') {
        this._actions.toggleTutorial = true;
      } else if (e.code === 'KeyB') {
        this._actions.cycleBotMode = true;
      } else if (e.code === 'KeyP') {
        this._actions.togglePause = true;
      } else if (e.code === 'KeyQ') {
        this._actions.heal = true;
      } else if (e.code === 'KeyI') {
        this._actions.toggleLoadout = true;
      } else if (e.code === 'KeyJ') {
        this._actions.toggleCodex = true;
      } else if (e.code === 'KeyL') {
        this._actions.toggleObjectives = true;
      } else if (e.code === 'KeyO') {
        this._actions.toggleOptions = true;
      } else if (e.code === 'KeyM') {
        this._actions.toggleMap = true;
      } else if (e.code === 'KeyN') {
        this._actions.toggleNexus = true;
      } else if (e.code === 'KeyG') {
        this._actions.cycleDroneStance = true;
      } else if (e.code === 'KeyV') {
        this._actions.droneCombo = true;
      } else if (e.code === 'KeyX') {
        this._actions.rangedPulse = true;
      } else if (e.code === 'Digit1') {
        this._actions.droneStance = 'vanguard';
      } else if (e.code === 'Digit2') {
        this._actions.droneStance = 'aegis';
      } else if (e.code === 'Digit3') {
        this._actions.droneStance = 'flank';
      } else if (e.code === 'Digit4') {
        this._actions.droneStance = 'recall';
      } else if (e.code === 'Space') {
        this._actions.jump = true;
      }
    };

    this._onKeyUp = (e) => {
      this.keys.delete(e.code);
    };

    this._onMouseDown = (e) => {
      if (!this._enabled) return;
      if (e.target?.closest?.('button, input, select, textarea, label, [data-hud-interactive]')) return;

      this.activeDevice = 'kbm';
      this._actions.audioUnlock = true;
      if (this.uiModalOpen) return;

      // Request pointer lock seamlessly on left click when not tuning UI or inspecting 3D Skill Lattice
      if (
        !this.uiModalOpen &&
        e.button === 0 &&
        this._canvas &&
        document.pointerLockElement !== this._canvas &&
        typeof this._canvas.requestPointerLock === 'function'
      ) {
        try {
          const res = this._canvas.requestPointerLock();
          if (res && typeof res.catch === 'function') res.catch(() => {});
        } catch {
          // ignore if browser declines pointer lock
        }
      }

      if (e.button === 0) {
        this._draggingLook = true;
        this._lastMouseX = e.clientX;
        this._lastMouseY = e.clientY;
        this._actions.lightAttack = true;
      } else if (e.button === 2) {
        this._draggingLook = true;
        this._lastMouseX = e.clientX;
        this._lastMouseY = e.clientY;
        this._actions.heavyAttack = true;
      } else if (e.button === 1) {
        e.preventDefault();
        this._actions.lockOn = true;
      }
    };

    this._onMouseUp = (e) => {
      if (e.button === 0 || e.button === 2) this._draggingLook = false;
    };

    this._onMouseMove = (e) => {
      if (!this._enabled) return;
      if (document.pointerLockElement) {
        this.activeDevice = 'kbm';
        const ySign = this.invertY ? -1 : 1;
        this._lookDeltaX += e.movementX * 0.0028 * this.lookSensitivity;
        this._lookDeltaY += e.movementY * 0.0024 * this.lookSensitivity * ySign;
      } else if (this._draggingLook) {
        this.activeDevice = 'kbm';
        const ySign = this.invertY ? -1 : 1;
        const dx = e.clientX - this._lastMouseX;
        const dy = e.clientY - this._lastMouseY;
        this._lastMouseX = e.clientX;
        this._lastMouseY = e.clientY;
        this._lookDeltaX += dx * 0.0044 * this.lookSensitivity;
        this._lookDeltaY += dy * 0.0038 * this.lookSensitivity * ySign;
      } else {
        if (!this._mouseInitialized) {
          this._mouseInitialized = true;
          this._lastMouseX = e.clientX;
          this._lastMouseY = e.clientY;
          return;
        }
        const dx = e.clientX - this._lastMouseX;
        const dy = e.clientY - this._lastMouseY;
        const threshold = this.gamepadConnected && this.activeDevice === 'gamepad' ? 24 : 8;
        if (Math.hypot(dx, dy) > threshold) {
          this.activeDevice = 'kbm';
          this._lastMouseX = e.clientX;
          this._lastMouseY = e.clientY;
        }
      }
    };

    this._onContextMenu = (e) => {
      if (this._enabled) e.preventDefault();
    };

    this._onGamepadConnected = (e) => {
      this.gamepadConnected = true;
      this.gamepadLabel = e.gamepad?.id || 'Xbox Controller';
    };

    this._onGamepadDisconnected = () => {
      const pads = navigator.getGamepads ? Array.from(navigator.getGamepads()).filter(Boolean) : [];
      this.gamepadConnected = pads.length > 0;
      this.gamepadLabel = pads[0]?.id || '';
      if (!this.gamepadConnected) this.activeDevice = 'kbm';
    };
  }

  attach(canvas) {
    this._canvas = canvas || document.querySelector('canvas.webgl');
    this._enabled = true;
    this.keys.clear();
    this._actions = {};
    this._lookDeltaX = 0;
    this._lookDeltaY = 0;

    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('mousedown', this._onMouseDown);
    window.addEventListener('mouseup', this._onMouseUp);
    window.addEventListener('mousemove', this._onMouseMove);
    window.addEventListener('contextmenu', this._onContextMenu);
    window.addEventListener('gamepadconnected', this._onGamepadConnected);
    window.addEventListener('gamepaddisconnected', this._onGamepadDisconnected);
  }

  detach() {
    this._enabled = false;
    this.keys.clear();
    this._draggingLook = false;
    this._actions = {};

    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    window.removeEventListener('mousedown', this._onMouseDown);
    window.removeEventListener('mouseup', this._onMouseUp);
    window.removeEventListener('mousemove', this._onMouseMove);
    window.removeEventListener('contextmenu', this._onContextMenu);
    window.removeEventListener('gamepadconnected', this._onGamepadConnected);
    window.removeEventListener('gamepaddisconnected', this._onGamepadDisconnected);
  }

  /**
   * Triggers subtle Xbox dual-rumble haptic feedback when a Gamepad is active.
   */
  rumble({ duration = 120, weak = 0.25, strong = 0.45 } = {}) {
    if (this.activeDevice !== 'gamepad') return;
    try {
      const pads = navigator.getGamepads ? navigator.getGamepads() : [];
      for (const pad of pads) {
        if (pad?.vibrationActuator?.playEffect) {
          pad.vibrationActuator
            .playEffect('dual-rumble', {
              startDelay: 0,
              duration,
              weakMagnitude: Math.min(1, Math.max(0, weak)),
              strongMagnitude: Math.min(1, Math.max(0, strong)),
            })
            .catch(() => {});
          break;
        }
      }
    } catch {
      // ignore unsupported vibration
    }
  }

  /**
   * Polls keyboard, mouse, and Xbox Gamepad for the current frame.
   */
  poll(dt) {
    // 1. Keyboard axes
    let forward = (this.keys.has('KeyW') ? 1 : 0) - (this.keys.has('KeyS') ? 1 : 0);
    let right = (this.keys.has('KeyD') ? 1 : 0) - (this.keys.has('KeyA') ? 1 : 0);
    let vertical =
      (this.keys.has('Space') ? 1 : 0) -
      (this.keys.has('KeyC') ? 1 : 0);

    let lookX = this._lookDeltaX;
    let lookY = this._lookDeltaY;
    this._lookDeltaX = 0;
    this._lookDeltaY = 0;

    const actions = { ...this._actions };
    this._actions = {};

    // 2. Native Xbox / Standard Gamepad polling
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    let activePad = null;
    let ltAnalog = 0;
    let rtAnalog = 0;
    for (const p of pads) {
      if (p && p.connected) {
        activePad = p;
        break;
      }
    }

    this.gamepadConnected = Boolean(activePad);
    if (activePad) {
      this.gamepadLabel = activePad.id || 'Xbox Controller';
      ltAnalog = activePad.buttons?.[6]?.value || 0;
      rtAnalog = activePad.buttons?.[7]?.value || 0;

      const ls = applyStickDeadzone(activePad.axes[0] || 0, activePad.axes[1] || 0);
      const rs = applyStickDeadzone(activePad.axes[2] || 0, activePad.axes[3] || 0);

      if (Math.abs(ls.x) > 0.01 || Math.abs(ls.y) > 0.01) {
        this.activeDevice = 'gamepad';
        right = THREE.MathUtils.clamp(right + ls.x, -1, 1);
        forward = THREE.MathUtils.clamp(forward - ls.y, -1, 1);
      }

      if (Math.abs(rs.x) > 0.01 || Math.abs(rs.y) > 0.01) {
        this.activeDevice = 'gamepad';
        const stickSpeed = 2.65 * this.lookSensitivity;
        const ySign = this.invertY ? -1 : 1;
        lookX += rs.x * stickSpeed * dt;
        lookY += rs.y * stickSpeed * 0.82 * dt * ySign;
      }

      const btnDown = (idx) => {
        const b = activePad.buttons?.[idx];
        return Boolean(b && (b.pressed || b.value > 0.45));
      };

      const justPressed = (idx) => {
        const cur = btnDown(idx);
        const prev = Boolean(this._prevButtons[idx]);
        return cur && !prev;
      };

      // Hold buttons for vertical trim: A (0) = Ascend, LT (6) = Descend
      const aHeld = btnDown(0);
      const ltVal = activePad.buttons?.[6]?.value || 0;
      if (aHeld || ltVal > 0.15) {
        this.activeDevice = 'gamepad';
        vertical = THREE.MathUtils.clamp(vertical + (aHeld ? 1 : 0) - ltVal, -1, 1);
      }

      if (justPressed(0)) {
        this.activeDevice = 'gamepad';
        if (this.uiModalOpen) {
          actions.uiConfirm = true;
        } else {
          actions.jump = true;
        }
        actions.audioUnlock = true;
      }
      if (justPressed(1)) {
        this.activeDevice = 'gamepad';
        if (this.uiModalOpen) {
          actions.uiCancel = true;
        } else {
          actions.dodge = true;
        }
        actions.audioUnlock = true;
      }
      if (justPressed(3)) {
        this.activeDevice = 'gamepad';
        if (this.uiModalOpen) {
          actions.uiRespec = true;
        } else {
          actions.heal = true;
        }
        actions.audioUnlock = true;
      }
      if (justPressed(10)) {
        // L3 (Left Stick Click) triggers Drone Squad Combo Burst!
        this.activeDevice = 'gamepad';
        actions.droneCombo = true;
        actions.audioUnlock = true;
      }
      if (justPressed(12)) {
        this.activeDevice = 'gamepad';
        actions.dpadUp = true;
        if (!this.uiModalOpen) actions.droneStance = 'vanguard';
      }
      if (justPressed(13)) {
        this.activeDevice = 'gamepad';
        actions.dpadDown = true;
        if (!this.uiModalOpen) actions.droneStance = 'recall';
      }
      if (justPressed(14)) {
        this.activeDevice = 'gamepad';
        actions.dpadLeft = true;
        if (!this.uiModalOpen) actions.droneStance = 'aegis';
      }
      if (justPressed(15)) {
        this.activeDevice = 'gamepad';
        actions.dpadRight = true;
        if (!this.uiModalOpen) actions.droneStance = 'flank';
      }
      if (justPressed(5)) {
        this.activeDevice = 'gamepad';
        if (this.uiModalOpen) {
          actions.uiTabNext = true;
        } else if (btnDown(4)) {
          actions.droneCombo = true;
        } else {
          actions.lightAttack = true;
        }
        actions.audioUnlock = true;
      }
      if (justPressed(7)) {
        this.activeDevice = 'gamepad';
        if (!this.uiModalOpen) actions.heavyAttack = true;
        actions.audioUnlock = true;
      }
      if (justPressed(4)) {
        this.activeDevice = 'gamepad';
        if (this.uiModalOpen) {
          actions.uiTabPrev = true;
        } else {
          actions.parry = true;
        }
        actions.audioUnlock = true;
      }
      if (justPressed(2)) {
        this.activeDevice = 'gamepad';
        if (this.uiModalOpen) {
          actions.uiSecondary = true;
        } else {
          actions.interact = true;
        }
        actions.audioUnlock = true;
      }
      if (justPressed(11)) {
        this.activeDevice = 'gamepad';
        actions.lockOn = true;
      }
      if (justPressed(8)) {
        this.activeDevice = 'gamepad';
        if (btnDown(4)) {
          actions.toggleCodex = true;
        } else {
          actions.toggleHub = true;
        }
      }
      if (justPressed(9)) {
        this.activeDevice = 'gamepad';
        actions.togglePause = true;
      }

      for (let i = 0; i < this._prevButtons.length; i += 1) {
        this._prevButtons[i] = btnDown(i);
      }
    }

    return {
      forward,
      right,
      vertical,
      lookX,
      lookY,
      lt: ltAnalog,
      rt: rtAnalog,
      actions,
      activeDevice: this.activeDevice,
      gamepadConnected: this.gamepadConnected,
      pointerLocked: Boolean(document.pointerLockElement),
    };
  }
}
