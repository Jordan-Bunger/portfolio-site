/**
 * CreditsOverlay — Celebratory Post-Victory Credits & Endless Depth (NG+) Choice Screen
 *
 * Plays after defeating KHOR-VEXIS (Level 2 Final Boss) over a live scenic underwater backdrop
 * with upbeat celebratory D-Lydian Underfluid music.
 *
 * Features:
 *  - Smooth scrolling vertical-slice credits + live Expedition Run Summary
 *  - Instant Skip Credits ([SPACE] / [A] / button) straight to End-Card Choices
 *  - Full Gamepad & KB+M support via GamepadUiNavigator:
 *      1. BEGIN ENDLESS DEPTH (NG+ · Next Depth Tier, scaled challenge, keep build!)
 *      2. RETURN TO TITLE SCREEN
 *      3. CONTINUE EXPLORING CURRENT DEPTH
 */

function formatPlaytime(sec = 0) {
  const s = Math.max(0, Math.floor(sec));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${mins}m ${String(rem).padStart(2, '0')}s`;
}

export class CreditsOverlay {
  constructor({ onNewGamePlus, onReturnTitle, onKeepExploring } = {}) {
    this.callbacks = { onNewGamePlus, onReturnTitle, onKeepExploring };
    this.isOpen = false;
    this.phase = 'scrolling'; // 'scrolling' | 'choices'
    this._scrollTimer = null;
    this._summary = null;
    this._buildDOM();
  }

  _buildDOM() {
    this.root = document.createElement('div');
    this.root.dataset.hudInteractive = 'true';
    this.root.style.cssText = `
      position: fixed;
      inset: 0;
      z-index: 88;
      display: none;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      background: radial-gradient(circle at 50% 35%, rgba(6, 32, 48, 0.72), rgba(2, 8, 18, 0.92));
      backdrop-filter: blur(8px);
      font-family: "JetBrains Mono", ui-monospace, monospace;
      color: #f0fdfa;
      overflow: hidden;
      pointer-events: auto;
    `;

    const style = document.createElement('style');
    style.textContent = `
      @keyframes ufCreditsRoll {
        0% { transform: translateY(58vh); opacity: 0.95; }
        92% { opacity: 1; }
        100% { transform: translateY(-108%); opacity: 0.9; }
      }
    `;
    this.root.appendChild(style);

    this.card = document.createElement('div');
    this.card.style.cssText = `
      width: min(720px, 92vw);
      height: 100%;
      position: relative;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
    `;
    this.root.appendChild(this.card);

    this.root.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.root.addEventListener('click', (e) => e.stopPropagation());
    document.body.appendChild(this.root);
  }

  open(summary = {}) {
    this._summary = summary;
    this.isOpen = true;
    this.phase = 'scrolling';
    this.root.style.display = 'flex';
    this._render();

    if (this._scrollTimer) clearTimeout(this._scrollTimer);
    this._scrollTimer = setTimeout(() => {
      if (this.isOpen && this.phase === 'scrolling') {
        this.skipToChoices();
      }
    }, 24000);
  }

  skipToChoices() {
    if (!this.isOpen || this.phase === 'choices') return;
    if (this._scrollTimer) {
      clearTimeout(this._scrollTimer);
      this._scrollTimer = null;
    }
    this.phase = 'choices';
    this._render();
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    if (this._scrollTimer) {
      clearTimeout(this._scrollTimer);
      this._scrollTimer = null;
    }
    this.root.style.display = 'none';
  }

  _render() {
    const s = this._summary || {};
    const curDepth = s.currentDepth || 1;
    const nextDepth = curDepth + 1;
    const isPad = s.activeDevice === 'gamepad';

    if (this.phase === 'scrolling') {
      this.card.innerHTML = `
        <div style="position:absolute;inset:0;overflow:hidden;display:flex;justify-content:center;mask-image:linear-gradient(180deg,transparent 0%,#000 14%,#000 84%,transparent 100%);">
          <div style="width:min(620px,88vw);text-align:center;display:flex;flex-direction:column;gap:28px;animation:ufCreditsRoll 24s linear forwards;padding-bottom:120px;">
            <div>
              <div style="font-size:11px;letter-spacing:0.26em;color:#5eead4;margin-bottom:8px;">ARBITER VANQUISHED &middot; VERTICAL SLICE COMPLETE</div>
              <div style="font-family:'Space Grotesk',sans-serif;font-size:clamp(32px,5.6vw,58px);font-weight:700;letter-spacing:0.18em;background:linear-gradient(120deg,#f0fdfa,#5eead4,#fde047);-webkit-background-clip:text;-webkit-text-fill-color:transparent;">
                SILICATE // UNDERFLUID
              </div>
              <div style="font-size:12px;color:#fde68a;letter-spacing:0.16em;margin-top:8px;">DEPTH ${curDepth} CONQUERED</div>
            </div>

            <div style="padding:14px 18px;border-radius:12px;border:1px solid rgba(94,234,212,0.42);background:rgba(4,20,34,0.82);display:grid;grid-template-columns:repeat(3,1fr);gap:12px;font-size:11px;">
              <div><div style="font-size:9px;color:#94a3b8;">PLAYTIME</div><strong style="color:#5eead4;">${formatPlaytime(s.playtimeSec)}</strong></div>
              <div><div style="font-size:9px;color:#94a3b8;">RESONANCE SHARDS</div><strong style="color:#fde047;">&#10022; ${(s.shards || 0).toLocaleString()}</strong></div>
              <div><div style="font-size:9px;color:#94a3b8;">CODEX</div><strong style="color:#38bdf8;">${s.codexDiscovered || 0}/${s.codexTotal || 13}</strong></div>
              <div><div style="font-size:9px;color:#94a3b8;">HOSTILES FRACTURED</div><strong style="color:#fb7185;">${s.kills || 0}</strong></div>
              <div><div style="font-size:9px;color:#94a3b8;">PERFECT PARRIES</div><strong style="color:#a7f3d0;">${s.parries || 0}</strong></div>
              <div><div style="font-size:9px;color:#94a3b8;">BOSS CORES</div><strong style="color:#f472b6;">&#10070; ${s.bossCores || 0}</strong></div>
            </div>

            <div>
              <div style="font-size:10px;letter-spacing:0.22em;color:#38bdf8;margin-bottom:6px;">DESIGN, ENGINEERING &amp; GAME SYSTEMS</div>
              <div style="font-size:18px;font-weight:700;color:#ffffff;">JORDAN BUNGER</div>
              <div style="font-size:11px;color:#94a3b8;margin-top:4px;">6-DOF Underfluid Physics &middot; Procedural GLSL Shaders &middot; Custom Three.js Rigs</div>
            </div>

            <div>
              <div style="font-size:10px;letter-spacing:0.22em;color:#34d399;margin-bottom:6px;">AUTONOMOUS GAME AI &amp; TELEMETRY ARCHITECTURE</div>
              <div style="font-size:15px;font-weight:700;color:#f0fdfa;">Human-Input Contract CombatBot &amp; 8-Split TAS</div>
              <div style="font-size:11px;color:#94a3b8;margin-top:4px;">Zero-PII FastAPI &rarr; Confluent Kafka &rarr; BigQuery Gameplay Pipeline</div>
            </div>

            <div>
              <div style="font-size:10px;letter-spacing:0.22em;color:#c084fc;margin-bottom:6px;">PROCEDURAL AUDIO &amp; XENOLINGUISTICS</div>
              <div style="font-size:15px;font-weight:700;color:#f0fdfa;">100% Web Audio API Adaptive Score &amp; Convolver Acoustics</div>
              <div style="font-size:11px;color:#94a3b8;margin-top:4px;">8 Synthetic Silicon Conlangs &middot; 4-Stage Progressive XENOGLOSS Decoding</div>
            </div>

            <div>
              <div style="font-size:10px;letter-spacing:0.22em;color:#fde047;margin-bottom:6px;">THANK YOU FOR PLAYING</div>
              <div style="font-size:13px;color:#cbd5e1;line-height:1.6;">
                The Silicate Lattice hums in resonance.<br/>
                Deeper currents await in Endless Depth (NG+) and future Act III horizons.
              </div>
            </div>
          </div>
        </div>

        <button type="button" data-action="skip-credits" style="position:fixed;bottom:28px;right:28px;cursor:pointer;padding:8px 16px;border-radius:999px;border:1px solid rgba(94,234,212,0.72);background:rgba(4,20,34,0.9);color:#f0fdfa;font-family:inherit;font-size:11px;font-weight:700;letter-spacing:0.12em;box-shadow:0 8px 24px rgba(0,0,0,0.45);">
          SKIP CREDITS ${isPad ? '[A / B]' : '[SPACE / ESC]'} &rarr;
        </button>
      `;

      this.card.querySelector('[data-action="skip-credits"]')?.addEventListener('click', () => {
        this.skipToChoices();
      });
      return;
    }

    // End-Card Choices (NG+ Endless Depth vs. Title Screen vs. Keep Exploring)
    this.card.innerHTML = `
      <div style="width:min(540px,92vw);padding:26px 28px;border-radius:16px;border:1px solid rgba(94,234,212,0.58);background:linear-gradient(155deg,rgba(4,20,36,0.96),rgba(10,16,34,0.96));box-shadow:0 28px 80px rgba(0,0,0,0.68);display:flex;flex-direction:column;gap:16px;text-align:center;">
        <div>
          <div style="font-size:10px;letter-spacing:0.22em;color:#5eead4;">EXPEDITION COMPLETE &middot; DEPTH ${curDepth}</div>
          <div style="font-family:'Space Grotesk',sans-serif;font-size:28px;font-weight:700;letter-spacing:0.14em;color:#ffffff;margin-top:4px;">THE LATTICE RESONATES</div>
          <div style="font-size:11px;color:#cbd5e1;margin-top:6px;">
            Keep all Skill Lattice nodes, Relic Gear, Helper Drones &amp; Shards into Endless Depth ${nextDepth} (scaled enemy HP, damage &amp; shard multipliers), or return to the Title Screen.
          </div>
        </div>

        <div style="display:flex;justify-content:center;gap:14px;flex-wrap:wrap;padding:10px 12px;border-radius:10px;border:1px solid rgba(148,163,184,0.22);background:rgba(15,23,42,0.6);font-size:10px;">
          <span>TIME <strong style="color:#5eead4;">${formatPlaytime(s.playtimeSec)}</strong></span>
          <span>SHARDS <strong style="color:#fde047;">&#10022; ${(s.shards || 0).toLocaleString()}</strong></span>
          <span>PARRIES <strong style="color:#a7f3d0;">${s.parries || 0}</strong></span>
          <span>FRACTURED <strong style="color:#fb7185;">${s.kills || 0}</strong></span>
        </div>

        <div style="display:flex;flex-direction:column;gap:9px;">
          <button type="button" data-action="ng-plus" style="cursor:pointer;padding:13px 18px;border-radius:10px;border:1px solid rgba(250,204,21,0.85);background:linear-gradient(135deg,rgba(161,98,7,0.48),rgba(13,148,136,0.48));color:#ffffff;font-family:inherit;font-size:12px;font-weight:700;letter-spacing:0.1em;box-shadow:0 10px 28px rgba(250,204,21,0.18);">
            &#10022; PLAY ENDLESS DEPTH ${nextDepth} (NG+)
          </button>
          <button type="button" data-action="return-title" style="cursor:pointer;padding:11px 18px;border-radius:10px;border:1px solid rgba(56,189,248,0.62);background:rgba(8,36,56,0.72);color:#e0f2fe;font-family:inherit;font-size:11px;font-weight:700;letter-spacing:0.1em;">
            &larr; RETURN TO TITLE SCREEN
          </button>
          <button type="button" data-action="keep-exploring" style="cursor:pointer;padding:9px 16px;border-radius:10px;border:1px solid rgba(148,163,184,0.38);background:rgba(15,23,42,0.62);color:#cbd5e1;font-family:inherit;font-size:10px;letter-spacing:0.08em;">
            &#9672; KEEP EXPLORING AT DEPTH ${curDepth}
          </button>
        </div>

        <div style="font-size:9px;color:#94a3b8;">${
          isPad ? 'D-Pad / Stick Navigate · A Confirm · B Explore' : 'Click an option or press Esc to keep exploring'
        }</div>
      </div>
    `;

    this.card.querySelector('[data-action="ng-plus"]')?.addEventListener('click', () => {
      this.close();
      this.callbacks.onNewGamePlus?.(nextDepth);
    });
    this.card.querySelector('[data-action="return-title"]')?.addEventListener('click', () => {
      this.close();
      this.callbacks.onReturnTitle?.();
    });
    this.card.querySelector('[data-action="keep-exploring"]')?.addEventListener('click', () => {
      this.close();
      this.callbacks.onKeepExploring?.();
    });
  }

  dispose() {
    this.close();
    this.root?.remove();
  }
}
