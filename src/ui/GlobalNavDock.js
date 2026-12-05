/**
 * Persistent Global 3D Navigation Dock (← BACK · HISTORY · FORWARD →)
 *
 * Rendered by SceneManager via a dedicated transparent RenderPass (`clear=false`,
 * `clearDepth=true`) before UnrealBloomPass so it remains persistently visible,
 * bloom-lit, and unobstructed across EVERY scene (including Home) without ever
 * leaking into HomeCube's off-screen portal render targets.
 *
 * Idempotency:
 * - On initial Home load with no history, clicking Back or Forward is a safe no-op
 *   with a gentle visual pulse and dimmed state.
 */

import * as THREE from 'three';
import { audioEngine, NOTE_FREQUENCIES } from '../services/audioEngine.js';
import { navigationHistory } from '../services/navigationHistory.js';
import { subscribeLocale, t } from '../services/i18n.js';

const BACK_ACTIVE_COLOR = new THREE.Color(0.95, 0.24, 0.3);
const BACK_HOVER_COLOR = new THREE.Color(1.9, 0.44, 0.48);
const BACK_IDLE_DISABLED = new THREE.Color(0.36, 0.16, 0.2);

const FWD_ACTIVE_COLOR = new THREE.Color(0.18, 0.86, 1.0);
const FWD_HOVER_COLOR = new THREE.Color(0.45, 1.85, 2.2);
const FWD_IDLE_DISABLED = new THREE.Color(0.15, 0.28, 0.36);

const HIST_IDLE_COLOR = new THREE.Color(0.75, 0.65, 1.0);
const HIST_HOVER_COLOR = new THREE.Color(1.45, 1.25, 2.1);

export class GlobalNavDock {
  constructor({ onBack, onForward, onHistory } = {}) {
    this.onBack = typeof onBack === 'function' ? onBack : null;
    this.onForward = typeof onForward === 'function' ? onForward : null;
    this.onHistory = typeof onHistory === 'function' ? onHistory : null;

    this.scene = new THREE.Scene();
    this.viewportWidth = Math.max(window.innerWidth, 1);
    this.viewportHeight = Math.max(window.innerHeight, 1);
    this.camera = new THREE.PerspectiveCamera(
      50,
      this.viewportWidth / this.viewportHeight,
      0.1,
      40
    );
    this.camera.position.set(0, 0, 8);
    this.camera.lookAt(0, 0, 0);

    this.rootGroup = new THREE.Group();
    this.scene.add(this.rootGroup);

    this.raycaster = new THREE.Raycaster();
    this._projVec = new THREE.Vector3();
    this._worldPos = new THREE.Vector3();

    this.visible = true;
    this.hoveredAction = null;
    this._hoveredLabelAction = null;
    this._historySnap = navigationHistory.getSnapshot();
    this._unsubHistory = navigationHistory.subscribe((snap) => {
      this._historySnap = snap;
      this._syncLabelsText();
    });
    this._unsubLocale = subscribeLocale(() => {
      this._syncLabelsText();
    });

    this.buttons = {};
    this.hitTargets = [];

    this._buildButtons();
    this._buildLabels();
    this._updateDockPosition();
    this._syncLabelsText();
  }

