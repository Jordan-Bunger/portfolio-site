/**
 * 3D Interactive Synthesizer & DJ Deck (Evolved HarmonicResonator3D — P3 + P7)
 *
 * Rendered by SceneManager via a dedicated transparent RenderPass (`clear=false`,
 * `clearDepth=true`) before UnrealBloomPass (hidden by default; toggled via the
 * top-right Music pill dial or `[M]` shortcut).
 *
 * Direct 3D manipulation:
 * - Click central crystal core: toggle Music On / Off with radial beat-synced ripple.
 * - Drag / click 3 Concentric Orbital Rings (mode-aware):
 *     * Ambient Mode:  Outer = Volume, Middle = Cutoff/Warmth, Inner = Density
 *     * Rhythmic Mode: Outer = BPM (55–160), Middle = Cutoff (180–5200 Hz), Inner = Resonance Q (0.5–8.5)
 * - Click 4 Perimeter 3D Tactile Modulation Pads:
 *     * Top-Left:     SWEEP  (resonant filter lift)
 *     * Top-Right:    STUT   (16th-note beat stutter)
 *     * Bottom-Left:  ARP+   (scale-locked shimmer arpeggio burst)
 *     * Bottom-Right: DROP   (momentary beat breakdown & shimmer lift)
 * - 16-step luminous sequencer orbit ring pulses in lockstep with rhythmic beats.
 * - Synced 3-Tab Companion Drawer (`Deck · Mix · AI Steer`) provides precision sliders,
 *   groove/arp selectors, 4-stem crossfader (Sub / Pad / Groove / Shimmer), copyright-safe
 *   natural-language mood steering, and curated vibe chips across all 8 aesthetics & 8 locales.
 */

import * as THREE from 'three';
import '../styles/ambient-soundtrack.css';
import { ambientSoundtrack } from '../audio/ambientSoundtrack.js';
import { audioEngine, NOTE_FREQUENCIES } from '../services/audioEngine.js';
import { a11yService } from '../services/a11yService.js';
import { achievements } from '../services/achievements.js';
import { subscribeLocale, t } from '../services/i18n.js';
import { navigatorTools } from '../services/navigatorTools.js';
import {
  ARP_PATTERN_IDS,
  CURATED_VIBE_PRESETS,
  GROOVE_IDS,
  GROOVE_PATTERNS,
  ROOT_NOTES,
  SCALE_DEFINITIONS,
  SCALE_IDS,
  STEM_KEYS,
  bpmToNormalized,
  cutoffHzToNormalized,
  filterQToNormalized,
  normalizedToBpm,
  normalizedToCutoffHz,
  normalizedToFilterQ,
} from '../math/soundtrackPatch.js';

const ARC_SEGMENTS = 56;
const DIAL_START_RAD = (225 * Math.PI) / 180;
const DIAL_SWEEP_RAD = (-270 * Math.PI) / 180;

const RING_SPECS = [
  {
    key: 'outer',
    radius: 0.96,
    tiltX: 0.12,
    tiltY: -0.08,
    darkColor: 0x38bdf8,
    lightColor: 0x0284c7,
  },
  {
    key: 'middle',
    radius: 0.72,
    tiltX: -0.16,
    tiltY: 0.14,
    darkColor: 0xfbbf24,
    lightColor: 0xd97706,
  },
  {
    key: 'inner',
    radius: 0.5,
    tiltX: 0.2,
    tiltY: 0.12,
    darkColor: 0xc084fc,
    lightColor: 0x7c3aed,
  },
];

const PAD_SPECS = [
  {
    id: 'sweep',
    shortLabel: 'SWEEP',
    labelKey: 'synth.pad.sweep',
    fallbackLabel: 'Filter Sweep',
    pos: [-1.18, 0.86, 0.08],
    darkColor: 0x38bdf8,
    lightColor: 0x0284c7,
  },
  {
    id: 'stutter',
    shortLabel: 'STUT',
    labelKey: 'synth.pad.stutter',
    fallbackLabel: 'Beat Stutter',
    pos: [1.18, 0.86, 0.08],
    darkColor: 0xfb7185,
    lightColor: 0xe11d48,
  },
  {
    id: 'arpBurst',
    shortLabel: 'ARP+',
    labelKey: 'synth.pad.arpBurst',
    fallbackLabel: 'Arp Burst',
    pos: [-1.18, -0.86, 0.08],
    darkColor: 0xc084fc,
    lightColor: 0x7c3aed,
  },
  {
    id: 'drop',
    shortLabel: 'DROP',
    labelKey: 'synth.pad.drop',
    fallbackLabel: 'Beat Drop',
    pos: [1.18, -0.86, 0.08],
    darkColor: 0xfbbf24,
    lightColor: 0xd97706,
  },
];

const ARP_LABELS = {
  off: 'Off',
  up: 'Up',
  down: 'Down',
  updown: 'Up/Dn',
  orbital: 'Orbital',
  'chord-stab': 'Stabs',
};

function valueToDialAngle(val) {
  const clamped = Math.max(0, Math.min(1, Number(val) || 0));
  return DIAL_START_RAD + clamped * DIAL_SWEEP_RAD;
}

