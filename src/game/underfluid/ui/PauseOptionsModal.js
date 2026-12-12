/**
 * PauseOptionsModal — Unified Pause, Options, Save/Load & Recruiter Demo Shortcuts Overlay
 *
 * Tabs:
 *  - AUDIO:     Master / Music / SFX / Voice volumes + Voiceover Mode (Relay / Alien / Off)
 *  - GAMEPLAY:  Difficulty Preset (Explorer / Souls Classic / Abyssal), Sensitivity, Invert Y,
 *               Controls Hint toggle, World Markers toggle, Language
 *  - DISPLAY:   Bloom Intensity, Fluid Fog/Turbidity, Camera FOV, Reduced Motion / Screen Shake
 *  - SAVES:     3 localStorage Slots (Manual Save, Load, Delete) + JSON Export / Import
 *  - SHORTCUTS: Recruiter & Dev Demo Shortcuts (Watch AI Demo, Warp to Boss, Sandbox Grant,
 *               Codex Reveal-All toggle, Feel Tuner sliders, and Live Kafka Telemetry status feed)
 */

function formatSavedTime(iso) {
  if (!iso) return 'Not saved yet';
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return 'Saved';
    return d.toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return 'Saved';
  }
}

export class PauseOptionsModal {
  constructor({
    onResume,
    onDeployLevel1,
    onReturnToTitle,
    onExitToPortfolio,
    onOptionsChange,
    onResetOptions,
    onCycleVoiceMode,
    onSetLocale,
    onManualSave,
    onLoadSlot,
    onDeleteSlot,
    onExportSlot,
    onImportSlot,
    onExportTelemetry,
    onToggleTutorial,
    onCycleBotMode,
    onWarpToBoss,
    onWarpToZone2,
    onEnterNexus,
    onSandboxGrant,
    onSandboxHeal,
    onUnlockAllDrones,
    onToggleCodexRevealAll,
    onTuningChange,
  } = {}) {
    this.callbacks = {
      onResume,
      onDeployLevel1,
      onReturnToTitle,
      onExitToPortfolio,
      onOptionsChange,
      onResetOptions,
      onCycleVoiceMode,
      onSetLocale,
      onManualSave,
      onLoadSlot,
      onDeleteSlot,
      onExportSlot,
      onImportSlot,
      onExportTelemetry,
      onToggleTutorial,
      onCycleBotMode,
      onWarpToBoss,
      onWarpToZone2,
      onEnterNexus,
      onSandboxGrant,
      onSandboxHeal,
      onUnlockAllDrones,
      onToggleCodexRevealAll,
      onTuningChange,
    };
    this.isOpen = false;
    this.fromTitle = false;
    this.activeTab = 'audio'; // 'audio' | 'gameplay' | 'display' | 'saves' | 'shortcuts'
    this._snapshot = null;
    this._statusMsg = '';
    this._exportText = '';
    this._buildDOM();
  }

  _buildDOM() {
    this.root = document.createElement('div');
    this.root.dataset.hudInteractive = 'true';
    this.root.style.cssText = `
      position: fixed;
      inset: 0;
      z-index: 72;
      display: none;
      align-items: center;
      justify-content: center;
      background: rgba(2, 10, 20, 0.8);
      backdrop-filter: blur(12px);
      font-family: "JetBrains Mono", ui-monospace, monospace;
      color: #e2e8f0;
      padding: 18px;
      pointer-events: auto;
    `;
    this.root.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.root.addEventListener('click', (e) => {
      if (e.target === this.root) this.close();
      e.stopPropagation();
    });
    this.root.addEventListener('wheel', (e) => e.stopPropagation(), { passive: true });

    this.card = document.createElement('div');
    this.card.style.cssText = `
      width: min(820px, 95vw);
      max-height: 86vh;
      display: flex;
      flex-direction: column;
      border-radius: 14px;
      border: 1px solid rgba(94, 234, 212, 0.38);
      background: linear-gradient(160deg, rgba(6, 20, 34, 0.97), rgba(10, 17, 30, 0.98));
      box-shadow: 0 28px 80px rgba(0, 0, 0, 0.72);
      overflow: hidden;
    `;
    this.root.appendChild(this.card);
    document.body.appendChild(this.root);
  }

  open(snapshot, { tab = null, fromTitle = false } = {}) {
    if (tab) this.activeTab = tab;
    this.fromTitle = Boolean(fromTitle);
    this._statusMsg = '';
    this.isOpen = true;
    this.root.style.display = 'flex';
    this.update(snapshot);
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.root.style.display = 'none';
    this.callbacks.onResume?.();
  }

  setStatus(msg) {
    this._statusMsg = msg || '';
    if (this.isOpen) this._render();
  }

  update(snapshot) {
    this._snapshot = snapshot || this._snapshot;
    if (this.isOpen) this._render();
  }