  _createButtonNode({
    action,
    geometry,
    edgeColor,
    baseColor,
    posX,
    hitRadius = 0.44,
  }) {
    const group = new THREE.Group();
    group.position.set(posX, 0, 0);

    const meshMat = new THREE.MeshBasicMaterial({
      color: baseColor.clone(),
      transparent: true,
      opacity: 0.92,
      toneMapped: false,
    });
    const mesh = new THREE.Mesh(geometry, meshMat);
    group.add(mesh);

    const edgeMat = new THREE.LineBasicMaterial({
      color: edgeColor,
      transparent: true,
      opacity: 0.65,
    });
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geometry), edgeMat);
    edges.scale.setScalar(1.015);
    edges.raycast = () => {};
    mesh.add(edges);

    const hitMesh = new THREE.Mesh(
      new THREE.SphereGeometry(hitRadius, 12, 12),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
    );
    hitMesh.userData.navAction = action;
    group.add(hitMesh);

    this.rootGroup.add(group);
    this.hitTargets.push(hitMesh);

    return {
      action,
      group,
      mesh,
      meshMat,
      edgeMat,
      hitMesh,
      hoverBlend: 0,
      pulse: 0,
      scale: 1,
      labelEl: null,
    };
  }

  _buildButtons() {
    // 1. Back Octahedron (Left)
    this.buttons.back = this._createButtonNode({
      action: 'back',
      geometry: new THREE.OctahedronGeometry(0.24, 0),
      edgeColor: 0xfca5a5,
      baseColor: BACK_IDLE_DISABLED,
      posX: -1.25,
    });

    // 2. History Timeline Crystal (Center)
    this.buttons.history = this._createButtonNode({
      action: 'history',
      geometry: new THREE.OctahedronGeometry(0.18, 0),
      edgeColor: 0xc4b5fd,
      baseColor: HIST_IDLE_COLOR,
      posX: 0,
      hitRadius: 0.36,
    });
    // Add subtle orbital ring around History crystal
    const ringGeo = new THREE.TorusGeometry(0.27, 0.012, 8, 40);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xa78bfa,
      transparent: true,
      opacity: 0.48,
      toneMapped: false,
    });
    this.historyRing = new THREE.Mesh(ringGeo, ringMat);
    this.historyRing.rotation.x = Math.PI * 0.38;
    this.buttons.history.group.add(this.historyRing);

    // 3. Forward Octahedron (Right)
    this.buttons.forward = this._createButtonNode({
      action: 'forward',
      geometry: new THREE.OctahedronGeometry(0.24, 0),
      edgeColor: 0x67e8f9,
      baseColor: FWD_IDLE_DISABLED,
      posX: 1.25,
    });

    // Subtle horizontal connector bar uniting the 3 persistent nav geometries
    const barGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-0.92, 0, 0),
      new THREE.Vector3(-0.32, 0, 0),
      new THREE.Vector3(0.32, 0, 0),
      new THREE.Vector3(0.92, 0, 0),
    ]);
    const barMat = new THREE.LineBasicMaterial({
      color: 0x475569,
      transparent: true,
      opacity: 0.45,
    });
    this.connectorLines = new THREE.LineSegments(barGeo, barMat);
    this.rootGroup.add(this.connectorLines);
  }

  _canBackAction(snap = this._historySnap) {
    if (!snap) return false;
    const isHome = snap.current?.sceneName === 'Home';
    return Boolean(snap.canGoBack || (snap.current && !isHome));
  }

  _buildLabels() {
    this.labelsLayer = document.createElement('div');
    this.labelsLayer.className = 'nav-dock-labels';

    const specs = [
      { key: 'back', cls: 'nav-dock-label nav-dock-label--back', text: '← BACK' },
      { key: 'history', cls: 'nav-dock-label nav-dock-label--history', text: 'HISTORY' },
      { key: 'forward', cls: 'nav-dock-label nav-dock-label--forward', text: 'FORWARD →' },
    ];

    for (const s of specs) {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = s.cls;
      el.textContent = s.text;
      el.addEventListener('mouseenter', () => {
        this._hoveredLabelAction = s.key;
      });
      el.addEventListener('mouseleave', () => {
        if (this._hoveredLabelAction === s.key) {
          this._hoveredLabelAction = null;
        }
      });
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        this._triggerAction(s.key);
      });
      this.labelsLayer.appendChild(el);
      this.buttons[s.key].labelEl = el;
    }

    document.body.appendChild(this.labelsLayer);
  }

  _syncLabelsText() {
    const snap = this._historySnap;
    const isHome = snap.current?.sceneName === 'Home';
    const isHistory = snap.current?.sceneName === 'History';
    const canBack = this._canBackAction(snap);
    const isCompact = this.viewportWidth <= 640;

    const backEl = this.buttons.back?.labelEl;
    if (backEl) {
      if (snap.canGoBack) {
        const prevName = snap.previous?.sceneName;
        const localizedPrev = prevName ? t(`scene.${prevName}.title`, null, String(prevName).toUpperCase()) : '';
        backEl.textContent = isCompact
          ? t('nav.back')
          : prevName === 'Home'
            ? t('nav.homeEsc')
            : `← ${localizedPrev}`;
        backEl.classList.remove('is-disabled');
      } else {
        backEl.textContent = isHome ? t('nav.back') : isCompact ? t('nav.home') : t('nav.homeEsc');
        backEl.classList.toggle('is-disabled', !canBack);
      }
      backEl.disabled = !canBack;
    }

    const histEl = this.buttons.history?.labelEl;
    if (histEl) {
      const stepStr = snap.length > 0 ? `${snap.cursor + 1}/${snap.length}` : '1/1';
      histEl.textContent = isHistory
        ? isCompact
          ? t('nav.historyOpenShort')
          : t('nav.historyOpen')
        : isCompact
          ? `${t('nav.historyShort')} ${stepStr}`
          : `${t('nav.history')} (${stepStr})`;
      histEl.classList.toggle('is-active', isHistory);
    }

    const fwdEl = this.buttons.forward?.labelEl;
    if (fwdEl) {
      if (snap.canGoForward) {
        const nextName = snap.next?.sceneName;
        const localizedNext = nextName ? t(`scene.${nextName}.title`, null, String(nextName).toUpperCase()) : '';
        fwdEl.textContent = isCompact
          ? t('nav.forwardShort')
          : `${localizedNext} →`;
        fwdEl.classList.remove('is-disabled');
      } else {
        fwdEl.textContent = isCompact ? t('nav.forwardShort') : t('nav.forward');
        fwdEl.classList.add('is-disabled');
      }
      fwdEl.disabled = !snap.canGoForward;
    }
  }

  _updateDockPosition() {
    const aspect = Math.max(this.viewportWidth / Math.max(this.viewportHeight, 1), 0.35);
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();

    const tanHalfFov = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const visibleHalfH = this.camera.position.z * tanHalfFov;
    const isCompact = this.viewportWidth <= 780;

    // Position consistently near bottom-center leaving clean clearance for pill labels & mobile bottom sheets
    this.rootGroup.position.set(0, -visibleHalfH * (isCompact ? 0.84 : 0.79), 0);
    const scale = isCompact ? 0.76 : 0.96;
    this.rootGroup.scale.setScalar(scale);

    const sideX = isCompact ? 1.05 : 1.25;
    if (this.buttons.back?.group) this.buttons.back.group.position.x = -sideX;
    if (this.buttons.forward?.group) this.buttons.forward.group.position.x = sideX;
    if (this.connectorLines) {
      this.connectorLines.scale.x = isCompact ? 0.8 : 1.0;
    }
    this._syncLabelsText();
  }

  resize(width, height) {
    this.viewportWidth = Math.max(width || window.innerWidth, 1);
    this.viewportHeight = Math.max(height || window.innerHeight, 1);
    this._updateDockPosition();
    this._updateLabelsPositions();
  }

  setVisible(visible) {
    this.visible = Boolean(visible);
    this.rootGroup.visible = this.visible;
    if (this.labelsLayer) {
      this.labelsLayer.hidden = !this.visible;
    }
    if (!this.visible) {
      this.hoveredAction = null;
    }
  }

  _updateLabelsPositions() {
    if (!this.visible || !this.labelsLayer) return;
    this.camera.updateMatrixWorld();

    const width = window.innerWidth;
    const height = window.innerHeight;
    const isCompact = this.viewportWidth <= 780;
    const offsetY = isCompact ? -0.34 : -0.4;
    const margin = 10;

    for (const btn of Object.values(this.buttons)) {
      const el = btn.labelEl;
      if (!el) continue;
      btn.group.getWorldPosition(this._worldPos);
      this._projVec.set(this._worldPos.x, this._worldPos.y + offsetY, this._worldPos.z);
      this._projVec.project(this.camera);

      const rawX = (this._projVec.x * 0.5 + 0.5) * width;
      const halfElW = Math.min(el.offsetWidth || 72, width * 0.34) * 0.5;
      const x = THREE.MathUtils.clamp(rawX, halfElW + margin, width - halfElW - margin);
      const rawY = (-this._projVec.y * 0.5 + 0.5) * height;
      const y = THREE.MathUtils.clamp(rawY, 48, height - 34);
      el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, 0)`;
    }
  }

  /**
   * Raycasts the persistent 3D nav dock; returns hovered action string or null.
   */
  hitTest(mouseNdc) {
    if (!this.visible || !mouseNdc) return null;
    this.raycaster.setFromCamera(mouseNdc, this.camera);
    const hits = this.raycaster.intersectObjects(this.hitTargets, false);
    if (hits.length > 0) {
      return hits[0].object.userData?.navAction || null;
    }
    return null;
  }

  _triggerAction(action) {
    if (!action) return false;

    audioEngine.unlock();
    const btn = this.buttons[action];
    if (btn) btn.pulse = 1.0;

    if (action === 'back') {
      if (this._canBackAction()) {
        audioEngine.playNote(NOTE_FREQUENCIES.BACK, { fromGesture: true });
        this.onBack?.();
      }
      // Strictly idempotent when already on initial Home with no prior history
      return true;
    }

    if (action === 'forward') {
      if (this._historySnap.canGoForward) {
        audioEngine.playNote(NOTE_FREQUENCIES.FORWARD, { fromGesture: true });
        this.onForward?.();
      }
      // Strictly idempotent when no forward history
      return true;
    }

    if (action === 'history') {
      audioEngine.playNote(NOTE_FREQUENCIES.HISTORY, { fromGesture: true });
      this.onHistory?.();
      return true;
    }

    return false;
  }

  /**
   * Handles click on the persistent 3D nav dock. Returns true if consumed.
   */
  handleClick(mouseNdc) {
    const action = this.hitTest(mouseNdc);
    if (!action) return false;
    return this._triggerAction(action);
  }

  update(dt, mouseNdc, canInteract = true) {
    if (!this.visible) return false;

    const safeDt = Math.min(Math.max(dt || 0.016, 0), 0.1);
    const prevHover = this.hoveredAction;
    this.hoveredAction = canInteract ? this._hoveredLabelAction || this.hitTest(mouseNdc) : null;
    const canBack = this._canBackAction();

    if (this.hoveredAction && this.hoveredAction !== prevHover) {
      const freq =
        this.hoveredAction === 'back'
          ? NOTE_FREQUENCIES.BACK
          : this.hoveredAction === 'forward'
          ? NOTE_FREQUENCIES.FORWARD
          : NOTE_FREQUENCIES.HISTORY;
      const enabled =
        this.hoveredAction === 'history' ||
        (this.hoveredAction === 'back' && canBack) ||
        (this.hoveredAction === 'forward' && this._historySnap.canGoForward);
      if (enabled) {
        audioEngine.playNote(freq);
      }
    }

    const blendStep = Math.min(1, safeDt * 10);
    const snap = this._historySnap;

    const specs = [
      {
        btn: this.buttons.back,
        enabled: canBack,
        activeColor: BACK_ACTIVE_COLOR,
        hoverColor: BACK_HOVER_COLOR,
        disabledColor: BACK_IDLE_DISABLED,
        spinDir: 1,
      },
      {
        btn: this.buttons.history,
        enabled: true,
        activeColor: HIST_IDLE_COLOR,
        hoverColor: HIST_HOVER_COLOR,
        disabledColor: HIST_IDLE_COLOR,
        spinDir: -0.7,
      },
      {
        btn: this.buttons.forward,
        enabled: snap.canGoForward,
        activeColor: FWD_ACTIVE_COLOR,
        hoverColor: FWD_HOVER_COLOR,
        disabledColor: FWD_IDLE_DISABLED,
        spinDir: -1,
      },
    ];

    for (const s of specs) {
      const { btn, enabled, activeColor, hoverColor, disabledColor, spinDir } = s;
      const isHovered = this.hoveredAction === btn.action;
      btn.hoverBlend += ((isHovered ? 1 : 0) - btn.hoverBlend) * blendStep;
      btn.pulse = Math.max(0, btn.pulse - safeDt * 2.8);

      const spinBoost = enabled ? 0.85 + btn.hoverBlend * 2.4 : 0.28 + btn.hoverBlend * 0.4;
      btn.mesh.rotation.y += safeDt * spinBoost * spinDir;
      btn.mesh.rotation.x += safeDt * (0.2 + btn.hoverBlend * 0.9);

      const targetScale = (enabled ? 1.0 + btn.hoverBlend * 0.36 : 0.86 + btn.hoverBlend * 0.08) + btn.pulse * 0.22;
      btn.scale += (targetScale - btn.scale) * Math.min(1, safeDt * 11);
      btn.mesh.scale.setScalar(btn.scale);

      if (enabled) {
        btn.meshMat.color.copy(activeColor).lerp(hoverColor, btn.hoverBlend);
        btn.meshMat.opacity = 0.92;
        btn.edgeMat.opacity = 0.56 + btn.hoverBlend * 0.42;
      } else {
        btn.meshMat.color.copy(disabledColor);
        btn.meshMat.opacity = 0.42 + btn.hoverBlend * 0.14;
        btn.edgeMat.opacity = 0.24 + btn.hoverBlend * 0.16;
      }

      btn.labelEl?.classList.toggle('is-hovered', isHovered && enabled);
    }

    if (this.historyRing) {
      this.historyRing.rotation.z += safeDt * 0.9;
    }

    this._updateLabelsPositions();
    return Boolean(this.hoveredAction);
  }

  dispose() {
    this._unsubHistory?.();
    if (this.labelsLayer && this.labelsLayer.parentNode) {
      this.labelsLayer.parentNode.removeChild(this.labelsLayer);
    }
  }
}
