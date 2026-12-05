/**
 * Global Spacetime & Scene Physics HUD
 *
 * Mounts persistently across the entire site:
 * - Compact bottom-left quick bar: Mode (Orbit / Fly / Auto), Freeze/Time badge, Reset [R], Drawer [T]
 * - Collapsible top-right Spacetime Drawer: Time Scale (-3x..+4x), Step Scrub, Audio-Time Lock,
 *   FOV, WASD Speed, Auto-Orbit Speed, World Scale, Bloom Strength/Threshold, Wireframe X-Ray.
 */

import '../styles/spacetime-hud.css';
import { CONTROL_MODES } from '../services/spacetimeControls.js';
import { a11yService, createFocusTrap } from '../services/a11yService.js';

export class SpacetimeHUD {
  constructor(spacetimeController, { aestheticEngine = null, onOpen = null } = {}) {
    this.controller = spacetimeController;
    this.aestheticEngine = aestheticEngine;
    this.onOpen = typeof onOpen === 'function' ? onOpen : null;
    this.isOpen = false;
    this.barExpanded = false;

    this._buildDOM();
    this._bindTopToggleButton();
    this._bindGlobalShortcut();
    this._focusTrap = createFocusTrap(this.drawerEl, {
      onEscape: () => this.setOpen(false),
      returnFocusEl: this.topBtn,
    });

    this._unsub = this.controller.subscribe((snap) => this._syncUI(snap));
    this._unsubAesthetic = this.aestheticEngine?.subscribe((cur) => this._syncAestheticUI(cur));
    this._syncUI(this.controller.getSnapshot());
    if (this.aestheticEngine) {
      this._syncAestheticUI(this.aestheticEngine.getCurrent());
    }

    // Refresh live XYZ camera telemetry gently at 6Hz only while drawer is open
    this._telemetryTimer = setInterval(() => {
      if (this.isOpen) this._syncTelemetry(this.controller.getSnapshot());
    }, 160);
  }

