/**
 * SliceHUD (v3) — Boss Health Bar, Xenolinguistic Subtitles, 2D Spatial Radar Minimap,
 * Bot / TAS Speedrun Splits + Live Virtual Controller Visualizer, Floating Damage Popups,
 * Interactive Tutorial Card & Live [F1] Feel Tuner
 */

function formatTasTime(sec) {
  const s = Math.max(0, sec || 0);
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(mins).padStart(2, '0')}:${rem.toFixed(3).padStart(6, '0')}`;
}

export class SliceHUD {
  constructor({
    onExit,
    onTuningChange,
    onResetTuning,
    onToggleTutorial,
    onSkipTutorial,
    onRestartTutorial,
    onCycleBotMode,
    onStopBotMode,
    onRestartTas,
    onSetTasSpeed,
    onWarpToBoss,
    onTogglePause,
    onEnterNexus,
    onCycleVoiceMode,
    onSetLocale,
    onSetTasCategory,
    onSkillUnlock,
    onSkillRespec,
    onSkillClose,
    onWaypointTravel,
    onSelectDepth,
    onWaypointClose,
    onApplyPreset,
    onSandboxGrant,
    onSandboxHeal,
    onSandboxResetProfile,
    onOpenLoadout,
    onOpenCodex,
    onOpenMap,
    onOpenOptions,
    onCycleDroneStance,
    onTriggerDroneCombo,
    initialTuning = {},
  } = {}) {
    this.callbacks = {
      onExit,
      onTuningChange,
      onResetTuning,
      onToggleTutorial,
      onSkipTutorial,
      onRestartTutorial,
      onCycleBotMode,
      onStopBotMode,
      onRestartTas,
      onSetTasSpeed,
      onWarpToBoss,
      onTogglePause,
      onEnterNexus,
      onCycleVoiceMode,
      onSetLocale,
      onSetTasCategory,
      onSkillUnlock,
      onSkillRespec,
      onSkillClose,
      onWaypointTravel,
      onSelectDepth,
      onWaypointClose,
      onApplyPreset,
      onSandboxGrant,
      onSandboxHeal,
      onSandboxResetProfile,
      onOpenLoadout,
      onOpenCodex,
      onOpenMap,
      onOpenOptions,
      onCycleDroneStance,
      onTriggerDroneCombo,
    };
    this.showControlsHint = true;
    this._lastDisplayedShards = 0;
    this._shardDeltaTimer = null;
    this.tunerOpen = false;
    this.tuning = { ...initialTuning };
    this._bannerTimer = null;
    this._subTimer = null;
    this._buildDOM();
  }

  _buildDOM() {
    this.root = document.createElement('div');
    this.root.dataset.underfluidHud = 'true';
    this.root.style.cssText = `
      position: fixed;
      inset: 0;
      pointer-events: none;
      z-index: 50;
      font-family: "JetBrains Mono", ui-monospace, monospace;
      color: #e0f7fa;
      overflow: hidden;
    `;
    this.root.hidden = true;

    this.root.innerHTML = `
      <style>[data-underfluid-hud] [hidden] { display: none !important; }</style>
      <!-- Top-Left Vitals & Telemetry -->
      <div style="position:absolute;top:16px;left:18px;display:flex;flex-direction:column;gap:7px;max-width:270px;">
        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;font-size:10px;letter-spacing:0.12em;color:#5eead4;">
          <span style="font-weight:700;">SILICATE // UNDERFLUID</span>
          <span data-stat="device" style="padding:2px 6px;border-radius:999px;border:1px solid rgba(94,234,212,0.4);background:rgba(4,18,29,0.78);font-size:9px;color:#7dd3fc;">KB + MOUSE</span>
          <span data-stat="depth-tier" style="padding:2px 6px;border-radius:999px;border:1px solid rgba(192,132,252,0.45);background:rgba(59,7,100,0.42);font-size:9px;color:#e9d5ff;">DEPTH I</span>
        </div>

        <div>
          <div style="display:flex;justify-content:space-between;font-size:10px;letter-spacing:0.1em;margin-bottom:3px;color:#cbd5e1;">
            <span>SILICATE INTEGRITY</span>
            <span style="display:flex;gap:8px;align-items:center;">
              <span data-stat="cores" style="color:#f472b6;">&#10070; 0</span>
              <span data-stat="shards" style="color:#fde047;">&#10022; 0</span>
            </span>
          </div>
          <div style="width:236px;height:7px;border-radius:999px;background:rgba(15,23,42,0.78);border:1px solid rgba(94,234,212,0.38);overflow:hidden;">
            <div data-bar="integrity" style="height:100%;width:100%;background:linear-gradient(90deg,#06b6d4,#5eead4);transition:width 0.12s ease;"></div>
          </div>
        </div>

        <div>
          <div style="font-size:10px;letter-spacing:0.1em;margin-bottom:3px;color:#cbd5e1;">PIEZO-CHARGE</div>
          <div style="width:206px;height:6px;border-radius:999px;background:rgba(15,23,42,0.78);border:1px solid rgba(250,204,21,0.38);overflow:hidden;">
            <div data-bar="charge" style="height:100%;width:100%;background:linear-gradient(90deg,#38bdf8,#fde047);transition:width 0.08s ease;"></div>
          </div>
        </div>

        <div style="display:flex;gap:10px;align-items:center;font-size:10px;color:#94a3b8;flex-wrap:wrap;">
          <span data-stat="flasks" style="color:#6ee7b7;font-weight:600;">&#9670;&#9670;&#9670; MEND [Q]</span>
          <span data-stat="biome-pill" style="padding:1px 6px;border-radius:999px;border:1px solid rgba(34,211,238,0.55);background:rgba(8,51,68,0.65);color:#67e8f9;font-size:9px;font-weight:700;">FLUID</span>
          <span data-stat="zone">SHALLOWS</span>
          <span data-stat="depth">-1.6m</span>
          <span data-stat="loop">D0</span>
          <span data-stat="xeno" style="color:#c084fc;">XG 0</span>
        </div>

        <!-- Helper Drone Squad Tactical Panel (3 Typed Drones w/ HP & Stance) -->
        <div data-el="drone-panel" data-hud-interactive style="display:flex;flex-direction:column;gap:4px;padding:7px 9px;border-radius:10px;border:1px solid rgba(94,234,212,0.28);background:rgba(4,16,28,0.78);backdrop-filter:blur(8px);pointer-events:auto;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;font-size:9px;">
            <button data-action="cycle-drone-stance" type="button" style="cursor:pointer;padding:2px 7px;border-radius:999px;border:1px solid rgba(251,113,133,0.6);background:rgba(15,23,42,0.8);color:#fda4af;font-family:inherit;font-size:9px;font-weight:700;">STANCE [G]: VANGUARD</button>
            <button data-action="trigger-drone-combo" type="button" style="cursor:pointer;padding:2px 7px;border-radius:999px;border:1px solid rgba(250,204,21,0.55);background:rgba(113,63,18,0.35);color:#fef08a;font-family:inherit;font-size:9px;font-weight:700;">COMBO [V] READY</button>
          </div>
          <div data-el="drone-list" style="display:flex;flex-direction:column;gap:4px;"></div>
        </div>

        <div data-el="droste-buff" hidden style="padding:4px 9px;border-radius:8px;border:1px solid rgba(192,132,252,0.65);background:rgba(88,28,135,0.48);font-size:10px;letter-spacing:0.08em;color:#f5d0fe;">
          &#9889; DROSTE MOMENTUM &middot; PLUNGE READY
        </div>
        <div data-el="counter-buff" hidden style="padding:4px 9px;border-radius:8px;border:1px solid rgba(232,121,249,0.75);background:rgba(112,26,117,0.52);font-size:10px;letter-spacing:0.08em;color:#fae8ff;">
          &#10022; HARMONIC COUNTER-RESONANCE ACTIVE
        </div>
      </div>

      <!-- Top-Right Dock (Clean Commercial-Indie Action Strip + Tutorial Card) -->
      <div style="position:absolute;top:16px;right:18px;display:flex;flex-direction:column;align-items:flex-end;gap:8px;max-width:62vw;">
        <div data-hud-interactive style="display:flex;flex-wrap:wrap;justify-content:flex-end;gap:6px;align-items:center;pointer-events:auto;">
          <button data-action="stop-bot" hidden type="button" style="cursor:pointer;padding:6px 11px;border-radius:999px;border:1px solid rgba(244,63,94,0.85);background:rgba(159,18,57,0.88);color:#ffffff;font-family:inherit;font-size:10px;font-weight:700;letter-spacing:0.08em;">
            &#9632; STOP AI DEMO [B]
          </button>
          <button data-action="enter-nexus" hidden type="button" style="cursor:pointer;padding:6px 10px;border-radius:999px;border:1px solid rgba(52,211,153,0.65);background:rgba(6,78,59,0.78);color:#a7f3d0;font-family:inherit;font-size:10px;font-weight:600;letter-spacing:0.08em;">
            &#10022; NEXUS HUB
          </button>
          <button data-action="open-map" type="button" style="cursor:pointer;padding:6px 11px;border-radius:999px;border:1px solid rgba(192,132,252,0.62);background:rgba(4,18,29,0.84);color:#e9d5ff;font-family:inherit;font-size:10px;font-weight:700;letter-spacing:0.08em;">
            &#9678; MAP [M]
          </button>
          <button data-action="open-codex" type="button" style="cursor:pointer;padding:6px 11px;border-radius:999px;border:1px solid rgba(56,189,248,0.6);background:rgba(4,18,29,0.84);color:#bae6fd;font-family:inherit;font-size:10px;font-weight:700;letter-spacing:0.08em;">
            &#9672; CODEX [J]
          </button>
          <button data-action="open-loadout" type="button" style="cursor:pointer;padding:6px 11px;border-radius:999px;border:1px solid rgba(52,211,153,0.65);background:rgba(6,78,59,0.74);color:#a7f3d0;font-family:inherit;font-size:10px;font-weight:700;letter-spacing:0.08em;">
            LOADOUT [I]
          </button>
          <button data-action="open-options" type="button" style="cursor:pointer;padding:6px 10px;border-radius:999px;border:1px solid rgba(148,163,184,0.45);background:rgba(4,18,29,0.84);color:#e2e8f0;font-family:inherit;font-size:10px;font-weight:600;letter-spacing:0.08em;">
            &#9881; OPTIONS [O]
          </button>
          <button data-action="toggle-pause" type="button" style="cursor:pointer;padding:6px 10px;border-radius:999px;border:1px solid rgba(94,234,212,0.52);background:rgba(4,18,29,0.84);color:#f0fdfa;font-family:inherit;font-size:10px;font-weight:700;letter-spacing:0.08em;">
            MENU [ESC]
          </button>
        </div>

        <!-- Subtle Discovery & Save Toast Stack -->
        <div data-el="toast-stack" style="display:flex;flex-direction:column;align-items:flex-end;gap:6px;pointer-events:none;"></div>

        <!-- Interactive Tutorial Card -->
        <div data-el="tutorial-card" data-hud-interactive style="width:min(305px,calc(100vw - 36px));padding:10px 12px;border-radius:12px;border:1px solid rgba(56,189,248,0.42);background:rgba(4,18,29,0.88);backdrop-filter:blur(10px);pointer-events:auto;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:5px;">
            <span data-tut="eyebrow" style="font-size:10px;letter-spacing:0.12em;color:#38bdf8;font-weight:600;">TUTORIAL &middot; 1/6</span>
            <div style="display:flex;gap:5px;">
              <button data-action="restart-tutorial" type="button" style="cursor:pointer;padding:2px 6px;border-radius:999px;border:1px solid rgba(148,163,184,0.3);background:transparent;color:#94a3b8;font-family:inherit;font-size:9px;">REPLAY</button>
              <button data-action="skip-tutorial" type="button" style="cursor:pointer;padding:2px 6px;border-radius:999px;border:1px solid rgba(148,163,184,0.3);background:transparent;color:#94a3b8;font-family:inherit;font-size:9px;">SKIP</button>
            </div>
          </div>
          <div data-tut="title" style="font-size:12px;font-weight:600;color:#f0fdfa;margin-bottom:4px;"></div>
          <div data-tut="instruction" style="font-size:11px;line-height:1.4;color:#cbd5e1;margin-bottom:4px;"></div>
          <div data-tut="hint" style="font-size:10px;line-height:1.35;color:#5eead4;"></div>
        </div>
      </div>

      <!-- Bot / TAS Speedrun Spectator Panel (visible when Bot or TAS active) -->
      <div data-el="tas-panel" data-hud-interactive hidden style="position:absolute;top:174px;left:18px;width:274px;padding:11px 13px;border-radius:12px;border:1px solid rgba(192,132,252,0.52);background:rgba(9,10,26,0.9);backdrop-filter:blur(12px);pointer-events:auto;display:flex;flex-direction:column;gap:8px;">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <span data-tas="badge" style="font-size:10px;letter-spacing:0.14em;color:#e9d5ff;font-weight:600;">TAS // ANY% SPEEDRUN</span>
          <span data-tas="clock" style="font-size:13px;font-weight:700;color:#5eead4;">00:00.000</span>
        </div>
        <div data-tas="action" style="font-size:10px;color:#fde047;letter-spacing:0.08em;">INITIALIZING...</div>

        <div data-tas="splits" style="display:flex;flex-direction:column;gap:3px;font-size:10px;"></div>

        <!-- Live Virtual Xbox Input Visualizer -->
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding-top:6px;border-top:1px solid rgba(148,163,184,0.2);">
          <div style="position:relative;width:36px;height:36px;border-radius:999px;border:1px solid rgba(94,234,212,0.45);background:rgba(15,23,42,0.8);">
            <div data-tas="stick-dot" style="position:absolute;top:14px;left:14px;width:8px;height:8px;border-radius:999px;background:#5eead4;"></div>
          </div>
          <div data-tas="btn-pills" style="display:flex;flex-wrap:wrap;gap:3px;flex:1;justify-content:flex-end;font-size:9px;"></div>
        </div>

        <div style="display:flex;gap:4px;">
          <button data-tas-cat="any" type="button" style="cursor:pointer;flex:1;padding:3px 0;border-radius:6px;border:1px solid rgba(94,234,212,0.65);background:rgba(94,234,212,0.16);color:#fff;font-family:inherit;font-size:9px;">ANY% BASE (LV0)</button>
          <button data-tas-cat="depth" type="button" style="cursor:pointer;flex:1;padding:3px 0;border-radius:6px;border:1px solid rgba(148,163,184,0.3);background:transparent;color:#cbd5e1;font-family:inherit;font-size:9px;">DEPTH+ BUILD</button>
        </div>

        <div style="display:flex;gap:4px;justify-content:space-between;">
          <button data-tas-speed="0.5" type="button" style="cursor:pointer;flex:1;padding:3px 0;border-radius:6px;border:1px solid rgba(148,163,184,0.3);background:transparent;color:#cbd5e1;font-family:inherit;font-size:9px;">0.5&times;</button>
          <button data-tas-speed="1" type="button" style="cursor:pointer;flex:1;padding:3px 0;border-radius:6px;border:1px solid rgba(94,234,212,0.6);background:rgba(94,234,212,0.16);color:#fff;font-family:inherit;font-size:9px;">1&times;</button>
          <button data-tas-speed="2" type="button" style="cursor:pointer;flex:1;padding:3px 0;border-radius:6px;border:1px solid rgba(148,163,184,0.3);background:transparent;color:#cbd5e1;font-family:inherit;font-size:9px;">2&times;</button>
          <button data-action="restart-tas" type="button" style="cursor:pointer;padding:3px 7px;border-radius:6px;border:1px solid rgba(250,204,21,0.5);background:rgba(250,204,21,0.12);color:#fef08a;font-family:inherit;font-size:9px;">RESET</button>
          <button data-action="stop-bot-panel" type="button" style="cursor:pointer;padding:3px 7px;border-radius:6px;border:1px solid rgba(244,63,94,0.7);background:rgba(159,18,57,0.45);color:#ffe4e6;font-family:inherit;font-size:9px;font-weight:700;">STOP</button>
        </div>
      </div>

      <!-- Live Feel Tuner Drawer ([F1]) -->
      <div data-el="tuner-drawer" data-hud-interactive hidden style="position:absolute;top:174px;left:18px;width:288px;padding:12px 14px;border-radius:12px;border:1px solid rgba(250,204,21,0.45);background:rgba(4,18,29,0.94);backdrop-filter:blur(12px);pointer-events:auto;display:flex;flex-direction:column;gap:8px;z-index:55;">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <span style="font-size:10px;letter-spacing:0.14em;color:#fde047;font-weight:600;">LIVE FEEL TUNER [F1]</span>
          <button data-action="reset-tuning" type="button" style="cursor:pointer;padding:2px 8px;border-radius:999px;border:1px solid rgba(250,204,21,0.45);background:rgba(250,204,21,0.1);color:#fef08a;font-family:inherit;font-size:9px;">RESET</button>
        </div>
        <div style="display:flex;flex-direction:column;gap:4px;">
          <span style="font-size:9px;letter-spacing:0.12em;color:#7dd3fc;">ASSIST / DIFFICULTY PRESETS</span>
          <div style="display:flex;gap:4px;">
            <button data-preset="explorer" type="button" style="cursor:pointer;flex:1;padding:4px 0;border-radius:6px;border:1px solid rgba(52,211,153,0.5);background:rgba(6,78,59,0.35);color:#a7f3d0;font-family:inherit;font-size:9px;font-weight:600;">EXPLORER</button>
            <button data-preset="classic" type="button" style="cursor:pointer;flex:1;padding:4px 0;border-radius:6px;border:1px solid rgba(94,234,212,0.75);background:rgba(94,234,212,0.18);color:#fff;font-family:inherit;font-size:9px;font-weight:600;">SOULS</button>
            <button data-preset="hard" type="button" style="cursor:pointer;flex:1;padding:4px 0;border-radius:6px;border:1px solid rgba(244,63,94,0.5);background:rgba(136,19,55,0.28);color:#fecdd3;font-family:inherit;font-size:9px;font-weight:600;">ABYSSAL</button>
          </div>
          <div data-el="preset-desc" style="font-size:9px;color:#94a3b8;line-height:1.3;">Classic Souls balance · 100% damage · 0.36s parry</div>
        </div>
        ${this._sliderHTML('linearDrag', 'Fluid Drag', 1.0, 4.5, 0.1)}
        ${this._sliderHTML('dashSpeed', 'Dash Impulse', 14, 34, 0.5)}
        ${this._sliderHTML('telegraphScale', 'Enemy Telegraph', 0.6, 1.6, 0.05)}
        ${this._sliderHTML('parryWindow', 'Parry Window (s)', 0.16, 0.52, 0.02)}
        ${this._sliderHTML('fogDensity', 'Fluid Turbidity', 0.008, 0.042, 0.002)}
        ${this._sliderHTML('lookSensitivity', 'Look Sensitivity', 0.5, 2.2, 0.1)}
        <div style="display:flex;flex-direction:column;gap:4px;padding-top:6px;border-top:1px solid rgba(148,163,184,0.22);">
          <span style="font-size:9px;letter-spacing:0.12em;color:#f472b6;">DEV SANDBOX TOOLS</span>
          <div style="display:flex;gap:4px;">
            <button data-action="sandbox-grant" type="button" style="cursor:pointer;flex:1.4;padding:5px 4px;border-radius:6px;border:1px solid rgba(250,204,21,0.65);background:rgba(250,204,21,0.16);color:#fef08a;font-family:inherit;font-size:9px;font-weight:700;">+1500 ✦ / +2 ❖</button>
            <button data-action="sandbox-heal" type="button" style="cursor:pointer;flex:1;padding:5px 4px;border-radius:6px;border:1px solid rgba(52,211,153,0.55);background:rgba(16,185,129,0.16);color:#a7f3d0;font-family:inherit;font-size:9px;font-weight:600;">FULL MEND</button>
            <button data-action="sandbox-reset" type="button" style="cursor:pointer;flex:0.85;padding:5px 4px;border-radius:6px;border:1px solid rgba(244,63,94,0.5);background:rgba(159,18,57,0.25);color:#fecdd3;font-family:inherit;font-size:9px;">RESET</button>
          </div>
        </div>
      </div>

      <!-- Crisp Parry-Timing Flash Reticle (snaps onto incoming parryable hostile!) -->
      <div data-el="parry-flash" hidden style="position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);pointer-events:none;z-index:54;display:flex;flex-direction:column;align-items:center;gap:4px;">
        <div style="width:62px;height:62px;border-radius:999px;border:3px solid #fde047;box-shadow:0 0 22px #fde047, inset 0 0 14px rgba(253,224,71,0.55);background:radial-gradient(circle, rgba(253,224,71,0.24), transparent 70%);"></div>
        <span data-parry-cue="label" style="padding:2px 8px;border-radius:999px;background:rgba(15,23,42,0.92);border:1px solid #fde047;color:#fef08a;font-size:10px;font-weight:700;letter-spacing:0.12em;white-space:nowrap;">⚡ PARRY [E]</span>
      </div>

      <!-- Locked Non-Boss Target Bar (sits cleanly below top action bar so it never overlaps!) -->
      <div data-el="target-wrap" hidden style="position:absolute;top:94px;left:50%;transform:translateX(-50%);width:min(310px,38vw);text-align:center;">
        <div data-el="target-name" style="font-size:11px;letter-spacing:0.13em;color:#fde68a;margin-bottom:4px;text-transform:uppercase;"></div>
        <div style="height:6px;border-radius:999px;background:rgba(15,23,42,0.78);border:1px solid rgba(244,63,94,0.55);overflow:hidden;">
          <div data-bar="target" style="height:100%;width:100%;background:linear-gradient(90deg,#f43f5e,#fb923c);transition:width 0.1s ease;"></div>
        </div>
      </div>

      <!-- Xenolinguistic Alien Subtitle Box -->
      <div data-el="subtitle" hidden style="position:absolute;bottom:112px;left:50%;transform:translateX(-50%);max-width:min(580px,88vw);padding:8px 16px;border-radius:10px;border:1px solid rgba(94,234,212,0.4);background:rgba(4,12,22,0.9);text-align:center;">
        <div data-sub="speaker" style="font-size:9px;letter-spacing:0.16em;margin-bottom:2px;font-weight:600;"></div>
        <div data-sub="glyphs" style="font-size:15px;letter-spacing:0.24em;color:#ffffff;"></div>
        <div data-sub="phonetic" style="font-size:11px;color:#cbd5e1;margin-top:2px;"></div>
        <div data-sub="extra" hidden style="font-size:10px;color:#fde047;margin-top:3px;line-height:1.35;"></div>
      </div>

      <!-- 3D Skill Lattice Inspector Overlay -->
      <div data-el="skill-panel" data-hud-interactive hidden style="position:absolute;top:74px;right:18px;width:min(340px,calc(100vw - 36px));padding:14px 16px;border-radius:14px;border:1px solid rgba(94,234,212,0.52);background:rgba(4,16,28,0.92);backdrop-filter:blur(14px);pointer-events:auto;display:flex;flex-direction:column;gap:9px;z-index:60;">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <span style="font-size:10px;letter-spacing:0.14em;color:#5eead4;font-weight:700;">3D SKILL LATTICE</span>
          <span data-sk="balance" style="font-size:10px;color:#fde047;">&#10022; 0 &middot; &#10070; 0</span>
        </div>
        <div data-sk="branch" style="font-size:10px;letter-spacing:0.12em;color:#38bdf8;"></div>
        <div data-sk="title" style="font-size:14px;font-weight:700;color:#ffffff;"></div>
        <div data-sk="summary" style="font-size:11px;line-height:1.4;color:#cbd5e1;"></div>
        <div data-sk="effect" style="padding:7px 9px;border-radius:8px;border:1px solid rgba(56,189,248,0.32);background:rgba(15,23,42,0.72);font-size:10px;line-height:1.45;color:#7dd3fc;"></div>
        <div data-sk="deltas" style="font-size:10px;line-height:1.45;color:#a7f3d0;"></div>
        <div data-sk="synergy" style="font-size:10px;line-height:1.4;color:#e9d5ff;"></div>
        <div style="display:flex;gap:6px;margin-top:2px;">
          <button data-action="skill-unlock" type="button" style="cursor:pointer;flex:1;padding:8px 10px;border-radius:8px;border:1px solid rgba(94,234,212,0.75);background:rgba(13,148,136,0.45);color:#ffffff;font-family:inherit;font-size:10px;font-weight:700;letter-spacing:0.08em;">UNLOCK [A / CLICK]</button>
          <button data-action="skill-respec" type="button" style="cursor:pointer;padding:8px 10px;border-radius:8px;border:1px solid rgba(250,204,21,0.55);background:rgba(250,204,21,0.12);color:#fef08a;font-family:inherit;font-size:10px;">RESPEC [Y]</button>
          <button data-action="skill-close" type="button" style="cursor:pointer;padding:8px 10px;border-radius:8px;border:1px solid rgba(148,163,184,0.45);background:transparent;color:#cbd5e1;font-family:inherit;font-size:10px;">EXIT [B]</button>
        </div>
        <div style="font-size:9px;color:#94a3b8;">Hover/click crystals or use Pad Stick / D-Pad to snap &middot; RS orbits 3D hypergraph.</div>
      </div>

      <!-- Waypoint Conduit & Endless Depth Modal -->
      <div data-el="waypoint-modal" data-hud-interactive hidden style="position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);width:min(420px,92vw);padding:16px 18px;border-radius:14px;border:1px solid rgba(250,204,21,0.55);background:rgba(4,16,28,0.95);backdrop-filter:blur(14px);pointer-events:auto;display:flex;flex-direction:column;gap:10px;z-index:62;">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <span style="font-size:11px;letter-spacing:0.15em;color:#fde047;font-weight:700;">WAYPOINT CONDUIT &amp; ENDLESS DEPTH</span>
          <button data-action="waypoint-close" type="button" style="cursor:pointer;padding:3px 9px;border-radius:999px;border:1px solid rgba(148,163,184,0.45);background:transparent;color:#cbd5e1;font-family:inherit;font-size:10px;">CLOSE [ESC]</button>
        </div>
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 10px;border-radius:9px;border:1px solid rgba(192,132,252,0.4);background:rgba(59,7,100,0.32);">
          <div>
            <div data-wp="depth-label" style="font-size:12px;font-weight:700;color:#f5d0fe;">DEPTH I</div>
            <div data-wp="depth-mods" style="font-size:10px;color:#cbd5e1;">HP 1.0× &middot; Shards 1.0× &middot; Record: None</div>
          </div>
          <div style="display:flex;gap:5px;">
            <button data-wp-depth="-1" type="button" style="cursor:pointer;width:28px;height:28px;border-radius:7px;border:1px solid rgba(192,132,252,0.55);background:rgba(15,23,42,0.8);color:#fff;font-family:inherit;font-size:13px;">&minus;</button>
            <button data-wp-depth="1" type="button" style="cursor:pointer;width:28px;height:28px;border-radius:7px;border:1px solid rgba(192,132,252,0.55);background:rgba(15,23,42,0.8);color:#fff;font-family:inherit;font-size:13px;">+</button>
          </div>
        </div>
        <div data-wp="zones" style="display:flex;flex-direction:column;gap:6px;"></div>
        <div style="font-size:9px;color:#94a3b8;text-align:center;letter-spacing:0.06em;">D-Pad / Stick Navigate &middot; A Select &middot; B / ESC Close</div>
      </div>

      <!-- Souls-Like Bottom Boss Health Bar -->
      <div data-el="boss-wrap" hidden style="position:absolute;bottom:48px;left:50%;transform:translateX(-50%);width:min(560px,58vw);">
        <div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:4px;">
          <span data-boss="name" style="font-size:13px;font-weight:700;letter-spacing:0.16em;color:#fecdd3;text-shadow:0 0 12px rgba(244,63,94,0.65);">VEX-KHAR, THE PIEZO-CONDUIT</span>
          <span data-boss="phase" style="font-size:10px;letter-spacing:0.14em;color:#fda4af;">PHASE I</span>
        </div>
        <div style="height:10px;border-radius:999px;background:rgba(15,10,20,0.86);border:1px solid rgba(244,63,94,0.72);overflow:hidden;box-shadow:0 0 18px rgba(244,63,94,0.32);">
          <div data-bar="boss" style="height:100%;width:100%;background:linear-gradient(90deg,#9f1239,#f43f5e,#fb7185);transition:width 0.14s ease;"></div>
        </div>
      </div>

      <!-- 2D Spatial Radar Minimap (Bottom-Right) -->
      <div style="position:absolute;bottom:46px;right:18px;width:132px;height:132px;border-radius:999px;border:1px solid rgba(94,234,212,0.38);background:rgba(4,16,26,0.78);backdrop-filter:blur(8px);overflow:hidden;box-shadow:0 10px 26px rgba(0,0,0,0.45);">
        <canvas data-el="radar" width="132" height="132" style="display:block;width:132px;height:132px;"></canvas>
      </div>

      <!-- Floating Damage Numbers Layer -->
      <div data-el="popups" style="position:absolute;inset:0;pointer-events:none;overflow:hidden;"></div>

      <!-- Center Event Banner -->
      <div data-el="banner" hidden style="position:absolute;top:36%;left:50%;transform:translate(-50%,-50%);padding:10px 24px;border-radius:10px;border:1px solid rgba(94,234,212,0.55);background:rgba(4,18,29,0.92);font-size:14px;letter-spacing:0.2em;color:#5eead4;text-transform:uppercase;text-align:center;"></div>

      <!-- Context Prompt -->
      <div data-el="prompt" hidden style="position:absolute;bottom:178px;left:50%;transform:translateX(-50%);padding:6px 14px;border-radius:999px;border:1px solid rgba(56,189,248,0.58);background:rgba(4,18,29,0.88);font-size:11px;letter-spacing:0.1em;color:#7dd3fc;"></div>

      <!-- Prominent Souls-Like Bottom-Right Resonance Shards Counter (stacked cleanly above Radar) -->
      <div data-el="souls-counter" style="position:absolute;bottom:188px;right:18px;min-width:132px;box-sizing:border-box;display:flex;flex-direction:column;align-items:flex-end;gap:2px;padding:7px 12px;border-radius:10px;border:1px solid rgba(250,204,21,0.42);background:linear-gradient(135deg,rgba(12,18,32,0.88),rgba(24,18,12,0.84));backdrop-filter:blur(8px);box-shadow:0 8px 24px rgba(0,0,0,0.45);">
        <div style="font-size:8px;letter-spacing:0.18em;color:#94a3b8;">RESONANCE SHARDS</div>
        <div style="display:flex;align-items:baseline;gap:8px;">
          <span data-el="souls-delta" hidden style="font-size:12px;font-weight:700;color:#5eead4;">+0</span>
          <span data-el="souls-value" style="font-size:20px;font-weight:700;letter-spacing:0.06em;color:#fde047;text-shadow:0 0 14px rgba(250,204,21,0.45);">&#10022; 0</span>
        </div>
      </div>

      <!-- Iconic Souls-Like Death Screen Overlay ("LATTICE SHATTERED") -->
      <div data-el="death-overlay" hidden style="position:fixed;inset:0;z-index:85;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;background:radial-gradient(circle at 50% 50%, rgba(45,6,18,0.72), rgba(2,6,14,0.94));backdrop-filter:blur(4px);pointer-events:none;opacity:0;transition:opacity 0.65s ease;">
        <div style="width:min(540px,82vw);height:1px;background:linear-gradient(90deg,transparent,rgba(244,63,94,0.85),transparent);"></div>
        <div style="font-family:'Space Grotesk',serif;font-size:clamp(32px,5.8vw,64px);font-weight:700;letter-spacing:0.34em;color:#fb7185;text-shadow:0 0 36px rgba(244,63,94,0.75);text-align:center;padding-left:0.34em;">
          LATTICE SHATTERED
        </div>
        <div data-el="death-sub" style="font-size:12px;letter-spacing:0.18em;color:#fde68a;text-align:center;">
          FRACTURE-DROP REMAINS AT DEATH SITE
        </div>
        <div style="width:min(540px,82vw);height:1px;background:linear-gradient(90deg,transparent,rgba(244,63,94,0.85),transparent);"></div>
      </div>

      <!-- Bottom Controls Strip -->
      <div data-el="controls-strip" style="position:absolute;bottom:12px;left:50%;transform:translateX(-50%);padding:5px 14px;border-radius:999px;border:1px solid rgba(148,163,184,0.22);background:rgba(4,18,29,0.78);font-size:10px;letter-spacing:0.05em;color:#94a3b8;white-space:nowrap;max-width:94vw;overflow:hidden;text-overflow:ellipsis;"></div>
    `;

    this.integrityBar = this.root.querySelector('[data-bar="integrity"]');
    this.chargeBar = this.root.querySelector('[data-bar="charge"]');
    this.flasksStat = this.root.querySelector('[data-stat="flasks"]');
    this.zoneStat = this.root.querySelector('[data-stat="zone"]');
    this.depthStat = this.root.querySelector('[data-stat="depth"]');
    this.loopStat = this.root.querySelector('[data-stat="loop"]');
    this.deviceStat = this.root.querySelector('[data-stat="device"]');
    this.depthTierStat = this.root.querySelector('[data-stat="depth-tier"]');
    this.coresStat = this.root.querySelector('[data-stat="cores"]');
    this.xenoStat = this.root.querySelector('[data-stat="xeno"]');
    this.shardsStat = this.root.querySelector('[data-stat="shards"]');
    this.drosteBuffEl = this.root.querySelector('[data-el="droste-buff"]');
    this.counterBuffEl = this.root.querySelector('[data-el="counter-buff"]');
    this.targetWrap = this.root.querySelector('[data-el="target-wrap"]');
    this.targetName = this.root.querySelector('[data-el="target-name"]');
    this.targetBar = this.root.querySelector('[data-bar="target"]');
    this.bossWrap = this.root.querySelector('[data-el="boss-wrap"]');
    this.bossNameEl = this.root.querySelector('[data-boss="name"]');
    this.bossPhaseEl = this.root.querySelector('[data-boss="phase"]');
    this.bossBar = this.root.querySelector('[data-bar="boss"]');
    this.biomePill = this.root.querySelector('[data-stat="biome-pill"]');
    this.dronePanel = this.root.querySelector('[data-el="drone-panel"]');
    this.droneStanceBtn = this.root.querySelector('[data-action="cycle-drone-stance"]');
    this.droneComboBtn = this.root.querySelector('[data-action="trigger-drone-combo"]');
    this.droneListEl = this.root.querySelector('[data-el="drone-list"]');

    this.root.querySelector('[data-action="open-loadout"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onOpenLoadout?.();
    });
    this.root.querySelector('[data-action="open-map"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onOpenMap?.();
    });
    this.root.querySelector('[data-action="open-codex"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onOpenCodex?.();
    });
    this.root.querySelector('[data-action="open-options"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onOpenOptions?.();
    });
    this.toastStack = this.root.querySelector('[data-el="toast-stack"]');
    this.soulsValueEl = this.root.querySelector('[data-el="souls-value"]');
    this.soulsDeltaEl = this.root.querySelector('[data-el="souls-delta"]');
    this.deathOverlay = this.root.querySelector('[data-el="death-overlay"]');
    this.deathSubEl = this.root.querySelector('[data-el="death-sub"]');
    this.droneStanceBtn?.addEventListener('click', () => {
      this.callbacks.onCycleDroneStance?.();
    });
    this.droneComboBtn?.addEventListener('click', () => {
      this.callbacks.onTriggerDroneCombo?.();
    });
    this.bannerEl = this.root.querySelector('[data-el="banner"]');
    this.promptEl = this.root.querySelector('[data-el="prompt"]');
    this.controlsStrip = this.root.querySelector('[data-el="controls-strip"]');
    this.popupsLayer = this.root.querySelector('[data-el="popups"]');

    this.subBox = this.root.querySelector('[data-el="subtitle"]');
    this.subSpeaker = this.root.querySelector('[data-sub="speaker"]');
    this.subGlyphs = this.root.querySelector('[data-sub="glyphs"]');
    this.subPhonetic = this.root.querySelector('[data-sub="phonetic"]');
    this.subExtra = this.root.querySelector('[data-sub="extra"]');

    this.skillPanel = this.root.querySelector('[data-el="skill-panel"]');
    this.skBalance = this.root.querySelector('[data-sk="balance"]');
    this.skBranch = this.root.querySelector('[data-sk="branch"]');
    this.skTitle = this.root.querySelector('[data-sk="title"]');
    this.skSummary = this.root.querySelector('[data-sk="summary"]');
    this.skEffect = this.root.querySelector('[data-sk="effect"]');
    this.skDeltas = this.root.querySelector('[data-sk="deltas"]');
    this.skSynergy = this.root.querySelector('[data-sk="synergy"]');
    this.skUnlockBtn = this.root.querySelector('[data-action="skill-unlock"]');

    this.waypointModal = this.root.querySelector('[data-el="waypoint-modal"]');
    this.wpDepthLabel = this.root.querySelector('[data-wp="depth-label"]');
    this.wpDepthMods = this.root.querySelector('[data-wp="depth-mods"]');
    this.wpZones = this.root.querySelector('[data-wp="zones"]');

    this.nexusBtn = this.root.querySelector('[data-action="enter-nexus"]');
    this.voiceBtn = this.root.querySelector('[data-action="cycle-voice"]');
    this.localeSelect = this.root.querySelector('[data-action="proto-locale"]');

    this.tutorialCard = this.root.querySelector('[data-el="tutorial-card"]');
    this.tutEyebrow = this.root.querySelector('[data-tut="eyebrow"]');
    this.tutTitle = this.root.querySelector('[data-tut="title"]');
    this.tutInstruction = this.root.querySelector('[data-tut="instruction"]');
    this.tutHint = this.root.querySelector('[data-tut="hint"]');

    this.tasPanel = this.root.querySelector('[data-el="tas-panel"]');
    this.tasBadge = this.root.querySelector('[data-tas="badge"]');
    this.tasClock = this.root.querySelector('[data-tas="clock"]');
    this.tasAction = this.root.querySelector('[data-tas="action"]');
    this.tasSplits = this.root.querySelector('[data-tas="splits"]');
    this.tasStickDot = this.root.querySelector('[data-tas="stick-dot"]');
    this.tasBtnPills = this.root.querySelector('[data-tas="btn-pills"]');

    this.botBtn = this.root.querySelector('[data-action="cycle-bot"]');
    this.stopBotBtn = this.root.querySelector('[data-action="stop-bot"]');
    this.pauseBtn = this.root.querySelector('[data-action="toggle-pause"]');
    this.tunerDrawer = this.root.querySelector('[data-el="tuner-drawer"]');
    this.presetDescEl = this.root.querySelector('[data-el="preset-desc"]');
    this.parryFlashEl = this.root.querySelector('[data-el="parry-flash"]');
    this.parryFlashLabel = this.root.querySelector('[data-parry-cue="label"]');
    this.radarCanvas = this.root.querySelector('[data-el="radar"]');
    this.radarCtx = this.radarCanvas?.getContext('2d') || null;

    this.root.querySelector('[data-action="exit"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onExit?.();
    });
    this.root.querySelector('[data-action="cycle-bot"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onCycleBotMode?.();
    });
    this.root.querySelector('[data-action="stop-bot"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onStopBotMode?.();
    });
    this.root.querySelector('[data-action="stop-bot-panel"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onStopBotMode?.();
    });
    this.root.querySelector('[data-action="warp-boss"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onWarpToBoss?.();
    });
    this.nexusBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onEnterNexus?.();
    });
    this.voiceBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onCycleVoiceMode?.();
    });
    this.localeSelect?.addEventListener('change', (e) => {
      e.stopPropagation();
      this.callbacks.onSetLocale?.(e.target.value);
    });
    this.root.querySelectorAll('[data-tas-cat]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const cat = btn.dataset.tasCat;
        this.callbacks.onSetTasCategory?.(cat);
      });
    });
    this.skUnlockBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onSkillUnlock?.();
    });
    this.root.querySelector('[data-action="skill-respec"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onSkillRespec?.();
    });
    this.root.querySelector('[data-action="skill-close"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onSkillClose?.();
    });
    this.root.querySelector('[data-action="waypoint-close"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onWaypointClose?.();
    });
    this.root.querySelectorAll('[data-wp-depth]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.callbacks.onSelectDepth?.(Number(btn.dataset.wpDepth));
      });
    });
    this.root.querySelector('[data-action="toggle-pause"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onTogglePause?.();
    });
    this.root.querySelector('[data-action="toggle-tuner"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.toggleTuner();
    });
    this.root.querySelector('[data-action="reset-tuning"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onResetTuning?.();
    });
    this.root.querySelectorAll('[data-preset]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.callbacks.onApplyPreset?.(btn.dataset.preset);
      });
    });
    this.root.querySelector('[data-action="sandbox-grant"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onSandboxGrant?.();
    });
    this.root.querySelector('[data-action="sandbox-heal"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onSandboxHeal?.();
    });
    this.root.querySelector('[data-action="sandbox-reset"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onSandboxResetProfile?.();
    });
    this.root.querySelector('[data-action="toggle-tutorial"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onToggleTutorial?.();
    });
    this.root.querySelector('[data-action="skip-tutorial"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onSkipTutorial?.();
    });
    this.root.querySelector('[data-action="restart-tutorial"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onRestartTutorial?.();
    });
    this.root.querySelector('[data-action="restart-tas"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onRestartTas?.();
    });
    this.root.querySelectorAll('[data-tas-speed]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const sp = Number(btn.dataset.tasSpeed);
        this.callbacks.onSetTasSpeed?.(sp);
        this.root.querySelectorAll('[data-tas-speed]').forEach((b) => {
          const act = Number(b.dataset.tasSpeed) === sp;
          b.style.borderColor = act ? 'rgba(94,234,212,0.75)' : 'rgba(148,163,184,0.3)';
          b.style.background = act ? 'rgba(94,234,212,0.18)' : 'transparent';
        });
      });
    });

    this.root.querySelectorAll('[data-tune-key]').forEach((inputEl) => {
      inputEl.addEventListener('input', (e) => {
        e.stopPropagation();
        const key = inputEl.dataset.tuneKey;
        const val = Number(inputEl.value);
        this.tuning[key] = val;
        const valEl = this.root.querySelector(`[data-tune-val="${key}"]`);
        if (valEl) valEl.textContent = val.toFixed(key === 'fogDensity' ? 3 : 2);
        this.callbacks.onTuningChange?.(key, val);
      });
    });

    document.body.appendChild(this.root);
    this.setTuningValues(this.tuning);
  }

  _sliderHTML(key, label, min, max, step) {
    const val = this.tuning[key] ?? min;
    return `
      <label style="display:flex;flex-direction:column;gap:2px;font-size:10px;color:#cbd5e1;">
        <span style="display:flex;justify-content:space-between;">
          <span>${label}</span>
          <span data-tune-val="${key}" style="color:#5eead4;">${Number(val).toFixed(key === 'fogDensity' ? 3 : 2)}</span>
        </span>
        <input type="range" data-tune-key="${key}" min="${min}" max="${max}" step="${step}" value="${val}" style="accent-color:#5eead4;cursor:pointer;" />
      </label>
    `;
  }

  setPresetState(presetId, descText) {
    this.root.querySelectorAll('[data-preset]').forEach((b) => {
      const act = b.dataset.preset === presetId;
      b.style.boxShadow = act ? '0 0 12px rgba(94,234,212,0.45)' : 'none';
      b.style.outline = act ? '1.5px solid #ffffff' : 'none';
    });
    if (this.presetDescEl && descText) {
      this.presetDescEl.textContent = descText;
    }
  }

  updateParryFlash(cue, activeDevice = 'kbm') {
    if (!this.parryFlashEl) return;
    if (!cue) {
      this.parryFlashEl.hidden = true;
      this.parryFlashEl.style.display = 'none';
      return;
    }
    this.parryFlashEl.hidden = false;
    this.parryFlashEl.style.display = 'flex';
    this.parryFlashEl.style.left = `${Math.max(54, Math.min(window.innerWidth - 54, cue.x)).toFixed(1)}px`;
    this.parryFlashEl.style.top = `${Math.max(70, Math.min(window.innerHeight - 90, cue.y)).toFixed(1)}px`;
    if (this.parryFlashLabel) {
      const key = activeDevice === 'gamepad' ? '[LB]' : '[E]';
      this.parryFlashLabel.textContent = cue.parryable
        ? `⚡ PARRY NOW ${key}`
        : `⚡ DODGE ${activeDevice === 'gamepad' ? '[B]' : '[SHIFT]'}`;
    }
  }

  setTuningValues(values) {
    this.tuning = { ...values };
    for (const [key, val] of Object.entries(values)) {
      const inp = this.root.querySelector(`[data-tune-key="${key}"]`);
      if (inp) inp.value = String(val);
      const valEl = this.root.querySelector(`[data-tune-val="${key}"]`);
      if (valEl) valEl.textContent = Number(val).toFixed(key === 'fogDensity' ? 3 : 2);
    }
  }

  toggleTuner(force = null) {
    this.tunerOpen = typeof force === 'boolean' ? force : !this.tunerOpen;
    if (this.tunerDrawer) {
      this.tunerDrawer.hidden = !this.tunerOpen;
      this.tunerDrawer.style.display = this.tunerOpen ? 'flex' : 'none';
    }
    if (this.tunerOpen && document.pointerLockElement) {
      document.exitPointerLock?.();
    }
  }

  show() {
    this.root.hidden = false;
    this.toggleTuner(false);
  }

  hide() {
    this.root.hidden = true;
    this.toggleTuner(false);
  }

  showSubtitle({ speaker, color, glyphs, phonetic, intent, tacticalHint, deepLore, counterResonanceCue }) {
    if (!this.subBox) return;
    this.subBox.hidden = false;
    this.subBox.style.borderColor = counterResonanceCue ? '#e879f9' : `${color}88`;
    this.subSpeaker.textContent = intent ? `${speaker}  ·  ${intent}` : speaker;
    this.subSpeaker.style.color = color;
    this.subGlyphs.textContent = glyphs;
    this.subPhonetic.textContent = `[ ${phonetic} ]`;
    const extraParts = [];
    if (counterResonanceCue) extraParts.push('✦ HARMONIC COUNTER READY');
    if (tacticalHint) extraParts.push(tacticalHint);
    if (deepLore) extraParts.push(deepLore);
    if (this.subExtra) {
      this.subExtra.hidden = extraParts.length === 0;
      this.subExtra.textContent = extraParts.join(' · ');
    }
    if (this._subTimer) clearTimeout(this._subTimer);
    this._subTimer = setTimeout(() => {
      if (this.subBox) this.subBox.hidden = true;
    }, deepLore ? 5200 : 3400);
  }

  updateSkillInspector(snap) {
    if (!this.skillPanel) return;
    const open = Boolean(snap?.isOpen);
    this.skillPanel.hidden = !open;
    this.skillPanel.style.display = open ? 'flex' : 'none';
    if (!open || !snap.node) return;

    const { node, unlocked, canUnlock, lockReason, shards, bossCores, currentStats, previewStats, relatedSynergies } = snap;
    this.skBalance.textContent = `✦ ${shards} · ❖ ${bossCores} Cores (${snap.unlockedCount}/${snap.totalNodes})`;
    this.skBranch.textContent = `${(node.branchId || 'core').toUpperCase()} · TIER ${node.tier}${node.isKeystone ? ' · BOSS KEYSTONE' : ''}`;
    this.skBranch.style.color = node.accent || '#38bdf8';
    this.skTitle.textContent = node.title;
    this.skSummary.textContent = node.summary;
    this.skEffect.textContent = node.effectText;

    // Live before -> after stat deltas
    const deltaLines = [];
    if (previewStats.maxIntegrity !== currentStats.maxIntegrity) {
      deltaLines.push(`Integrity: ${currentStats.maxIntegrity} → ${previewStats.maxIntegrity}`);
    }
    if (previewStats.maxCharge !== currentStats.maxCharge) {
      deltaLines.push(`Charge: ${currentStats.maxCharge} → ${previewStats.maxCharge}`);
    }
    if (previewStats.damageMult !== currentStats.damageMult) {
      deltaLines.push(`Fracture Dmg: ${Math.round(currentStats.damageMult * 100)}% → ${Math.round(previewStats.damageMult * 100)}%`);
    }
    if (previewStats.drosteDuration !== currentStats.drosteDuration) {
      deltaLines.push(`Droste Buff: ${currentStats.drosteDuration.toFixed(1)}s → ${previewStats.drosteDuration.toFixed(1)}s`);
    }
    if (previewStats.xenoglossRank !== currentStats.xenoglossRank) {
      deltaLines.push(`XENOGLOSS: Rank ${currentStats.xenoglossRank} → Rank ${previewStats.xenoglossRank}`);
    }
    this.skDeltas.textContent = deltaLines.length
      ? `LIVE DELTA: ${deltaLines.join(' · ')}`
      : unlocked
      ? 'STATUS: ATTUNED & ACTIVE'
      : 'Applies immediately upon crystallization.';

    if (relatedSynergies?.length) {
      this.skSynergy.innerHTML = relatedSynergies
        .map(
          (s) =>
            `<div style="color:${s.active ? '#a7f3d0' : '#c4b5fd'};">${s.active ? '✦ ACTIVE SYNERGY' : '◇ SYNERGY HYPEREDGE'} · ${s.name}: ${s.effectText}</div>`
        )
        .join('');
    } else {
      this.skSynergy.textContent = `Active Synergy Hyperedges: ${snap.activeSynergies?.length || 0}/5`;
    }

    if (unlocked) {
      this.skUnlockBtn.textContent = 'ATTUNED ✓';
      this.skUnlockBtn.disabled = true;
      this.skUnlockBtn.style.opacity = '0.55';
    } else if (canUnlock) {
      const costStr = node.bossCoreCost > 0 ? `✦ ${node.shardCost} + ❖ ${node.bossCoreCost}` : `✦ ${node.shardCost}`;
      this.skUnlockBtn.textContent = `UNLOCK (${costStr})`;
      this.skUnlockBtn.disabled = false;
      this.skUnlockBtn.style.opacity = '1';
    } else {
      const reasonMap = {
        'parent-locked': 'UNLOCK PARENT FIRST',
        'insufficient-shards': `NEED ✦ ${node.shardCost}`,
        'insufficient-cores': `DEFEAT VEX-KHAR (NEED ❖ ${node.bossCoreCost})`,
      };
      this.skUnlockBtn.textContent = reasonMap[lockReason] || 'LOCKED';
      this.skUnlockBtn.disabled = true;
      this.skUnlockBtn.style.opacity = '0.5';
    }
  }

  updateWaypointModal(snap) {
    if (!this.waypointModal) return;
    const open = Boolean(snap?.isOpen);
    this.waypointModal.hidden = !open;
    this.waypointModal.style.display = open ? 'flex' : 'none';
    if (!open) return;

    const { depthMods, deepestDepthCleared, discoveredZones } = snap;
    this.wpDepthLabel.textContent = `${depthMods.label} (MAX SELECTABLE: ${snap.maxSelectableDepth})`;
    this.wpDepthMods.textContent = `HP ${depthMods.integrityScale}× · Dmg ${depthMods.damageScale}× · Shards ${depthMods.shardScale}× · Deepest Cleared: ${
      deepestDepthCleared > 0 ? `Depth ${deepestDepthCleared}` : 'None yet'
    }`;

    const zones = [
      { id: 'shallows', label: 'ZONE 1A · ATTUNEMENT SHALLOWS', unlocked: true },
      { id: 'canyon', label: 'ZONE 1B · THERMAL CANYON & SANCTUARY', unlocked: discoveredZones.includes('canyon') },
      { id: 'cathedral', label: 'ZONE 1C · ABYSSAL CATHEDRAL GATE', unlocked: discoveredZones.includes('cathedral') },
      { id: 'chasm', label: 'ZONE 2 · THE FRACTURE CHASM (ABYSS)', unlocked: Boolean(snap.zone2Unlocked || discoveredZones.includes('chasm')) },
      { id: 'boss-echo', label: '❖ BOSS ECHO · IMMEDIATE VEX-KHAR REMATCH', unlocked: true },
    ];

    this.wpZones.innerHTML = zones
      .map(
        (z) => `
        <button data-wp-dest="${z.id}" ${z.unlocked ? '' : 'disabled'} type="button" style="cursor:${
          z.unlocked ? 'pointer' : 'not-allowed'
        };text-align:left;padding:9px 12px;border-radius:9px;border:1px solid ${
          z.id === 'boss-echo'
            ? 'rgba(244,63,94,0.65)'
            : z.unlocked
            ? 'rgba(94,234,212,0.5)'
            : 'rgba(148,163,184,0.22)'
        };background:${
          z.id === 'boss-echo'
            ? 'rgba(159,18,57,0.35)'
            : z.unlocked
            ? 'rgba(15,23,42,0.82)'
            : 'rgba(15,23,42,0.38)'
        };color:${z.unlocked ? '#f0fdfa' : '#64748b'};font-family:inherit;font-size:11px;letter-spacing:0.06em;">
          ${z.label}${z.unlocked ? '' : ' (UNDISCOVERED)'}
        </button>`
      )
      .join('');

    this.wpZones.querySelectorAll('[data-wp-dest]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.callbacks.onWaypointTravel?.(btn.dataset.wpDest);
      });
    });
  }

  spawnDamagePopup(screenX, screenY, text, color = '#67e8f9') {
    if (!this.popupsLayer) return;
    const el = document.createElement('div');
    el.textContent = text;
    el.style.cssText = `
      position:absolute;
      left:${screenX.toFixed(1)}px;
      top:${screenY.toFixed(1)}px;
      transform:translate(-50%,-50%);
      font-size:13px;
      font-weight:700;
      color:${color};
      text-shadow:0 0 10px rgba(0,0,0,0.9);
      transition:transform 0.65s ease-out, opacity 0.65s ease-out;
      opacity:1;
    `;
    this.popupsLayer.appendChild(el);
    requestAnimationFrame(() => {
      el.style.transform = 'translate(-50%, -44px)';
      el.style.opacity = '0';
    });
    setTimeout(() => el.remove(), 700);
  }

  flashBanner(text, durationMs = 1900) {
    if (!this.bannerEl) return;
    this.bannerEl.textContent = text;
    this.bannerEl.hidden = false;
    if (this._bannerTimer) clearTimeout(this._bannerTimer);
    this._bannerTimer = setTimeout(() => {
      if (this.bannerEl) this.bannerEl.hidden = true;
    }, durationMs);
  }

  _drawRadar({ playerPos, cameraYaw, enemies, boss, monolithPos, portal, updrafts, corpsePos }) {
    const ctx = this.radarCtx;
    if (!ctx) return;
    const w = 132;
    const h = 132;
    const cx = w * 0.5;
    const cy = h * 0.5;
    const scale = 2.05; // ~32m radar radius

    ctx.clearRect(0, 0, w, h);

    // Subtle range circles
    ctx.strokeStyle = 'rgba(94, 234, 212, 0.16)';
    ctx.lineWidth = 1;
    [22, 44, 62].forEach((r) => {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    });

    // Helper: rotate world delta into player-facing radar coordinates
    const cosY = Math.cos(cameraYaw);
    const sinY = Math.sin(cameraYaw);
    const toRadar = (wx, wz) => {
      const dx = wx - playerPos.x;
      const dz = wz - playerPos.z;
      const rx = dx * cosY - dz * sinY;
      const rz = dx * sinY + dz * cosY;
      let px = cx + rx * scale;
      let py = cy + rz * scale;
      const dist = Math.hypot(px - cx, py - cy);
      if (dist > 59) {
        px = cx + ((px - cx) / dist) * 59;
        py = cy + ((py - cy) / dist) * 59;
      }
      return [px, py];
    };

    // Thermal updraft vents (soft emerald)
    ctx.fillStyle = 'rgba(45, 212, 191, 0.45)';
    for (const u of updrafts || []) {
      const [px, py] = toRadar(u.x, u.z);
      ctx.beginPath();
      ctx.arc(px, py, 3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Droste portals (cyan & violet rings)
    if (portal) {
      const [ex, ey] = toRadar(portal.entryPos.x, portal.entryPos.z);
      ctx.strokeStyle = '#22f3e8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(ex, ey, 4.5, 0, Math.PI * 2);
      ctx.stroke();

      const [ox, oy] = toRadar(portal.exitPos.x, portal.exitPos.z);
      ctx.strokeStyle = '#a78bfa';
      ctx.beginPath();
      ctx.arc(ox, oy, 4.5, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Resonant Monolith (sky blue diamond)
    if (monolithPos) {
      const [mx, my] = toRadar(monolithPos.x, monolithPos.z);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(mx - 3, my - 3, 6, 6);
    }

    // Fracture-Drop Corpse (gold diamond)
    if (corpsePos) {
      const [fx, fy] = toRadar(corpsePos.x, corpsePos.z);
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(fx, fy, 4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Living hostiles
    for (const e of enemies || []) {
      if (!e.alive) continue;
      const [ex, ey] = toRadar(e.position.x, e.position.z);
      ctx.fillStyle = e.name === 'Basalt Sentinel' ? '#c084fc' : '#fb7185';
      ctx.beginPath();
      ctx.arc(ex, ey, e.name === 'Basalt Sentinel' ? 4.2 : 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Boss Vex-Khar (bright crimson beacon)
    if (boss?.alive) {
      const [bx, by] = toRadar(boss.position.x, boss.position.z);
      ctx.fillStyle = '#ff2a5f';
      ctx.beginPath();
      ctx.arc(bx, by, 5.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Center Player Chevron (pointing up)
    ctx.fillStyle = '#5eead4';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 6);
    ctx.lineTo(cx - 4.5, cy + 4);
    ctx.lineTo(cx + 4.5, cy + 4);
    ctx.closePath();
    ctx.fill();
  }

  sync(state) {
    const {
      integrityPct,
      chargePct,
      flasks = 3,
      maxFlasks = 3,
      depthY,
      zoneName,
      loopDepth,
      shards,
      drosteMomentumSec,
      lockedTarget,
      boss,
      nearMonolith,
      hasCorpseDrop,
      activeDevice,
      gamepadConnected,
      pointerLocked,
      tutorialSnap,
      botSnap,
      paused,
      radarData,
    } = state;

    if (this.integrityBar)
      this.integrityBar.style.width = `${Math.max(0, Math.min(100, integrityPct))}%`;
    if (this.chargeBar)
      this.chargeBar.style.width = `${Math.max(0, Math.min(100, chargePct))}%`;
    if (this.flasksStat) {
      const filled = '◆'.repeat(Math.max(0, flasks));
      const empty = '◇'.repeat(Math.max(0, maxFlasks - flasks));
      const key = activeDevice === 'gamepad' ? '[Y]' : '[Q]';
      this.flasksStat.textContent = `${filled}${empty} MEND ${key}`;
      this.flasksStat.style.color = flasks > 0 ? '#6ee7b7' : '#64748b';
    }
    if (this.zoneStat) this.zoneStat.textContent = zoneName || 'SHALLOWS';
    if (this.depthStat) this.depthStat.textContent = `${depthY.toFixed(1)}m`;
    if (this.loopStat) this.loopStat.textContent = `D${loopDepth}`;
    if (this.shardsStat) this.shardsStat.textContent = `✦ ${shards}`;
    if (this.coresStat) this.coresStat.textContent = `❖ ${state.bossCores ?? 0}`;
    if (this.xenoStat) this.xenoStat.textContent = `XG ${state.xenoglossRank ?? 0}`;
    if (this.depthTierStat) {
      const rec = state.deepestDepthCleared > 0 ? ` · BEST ${state.deepestDepthCleared}` : '';
      this.depthTierStat.textContent = `${state.depthLabel || 'DEPTH I'}${rec}`;
    }
    if (this.counterBuffEl) {
      const active = (state.counterResonanceSec || 0) > 0;
      this.counterBuffEl.hidden = !active;
      if (active) {
        this.counterBuffEl.textContent = `✦ HARMONIC COUNTER ${state.counterResonanceSec.toFixed(1)}s (+28% DMG / +25% PARRY)`;
      }
    }
    if (this.nexusBtn) {
      this.nexusBtn.hidden = !state.nexusUnlocked && state.activeRealm !== 'nexus';
      this.nexusBtn.textContent = state.activeRealm === 'nexus' ? '↩ RETURN TO BASIN' : '✦ CRYSTALLINE NEXUS';
    }
    if (this.voiceBtn && state.voiceMode) {
      const lbl = { relay: 'VOICE: RELAY', alien: 'VOICE: ALIEN', off: 'VOICE: OFF' };
      this.voiceBtn.textContent = lbl[state.voiceMode] || 'VOICE: RELAY';
    }
    if (this.localeSelect && state.locale && this.localeSelect.value !== state.locale) {
      this.localeSelect.value = state.locale;
    }

    if (this.stopBotBtn && botSnap) {
      const isAuto = botSnap.mode !== 'human';
      this.stopBotBtn.hidden = !isAuto;
      if (isAuto) {
        this.stopBotBtn.textContent =
          botSnap.mode === 'tas' ? '■ STOP TAS [B]' : '■ STOP AI DEMO [B]';
      }
    }

    if (this.pauseBtn) {
      this.pauseBtn.textContent = paused ? 'RESUME [ESC]' : 'MENU [ESC]';
    }

    if (this.botBtn && botSnap) {
      const labels = {
        human: 'PILOT: HUMAN [B]',
        bot: 'PILOT: BOT DUELIST [B]',
        tas: 'PILOT: TAS ANY% [B]',
      };
      this.botBtn.textContent = labels[botSnap.mode] || 'PILOT: HUMAN [B]';
    }

    if (this.deviceStat) {
      this.deviceStat.textContent =
        botSnap?.mode === 'tas'
          ? 'TAS AUTOPILOT'
          : botSnap?.mode === 'bot'
          ? 'DUELIST BOT'
          : activeDevice === 'gamepad'
          ? 'XBOX GAMEPAD'
          : pointerLocked
          ? 'KB + LOCKED MOUSE'
          : gamepadConnected
          ? 'KB + MOUSE (PAD READY)'
          : 'KB + MOUSE';
    }

    if (this.drosteBuffEl) {
      const hasBuff = drosteMomentumSec > 0;
      this.drosteBuffEl.hidden = !hasBuff;
      if (hasBuff) {
        this.drosteBuffEl.textContent = `⚡ DROSTE MOMENTUM ${drosteMomentumSec.toFixed(1)}s · PLUNGE READY`;
      }
    }

    // Biome Pill & Helper Drone Squad Strip
    if (this.biomePill && state.biome) {
      const b = state.biome;
      this.biomePill.textContent = b.toUpperCase();
      if (b === 'land') {
        this.biomePill.style.borderColor = 'rgba(251,146,60,0.65)';
        this.biomePill.style.background = 'rgba(124,45,18,0.55)';
        this.biomePill.style.color = '#fed7aa';
      } else if (b === 'air') {
        this.biomePill.style.borderColor = 'rgba(192,132,252,0.65)';
        this.biomePill.style.background = 'rgba(88,28,135,0.55)';
        this.biomePill.style.color = '#e9d5ff';
      } else {
        this.biomePill.style.borderColor = 'rgba(34,211,238,0.55)';
        this.biomePill.style.background = 'rgba(8,51,68,0.65)';
        this.biomePill.style.color = '#67e8f9';
      }
    }

    if (this.dronePanel && state.droneSnap) {
      const ds = state.droneSnap;
      const hasAnyDrones = (ds.unlockedCount ?? ds.drones?.length ?? 0) > 0;
      this.dronePanel.hidden = state.activeRealm === 'nexus' || !hasAnyDrones;
      if (this.droneStanceBtn) {
        this.droneStanceBtn.textContent = `STANCE [G]: ${ds.stanceLabel}`;
        this.droneStanceBtn.style.borderColor = ds.stanceColor;
        this.droneStanceBtn.style.color = ds.stanceColor;
      }
      if (this.droneComboBtn) {
        this.droneComboBtn.textContent = ds.comboReady
          ? 'COMBO [V] READY'
          : `COMBO ${Math.ceil(ds.comboCooldown)}s`;
        this.droneComboBtn.style.opacity = ds.comboReady ? '1' : '0.5';
      }
      if (this.droneListEl) {
        this.droneListEl.innerHTML = ds.drones
          .map(
            (d) => `
          <div style="display:flex;flex-direction:column;gap:2px;font-size:9px;">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <span style="color:${d.downed ? '#f59e0b' : d.accent};font-weight:700;">${d.name} · T${d.tier}</span>
              <span style="color:${d.downed ? '#fbbf24' : '#cbd5e1'};">${
                d.downed ? 'DOWNED · REPAIR [R]' : `${d.hp}/${d.maxHp} HP`
              }</span>
            </div>
            <div style="height:4px;border-radius:999px;background:rgba(15,23,42,0.85);overflow:hidden;">
              <div style="height:100%;width:${d.downed ? 0 : d.hpPct}%;background:${d.accent};transition:width 0.12s;"></div>
            </div>
          </div>`
          )
          .join('');
      }
    }

    // Boss Health Bar (supports both Vex-Khar and Tri-Biome Apex Aether-Khar)
    if (this.bossWrap && boss) {
      const showBoss = boss.alive && boss.engaged;
      this.bossWrap.hidden = !showBoss;
      if (showBoss) {
        if (this.bossNameEl) this.bossNameEl.textContent = boss.name || 'VEX-KHAR, THE PIEZO-CONDUIT';
        const pct = (boss.integrity / Math.max(1, boss.maxIntegrity)) * 100;
        this.bossBar.style.width = `${Math.max(0, Math.min(100, pct))}%`;
        this.bossPhaseEl.textContent = boss.isTriBiomeApex
          ? `PHASE ${boss.phase} · ${(boss.biome || 'fluid').toUpperCase()} (${boss.state})`
          : boss.phase === 2
          ? `PHASE II · OVERDRIVE (${boss.state})`
          : `PHASE I (${boss.state})`;
      }
    }

    // Bot / TAS Spectator Panel (hides while F1 Tuner is open so they don't overlap)
    if (this.tasPanel && botSnap) {
      const showTas = botSnap.mode !== 'human' && !this.tunerOpen;
      this.tasPanel.hidden = !showTas;
      this.tasPanel.style.display = showTas ? 'flex' : 'none';
      if (showTas) {
        this.tasBadge.textContent =
          botSnap.mode === 'tas'
            ? botSnap.tasCategory === 'depth'
              ? `TAS // ${state.depthLabel || 'DEPTH+'} BUILD`
              : 'TAS // ANY% BASE (LV0)'
            : 'BOT // DUELIST AI';
        this.root.querySelectorAll('[data-tas-cat]').forEach((b) => {
          const act = b.dataset.tasCat === (botSnap.tasCategory || 'any');
          b.style.borderColor = act ? 'rgba(94,234,212,0.75)' : 'rgba(148,163,184,0.3)';
          b.style.background = act ? 'rgba(94,234,212,0.18)' : 'transparent';
          b.style.color = act ? '#ffffff' : '#cbd5e1';
        });
        this.tasClock.textContent =
          botSnap.mode === 'tas' ? formatTasTime(botSnap.tasElapsed) : `${botSnap.timeScale}× LIVE`;
        this.tasAction.textContent = botSnap.actionText;

        if (botSnap.mode === 'tas') {
          this.tasSplits.innerHTML = botSnap.splits
            .map(
              (sp) => `
              <div style="display:flex;justify-content:space-between;color:${sp.time !== null ? '#5eead4' : '#64748b'};">
                <span>${sp.label}</span>
                <span>${sp.time !== null ? formatTasTime(sp.time) : '--:--.---'}</span>
              </div>`
            )
            .join('');
        } else {
          this.tasSplits.innerHTML = `<div style="color:#94a3b8;">Autonomous Souls AI clearing Basin &rarr; Sanctuary &rarr; Boss</div>`;
        }

        const vi = botSnap.virtualInput;
        if (this.tasStickDot && vi) {
          this.tasStickDot.style.left = `${14 + vi.lsX * 11}px`;
          this.tasStickDot.style.top = `${14 + vi.lsY * 11}px`;
        }
        if (this.tasBtnPills && vi) {
          const defs = [
            ['A', vi.a],
            ['LT', vi.lt],
            ['B', vi.b],
            ['LB', vi.lb],
            ['RB', vi.rb],
            ['RT', vi.rt],
            ['R3', vi.r3],
          ];
          this.tasBtnPills.innerHTML = defs
            .map(
              ([lbl, on]) =>
                `<span style="padding:2px 5px;border-radius:4px;border:1px solid ${
                  on ? '#5eead4' : 'rgba(148,163,184,0.28)'
                };background:${on ? 'rgba(94,234,212,0.26)' : 'transparent'};color:${
                  on ? '#fff' : '#64748b'
                };">${lbl}</span>`
            )
            .join('');
        }
      }
    }

    if (this.promptEl) {
      const interactKey = activeDevice === 'gamepad' ? '[X]' : '[R]';
      if (state.contextPrompt) {
        this.promptEl.hidden = false;
        this.promptEl.textContent = state.contextPrompt.replace('{KEY}', interactKey);
      } else if (nearMonolith) {
        this.promptEl.hidden = false;
        this.promptEl.textContent = state.nexusUnlocked
          ? `${interactKey} ENTER CRYSTALLINE NEXUS · ATTUNE MONOLITH`
          : `${interactKey} ATTUNE AT RESONANT MONOLITH`;
      } else if (hasCorpseDrop) {
        this.promptEl.hidden = false;
        this.promptEl.textContent = `RECOVER FRACTURE-DROP LATTICE TO RECLAIM SHARDS`;
      } else {
        this.promptEl.hidden = true;
      }
    }

    if (this.soulsValueEl && Number.isFinite(Number(state.shards))) {
      const cur = Math.max(0, Math.round(Number(state.shards)));
      this.soulsValueEl.textContent = `✦ ${cur.toLocaleString()}`;
      const diff = cur - this._lastDisplayedShards;
      if (diff > 0 && this.soulsDeltaEl) {
        this.soulsDeltaEl.hidden = false;
        this.soulsDeltaEl.textContent = `+${diff.toLocaleString()}`;
        if (this._shardDeltaTimer) clearTimeout(this._shardDeltaTimer);
        this._shardDeltaTimer = setTimeout(() => {
          if (this.soulsDeltaEl) this.soulsDeltaEl.hidden = true;
        }, 2100);
      }
      this._lastDisplayedShards = cur;
    }

    if (this.controlsStrip) {
      this.controlsStrip.hidden = !this.showControlsHint;
      this.controlsStrip.textContent =
        activeDevice === 'gamepad'
          ? 'LS Move · RS Look · A Jump/Ascend · LT Dive · B Dodge · RB Slash · RT Pulse · LB Parry · Y Mend · View Loadout · Start Menu'
          : 'WASD Move · Space/C Vertical · LMB Slash · RMB/X Pulse · Shift Dash · E Parry · Q Mend · M Map · J Codex · I Loadout · Esc Menu';
    }

    if (this.tutorialCard && tutorialSnap) {
      const showCard = tutorialSnap.enabled && botSnap?.mode === 'human';
      this.tutorialCard.hidden = !showCard;
      if (showCard) {
        if (tutorialSnap.completed) {
          this.tutEyebrow.textContent = 'TUTORIAL COMPLETE ✓';
          this.tutTitle.textContent = 'Enter Abyssal Cathedral North!';
          this.tutInstruction.textContent =
            'Ride Thermal Updrafts or Droste Portals north through the crimson arch to challenge VEX-KHAR — or press [B] to watch the TAS Speedrun!';
          this.tutHint.textContent = 'Press [H] to hide, or click BOSS ARENA to warp straight there.';
        } else if (tutorialSnap.step) {
          this.tutEyebrow.textContent = `TUTORIAL · STEP ${tutorialSnap.stepIndex + 1}/${tutorialSnap.total}`;
          this.tutTitle.textContent = tutorialSnap.step.title;
          this.tutInstruction.textContent = tutorialSnap.step.instruction;
          const sp = tutorialSnap.subProgress;
          if (sp && 'beacon' in sp) {
            this.tutHint.textContent = `Beacon [${sp.beacon ? '✓' : '○'}] · Droste Portal [${sp.portal ? '✓' : '○'}] — ${tutorialSnap.step.hint}`;
          } else if (sp && 'loadout' in sp) {
            this.tutHint.textContent = `Loadout [${sp.loadout ? '✓' : '○'}] · Pause Menu [${sp.pause ? '✓' : '○'}] — ${tutorialSnap.step.hint}`;
          } else {
            this.tutHint.textContent = tutorialSnap.step.hint;
          }
        }
      }
    }

    if (lockedTarget && lockedTarget.alive && !lockedTarget.isBoss) {
      this.targetWrap.hidden = false;
      const armorTag =
        lockedTarget.name === 'Basalt Sentinel'
          ? lockedTarget.armorBroken
            ? ' · ARMOR SHATTERED'
            : ' · ARMORED (PLUNGE/PARRY)'
          : '';
      this.targetName.textContent = `${lockedTarget.name} · ${lockedTarget.state}${armorTag}`;
      const pct = (lockedTarget.integrity / Math.max(1, lockedTarget.maxIntegrity)) * 100;
      this.targetBar.style.width = `${Math.max(0, Math.min(100, pct))}%`;
    } else if (this.targetWrap) {
      this.targetWrap.hidden = true;
    }

    if (radarData) {
      this._drawRadar(radarData);
    }
  }

  setControlsHintVisible(visible) {
    this.showControlsHint = Boolean(visible);
    if (this.controlsStrip) {
      this.controlsStrip.hidden = !this.showControlsHint;
    }
  }

  showToast(title, subtitle = '', accent = '#5eead4') {
    if (!this.toastStack) return;
    const item = document.createElement('div');
    item.style.cssText = `
      padding: 8px 12px;
      border-radius: 10px;
      border: 1px solid ${accent}88;
      background: rgba(4, 16, 28, 0.92);
      backdrop-filter: blur(10px);
      box-shadow: 0 10px 26px rgba(0, 0, 0, 0.45);
      max-width: 280px;
      opacity: 0;
      transform: translateX(12px);
      transition: opacity 0.22s ease, transform 0.22s ease;
    `;
    item.innerHTML = `
      <div style="font-size:10px;font-weight:700;letter-spacing:0.12em;color:${accent};">${title}</div>
      ${subtitle ? `<div style="font-size:10px;color:#cbd5e1;margin-top:2px;">${subtitle}</div>` : ''}
    `;
    this.toastStack.appendChild(item);
    requestAnimationFrame(() => {
      item.style.opacity = '1';
      item.style.transform = 'translateX(0)';
    });
    setTimeout(() => {
      item.style.opacity = '0';
      item.style.transform = 'translateX(12px)';
      setTimeout(() => item.remove(), 260);
    }, 3400);
  }

  showDeathScreen(lostShards = 0, checkpointLabel = 'SANCTUARY TUNNEL') {
    if (!this.deathOverlay) return;
    if (this.deathSubEl) {
      this.deathSubEl.textContent =
        lostShards > 0
          ? `FRACTURE-DROP LEFT BEHIND (✦ ${lostShards.toLocaleString()} SHARDS) · REFORMING AT ${checkpointLabel}`
          : `REFORMING SILICATE CHASSIS AT ${checkpointLabel}…`;
    }
    this.deathOverlay.hidden = false;
    requestAnimationFrame(() => {
      if (this.deathOverlay) this.deathOverlay.style.opacity = '1';
    });
  }

  hideDeathScreen() {
    if (!this.deathOverlay) return;
    this.deathOverlay.style.opacity = '0';
    setTimeout(() => {
      if (this.deathOverlay) this.deathOverlay.hidden = true;
    }, 500);
  }

  dispose() {
    if (this._bannerTimer) clearTimeout(this._bannerTimer);
    if (this._subTimer) clearTimeout(this._subTimer);
    if (this.root && this.root.parentNode) {
      this.root.parentNode.removeChild(this.root);
    }
  }
}
