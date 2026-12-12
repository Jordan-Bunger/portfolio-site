/**
 * ObjectivesModal — Expedition Field Log & Optional Directives Tab (Unified Hub Member)
 *
 * Hybrid "Diegetic Souls + Optional Expedition Log" design:
 *  - Shows the 4-chapter Primary Expedition Thread with atmospheric spatial cues
 *  - Shows 6 Optional Field Directives & Mysteries with live progress + claimable rewards
 *  - Includes a one-click toggle for the opt-in 1-line top-left Active Objective HUD Pin
 *  - 100% Gamepad 2D spatial navigation compatible (GamepadUiNavigator)
 */

import { evaluateObjectives } from '../data/objectivesCatalog.js';

export class ObjectivesModal {
  constructor({ onClose, onSwitchHub, onClaimReward, onToggleHudPin } = {}) {
    this.callbacks = { onClose, onSwitchHub, onClaimReward, onToggleHudPin };
    this.isOpen = false;
    this._snapshot = null;
    this._statusMsg = null;
    this._buildDOM();
  }

  _buildDOM() {
    this.root = document.createElement('div');
    this.root.dataset.hudInteractive = 'true';
    this.root.style.cssText = `
      position: fixed;
      inset: 0;
      z-index: 66;
      display: none;
      align-items: center;
      justify-content: center;
      background: rgba(3, 10, 18, 0.8);
      backdrop-filter: blur(10px);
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
      width: min(940px, 95vw);
      max-height: 86vh;
      display: flex;
      flex-direction: column;
      border-radius: 14px;
      border: 1px solid rgba(250, 204, 21, 0.38);
      background: linear-gradient(160deg, rgba(8, 20, 34, 0.97), rgba(10, 14, 28, 0.97));
      box-shadow: 0 24px 70px rgba(0, 0, 0, 0.72);
      overflow: hidden;
    `;
    this.root.appendChild(this.card);
    document.body.appendChild(this.root);
  }

  open(snapshot) {
    this._snapshot = snapshot;
    this._statusMsg = null;
    this.isOpen = true;
    this.root.style.display = 'flex';
    this._render();
  }

  update(snapshot) {
    this._snapshot = snapshot;
    if (this.isOpen) this._render();
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.root.style.display = 'none';
    this.callbacks.onClose?.();
  }

  _render() {
    const snap = this._snapshot || {};
    const isPad = snap.activeDevice === 'gamepad';
    const nexusUnlocked = Boolean(snap.state?.nexusUnlocked);
    const showHudPin = Boolean(snap.showObjectivePin);
    const evalData = evaluateObjectives(snap.state || {}, {
      codexMastered: snap.codexStats?.mastered || 0,
      xenoglossRank: snap.xenoglossRank || 0,
    });
    const lootStats = snap.state?.lootStats || {
      totalRolls: 0,
      rareDrops: 0,
      pityTriggers: 0,
      worldPickups: 0,
    };

    this.card.innerHTML = `
      <!-- Expedition Hub Top Switcher -->
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 18px;border-bottom:1px solid rgba(250,204,21,0.24);background:rgba(2,10,18,0.94);flex-wrap:wrap;">
        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
          <span style="font-size:9px;letter-spacing:0.14em;color:#64748b;margin-right:4px;">EXPEDITION HUB</span>
          <button type="button" data-hub-switch="map" style="cursor:pointer;padding:4px 10px;border-radius:999px;border:1px solid rgba(192,132,252,0.35);background:rgba(15,23,42,0.65);color:#cbd5e1;font-family:inherit;font-size:9px;font-weight:700;">&#9678; 3D MAP</button>
          <button type="button" data-hub-switch="objectives" data-active="true" style="cursor:pointer;padding:4px 10px;border-radius:999px;border:1px solid rgba(250,204,21,0.88);background:rgba(113,63,18,0.42);color:#fef08a;font-family:inherit;font-size:9px;font-weight:700;">&#10022; OBJECTIVES</button>
          <button type="button" data-hub-switch="codex" style="cursor:pointer;padding:4px 10px;border-radius:999px;border:1px solid rgba(56,189,248,0.35);background:rgba(15,23,42,0.65);color:#cbd5e1;font-family:inherit;font-size:9px;font-weight:700;">&#9672; CODEX</button>
          <button type="button" data-hub-switch="loadout" style="cursor:pointer;padding:4px 10px;border-radius:999px;border:1px solid rgba(52,211,153,0.35);background:rgba(15,23,42,0.65);color:#cbd5e1;font-family:inherit;font-size:9px;font-weight:700;">&#11041; LOADOUT</button>
          ${
            nexusUnlocked
              ? `<button type="button" data-hub-switch="nexus" style="cursor:pointer;padding:4px 10px;border-radius:999px;border:1px solid rgba(94,234,212,0.52);background:rgba(6,78,59,0.55);color:#a7f3d0;font-family:inherit;font-size:9px;font-weight:700;">&#10022; ENTER NEXUS</button>`
              : ''
          }
        </div>
        <span style="font-size:9px;color:#64748b;">${isPad ? 'D-Pad Navigate · A Claim/Toggle · B Close' : 'Click Claim / Toggle · L / Esc Close'}</span>
      </div>