function screenAngleToDialValue(dx, dy) {
  let rad = Math.atan2(-dy, dx);
  let cw = DIAL_START_RAD - rad;
  while (cw < 0) cw += Math.PI * 2;
  while (cw >= Math.PI * 2) cw -= Math.PI * 2;
  const totalSweep = Math.abs(DIAL_SWEEP_RAD);
  if (cw > totalSweep) {
    const midDeadzone = totalSweep + (Math.PI * 2 - totalSweep) * 0.5;
    return cw < midDeadzone ? 1 : 0;
  }
  return Math.max(0, Math.min(1, cw / totalSweep));
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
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
    this.camera.position.set(0, 0, 8.6);
    this.camera.lookAt(0, 0, 0);

    this.scene.add(new THREE.AmbientLight(0xdbeafe, 0.92));
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.35);
    keyLight.position.set(3, 5, 6);
    this.scene.add(keyLight);

    this.rootGroup = new THREE.Group();
    this.rootGroup.visible = false;
    this.scene.add(this.rootGroup);

    this.isOpen = false;
    this.activeTab = 'deck'; // 'deck' | 'mix' | 'steer'
    this.aestheticId = 'midnight';
    this._hoveredTarget = null; // 'core' | 'outer' | 'middle' | 'inner' | 'pad:<id>' | null
    this._activeDrag = null; // { key, pointerId }
    this._suppressNextCanvasClick = false;
    this._rippleEnergy = 0;
    this._steerBusy = false;
    this._steerFeedback = null;
    this._lastState = ambientSoundtrack.getState();

    this.raycaster = new THREE.Raycaster();
    this._ndc = new THREE.Vector2();
    this._projVec = new THREE.Vector3();
    this._worldPos = new THREE.Vector3();

    this.rings = {};
    this.pads = {};
    this.stepBeads = [];
    this.hitTargets = [];
    this.trailSatellites = [];

    this._buildResonator3D();
    this._buildDrawerDOM();
    this._bindCanvasCaptureEvents();
    this._updateAnchorPosition();

    this._syncFromState(this._lastState);
    this._unsubAudio = ambientSoundtrack.subscribe((snap) => {
      this._lastState = snap;
      this._syncFromState(snap);
    });
    this._unsubLocale = subscribeLocale(() => {
      this._applyLocaleText();
      this._syncFromState(this._lastState);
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
      opacity: 0.9,
    });
    this.coreMesh = new THREE.Mesh(coreGeo, this.coreMat);
    this.coreGroup.add(this.coreMesh);

    const cageGeo = new THREE.IcosahedronGeometry(0.35, 0);
    this.cageMat = new THREE.LineBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.55,
    });
    this.cageLines = new THREE.LineSegments(new THREE.EdgesGeometry(cageGeo), this.cageMat);
    this.cageLines.raycast = () => {};
    this.coreGroup.add(this.cageLines);

    const rippleGeo = new THREE.RingGeometry(0.32, 0.365, 48);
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

    // 2. Three Interactive Concentric Orbital Rings (Mode-Aware)
    for (const spec of RING_SPECS) {
      const group = new THREE.Group();
      group.rotation.set(spec.tiltX, spec.tiltY, 0);
      this.rootGroup.add(group);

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

    // 3. 16-Step Rhythmic Sequencer Halo Ring (visible in Rhythmic Mode)
    this.stepRingGroup = new THREE.Group();
    this.stepRingGroup.visible = false;
    this.rootGroup.add(this.stepRingGroup);

    const stepGeo = new THREE.BoxGeometry(0.042, 0.042, 0.042);
    for (let i = 0; i < 16; i += 1) {
      const angle = Math.PI * 0.5 - (i / 16) * Math.PI * 2;
      const isQuarter = i % 4 === 0;
      const mat = new THREE.MeshBasicMaterial({
        color: isQuarter ? 0x38bdf8 : 0x94a3b8,
        transparent: true,
        opacity: isQuarter ? 0.58 : 0.3,
        toneMapped: false,
      });
      const mesh = new THREE.Mesh(stepGeo, mat);
      mesh.position.set(Math.cos(angle) * 1.12, Math.sin(angle) * 1.12, -0.04);
      mesh.rotation.z = angle;
      mesh.raycast = () => {};
      this.stepRingGroup.add(mesh);
      this.stepBeads.push({ mesh, mat, isQuarter });
    }

    // 4. Four Tactile 3D Perimeter Modulation Pads (Sweep / Stutter / Arp+ / Drop)
    const padGeo = new THREE.BoxGeometry(0.24, 0.16, 0.07);
    const padEdgeGeo = new THREE.EdgesGeometry(padGeo);
    for (const spec of PAD_SPECS) {
      const padGroup = new THREE.Group();
      padGroup.position.set(spec.pos[0], spec.pos[1], spec.pos[2]);
      this.rootGroup.add(padGroup);

      const mat = new THREE.MeshStandardMaterial({
        color: spec.darkColor,
        emissive: spec.darkColor,
        emissiveIntensity: 0.25,
        roughness: 0.28,
        metalness: 0.35,
        transparent: true,
        opacity: 0.55,
      });
      const mesh = new THREE.Mesh(padGeo, mat);
      mesh.raycast = () => {};
      padGroup.add(mesh);

      const edgeMat = new THREE.LineBasicMaterial({
        color: spec.darkColor,
        transparent: true,
        opacity: 0.85,
      });
      const edges = new THREE.LineSegments(padEdgeGeo, edgeMat);
      edges.raycast = () => {};
      padGroup.add(edges);

      const hit = new THREE.Mesh(
        new THREE.SphereGeometry(0.22, 10, 10),
        new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
      );
      hit.userData.resonatorControl = `pad:${spec.id}`;
      padGroup.add(hit);
      this.hitTargets.push(hit);

      this.pads[spec.id] = {
        spec,
        group: padGroup,
        mesh,
        mat,
        edgeMat,
        active: false,
        pressBlend: 0,
      };
    }

    // 5. Orbiting Hyperedge Trail Satellites (up to 4 trails)
    const satGeo = new THREE.SphereGeometry(0.04, 12, 12);
    for (let i = 0; i < 4; i += 1) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.82,
        toneMapped: false,
      });
      const mesh = new THREE.Mesh(satGeo, mat);
      mesh.visible = false;
      mesh.raycast = () => {};
      this.rootGroup.add(mesh);
      this.trailSatellites.push({
        mesh,
        mat,
        orbitRadius: 1.24 + i * 0.05,
        phase: (i * Math.PI * 2) / 4,
        speed: 0.34 - i * 0.05,
      });
    }
  }

  _buildDrawerDOM() {
    this.drawerEl = document.createElement('aside');
    this.drawerEl.className = 'resonator-drawer';
    this.drawerEl.setAttribute('aria-label', t('synth.ariaLabel', null, '3D Interactive Synthesizer & DJ Deck'));
    this.drawerEl.hidden = true;

    const grooveOptionsHtml = GROOVE_IDS.map((id) => {
      const label = GROOVE_PATTERNS[id]?.label || id;
      return `<button type="button" class="synth-chip" data-groove="${id}">${escapeHtml(label)}</button>`;
    }).join('');

    const arpOptionsHtml = ARP_PATTERN_IDS.map(
      (id) =>
        `<button type="button" class="synth-chip" data-arp="${id}">${escapeHtml(ARP_LABELS[id] || id)}</button>`
    ).join('');

    const rootOptionsHtml = ROOT_NOTES.map(
      (note) => `<option value="${escapeHtml(note)}">${escapeHtml(note)}</option>`
    ).join('');

    const scaleOptionsHtml = SCALE_IDS.map(
      (id) =>
        `<option value="${escapeHtml(id)}">${escapeHtml(SCALE_DEFINITIONS[id]?.label || id)}</option>`
    ).join('');

    const padButtonsHtml = PAD_SPECS.map(
      (p) => `
        <button type="button" class="synth-fx-pad synth-fx-pad--${p.id}" data-fx-pad="${p.id}" aria-pressed="false">
          <span class="synth-fx-pad__code">${p.shortLabel}</span>
          <span class="synth-fx-pad__name" data-i18n="${p.labelKey}">${escapeHtml(t(p.labelKey, null, p.fallbackLabel))}</span>
        </button>
      `
    ).join('');

    const stemRowsHtml = STEM_KEYS.map(
      (stemKey) => `
        <label class="resonator-slider-row">
          <span class="resonator-slider-head">
            <span class="resonator-slider-label">
              <span class="resonator-ring-swatch synth-swatch--${stemKey}"></span>
              <span data-i18n="synth.stem.${stemKey}">${escapeHtml(t(`synth.stem.${stemKey}`, null, stemKey.toUpperCase()))}</span>
            </span>
            <strong data-stem-val="${stemKey}">75%</strong>
          </span>
          <input type="range" class="resonator-range synth-range--${stemKey}" data-stem="${stemKey}" min="0" max="100" step="1" value="75" />
        </label>
      `
    ).join('');

    const presetChipsHtml = CURATED_VIBE_PRESETS.map(
      (preset) => `
        <button type="button" class="synth-vibe-chip" data-vibe-preset="${preset.id}">
          <span>${escapeHtml(preset.patch.label)}</span>
          <small>${preset.patch.mode === 'rhythmic' ? `${preset.patch.bpm}` : 'AMB'}</small>
        </button>
      `
    ).join('');

    this.drawerEl.innerHTML = `
      <div class="resonator-drawer__head">
        <span class="resonator-drawer__eyebrow" data-i18n="synth.title">3D Synth / DJ Deck</span>
        <div class="resonator-head-actions">
          <div class="synth-mode-switch" role="group" aria-label="Deck Mode">
            <button type="button" class="synth-mode-btn is-active" data-deck-mode="ambient" data-i18n="synth.mode.ambient">Ambient</button>
            <button type="button" class="synth-mode-btn" data-deck-mode="rhythmic" data-i18n="synth.mode.rhythmic">Rhythmic</button>
          </div>
          <button type="button" class="resonator-drawer__close" data-action="close" aria-label="Close 3D Synth Deck">ESC · M</button>
        </div>
      </div>

      <div class="resonator-status-row">
        <button type="button" class="resonator-power-btn" data-action="toggle-music" aria-pressed="false">
          <span class="resonator-power-dot" aria-hidden="true"></span>
          <span data-music-power-label>Music Off</span>
        </button>
        <div class="resonator-status-right">
          <button type="button" class="synth-follow-btn is-following" data-action="toggle-follow" aria-pressed="true" data-follow-label>Follow Scene</button>
          <span class="resonator-badge" data-status-badge>Standby</span>
        </div>
      </div>

      <div class="resonator-harmony-card">
        <div class="resonator-harmony-card__top">
          <span class="resonator-chord" data-chord-label>Cmaj9 · C3</span>
          <span class="resonator-timbre" data-timbre-label>Sapphire Glass</span>
        </div>
        <div class="resonator-trails" data-trails-row></div>
      </div>

      <div class="synth-tabs" role="tablist">
        <button type="button" role="tab" class="synth-tab is-active" data-tab="deck" aria-selected="true" data-i18n="synth.tab.deck">Deck</button>
        <button type="button" role="tab" class="synth-tab" data-tab="mix" aria-selected="false" data-i18n="synth.tab.mix">Mix</button>
        <button type="button" role="tab" class="synth-tab" data-tab="steer" aria-selected="false" data-i18n="synth.tab.steer">AI Steer</button>
      </div>

      <!-- TAB 1: DECK -->
      <div class="synth-panel" data-panel="deck">
        <div class="resonator-sliders">
          <label class="resonator-slider-row">
            <span class="resonator-slider-head">
              <span class="resonator-slider-label">
                <span class="resonator-ring-swatch" style="background:#38bdf8"></span>
                <span data-i18n="synth.param.volume">Volume</span>
              </span>
              <strong data-val="volume">58%</strong>
            </span>
            <input type="range" class="resonator-range" data-param="volume" min="0" max="100" step="1" value="58" />
          </label>

          <label class="resonator-slider-row">
            <span class="resonator-slider-head">
              <span class="resonator-slider-label">
                <span class="resonator-ring-swatch" style="background:#38bdf8"></span>
                <span data-i18n="synth.param.bpm">Tempo (BPM)</span>
              </span>
              <strong data-val="bpm">96 BPM</strong>
            </span>
            <input type="range" class="resonator-range" data-param="bpm" min="55" max="160" step="1" value="96" />
          </label>

          <label class="resonator-slider-row">
            <span class="resonator-slider-head">
              <span class="resonator-slider-label">
                <span class="resonator-ring-swatch" style="background:#fbbf24"></span>
                <span data-i18n="synth.param.cutoff">Filter Cutoff</span>
              </span>
              <strong data-val="cutoff">1180 Hz</strong>
            </span>
            <input type="range" class="resonator-range resonator-range--warmth" data-param="cutoff" min="0" max="100" step="1" value="55" />
          </label>

          <div class="synth-dual-sliders">
            <label class="resonator-slider-row">
              <span class="resonator-slider-head">
                <span class="resonator-slider-label">
                  <span class="resonator-ring-swatch" style="background:#c084fc"></span>
                  <span data-i18n="synth.param.resonance">Res Q</span>
                </span>
                <strong data-val="filterQ">1.3</strong>
              </span>
              <input type="range" class="resonator-range resonator-range--density" data-param="filterQ" min="0" max="100" step="1" value="10" />
            </label>

            <label class="resonator-slider-row">
              <span class="resonator-slider-head">
                <span class="resonator-slider-label">
                  <span class="resonator-ring-swatch" style="background:#34d399"></span>
                  <span data-i18n="synth.param.density">Density</span>
                </span>
                <strong data-val="density">50%</strong>
              </span>
              <input type="range" class="resonator-range" data-param="density" min="0" max="100" step="1" value="50" />
            </label>
          </div>
        </div>

        <div class="synth-section">
          <div class="synth-section__label" data-i18n="synth.grooveLabel">Groove Pattern</div>
          <div class="synth-chip-grid">${grooveOptionsHtml}</div>
        </div>

        <div class="synth-section">
          <div class="synth-section__label" data-i18n="synth.arpLabel">Arpeggiator</div>
          <div class="synth-chip-grid">${arpOptionsHtml}</div>
        </div>

        <div class="synth-section">
          <div class="synth-section__label" data-i18n="synth.padsLabel">3D Live FX Pads</div>
          <div class="synth-fx-grid">${padButtonsHtml}</div>
        </div>
      </div>

      <!-- TAB 2: MIX (4-Stem Crossfader & Key/Scale) -->
      <div class="synth-panel" data-panel="mix" hidden>
        <div class="synth-section">
          <div class="synth-section__label" data-i18n="synth.stemsLabel">4-Stem Crossfader</div>
          <div class="resonator-sliders">${stemRowsHtml}</div>
        </div>

        <div class="synth-dual-sliders">
          <label class="resonator-slider-row">
            <span class="resonator-slider-head">
              <span data-i18n="synth.param.shimmerWet">Shimmer FX</span>
              <strong data-val="shimmerWet">20%</strong>
            </span>
            <input type="range" class="resonator-range resonator-range--density" data-param="shimmerWet" min="0" max="45" step="1" value="20" />
          </label>
          <label class="resonator-slider-row">
            <span class="resonator-slider-head">
              <span data-i18n="synth.param.swing">Swing</span>
              <strong data-val="swing">8%</strong>
            </span>
            <input type="range" class="resonator-range resonator-range--warmth" data-param="swing" min="0" max="45" step="1" value="8" />
          </label>
        </div>

        <div class="synth-key-row">
          <label class="synth-select-wrap">
            <span data-i18n="synth.keyLabel">Root</span>
            <select class="synth-select" data-select="rootNote">${rootOptionsHtml}</select>
          </label>
          <label class="synth-select-wrap">
            <span data-i18n="synth.scaleLabel">Scale / Mode</span>
            <select class="synth-select" data-select="scale">${scaleOptionsHtml}</select>
          </label>
        </div>
      </div>

      <!-- TAB 3: AI STEER (Copyright-Safe Natural-Language DSP Patching) -->
      <div class="synth-panel" data-panel="steer" hidden>
        <form class="synth-steer-form" data-steer-form>
          <input
            type="text"
            class="synth-steer-input"
            data-steer-input
            maxlength="240"
            autocomplete="off"
            placeholder="e.g. dark synthwave 118 bpm, rainy lo-fi jazz..."
          />
          <button type="submit" class="synth-steer-btn" data-steer-submit data-i18n="synth.steerBtn">Steer</button>
        </form>

        <div class="synth-safety-banner">
          <span class="synth-safety-dot" aria-hidden="true"></span>
          <span data-i18n="synth.copyrightSafe">Copyright-Safe · Validated Web Audio DSP Patches Only</span>
        </div>

        <div class="synth-steer-feedback" data-steer-feedback hidden></div>

        <div class="synth-section">
          <div class="synth-section__label" data-i18n="synth.vibesLabel">Instant Vibe Patches</div>
          <div class="synth-vibe-grid">${presetChipsHtml}</div>
        </div>
      </div>

      <div class="resonator-drawer__foot">
        <span class="resonator-hint" data-i18n="synth.hint">Drag 3D rings · Tap 4 corner FX pads · Core = Play</span>
        <button type="button" class="resonator-reset-btn" data-action="reset" data-i18n="synth.reset">Reset</button>
      </div>
    `;

    this.drawerEl.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.drawerEl.addEventListener('click', (e) => e.stopPropagation());
    this.drawerEl.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') e.stopPropagation();
    });

    this._bindDrawerEvents();
    document.body.appendChild(this.drawerEl);

    // Floating 3D-projected readout pill
    this.tagEl = document.createElement('div');
    this.tagEl.className = 'resonator-3d-tag';
    this.tagEl.style.opacity = '0';
    this.tagEl.hidden = true;
    document.body.appendChild(this.tagEl);

    this._applyLocaleText();
  }

  _bindDrawerEvents() {
    this.drawerEl.querySelector('[data-action="close"]')?.addEventListener('click', () => {
      this.setOpen(false);
    });
    this.drawerEl.querySelector('[data-action="toggle-music"]')?.addEventListener('click', () => {
      this._triggerCoreRipple();
      ambientSoundtrack.toggle({ fromGesture: true });
    });
    this.drawerEl.querySelector('[data-action="toggle-follow"]')?.addEventListener('click', () => {
      const curr = this._lastState?.patch?.followScene ?? true;
      ambientSoundtrack.setFollowScene(!curr);
    });
    this.drawerEl.querySelector('[data-action="reset"]')?.addEventListener('click', () => {
      ambientSoundtrack.resetControls();
      this._steerFeedback = null;
      this._renderSteerFeedback();
    });

    // Mode toggle (Ambient / Rhythmic)
    this.drawerEl.querySelectorAll('[data-deck-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.deckMode;
        if (!ambientSoundtrack.enabled) {
          ambientSoundtrack.setEnabled(true, { fromGesture: true });
        }
        ambientSoundtrack.setMode(mode);
        if (mode === 'rhythmic') {
          achievements.recordSynthDeckPlayed?.();
        }
      });
    });

    // Tabs
    this.drawerEl.querySelectorAll('[data-tab]').forEach((tabBtn) => {
      tabBtn.addEventListener('click', () => {
        this.setTab(tabBtn.dataset.tab);
      });
    });

    // Sliders
    this.drawerEl.querySelectorAll('[data-param]').forEach((input) => {
      input.addEventListener('input', (e) => {
        const key = e.target.dataset.param;
        const raw = Number(e.target.value);
        if (key === 'volume') ambientSoundtrack.setVolume(raw / 100);
        else if (key === 'bpm') ambientSoundtrack.setBpm(raw);
        else if (key === 'cutoff') ambientSoundtrack.setFilterCutoff(normalizedToCutoffHz(raw / 100));
        else if (key === 'filterQ') ambientSoundtrack.setFilterQ(normalizedToFilterQ(raw / 100));
        else if (key === 'density') ambientSoundtrack.setDensity(raw / 100);
        else if (key === 'shimmerWet') ambientSoundtrack.setShimmerWet(raw / 100);
        else if (key === 'swing') ambientSoundtrack.setSwing(raw / 100);
      });
    });

    // Stem crossfaders
    this.drawerEl.querySelectorAll('[data-stem]').forEach((input) => {
      input.addEventListener('input', (e) => {
        const stem = e.target.dataset.stem;
        ambientSoundtrack.setStemLevel(stem, Number(e.target.value) / 100);
      });
    });

    // Groove & Arp chips
    this.drawerEl.querySelectorAll('[data-groove]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!ambientSoundtrack.enabled) {
          ambientSoundtrack.setEnabled(true, { fromGesture: true });
        }
        ambientSoundtrack.setGroove(btn.dataset.groove);
        achievements.recordSynthDeckPlayed?.();
      });
    });

    this.drawerEl.querySelectorAll('[data-arp]').forEach((btn) => {
      btn.addEventListener('click', () => {
        ambientSoundtrack.setArpPattern(btn.dataset.arp);
        achievements.recordSynthDeckPlayed?.();
      });
    });

    // FX Pads (DOM mirror of 3D corner pads)
    this.drawerEl.querySelectorAll('[data-fx-pad]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const padId = btn.dataset.fxPad;
        if (!ambientSoundtrack.enabled) {
          ambientSoundtrack.setEnabled(true, { fromGesture: true });
        }
        ambientSoundtrack.togglePadFx(padId);
        this._triggerCoreRipple();
        achievements.recordSynthDeckPlayed?.();
      });
    });

    // Key & Scale selects
    this.drawerEl.querySelector('[data-select="rootNote"]')?.addEventListener('change', (e) => {
      ambientSoundtrack.setRootAndScale(e.target.value, null);
    });
    this.drawerEl.querySelector('[data-select="scale"]')?.addEventListener('change', (e) => {
      ambientSoundtrack.setRootAndScale(null, e.target.value);
    });

    // AI Steer Form
    this.drawerEl.querySelector('[data-steer-form]')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const input = this.drawerEl.querySelector('[data-steer-input]');
      const prompt = String(input?.value || '').trim();
      if (!prompt || this._steerBusy) return;
      await this._runSteerPrompt(prompt);
    });

    // Curated Vibe Chips
    this.drawerEl.querySelectorAll('[data-vibe-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.vibePreset;
        const res = ambientSoundtrack.applyVibePreset(id, { autoPlay: true });
        if (res) {
          this._triggerCoreRipple();
          this._steerFeedback = {
            ok: true,
            source: 'preset',
            label: res.patch.label,
            summary: res.patch.moodSummary,
          };
          this._renderSteerFeedback();
          achievements.recordSynthDeckPlayed?.();
        }
      });
    });
  }

  async _runSteerPrompt(prompt) {
    this._steerBusy = true;
    const btn = this.drawerEl.querySelector('[data-steer-submit]');
    if (btn) {
      btn.disabled = true;
      btn.textContent = '…';
    }
    try {
      const res = await navigatorTools.steerSoundtrack(prompt, { autoPlay: true });
      this._triggerCoreRipple();
      this._steerFeedback = {
        ok: Boolean(res?.ok),
        source: res?.provider || 'local',
        label: res?.patch?.label || 'Custom Patch',
        summary: res?.patch?.moodSummary || res?.message || '',
        clamped: Boolean(res?.clamped),
      };
      this._renderSteerFeedback();
    } catch {
      const fallback = ambientSoundtrack.applyLocalPrompt(prompt, { autoPlay: true });
      this._steerFeedback = {
        ok: true,
        source: 'local',
        label: fallback.patch.label,
        summary: fallback.patch.moodSummary,
      };
      this._renderSteerFeedback();
    } finally {
      this._steerBusy = false;
      if (btn) {
        btn.disabled = false;
        btn.textContent = t('synth.steerBtn', null, 'Steer');
      }
    }
  }

  _renderSteerFeedback() {
    const el = this.drawerEl.querySelector('[data-steer-feedback]');
    if (!el) return;
    if (!this._steerFeedback) {
      el.hidden = true;
      el.innerHTML = '';
      return;
    }
    const fb = this._steerFeedback;
    const badgeText =
      fb.source === 'live'
        ? 'GEMINI DSP'
        : fb.source === 'gemini'
          ? 'BYOK DSP'
          : fb.source === 'preset'
            ? 'PRESET'
            : 'LOCAL DSP';
    el.hidden = false;
    el.innerHTML = `
      <div class="synth-steer-feedback__head">
        <strong>${escapeHtml(fb.label)}</strong>
        <span class="synth-source-badge">${escapeHtml(badgeText)}</span>
      </div>
      ${fb.summary ? `<p>${escapeHtml(fb.summary)}</p>` : ''}
    `;
  }

  setTab(tabId) {
    if (!['deck', 'mix', 'steer'].includes(tabId)) return;
    this.activeTab = tabId;
    this.drawerEl.querySelectorAll('[data-tab]').forEach((btn) => {
      const active = btn.dataset.tab === tabId;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
    });
    this.drawerEl.querySelectorAll('[data-panel]').forEach((panel) => {
      panel.hidden = panel.dataset.panel !== tabId;
    });
  }

  _applyLocaleText() {
    this.drawerEl.setAttribute(
      'aria-label',
      t('synth.ariaLabel', null, '3D Interactive Synthesizer & DJ Deck')
    );
    this.drawerEl.querySelectorAll('[data-i18n]').forEach((el) => {
      const key = el.dataset.i18n;
      const localized = t(key, null, el.textContent);
      if (localized) el.textContent = localized;
    });
    const input = this.drawerEl.querySelector('[data-steer-input]');
    if (input) {
      input.placeholder = t(
        'synth.steerPlaceholder',
        null,
        'e.g. dark synthwave 118 bpm, rainy lo-fi jazz...'
      );
    }
  }

  _bindCanvasCaptureEvents() {
    this._onPointerDownCapture = (e) => {
      if (!this.isOpen || !this.canvas || e.target !== this.canvas) return;
      const hitKey = this._raycastControl(e.clientX, e.clientY);
      if (!hitKey) return;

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

      if (hitKey.startsWith('pad:')) {
        const padId = hitKey.slice(4);
        this._suppressNextCanvasClick = true;
        if (!ambientSoundtrack.enabled) {
          ambientSoundtrack.setEnabled(true, { fromGesture: true });
        }
        ambientSoundtrack.togglePadFx(padId);
        this._triggerCoreRipple();
        achievements.recordSynthDeckPlayed?.();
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
    const isRhythmic = this._lastState?.patch?.mode === 'rhythmic';

    if (key === 'outer') {
      if (isRhythmic) ambientSoundtrack.setBpm(normalizedToBpm(val));
      else ambientSoundtrack.setVolume(val);
    } else if (key === 'middle') {
      ambientSoundtrack.setFilterCutoff(normalizedToCutoffHz(val));
    } else if (key === 'inner') {
      if (isRhythmic) ambientSoundtrack.setFilterQ(normalizedToFilterQ(val));
      else ambientSoundtrack.setDensity(val);
    }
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
    for (const p of Object.values(this.pads)) {
      const hex = light ? p.spec.lightColor : p.spec.darkColor;
      p.mat.color.setHex(hex);
      p.mat.emissive.setHex(hex);
      p.edgeMat.color.setHex(hex);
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
      const tNorm = i / ARC_SEGMENTS;
      const angle = DIAL_START_RAD + activeSweep * tNorm;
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
    const p = snap.patch || {};
    const isRhythmic = p.mode === 'rhythmic';

    // Sync mode-aware 3D rings
    const outerVal = isRhythmic ? bpmToNormalized(p.bpm) : snap.volume;
    const middleVal = cutoffHzToNormalized(p.filterCutoffHz ?? h.filterCutoffHz);
    const innerVal = isRhythmic ? filterQToNormalized(p.filterQ) : snap.density;

    this._updateRingGeometry(this.rings.outer, outerVal);
    this._updateRingGeometry(this.rings.middle, middleVal);
    this._updateRingGeometry(this.rings.inner, innerVal);
    this.stepRingGroup.visible = isRhythmic;

    // Sync 4 3D tactile pads + DOM mirrors
    const padFx = snap.padFx || {};
    for (const [id, padObj] of Object.entries(this.pads)) {
      padObj.active = Boolean(padFx[id]);
      const btn = this.drawerEl.querySelector(`[data-fx-pad="${id}"]`);
      if (btn) {
        btn.classList.toggle('is-active', padObj.active);
        btn.setAttribute('aria-pressed', String(padObj.active));
      }
    }

    // Core color follows active hyperedge accent
    const accentColor = new THREE.Color(h.accent || '#38bdf8');
    if (this._isLightAesthetic()) {
      accentColor.multiplyScalar(0.75);
    }
    this.coreMat.color.copy(accentColor);
    this.coreMat.emissive.copy(accentColor);
    this.rippleMat.color.copy(accentColor);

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

    // Mode buttons
    this.drawerEl.querySelectorAll('[data-deck-mode]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.deckMode === p.mode);
    });

    // Power & Follow Scene & Status Badge
    const powerBtn = this.drawerEl.querySelector('[data-action="toggle-music"]');
    const powerLbl = this.drawerEl.querySelector('[data-music-power-label]');
    const followBtn = this.drawerEl.querySelector('[data-action="toggle-follow"]');
    const badge = this.drawerEl.querySelector('[data-status-badge]');
    const chordEl = this.drawerEl.querySelector('[data-chord-label]');
    const timbreEl = this.drawerEl.querySelector('[data-timbre-label]');
    const trailsEl = this.drawerEl.querySelector('[data-trails-row]');

    if (powerBtn) {
      powerBtn.classList.toggle('is-on', snap.enabled);
      powerBtn.setAttribute('aria-pressed', String(snap.enabled));
    }
    if (powerLbl) {
      powerLbl.textContent = snap.enabled
        ? t('synth.musicOn', null, 'Music On')
        : t('synth.musicOff', null, 'Music Off');
    }
    if (followBtn) {
      const following = p.followScene !== false;
      followBtn.classList.toggle('is-following', following);
      followBtn.setAttribute('aria-pressed', String(following));
      followBtn.textContent = following
        ? t('synth.followScene', null, 'Follow Scene')
        : t('synth.patchLocked', null, 'Patch Locked');
    }
    if (badge) {
      badge.classList.toggle('is-locked', Boolean(snap.enabled && (snap.harmonicLocked || snap.isSpeechDucked)));
      badge.classList.toggle('is-muted', Boolean(snap.muted));
      if (snap.muted) {
        badge.textContent = t('synth.status.muted', null, 'Master Muted');
      } else if (!snap.enabled) {
        badge.textContent = t('synth.status.standby', null, 'Standby');
      } else if (snap.isSpeechDucked) {
        badge.textContent = t('synth.status.speechDuck', null, 'Speech · -14 dB');
      } else if (snap.harmonicLocked) {
        badge.textContent = t('synth.status.locked', null, 'Locked · -11 dB');
      } else if (isRhythmic) {
        badge.textContent = `${p.bpm || 96} BPM`;
      } else {
        badge.textContent = `${h.filterCutoffHz || 1180} Hz`;
      }
    }

    if (chordEl) {
      const suffix = h.mathColorTag && p.followScene !== false ? ` · ${h.mathColorTag}` : '';
      chordEl.textContent = `${h.chordLabel || 'Cmaj9'} · ${h.rootNote || 'C3'}${suffix}`;
    }
    if (timbreEl) {
      timbreEl.textContent =
        p.followScene === false && p.label
          ? p.label
          : h.aestheticTimbreLabel || 'Sapphire Glass';
    }
    if (trailsEl) {
      trailsEl.innerHTML = trails
        .slice(0, 3)
        .map(
          (tr) =>
            `<span class="resonator-trail-chip"><span class="resonator-trail-dot" style="background:${tr.accent || '#38bdf8'}"></span>${escapeHtml(tr.name)}</span>`
        )
        .join('');
    }

    // Sliders
    const setRange = (param, rawVal, labelText) => {
      const inp = this.drawerEl.querySelector(`[data-param="${param}"]`);
      const out = this.drawerEl.querySelector(`[data-val="${param}"]`);
      if (inp && Number(inp.value) !== Math.round(rawVal)) inp.value = String(Math.round(rawVal));
      if (out) out.textContent = labelText;
    };

    setRange('volume', snap.volume * 100, `${Math.round(snap.volume * 100)}%`);
    setRange('bpm', p.bpm || 96, `${p.bpm || 96} BPM`);
    setRange('cutoff', middleVal * 100, `${Math.round(p.filterCutoffHz ?? h.filterCutoffHz ?? 1180)} Hz`);
    setRange('filterQ', filterQToNormalized(p.filterQ) * 100, (p.filterQ ?? 1.25).toFixed(1));
    setRange('density', snap.density * 100, `${Math.round(snap.density * 100)}%`);
    setRange('shimmerWet', (p.shimmerWet ?? 0.2) * 100, `${Math.round((p.shimmerWet ?? 0.2) * 100)}%`);
    setRange('swing', (p.swing ?? 0.08) * 100, `${Math.round((p.swing ?? 0.08) * 100)}%`);

    // Stems
    const stems = p.stems || {};
    for (const stemKey of STEM_KEYS) {
      const pct = Math.round((stems[stemKey] ?? 0.7) * 100);
      const inp = this.drawerEl.querySelector(`[data-stem="${stemKey}"]`);
      const out = this.drawerEl.querySelector(`[data-stem-val="${stemKey}"]`);
      if (inp && Number(inp.value) !== pct) inp.value = String(pct);
      if (out) out.textContent = `${pct}%`;
    }

    // Groove & Arp active pills
    this.drawerEl.querySelectorAll('[data-groove]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.groove === p.groove);
    });
    this.drawerEl.querySelectorAll('[data-arp]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.arp === p.arpPattern);
    });

    // Root & Scale selects
    const rootSel = this.drawerEl.querySelector('[data-select="rootNote"]');
    const scaleSel = this.drawerEl.querySelector('[data-select="scale"]');
    if (rootSel && p.rootNote) rootSel.value = p.rootNote;
    if (scaleSel && p.scale) scaleSel.value = p.scale;
  }

  _updateAnchorPosition() {
    const aspect = this.viewportWidth / Math.max(this.viewportHeight, 1);
    const tanHalfFov = Math.tan(THREE.MathUtils.degToRad(this.camera.fov * 0.5));
    const halfH = this.camera.position.z * tanHalfFov;
    const halfW = halfH * aspect;

    const isNarrow = this.viewportWidth <= 720;
    if (isNarrow) {
      this.rootGroup.position.set(0, halfH * 0.34, 0);
      this.rootGroup.scale.setScalar(0.76);
    } else {
      const rightOffsetPx = 28 + 168;
      const ndcX = 1 - (rightOffsetPx * 2) / Math.max(this.viewportWidth, 1);
      const x = THREE.MathUtils.clamp(ndcX * halfW, -halfW * 0.72, halfW * 0.76);
      const y = halfH * 0.49;
      this.rootGroup.position.set(x, y, 0);
      this.rootGroup.scale.setScalar(this.viewportHeight < 760 ? 0.72 : 0.8);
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
    const reduced = a11yService.isReducedMotion?.() || false;
    const telemetry = ambientSoundtrack.getVisualTelemetry();
    const isRhythmic = telemetry.patch?.mode === 'rhythmic';

    if ((telemetry.motifPulse > 0.85 || telemetry.beatPulse > 0.88) && this._rippleEnergy < 0.32) {
      this._rippleEnergy = isRhythmic ? 0.58 : 0.72;
    }

    let hovered = this._activeDrag ? this._activeDrag.key : null;
    if (!hovered && mouseNDC && mouseNDC.x > -2) {
      this.raycaster.setFromCamera(mouseNDC, this.camera);
      const hits = this.raycaster.intersectObjects(this.hitTargets, false);
      if (hits.length > 0) {
        hovered = hits[0].object?.userData?.resonatorControl || null;
      }
    }
    this._hoveredTarget = hovered;

    // Animate crystal core with live audio energy + beat pulse
    const motionScale = reduced ? 0.25 : 1.0;
    const energyBoost = telemetry.isAudible
      ? (telemetry.energy * 0.2 + telemetry.motifPulse * 0.14 + telemetry.beatPulse * 0.18) * motionScale
      : 0;
    const coreHover = hovered === 'core' ? 0.12 : 0;
    const targetCoreScale = 1.0 + energyBoost + coreHover;
    this.coreGroup.scale.lerp(
      this._worldPos.set(targetCoreScale, targetCoreScale, targetCoreScale),
      Math.min(1, dt * 12)
    );
    const spinRate = (telemetry.isAudible ? 0.48 + telemetry.density * 0.65 : 0.16) * (reduced ? 0.15 : 1);
    this.coreMesh.rotation.y += dt * spinRate;
    this.coreMesh.rotation.x += dt * spinRate * 0.55;
    this.cageLines.rotation.y -= dt * spinRate * 0.65;
    this.coreMat.emissiveIntensity = telemetry.isAudible
      ? 0.62 + telemetry.energy * 1.1 + telemetry.beatPulse * 0.9 + telemetry.motifPulse * 0.7
      : 0.24;

    // Animate expanding radial ripple
    if (this._rippleEnergy > 0.005 && !reduced) {
      this._rippleEnergy = Math.max(0, this._rippleEnergy - dt * (isRhythmic ? 1.65 : 1.15));
      const progress = 1 - this._rippleEnergy;
      this.rippleMesh.scale.setScalar(1 + progress * 2.35);
      this.rippleMat.opacity = this._rippleEnergy * 0.58;
    } else {
      this.rippleMat.opacity = 0;
    }

    // Animate 3 orbital ring handles
    for (const [key, r] of Object.entries(this.rings)) {
      const isActive = hovered === key || this._activeDrag?.key === key;
      r.hoverBlend += ((isActive ? 1 : 0) - r.hoverBlend) * Math.min(1, dt * 12);
      const beadScale =
        1 + r.hoverBlend * 0.36 + (telemetry.isAudible ? (telemetry.energy * 0.1 + telemetry.beatPulse * 0.1) * motionScale : 0);
      r.beadMesh.scale.setScalar(beadScale);
      if (!reduced) {
        r.beadMesh.rotation.y += dt * (0.9 + r.hoverBlend * 1.8);
        r.beadMesh.rotation.x += dt * 0.5;
      }
      r.beadHalo.scale.setScalar(1 + r.hoverBlend * 0.45);
      r.beadHaloMat.opacity = 0.28 + r.hoverBlend * 0.52;
    }

    // Animate 16-step sequencer halo ring in Rhythmic Mode
    if (this.stepRingGroup.visible) {
      const activeStep = telemetry.currentStep ?? 0;
      const light = this._isLightAesthetic();
      for (let i = 0; i < this.stepBeads.length; i += 1) {
        const b = this.stepBeads[i];
        const isCurrent = telemetry.isAudible && i === activeStep;
        b.mesh.scale.setScalar(isCurrent ? 1.75 : b.isQuarter ? 1.15 : 0.85);
        b.mat.opacity = isCurrent ? 1.0 : b.isQuarter ? 0.55 : 0.26;
        if (isCurrent) {
          b.mat.color.setHex(light ? 0xe11d48 : 0x38bdf8);
        } else {
          b.mat.color.setHex(
            b.isQuarter ? (light ? 0x0284c7 : 0x7dd3fc) : light ? 0x64748b : 0x94a3b8
          );
        }
      }
    }

    // Animate 4 perimeter 3D tactile modulation pads
    for (const [id, padObj] of Object.entries(this.pads)) {
      const isHovered = hovered === `pad:${id}`;
      const targetPress = padObj.active ? 1 : isHovered ? 0.45 : 0;
      padObj.pressBlend += (targetPress - padObj.pressBlend) * Math.min(1, dt * 14);
      const scale = 1 + (isHovered ? 0.12 : 0) + (padObj.active ? 0.08 + telemetry.beatPulse * 0.08 * motionScale : 0);
      padObj.group.scale.setScalar(scale);
      padObj.group.position.z = padObj.spec.pos[2] - padObj.pressBlend * 0.06;
      padObj.mat.emissiveIntensity = padObj.active ? 1.15 : isHovered ? 0.55 : 0.22;
      padObj.mat.opacity = padObj.active ? 0.94 : isHovered ? 0.76 : 0.48;
    }

    // Orbit hyperedge trail satellites
    for (const sat of this.trailSatellites) {
      if (!sat.mesh.visible) continue;
      const a =
        sat.phase +
        elapsedTime * sat.speed * (reduced ? 0.15 : telemetry.isAudible ? 1.0 : 0.35);
      sat.mesh.position.set(
        Math.cos(a) * sat.orbitRadius,
        Math.sin(a) * sat.orbitRadius * 0.88,
        Math.sin(a * 1.5) * 0.22
      );
    }

    this._updateFloatingTag(hovered, telemetry);
    return Boolean(hovered || this._activeDrag);
  }

  _updateFloatingTag(targetKey, telemetry) {
    if (!targetKey) {
      this.tagEl.style.opacity = '0';
      return;
    }

    this.camera.updateMatrixWorld();
    const p = telemetry.patch || {};
    const isRhythmic = p.mode === 'rhythmic';
    let labelText = '';

    if (targetKey === 'core') {
      this.coreGroup.getWorldPosition(this._worldPos);
      labelText = telemetry.enabled
        ? t('synth.tag.pause', null, 'CORE · PAUSE MUSIC')
        : t('synth.tag.play', null, 'CORE · PLAY MUSIC');
    } else if (targetKey.startsWith('pad:')) {
      const padId = targetKey.slice(4);
      const padObj = this.pads[padId];
      if (!padObj) {
        this.tagEl.style.opacity = '0';
        return;
      }
      padObj.group.getWorldPosition(this._worldPos);
      const padName = t(padObj.spec.labelKey, null, padObj.spec.fallbackLabel);
      labelText = `${padName.toUpperCase()} · ${padObj.active ? 'ON' : 'OFF'}`;
    } else if (this.rings[targetKey]) {
      const r = this.rings[targetKey];
      r.beadGroup.getWorldPosition(this._worldPos);
      if (targetKey === 'outer') {
        labelText = isRhythmic
          ? `BPM · ${p.bpm || 96}`
          : `VOL · ${Math.round((telemetry.volume ?? 0.58) * 100)}%`;
      } else if (targetKey === 'middle') {
        labelText = `CUTOFF · ${Math.round(p.filterCutoffHz ?? telemetry.harmony?.filterCutoffHz ?? 1180)} Hz`;
      } else {
        labelText = isRhythmic
          ? `RES Q · ${(p.filterQ ?? 1.25).toFixed(1)}`
          : `DENS · ${Math.round((telemetry.density ?? 0.5) * 100)}%`;
      }
    } else {
      this.tagEl.style.opacity = '0';
      return;
    }

    this._projVec.copy(this._worldPos).project(this.camera);
    const x = THREE.MathUtils.clamp(
      (this._projVec.x * 0.5 + 0.5) * window.innerWidth,
      78,
      window.innerWidth - 78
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
    this._unsubLocale?.();
    this.canvas?.removeEventListener('pointerdown', this._onPointerDownCapture, { capture: true });
    window.removeEventListener('pointermove', this._onPointerMove);
    window.removeEventListener('pointerup', this._onPointerUp);
    window.removeEventListener('pointercancel', this._onPointerUp);
    if (this.drawerEl?.parentNode) this.drawerEl.parentNode.removeChild(this.drawerEl);
    if (this.tagEl?.parentNode) this.tagEl.parentNode.removeChild(this.tagEl);
  }
}
