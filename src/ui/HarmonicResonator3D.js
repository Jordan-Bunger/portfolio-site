/**
 * 3D Harmonic Resonator — Global Interactive Orbital Audio Control
 *
 * Rendered by SceneManager via a dedicated transparent RenderPass (`clear=false`,
 * `clearDepth=true`) before UnrealBloomPass (hidden by default; toggled via the
 * top-right Music pill dial or `[M]` shortcut).
 *
 * Direct 3D manipulation:
 * - Click central crystal core: toggle Ambient Music On / Off with radial ripple.
 * - Drag / click Outer Ring (Cyan):   Ambient Volume (0%–100%).
 * - Drag / click Middle Ring (Amber): Harmonic Warmth / Filter (0%–100%).
 * - Drag / click Inner Ring (Violet): Harmonic Density & Motifs (0%–100%).
 * - Orbiting satellite beads reflect the active `NAV_HYPEREDGES` trails.
 * - Synced compact readout drawer below provides exact chord/trail info,
 *   ducking/lock indicator, and accessible precision sliders.
 */

import * as THREE from 'three';
import '../styles/ambient-soundtrack.css';
import { ambientSoundtrack } from '../audio/ambientSoundtrack.js';
import { audioEngine, NOTE_FREQUENCIES } from '../services/audioEngine.js';

const ARC_SEGMENTS = 56;
// 270-degree dial sweep: bottom-left (225°) clockwise through top (90°) to bottom-right (-45°)
const DIAL_START_RAD = (225 * Math.PI) / 180;
const DIAL_SWEEP_RAD = (-270 * Math.PI) / 180;

const RING_SPECS = [
  {
    key: 'volume',
    label: 'VOL',
    title: 'Volume',
    radius: 0.96,
    tiltX: 0.12,
    tiltY: -0.08,
    darkColor: 0x38bdf8,
    lightColor: 0x0284c7,
    cssHex: '#38bdf8',
  },
  {
    key: 'warmth',
    label: 'WARM',
    title: 'Warmth / Filter',
    radius: 0.72,
    tiltX: -0.16,
    tiltY: 0.14,
    darkColor: 0xfbbf24,
    lightColor: 0xd97706,
    cssHex: '#fbbf24',
  },
  {
    key: 'density',
    label: 'DENS',
    title: 'Harmonic Density',
    radius: 0.5,
    tiltX: 0.2,
    tiltY: 0.12,
    darkColor: 0xc084fc,
    lightColor: 0x7c3aed,
    cssHex: '#c084fc',
  },
];

function valueToDialAngle(val) {
  const clamped = Math.max(0, Math.min(1, Number(val) || 0));
  return DIAL_START_RAD + clamped * DIAL_SWEEP_RAD;
}

function screenAngleToDialValue(dx, dy) {
  // Screen coords: +dx right, +dy down -> invert dy for math +Y up
  let rad = Math.atan2(-dy, dx);
  // Measure clockwise angular distance from DIAL_START_RAD (225° / -135°)
  let cw = DIAL_START_RAD - rad;
  while (cw < 0) cw += Math.PI * 2;
  while (cw >= Math.PI * 2) cw -= Math.PI * 2;
  // Deadzone at bottom (270°..360°): snap cleanly to nearest endpoint (0 or 1)
  const totalSweep = Math.abs(DIAL_SWEEP_RAD); // 1.5 * PI (270°)
  if (cw > totalSweep) {
    const midDeadzone = totalSweep + (Math.PI * 2 - totalSweep) * 0.5;
    return cw < midDeadzone ? 1 : 0;
  }
  return Math.max(0, Math.min(1, cw / totalSweep));
}

