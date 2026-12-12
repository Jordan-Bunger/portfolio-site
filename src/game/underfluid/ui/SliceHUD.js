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
    onOpenObjectives,
    onOpenOptions,
    onCycleDroneStance,
    onTriggerDroneCombo,
    onExitTrailer,
    onRecordTrailer,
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
      onOpenObjectives,
      onOpenOptions,
      onCycleDroneStance,
      onTriggerDroneCombo,
      onExitTrailer,
      onRecordTrailer,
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
      <!-- Top-Left Vitals & Telemetry (Dark Glass Backdrop for 100% Contrast Against Caustic Shafts) -->
      <div style="position:absolute;top:14px;left:16px;display:flex;flex-direction:column;gap:7px;max-width:276px;">
        <div style="display:flex;flex-direction:column;gap:6px;padding:9px 12px;border-radius:12px;border:1px solid rgba(94,234,212,0.28);background:rgba(4,16,28,0.74);backdrop-filter:blur(10px);box-shadow:0 8px 24px rgba(0,0,0,0.38);">
        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;font-size:10px;letter-spacing:0.12em;color:#5eead4;">
          <span style="font-weight:700;">SILICATE // UNDERFLUID</span>
          <span data-stat="device" style="padding:2px 6px;border-radius:999px;border:1px solid rgba(94,234,212,0.4);background:rgba(4,18,29,0.78);font-size:9px;color:#7dd3fc;">KB + MOUSE</span>
          <span data-stat="depth-tier" style="padding:2px 6px;border-radius:999px;border:1px solid rgba(192,132,252,0.45);background:rgba(59,7,100,0.42);font-size:9px;color:#e9d5ff;">DEPTH I</span>
        </div>

        <div>
          <div style="display:flex;justify-content:space-between;font-size:10px;letter-spacing:0.1em;margin-bottom:3px;color:#e2e8f0;">
            <span>SILICATE INTEGRITY</span>
            <span style="display:flex;gap:8px;align-items:center;">
              <span data-stat="cores" style="color:#f472b6;">&#10070; 0</span>
              <span data-stat="shards" style="color:#fde047;">&#10022; 0</span>
            </span>
          </div>
          <div style="width:236px;height:7px;border-radius:999px;background:rgba(15,23,42,0.85);border:1px solid rgba(94,234,212,0.45);overflow:hidden;">
            <div data-bar="integrity" style="height:100%;width:100%;background:linear-gradient(90deg,#06b6d4,#5eead4);transition:width 0.12s ease;"></div>
          </div>
        </div>

        <div>
          <div style="font-size:10px;letter-spacing:0.1em;margin-bottom:3px;color:#e2e8f0;">PIEZO-CHARGE</div>
          <div style="width:206px;height:6px;border-radius:999px;background:rgba(15,23,42,0.85);border:1px solid rgba(250,204,21,0.45);overflow:hidden;">
            <div data-bar="charge" style="height:100%;width:100%;background:linear-gradient(90deg,#38bdf8,#fde047);transition:width 0.08s ease;"></div>
          </div>
        </div>

        <div style="display:flex;gap:8px;align-items:center;font-size:10px;color:#cbd5e1;flex-wrap:wrap;">
          <span data-stat="flasks" style="color:#6ee7b7;font-weight:600;">&#9670;&#9670;&#9670; MEND [Q]</span>
          <span data-stat="biome-pill" style="padding:1px 6px;border-radius:999px;border:1px solid rgba(34,211,238,0.55);background:rgba(8,51,68,0.65);color:#67e8f9;font-size:9px;font-weight:700;">FLUID</span>
          <span data-stat="zone">SHALLOWS</span>
          <span data-stat="depth">-1.6m</span>
          <span data-stat="loop">D0</span>
          <span data-stat="xeno" style="color:#c084fc;">XG 0</span>
        </div>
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

        <!-- Opt-In Active Objective Pin (hidden by default; toggle in Pause/Options) -->
        <div data-el="objective-pin" hidden style="padding:7px 10px;border-radius:10px;border:1px solid rgba(250,204,21,0.38);background:rgba(4,14,26,0.78);backdrop-filter:blur(8px);display:flex;flex-direction:column;gap:2px;">
          <span style="font-size:8px;letter-spacing:0.16em;color:#fde047;font-weight:700;">ACTIVE EXPEDITION DIRECTIVE</span>
          <span data-obj-pin="title" style="font-size:10px;color:#f0fdfa;font-weight:700;"></span>
          <span data-obj-pin="hint" style="font-size:9px;color:#94a3b8;line-height:1.3;"></span>
        </div>
      </div>

      <!-- Top-Right Dock (Clean Commercial-Indie Action Strip + Tutorial Card) -->
      <div style="position:absolute;top:16px;right:18px;display:flex;flex-direction:column;align-items:flex-end;gap:8px;max-width:62vw;">
        <div data-hud-interactive style="display:flex;flex-wrap:wrap;justify-content:flex-end;gap:6px;align-items:center;pointer-events:auto;">
          <button data-action="stop-bot" hidden type="button" style="cursor:pointer;padding:6px 11px;border-radius:999px;border:1px solid rgba(244,63,94,0.85);background:rgba(159,18,57,0.88);color:#ffffff;font-family:inherit;font-size:10px;font-weight:700;letter-spacing:0.08em;">
            &#9632; STOP AI DEMO [B]
          </button>
          <button data-action="enter-nexus" hidden type="button" style="cursor:pointer;padding:6px 10px;border-radius:999px;border:1px solid rgba(52,211,153,0.65);background:rgba(6,78,59,0.78);color:#a7f3d0;font-family:inherit;font-size:10px;font-weight:600;letter-spacing:0.08em;">
            &#10022; NEXUS [N]
          </button>
          <button data-action="open-map" type="button" style="cursor:pointer;padding:6px 11px;border-radius:999px;border:1px solid rgba(192,132,252,0.62);background:rgba(4,18,29,0.84);color:#e9d5ff;font-family:inherit;font-size:10px;font-weight:700;letter-spacing:0.08em;">
            &#9678; MAP [M]
          </button>
          <button data-action="open-objectives" type="button" style="cursor:pointer;padding:6px 11px;border-radius:999px;border:1px solid rgba(250,204,21,0.58);background:rgba(4,18,29,0.84);color:#fef08a;font-family:inherit;font-size:10px;font-weight:700;letter-spacing:0.08em;">
            &#10022; LOG [L]
          </button>
          <button data-action="open-codex" type="button" style="cursor:pointer;padding:6px 11px;border-radius:999px;border:1px solid rgba(56,189,248,0.6);background:rgba(4,18,29,0.84);color:#bae6fd;font-family:inherit;font-size:10px;font-weight:700;letter-spacing:0.08em;">
            &#9672; CODEX [J]
          </button>
          <button data-action="open-loadout" type="button" style="cursor:pointer;padding:6px 11px;border-radius:999px;border:1px solid rgba(52,211,153,0.65);background:rgba(6,78,59,0.74);color:#a7f3d0;font-family:inherit;font-size:10px;font-weight:700;letter-spacing:0.08em;">
            LOADOUT [I]
          </button>
          <button data-action="open-hub-pad" hidden type="button" style="cursor:pointer;padding:6px 11px;border-radius:999px;border:1px solid rgba(56,189,248,0.68);background:rgba(4,18,29,0.88);color:#bae6fd;font-family:inherit;font-size:10px;font-weight:700;letter-spacing:0.08em;">
            &#9678; HUB [VIEW] &middot; MAP / CODEX / LOADOUT / NEXUS
          </button>
          <button data-action="toggle-pause" type="button" style="cursor:pointer;padding:6px 10px;border-radius:999px;border:1px solid rgba(94,234,212,0.52);background:rgba(4,18,29,0.84);color:#f0fdfa;font-family:inherit;font-size:10px;font-weight:700;letter-spacing:0.08em;">
            &#9776; MENU [ESC]
          </button>
        </div>

        <!-- Subtle Discovery & Save Toast Stack -->
        <div data-el="toast-stack" style="display:flex;flex-direction:column;align-items:flex-end;gap:6px;pointer-events:none;"></div>

        <!-- Interactive Tutorial Card -->
        <div data-el="tutorial-card" data-hud-interactive style="width:min(305px,calc(100vw - 36px));padding:10px 12px;border-radius:12px;border:1px solid rgba(56,189,248,0.42);background:rgba(4,18,29,0.88);backdrop-filter:blur(10px);pointer-events:auto;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:5px;">
            <span data-tut="eyebrow" style="font-size:10px;letter-spacing:0.12em;color:#38bdf8;font-weight:600;">TUTORIAL &middot; 1/15</span>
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

      <!-- Bot / TAS Speedrun Spectator Panel (positioned cleanly below the top-left vitals card!) -->
      <div data-el="tas-panel" data-hud-interactive hidden style="position:absolute;top:178px;left:16px;width:276px;padding:11px 13px;border-radius:12px;border:1px solid rgba(192,132,252,0.52);background:rgba(9,10,26,0.92);backdrop-filter:blur(12px);pointer-events:auto;display:flex;flex-direction:column;gap:8px;">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <span data-tas="badge" style="font-size:10px;letter-spacing:0.14em;color:#e9d5ff;font-weight:600;">TAS // ANY% SPEEDRUN</span>
          <span data-tas="clock" style="font-size:13px;font-weight:700;color:#5eead4;">00:00.000</span>
        </div>
        <div data-tas="action" style="font-size:10px;color:#fde047;letter-spacing:0.08em;">INITIALIZING...</div>

        <!-- Structured AI Decision Reasoning Box (Recruiter Data & AI Showcase) -->
        <div data-tas="decision" style="padding:6px 8px;border-radius:8px;border:1px solid rgba(56,189,248,0.3);background:rgba(4,16,30,0.72);font-size:9px;line-height:1.45;color:#cbd5e1;"></div>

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

      <!-- Crisp Parry-Timing Flash Reticle (strictly highest combat z-index so text popups/banners NEVER obscure it!) -->
      <div data-el="parry-flash" hidden style="position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);pointer-events:none;z-index:72;display:flex;flex-direction:column;align-items:center;gap:4px;">
        <div style="width:64px;height:64px;border-radius:999px;border:3px solid #fde047;box-shadow:0 0 26px #fde047, inset 0 0 16px rgba(253,224,71,0.58);background:radial-gradient(circle, rgba(253,224,71,0.26), transparent 70%);"></div>
        <span data-parry-cue="label" style="padding:3px 10px;border-radius:999px;background:rgba(4,10,22,0.96);border:1.5px solid #fde047;color:#fef08a;font-size:11px;font-weight:800;letter-spacing:0.13em;white-space:nowrap;box-shadow:0 4px 18px rgba(0,0,0,0.85), 0 0 14px rgba(253,224,71,0.45);">⚡ PARRY [E]</span>
      </div>

      <!-- Locked Non-Boss Target Bar + Poise/Stagger Meter (sits cleanly below top action bar so it never overlaps!) -->
      <div data-el="target-wrap" hidden style="position:absolute;top:94px;left:50%;transform:translateX(-50%);width:min(320px,40vw);text-align:center;z-index:49;">
        <div data-el="target-name" style="font-size:11px;letter-spacing:0.13em;color:#fde68a;margin-bottom:4px;text-transform:uppercase;text-shadow:0 1px 6px rgba(0,0,0,0.9);"></div>
        <div style="height:6px;border-radius:999px;background:rgba(15,23,42,0.82);border:1px solid rgba(244,63,94,0.55);overflow:hidden;">
          <div data-bar="target" style="height:100%;width:100%;background:linear-gradient(90deg,#f43f5e,#fb923c);transition:width 0.1s ease;"></div>
        </div>
        <div style="margin-top:4px;height:4px;border-radius:999px;background:rgba(15,23,42,0.82);border:1px solid rgba(250,204,21,0.4);overflow:hidden;">
          <div data-bar="target-poise" style="height:100%;width:100%;background:linear-gradient(90deg,#f59e0b,#fde047);transition:width 0.1s ease;"></div>
        </div>
        <div data-el="target-poise-label" style="margin-top:2px;font-size:8px;letter-spacing:0.14em;color:#fcd34d;text-shadow:0 1px 6px rgba(0,0,0,0.9);">POISE</div>
      </div>

      <!-- Xenolinguistic Alien Subtitle Box -->
      <div data-el="subtitle" hidden style="position:absolute;bottom:112px;left:50%;transform:translateX(-50%);max-width:min(580px,88vw);padding:8px 16px;border-radius:10px;border:1px solid rgba(94,234,212,0.4);background:rgba(4,12,22,0.9);text-align:center;z-index:46;">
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
        <div data-boss="stagger-strip" hidden style="margin-top:4px;text-align:center;font-size:9px;font-weight:700;letter-spacing:0.16em;color:#5eead4;text-shadow:0 0 10px rgba(94,234,212,0.75);">
          &#9889; SOVEREIGN STAGGERED &middot; CRITICAL VULNERABILITY WINDOW
        </div>
      </div>

      <!-- 2D Spatial Radar Minimap (Bottom-Right — hidden in Tutorial & Nexus) -->
      <div data-el="radar-wrap" style="position:absolute;bottom:46px;right:18px;width:132px;height:132px;border-radius:999px;border:1px solid rgba(94,234,212,0.38);background:rgba(4,16,26,0.78);backdrop-filter:blur(8px);overflow:hidden;box-shadow:0 10px 26px rgba(0,0,0,0.45);">
        <canvas data-el="radar" width="132" height="132" style="display:block;width:132px;height:132px;"></canvas>
      </div>

      <!-- Bottom-Left Loot Acquisition Toast Feed (clear of vitals, telemetry & parry alerts) -->
      <div data-el="loot-feed" style="position:absolute;bottom:164px;left:18px;display:flex;flex-direction:column-reverse;gap:6px;max-width:300px;pointer-events:none;z-index:49;"></div>

      <!-- Floating Damage Numbers Layer (strictly BELOW Parry Now alert!) -->
      <div data-el="popups" style="position:absolute;inset:0;pointer-events:none;overflow:hidden;z-index:44;"></div>

      <!-- Center Event Banner (positioned high at 22% & below Parry Now z-index so it never covers parry prompts!) -->
      <div data-el="banner" hidden style="position:absolute;top:22%;left:50%;transform:translate(-50%,-50%);padding:9px 22px;border-radius:10px;border:1px solid rgba(94,234,212,0.55);background:rgba(4,18,29,0.92);font-size:13px;letter-spacing:0.18em;color:#5eead4;text-transform:uppercase;text-align:center;z-index:48;transition:opacity 0.12s ease;"></div>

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

      <!-- Cinematic Letterboxed Boss Intro Cutscene Overlay -->
      <div data-el="cutscene-overlay" hidden style="position:fixed;inset:0;z-index:84;pointer-events:none;display:flex;flex-direction:column;justify-content:space-between;opacity:0;transition:opacity 0.35s ease;">
        <div style="height:11vh;min-height:54px;background:linear-gradient(180deg,#020612 72%,rgba(2,6,18,0));border-bottom:1px solid rgba(255,255,255,0.08);"></div>
        <div data-cut="card" style="display:flex;flex-direction:column;align-items:center;gap:8px;opacity:0;transform:scale(0.96);transition:opacity 0.55s ease, transform 0.55s ease;">
          <div data-cut="rule-top" style="width:min(460px,76vw);height:1px;background:linear-gradient(90deg,transparent,#f43f5e,transparent);"></div>
          <div data-cut="title" style="font-family:'Space Grotesk',serif;font-size:clamp(24px,4.4vw,46px);font-weight:700;letter-spacing:0.26em;color:#fff1f2;text-shadow:0 0 28px rgba(244,63,94,0.85);text-align:center;padding-left:0.26em;"></div>
          <div data-cut="subtitle" style="font-size:11px;letter-spacing:0.22em;color:#fde68a;text-transform:uppercase;text-align:center;"></div>
          <div data-cut="rule-bot" style="width:min(460px,76vw);height:1px;background:linear-gradient(90deg,transparent,#f43f5e,transparent);"></div>
        </div>
        <div style="height:11vh;min-height:54px;background:linear-gradient(0deg,#020612 72%,rgba(2,6,18,0));border-top:1px solid rgba(255,255,255,0.08);display:flex;align-items:center;justify-content:flex-end;padding:0 24px;">
          <span data-cut="skip" style="font-size:10px;letter-spacing:0.14em;color:#94a3b8;padding:4px 10px;border-radius:999px;border:1px solid rgba(148,163,184,0.35);background:rgba(4,12,24,0.72);">PRESS [SPACE] TO SKIP</span>
        </div>
      </div>

      <!-- Opt-In Gameplay Telemetry & AI Inspector Card (hidden by default for pure immersion!) -->
      <div data-el="telemetry-card" hidden style="position:absolute;bottom:48px;left:18px;width:274px;padding:10px 12px;border-radius:12px;border:1px solid rgba(56,189,248,0.45);background:rgba(4,14,26,0.88);backdrop-filter:blur(10px);pointer-events:none;display:flex;flex-direction:column;gap:5px;z-index:52;">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <span style="font-size:9px;letter-spacing:0.14em;color:#38bdf8;font-weight:700;">TELEMETRY // KAFKA STREAM</span>
          <span data-tel="events" style="font-size:9px;color:#34d399;font-weight:700;">0 EVTS</span>
        </div>
        <div data-tel="grid" style="display:grid;grid-template-columns:1fr 1fr;gap:4px 10px;font-size:9px;color:#cbd5e1;"></div>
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
    this.targetPoiseBar = this.root.querySelector('[data-bar="target-poise"]');
    this.targetPoiseLabel = this.root.querySelector('[data-el="target-poise-label"]');
    this.bossWrap = this.root.querySelector('[data-el="boss-wrap"]');
    this.bossNameEl = this.root.querySelector('[data-boss="name"]');
    this.bossPhaseEl = this.root.querySelector('[data-boss="phase"]');
    this.bossBar = this.root.querySelector('[data-bar="boss"]');
    this.bossStaggerStrip = this.root.querySelector('[data-boss="stagger-strip"]');
    this.lootFeedEl = this.root.querySelector('[data-el="loot-feed"]');
    this.objectivePinEl = this.root.querySelector('[data-el="objective-pin"]');
    this.objectivePinTitle = this.root.querySelector('[data-obj-pin="title"]');
    this.objectivePinHint = this.root.querySelector('[data-obj-pin="hint"]');
    this.biomePill = this.root.querySelector('[data-stat="biome-pill"]');
    this.dronePanel = this.root.querySelector('[data-el="drone-panel"]');
    this.droneStanceBtn = this.root.querySelector('[data-action="cycle-drone-stance"]');
    this.droneComboBtn = this.root.querySelector('[data-action="trigger-drone-combo"]');
    this.droneListEl = this.root.querySelector('[data-el="drone-list"]');

    this.loadoutBtn = this.root.querySelector('[data-action="open-loadout"]');
    this.mapBtn = this.root.querySelector('[data-action="open-map"]');
    this.objectivesBtn = this.root.querySelector('[data-action="open-objectives"]');
    this.codexBtn = this.root.querySelector('[data-action="open-codex"]');
    this.hubPadBtn = this.root.querySelector('[data-action="open-hub-pad"]');
    this.radarWrap = this.root.querySelector('[data-el="radar-wrap"]');

    this.loadoutBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onOpenLoadout?.();
    });
    this.mapBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onOpenMap?.();
    });
    this.objectivesBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onOpenObjectives?.();
    });
    this.codexBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onOpenCodex?.();
    });
    this.hubPadBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onOpenHub?.();
    });
    this.toastStack = this.root.querySelector('[data-el="toast-stack"]');
    this.soulsValueEl = this.root.querySelector('[data-el="souls-value"]');
    this.soulsDeltaEl = this.root.querySelector('[data-el="souls-delta"]');
    this.deathOverlay = this.root.querySelector('[data-el="death-overlay"]');
    this.deathSubEl = this.root.querySelector('[data-el="death-sub"]');
    this.cutsceneOverlay = this.root.querySelector('[data-el="cutscene-overlay"]');
    this.cutCardEl = this.root.querySelector('[data-cut="card"]');
    this.cutTitleEl = this.root.querySelector('[data-cut="title"]');
    this.cutSubEl = this.root.querySelector('[data-cut="subtitle"]');
    this.cutRuleTop = this.root.querySelector('[data-cut="rule-top"]');
    this.cutRuleBot = this.root.querySelector('[data-cut="rule-bot"]');
    this.cutSkipEl = this.root.querySelector('[data-cut="skip"]');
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
    this.tasDecision = this.root.querySelector('[data-tas="decision"]');
    this.tasSplits = this.root.querySelector('[data-tas="splits"]');
    this.telemetryCard = this.root.querySelector('[data-el="telemetry-card"]');
    this.telEventsEl = this.root.querySelector('[data-tel="events"]');
    this.telGridEl = this.root.querySelector('[data-tel="grid"]');

    // Standalone Trailer Overlay mounted on document.body so gameplay HUD stays 100% hidden during Trailer playback!
    this.trailerOverlay = document.createElement('div');
    this.trailerOverlay.dataset.el = 'trailer-overlay';
    this.trailerOverlay.style.cssText = `
      position: fixed;
      inset: 0;
      z-index: 86;
      pointer-events: none;
      display: none;
      flex-direction: column;
      justify-content: space-between;
      font-family: "JetBrains Mono", ui-monospace, monospace;
      color: #f0fdfa;
      opacity: 0;
      transition: opacity 0.4s ease;
    `;
    this.trailerOverlay.innerHTML = `
      <div style="height:10vh;min-height:48px;background:linear-gradient(180deg,#020612 78%,rgba(2,6,18,0));border-bottom:1px solid rgba(255,255,255,0.08);display:flex;align-items:center;justify-content:space-between;padding:0 24px;">
        <span data-tr="chapter" style="font-size:10px;letter-spacing:0.18em;color:#5eead4;font-weight:700;">SILICATE // UNDERFLUID · LIVE ENGINE TRAILER</span>
        <span data-tr="rec-badge" hidden style="font-size:10px;letter-spacing:0.14em;color:#fb7185;font-weight:700;">&#9679; RECORDING .WEBM</span>
      </div>
      <div data-tr="card" style="display:flex;flex-direction:column;align-items:center;gap:8px;opacity:1;transform:translateY(0);transition:opacity 0.45s ease, transform 0.45s ease;padding:16px 28px;margin:0 auto;border-radius:14px;background:radial-gradient(ellipse at center, rgba(2,10,20,0.68) 0%, rgba(2,10,20,0) 75%);">
        <div style="width:min(460px,78vw);height:1px;background:linear-gradient(90deg,transparent,#5eead4,transparent);"></div>
        <div data-tr="headline" style="font-family:'Space Grotesk',sans-serif;font-size:clamp(24px,4.4vw,48px);font-weight:700;letter-spacing:0.2em;color:#f0fdfa;text-shadow:0 2px 24px rgba(34,211,238,0.75);text-align:center;"></div>
        <div data-tr="sub" style="font-size:11px;letter-spacing:0.18em;color:#fde68a;text-transform:uppercase;text-align:center;text-shadow:0 1px 10px rgba(0,0,0,0.9);"></div>
        <div style="width:min(460px,78vw);height:1px;background:linear-gradient(90deg,transparent,#5eead4,transparent);"></div>
      </div>
      <div data-hud-interactive style="height:10vh;min-height:48px;background:linear-gradient(0deg,#020612 78%,rgba(2,6,18,0));border-top:1px solid rgba(255,255,255,0.08);display:flex;align-items:center;justify-content:space-between;padding:0 24px;pointer-events:auto;">
        <div style="width:min(260px,40vw);height:3px;border-radius:999px;background:rgba(148,163,184,0.24);overflow:hidden;">
          <div data-tr="progress" style="height:100%;width:0%;background:linear-gradient(90deg,#22d3ee,#fde047);transition:width 0.12s linear;"></div>
        </div>
        <div style="display:flex;align-items:center;gap:8px;">
          <button data-action="record-trailer" type="button" style="cursor:pointer;padding:4px 10px;border-radius:999px;border:1px solid rgba(244,63,94,0.58);background:rgba(136,19,55,0.45);color:#fecdd3;font-family:inherit;font-size:9px;font-weight:700;letter-spacing:0.1em;">&#9679; EXPORT .WEBM</button>
          <button data-action="exit-trailer" type="button" style="cursor:pointer;padding:4px 12px;border-radius:999px;border:1px solid rgba(148,163,184,0.42);background:rgba(4,12,24,0.82);color:#e2e8f0;font-family:inherit;font-size:10px;letter-spacing:0.12em;">EXIT [ESC / SPACE / A]</button>
        </div>
      </div>
    `;
    document.body.appendChild(this.trailerOverlay);
    this.trChapterEl = this.trailerOverlay.querySelector('[data-tr="chapter"]');
    this.trRecBadgeEl = this.trailerOverlay.querySelector('[data-tr="rec-badge"]');
    this.trCardEl = this.trailerOverlay.querySelector('[data-tr="card"]');
    this.trHeadlineEl = this.trailerOverlay.querySelector('[data-tr="headline"]');
    this.trSubEl = this.trailerOverlay.querySelector('[data-tr="sub"]');
    this.trProgressEl = this.trailerOverlay.querySelector('[data-tr="progress"]');
    this.trailerOverlay.querySelector('[data-action="exit-trailer"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onExitTrailer?.();
    });
    this.trailerOverlay.querySelector('[data-action="record-trailer"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onRecordTrailer?.();
    });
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
      if (this.bannerEl) this.bannerEl.style.opacity = '1';
      return;
    }
    this.parryFlashEl.hidden = false;
    this.parryFlashEl.style.display = 'flex';
    // Dim any center event banner while a critical Parry/Dodge prompt is live so it never competes visually!
    if (this.bannerEl && !this.bannerEl.hidden) this.bannerEl.style.opacity = '0.28';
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
    // Offset slightly upward and laterally so combat popups never cover the centered PARRY NOW reticle!
    const jitterX = (Math.random() - 0.5) * 34;
    const x = Math.max(48, Math.min(window.innerWidth - 48, screenX + jitterX));
    const y = Math.max(58, Math.min(window.innerHeight - 80, screenY - 28));
    el.textContent = text;
    el.style.cssText = `
      position:absolute;
      left:${x.toFixed(1)}px;
      top:${y.toFixed(1)}px;
      transform:translate(-50%,-50%);
      font-size:13px;
      font-weight:700;
      color:${color};
      text-shadow:0 0 10px rgba(0,0,0,0.92);
      transition:transform 0.65s ease-out, opacity 0.65s ease-out;
      opacity:1;
    `;
    this.popupsLayer.appendChild(el);
    requestAnimationFrame(() => {
      el.style.transform = 'translate(-50%, -48px)';
      el.style.opacity = '0';
    });
    setTimeout(() => el.remove(), 700);
  }

  /**
   * Displays a crisp rarity-badged Loot Acquisition toast in the bottom-left feed.
   */
  pushLootToast({ rarity = 'rare', title = 'RELIC ACQUIRED', detail = '', accent = '#38bdf8' } = {}) {
    if (!this.lootFeedEl) return;
    while (this.lootFeedEl.children.length >= 4) {
      this.lootFeedEl.firstElementChild?.remove();
    }
    const card = document.createElement('div');
    card.style.cssText = `
      padding:8px 11px;
      border-radius:10px;
      border:1px solid ${accent}aa;
      border-left:3px solid ${accent};
      background:rgba(4,14,26,0.9);
      backdrop-filter:blur(10px);
      box-shadow:0 8px 22px rgba(0,0,0,0.48), 0 0 14px ${accent}22;
      display:flex;
      flex-direction:column;
      gap:2px;
      transform:translateX(-14px);
      opacity:0;
      transition:transform 0.25s ease, opacity 0.3s ease;
    `;
    card.innerHTML = `
      <div style="display:flex;align-items:center;gap:6px;">
        <span style="font-size:8px;font-weight:800;letter-spacing:0.14em;padding:1px 6px;border-radius:999px;background:${accent}26;color:${accent};text-transform:uppercase;">${rarity}</span>
        <span style="font-size:10px;font-weight:700;color:#f0fdfa;">${title}</span>
      </div>
      ${detail ? `<div style="font-size:9px;color:#cbd5e1;line-height:1.3;">${detail}</div>` : ''}
    `;
    this.lootFeedEl.appendChild(card);
    requestAnimationFrame(() => {
      card.style.transform = 'translateX(0)';
      card.style.opacity = '1';
    });
    setTimeout(() => {
      card.style.opacity = '0';
      card.style.transform = 'translateX(-10px)';
      setTimeout(() => card.remove(), 320);
    }, 5500);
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

  _drawRadar({
    playerPos,
    cameraYaw,
    enemies,
    boss,
    monolithPos,
    checkpoints = [],
    portal,
    updrafts,
    corpsePos,
  }) {
    const ctx = this.radarCtx;
    if (!ctx) return;
    const w = 132;
    const h = 132;
    const cx = w * 0.5;
    const cy = h * 0.5;
    const scale = 1.85; // ~34m radar radius
    const maxCullDist = 42; // Cull far-away Zone 1/2 entities so radar stays clean and accurate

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
    const toRadar = (wx, wz, { clampRim = false } = {}) => {
      const dx = wx - playerPos.x;
      const dz = wz - playerPos.z;
      const worldDist = Math.hypot(dx, dz);
      if (!clampRim && worldDist > maxCullDist) return null;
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

    // Thermal updraft vents (soft emerald, culled beyond radar range)
    ctx.fillStyle = 'rgba(45, 212, 191, 0.45)';
    for (const u of updrafts || []) {
      const pt = toRadar(u.x, u.z);
      if (!pt) continue;
      ctx.beginPath();
      ctx.arc(pt[0], pt[1], 2.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Droste portals (cyan & violet rings)
    if (portal) {
      const ep = toRadar(portal.entryPos.x, portal.entryPos.z);
      if (ep) {
        ctx.strokeStyle = '#22f3e8';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(ep[0], ep[1], 4.5, 0, Math.PI * 2);
        ctx.stroke();
      }
      const op = toRadar(portal.exitPos.x, portal.exitPos.z);
      if (op) {
        ctx.strokeStyle = '#a78bfa';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(op[0], op[1], 4.5, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Checkpoints / Resonant Monoliths (sky blue / gold diamonds)
    const cpList = checkpoints.length ? checkpoints : monolithPos ? [monolithPos] : [];
    for (const cp of cpList) {
      if (!cp) continue;
      const pt = toRadar(cp.x, cp.z);
      if (!pt) continue;
      ctx.fillStyle = cp.lit ? '#fde047' : '#38bdf8';
      ctx.fillRect(pt[0] - 3, pt[1] - 3, 6, 6);
    }

    // Fracture-Drop Corpse (always clamped to rim so players can track lost shards!)
    if (corpsePos) {
      const pt = toRadar(corpsePos.x, corpsePos.z, { clampRim: true });
      if (pt) {
        ctx.fillStyle = '#fde047';
        ctx.strokeStyle = '#f97316';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(pt[0], pt[1], 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    // Living hostiles (distance-culled, with vertical elevation triangles when >4.5m above/below)
    for (const e of enemies || []) {
      if (!e.alive || !e.position) continue;
      const pt = toRadar(e.position.x, e.position.z);
      if (!pt) continue;
      const dy = e.position.y - playerPos.y;
      ctx.fillStyle = e.name === 'Basalt Sentinel' || e.isElite ? '#c084fc' : '#fb7185';
      if (Math.abs(dy) > 4.5) {
        ctx.beginPath();
        if (dy > 0) {
          ctx.moveTo(pt[0], pt[1] - 4.2);
          ctx.lineTo(pt[0] - 3.6, pt[1] + 2.8);
          ctx.lineTo(pt[0] + 3.6, pt[1] + 2.8);
        } else {
          ctx.moveTo(pt[0], pt[1] + 4.2);
          ctx.lineTo(pt[0] - 3.6, pt[1] - 2.8);
          ctx.lineTo(pt[0] + 3.6, pt[1] - 2.8);
        }
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(pt[0], pt[1], e.isElite ? 4.2 : 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Active zone boss (crimson beacon within 65m or while engaged — concealed while behind opaque Resonance Veil!)
    if (boss?.alive && boss.position && !boss.veilLocked) {
      const bDist = Math.hypot(boss.position.x - playerPos.x, boss.position.z - playerPos.z);
      if (boss.engaged || bDist <= 65) {
        const pt = toRadar(boss.position.x, boss.position.z, { clampRim: true });
        if (pt) {
          ctx.fillStyle = '#ff2a5f';
          ctx.beginPath();
          ctx.arc(pt[0], pt[1], 5.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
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
    const isPad = activeDevice === 'gamepad';
    const isHumanPad = (state.humanDevice || activeDevice) === 'gamepad';
    if (this.nexusBtn) {
      const showNexusKbm = Boolean((state.nexusUnlocked || state.activeRealm === 'nexus') && !isHumanPad);
      this.nexusBtn.hidden = !showNexusKbm;
      this.nexusBtn.textContent =
        state.activeRealm === 'nexus' ? '↩ RETURN TO BASIN [N]' : '✦ NEXUS [N]';
    }
    if (this.mapBtn) this.mapBtn.hidden = isHumanPad;
    if (this.objectivesBtn) this.objectivesBtn.hidden = isHumanPad;
    if (this.codexBtn) this.codexBtn.hidden = isHumanPad;
    if (this.loadoutBtn) this.loadoutBtn.hidden = isHumanPad;
    if (this.hubPadBtn) {
      this.hubPadBtn.hidden = !isHumanPad;
      this.hubPadBtn.textContent = state.nexusUnlocked
        ? '◎ HUB [VIEW] · MAP / LOG / CODEX / LOADOUT / NEXUS'
        : '◎ HUB [VIEW] · MAP / LOG / CODEX / LOADOUT';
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
        const stopPrompt = isHumanPad ? '[MENU]' : '[B]';
        this.stopBotBtn.textContent =
          botSnap.mode === 'tas' ? `■ STOP TAS ${stopPrompt}` : `■ STOP AI DEMO ${stopPrompt}`;
      }
    }

    if (this.pauseBtn) {
      const menuKey = isHumanPad ? '[MENU]' : '[ESC]';
      this.pauseBtn.textContent = paused ? `RESUME ${menuKey}` : `☰ MENU ${menuKey}`;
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
      const stanceKey = isPad ? '[D-PAD]' : '[G]';
      const comboKey = isPad ? '[L3]' : '[V]';
      const repairKey = isPad ? '[X]' : '[R]';
      this.dronePanel.hidden = state.activeRealm === 'nexus' || !hasAnyDrones;
      if (this.droneStanceBtn) {
        this.droneStanceBtn.textContent = `STANCE ${stanceKey}: ${ds.stanceLabel}`;
        this.droneStanceBtn.style.borderColor = ds.stanceColor;
        this.droneStanceBtn.style.color = ds.stanceColor;
      }
      if (this.droneComboBtn) {
        this.droneComboBtn.textContent = ds.comboReady
          ? `COMBO ${comboKey} READY`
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
                d.downed ? `DOWNED · REPAIR ${repairKey}` : `${d.hp}/${d.maxHp} HP`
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

    // Boss Health Bar — always hides cleanly when boss is null, defeated, or disengaged (BUG-04)
    if (this.bossWrap) {
      const showBoss = Boolean(boss && boss.alive && boss.engaged);
      this.bossWrap.hidden = !showBoss;
      if (showBoss) {
        if (this.bossNameEl) this.bossNameEl.textContent = boss.name || 'VEX-KHAR, THE PIEZO-CONDUIT';
        const pct = (boss.integrity / Math.max(1, boss.maxIntegrity)) * 100;
        this.bossBar.style.width = `${Math.max(0, Math.min(100, pct))}%`;
        const phaseRoman = boss.phase === 3 ? 'III' : boss.phase === 2 ? 'II' : 'I';
        this.bossPhaseEl.textContent = boss.isTriBiomeApex
          ? `PHASE ${phaseRoman} · ${(boss.biome || 'fluid').toUpperCase()} (${boss.state})`
          : boss.id === 'boss-khor-vexis'
          ? `PHASE ${phaseRoman}${
              boss.phase === 3 ? ' · SOVEREIGN JUDGEMENT' : boss.phase === 2 ? ' · ARBITRAL FURY' : ''
            } (${boss.state})`
          : boss.phase === 2
          ? `PHASE II · OVERDRIVE (${boss.state})`
          : `PHASE I (${boss.state})`;
        if (this.bossStaggerStrip) {
          this.bossStaggerStrip.hidden = boss.state !== 'STAGGERED';
        }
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

        if (this.tasDecision && botSnap.decision) {
          const d = botSnap.decision;
          this.tasDecision.innerHTML = `
            <div style="display:flex;justify-content:space-between;color:#38bdf8;font-weight:700;">
              <span>${d.stage}</span>
              <span>${d.progressPct}% SLICE</span>
            </div>
            <div>TARGET: <span style="color:#f0fdfa;">${d.targetName}</span> (${d.targetDist}m)</div>
            <div>THREAT: <span style="color:${d.threatKind === 'Clear' ? '#34d399' : '#fb7185'};">${d.threatKind}</span></div>
            <div>UTILITY: <span style="color:#fde047;">${d.utilityAction}</span></div>
          `;
        }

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
          this.tasSplits.innerHTML = `<div style="color:#94a3b8;">Human-Input Contract AI: L1 Vex-Khar &rarr; L2 Khor-Vexis</div>`;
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
          ? 'LS Move · RS Look · A Ascend · LT Dive · B Dodge · RB Slash · RT Pulse · LB Parry · Y Mend · View Hub · Menu Pause'
          : 'WASD Move · Space/C Vertical · LMB Slash · RMB/X Pulse · Shift Dash · E Parry · Q Mend · M Map · J Codex · I Loadout · Esc Menu';
    }

    if (this.tutorialCard && tutorialSnap) {
      const showCard = tutorialSnap.enabled && botSnap?.mode === 'human';
      this.tutorialCard.hidden = !showCard;
      if (showCard) {
        if (tutorialSnap.completed) {
          this.tutEyebrow.textContent = 'TUTORIAL COMPLETE ✓';
          this.tutTitle.textContent = 'Enter Abyssal Cathedral North!';
          this.tutInstruction.textContent = isPad
            ? 'Swim north through Thermal Canyon to challenge VEX-KHAR, or open the Expedition Hub with [View] to inspect your 3D Map.'
            : 'Swim north through Thermal Canyon to challenge VEX-KHAR, or press [M] to inspect your 3D World Map.';
          this.tutHint.textContent = isPad
            ? 'Open Menu [Menu] anytime to adjust options or difficulty.'
            : 'Press [H] to hide this card, or [Esc] for Menu.';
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
        lockedTarget.name === 'Basalt Sentinel' || lockedTarget.name === 'Fracture Juggernaut'
          ? lockedTarget.armorBroken
            ? ' · ARMOR SHATTERED'
            : ' · ARMORED (PLUNGE/PARRY)'
          : '';
      this.targetName.textContent = `${lockedTarget.name} · ${lockedTarget.state}${armorTag}`;
      const pct = (lockedTarget.integrity / Math.max(1, lockedTarget.maxIntegrity)) * 100;
      this.targetBar.style.width = `${Math.max(0, Math.min(100, pct))}%`;
      if (this.targetPoiseBar && this.targetPoiseLabel) {
        const isStag = lockedTarget.state === 'STAGGERED';
        const poisePct = isStag
          ? Math.max(0, Math.min(100, ((lockedTarget.stateTimer || 0) / 2.6) * 100))
          : Math.max(0, Math.min(100, lockedTarget._poisePct ?? 100));
        this.targetPoiseBar.style.width = `${poisePct}%`;
        this.targetPoiseBar.style.background = isStag
          ? 'linear-gradient(90deg,#2dd4bf,#5eead4,#fde047)'
          : 'linear-gradient(90deg,#d97706,#fbbf24)';
        this.targetPoiseLabel.textContent = isStag
          ? '⚡ STAGGERED · CRITICAL WINDOW (1.75× DMG)'
          : 'POISE · PARRY OR HEAVY TO SHATTER';
        this.targetPoiseLabel.style.color = isStag ? '#5eead4' : '#fcd34d';
      }
    } else if (this.targetWrap) {
      this.targetWrap.hidden = true;
    }

    if (this.objectivePinEl) {
      const pin = state.activeObjectivePin;
      const showPin = Boolean(pin && state.activeRealm !== 'tutorial');
      this.objectivePinEl.hidden = !showPin;
      this.objectivePinEl.style.display = showPin ? 'flex' : 'none';
      if (showPin) {
        if (this.objectivePinTitle) this.objectivePinTitle.textContent = pin.title || '';
        if (this.objectivePinHint) this.objectivePinHint.textContent = pin.hint || '';
      }
    }

    if (this.telemetryCard) {
      const tel = state.telemetrySnap;
      const showTel = Boolean(tel && tel.enabled && state.activeRealm === 'world');
      this.telemetryCard.hidden = !showTel;
      this.telemetryCard.style.display = showTel ? 'flex' : 'none';
      if (showTel) {
        if (this.telEventsEl) this.telEventsEl.textContent = `${tel.kafkaEvents} EVTS · LIVE`;
        if (this.telGridEl) {
          this.telGridEl.innerHTML = `
            <div>DPS (10s): <strong style="color:#5eead4;">${tel.rollingDps}</strong></div>
            <div>PARRY RATE: <strong style="color:#fde047;">${tel.parryRate}%</strong></div>
            <div>PARRIES: <strong style="color:#f0fdfa;">${tel.parries}</strong></div>
            <div>I-FRAME DODGES: <strong style="color:#f0fdfa;">${tel.dodges}</strong></div>
            <div>FRACTURED: <strong style="color:#fb7185;">${tel.kills}</strong></div>
            <div>BOSSES: <strong style="color:#c084fc;">${tel.bossKills}/2</strong></div>
            <div>RARE+ RATE: <strong style="color:#38bdf8;">${tel.actualRarePct ?? 0}% (EV ${tel.expectedRarePct ?? 53}%)</strong></div>
            <div>LOOT PITY: <strong style="color:#fde047;">${tel.pityCount ?? 0}/4 (${tel.pityTriggers ?? 0}x)</strong></div>
          `;
        }
      }
    }

    if (radarData) {
      if (this.radarWrap) this.radarWrap.hidden = false;
      this._drawRadar(radarData);
    } else {
      if (this.radarWrap) this.radarWrap.hidden = true;
      this.radarCtx?.clearRect(0, 0, 132, 132);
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

  showBossCutscene({ title = 'BOSS', subtitle = '', accent = '#f43f5e', activeDevice = 'kbm' } = {}) {
    if (!this.cutsceneOverlay) return;
    if (this.cutTitleEl) {
      this.cutTitleEl.textContent = title;
      this.cutTitleEl.style.textShadow = `0 0 28px ${accent}`;
    }
    if (this.cutSubEl) this.cutSubEl.textContent = subtitle;
    const ruleBg = `linear-gradient(90deg,transparent,${accent},transparent)`;
    if (this.cutRuleTop) this.cutRuleTop.style.background = ruleBg;
    if (this.cutRuleBot) this.cutRuleBot.style.background = ruleBg;
    if (this.cutSkipEl) {
      this.cutSkipEl.textContent =
        activeDevice === 'gamepad' ? 'PRESS [A] TO SKIP' : 'PRESS [SPACE] TO SKIP';
    }
    if (this.cutCardEl) {
      this.cutCardEl.style.opacity = '0';
      this.cutCardEl.style.transform = 'scale(0.95)';
    }
    this.cutsceneOverlay.hidden = false;
    requestAnimationFrame(() => {
      if (this.cutsceneOverlay) this.cutsceneOverlay.style.opacity = '1';
    });
  }

  setBossCutsceneTitleVisible(show) {
    if (!this.cutCardEl) return;
    this.cutCardEl.style.opacity = show ? '1' : '0';
    this.cutCardEl.style.transform = show ? 'scale(1)' : 'scale(0.95)';
  }

  hideBossCutscene() {
    if (!this.cutsceneOverlay) return;
    this.cutsceneOverlay.style.opacity = '0';
    if (this.cutCardEl) this.cutCardEl.style.opacity = '0';
    setTimeout(() => {
      if (this.cutsceneOverlay) this.cutsceneOverlay.hidden = true;
    }, 360);
  }

  showTrailerOverlay({ chapter = '', headline = '', sub = '', recording = false } = {}) {
    if (!this.trailerOverlay) return;
    // Ensure main gameplay HUD stays strictly hidden during Trailer playback!
    this.hide();
    this.trailerOverlay.style.display = 'flex';
    this.updateTrailerOverlay({ chapter, headline, sub, progress: 0, cardVisible: true, recording });
    requestAnimationFrame(() => {
      if (this.trailerOverlay) this.trailerOverlay.style.opacity = '1';
    });
  }

  updateTrailerOverlay({ chapter, headline, sub, progress = 0, cardVisible = true, recording = false } = {}) {
    if (!this.trailerOverlay) return;
    if (chapter !== undefined && this.trChapterEl) this.trChapterEl.textContent = chapter;
    if (headline !== undefined && this.trHeadlineEl) this.trHeadlineEl.textContent = headline;
    if (sub !== undefined && this.trSubEl) this.trSubEl.textContent = sub;
    if (this.trRecBadgeEl) this.trRecBadgeEl.hidden = !recording;
    if (this.trProgressEl) {
      this.trProgressEl.style.width = `${Math.max(0, Math.min(100, progress * 100)).toFixed(1)}%`;
    }
    if (this.trCardEl) {
      this.trCardEl.style.opacity = cardVisible ? '1' : '0';
      this.trCardEl.style.transform = cardVisible ? 'translateY(0)' : 'translateY(8px)';
    }
  }

  hideTrailerOverlay() {
    if (!this.trailerOverlay) return;
    this.trailerOverlay.style.opacity = '0';
    setTimeout(() => {
      if (this.trailerOverlay) {
        this.trailerOverlay.style.display = 'none';
      }
    }, 380);
  }

  dispose() {
    if (this._bannerTimer) clearTimeout(this._bannerTimer);
    if (this._subTimer) clearTimeout(this._subTimer);
    if (this.root && this.root.parentNode) {
      this.root.parentNode.removeChild(this.root);
    }
    if (this.trailerOverlay && this.trailerOverlay.parentNode) {
      this.trailerOverlay.parentNode.removeChild(this.trailerOverlay);
    }
  }
}
