/**
 * 3D Animated Holographic Live Agent Avatar — Faceted Hypergraph Construct Bust (P6.4)
 *
 * Rendered cleanly inside SceneManager's unified EffectComposer pipeline via a dedicated
 * transparent RenderPass (`clear=false, clearDepth=true`) before UnrealBloomPass.
 *
 * Features:
 *  - Procedural low-poly Faceted Hypergraph Construct Bust (head + shoulders + Fresnel
 *    scanline GLSL ShaderMaterial + crisp EdgesGeometry wireframe cage + audio-reactive
 *    cyber-visor waveform + tilted orbital halo rings & hypergraph satellites).
 *  - Legible across all 8 aesthetics (automatic high-contrast architectural ink & jewel
 *    acrylic shading on Drafting Light & Risograph where bloom is minimal/zero).
 *  - Respects `a11yService.isReducedMotion()` (flattens oscillation/nods to serene steady glow).
 *  - Minimized bottom-right 3D dock (above Next Trails on desktop; above GlobalNavDock on
 *    <=860px mobile) with 1-click Maximize, Voice toggle, and ⌘K Ask controls.
 *  - Contextual Holo-Caption card synced to `speechNarrator.js`, `navigatorTools.js`,
 *    `CommandNavigatorHUD.js`, and `tourAgent.js` (never duplicating active Persona Tour banners).
 */

import * as THREE from 'three';
import '../styles/holographic-agent.css';
import {
  computeAvatarAudioModulation,
  resolveAvatarAestheticPalette,
  resolveAvatarState,
  sanitizeCaptionText,
  segmentCaptionForHighlight,
  shouldShowCaptionCard,
} from '../math/holographicAgentState.js';
import { speechNarrator } from '../services/speechNarrator.js';
import { navigatorTools } from '../services/navigatorTools.js';
import { tourAgent } from '../services/tourAgent.js';
import { a11yService } from '../services/a11yService.js';
import { audioEngine, NOTE_FREQUENCIES } from '../services/audioEngine.js';
import { ambientSoundtrack } from '../audio/ambientSoundtrack.js';
import { subscribeLocale, t } from '../services/i18n.js';
import { achievements } from '../services/achievements.js';

const VISOR_SEGMENTS = 16;

const HOLO_VERTEX_SHADER = /* glsl */ `
  varying vec3 vNormalView;
  varying vec3 vViewDir;
  varying vec3 vLocalPos;

  void main() {
    vLocalPos = position;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vNormalView = normalize(normalMatrix * normal);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const HOLO_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uColor;
  uniform vec3 uSecondary;
  uniform float uTime;
  uniform float uEnergy;
  uniform float uFillOpacity;
  uniform float uScanOpacity;
  uniform float uFresnelPower;
  uniform float uIsLight;

  varying vec3 vNormalView;
  varying vec3 vViewDir;
  varying vec3 vLocalPos;

  void main() {
    vec3 n = normalize(vNormalView);
    vec3 v = normalize(vViewDir);
    float ndotv = abs(dot(n, v));
    float fresnel = pow(clamp(1.0 - ndotv, 0.0, 1.0), uFresnelPower);

    // Subtle vertical holographic scanlines
    float scanWave = 0.5 + 0.5 * sin(vLocalPos.y * 34.0 - uTime * 3.8);
    float scanLine = smoothstep(0.62, 0.98, scanWave) * uScanOpacity;

    // Gentle holographic bottom fade near the bust's lower edge
    float baseFade = smoothstep(-0.92, -0.56, vLocalPos.y);

    // Color blend between primary state color and secondary accent
    vec3 col = mix(uColor, uSecondary, fresnel * 0.45);
    if (uIsLight > 0.5) {
      // Crisp jewel-acrylic / architectural ink tint on light vellum/newsprint backgrounds
      col = mix(col, uSecondary * 0.72, fresnel * 0.55);
      float alpha = (uFillOpacity + fresnel * 0.34 + scanLine * 0.45) * baseFade;
      gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.72));
    } else {
      // Luminous Fresnel hologram on dark / blueprint themes
      col += uColor * (fresnel * (0.45 + uEnergy * 0.55) + scanLine * 0.6);
      float alpha = (uFillOpacity + fresnel * (0.42 + uEnergy * 0.2) + scanLine) * baseFade;
      gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.84));
    }
  }
`;

/**
 * Builds a flat-shaded faceted loft BufferGeometry from profile rings:
 * each ring = [y, rx, rz, zOffset = 0].
 */