  _sliderRow(key, label, value, min, max, step, fmt = (v) => String(v)) {
    return `
      <label style="display:flex;flex-direction:column;gap:5px;padding:8px 10px;border-radius:9px;border:1px solid rgba(148,163,184,0.2);background:rgba(15,23,42,0.55);">
        <div style="display:flex;justify-content:space-between;font-size:11px;">
          <span style="color:#cbd5e1;">${label}</span>
          <span data-val-for="${key}" style="color:#5eead4;font-weight:700;">${fmt(value)}</span>
        </div>
        <input data-opt-slider="${key}" type="range" min="${min}" max="${max}" step="${step}" value="${value}" style="width:100%;accent-color:#5eead4;cursor:pointer;" />
      </label>
    `;
  }

  _toggleRow(key, label, desc, checked) {
    return `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;padding:9px 11px;border-radius:9px;border:1px solid rgba(148,163,184,0.2);background:rgba(15,23,42,0.55);">
        <div>
          <div style="font-size:11px;font-weight:700;color:#f0fdfa;">${label}</div>
          <div style="font-size:10px;color:#94a3b8;margin-top:2px;">${desc}</div>
        </div>
        <button type="button" data-opt-toggle="${key}" style="cursor:pointer;min-width:68px;padding:5px 11px;border-radius:999px;border:1px solid ${
          checked ? 'rgba(52,211,153,0.75)' : 'rgba(148,163,184,0.38)'
        };background:${checked ? 'rgba(16,185,129,0.24)' : 'rgba(15,23,42,0.85)'};color:${
          checked ? '#a7f3d0' : '#94a3b8'
        };font-family:inherit;font-size:10px;font-weight:700;">
          ${checked ? 'ON' : 'OFF'}
        </button>
      </div>
    `;
  }