      <!-- Header -->
      <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;padding:12px 18px;border-bottom:1px solid rgba(250,204,21,0.22);background:rgba(4,12,24,0.88);">
        <div>
          <div style="font-size:10px;letter-spacing:0.18em;color:#fde047;">EXPEDITION FIELD LOG // PRIMARY THREAD &amp; MYSTERIES</div>
          <div style="font-size:12px;color:#f0fdfa;margin-top:2px;">
            <strong>${evalData.completedCount}/${evalData.totalCount} DIRECTIVES COMPLETE</strong>
            <span style="color:#5eead4;"> &middot; ${lootStats.worldPickups}/4 WORLD RELICS &middot; ${lootStats.rareDrops} RARE+ DROPS</span>
          </div>
        </div>
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
          <button type="button" data-action="toggle-hud-pin" data-focus-id="obj:hud-pin" style="cursor:pointer;padding:6px 12px;border-radius:8px;border:1px solid ${
            showHudPin ? 'rgba(250,204,21,0.85)' : 'rgba(148,163,184,0.38)'
          };background:${showHudPin ? 'rgba(113,63,18,0.4)' : 'rgba(15,23,42,0.75)'};color:${
            showHudPin ? '#fef08a' : '#cbd5e1'
          };font-family:inherit;font-size:10px;font-weight:700;">
            HUD OBJECTIVE PIN: ${showHudPin ? 'ON' : 'OFF'}
          </button>
          <button type="button" data-action="close" style="cursor:pointer;padding:6px 14px;border-radius:8px;border:1px solid rgba(94,234,212,0.72);background:rgba(13,148,136,0.3);color:#f0fdfa;font-family:inherit;font-size:10px;font-weight:700;">
            ${isPad ? 'CLOSE [B]' : 'CLOSE [L / ESC]'}
          </button>
        </div>
      </div>

      <!-- Scrollable Body -->
      <div style="padding:15px 18px;overflow-y:auto;flex:1;display:flex;flex-direction:column;gap:16px;">
        ${
          this._statusMsg
            ? `<div style="padding:8px 12px;border-radius:8px;border:1px solid ${this._statusMsg.accent}99;background:rgba(15,23,42,0.88);color:${this._statusMsg.accent};font-size:11px;font-weight:600;">&#9670; ${this._statusMsg.text}</div>`
            : ''
        }

        <!-- Primary Expedition Thread -->
        <div>
          <div style="font-size:10px;letter-spacing:0.15em;color:#5eead4;font-weight:700;margin-bottom:8px;">PRIMARY EXPEDITION THREAD</div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(205px,1fr));gap:9px;">
            ${evalData.primary
              .map((p) => {
                const border =
                  p.status === 'done'
                    ? 'rgba(52,211,153,0.6)'
                    : p.status === 'active'
                    ? 'rgba(250,204,21,0.78)'
                    : 'rgba(148,163,184,0.22)';
                const bg =
                  p.status === 'done'
                    ? 'rgba(6,78,59,0.26)'
                    : p.status === 'active'
                    ? 'rgba(69,26,3,0.34)'
                    : 'rgba(15,23,42,0.5)';
                const badge =
                  p.status === 'done'
                    ? '<span style="color:#34d399;">✓ COMPLETE</span>'
                    : p.status === 'active'
                    ? '<span style="color:#fde047;">◉ ACTIVE</span>'
                    : '<span style="color:#64748b;">○ UNCHARTED</span>';
                return `
                  <div style="padding:11px;border-radius:10px;border:1px solid ${border};background:${bg};display:flex;flex-direction:column;gap:5px;">
                    <div style="display:flex;justify-content:space-between;font-size:9px;letter-spacing:0.1em;">
                      <span style="color:#94a3b8;">${p.chapter}</span>
                      ${badge}
                    </div>
                    <div style="font-size:12px;font-weight:700;color:${p.status === 'locked' ? '#94a3b8' : '#f8fafc'};">${p.title}</div>
                    <div style="font-size:10px;color:#cbd5e1;line-height:1.4;">${p.status === 'locked' ? p.lore : p.hint}</div>
                  </div>
                `;
              })
              .join('')}
          </div>
        </div>

        <!-- Optional Field Directives & Mysteries -->
        <div>
          <div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:8px;flex-wrap:wrap;gap:6px;">
            <span style="font-size:10px;letter-spacing:0.15em;color:#c084fc;font-weight:700;">OPTIONAL FIELD DIRECTIVES &amp; MYSTERIES</span>
            <span style="font-size:9px;color:#94a3b8;">Complete &amp; claim bonus Shards + Socket Cores · Pity Counter: ${snap.state?.lootPityCount || 0}/4</span>
          </div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(275px,1fr));gap:10px;">
            ${evalData.optional
              .map((o) => {
                const pct = Math.round((o.current / Math.max(1, o.target)) * 100);
                const border = o.claimable
                  ? '#fde047'
                  : o.claimed
                  ? 'rgba(52,211,153,0.52)'
                  : 'rgba(148,163,184,0.24)';
                return `
                  <div style="padding:11px;border-radius:10px;border:1px solid ${border};background:${
                    o.claimable ? 'rgba(69,26,3,0.34)' : 'rgba(15,23,42,0.58)'
                  };display:flex;flex-direction:column;gap:6px;">
                    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
                      <span style="font-size:11px;font-weight:700;color:#f8fafc;">${o.title}</span>
                      <span style="font-size:10px;font-weight:700;color:${o.done ? '#34d399' : '#fde047'};">${o.current}/${o.target}</span>
                    </div>
                    <div style="height:5px;border-radius:999px;background:rgba(15,23,42,0.85);overflow:hidden;">
                      <div style="height:100%;width:${pct}%;background:${o.done ? '#34d399' : '#c084fc'};"></div>
                    </div>
                    <div style="font-size:10px;color:#94a3b8;line-height:1.4;">${o.clue}</div>
                    <div style="font-size:9px;color:#fde047;">REWARD: ${o.rewardLabel}</div>
                    <button type="button" data-focus-id="obj:${o.id}" data-claim-objective="${o.id}" data-claimable="${
                      o.claimable ? 'true' : 'false'
                    }" data-claimed="${o.claimed ? 'true' : 'false'}" data-progress-msg="${
                      o.claimed
                        ? `${o.title} reward already claimed.`
                        : `In progress (${o.current}/${o.target}) — ${o.clue}`
                    }" style="margin-top:auto;width:100%;cursor:pointer;padding:6px;border-radius:7px;border:1px solid ${
                      o.claimable
                        ? '#fde047'
                        : o.claimed
                        ? 'rgba(52,211,153,0.45)'
                        : 'rgba(148,163,184,0.32)'
                    };background:${
                      o.claimable
                        ? 'rgba(217,119,6,0.36)'
                        : o.claimed
                        ? 'rgba(6,78,59,0.28)'
                        : 'rgba(15,23,42,0.72)'
                    };color:${
                      o.claimable ? '#fef08a' : o.claimed ? '#6ee7b7' : '#94a3b8'
                    };font-family:inherit;font-size:10px;font-weight:700;">
                      ${
                        o.claimable
                          ? `✦ CLAIM REWARD${isPad ? ' [A]' : ''}`
                          : o.claimed
                          ? '✓ REWARD CLAIMED'
                          : `IN PROGRESS (${o.current}/${o.target})`
                      }
                    </button>
                  </div>
                `;
              })
              .join('')}
          </div>
        </div>
      </div>
    `;

    this.card.querySelector('[data-action="close"]')?.addEventListener('click', () => this.close());
    this.card.querySelectorAll('[data-hub-switch]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const dest = btn.dataset.hubSwitch;
        if (dest !== 'objectives') this.callbacks.onSwitchHub?.(dest);
      });
    });
    this.card.querySelector('[data-action="toggle-hud-pin"]')?.addEventListener('click', () => {
      const next = !Boolean(this._snapshot?.showObjectivePin);
      this._statusMsg = {
        text: next
          ? 'HUD Objective Pin enabled — subtle 1-line active directive will display under vitals.'
          : 'HUD Objective Pin disabled — pure diegetic Souls HUD restored.',
        accent: '#5eead4',
      };
      this.callbacks.onToggleHudPin?.(next);
    });
    this.card.querySelectorAll('[data-claim-objective]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (btn.dataset.claimable === 'true') {
          this._statusMsg = { text: 'Directive reward claimed! Shards & Cores added.', accent: '#34d399' };
          this.callbacks.onClaimReward?.(btn.dataset.claimObjective);
        } else {
          this._statusMsg = { text: btn.dataset.progressMsg || 'Directive not yet complete.', accent: '#fbbf24' };
          this._render();
        }
      });
    });
  }

  dispose() {
    this.root?.remove();
  }
}