function createFacetedLoftGeometry(rings, segs = 10) {
  const positions = [];
  const ringVerts = rings.map(([y, rx, rz, zOff = 0]) => {
    const pts = [];
    for (let i = 0; i < segs; i += 1) {
      const a = (i / segs) * Math.PI * 2 + Math.PI / segs;
      pts.push([Math.cos(a) * rx, y, Math.sin(a) * rz + zOff]);
    }
    return pts;
  });

  const pushTri = (a, b, c) => {
    positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
  };

  for (let r = 0; r < ringVerts.length - 1; r += 1) {
    const cur = ringVerts[r];
    const nxt = ringVerts[r + 1];
    for (let i = 0; i < segs; i += 1) {
      const ni = (i + 1) % segs;
      pushTri(cur[i], nxt[i], nxt[ni]);
      pushTri(cur[i], nxt[ni], cur[ni]);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export class HolographicAgentAvatar {
  constructor(canvas, { onOpenCommandPalette = null, onMaximize = null } = {}) {
    this.canvas = canvas;
    this.onOpenCommandPalette = typeof onOpenCommandPalette === 'function' ? onOpenCommandPalette : null;
    this.onMaximize = typeof onMaximize === 'function' ? onMaximize : null;

    this.scene = new THREE.Scene();
    this.viewportWidth = Math.max(window.innerWidth, 1);
    this.viewportHeight = Math.max(window.innerHeight, 1);
    this.camera = new THREE.PerspectiveCamera(
      44,
      this.viewportWidth / this.viewportHeight,
      0.1,
      40
    );
    this.camera.position.set(0, 0, 8.6);
    this.camera.lookAt(0, 0, 0);

    // State
    this.mode = 'minimized'; // 'minimized' | 'maximized'
    this.visible = true;
    this.aestheticId = 'midnight';
    this.agentState = 'idle'; // 'idle' | 'listening' | 'thinking' | 'speaking'
    this._isThinking = false;
    this._isListening = false;
    this._isSpeaking = false;
    this._tourBannerVisible = false;

    this._captionText = '';
    this._captionCharIndex = -1;
    this._captionDismissed = false;
    this._captionPinnedUntil = 0;
    this._lastTraceSummary = '';
    this._lastProvider = 'live';

    this._boundaryPulse = 0;
    this._rippleEnergy = 0;
    this._scanPhase = 0;
    this._haloAngle = 0;
    this._hovered = false;
    this._suppressNextCanvasClick = false;
    this._busy = false;

    // Smooth anchor lerp targets
    this._targetPos = new THREE.Vector3(2.8, -1.7, 0);
    this._targetScale = 0.56;
    this._currentScale = 0.56;

    this.raycaster = new THREE.Raycaster();
    this._ndc = new THREE.Vector2();
    this._projVec = new THREE.Vector3();
    this._worldPos = new THREE.Vector3();

    this.rootGroup = new THREE.Group();
    this.scene.add(this.rootGroup);
    this.hitTargets = [];
    this.satellites = [];

    this._buildFacetedBust3D();
    this._buildDOM();
    this._bindCanvasCaptureEvents();
    this._updateAnchorTargets(true);

    // Subscriptions
    this._unsubSpeech = speechNarrator.subscribe((snap) => this._onSpeechState(snap));
    this._unsubBoundary = speechNarrator.subscribeBoundary((ev) => this._onSpeechBoundary(ev));
    this._unsubNav = navigatorTools.subscribe((snap) => this._onNavigatorState(snap));
    this._unsubTour = tourAgent.subscribe((snap) => this._onTourState(snap));
    this._unsubA11y = a11yService.subscribe(() => this._syncStateAndDOM());
    this._unsubLocale = subscribeLocale(() => this._syncLocalizedDOM());

    // Initial sync
    this._onSpeechState(speechNarrator.getState());
    this._onNavigatorState(navigatorTools.getStateSnapshot?.());
    this._syncPalette();
    this._syncLocalizedDOM();
  }

  _buildFacetedBust3D() {
    this.bustGroup = new THREE.Group();
    this.rootGroup.add(this.bustGroup);

    // Shared Fresnel + Scanline Hologram ShaderMaterial
    this.holoUniforms = {
      uColor: { value: new THREE.Color(0x38bdf8) },
      uSecondary: { value: new THREE.Color(0x818cf8) },
      uTime: { value: 0 },
      uEnergy: { value: 0.12 },
      uFillOpacity: { value: 0.24 },
      uScanOpacity: { value: 0.2 },
      uFresnelPower: { value: 2.1 },
      uIsLight: { value: 0.0 },
    };
    this.holoMat = new THREE.ShaderMaterial({
      uniforms: this.holoUniforms,
      vertexShader: HOLO_VERTEX_SHADER,
      fragmentShader: HOLO_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      side: THREE.FrontSide,
    });

    this.wireMat = new THREE.LineBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.72,
    });

    // 1. Sculpted Faceted Shoulders & Neck Bust
    this.shouldersGroup = new THREE.Group();
    this.bustGroup.add(this.shouldersGroup);

    const shouldersGeo = createFacetedLoftGeometry(
      [
        [0.08, 0.16, 0.17, 0.0],
        [-0.06, 0.19, 0.18, 0.0],
        [-0.2, 0.58, 0.3, 0.0],
        [-0.44, 0.82, 0.36, -0.02],
        [-0.78, 0.68, 0.3, -0.02],
        [-0.9, 0.34, 0.18, -0.01],
      ],
      10
    );
    const shouldersMesh = new THREE.Mesh(shouldersGeo, this.holoMat);
    shouldersMesh.raycast = () => {};
    this.shouldersGroup.add(shouldersMesh);

    const shouldersWire = new THREE.LineSegments(
      new THREE.EdgesGeometry(shouldersGeo, 14),
      this.wireMat
    );
    shouldersWire.raycast = () => {};
    this.shouldersGroup.add(shouldersWire);

    // 2. Sculpted Faceted Head & Jaw
    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 0.08, 0);
    this.bustGroup.add(this.headGroup);

    const headGeo = createFacetedLoftGeometry(
      [
        [0.9, 0.04, 0.04, 0.0],
        [0.82, 0.29, 0.33, 0.0],
        [0.64, 0.41, 0.45, 0.02],
        [0.42, 0.39, 0.43, 0.04],
        [0.2, 0.3, 0.35, 0.03],
        [0.0, 0.16, 0.19, 0.01],
      ],
      10
    );
    const headMesh = new THREE.Mesh(headGeo, this.holoMat);
    headMesh.raycast = () => {};
    this.headGroup.add(headMesh);

    const headWire = new THREE.LineSegments(new THREE.EdgesGeometry(headGeo, 14), this.wireMat);
    headWire.raycast = () => {};
    this.headGroup.add(headWire);

    // 3. Audio-Reactive Cyber-Visor Ribbon + Dynamic Waveform Line (Zero per-frame allocations)
    const visorGeo = new THREE.CylinderGeometry(0.425, 0.415, 0.085, 16, 1, true, -0.78, 1.56);
    this.visorBandMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.32,
      side: THREE.DoubleSide,
      depthWrite: false,
      toneMapped: false,
    });
    this.visorBand = new THREE.Mesh(visorGeo, this.visorBandMat);
    this.visorBand.position.set(0, 0.47, 0.035);
    this.visorBand.raycast = () => {};
    this.headGroup.add(this.visorBand);

    this.visorPositions = new Float32Array((VISOR_SEGMENTS + 1) * 3);
    this.visorWaveGeo = new THREE.BufferGeometry();
    this.visorWaveGeo.setAttribute('position', new THREE.BufferAttribute(this.visorPositions, 3));
    this.visorWaveMat = new THREE.LineBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.96,
      toneMapped: false,
    });
    this.visorWaveLine = new THREE.Line(this.visorWaveGeo, this.visorWaveMat);
    this.visorWaveLine.raycast = () => {};
    this.headGroup.add(this.visorWaveLine);
    this._updateVisorWave(0, 0.05);

    // 4. Two Tilted Orbital Halo Rings + Hypergraph Polyhedral Satellites
    this.outerHaloGroup = new THREE.Group();
    this.outerHaloGroup.position.set(0, -0.26, 0);
    this.outerHaloGroup.rotation.set(0.38, 0, 0.16);
    this.bustGroup.add(this.outerHaloGroup);

    this.outerHaloMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
      toneMapped: false,
    });
    const outerHaloMesh = new THREE.Mesh(new THREE.TorusGeometry(0.98, 0.014, 8, 56), this.outerHaloMat);
    outerHaloMesh.rotation.x = Math.PI * 0.5;
    outerHaloMesh.raycast = () => {};
    this.outerHaloGroup.add(outerHaloMesh);

    this.crownHaloGroup = new THREE.Group();
    this.crownHaloGroup.position.set(0, 0.72, 0);
    this.crownHaloGroup.rotation.set(-0.26, 0, -0.2);
    this.bustGroup.add(this.crownHaloGroup);

    this.crownHaloMat = new THREE.MeshBasicMaterial({
      color: 0x818cf8,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
      toneMapped: false,
    });
    const crownHaloMesh = new THREE.Mesh(new THREE.TorusGeometry(0.64, 0.012, 8, 48), this.crownHaloMat);
    crownHaloMesh.rotation.x = Math.PI * 0.5;
    crownHaloMesh.raycast = () => {};
    this.crownHaloGroup.add(crownHaloMesh);

    const satGeo = new THREE.OctahedronGeometry(0.052, 0);
    for (let i = 0; i < 3; i += 1) {
      const mat = new THREE.MeshBasicMaterial({
        color: i === 1 ? 0x818cf8 : 0x38bdf8,
        transparent: true,
        opacity: 0.9,
        toneMapped: false,
      });
      const mesh = new THREE.Mesh(satGeo, mat);
      mesh.raycast = () => {};
      this.bustGroup.add(mesh);
      this.satellites.push({
        mesh,
        mat,
        radius: 0.92 + i * 0.12,
        yBase: -0.2 + i * 0.42,
        phase: (i * Math.PI * 2) / 3,
        speed: 0.7 + i * 0.25,
      });
    }

    // 5. Holographic Emitter Pedestal Arc + Radial Pulse Ripple
    this.emitterMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      depthWrite: false,
      toneMapped: false,
    });
    this.emitterRing = new THREE.Mesh(new THREE.RingGeometry(0.56, 0.64, 48), this.emitterMat);
    this.emitterRing.rotation.x = -Math.PI * 0.46;
    this.emitterRing.position.set(0, -0.92, 0);
    this.emitterRing.raycast = () => {};
    this.bustGroup.add(this.emitterRing);

    this.rippleMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      toneMapped: false,
    });
    this.rippleMesh = new THREE.Mesh(new THREE.RingGeometry(0.58, 0.64, 48), this.rippleMat);
    this.rippleMesh.rotation.x = -Math.PI * 0.46;
    this.rippleMesh.position.set(0, -0.92, 0);
    this.rippleMesh.raycast = () => {};
    this.bustGroup.add(this.rippleMesh);

    // 6. Generous invisible hit sphere for reliable 3D click & hover raycasting
    const hitMesh = new THREE.Mesh(
      new THREE.SphereGeometry(1.08, 12, 12),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
    );
    hitMesh.position.set(0, 0.04, 0);
    hitMesh.userData.avatarControl = 'bust';
    this.rootGroup.add(hitMesh);
    this.hitTargets.push(hitMesh);
  }

  _buildDOM() {
    this.rootEl = document.createElement('div');
    this.rootEl.className = 'holo-agent-root';
    this.rootEl.setAttribute('data-holo-agent', 'true');

    // 1. Minimized Compact Dock Pill (Bottom-Right above Next Trails)
    this.dockEl = document.createElement('div');
    this.dockEl.className = 'holo-agent-dock';
    this.dockEl.dataset.state = 'idle';
    this.dockEl.setAttribute('role', 'region');
    this.dockEl.innerHTML = `
      <button type="button" class="holo-agent-dock__status" data-action="maximize">
        <span class="holo-agent-dot" aria-hidden="true"></span>
        <span data-dock-label>AGENT</span>
      </button>
      <button type="button" class="holo-agent-icon-btn" data-action="toggle-voice" aria-pressed="false" title="Toggle Spoken Voice">
        <span data-voice-glyph aria-hidden="true">🔇</span>
      </button>
      <button type="button" class="holo-agent-icon-btn" data-action="open-cmd" title="Open ⌘K Navigator">⌘K</button>
      <button type="button" class="holo-agent-icon-btn" data-action="maximize" title="Maximize Live Agent">⤢</button>
    `;

    // 2. Contextual Floating Holo-Caption Card (Minimized Mode)
    this.captionEl = document.createElement('aside');
    this.captionEl.className = 'holo-agent-caption';
    this.captionEl.setAttribute('aria-live', 'polite');
    this.captionEl.hidden = true;
    this.captionEl.innerHTML = `
      <div class="holo-agent-caption__head">
        <span class="holo-agent-badge" data-cap-badge data-state="idle">
          <span class="holo-agent-dot" aria-hidden="true"></span>
          <span data-cap-state-label>IDLE</span>
        </span>
        <div class="holo-agent-caption__tools">
          <button type="button" class="holo-agent-icon-btn" data-action="replay" title="Replay">↻</button>
          <button type="button" class="holo-agent-icon-btn" data-action="toggle-voice" aria-pressed="false" title="Toggle Voice">
            <span data-voice-glyph aria-hidden="true">🔇</span>
          </button>
          <button type="button" class="holo-agent-icon-btn" data-action="maximize" title="Maximize">⤢</button>
          <button type="button" class="holo-agent-icon-btn" data-action="dismiss-caption" title="Dismiss">&times;</button>
        </div>
      </div>
      <p class="holo-agent-caption__text" data-cap-text></p>
    `;

    // 3. Maximized Holographic Stage Panel
    this.panelEl = document.createElement('aside');
    this.panelEl.className = 'holo-agent-panel';
    this.panelEl.setAttribute('role', 'dialog');
    this.panelEl.setAttribute('aria-label', '3D Holographic Live Agent');
    this.panelEl.hidden = true;
    this.panelEl.innerHTML = `
      <div class="holo-agent-panel__head">
        <div class="holo-agent-panel__title-wrap">
          <span class="holo-agent-panel__eyebrow" data-panel-eyebrow>✦ HOLOGRAPHIC LIVE AGENT</span>
          <div class="holo-agent-panel__meta">
            <span class="holo-agent-badge" data-panel-badge data-state="idle">
              <span class="holo-agent-dot" aria-hidden="true"></span>
              <span data-panel-state-label>IDLE</span>
            </span>
            <span class="holo-agent-provider" data-panel-provider>☁ Cloud Run Live</span>
          </div>
        </div>
        <div class="holo-agent-panel__head-actions">
          <button type="button" class="holo-agent-pill-btn" data-action="toggle-voice" aria-pressed="false">
            <span data-voice-glyph aria-hidden="true">🔇</span>
            <span data-voice-label>Voice Off</span>
          </button>
          <button type="button" class="holo-agent-icon-btn" data-action="minimize" title="Minimize [Esc]">&minus;</button>
        </div>
      </div>

      <div class="holo-agent-caption-box" aria-live="polite">
        <p class="holo-agent-caption-box__body" data-panel-caption></p>
        <div class="holo-agent-caption-box__foot">
          <span class="holo-agent-trace-chip" data-panel-trace hidden></span>
          <button type="button" class="holo-agent-pill-btn" data-action="replay" data-panel-replay hidden>↻ Replay</button>
        </div>
      </div>

      <form class="holo-agent-form" data-holo-form>
        <input
          type="text"
          class="holo-agent-input"
          data-holo-input
          autocomplete="off"
          spellcheck="false"
          placeholder="Ask about BigQuery traffic, Jordan's stack, or pilot 3D…"
        />
        <button type="submit" class="holo-agent-send" data-holo-send>Ask ↵</button>
      </form>

      <div class="holo-agent-quick-row">
        <div class="holo-agent-quick-chips">
          <button type="button" class="holo-agent-pill-btn" data-quick-tour>✦ 2-Min Tour</button>
          <button type="button" class="holo-agent-pill-btn" data-quick-sql>SQL Traffic</button>
        </div>
        <button type="button" class="holo-agent-pill-btn" data-action="open-cmd">⌘K Full Console</button>
      </div>
    `;

    // 4. Floating hover tag over minimized 3D bust
    this.tagEl = document.createElement('div');
    this.tagEl.className = 'holo-agent-3d-tag';
    this.tagEl.style.opacity = '0';
    this.tagEl.hidden = true;

    this.rootEl.appendChild(this.dockEl);
    this.rootEl.appendChild(this.captionEl);
    this.rootEl.appendChild(this.panelEl);
    this.rootEl.appendChild(this.tagEl);
    document.body.appendChild(this.rootEl);

    // Isolate pointer events from canvas camera controls
    for (const el of [this.dockEl, this.captionEl, this.panelEl]) {
      el.addEventListener('pointerdown', (e) => e.stopPropagation());
      el.addEventListener('click', (e) => e.stopPropagation());
    }

    // Bind actions across dock, caption & panel
    this.rootEl.querySelectorAll('[data-action="maximize"]').forEach((btn) => {
      btn.addEventListener('click', () => this.setMode('maximized'));
    });
    this.rootEl.querySelectorAll('[data-action="minimize"]').forEach((btn) => {
      btn.addEventListener('click', () => this.setMode('minimized'));
    });
    this.rootEl.querySelectorAll('[data-action="toggle-voice"]').forEach((btn) => {
      btn.addEventListener('click', () => this._toggleVoice());
    });
    this.rootEl.querySelectorAll('[data-action="open-cmd"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        audioEngine.unlock();
        ambientSoundtrack.onUserGestureUnlock();
        this.onOpenCommandPalette?.();
      });
    });
    this.rootEl.querySelectorAll('[data-action="replay"]').forEach((btn) => {
      btn.addEventListener('click', () => this._replayCaption());
    });
    this.rootEl.querySelectorAll('[data-action="dismiss-caption"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this._captionDismissed = true;
        this._syncStateAndDOM();
      });
    });

    this.inputEl = this.panelEl.querySelector('[data-holo-input]');
    this.sendBtn = this.panelEl.querySelector('[data-holo-send]');

    this.inputEl?.addEventListener('focus', () => {
      navigatorTools.setListening(true);
    });
    this.inputEl?.addEventListener('blur', () => {
      navigatorTools.setListening(false);
    });
    this.inputEl?.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        this.setMode('minimized');
      }
    });

    this.panelEl.querySelector('[data-holo-form]')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (this._busy) return;
      const text = this.inputEl?.value.trim();
      if (!text) return;
      this.inputEl.value = '';
      await this._submitQuickPrompt(text);
    });

    this.panelEl.querySelector('[data-quick-tour]')?.addEventListener('click', () => {
      audioEngine.unlock();
      ambientSoundtrack.onUserGestureUnlock();
      speechNarrator.setEnabled(true, { fromGesture: true });
      tourAgent.startTour('hiring-manager', { spoken: true });
      achievements.recordHolographicAgent?.();
      this.setMode('minimized');
    });

    this.panelEl.querySelector('[data-quick-sql]')?.addEventListener('click', () => {
      const prompt = t('cmd.starterSql', null, 'Summarize live BigQuery traffic');
      this._submitQuickPrompt(prompt);
    });
  }

  _bindCanvasCaptureEvents() {
    this._onPointerDownCapture = (e) => {
      if (!this.visible || !this.canvas || e.target !== this.canvas) return;
      if (!this._raycastBust(e.clientX, e.clientY)) return;

      e.stopImmediatePropagation();
      e.preventDefault();
      audioEngine.unlock();
      ambientSoundtrack.onUserGestureUnlock();
      this._suppressNextCanvasClick = true;
      this._triggerRipple();

      if (this.mode === 'minimized') {
        this.setMode('maximized');
        audioEngine.playNote(NOTE_FREQUENCIES.PORTAL, { fromGesture: true });
      } else {
        if (this._captionText && speechNarrator.isEnabled()) {
          this._replayCaption();
        } else {
          audioEngine.playNote(NOTE_FREQUENCIES.HOVER, { fromGesture: true });
        }
      }
    };

    this.canvas?.addEventListener('pointerdown', this._onPointerDownCapture, { capture: true });
  }

  consumeClickSuppression() {
    if (this._suppressNextCanvasClick) {
      this._suppressNextCanvasClick = false;
      return true;
    }
    return false;
  }

  _raycastBust(clientX, clientY) {
    if (!this.visible || !this.rootGroup.visible) return false;
    this._ndc.x = (clientX / Math.max(window.innerWidth, 1)) * 2 - 1;
    this._ndc.y = -(clientY / Math.max(window.innerHeight, 1)) * 2 + 1;
    this.raycaster.setFromCamera(this._ndc, this.camera);
    const hits = this.raycaster.intersectObjects(this.hitTargets, false);
    return hits.length > 0;
  }

  _triggerRipple() {
    this._rippleEnergy = 1.0;
  }

  setVisible(visible) {
    this.visible = Boolean(visible);
    this.rootGroup.visible = this.visible;
    if (this.rootEl) this.rootEl.hidden = !this.visible;
    if (!this.visible) {
      this._hovered = false;
      this.tagEl.hidden = true;
    }
  }

  setMode(nextMode) {
    const mode = nextMode === 'maximized' ? 'maximized' : 'minimized';
    if (mode === this.mode) return;
    this.mode = mode;
    this._captionDismissed = false;
    this._triggerRipple();

    if (mode === 'maximized') {
      achievements.recordHolographicAgent?.();
      this.onMaximize?.();
      requestAnimationFrame(() => this.inputEl?.focus?.());
    } else {
      this.inputEl?.blur?.();
      navigatorTools.setListening(false);
    }

    this._updateAnchorTargets(a11yService.isReducedMotion());
    this._syncStateAndDOM();
  }

  isMaximized() {
    return this.mode === 'maximized';
  }

  setAesthetic(aestheticId = 'midnight') {
    this.aestheticId = aestheticId || 'midnight';
    this._syncPalette();
  }

  _toggleVoice() {
    audioEngine.unlock();
    ambientSoundtrack.onUserGestureUnlock();
    const nextEnabled = speechNarrator.toggle({ fromGesture: true });
    this._triggerRipple();
    if (nextEnabled && this._captionText && !speechNarrator.isSpeaking()) {
      speechNarrator.speak(this._captionText, { force: true });
    }
    this._syncStateAndDOM();
  }

  _replayCaption() {
    const clean = sanitizeCaptionText(this._captionText || speechNarrator.getState().lastText);
    if (!clean) return;
    audioEngine.unlock();
    ambientSoundtrack.onUserGestureUnlock();
    if (!speechNarrator.isEnabled()) {
      speechNarrator.setEnabled(true, { fromGesture: true });
    }
    this._captionDismissed = false;
    speechNarrator.speak(clean, { force: true });
    this._syncStateAndDOM();
  }

  async _submitQuickPrompt(promptText) {
    this._busy = true;
    this._captionDismissed = false;
    this._captionCharIndex = -1;
    this._captionText = t('avatar.thinkingCaption', null, 'Querying live agent & 3D tools…');
    this._syncStateAndDOM();

    const res = await navigatorTools.runPrompt(promptText);
    this._busy = false;
    achievements.recordHolographicAgent?.();

    const reply = sanitizeCaptionText(res?.answer || res?.message || '');
    if (reply) {
      this._captionText = reply;
      this._captionCharIndex = -1;
      this._captionPinnedUntil = Date.now() + 9500;
      this._lastTraceSummary = (res?.toolTraces || [])
        .slice(0, 2)
        .map((tr) => `${tr.tool}()`)
        .join(' · ');
      if (speechNarrator.isEnabled() && !audioEngine.isMuted()) {
        speechNarrator.speak(reply);
      }
    }
    this._syncStateAndDOM();
  }

  _onSpeechState(snap) {
    if (!snap) return;
    this._isSpeaking = Boolean(snap.speaking);
    if (snap.speaking && snap.lastText) {
      const clean = sanitizeCaptionText(snap.lastText);
      if (clean) {
        this._captionText = clean;
        this._captionDismissed = false;
        this._captionPinnedUntil = Date.now() + 6500;
      }
    } else if (!snap.speaking) {
      this._captionCharIndex = -1;
    }
    this._syncStateAndDOM();
  }

  _onSpeechBoundary(ev) {
    if (!ev) return;
    this._captionCharIndex = Number.isFinite(ev.charIndex) ? ev.charIndex : -1;
    this._boundaryPulse = 1.0;
    if (ev.text) {
      this._captionText = sanitizeCaptionText(ev.text);
    }
    this._renderCaptionTextNodes();
  }

  _onNavigatorState(snap) {
    if (!snap) return;
    this._isThinking = Boolean(snap.thinking);
    this._isListening = Boolean(snap.listening);
    this._lastProvider = snap.mode || 'live';

    if (snap.lastResponseText && snap.lastResponseAt && snap.lastResponseAt !== this._lastSeenResponseAt) {
      this._lastSeenResponseAt = snap.lastResponseAt;
      const clean = sanitizeCaptionText(snap.lastResponseText);
      if (clean) {
        this._captionText = clean;
        this._captionCharIndex = -1;
        this._captionDismissed = false;
        this._captionPinnedUntil = Date.now() + 9500;
        const latestTrace = snap.traces?.[snap.traces.length - 1];
        this._lastTraceSummary = (latestTrace?.tools || [])
          .slice(0, 2)
          .map((name) => `${name}()`)
          .join(' · ');
      }
    }
    this._syncStateAndDOM();
  }

  _onTourState(snap) {
    if (!snap) return;
    this._tourBannerVisible = Boolean(snap.activeTour || snap.isHunting);
    if (snap.isHunting) {
      this._isThinking = true;
    }
    if (snap.activeCaption) {
      this._captionText = sanitizeCaptionText(snap.activeCaption);
    }
    this._syncStateAndDOM();
  }

  _syncPalette() {
    const pal = resolveAvatarAestheticPalette(this.aestheticId, this.agentState);
    this.holoUniforms.uColor.value.setHex(pal.primaryHex);
    this.holoUniforms.uSecondary.value.setHex(pal.secondaryHex);
    this.holoUniforms.uFillOpacity.value = pal.fillOpacity;
    this.holoUniforms.uScanOpacity.value = pal.scanOpacity;
    this.holoUniforms.uFresnelPower.value = pal.fresnelPower;
    this.holoUniforms.uIsLight.value = pal.isLight ? 1.0 : 0.0;

    this.wireMat.color.setHex(pal.edgeHex);
    this.wireMat.opacity = pal.wireOpacity;

    this.visorBandMat.color.setHex(pal.primaryHex);
    this.visorBandMat.opacity = pal.isLight ? 0.36 : 0.3;
    this.visorWaveMat.color.setHex(pal.visorHex);

    this.outerHaloMat.color.setHex(pal.primaryHex);
    this.outerHaloMat.opacity = pal.isLight ? 0.62 : 0.52;
    this.crownHaloMat.color.setHex(pal.secondaryHex);
    this.crownHaloMat.opacity = pal.isLight ? 0.68 : 0.58;

    this.emitterMat.color.setHex(pal.primaryHex);
    this.rippleMat.color.setHex(pal.primaryHex);
    this.satellites.forEach((sat, idx) => {
      sat.mat.color.setHex(idx === 1 ? pal.secondaryHex : pal.primaryHex);
    });
  }

  _getLocalizedStateLabel(state) {
    const map = {
      idle: t('avatar.stateIdle', null, 'IDLE'),
      listening: t('avatar.stateListening', null, 'LISTENING'),
      thinking: t('avatar.stateThinking', null, 'THINKING'),
      speaking: t('avatar.stateSpeaking', null, 'SPEAKING'),
    };
    return map[state] || map.idle;
  }

  _syncLocalizedDOM() {
    const eyebrow = this.panelEl.querySelector('[data-panel-eyebrow]');
    if (eyebrow) eyebrow.textContent = t('avatar.eyebrow', null, '✦ HOLOGRAPHIC LIVE AGENT');

    if (this.inputEl) {
      this.inputEl.placeholder = t(
        'avatar.inputPlaceholder',
        null,
        "Ask about BigQuery traffic, Jordan's stack, or pilot 3D…"
      );
    }
    if (this.sendBtn) {
      this.sendBtn.textContent = this._busy
        ? t('cmd.thinking', null, 'Thinking…')
        : t('avatar.askBtn', null, 'Ask ↵');
    }

    const tourBtn = this.panelEl.querySelector('[data-quick-tour]');
    if (tourBtn) tourBtn.textContent = t('avatar.quickTour', null, '✦ 2-Min Tour');
    const sqlBtn = this.panelEl.querySelector('[data-quick-sql]');
    if (sqlBtn) sqlBtn.textContent = t('avatar.quickSql', null, 'SQL Traffic');
    const cmdBtn = this.panelEl.querySelector('[data-action="open-cmd"]');
    if (cmdBtn) cmdBtn.textContent = t('avatar.openConsole', null, '⌘K Full Console');
    const replayBtn = this.panelEl.querySelector('[data-panel-replay]');
    if (replayBtn) replayBtn.textContent = `↻ ${t('tour.replay', null, 'Replay')}`;

    this.dockEl.setAttribute('aria-label', t('avatar.ariaDock', null, '3D Holographic Live Agent'));
    this.panelEl.setAttribute('aria-label', t('avatar.ariaDock', null, '3D Holographic Live Agent'));

    this._syncStateAndDOM();
  }

  _syncStateAndDOM() {
    const nextState = resolveAvatarState({
      isThinking: this._isThinking || this._busy,
      isSpeaking: this._isSpeaking,
      isListening: this._isListening,
    });
    if (nextState !== this.agentState) {
      this.agentState = nextState;
      this._syncPalette();
    }

    const stateLabel = this._getLocalizedStateLabel(this.agentState);
    const voiceEnabled = speechNarrator.isEnabled();
    const globalMuted = audioEngine.isMuted();
    const voiceLive = voiceEnabled && !globalMuted;

    // Dock visibility & state
    this.dockEl.hidden = this.mode === 'maximized';
    this.dockEl.dataset.state = this.agentState;
    const dockLbl = this.dockEl.querySelector('[data-dock-label]');
    if (dockLbl) {
      dockLbl.textContent =
        this.agentState === 'idle' ? t('avatar.dockLabel', null, 'AGENT') : stateLabel;
    }

    // Panel visibility & state
    this.panelEl.hidden = this.mode !== 'maximized';
    const panelBadge = this.panelEl.querySelector('[data-panel-badge]');
    const panelStateLbl = this.panelEl.querySelector('[data-panel-state-label]');
    if (panelBadge) panelBadge.dataset.state = this.agentState;
    if (panelStateLbl) panelStateLbl.textContent = stateLabel;

    const providerEl = this.panelEl.querySelector('[data-panel-provider]');
    if (providerEl) {
      providerEl.textContent =
        this._lastProvider === 'live'
          ? t('cmd.modeLive', null, '☁ Live Agent')
          : this._lastProvider === 'gemini'
          ? t('cmd.modeGemini', null, '✦ Gemini BYOK')
          : t('cmd.modeLocal', null, '⚡ Local Symbolic');
    }

    if (this.sendBtn) {
      this.sendBtn.disabled = this._busy || this._isThinking;
      this.sendBtn.textContent =
        this._busy || this._isThinking
          ? t('cmd.thinking', null, 'Thinking…')
          : t('avatar.askBtn', null, 'Ask ↵');
    }

    // Voice buttons across dock, caption & panel
    this.rootEl.querySelectorAll('[data-action="toggle-voice"]').forEach((btn) => {
      btn.classList.toggle('is-active', voiceLive);
      btn.classList.toggle('is-muted', globalMuted);
      btn.setAttribute('aria-pressed', String(voiceLive));
      btn.title = voiceLive
        ? t('avatar.muteVoice', null, 'Mute Agent Voice')
        : t('avatar.enableVoice', null, 'Enable Agent Voice');
    });
    this.rootEl.querySelectorAll('[data-voice-glyph]').forEach((el) => {
      el.textContent = voiceLive ? '🔊' : '🔇';
    });
    const voiceLbl = this.panelEl.querySelector('[data-voice-label]');
    if (voiceLbl) {
      voiceLbl.textContent = voiceLive
        ? t('a11y.speechOn', null, 'Voice On')
        : t('a11y.speechOff', null, 'Voice Off');
    }

    // Contextual caption card visibility (minimized mode)
    const now = Date.now();
    const captionPinned = now < this._captionPinnedUntil;
    const showFloatingCaption =
      this.mode === 'minimized' &&
      shouldShowCaptionCard({
        mode: this.mode,
        state: this.agentState,
        captionText: this._captionText,
        tourBannerVisible: this._tourBannerVisible,
        captionPinned,
        dismissed: this._captionDismissed,
      });

    this.captionEl.hidden = !showFloatingCaption;
    const capBadge = this.captionEl.querySelector('[data-cap-badge]');
    const capStateLbl = this.captionEl.querySelector('[data-cap-state-label]');
    if (capBadge) capBadge.dataset.state = this.agentState;
    if (capStateLbl) capStateLbl.textContent = stateLabel;

    // Trace chip & replay button inside maximized panel
    const traceEl = this.panelEl.querySelector('[data-panel-trace]');
    if (traceEl) {
      traceEl.hidden = !this._lastTraceSummary;
      traceEl.textContent = this._lastTraceSummary;
    }
    const replayBtn = this.panelEl.querySelector('[data-panel-replay]');
    if (replayBtn) {
      replayBtn.hidden = !this._captionText;
    }

    this._renderCaptionTextNodes();
  }

  _renderCaptionTextNodes() {
    const fallbackPrompt =
      this.agentState === 'thinking'
        ? t('avatar.thinkingCaption', null, 'Querying live agent & 3D tools…')
        : t(
            'avatar.readyCaption',
            null,
            'Ask about live BigQuery clickstream metrics, Jordan’s AI/Data stack, or pilot any 3D scene.'
          );
    const activeText =
      this.agentState === 'thinking'
        ? t('avatar.thinkingCaption', null, 'Querying live agent & 3D tools…')
        : this._captionText || fallbackPrompt;

    const seg = segmentCaptionForHighlight(
      activeText,
      this._isSpeaking ? this._captionCharIndex : -1,
      { maxChars: this.mode === 'maximized' ? 280 : 165 }
    );
    const html = seg.active
      ? `${escapeHtml(seg.before)}<mark class="holo-word-active">${escapeHtml(seg.active)}</mark>${escapeHtml(seg.after)}`
      : escapeHtml(seg.before || activeText);

    const capTextEl = this.captionEl.querySelector('[data-cap-text]');
    if (capTextEl) capTextEl.innerHTML = html;

    const panelCapEl = this.panelEl.querySelector('[data-panel-caption]');
    if (panelCapEl) panelCapEl.innerHTML = html;
  }

  _updateAnchorTargets(snapImmediately = false) {
    const w = Math.max(this.viewportWidth, 1);
    const h = Math.max(this.viewportHeight, 1);
    const aspect = w / h;
    const tanHalfFov = Math.tan(THREE.MathUtils.degToRad(this.camera.fov * 0.5));
    const halfH = this.camera.position.z * tanHalfFov;
    const halfW = halfH * aspect;
    const isMobile = w <= 860;

    if (this.mode === 'maximized') {
      if (isMobile) {
        this._targetPos.set(0, halfH * 0.34, 0);
        this._targetScale = 0.74;
      } else {
        // Hover cleanly above the right-hand maximized stage panel
        const rightOffsetPx = 20 + 179;
        const ndcX = 1 - (rightOffsetPx * 2) / w;
        const x = THREE.MathUtils.clamp(ndcX * halfW, -halfW * 0.7, halfW * 0.78);
        const y = halfH * 0.36;
        this._targetPos.set(x, y, 0);
        this._targetScale = h < 740 ? 0.86 : 0.98;
      }
    } else if (isMobile) {
      // Bottom-right clear above GlobalNavDock & mobile compact pill
      const rightOffsetPx = 56;
      const bottomOffsetPx = 158;
      const ndcX = 1 - (rightOffsetPx * 2) / w;
      const ndcY = -1 + (bottomOffsetPx * 2) / h;
      this._targetPos.set(
        THREE.MathUtils.clamp(ndcX * halfW, -halfW * 0.82, halfW * 0.86),
        THREE.MathUtils.clamp(ndcY * halfH, -halfH * 0.72, halfH * 0.6),
        0
      );
      this._targetScale = 0.44;
    } else {
      // Desktop minimized: bottom-right tucked cleanly above Next Trails & compact dock pill
      const rightOffsetPx = 88;
      const bottomOffsetPx = 148;
      const ndcX = 1 - (rightOffsetPx * 2) / w;
      const ndcY = -1 + (bottomOffsetPx * 2) / h;
      this._targetPos.set(
        THREE.MathUtils.clamp(ndcX * halfW, -halfW * 0.8, halfW * 0.88),
        THREE.MathUtils.clamp(ndcY * halfH, -halfH * 0.78, halfH * 0.55),
        0
      );
      this._targetScale = h < 740 ? 0.48 : 0.54;
    }

    if (snapImmediately) {
      this.rootGroup.position.copy(this._targetPos);
      this._currentScale = this._targetScale;
      this.rootGroup.scale.setScalar(this._currentScale);
    }
  }

  _updateVisorWave(elapsedTime, visorAmp) {
    const pos = this.visorPositions;
    const reduced = a11yService.isReducedMotion();
    for (let i = 0; i <= VISOR_SEGMENTS; i += 1) {
      const frac = i / VISOR_SEGMENTS;
      const angle = (frac * 2 - 1) * 0.72;
      const env = Math.sin(frac * Math.PI);
      const wave = reduced
        ? 0
        : (Math.sin(elapsedTime * 19 + i * 1.15) * 0.65 +
            Math.cos(elapsedTime * 11 - i * 0.7) * 0.35) *
          visorAmp *
          0.068 *
          env;
      pos[i * 3] = Math.sin(angle) * 0.432;
      pos[i * 3 + 1] = 0.47 + wave;
      pos[i * 3 + 2] = Math.cos(angle) * 0.442 + 0.032;
    }
    this.visorWaveGeo.attributes.position.needsUpdate = true;
  }

  resize(width, height) {
    this.viewportWidth = Math.max(width || window.innerWidth, 1);
    this.viewportHeight = Math.max(height || window.innerHeight, 1);
    this.camera.aspect = this.viewportWidth / this.viewportHeight;
    this.camera.updateProjectionMatrix();
    this._updateAnchorTargets(false);
  }

  update(rawDelta, elapsedTime, mouseNDC) {
    if (!this.visible) return false;
    const dt = Math.min(Math.max(rawDelta || 0.016, 0.001), 0.1);
    const reduced = a11yService.isReducedMotion();

    // Auto-hide contextual caption after dwell timeout when back in idle
    if (
      this.mode === 'minimized' &&
      !this.captionEl.hidden &&
      this.agentState === 'idle' &&
      Date.now() > this._captionPinnedUntil
    ) {
      this._syncStateAndDOM();
    }

    // Decay Web Speech onboundary impulse smoothly
    if (this._boundaryPulse > 0.004) {
      this._boundaryPulse = Math.max(0, this._boundaryPulse - dt * 3.8);
    }

    // Raycast hover on 3D bust
    let hovered = false;
    if (mouseNDC && mouseNDC.x > -2) {
      this.raycaster.setFromCamera(mouseNDC, this.camera);
      hovered = this.raycaster.intersectObjects(this.hitTargets, false).length > 0;
    }
    this._hovered = hovered;

    // Smoothly glide & scale between minimized dock and maximized showcase
    const lerpFactor = reduced ? 1 : Math.min(1, dt * 8.5);
    this.rootGroup.position.lerp(this._targetPos, lerpFactor);
    const hoverBoost = hovered && this.mode === 'minimized' ? 0.05 : 0;
    this._currentScale += (this._targetScale + hoverBoost - this._currentScale) * lerpFactor;
    this.rootGroup.scale.setScalar(this._currentScale);

    // Compute audio-reactive & state-driven animation parameters
    const ambTelemetry = ambientSoundtrack.getVisualTelemetry?.();
    const ambEnergy = ambTelemetry?.isAudible ? ambTelemetry.energy : 0;
    const mod = computeAvatarAudioModulation({
      state: this.agentState,
      elapsedTime,
      boundaryPulse: this._boundaryPulse,
      ambientEnergy: ambEnergy,
      reducedMotion: reduced,
    });

    // Update Fresnel scanline shader uniforms
    this._scanPhase += dt * mod.scanSpeed;
    this.holoUniforms.uTime.value = this._scanPhase;
    this.holoUniforms.uEnergy.value = mod.energy;

    // Subtle mouse gaze when hovered (disabled under reduced motion)
    const gazeYaw = !reduced && hovered && mouseNDC ? THREE.MathUtils.clamp(mouseNDC.x * 0.25, -0.22, 0.22) : 0;
    const gazePitch = !reduced && hovered && mouseNDC ? THREE.MathUtils.clamp(-mouseNDC.y * 0.14, -0.14, 0.14) : 0;

    this.bustGroup.position.y = mod.bobY;
    this.bustGroup.rotation.y = mod.headYaw * 0.55 + gazeYaw * 0.45;
    this.headGroup.rotation.set(mod.headNod + gazePitch, mod.headYaw * 0.5 + gazeYaw * 0.65, mod.headTilt);

    // Update audio-reactive cyber-visor wave
    this._updateVisorWave(elapsedTime, mod.visorAmp);
    this.visorBand.scale.y = 1 + mod.visorAmp * 0.55;

    // Orbit halo rings & polyhedral hypergraph satellites
    this._haloAngle += dt * mod.haloSpeed;
    this.outerHaloGroup.rotation.y = this._haloAngle;
    this.outerHaloGroup.scale.setScalar(mod.pulseScale);
    this.crownHaloGroup.rotation.y = -this._haloAngle * 1.35;
    this.crownHaloGroup.scale.setScalar(1 + mod.energy * 0.06);

    for (const sat of this.satellites) {
      const a = sat.phase + this._haloAngle * sat.speed;
      sat.mesh.position.set(
        Math.cos(a) * sat.radius,
        sat.yBase + (reduced ? 0 : Math.sin(a * 1.5) * 0.08),
        Math.sin(a) * sat.radius * 0.72
      );
      if (!reduced) {
        sat.mesh.rotation.y += dt * 1.4;
        sat.mesh.rotation.x += dt * 0.9;
      }
    }

    // Emitter pedestal ring pulse & click ripple
    this.emitterRing.scale.setScalar(1 + mod.energy * 0.08);
    if (this._rippleEnergy > 0.005) {
      this._rippleEnergy = Math.max(0, this._rippleEnergy - dt * 1.6);
      const prog = 1 - this._rippleEnergy;
      this.rippleMesh.scale.setScalar(1 + prog * 1.85);
      this.rippleMat.opacity = this._rippleEnergy * 0.6;
    } else {
      this.rippleMat.opacity = 0;
    }

    // Hover tag over minimized bust
    this._updateHoverTag(hovered);

    return hovered;
  }

  _updateHoverTag(hovered) {
    if (!hovered || this.mode !== 'minimized' || !this.visible) {
      this.tagEl.style.opacity = '0';
      this.tagEl.hidden = true;
      return;
    }
    this.camera.updateMatrixWorld();
    this.rootGroup.getWorldPosition(this._worldPos);
    this._worldPos.y += 0.72;
    this._projVec.copy(this._worldPos).project(this.camera);

    const x = THREE.MathUtils.clamp(
      (this._projVec.x * 0.5 + 0.5) * window.innerWidth,
      90,
      window.innerWidth - 90
    );
    const y = THREE.MathUtils.clamp(
      (-this._projVec.y * 0.5 + 0.5) * window.innerHeight - 16,
      56,
      window.innerHeight - 64
    );

    this.tagEl.textContent = t('avatar.hoverTag', null, 'CLICK · LIVE AGENT');
    this.tagEl.hidden = false;
    this.tagEl.style.opacity = '1';
    this.tagEl.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%)`;
  }

  dispose() {
    this._unsubSpeech?.();
    this._unsubBoundary?.();
    this._unsubNav?.();
    this._unsubTour?.();
    this._unsubA11y?.();
    this._unsubLocale?.();
    this.canvas?.removeEventListener('pointerdown', this._onPointerDownCapture, { capture: true });
    if (this.rootEl?.parentNode) this.rootEl.parentNode.removeChild(this.rootEl);
  }
}
