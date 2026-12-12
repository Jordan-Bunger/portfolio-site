/**
 * TitleScreenOverlay — Live 3D Attract-Mode Title Screen for SILICATE // UNDERFLUID
 *
 * Features:
 *  - Crisp glassmorphic title lockup framing the live orbiting 3D Tri-Biome world
 *  - Continue / New Game / Load Game (3 Save Slots) / Field Codex / Options / Watch AI Demo
 *  - Theme Music live status pill & seamless gesture unlock
 */

function formatSavedTime(iso) {
  if (!iso) return 'No timestamp';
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

export class TitleScreenOverlay {
  constructor({
    onContinue,
    onNewGame,
    onStartTutorial,
    onLoadSlot,
    onDeleteSlot,
    onOpenCodex,
    onOpenOptions,
    onWatchAiDemo,
    onWatchTrailer,
    onToggleMusic,
    onCycleDifficulty,
    onExitToPortfolio,
    onFirstInteraction,
  } = {}) {
    this.callbacks = {
      onContinue,
      onNewGame,
      onStartTutorial,
      onLoadSlot,
      onDeleteSlot,
      onOpenCodex,
      onOpenOptions,
      onWatchAiDemo,
      onWatchTrailer,
      onToggleMusic,
      onCycleDifficulty,
      onExitToPortfolio,
      onFirstInteraction,
    };
    this.visible = false;
    this.loadDrawerOpen = false;
    this.musicActive = false;
    this.globalMuted = false;
    this.gamepadConnected = false;
    this.difficulty = 'classic';
    this._vistaLabel = 'LEVEL 1 · ATTUNEMENT SHALLOWS';
    this._slots = [];
    this._activeSlot = 1;
    this._codexStats = { discovered: 4, total: 13 };
    this._buildDOM();
  }

  _buildDOM() {
    this.root = document.createElement('div');
    this.root.dataset.hudInteractive = 'true';
    this.root.style.cssText = `
      position: fixed;
      inset: 0;
      z-index: 62;
      display: none;
      flex-direction: column;
      justify-content: space-between;
      padding: clamp(20px, 4vw, 44px);
      background: linear-gradient(105deg, rgba(2, 10, 19, 0.86) 0%, rgba(3, 14, 26, 0.62) 44%, rgba(3, 14, 26, 0.14) 100%);
      font-family: "Space Grotesk", "Inter", system-ui, sans-serif;
      color: #f0fdfa;
      pointer-events: auto;
      user-select: none;
    `;

    this.root.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.callbacks.onFirstInteraction?.();
    });
    this.root.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onFirstInteraction?.();
    });
    this.root.addEventListener('wheel', (e) => e.stopPropagation(), { passive: true });

    document.body.appendChild(this.root);
  }

  show({
    slots = [],
    activeSlot = 1,
    codexStats = null,
    musicActive = false,
    globalMuted = false,
    gamepadConnected = false,
    difficulty = 'classic',
  } = {}) {
    this.visible = true;
    this._slots = slots;
    this._activeSlot = activeSlot;
    if (codexStats) this._codexStats = codexStats;
    this.musicActive = Boolean(musicActive);
    this.globalMuted = Boolean(globalMuted);
    this.gamepadConnected = Boolean(gamepadConnected);
    this.difficulty = difficulty || 'classic';
    this.root.style.display = 'flex';
    this._render();
  }

  hide() {
    this.visible = false;
    this.loadDrawerOpen = false;
    this.root.style.display = 'none';
  }

  setMusicActive(active, globalMuted = false) {
    this.musicActive = Boolean(active);
    this.globalMuted = Boolean(globalMuted);
    if (this.visible) this._render();
  }

  setGamepadConnected(connected) {
    const next = Boolean(connected);
    if (next === this.gamepadConnected) return;
    this.gamepadConnected = next;
    if (this.visible) this._render();
  }

  setVistaLabel(label) {
    if (!label || label === this._vistaLabel) return;
    this._vistaLabel = label;
    const pill = this.root?.querySelector('[data-el="vista-pill"]');
    if (pill) pill.textContent = label;
  }

  refresh({
    slots = null,
    activeSlot = null,
    codexStats = null,
    musicActive = null,
    globalMuted = null,
    gamepadConnected = null,
    difficulty = null,
  } = {}) {
    if (slots) this._slots = slots;
    if (activeSlot != null) this._activeSlot = activeSlot;
    if (codexStats) this._codexStats = codexStats;
    if (musicActive != null) this.musicActive = Boolean(musicActive);
    if (globalMuted != null) this.globalMuted = Boolean(globalMuted);
    if (gamepadConnected != null) this.gamepadConnected = Boolean(gamepadConnected);
    if (difficulty) this.difficulty = difficulty;
    if (this.visible) this._render();
  }

  _hasContinueSave() {
    const cur = this._slots.find((s) => s.slot === this._activeSlot);
    if (cur && !cur.empty && (cur.hasProgress || cur.shards > 0 || cur.bossCores > 0 || cur.savedAt)) {
      return cur;
    }
    return this._slots.find((s) => !s.empty && (s.hasProgress || s.shards > 0 || s.bossCores > 0 || s.savedAt)) || null;
  }

  _render() {
    const continueSlot = this._hasContinueSave();

    const slotCardsHtml = this._slots
      .map((s) => {
        const isCurrent = s.slot === this._activeSlot;
        const isEmpty = s.empty && !s.savedAt && (s.shards || 0) === 0 && (s.bossCores || 0) === 0;
        const zoneLabel = (s.lastZone || 'sanctuary').toUpperCase();
        return `
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px;border-radius:10px;border:1px solid ${
            isCurrent ? 'rgba(94,234,212,0.75)' : 'rgba(148,163,184,0.28)'
          };background:${isCurrent ? 'rgba(15,118,110,0.22)' : 'rgba(6,18,32,0.75)'};">
            <div style="min-width:0;">
              <div style="display:flex;align-items:center;gap:6px;font-family:'JetBrains Mono',monospace;font-size:11px;font-weight:700;color:${
                isCurrent ? '#5eead4' : '#e2e8f0'
              };">
                <span>SLOT 0${s.slot}</span>
                ${isCurrent ? '<span style="font-size:9px;padding:1px 6px;border-radius:999px;background:rgba(94,234,212,0.2);color:#99f6e4;">ACTIVE</span>' : ''}
              </div>
              <div style="font-family:'JetBrains Mono',monospace;font-size:10px;color:#94a3b8;margin-top:3px;">
                ${
                  isEmpty
                    ? 'Empty Slot &middot; Ready for new expedition'
                    : `${zoneLabel} &middot; &#10022; ${s.shards || 0} &middot; &#10070; ${s.bossCores || 0} Cores &middot; Codex ${s.codexDiscovered || 4}/${this._codexStats.total} &middot; ${formatSavedTime(s.savedAt)}`
                }
              </div>
            </div>
            <div style="display:flex;gap:6px;flex-shrink:0;">
              <button type="button" data-action="load-slot" data-slot="${s.slot}" style="cursor:pointer;padding:6px 12px;border-radius:8px;border:1px solid rgba(94,234,212,0.6);background:rgba(13,148,136,0.32);color:#f0fdfa;font-family:'JetBrains Mono',monospace;font-size:10px;font-weight:700;">
                ${isEmpty ? 'START' : 'LOAD'}
              </button>
              ${
                !isEmpty
                  ? `<button type="button" data-action="delete-slot" data-slot="${s.slot}" title="Erase Slot 0${s.slot}" style="cursor:pointer;padding:6px 8px;border-radius:8px;border:1px solid rgba(244,63,94,0.45);background:rgba(159,18,57,0.24);color:#fecdd3;font-family:'JetBrains Mono',monospace;font-size:10px;">DEL</button>`
                  : ''
              }
            </div>
          </div>
        `;
      })
      .join('');

    this.root.innerHTML = `
      <!-- Top Bar -->
      <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;">
        <div style="display:flex;align-items:center;gap:8px;font-family:'JetBrains Mono',monospace;font-size:10px;letter-spacing:0.16em;color:#5eead4;">
          <span style="display:inline-block;width:7px;height:7px;border-radius:999px;background:#34d399;box-shadow:0 0 10px #34d399;"></span>
          <span>PLAYABLE 3D VERTICAL SLICE &middot; /GAMES/SILICATE-UNDERFLUID</span>
        </div>
        <div style="display:flex;align-items:center;gap:8px;">
          <button type="button" data-action="toggle-music" style="cursor:pointer;padding:6px 12px;border-radius:999px;border:1px solid ${
            this.musicActive
              ? 'rgba(94,234,212,0.65)'
              : this.globalMuted
              ? 'rgba(250,204,21,0.65)'
              : 'rgba(148,163,184,0.45)'
          };background:rgba(4,18,29,0.76);backdrop-filter:blur(8px);color:${
            this.musicActive ? '#5eead4' : this.globalMuted ? '#fde047' : '#cbd5e1'
          };font-family:'JetBrains Mono',monospace;font-size:10px;letter-spacing:0.08em;">
            ${
              this.musicActive
                ? '&#9834; THEME MUSIC: ON'
                : this.globalMuted
                ? '&#128263; AUDIO MUTED &middot; CLICK TO UNMUTE'
                : '&#9834; ENABLE THEME MUSIC'
            }
          </button>
          <button type="button" data-action="exit-portfolio" style="cursor:pointer;padding:6px 12px;border-radius:999px;border:1px solid rgba(148,163,184,0.38);background:rgba(4,18,29,0.72);backdrop-filter:blur(8px);color:#cbd5e1;font-family:'JetBrains Mono',monospace;font-size:10px;letter-spacing:0.08em;">
            &larr; GAMES HUB
          </button>
        </div>
      </div>

      <!-- Center Left Title & Command Column -->
      <div style="display:flex;align-items:center;justify-content:space-between;gap:28px;flex-wrap:wrap;my:auto;">
        <div style="max-width:460px;display:flex;flex-direction:column;gap:18px;">
          <div>
            <div style="font-family:'JetBrains Mono',monospace;font-size:11px;letter-spacing:0.28em;color:#38bdf8;margin-bottom:8px;">
              6-DOF ABYSSAL ACTION RPG
            </div>
            <h1 style="margin:0;font-size:clamp(34px,5.2vw,60px);line-height:0.96;font-weight:700;letter-spacing:-0.02em;background:linear-gradient(120deg,#f0fdfa 0%,#67e8f9 52%,#34d399 100%);-webkit-background-clip:text;-webkit-text-fill-color:transparent;text-shadow:0 0 42px rgba(34,211,238,0.22);">
              SILICATE<br/><span style="font-size:0.62em;letter-spacing:0.18em;font-weight:600;">// UNDERFLUID</span>
            </h1>
            <p style="margin:12px 0 0;font-size:13px;line-height:1.55;color:#cbd5e1;max-width:44ch;">
              Pilot a non-humanoid silicate organism and a tactical 3-drone squad through pressurized alien trenches, resonant parries, and ancient crystalline sovereigns.
            </p>
            <div style="margin-top:12px;display:inline-flex;align-items:center;gap:8px;padding:6px 12px;border-radius:999px;border:1px solid ${
              this.gamepadConnected ? 'rgba(52,211,153,0.72)' : 'rgba(56,189,248,0.52)'
            };background:${
              this.gamepadConnected ? 'rgba(6,78,59,0.52)' : 'rgba(8,36,56,0.68)'
            };font-family:'JetBrains Mono',monospace;font-size:10px;letter-spacing:0.08em;color:${
              this.gamepadConnected ? '#a7f3d0' : '#bae6fd'
            };">
              <span style="display:inline-block;width:7px;height:7px;border-radius:999px;background:${
                this.gamepadConnected ? '#34d399' : '#38bdf8'
              };box-shadow:0 0 8px ${this.gamepadConnected ? '#34d399' : '#38bdf8'};"></span>
              <span>${
                this.gamepadConnected
                  ? 'CONTROLLER CONNECTED &middot; XBOX / STANDARD GAMEPAD ACTIVE'
                  : 'CONTROLLER RECOMMENDED &middot; GAMEPAD FOR OPTIMAL 6-DOF PLAY (KB+M SUPPORTED)'
              }</span>
            </div>
          </div>

          <div style="display:flex;flex-direction:column;gap:8px;max-width:320px;">
            ${
              continueSlot
                ? `<button type="button" data-action="continue" style="cursor:pointer;display:flex;align-items:center;justify-content:space-between;padding:12px 18px;border-radius:10px;border:1px solid rgba(94,234,212,0.85);background:linear-gradient(135deg,rgba(6,182,212,0.34),rgba(16,185,129,0.32));color:#ffffff;font-family:'JetBrains Mono',monospace;font-size:12px;font-weight:700;letter-spacing:0.12em;box-shadow:0 10px 30px rgba(6,182,212,0.22);">
                    <span>&#9654; CONTINUE</span>
                    <span style="font-size:10px;color:#99f6e4;font-weight:500;">SLOT 0${continueSlot.slot} &middot; &#10022;${continueSlot.shards || 0}</span>
                  </button>`
                : ''
            }
            <button type="button" data-action="new-game" style="cursor:pointer;display:flex;align-items:center;justify-content:space-between;padding:11px 18px;border-radius:10px;border:1px solid ${
              continueSlot ? 'rgba(56,189,248,0.52)' : 'rgba(94,234,212,0.85)'
            };background:${
              continueSlot
                ? 'rgba(4,18,29,0.78)'
                : 'linear-gradient(135deg,rgba(6,182,212,0.34),rgba(16,185,129,0.32))'
            };color:#f0fdfa;font-family:'JetBrains Mono',monospace;font-size:12px;font-weight:700;letter-spacing:0.12em;">
              <span>&#10022; ${continueSlot ? 'NEW EXPEDITION' : 'PLAY SILICATE'}</span>
              <span style="font-size:10px;color:#7dd3fc;font-weight:500;">STARTS IN LEVEL 0</span>
            </button>

            <button type="button" data-action="start-tutorial" style="cursor:pointer;display:flex;align-items:center;justify-content:space-between;padding:9px 16px;border-radius:9px;border:1px solid rgba(52,211,153,0.52);background:rgba(6,78,59,0.34);color:#a7f3d0;font-family:'JetBrains Mono',monospace;font-size:11px;font-weight:700;letter-spacing:0.08em;">
              <span>&#9672; LEVEL 0 TUTORIAL</span>
              <span style="font-size:9px;color:#6ee7b7;font-weight:500;">15-STEP CALIBRATION</span>
            </button>

            <button type="button" data-action="cycle-difficulty" style="cursor:pointer;display:flex;align-items:center;justify-content:space-between;padding:8px 14px;border-radius:9px;border:1px solid rgba(251,146,60,0.45);background:rgba(30,18,12,0.58);color:#fed7aa;font-family:'JetBrains Mono',monospace;font-size:10px;font-weight:700;letter-spacing:0.08em;">
              <span>DIFFICULTY: ${this.difficulty === 'explorer' ? 'EXPLORER ASSIST' : this.difficulty === 'hard' ? 'ABYSSAL HARD' : 'SOULS CLASSIC'}</span>
              <span style="font-size:9px;color:#fdba74;">${this.gamepadConnected ? 'PRESS A TO CYCLE' : 'CLICK TO CYCLE'}</span>
            </button>

            <button type="button" data-action="toggle-load" style="cursor:pointer;display:flex;align-items:center;justify-content:space-between;padding:10px 18px;border-radius:10px;border:1px solid rgba(148,163,184,0.36);background:rgba(4,18,29,0.74);color:#e2e8f0;font-family:'JetBrains Mono',monospace;font-size:11px;font-weight:600;letter-spacing:0.1em;">
              <span>&#9707; LOAD / SAVE SLOTS</span>
              <span style="font-size:10px;color:#94a3b8;">3 SLOTS</span>
            </button>

            <button type="button" data-action="open-options" style="cursor:pointer;display:flex;align-items:center;justify-content:space-between;padding:10px 18px;border-radius:10px;border:1px solid rgba(148,163,184,0.38);background:rgba(4,18,29,0.74);color:#e2e8f0;font-family:'JetBrains Mono',monospace;font-size:11px;font-weight:600;letter-spacing:0.08em;">
              <span>&#9881; OPTIONS &amp; AUDIO</span>
              <span style="font-size:10px;color:#94a3b8;">SETTINGS</span>
            </button>

            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:4px;">
              <button type="button" data-action="watch-trailer" style="cursor:pointer;display:flex;flex-direction:column;align-items:flex-start;gap:2px;padding:9px 12px;border-radius:10px;border:1px solid rgba(56,189,248,0.62);background:rgba(12,74,110,0.34);color:#e0f2fe;font-family:'JetBrains Mono',monospace;font-size:10px;font-weight:700;letter-spacing:0.08em;">
                <span>&#9654; WATCH TRAILER</span>
                <span style="font-size:8px;color:#7dd3fc;font-weight:500;">45s LIVE REEL</span>
              </button>
              <button type="button" data-action="watch-ai" style="cursor:pointer;display:flex;flex-direction:column;align-items:flex-start;gap:2px;padding:9px 12px;border-radius:10px;border:1px solid rgba(250,204,21,0.55);background:rgba(113,63,18,0.28);color:#fef08a;font-family:'JetBrains Mono',monospace;font-size:10px;font-weight:700;letter-spacing:0.08em;">
                <span>&#9673; WATCH AI DEMO</span>
                <span style="font-size:8px;color:#fde68a;font-weight:500;">L1 + L2 AUTONOMOUS</span>
              </button>
            </div>
          </div>
        </div>

        <!-- Collapsible Load Game Drawer -->
        ${
          this.loadDrawerOpen
            ? `<div style="width:min(440px,100%);padding:16px;border-radius:14px;border:1px solid rgba(94,234,212,0.42);background:rgba(4,15,27,0.92);backdrop-filter:blur(14px);display:flex;flex-direction:column;gap:10px;box-shadow:0 20px 50px rgba(0,0,0,0.55);">
                <div style="display:flex;justify-content:space-between;align-items:center;">
                  <span style="font-family:'JetBrains Mono',monospace;font-size:11px;letter-spacing:0.14em;color:#5eead4;font-weight:700;">SAVE SLOTS (LOCAL STORAGE)</span>
                  <button type="button" data-action="toggle-load" style="cursor:pointer;padding:3px 8px;border-radius:999px;border:1px solid rgba(148,163,184,0.35);background:transparent;color:#94a3b8;font-family:'JetBrains Mono',monospace;font-size:10px;">CLOSE</button>
                </div>
                ${slotCardsHtml}
              </div>`
            : ''
        }
      </div>

      <!-- Bottom Quick Controls Hint -->
      <div style="display:flex;justify-content:space-between;align-items:center;gap:14px;flex-wrap:wrap;font-family:'JetBrains Mono',monospace;font-size:10px;color:#94a3b8;letter-spacing:0.06em;">
        <div>${
          this.gamepadConnected
            ? 'GAMEPAD: <span style="color:#5eead4;">D-Pad / Stick</span> Navigate &middot; <span style="color:#5eead4;">A</span> Confirm &middot; <span style="color:#5eead4;">B</span> Back &middot; <span style="color:#5eead4;">LB / RB</span> Switch Tabs'
            : 'KB + MOUSE: <span style="color:#e0f7fa;">WASD</span> Move &middot; <span style="color:#e0f7fa;">Space / C</span> Vertical &middot; <span style="color:#e0f7fa;">LMB / RMB</span> Attack &middot; <span style="color:#e0f7fa;">Shift</span> Dodge &middot; <span style="color:#e0f7fa;">E</span> Parry'
        }</div>
        <div style="display:flex;align-items:center;gap:12px;">
          <span data-el="vista-pill" style="padding:3px 9px;border-radius:999px;border:1px solid rgba(94,234,212,0.38);background:rgba(4,18,29,0.72);color:#7dd3fc;font-size:9px;letter-spacing:0.1em;">${this._vistaLabel}</span>
          <span style="color:#5eead4;">Three.js &middot; Web Audio &middot; Kafka Telemetry</span>
        </div>
      </div>
    `;

    this.root.querySelector('[data-action="continue"]')?.addEventListener('click', () => {
      this.callbacks.onContinue?.(continueSlot?.slot || this._activeSlot);
    });
    this.root.querySelector('[data-action="new-game"]')?.addEventListener('click', () => {
      this.callbacks.onNewGame?.();
    });
    this.root.querySelector('[data-action="start-tutorial"]')?.addEventListener('click', () => {
      this.callbacks.onStartTutorial?.();
    });
    this.root.querySelectorAll('[data-action="toggle-load"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.loadDrawerOpen = !this.loadDrawerOpen;
        this._render();
      });
    });
    this.root.querySelectorAll('[data-action="load-slot"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const slot = Number(btn.dataset.slot);
        this.callbacks.onLoadSlot?.(slot);
      });
    });
    this.root.querySelectorAll('[data-action="delete-slot"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const slot = Number(btn.dataset.slot);
        this.callbacks.onDeleteSlot?.(slot);
      });
    });
    this.root.querySelector('[data-action="open-codex"]')?.addEventListener('click', () => {
      this.callbacks.onOpenCodex?.();
    });
    this.root.querySelector('[data-action="open-options"]')?.addEventListener('click', () => {
      this.callbacks.onOpenOptions?.();
    });
    this.root.querySelector('[data-action="watch-ai"]')?.addEventListener('click', () => {
      this.callbacks.onWatchAiDemo?.();
    });
    this.root.querySelector('[data-action="watch-trailer"]')?.addEventListener('click', () => {
      this.callbacks.onWatchTrailer?.();
    });
    this.root.querySelector('[data-action="toggle-music"]')?.addEventListener('click', () => {
      this.callbacks.onToggleMusic?.();
    });
    this.root.querySelector('[data-action="cycle-difficulty"]')?.addEventListener('click', () => {
      this.callbacks.onCycleDifficulty?.();
    });
    this.root.querySelector('[data-action="exit-portfolio"]')?.addEventListener('click', () => {
      this.callbacks.onExitToPortfolio?.();
    });
  }

  dispose() {
    this.root?.remove();
  }
}
