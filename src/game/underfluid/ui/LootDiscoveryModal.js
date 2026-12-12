/**
 * LootDiscoveryModal — Unmistakable Rarity-Framed Loot Acquisition Spotlight
 *
 * Triggers whenever the human player discovers a meaningful upgrade (Gear Item,
 * Socket Core, World Relic Pickup, or Boss/Miniboss Milestone Drop):
 *   - Displays rarity badge, item stats, sockets, and bonus catalysts/essence/shards
 *   - Offers direct 1-click / [A] jump into Loadout highlighted on that exact item/core
 *   - Offers instant [B] / Resume Playing with zero input leak
 *   - Queues multiple discoveries cleanly so nothing is ever lost
 */

import { GEAR_CATALOG_MAP, RARITY_META, SOCKET_CORE_MAP } from '../systems/RpgEvolutionSystem.js';

export class LootDiscoveryModal {
  constructor({ onResume, onOpenInLoadout } = {}) {
    this.callbacks = { onResume, onOpenInLoadout };
    this.isOpen = false;
    this._queue = [];
    this._current = null;
    this._activeDevice = 'kbm';
    this._openedAtMs = 0;
    this._buildDOM();
  }

  _buildDOM() {
    this.root = document.createElement('div');
    this.root.dataset.hudInteractive = 'true';
    this.root.style.cssText = `
      position: fixed;
      inset: 0;
      z-index: 76;
      display: none;
      align-items: center;
      justify-content: center;
      background: rgba(2, 8, 18, 0.72);
      backdrop-filter: blur(8px);
      font-family: "JetBrains Mono", ui-monospace, monospace;
      color: #f0fdfa;
      padding: 18px;
      pointer-events: auto;
    `;

    this.root.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.root.addEventListener('click', (e) => {
      if (e.target === this.root) this.resume();
      e.stopPropagation();
    });
    this.root.addEventListener('wheel', (e) => e.stopPropagation(), { passive: true });

    this.card = document.createElement('div');
    this.card.style.cssText = `
      width: min(500px, 92vw);
      border-radius: 16px;
      background: linear-gradient(160deg, rgba(6, 18, 34, 0.98), rgba(10, 12, 28, 0.98));
      overflow: hidden;
      display: flex;
      flex-direction: column;
    `;
    this.root.appendChild(this.card);
    document.body.appendChild(this.root);
  }

  enqueue(discovery, activeDevice = 'kbm') {
    if (!discovery) return;
    this._activeDevice = activeDevice;
    if (this.isOpen) {
      this._queue.push(discovery);
      this._render();
      return;
    }
    this._current = discovery;
    this._openedAtMs = performance.now();
    this.isOpen = true;
    this.root.style.display = 'flex';
    this._render();
  }

  canAcceptDismiss() {
    return performance.now() - this._openedAtMs > 380;
  }

  resume({ force = false } = {}) {
    if (!this.isOpen) return;
    if (!force && !this.canAcceptDismiss()) return;
    if (this._queue.length > 0) {
      this._current = this._queue.shift();
      this._openedAtMs = performance.now();
      this._render();
      return;
    }
    this.isOpen = false;
    this._current = null;
    this.root.style.display = 'none';
    this.callbacks.onResume?.();
  }

  openInLoadout({ force = false } = {}) {
    if (!force && !this.canAcceptDismiss()) return;
    const cur = this._current;
    this._queue = [];
    this.isOpen = false;
    this._current = null;
    this.root.style.display = 'none';
    if (!cur) {
      this.callbacks.onResume?.();
      return;
    }
    const targetTab = cur.item || cur.socketCoreId ? 'gear' : cur.catalystKey ? 'craft' : 'evolution';
    this.callbacks.onOpenInLoadout?.({
      tab: targetTab,
      highlightUid: cur.item?.uid || null,
      highlightCoreId: cur.socketCoreId || null,
    });
  }