  _buildDOM() {
    this.root = document.createElement('div');
    this.root.id = 'spacetime-hud';
    this.root.className = 'spacetime-hud';

    this.root.innerHTML = `
      <div class="spacetime-bar" data-st-bar role="toolbar" aria-label="Spacetime Quick Controls">
        <button type="button" class="st-pill-btn st-bar-summary" data-st-expand-bar aria-expanded="false" title="Expand Spacetime Quick Controls">
          <span data-st-summary-label>Orbit · 1.0×</span>
          <span class="st-bar-chevron" aria-hidden="true">▸</span>
        </button>
        <div class="st-bar-items" data-st-bar-items hidden>
          <button type="button" class="st-pill-btn is-active" data-st-mode="orbit" title="Orbit: Drag rotate, Right/Shift-drag pan, Scroll zoom, WASD+QE glide">Orbit</button>
          <button type="button" class="st-pill-btn" data-st-mode="fly" title="Free Fly: Drag look, WASD fly, Q/E vertical, Z/C roll">Fly</button>
          <button type="button" class="st-pill-btn" data-st-mode="cinematic" title="Auto-Orbit turntable">Auto</button>
          <span class="st-bar-divider" aria-hidden="true"></span>
          <button type="button" class="st-pill-btn st-pill-btn--frozen" data-st-freeze title="Freeze / Resume Time [Space]">⏸ <span data-st-speed-badge>1.0×</span></button>
          <button type="button" class="st-pill-btn" data-st-reset-cam title="Reset Camera View [R]">↺</button>
          <button type="button" class="st-pill-btn" data-st-toggle-drawer title="Open Spacetime Physics & Scene Parameters [T]">⚙</button>
          <button type="button" class="st-pill-btn" data-st-collapse-bar title="Collapse Quick Bar">◂</button>
        </div>
      </div>

      <aside class="spacetime-drawer" data-st-drawer hidden aria-label="Spacetime Physics and Animation Parameters">
        <div class="st-header">
          <div>
            <span class="st-eyebrow">GLOBAL PHYSICS ENGINE</span>
            <h2 class="st-title">Spacetime &amp; Controls</h2>
          </div>
          <button type="button" class="st-close-btn" data-st-close aria-label="Close Spacetime Controls">&times;</button>
        </div>

        <div class="st-section">
          <span class="st-eyebrow">Render Aesthetic [V]</span>
          <div class="st-aesthetic-grid" data-st-aesthetics>
            ${
              this.aestheticEngine
                ? this.aestheticEngine
                    .getAll()
                    .map(
                      (a) =>
                        `<button type="button" class="st-aesthetic-chip" data-st-aesthetic="${a.id}"><span class="st-aesthetic-dot" style="background:${a.swatches[1]};box-shadow:0 0 6px ${a.swatches[2]};"></span><span>${a.shortName}</span></button>`
                    )
                    .join('')
                : ''
            }
          </div>
        </div>

        <div class="st-section">
          <span class="st-eyebrow">Camera Control Mode</span>
          <div class="st-mode-grid">
            <button type="button" class="st-pill-btn" data-st-mode="orbit">Orbit</button>
            <button type="button" class="st-pill-btn" data-st-mode="fly">Free Fly</button>
            <button type="button" class="st-pill-btn" data-st-mode="cinematic">Auto-Orbit</button>
          </div>
          <p class="st-hint" data-st-hint></p>
        </div>

        <div class="st-section">
          <span class="st-eyebrow">Physical Time Manipulation</span>
          <div class="st-slider-row">
            <div class="st-slider-head">
              <span>Time Scale</span>
              <strong data-val="timeScale">1.00×</strong>
            </div>
            <input class="st-range" type="range" min="-3" max="4" step="0.05" value="1" data-param="timeScale" />
          </div>
          <div class="st-preset-row">
            <button type="button" class="st-pill-btn" data-time-preset="-1">-1× Rev</button>
            <button type="button" class="st-pill-btn" data-time-preset="0">0× Freeze</button>
            <button type="button" class="st-pill-btn" data-time-preset="0.25">0.25×</button>
            <button type="button" class="st-pill-btn" data-time-preset="1">1×</button>
            <button type="button" class="st-pill-btn" data-time-preset="2.5">2.5×</button>
          </div>
          <div class="st-actions-row">
            <button type="button" class="st-pill-btn" data-step-time="-0.25" style="justify-content:center;">&laquo; Step -0.25s</button>
            <button type="button" class="st-pill-btn" data-step-time="0.25" style="justify-content:center;">Step +0.25s &raquo;</button>
          </div>
          <label class="st-toggle-row">
            <span>Lock Audio BPM to Time Scale</span>
            <input type="checkbox" data-toggle="syncAudioTempo" />
          </label>
        </div>

        <div class="st-section">
          <span class="st-eyebrow">Space &amp; Scene Parameters</span>
          <div class="st-slider-row">
            <div class="st-slider-head">
              <span>Lens FOV</span>
              <strong data-val="fov">70°</strong>
            </div>
            <input class="st-range" type="range" min="35" max="115" step="1" value="70" data-param="fov" />
          </div>

          <div class="st-slider-row">
            <div class="st-slider-head">
              <span>WASD + QE Move Speed</span>
              <strong data-val="moveSpeed">1.0×</strong>
            </div>
            <input class="st-range" type="range" min="0.3" max="3" step="0.1" value="1" data-param="moveSpeed" />
          </div>

          <div class="st-slider-row">
            <div class="st-slider-head">
              <span>Auto-Orbit Velocity</span>
              <strong data-val="autoOrbitSpeed">0.35 rad/s</strong>
            </div>
            <input class="st-range" type="range" min="-1.6" max="1.6" step="0.05" value="0.35" data-param="autoOrbitSpeed" />
          </div>

          <div class="st-slider-row">
            <div class="st-slider-head">
              <span>Spatial World Scale</span>
              <strong data-val="worldScale">1.00×</strong>
            </div>
            <input class="st-range" type="range" min="0.5" max="1.8" step="0.05" value="1" data-param="worldScale" />
          </div>

          <div class="st-slider-row">
            <div class="st-slider-head">
              <span>Bloom Luminance</span>
              <strong data-val="bloomStrength">1.50</strong>
            </div>
            <input class="st-range" type="range" min="0" max="3" step="0.05" value="1.5" data-param="bloomStrength" />
          </div>

          <div class="st-slider-row">
            <div class="st-slider-head">
              <span>Bloom Threshold</span>
              <strong data-val="bloomThreshold">0.85</strong>
            </div>
            <input class="st-range" type="range" min="0.25" max="1" step="0.02" value="0.85" data-param="bloomThreshold" />
          </div>

          <label class="st-toggle-row">
            <span>Wireframe / X-Ray Topology</span>
            <input type="checkbox" data-toggle="wireframeMode" />
          </label>
        </div>

        <div class="st-telemetry">
          <span>CAM <strong data-cam-xyz>0.0, 0.0, 6.0</strong></span>
          <span>t <strong data-sim-time>0.0s</strong></span>
        </div>

        <div class="st-actions-row">
          <button type="button" class="st-pill-btn" data-st-reset-cam style="justify-content:center;">Reset View [R]</button>
          <button type="button" class="st-pill-btn" data-st-reset-all style="justify-content:center;">Reset All</button>
        </div>
      </aside>
    `;

    document.body.appendChild(this.root);

    this.barEl = this.root.querySelector('[data-st-bar]');
    this.barSummaryBtn = this.root.querySelector('[data-st-expand-bar]');
    this.barSummaryLabelEl = this.root.querySelector('[data-st-summary-label]');
    this.barItemsEl = this.root.querySelector('[data-st-bar-items]');
    this.drawerEl = this.root.querySelector('[data-st-drawer]');
    this.hintEl = this.root.querySelector('[data-st-hint]');
    this.speedBadgeEl = this.root.querySelector('[data-st-speed-badge]');
    this.freezeBtn = this.root.querySelector('[data-st-freeze]');
    this.drawerToggleBtn = this.root.querySelector('[data-st-toggle-drawer]');
    this.camXyzEl = this.root.querySelector('[data-cam-xyz]');
    this.simTimeEl = this.root.querySelector('[data-sim-time]');

    this.barSummaryBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      this._setBarExpanded(true);
    });
    this.root.querySelector('[data-st-collapse-bar]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this._setBarExpanded(false);
    });

    // Aesthetic chips inside Spacetime drawer
    this.root.querySelectorAll('[data-st-aesthetic]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.aestheticEngine?.setAesthetic(btn.dataset.stAesthetic);
      });
    });

    // Mode buttons (both bottom quick bar & inside drawer)
    this.root.querySelectorAll('[data-st-mode]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.controller.setMode(btn.dataset.stMode);
      });
    });

    this.freezeBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.controller.toggleFreeze();
    });

    this.drawerToggleBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.setOpen(!this.isOpen);
    });

    this.root.querySelector('[data-st-close]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.setOpen(false);
    });

    this.root.querySelectorAll('[data-st-reset-cam]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.controller.resetCamera(true);
      });
    });

    this.root.querySelector('[data-st-reset-all]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.controller.resetAll();
    });

    this.root.querySelectorAll('[data-time-preset]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.controller.setTimeScale(Number(btn.dataset.timePreset));
      });
    });

    this.root.querySelectorAll('[data-step-time]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.controller.stepTime(Number(btn.dataset.stepTime));
      });
    });

    this.root.querySelectorAll('[data-param]').forEach((input) => {
      input.addEventListener('input', (e) => {
        e.stopPropagation();
        const key = input.dataset.param;
        const val = Number(input.value);
        if (key === 'timeScale') this.controller.setTimeScale(val);
        else if (key === 'fov') this.controller.setFov(val);
        else if (key === 'moveSpeed') this.controller.setMoveSpeed(val);
        else if (key === 'autoOrbitSpeed') this.controller.setAutoOrbitSpeed(val);
        else if (key === 'worldScale') this.controller.setWorldScale(val);
        else if (key === 'bloomStrength') this.controller.setBloom({ strength: val });
        else if (key === 'bloomThreshold') this.controller.setBloom({ threshold: val });
      });
    });

    this.root.querySelectorAll('[data-toggle]').forEach((cb) => {
      cb.addEventListener('change', (e) => {
        e.stopPropagation();
        const key = cb.dataset.toggle;
        if (key === 'syncAudioTempo') this.controller.setSyncAudioTempo(cb.checked);
        else if (key === 'wireframeMode') this.controller.setWireframeMode(cb.checked);
      });
    });
  }

  _bindTopToggleButton() {
    this.topBtn = document.getElementById('spacetime-toggle');
    if (!this.topBtn) return;
    this.topBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.setOpen(!this.isOpen);
    });
  }

  _bindGlobalShortcut() {
    this._onKeyDown = (e) => {
      if (!a11yService.canHandleSingleKey(e)) return;
      if (e.key.toLowerCase() === 't') {
        e.preventDefault();
        this.setOpen(!this.isOpen);
      }
    };
    window.addEventListener('keydown', this._onKeyDown);
  }

  _setBarExpanded(expanded) {
    this.barExpanded = Boolean(expanded);
    if (this.barEl) this.barEl.classList.toggle('is-expanded', this.barExpanded);
    if (this.barSummaryBtn) {
      this.barSummaryBtn.hidden = this.barExpanded;
      this.barSummaryBtn.setAttribute('aria-expanded', String(this.barExpanded));
    }
    if (this.barItemsEl) {
      this.barItemsEl.hidden = !this.barExpanded;
    }
  }

  setOpen(open) {
    const next = Boolean(open);
    if (next === this.isOpen) return;
    this.isOpen = next;
    this.drawerEl.hidden = !this.isOpen;
    this.drawerToggleBtn?.classList.toggle('is-active', this.isOpen);
    this.topBtn?.setAttribute('aria-pressed', String(this.isOpen));
    if (this.isOpen) {
      this.onOpen?.();
      this._syncTelemetry(this.controller.getSnapshot());
      this._focusTrap?.activate(this.topBtn);
    } else {
      this._focusTrap?.deactivate({ restoreFocus: true });
    }
  }

  _syncAestheticUI(current) {
    if (!current || !this.root) return;
    this.root.querySelectorAll('[data-st-aesthetic]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.stAesthetic === current.id);
    });
  }

  _syncTelemetry(snap) {
    if (this.camXyzEl && snap.cameraPos) {
      this.camXyzEl.textContent = `${snap.cameraPos.x.toFixed(1)}, ${snap.cameraPos.y.toFixed(1)}, ${snap.cameraPos.z.toFixed(1)}`;
    }
    if (this.simTimeEl) {
      this.simTimeEl.textContent = `${snap.simElapsedTime.toFixed(1)}s`;
    }
  }

  _syncUI(snap) {
    // Sync mode buttons
    this.root.querySelectorAll('[data-st-mode]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.stMode === snap.mode);
    });
    if (this.hintEl) {
      this.hintEl.textContent = CONTROL_MODES[snap.mode]?.hint || '';
    }

    // Sync quick freeze/speed button
    const isFrozen = snap.frozen || Math.abs(snap.timeScale) < 0.001;
    const isRev = snap.timeScale < -0.001;
    if (this.freezeBtn) {
      this.freezeBtn.classList.toggle('is-active', isFrozen);
      this.freezeBtn.classList.toggle('st-pill-btn--reverse', isRev);
      this.freezeBtn.innerHTML = isFrozen
        ? `▶ <span>FROZEN</span>`
        : `⏸ <span>${snap.timeScale.toFixed(1)}×</span>`;
    }
    if (this.barSummaryLabelEl) {
      const modeName = CONTROL_MODES[snap.mode]?.label || 'Orbit';
      const timeStr = isFrozen ? 'Frozen' : `${snap.timeScale.toFixed(1)}×`;
      this.barSummaryLabelEl.textContent = `${modeName} · ${timeStr}`;
      this.barSummaryBtn?.classList.toggle('is-active', isFrozen || snap.mode !== 'orbit' || Math.abs(snap.timeScale - 1) > 0.05);
    }

    // Sync sliders & value labels
    const setField = (key, value, labelText) => {
      const inp = this.root.querySelector(`[data-param="${key}"]`);
      if (inp && document.activeElement !== inp) inp.value = String(value);
      const lbl = this.root.querySelector(`[data-val="${key}"]`);
      if (lbl) lbl.textContent = labelText;
    };

    setField('timeScale', snap.timeScale, isFrozen ? '0.00× (Frozen)' : `${snap.timeScale.toFixed(2)}×`);
    setField('fov', snap.fov, `${snap.fov}°`);
    setField('moveSpeed', snap.moveSpeed, `${snap.moveSpeed.toFixed(1)}×`);
    setField('autoOrbitSpeed', snap.autoOrbitSpeed, `${snap.autoOrbitSpeed.toFixed(2)} rad/s`);
    setField('worldScale', snap.worldScale, `${snap.worldScale.toFixed(2)}×`);
    setField('bloomStrength', snap.bloomStrength, snap.bloomStrength.toFixed(2));
    setField('bloomThreshold', snap.bloomThreshold, snap.bloomThreshold.toFixed(2));

    const syncCb = this.root.querySelector('[data-toggle="syncAudioTempo"]');
    if (syncCb) syncCb.checked = Boolean(snap.syncAudioTempo);
    const wireCb = this.root.querySelector('[data-toggle="wireframeMode"]');
    if (wireCb) wireCb.checked = Boolean(snap.wireframeMode);

    this._syncTelemetry(snap);
  }

  dispose() {
    clearInterval(this._telemetryTimer);
    window.removeEventListener('keydown', this._onKeyDown);
    this._unsub?.();
    if (this.root && this.root.parentNode) {
      this.root.parentNode.removeChild(this.root);
    }
  }
}