export class HarmonicResonator3D {
  constructor(canvas, { onOpen } = {}) {
    this.canvas = canvas;
    this.onOpen = typeof onOpen === 'function' ? onOpen : null;

    this.scene = new THREE.Scene();
    this.viewportWidth = Math.max(window.innerWidth, 1);
    this.viewportHeight = Math.max(window.innerHeight, 1);
    this.camera = new THREE.PerspectiveCamera(
      46,
      this.viewportWidth / this.viewportHeight,
      0.1,
      40
    );
    this.camera.position.set(0, 0, 8.4);
    this.camera.lookAt(0, 0, 0);

    // Subtle dedicated lighting for the sculptural 3D crystal & beads
    this.scene.add(new THREE.AmbientLight(0xdbeafe, 0.9));
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.35);
    keyLight.position.set(3, 5, 6);
    this.scene.add(keyLight);

    this.rootGroup = new THREE.Group();
    this.rootGroup.visible = false;
    this.scene.add(this.rootGroup);

    this.isOpen = false;
    this.aestheticId = 'midnight';
    this._hoveredTarget = null; // 'core' | 'volume' | 'warmth' | 'density' | null
    this._activeDrag = null; // { key, pointerId }
    this._suppressNextCanvasClick = false;
    this._rippleEnergy = 0;

    this.raycaster = new THREE.Raycaster();
    this._ndc = new THREE.Vector2();
    this._projVec = new THREE.Vector3();
    this._worldPos = new THREE.Vector3();

    this.rings = {};
    this.hitTargets = [];
    this.trailSatellites = [];

    this._buildResonator3D();
    this._buildDrawerDOM();
    this._bindCanvasCaptureEvents();
    this._updateAnchorPosition();