  _render() {
    const d = this._current;
    if (!d) return;
    const isPad = this._activeDevice === 'gamepad';
    const rar = RARITY_META[d.rarity] || RARITY_META.rare;
    const accent = d.rarityColor || rar.color || '#38bdf8';
    const tpl = d.item ? GEAR_CATALOG_MAP[d.item.catalogId] : null;
    const core = d.socketCoreId ? SOCKET_CORE_MAP[d.socketCoreId] : null;
    const catalystName = d.catalystKey ? d.catalystKey.replace('_', ' ').toUpperCase() : null;

    const bonusChips = [];
    if (catalystName && d.catalystAmt > 0) {
      bonusChips.push(`+${d.catalystAmt} ${catalystName}`);
    }
    if (d.essenceKey && d.essenceAmt > 0) {
      bonusChips.push(`+${d.essenceAmt} ${d.essenceKey.toUpperCase()} ESSENCE`);
    }
    if (d.shards > 0) {
      bonusChips.push(`+${d.shards} RESONANCE SHARDS`);
    }

    const loadoutLabel = d.item
      ? `INSPECT & EQUIP IN LOADOUT${isPad ? ' [A]' : ''}`
      : core
      ? `SOCKET CORE IN LOADOUT${isPad ? ' [A]' : ''}`
      : catalystName
      ? `CRAFT & UPGRADE IN LOADOUT${isPad ? ' [A]' : ''}`
      : `OPEN LOADOUT FORGE${isPad ? ' [A]' : ''}`;

    this.card.style.border = `1.5px solid ${accent}cc`;
    this.card.style.boxShadow = `0 24px 64px rgba(0, 0, 0, 0.78), 0 0 38px ${accent}38`;

    this.card.innerHTML = `
      <div style="padding:14px 20px;border-bottom:1px solid ${accent}44;background:radial-gradient(circle at 50% 0%, ${accent}2a, rgba(4,12,24,0.92));display:flex;justify-content:space-between;align-items:center;gap:10px;">
        <div style="display:flex;align-items:center;gap:8px;">
          <span style="padding:2px 9px;border-radius:999px;background:${accent}2e;border:1px solid ${accent};color:${accent};font-size:9px;font-weight:800;letter-spacing:0.14em;text-transform:uppercase;">${rar.label}</span>
          <span style="font-size:10px;letter-spacing:0.16em;color:#e2e8f0;font-weight:700;">${d.sourceLabel || 'RELIC DISCOVERY'}</span>
        </div>
        ${
          this._queue.length > 0
            ? `<span style="font-size:9px;color:#fde047;font-weight:700;">+${this._queue.length} MORE</span>`
            : ''
        }
      </div>

      <div style="padding:18px 20px;display:flex;flex-direction:column;gap:12px;">
        <div>
          <div style="font-size:18px;font-weight:800;color:#ffffff;letter-spacing:0.04em;text-shadow:0 0 18px ${accent}66;">
            ${d.item ? d.item.name : core ? core.name : d.title || 'RESONANCE DISCOVERY'}
          </div>
          <div style="font-size:10px;letter-spacing:0.12em;color:${accent};margin-top:3px;text-transform:uppercase;">
            ${
              d.item
                ? `${d.item.slot} GEAR · ${d.item.maxSockets || 0} SOCKET SLOT${(d.item.maxSockets || 0) === 1 ? '' : 'S'}`
                : core
                ? `SOCKETABLE BIOME CORE · ${core.biome.toUpperCase()}`
                : catalystName
                ? `RARE FORGE CATALYST · CRAFT RELIC GEAR & UPGRADE DRONES`
                : 'EXPEDITION ACQUISITION'
            }
          </div>
        </div>

        ${
          tpl
            ? `<div style="padding:10px 12px;border-radius:10px;border:1px solid ${accent}55;background:rgba(15,23,42,0.72);font-size:11px;color:#e0f2fe;line-height:1.45;">
                <strong style="color:${accent};">STATS:</strong> ${tpl.summary}
              </div>`
            : ''
        }

        ${
          core
            ? `<div style="padding:10px 12px;border-radius:10px;border:1px solid ${core.accent}55;background:rgba(15,23,42,0.72);font-size:11px;color:#e0f2fe;line-height:1.45;">
                <strong style="color:${core.accent};">SOCKET CORE (${core.name}):</strong> ${core.summary}
              </div>`
            : ''
        }

        ${
          bonusChips.length > 0
            ? `<div style="display:flex;flex-wrap:wrap;gap:6px;">
                ${bonusChips
                  .map(
                    (c) =>
                      `<span style="padding:4px 9px;border-radius:999px;border:1px solid rgba(250,204,21,0.45);background:rgba(69,26,3,0.35);color:#fef08a;font-size:10px;font-weight:700;">&#10022; ${c}</span>`
                  )
                  .join('')}
              </div>`
            : ''
        }

        <div style="display:flex;gap:10px;margin-top:4px;flex-wrap:wrap;">
          <button type="button" data-action="loot-open-loadout" data-focus-id="loot:open-loadout" data-autofocus="true" style="flex:1.25;min-width:190px;cursor:pointer;padding:10px 14px;border-radius:10px;border:1.5px solid ${accent};background:linear-gradient(135deg, ${accent}38, rgba(15,23,42,0.9));color:#ffffff;font-family:inherit;font-size:11px;font-weight:800;letter-spacing:0.08em;box-shadow:0 0 20px ${accent}33;">
            &#11041; ${loadoutLabel}
          </button>
          <button type="button" data-action="loot-resume" data-focus-id="loot:resume" style="flex:0.85;min-width:130px;cursor:pointer;padding:10px 14px;border-radius:10px;border:1px solid rgba(148,163,184,0.45);background:rgba(15,23,42,0.78);color:#cbd5e1;font-family:inherit;font-size:11px;font-weight:700;letter-spacing:0.08em;">
            RESUME${isPad ? ' [B]' : ' [ESC]'}
          </button>
        </div>
      </div>
    `;

    this.card.querySelector('[data-action="loot-open-loadout"]')?.addEventListener('click', () => {
      this.openInLoadout();
    });
    this.card.querySelector('[data-action="loot-resume"]')?.addEventListener('click', () => {
      this.resume();
    });
  }

  dispose() {
    this.root?.remove();
  }
}