  _render() {
    const snap = this._snapshot;
    if (!snap) return;
    const opts = snap.options || {};
    const tabs = [
      { id: 'audio', label: 'AUDIO' },
      { id: 'gameplay', label: 'GAMEPLAY' },
      { id: 'display', label: 'DISPLAY' },
      { id: 'saves', label: 'SAVES' },
      { id: 'shortcuts', label: 'DEMO SHORTCUTS' },
    ];

    let bodyHtml = '';
    if (this.activeTab === 'audio') {
      bodyHtml = `
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:10px;">
          ${this._sliderRow('masterVolume', 'Master Volume', opts.masterVolume ?? 0.85, 0, 1, 0.05, (v) => `${Math.round(v * 100)}%`)}
          ${this._sliderRow('musicVolume', 'Music & Title Theme', opts.musicVolume ?? 0.78, 0, 1, 0.05, (v) => `${Math.round(v * 100)}%`)}
          ${this._sliderRow('sfxVolume', 'Combat & Fluid SFX', opts.sfxVolume ?? 0.85, 0, 1, 0.05, (v) => `${Math.round(v * 100)}%`)}
          ${this._sliderRow('voiceVolume', 'Translator Voiceover', opts.voiceVolume ?? 0.85, 0, 1, 0.05, (v) => `${Math.round(v * 100)}%`)}
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;margin-top:12px;padding:10px 12px;border-radius:10px;border:1px solid rgba(56,189,248,0.3);background:rgba(8,30,48,0.55);">
          <div>
            <div style="font-size:11px;font-weight:700;color:#bae6fd;">XENOLINGUISTIC VOICEOVER MODE</div>
            <div style="font-size:10px;color:#94a3b8;margin-top:2px;">RELAY speaks alien + translated cadence &middot; ALIEN plays synth vocalizations only &middot; OFF mutes speech</div>
          </div>
          <button type="button" data-action="cycle-voice" style="cursor:pointer;padding:6px 14px;border-radius:999px;border:1px solid rgba(56,189,248,0.65);background:rgba(14,116,144,0.35);color:#f0fdfa;font-family:inherit;font-size:10px;font-weight:700;">
            VOICE: ${(snap.voiceMode || 'relay').toUpperCase()}
          </button>
        </div>
      `;
    } else if (this.activeTab === 'gameplay') {
      const diff = opts.difficulty || 'explorer';
      const presets = [
        { id: 'explorer', label: 'EXPLORER ASSIST', desc: '50% dmg taken · 1.45x dodge · 0.48s parry (Recruiter Friendly)' },
        { id: 'classic', label: 'SOULS CLASSIC', desc: '100% dmg · 0.36s parry · Balanced vertical slice' },
        { id: 'hard', label: 'ABYSSAL HARD', desc: '125% dmg · 0.26s parry · Faster enemy telegraphs' },
      ];
      bodyHtml = `
        <div style="margin-bottom:12px;">
          <div style="font-size:10px;letter-spacing:0.12em;color:#7dd3fc;margin-bottom:6px;">DIFFICULTY / ASSIST PRESET</div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:8px;">
            ${presets
              .map(
                (p) => `
              <button type="button" data-diff="${p.id}" style="cursor:pointer;text-align:left;padding:10px 11px;border-radius:10px;border:1px solid ${
                  diff === p.id ? 'rgba(94,234,212,0.85)' : 'rgba(148,163,184,0.28)'
                };background:${diff === p.id ? 'rgba(13,148,136,0.28)' : 'rgba(15,23,42,0.6)'};color:#f0fdfa;font-family:inherit;">
                <div style="font-size:11px;font-weight:700;color:${diff === p.id ? '#5eead4' : '#e2e8f0'};">${p.label}</div>
                <div style="font-size:9px;color:#94a3b8;margin-top:4px;line-height:1.35;">${p.desc}</div>
              </button>
            `
              )
              .join('')}
          </div>
        </div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:10px;">
          ${this._sliderRow('mouseSensitivity', 'Camera Look Sensitivity', opts.mouseSensitivity ?? 1.0, 0.4, 2.2, 0.1, (v) => `${Number(v).toFixed(1)}x`)}
          <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 11px;border-radius:9px;border:1px solid rgba(148,163,184,0.2);background:rgba(15,23,42,0.55);">
            <span style="font-size:11px;color:#cbd5e1;">Tutorial &amp; Subtitles Language</span>
            <select data-action="locale-select" style="cursor:pointer;padding:5px 10px;border-radius:8px;border:1px solid rgba(94,234,212,0.5);background:#081626;color:#f0fdfa;font-family:inherit;font-size:11px;">
              ${['en', 'de', 'es', 'fr', 'pt-BR', 'ja', 'zh', 'ko']
                .map((l) => `<option value="${l}" ${snap.locale === l ? 'selected' : ''}>${l.toUpperCase()}</option>`)
                .join('')}
            </select>
          </div>
          ${this._toggleRow('invertY', 'Invert Camera Y-Axis', 'Flips vertical mouse & right-stick look direction', Boolean(opts.invertY))}
          ${this._toggleRow('showControlsHint', 'Bottom 1-Line Controls Strip', 'Displays compact live KB+Mouse / Gamepad bindings', opts.showControlsHint !== false)}
          ${this._toggleRow('showWorldMarkers', 'Faction World Markers', 'Shows cyan ally chevrons, red hostile HP pips & gold boss crowns', opts.showWorldMarkers !== false)}
          ${this._toggleRow('showObjectivePin', 'Active Objective HUD Pin', 'Opt-in subtle 1-line active expedition directive tucked below top-left vitals', Boolean(opts.showObjectivePin))}
          ${this._toggleRow('showAiTelemetry', 'AI & Gameplay Telemetry Overlay', 'Opt-in Data & AI inspector: live DPS, parry rate, evasions & Kafka stream', Boolean(opts.showAiTelemetry))}
          <div style="margin-top:4px;padding:10px 12px;border-radius:10px;border:1px solid rgba(56,189,248,0.34);background:rgba(8,24,42,0.62);display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
            <div>
              <div style="font-size:10px;letter-spacing:0.12em;color:#38bdf8;font-weight:700;">DATA &amp; AI TELEMETRY EXPORT (ZERO-PII)</div>
              <div style="font-size:10px;color:#cbd5e1;margin-top:2px;">
                ${
                  snap.telemetrySummary
                    ? `Rare+ Rate: <strong>${snap.telemetrySummary.actualRarePct}%</strong> (EV ${snap.telemetrySummary.expectedZ1Pct}%–${snap.telemetrySummary.expectedZ2Pct}%) · Pity: ${snap.telemetrySummary.pityTriggers} · Relics: ${snap.telemetrySummary.worldPickups}/4 · Kafka: ${snap.telemetrySummary.kafkaEvents}`
                    : 'Download combat metrics, TAS splits, Markov pity-cap loot EV vs actuals & Kafka counts.'
                }
              </div>
            </div>
            <div style="display:flex;gap:6px;">
              <button type="button" data-export-telemetry="json" style="cursor:pointer;padding:6px 10px;border-radius:7px;border:1px solid rgba(56,189,248,0.75);background:rgba(14,116,144,0.32);color:#e0f2fe;font-family:inherit;font-size:10px;font-weight:700;">&#11015; JSON</button>
              <button type="button" data-export-telemetry="csv" style="cursor:pointer;padding:6px 10px;border-radius:7px;border:1px solid rgba(52,211,153,0.72);background:rgba(6,78,59,0.34);color:#a7f3d0;font-family:inherit;font-size:10px;font-weight:700;">&#11015; CSV</button>
            </div>
          </div>
        </div>
      `;
    } else if (this.activeTab === 'display') {
      const qual = opts.graphicsQuality || 'balanced';
      const qualPresets = [
        { id: 'performance', label: 'PERFORMANCE', desc: '1.0x pixel scale · Lean bloom · Best for laptop iGPUs' },
        { id: 'balanced', label: 'BALANCED', desc: '1.5x pixel scale · ACES Filmic lighting · Smooth 60 FPS' },
        { id: 'ultra', label: 'ULTRA FIDELITY', desc: '2.0x Retina DPR · Rich ACES bloom · Full particle density' },
      ];
      bodyHtml = `
        <div style="margin-bottom:12px;">
          <div style="font-size:10px;letter-spacing:0.12em;color:#7dd3fc;margin-bottom:6px;">GRAPHICS FIDELITY VS. PERFORMANCE</div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:8px;">
            ${qualPresets
              .map(
                (q) => `
              <button type="button" data-quality="${q.id}" style="cursor:pointer;text-align:left;padding:10px 11px;border-radius:10px;border:1px solid ${
                  qual === q.id ? 'rgba(94,234,212,0.85)' : 'rgba(148,163,184,0.28)'
                };background:${qual === q.id ? 'rgba(13,148,136,0.28)' : 'rgba(15,23,42,0.6)'};color:#f0fdfa;font-family:inherit;">
                <div style="font-size:11px;font-weight:700;color:${qual === q.id ? '#5eead4' : '#e2e8f0'};">${q.label}</div>
                <div style="font-size:9px;color:#94a3b8;margin-top:4px;line-height:1.35;">${q.desc}</div>
              </button>
            `
              )
              .join('')}
          </div>
        </div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:10px;">
          ${this._sliderRow('bloomStrength', 'Bioluminescent Bloom', opts.bloomStrength ?? 0.72, 0.0, 1.4, 0.05, (v) => Number(v).toFixed(2))}
          ${this._sliderRow('fogDensity', 'Fluid Turbidity / Fog', opts.fogDensity ?? 0.017, 0.006, 0.036, 0.002, (v) => Number(v).toFixed(3))}
          ${this._sliderRow('fov', 'Camera Field of View (FOV)', opts.fov ?? 64, 52, 84, 1, (v) => `${Math.round(v)}°`)}
          ${this._toggleRow('reducedMotion', 'Reduced Motion & Screen Shake', 'Disables combat camera shake and intense impact flashes', Boolean(opts.reducedMotion))}
        </div>
      `;
    } else if (this.activeTab === 'saves') {
      const slots = snap.saveSlots || [];
      bodyHtml = `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:10px;">
          <div style="font-size:10px;color:#94a3b8;">Auto-saves on discoveries, upgrades &amp; boss defeats. Manual save captures your current zone &amp; Codex.</div>
          ${
            !this.fromTitle
              ? `<button type="button" data-action="manual-save" style="cursor:pointer;padding:7px 14px;border-radius:8px;border:1px solid rgba(52,211,153,0.8);background:rgba(16,185,129,0.28);color:#f0fdfa;font-family:inherit;font-size:11px;font-weight:700;">&#10003; SAVE NOW (SLOT 0${snap.activeSlot || 1})</button>`
              : ''
          }
        </div>
        <div style="display:flex;flex-direction:column;gap:8px;">
          ${slots
            .map(
              (s) => `
            <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;padding:10px 12px;border-radius:10px;border:1px solid ${
                s.active ? 'rgba(94,234,212,0.8)' : 'rgba(148,163,184,0.25)'
              };background:${s.active ? 'rgba(13,148,136,0.18)' : 'rgba(15,23,42,0.58)'};">
              <div>
                <div style="font-size:11px;font-weight:700;color:${s.active ? '#5eead4' : '#f0fdfa'};">
                  SLOT 0${s.slot} ${s.active ? '&middot; ACTIVE' : ''}
                </div>
                <div style="font-size:10px;color:#94a3b8;margin-top:3px;">
                  ${
                    s.empty
                      ? 'Empty Slot'
                      : `${(s.lastZone || 'sanctuary').toUpperCase()} &middot; &#10022; ${s.shards || 0} &middot; &#10070; ${s.bossCores || 0} Cores &middot; Codex ${s.codexDiscovered || 4}/${snap.codexTotal || 13} &middot; ${formatSavedTime(s.savedAt)}`
                  }
                </div>
              </div>
              <div style="display:flex;gap:6px;">
                <button type="button" data-slot-load="${s.slot}" style="cursor:pointer;padding:5px 11px;border-radius:7px;border:1px solid rgba(56,189,248,0.6);background:rgba(14,116,144,0.3);color:#e0f2fe;font-family:inherit;font-size:10px;font-weight:700;">${s.active ? 'RELOAD' : 'LOAD'}</button>
                <button type="button" data-slot-export="${s.slot}" style="cursor:pointer;padding:5px 10px;border-radius:7px;border:1px solid rgba(148,163,184,0.4);background:rgba(30,41,59,0.7);color:#cbd5e1;font-family:inherit;font-size:10px;">EXPORT</button>
                <button type="button" data-slot-delete="${s.slot}" style="cursor:pointer;padding:5px 9px;border-radius:7px;border:1px solid rgba(244,63,94,0.48);background:rgba(159,18,57,0.25);color:#fecdd3;font-family:inherit;font-size:10px;">DEL</button>
              </div>
            </div>
          `
            )
            .join('')}
        </div>
        <div style="margin-top:12px;padding:10px 12px;border-radius:10px;border:1px solid rgba(148,163,184,0.22);background:rgba(6,16,28,0.75);">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
            <span style="font-size:10px;letter-spacing:0.1em;color:#7dd3fc;">JSON SAVE PORTABILITY (EXPORT / IMPORT INTO ACTIVE SLOT 0${snap.activeSlot || 1})</span>
            <button type="button" data-action="import-json" style="cursor:pointer;padding:4px 10px;border-radius:6px;border:1px solid rgba(250,204,21,0.55);background:rgba(113,63,18,0.32);color:#fef08a;font-family:inherit;font-size:10px;font-weight:700;">IMPORT JSON</button>
          </div>
          <textarea data-el="save-json" rows="4" placeholder="Click EXPORT on any slot above to copy JSON, or paste save JSON here and click IMPORT JSON..." style="width:100%;box-sizing:border-box;border-radius:7px;border:1px solid rgba(148,163,184,0.3);background:#040d18;color:#a7f3d0;font-family:inherit;font-size:10px;padding:8px;resize:vertical;">${this._exportText}</textarea>
        </div>
      `;
    } else if (this.activeTab === 'shortcuts') {
      const tel = snap.telemetry || { mode: 'mock', events: [] };
      const telBadgeColor = tel.mode === 'live' ? '#34d399' : '#fbbf24';
      const tuning = snap.tuning || {};
      bodyHtml = `
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:10px;">
          <!-- Recruiter Quick-Demo Actions -->
          <div style="padding:11px;border-radius:10px;border:1px solid rgba(250,204,21,0.35);background:rgba(30,22,12,0.45);display:flex;flex-direction:column;gap:7px;">
            <div style="font-size:10px;letter-spacing:0.12em;color:#fde047;font-weight:700;">RECRUITER &amp; DEMO SHORTCUTS</div>
            <button type="button" data-action="cycle-bot" style="cursor:pointer;padding:7px 10px;border-radius:7px;border:1px solid rgba(192,132,252,0.6);background:rgba(88,28,135,0.35);color:#f5d0fe;font-family:inherit;font-size:10px;font-weight:700;">
              AUTOPILOT: ${(snap.botMode || 'human').toUpperCase()} (CYCLE AI / TAS)
            </button>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">
              <button type="button" data-action="warp-boss" style="cursor:pointer;padding:7px 8px;border-radius:7px;border:1px solid rgba(244,63,94,0.6);background:rgba(159,18,57,0.3);color:#fecdd3;font-family:inherit;font-size:10px;font-weight:700;">WARP: VEX-KHAR</button>
              <button type="button" data-action="warp-zone2" style="cursor:pointer;padding:7px 8px;border-radius:7px;border:1px solid rgba(192,132,252,0.65);background:rgba(88,28,135,0.35);color:#f5d0fe;font-family:inherit;font-size:10px;font-weight:700;">WARP: ZONE 2 CHASM</button>
              <button type="button" data-action="enter-nexus" style="cursor:pointer;padding:7px 8px;border-radius:7px;border:1px solid rgba(52,211,153,0.6);background:rgba(6,78,59,0.45);color:#a7f3d0;font-family:inherit;font-size:10px;font-weight:700;">NEXUS 3D SKILLS</button>
              <button type="button" data-action="unlock-drones" style="cursor:pointer;padding:7px 8px;border-radius:7px;border:1px solid rgba(56,189,248,0.6);background:rgba(14,116,144,0.35);color:#bae6fd;font-family:inherit;font-size:10px;font-weight:700;">UNLOCK ALL DRONES</button>
              <button type="button" data-action="sandbox-grant" style="cursor:pointer;padding:7px 8px;border-radius:7px;border:1px solid rgba(250,204,21,0.55);background:rgba(113,63,18,0.3);color:#fef08a;font-family:inherit;font-size:10px;font-weight:700;">+1500 &#10022; / +2 &#10070;</button>
              <button type="button" data-action="sandbox-heal" style="cursor:pointer;padding:7px 8px;border-radius:7px;border:1px solid rgba(52,211,153,0.55);background:rgba(8,51,68,0.55);color:#a7f3d0;font-family:inherit;font-size:10px;font-weight:700;">FULL HEAL</button>
            </div>
            <button type="button" data-action="toggle-tutorial" style="cursor:pointer;padding:6px 10px;border-radius:7px;border:1px solid rgba(56,189,248,0.4);background:rgba(15,23,42,0.7);color:#bae6fd;font-family:inherit;font-size:10px;">
              TOGGLE TUTORIAL CARD${snap.activeDevice === 'gamepad' ? '' : ' [H]'}
            </button>
            ${this._toggleRow(
              'codexRevealAll',
              'Codex: Preview All Entries',
              'Temporarily unlocks all active Field Codex entries for review without altering saves',
              Boolean(snap.codexRevealAll)
            )}
          </div>

          <!-- Live Kafka -> BigQuery Gameplay Telemetry Feed -->
          <div style="padding:11px;border-radius:10px;border:1px solid rgba(52,211,153,0.38);background:rgba(6,24,30,0.62);display:flex;flex-direction:column;gap:7px;">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <span style="font-size:10px;letter-spacing:0.12em;color:#5eead4;font-weight:700;">KAFKA &rarr; BIGQUERY TELEMETRY</span>
              <span style="font-size:9px;padding:2px 7px;border-radius:999px;border:1px solid ${telBadgeColor}88;color:${telBadgeColor};font-weight:700;">
                ${tel.mode === 'live' ? '● LIVE PIPELINE' : '○ LOCAL MOCK'}
              </span>
            </div>
            <div style="font-size:9px;color:#94a3b8;line-height:1.4;">
              Topic: <span style="color:#e2e8f0;">${tel.topic || 'portfolio-clickstream'}</span> &middot; Partition <span style="color:#5eead4;">#${tel.partition ?? 0}</span> &middot; Zero-PII session UUID
            </div>
            <div style="display:flex;flex-direction:column;gap:4px;max-height:155px;overflow-y:auto;padding-right:2px;">
              ${
                (tel.events || []).length === 0
                  ? '<div style="font-size:10px;color:#64748b;padding:8px 0;">Events stream here as you play (demo_start, biome changes, boss pulls, codex unlocks)...</div>'
                  : tel.events
                      .slice(0, 8)
                      .map(
                        (ev) => `
                    <div style="display:flex;justify-content:space-between;gap:6px;padding:4px 7px;border-radius:6px;background:rgba(15,23,42,0.75);font-size:9px;">
                      <span style="color:#67e8f9;font-weight:600;">${ev.event_type}</span>
                      <span style="color:#94a3b8;">${ev.status || 'queued'} &middot; ${ev.timeLabel || ''}</span>
                    </div>
                  `
                      )
                      .join('')
              }
            </div>
          </div>
        </div>

        <!-- Compact Physics Feel Sliders -->
        <div style="margin-top:10px;display:grid;grid-template-columns:repeat(auto-fit,minmax(195px,1fr));gap:8px;">
          ${this._sliderRow('tune_linearDrag', 'Fluid Drag', tuning.linearDrag ?? 2.45, 1.0, 4.5, 0.1, (v) => Number(v).toFixed(2))}
          ${this._sliderRow('tune_dashSpeed', 'Dash Impulse', tuning.dashSpeed ?? 24.5, 14, 34, 0.5, (v) => Number(v).toFixed(1))}
          ${this._sliderRow('tune_parryWindow', 'Parry Window (s)', tuning.parryWindow ?? 0.36, 0.16, 0.52, 0.02, (v) => `${Number(v).toFixed(2)}s`)}
        </div>
      `;
    }

    this.card.innerHTML = `
      <!-- Header -->
      <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;padding:14px 18px;border-bottom:1px solid rgba(94,234,212,0.2);background:rgba(4,14,24,0.82);">
        <div>
          <div style="font-size:10px;letter-spacing:0.18em;color:#5eead4;">SILICATE // UNDERFLUID</div>
          <div style="font-size:15px;font-weight:700;color:#f0fdfa;margin-top:2px;">${
            this.fromTitle
              ? 'OPTIONS &amp; SAVES'
              : snap.inTutorial
              ? 'LEVEL 0 // CALIBRATION PAUSED'
              : 'PAUSED // OPTIONS'
          }</div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          ${
            snap.inTutorial && !this.fromTitle
              ? `<button type="button" data-action="deploy-level1" style="cursor:pointer;padding:7px 14px;border-radius:8px;border:1px solid rgba(52,211,153,0.9);background:linear-gradient(135deg,rgba(16,185,129,0.42),rgba(13,148,136,0.42));color:#ffffff;font-family:inherit;font-size:11px;font-weight:700;box-shadow:0 0 16px rgba(16,185,129,0.28);">&#9654; DEPLOY TO LEVEL 1</button>`
              : ''
          }
          <button type="button" data-action="resume" style="cursor:pointer;padding:7px 14px;border-radius:8px;border:1px solid rgba(94,234,212,0.8);background:rgba(13,148,136,0.34);color:#ffffff;font-family:inherit;font-size:11px;font-weight:700;">
            ${
              this.fromTitle
                ? snap.activeDevice === 'gamepad'
                  ? '&larr; BACK [B]'
                  : '&larr; BACK TO TITLE'
                : snap.activeDevice === 'gamepad'
                ? '&#9654; RESUME [B / MENU]'
                : '&#9654; RESUME [ESC]'
            }
          </button>
          ${
            !this.fromTitle
              ? `<button type="button" data-action="to-title" style="cursor:pointer;padding:7px 12px;border-radius:8px;border:1px solid rgba(148,163,184,0.4);background:rgba(15,23,42,0.8);color:#e2e8f0;font-family:inherit;font-size:10px;font-weight:600;">TITLE SCREEN</button>`
              : ''
          }
          <button type="button" data-action="exit-portfolio" style="cursor:pointer;padding:7px 12px;border-radius:8px;border:1px solid rgba(148,163,184,0.35);background:transparent;color:#94a3b8;font-family:inherit;font-size:10px;">
            &larr; PORTFOLIO
          </button>
        </div>
      </div>

      <!-- Tab Bar -->
      <div style="display:flex;gap:6px;padding:10px 18px;border-bottom:1px solid rgba(148,163,184,0.16);overflow-x:auto;background:rgba(6,16,28,0.6);">
        ${tabs
          .map(
            (t) => `
          <button type="button" data-tab="${t.id}" data-active="${this.activeTab === t.id ? 'true' : 'false'}" style="cursor:pointer;padding:6px 12px;border-radius:999px;border:1px solid ${
              this.activeTab === t.id ? 'rgba(94,234,212,0.85)' : 'rgba(148,163,184,0.28)'
            };background:${
              this.activeTab === t.id ? 'rgba(13,148,136,0.3)' : 'rgba(15,23,42,0.55)'
            };color:${this.activeTab === t.id ? '#f0fdfa' : '#94a3b8'};font-family:inherit;font-size:10px;font-weight:700;letter-spacing:0.08em;white-space:nowrap;">
            ${t.label}
          </button>
        `
          )
          .join('')}
      </div>

      <!-- Tab Content -->
      <div style="padding:16px 18px;overflow-y:auto;flex:1;">
        ${bodyHtml}
        ${
          this._statusMsg
            ? `<div style="margin-top:10px;padding:7px 11px;border-radius:8px;border:1px solid rgba(94,234,212,0.45);background:rgba(13,148,136,0.18);font-size:10px;color:#99f6e4;">${this._statusMsg}</div>`
            : ''
        }
      </div>

      <!-- Footer -->
      <div style="display:flex;justify-content:space-between;align-items:center;padding:10px 18px;border-top:1px solid rgba(148,163,184,0.16);background:rgba(4,14,24,0.75);font-size:10px;color:#94a3b8;">
        <span>All options persist locally across sessions</span>
        <button type="button" data-action="reset-options" style="cursor:pointer;padding:4px 10px;border-radius:6px;border:1px solid rgba(148,163,184,0.35);background:transparent;color:#cbd5e1;font-family:inherit;font-size:10px;">
          RESET DEFAULTS
        </button>
      </div>
    `;

    this._bindEvents();
  }

  _bindEvents() {
    this.card.querySelector('[data-action="deploy-level1"]')?.addEventListener('click', () => {
      this.isOpen = false;
      this.root.style.display = 'none';
      this.callbacks.onDeployLevel1?.();
    });
    this.card.querySelector('[data-action="resume"]')?.addEventListener('click', () => this.close());
    this.card.querySelector('[data-action="to-title"]')?.addEventListener('click', () => {
      this.isOpen = false;
      this.root.style.display = 'none';
      this.callbacks.onReturnToTitle?.();
    });
    this.card.querySelector('[data-action="exit-portfolio"]')?.addEventListener('click', () => {
      this.isOpen = false;
      this.root.style.display = 'none';
      this.callbacks.onExitToPortfolio?.();
    });
    this.card.querySelector('[data-action="reset-options"]')?.addEventListener('click', () => {
      this.callbacks.onResetOptions?.();
      this.setStatus('Restored default audio, gameplay & display options.');
    });
    this.card.querySelectorAll('[data-export-telemetry]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const fmt = btn.dataset.exportTelemetry;
        this.callbacks.onExportTelemetry?.(fmt);
        this.setStatus(`Exported zero-PII gameplay & loot-balance telemetry (${fmt.toUpperCase()}).`);
      });
    });

    this.card.querySelectorAll('[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.activeTab = btn.dataset.tab;
        this._statusMsg = '';
        this._render();
      });
    });

    this.card.querySelectorAll('[data-opt-slider]').forEach((input) => {
      input.addEventListener('input', () => {
        const key = input.dataset.optSlider;
        const val = Number(input.value);
        if (key.startsWith('tune_')) {
          const tuneKey = key.slice(5);
          this.callbacks.onTuningChange?.(tuneKey, val);
        } else {
          this.callbacks.onOptionsChange?.({ [key]: val });
        }
        const badge = this.card.querySelector(`[data-val-for="${key}"]`);
        if (badge) {
          if (key.includes('Volume')) badge.textContent = `${Math.round(val * 100)}%`;
          else if (key === 'fov') badge.textContent = `${Math.round(val)}°`;
          else if (key === 'mouseSensitivity') badge.textContent = `${val.toFixed(1)}x`;
          else if (key === 'fogDensity') badge.textContent = val.toFixed(3);
          else if (key === 'tune_parryWindow') badge.textContent = `${val.toFixed(2)}s`;
          else badge.textContent = val.toFixed(2);
        }
      });
    });

    this.card.querySelectorAll('[data-opt-toggle]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.optToggle;
        if (key === 'codexRevealAll') {
          this.callbacks.onToggleCodexRevealAll?.();
          return;
        }
        const cur = Boolean(this._snapshot?.options?.[key]);
        this.callbacks.onOptionsChange?.({ [key]: !cur });
      });
    });

    this.card.querySelectorAll('[data-diff]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.callbacks.onOptionsChange?.({ difficulty: btn.dataset.diff });
      });
    });

    this.card.querySelectorAll('[data-quality]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.callbacks.onOptionsChange?.({ graphicsQuality: btn.dataset.quality });
      });
    });

    this.card.querySelector('[data-action="cycle-voice"]')?.addEventListener('click', () => {
      this.callbacks.onCycleVoiceMode?.();
    });
    this.card.querySelector('[data-action="locale-select"]')?.addEventListener('change', (e) => {
      this.callbacks.onSetLocale?.(e.target.value);
    });

    this.card.querySelector('[data-action="manual-save"]')?.addEventListener('click', () => {
      this.callbacks.onManualSave?.();
      this.setStatus('Game saved cleanly to active slot.');
    });

    this.card.querySelectorAll('[data-slot-load]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const slot = Number(btn.dataset.slotLoad);
        this.callbacks.onLoadSlot?.(slot);
        this.setStatus(`Loaded Slot 0${slot}.`);
      });
    });
    this.card.querySelectorAll('[data-slot-export]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const slot = Number(btn.dataset.slotExport);
        const json = this.callbacks.onExportSlot?.(slot) || '';
        this._exportText = json;
        if (navigator.clipboard?.writeText && json) {
          navigator.clipboard.writeText(json).catch(() => {});
          this.setStatus(`Exported Slot 0${slot} JSON (copied to clipboard).`);
        } else {
          this.setStatus(`Exported Slot 0${slot} JSON below.`);
        }
      });
    });
    this.card.querySelectorAll('[data-slot-delete]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const slot = Number(btn.dataset.slotDelete);
        this.callbacks.onDeleteSlot?.(slot);
        this.setStatus(`Erased Slot 0${slot}.`);
      });
    });
    this.card.querySelector('[data-action="import-json"]')?.addEventListener('click', () => {
      const textarea = this.card.querySelector('[data-el="save-json"]');
      const raw = textarea?.value || '';
      const res = this.callbacks.onImportSlot?.(raw);
      if (res?.ok) {
        this.setStatus(`Imported JSON save cleanly into Slot 0${res.slot}.`);
      } else {
        this.setStatus(`Import failed (${res?.reason || 'invalid JSON'}).`);
      }
    });

    this.card.querySelector('[data-action="cycle-bot"]')?.addEventListener('click', () => {
      this.callbacks.onCycleBotMode?.();
    });
    this.card.querySelector('[data-action="warp-boss"]')?.addEventListener('click', () => {
      this.close();
      this.callbacks.onWarpToBoss?.();
    });
    this.card.querySelector('[data-action="warp-zone2"]')?.addEventListener('click', () => {
      this.close();
      this.callbacks.onWarpToZone2?.();
    });
    this.card.querySelector('[data-action="unlock-drones"]')?.addEventListener('click', () => {
      this.callbacks.onUnlockAllDrones?.();
      this.setStatus('Unlocked all 3 Helper Drones (Bulwark, Striker, Siphon).');
    });
    this.card.querySelector('[data-action="enter-nexus"]')?.addEventListener('click', () => {
      this.close();
      this.callbacks.onEnterNexus?.();
    });
    this.card.querySelector('[data-action="sandbox-grant"]')?.addEventListener('click', () => {
      this.callbacks.onSandboxGrant?.();
      this.setStatus('Granted +1500 Shards & +2 Boss Cores.');
    });
    this.card.querySelector('[data-action="sandbox-heal"]')?.addEventListener('click', () => {
      this.callbacks.onSandboxHeal?.();
      this.setStatus('Restored player & squad integrity.');
    });
    this.card.querySelector('[data-action="toggle-tutorial"]')?.addEventListener('click', () => {
      this.callbacks.onToggleTutorial?.();
    });
  }

  dispose() {
    this.root?.remove();
  }
}