    this._syncFromState(ambientSoundtrack.getState());
    this._unsubAudio = ambientSoundtrack.subscribe((snap) => {
      this._syncFromState(snap);
    });
  }

  _isLightAesthetic() {
    return this.aestheticId === 'atelier-light' || this.aestheticId === 'risograph';
  }

  _buildResonator3D() {
    // 1. Central Harmonic Crystal Core
    this.coreGroup = new THREE.Group();
    this.rootGroup.add(this.coreGroup);

    const coreGeo = new THREE.IcosahedronGeometry(0.28, 1);
    this.coreMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.6,
      roughness: 0.22,
      metalness: 0.25,
      transparent: true,
      opacity: 0.88,
    });
    this.coreMesh = new THREE.Mesh(coreGeo, this.coreMat);
    this.coreGroup.add(this.coreMesh);

    const cageGeo = new THREE.IcosahedronGeometry(0.34, 0);
    this.cageMat = new THREE.LineBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.55,
    });
    this.cageLines = new THREE.LineSegments(new THREE.EdgesGeometry(cageGeo), this.cageMat);
    this.cageLines.raycast = () => {};
    this.coreGroup.add(this.cageLines);

    // Expanding radial pulse ring on core toggle or motif shimmer
    const rippleGeo = new THREE.RingGeometry(0.32, 0.36, 48);
    this.rippleMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      toneMapped: false,
    });
    this.rippleMesh = new THREE.Mesh(rippleGeo, this.rippleMat);
    this.rippleMesh.raycast = () => {};
    this.rootGroup.add(this.rippleMesh);

    const coreHit = new THREE.Mesh(
      new THREE.SphereGeometry(0.36, 12, 12),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
    );
    coreHit.userData.resonatorControl = 'core';
    this.coreGroup.add(coreHit);
    this.hitTargets.push(coreHit);

    // 2. Three Interactive Concentric Orbital Rings (Volume, Warmth, Density)
    for (const spec of RING_SPECS) {
      const group = new THREE.Group();
      group.rotation.set(spec.tiltX, spec.tiltY, 0);
      this.rootGroup.add(group);

      // Subtle background track torus
      const trackGeo = new THREE.TorusGeometry(spec.radius, 0.011, 10, 64);
      const trackMat = new THREE.MeshBasicMaterial({
        color: spec.darkColor,
        transparent: true,
        opacity: 0.24,
        depthWrite: false,
      });
      const trackMesh = new THREE.Mesh(trackGeo, trackMat);
      trackMesh.raycast = () => {};
      group.add(trackMesh);

      // Dynamic active sweep arc (pre-allocated Float32Array -> zero per-frame allocations)
      const arcPositions = new Float32Array((ARC_SEGMENTS + 1) * 3);
      const arcGeo = new THREE.BufferGeometry();
      arcGeo.setAttribute('position', new THREE.BufferAttribute(arcPositions, 3));
      const arcMat = new THREE.LineBasicMaterial({
        color: spec.darkColor,
        transparent: true,
        opacity: 0.95,
      });
      const arcLine = new THREE.Line(arcGeo, arcMat);
      arcLine.raycast = () => {};
      group.add(arcLine);

      // Draggable 3D Orbital Bead Handle
      const beadGroup = new THREE.Group();
      const beadGeo = new THREE.OctahedronGeometry(0.082, 0);
      const beadMat = new THREE.MeshBasicMaterial({
        color: spec.darkColor,
        transparent: true,
        opacity: 0.96,
        toneMapped: false,
      });
      const beadMesh = new THREE.Mesh(beadGeo, beadMat);
      beadGroup.add(beadMesh);

      const beadHaloGeo = new THREE.RingGeometry(0.1, 0.125, 24);
      const beadHaloMat = new THREE.MeshBasicMaterial({
        color: spec.darkColor,
        transparent: true,
        opacity: 0.42,
        side: THREE.DoubleSide,
        depthWrite: false,
        toneMapped: false,
      });
      const beadHalo = new THREE.Mesh(beadHaloGeo, beadHaloMat);
      beadHalo.raycast = () => {};
      beadGroup.add(beadHalo);

      const beadHit = new THREE.Mesh(
        new THREE.SphereGeometry(0.16, 10, 10),
        new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
      );
      beadHit.userData.resonatorControl = spec.key;
      beadGroup.add(beadHit);
      this.hitTargets.push(beadHit);

      group.add(beadGroup);

      // Generous invisible torus hit volume so clicking/dragging anywhere along the ring works
      const ringHit = new THREE.Mesh(
        new THREE.TorusGeometry(spec.radius, 0.1, 8, 36),
        new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
      );
      ringHit.userData.resonatorControl = spec.key;
      group.add(ringHit);
      this.hitTargets.push(ringHit);

      this.rings[spec.key] = {
        spec,
        group,
        trackMat,
        arcGeo,
        arcPositions,
        arcMat,
        beadGroup,
        beadMesh,
        beadMat,
        beadHalo,
        beadHaloMat,
        value: 0.5,
        hoverBlend: 0,
      };
    }

    // 3. Orbiting Hyperedge Trail Satellites (up to 4 trails)
    const satGeo = new THREE.SphereGeometry(0.042, 12, 12);
    for (let i = 0; i < 4; i += 1) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.85,
        toneMapped: false,
      });
      const mesh = new THREE.Mesh(satGeo, mat);
      mesh.visible = false;
      mesh.raycast = () => {};
      this.rootGroup.add(mesh);
      this.trailSatellites.push({
        mesh,
        mat,
        orbitRadius: 1.15 + i * 0.055,
        phase: (i * Math.PI * 2) / 4,
        speed: 0.34 - i * 0.05,
      });
    }
  }

  _buildDrawerDOM() {
    this.drawerEl = document.createElement('aside');
    this.drawerEl.className = 'resonator-drawer';
    this.drawerEl.setAttribute('aria-label', 'Ambient Soundtrack and 3D Harmonic Resonator');
    this.drawerEl.hidden = true;

    this.drawerEl.innerHTML = `
      <div class="resonator-drawer__head">
        <span class="resonator-drawer__eyebrow">3D Harmonic Resonator</span>
        <button type="button" class="resonator-drawer__close" data-action="close" aria-label="Close 3D Harmonic Resonator">ESC · M</button>
      </div>

      <div class="resonator-status-row">
        <button type="button" class="resonator-power-btn" data-action="toggle-music" aria-pressed="false">
          <span class="resonator-power-dot" aria-hidden="true"></span>
          <span data-music-power-label>Music Off</span>
        </button>
        <span class="resonator-badge" data-status-badge>Standby</span>
      </div>

      <div class="resonator-harmony-card">
        <div class="resonator-harmony-card__top">
          <span class="resonator-chord" data-chord-label>Cmaj9 · C3</span>
          <span class="resonator-timbre" data-timbre-label>Sapphire Glass</span>
        </div>
        <div class="resonator-trails" data-trails-row></div>
      </div>

      <div class="resonator-sliders">
        <label class="resonator-slider-row">
          <span class="resonator-slider-head">
            <span class="resonator-slider-label">
              <span class="resonator-ring-swatch" style="background:#38bdf8"></span>
              Outer Ring · Volume
            </span>
            <strong data-val="volume">58%</strong>
          </span>
          <input type="range" class="resonator-range" data-param="volume" min="0" max="100" step="1" value="58" />
        </label>

        <label class="resonator-slider-row">
          <span class="resonator-slider-head">
            <span class="resonator-slider-label">
              <span class="resonator-ring-swatch" style="background:#fbbf24"></span>
              Middle Ring · Warmth / Filter
            </span>
            <strong data-val="warmth">55%</strong>
          </span>
          <input type="range" class="resonator-range resonator-range--warmth" data-param="warmth" min="0" max="100" step="1" value="55" />
        </label>

        <label class="resonator-slider-row">
          <span class="resonator-slider-head">
            <span class="resonator-slider-label">
              <span class="resonator-ring-swatch" style="background:#c084fc"></span>
              Inner Ring · Density
            </span>
            <strong data-val="density">50%</strong>
          </span>
          <input type="range" class="resonator-range resonator-range--density" data-param="density" min="0" max="100" step="1" value="50" />
        </label>
      </div>

      <div class="resonator-drawer__foot">
        <span class="resonator-hint">Drag 3D rings · Click crystal core</span>
        <button type="button" class="resonator-reset-btn" data-action="reset">Reset</button>
      </div>
    `;

    this.drawerEl.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.drawerEl.addEventListener('click', (e) => e.stopPropagation());

    this.drawerEl.querySelector('[data-action="close"]')?.addEventListener('click', () => {
      this.setOpen(false);
    });
    this.drawerEl.querySelector('[data-action="toggle-music"]')?.addEventListener('click', () => {
      this._triggerCoreRipple();
      ambientSoundtrack.toggle({ fromGesture: true });
    });
    this.drawerEl.querySelector('[data-action="reset"]')?.addEventListener('click', () => {
      ambientSoundtrack.resetControls();
    });

    this.drawerEl.querySelectorAll('[data-param]').forEach((input) => {
      input.addEventListener('input', (e) => {
        const key = e.target.dataset.param;
        const val = Number(e.target.value) / 100;
        if (key === 'volume') ambientSoundtrack.setVolume(val);
        else if (key === 'warmth') ambientSoundtrack.setWarmth(val);
        else if (key === 'density') ambientSoundtrack.setDensity(val);
      });
    });

    document.body.appendChild(this.drawerEl);

    // Floating 3D-projected bead readout pill
    this.tagEl = document.createElement('div');
    this.tagEl.className = 'resonator-3d-tag';
    this.tagEl.style.opacity = '0';
    this.tagEl.hidden = true;
    document.body.appendChild(this.tagEl);
  }

  _bindCanvasCaptureEvents() {
    this._onPointerDownCapture = (e) => {
      if (!this.isOpen || !this.canvas || e.target !== this.canvas) return;
      const hitKey = this._raycastControl(e.clientX, e.clientY);
      if (!hitKey) return;

      // Intercept before SpacetimeController camera drag!
      e.stopImmediatePropagation();
      e.preventDefault();
      audioEngine.unlock();

      if (hitKey === 'core') {
        this._suppressNextCanvasClick = true;
        this._triggerCoreRipple();
        const nextOn = ambientSoundtrack.toggle({ fromGesture: true });
        audioEngine.playNote(nextOn ? NOTE_FREQUENCIES.PORTAL : NOTE_FREQUENCIES.BACK, {
          fromGesture: true,
        });
        return;
      }

      this._activeDrag = { key: hitKey, pointerId: e.pointerId };
      this._suppressNextCanvasClick = true;
      this._applyPointerAngleToRing(hitKey, e.clientX, e.clientY);
    };

    this._onPointerMove = (e) => {
      if (!this.isOpen || !this._activeDrag) return;
      if (e.pointerId !== this._activeDrag.pointerId) return;
      this._applyPointerAngleToRing(this._activeDrag.key, e.clientX, e.clientY);
    };

    this._onPointerUp = (e) => {
      if (!this._activeDrag) return;
      if (e.pointerId !== this._activeDrag.pointerId) return;
      this._activeDrag = null;
    };

    this.canvas?.addEventListener('pointerdown', this._onPointerDownCapture, { capture: true });
    window.addEventListener('pointermove', this._onPointerMove, { passive: true });
    window.addEventListener('pointerup', this._onPointerUp, { passive: true });
    window.addEventListener('pointercancel', this._onPointerUp, { passive: true });
  }

  consumeClickSuppression() {
    if (this._suppressNextCanvasClick) {
      this._suppressNextCanvasClick = false;
      return true;
    }
    return false;
  }

  _raycastControl(clientX, clientY) {
    if (!this.isOpen) return null;
    this._ndc.x = (clientX / Math.max(window.innerWidth, 1)) * 2 - 1;
    this._ndc.y = -(clientY / Math.max(window.innerHeight, 1)) * 2 + 1;
    this.raycaster.setFromCamera(this._ndc, this.camera);
    const hits = this.raycaster.intersectObjects(this.hitTargets, false);
    if (hits.length === 0) return null;
    return hits[0].object?.userData?.resonatorControl || null;
  }

  _applyPointerAngleToRing(key, clientX, clientY) {
    this.camera.updateMatrixWorld();
    this.rootGroup.getWorldPosition(this._worldPos);
    this._projVec.copy(this._worldPos).project(this.camera);
    const centerX = (this._projVec.x * 0.5 + 0.5) * window.innerWidth;
    const centerY = (-this._projVec.y * 0.5 + 0.5) * window.innerHeight;
    const val = screenAngleToDialValue(clientX - centerX, clientY - centerY);

    if (key === 'volume') ambientSoundtrack.setVolume(val);
    else if (key === 'warmth') ambientSoundtrack.setWarmth(val);
    else if (key === 'density') ambientSoundtrack.setDensity(val);
  }

  _triggerCoreRipple() {
    this._rippleEnergy = 1.0;
  }

  setOpen(open) {
    const next = Boolean(open);
    if (next === this.isOpen) return;
    this.isOpen = next;
    this.rootGroup.visible = next;
    this.drawerEl.hidden = !next;
    this.tagEl.hidden = !next;
    if (!next) {
      this._activeDrag = null;
      this._hoveredTarget = null;
      this.tagEl.style.opacity = '0';
    } else {
      this._updateAnchorPosition();
      this._syncFromState(ambientSoundtrack.getState());
      this.onOpen?.();
    }
  }

  toggle() {
    this.setOpen(!this.isOpen);
    return this.isOpen;
  }

  setAesthetic(aestheticId = 'midnight') {
    this.aestheticId = aestheticId || 'midnight';
    this._syncRingColors();
  }

  _syncRingColors() {
    const light = this._isLightAesthetic();
    for (const r of Object.values(this.rings)) {
      const hex = light ? r.spec.lightColor : r.spec.darkColor;
      r.trackMat.color.setHex(hex);
      r.trackMat.opacity = light ? 0.34 : 0.24;
      r.arcMat.color.setHex(hex);
      r.beadMat.color.setHex(hex);
      r.beadHaloMat.color.setHex(hex);
    }
    this.cageMat.color.setHex(light ? 0x0f172a : 0x7dd3fc);
    this.cageMat.opacity = light ? 0.42 : 0.55;
  }

  _updateRingGeometry(ring, value) {
    ring.value = value;
    const r = ring.spec.radius;
    const pos = ring.arcPositions;
    const activeSweep = Math.max(0.03, value) * DIAL_SWEEP_RAD;
    for (let i = 0; i <= ARC_SEGMENTS; i += 1) {
      const t = i / ARC_SEGMENTS;
      const angle = DIAL_START_RAD + activeSweep * t;
      pos[i * 3] = Math.cos(angle) * r;
      pos[i * 3 + 1] = Math.sin(angle) * r;
      pos[i * 3 + 2] = 0.012;
    }
    ring.arcGeo.attributes.position.needsUpdate = true;

    const beadAngle = valueToDialAngle(value);
    ring.beadGroup.position.set(Math.cos(beadAngle) * r, Math.sin(beadAngle) * r, 0.02);
  }

  _syncFromState(snap) {
    if (!snap) return;
    const h = snap.harmony || {};

    this._updateRingGeometry(this.rings.volume, snap.volume);
    this._updateRingGeometry(this.rings.warmth, snap.warmth);
    this._updateRingGeometry(this.rings.density, snap.density);

    // Core color follows active hyperedge accent (darkened slightly on light themes)
    const accentColor = new THREE.Color(h.accent || '#38bdf8');
    if (this._isLightAesthetic()) {
      accentColor.multiplyScalar(0.75);
    }
    this.coreMat.color.copy(accentColor);
    this.coreMat.emissive.copy(accentColor);
    this.rippleMat.color.copy(accentColor);

    // Trail satellites mirror active NAV_HYPEREDGES membership
    const trails = Array.isArray(h.trails) ? h.trails : [];
    this.trailSatellites.forEach((sat, idx) => {
      const trail = trails[idx];
      if (trail) {
        sat.mesh.visible = true;
        sat.mat.color.set(trail.accent || '#38bdf8');
      } else {
        sat.mesh.visible = false;
      }
    });

    // Update companion readout DOM
    const powerBtn = this.drawerEl.querySelector('[data-action="toggle-music"]');
    const powerLbl = this.drawerEl.querySelector('[data-music-power-label]');
    const badge = this.drawerEl.querySelector('[data-status-badge]');
    const chordEl = this.drawerEl.querySelector('[data-chord-label]');
    const timbreEl = this.drawerEl.querySelector('[data-timbre-label]');
    const trailsEl = this.drawerEl.querySelector('[data-trails-row]');

    if (powerBtn) {
      powerBtn.classList.toggle('is-on', snap.enabled);
      powerBtn.setAttribute('aria-pressed', String(snap.enabled));
    }
    if (powerLbl) {
      powerLbl.textContent = snap.enabled ? 'Music On' : 'Music Off';
    }
    if (badge) {
      badge.classList.toggle('is-locked', Boolean(snap.enabled && snap.harmonicLocked));
      badge.classList.toggle('is-muted', Boolean(snap.muted));
      if (snap.muted) {
        badge.textContent = 'Master Muted';
      } else if (!snap.enabled) {
        badge.textContent = 'Standby';
      } else if (snap.harmonicLocked) {
        badge.textContent = 'Locked · -11 dB';
      } else {
        badge.textContent = `${h.filterCutoffHz || 900} Hz`;
      }
    }
    if (chordEl) {
      const suffix = h.mathColorTag ? ` · ${h.mathColorTag}` : '';
      chordEl.textContent = `${h.chordLabel || 'Cmaj9'} · ${h.rootNote || 'C3'}${suffix}`;
    }
    if (timbreEl) {
      timbreEl.textContent = h.aestheticTimbreLabel || 'Sapphire Glass';
    }
    if (trailsEl) {
      trailsEl.innerHTML = trails
        .slice(0, 3)
        .map(
          (t) =>
            `<span class="resonator-trail-chip"><span class="resonator-trail-dot" style="background:${t.accent || '#38bdf8'}"></span>${t.name}</span>`
        )
        .join('');
    }

    const setSlider = (key, val) => {
      const pct = Math.round(val * 100);
      const inp = this.drawerEl.querySelector(`[data-param="${key}"]`);
      const out = this.drawerEl.querySelector(`[data-val="${key}"]`);
      if (inp && Number(inp.value) !== pct) inp.value = String(pct);
      if (out) out.textContent = `${pct}%`;
    };
    setSlider('volume', snap.volume);
    setSlider('warmth', snap.warmth);
    setSlider('density', snap.density);
  }

  _updateAnchorPosition() {
    const aspect = this.viewportWidth / Math.max(this.viewportHeight, 1);
    const tanHalfFov = Math.tan(THREE.MathUtils.degToRad(this.camera.fov * 0.5));
    const halfH = this.camera.position.z * tanHalfFov;
    const halfW = halfH * aspect;

    const isNarrow = this.viewportWidth <= 720;
    if (isNarrow) {
      this.rootGroup.position.set(0, halfH * 0.28, 0);
      this.rootGroup.scale.setScalar(0.84);
    } else {
      // Align horizontally with the 312px right-hand drawer (1.75rem + 156px from right edge)
      const rightOffsetPx = 28 + 156;
      const ndcX = 1 - (rightOffsetPx * 2) / Math.max(this.viewportWidth, 1);
      const x = THREE.MathUtils.clamp(ndcX * halfW, -halfW * 0.72, halfW * 0.78);
      const y = halfH * 0.42;
      this.rootGroup.position.set(x, y, 0);
      this.rootGroup.scale.setScalar(this.viewportHeight < 760 ? 0.82 : 0.92);
    }
  }

  resize(width, height) {
    this.viewportWidth = Math.max(width || window.innerWidth, 1);
    this.viewportHeight = Math.max(height || window.innerHeight, 1);
    this.camera.aspect = this.viewportWidth / this.viewportHeight;
    this.camera.updateProjectionMatrix();
    this._updateAnchorPosition();
  }

  update(rawDelta, elapsedTime, mouseNDC) {
    if (!this.isOpen) return false;
    const dt = Math.min(Math.max(rawDelta || 0.016, 0.001), 0.1);
    const telemetry = ambientSoundtrack.getVisualTelemetry();

    // Trigger subtle visual ripple when a generative ambient motif blooms
    if (telemetry.motifPulse > 0.85 && this._rippleEnergy < 0.35) {
      this._rippleEnergy = 0.72;
    }

    // Hover raycasting when not actively dragging
    let hovered = this._activeDrag ? this._activeDrag.key : null;
    if (!hovered && mouseNDC && mouseNDC.x > -2) {
      this.raycaster.setFromCamera(mouseNDC, this.camera);
      const hits = this.raycaster.intersectObjects(this.hitTargets, false);
      if (hits.length > 0) {
        hovered = hits[0].object?.userData?.resonatorControl || null;
      }
    }
    this._hoveredTarget = hovered;

    // Animate crystal core with live audio energy + motif pulse
    const energyBoost = telemetry.isAudible ? telemetry.energy * 0.22 + telemetry.motifPulse * 0.14 : 0;
    const coreHover = hovered === 'core' ? 0.12 : 0;
    const targetCoreScale = 1.0 + energyBoost + coreHover;
    this.coreGroup.scale.lerp(
      this._worldPos.set(targetCoreScale, targetCoreScale, targetCoreScale),
      Math.min(1, dt * 10)
    );
    const spinRate = telemetry.isAudible ? 0.48 + telemetry.density * 0.65 : 0.16;
    this.coreMesh.rotation.y += dt * spinRate;
    this.coreMesh.rotation.x += dt * spinRate * 0.55;
    this.cageLines.rotation.y -= dt * spinRate * 0.65;
    this.coreMat.emissiveIntensity = telemetry.isAudible
      ? 0.65 + telemetry.energy * 1.15 + telemetry.motifPulse * 0.8
      : 0.24;

    // Animate expanding radial ripple
    if (this._rippleEnergy > 0.005) {
      this._rippleEnergy = Math.max(0, this._rippleEnergy - dt * 1.15);
      const progress = 1 - this._rippleEnergy;
      this.rippleMesh.scale.setScalar(1 + progress * 2.4);
      this.rippleMat.opacity = this._rippleEnergy * 0.62;
    } else {
      this.rippleMat.opacity = 0;
    }

    // Animate 3 orbital ring handles
    for (const [key, r] of Object.entries(this.rings)) {
      const isActive = hovered === key || this._activeDrag?.key === key;
      r.hoverBlend += ((isActive ? 1 : 0) - r.hoverBlend) * Math.min(1, dt * 12);
      const beadScale = 1 + r.hoverBlend * 0.36 + (telemetry.isAudible ? telemetry.energy * 0.12 : 0);
      r.beadMesh.scale.setScalar(beadScale);
      r.beadMesh.rotation.y += dt * (0.9 + r.hoverBlend * 1.8);
      r.beadMesh.rotation.x += dt * 0.5;
      r.beadHalo.scale.setScalar(1 + r.hoverBlend * 0.45);
      r.beadHaloMat.opacity = 0.28 + r.hoverBlend * 0.52;
    }

    // Orbit hyperedge trail satellites gently
    for (const sat of this.trailSatellites) {
      if (!sat.mesh.visible) continue;
      const a = sat.phase + elapsedTime * sat.speed * (telemetry.isAudible ? 1.0 : 0.35);
      sat.mesh.position.set(
        Math.cos(a) * sat.orbitRadius,
        Math.sin(a) * sat.orbitRadius * 0.88,
        Math.sin(a * 1.5) * 0.22
      );
    }

    // Update floating 3D-projected tag over hovered/dragged control
    this._updateFloatingTag(hovered, telemetry);

    return Boolean(hovered || this._activeDrag);
  }

  _updateFloatingTag(targetKey, telemetry) {
    if (!targetKey) {
      this.tagEl.style.opacity = '0';
      return;
    }

    this.camera.updateMatrixWorld();
    let labelText = '';
    if (targetKey === 'core') {
      this.coreGroup.getWorldPosition(this._worldPos);
      labelText = telemetry.enabled ? 'CLICK CORE · PAUSE MUSIC' : 'CLICK CORE · PLAY MUSIC';
    } else if (this.rings[targetKey]) {
      const r = this.rings[targetKey];
      r.beadGroup.getWorldPosition(this._worldPos);
      labelText = `${r.spec.label} · ${Math.round(r.value * 100)}%`;
    } else {
      this.tagEl.style.opacity = '0';
      return;
    }

    this._projVec.copy(this._worldPos).project(this.camera);
    const x = THREE.MathUtils.clamp(
      (this._projVec.x * 0.5 + 0.5) * window.innerWidth,
      74,
      window.innerWidth - 74
    );
    const y = THREE.MathUtils.clamp(
      (-this._projVec.y * 0.5 + 0.5) * window.innerHeight - 28,
      58,
      window.innerHeight - 48
    );

    this.tagEl.textContent = labelText;
    this.tagEl.style.opacity = '1';
    this.tagEl.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%)`;
  }

  dispose() {
    this._unsubAudio?.();
    this.canvas?.removeEventListener('pointerdown', this._onPointerDownCapture, { capture: true });
    window.removeEventListener('pointermove', this._onPointerMove);
    window.removeEventListener('pointerup', this._onPointerUp);
    window.removeEventListener('pointercancel', this._onPointerUp);
    if (this.drawerEl?.parentNode) this.drawerEl.parentNode.removeChild(this.drawerEl);
    if (this.tagEl?.parentNode) this.tagEl.parentNode.removeChild(this.tagEl);
  }
}
