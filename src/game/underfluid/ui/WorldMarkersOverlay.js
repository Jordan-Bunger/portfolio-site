/**
 * WorldMarkersOverlay — Crisp Projected World-Space Faction Signifiers
 *
 * Gives instant visual clarity between Allies, Hostiles, and Bosses:
 *  - Helper Drones: subtle cool cyan/emerald ally chevron + callsign tag (`B1`, `S2`, `S3`)
 *  - Hostiles: warm crimson diamond chevron + compact HP bar when nearby or damaged
 *  - Bosses: blazing gold Sovereign Crown marker + name pill
 */

import * as THREE from 'three';

const _proj = new THREE.Vector3();

export class WorldMarkersOverlay {
  constructor() {
    this.enabled = true;
    this.visible = false;
    this._pool = new Map();
    this._buildDOM();
  }

  _buildDOM() {
    this.root = document.createElement('div');
    this.root.style.cssText = `
      position: fixed;
      inset: 0;
      pointer-events: none;
      z-index: 48;
      overflow: hidden;
      font-family: "JetBrains Mono", ui-monospace, monospace;
    `;
    this.root.hidden = true;
    document.body.appendChild(this.root);
  }

  setEnabled(enabled) {
    this.enabled = Boolean(enabled);
    if (!this.enabled) {
      this.root.hidden = true;
    }
  }

  show() {
    this.visible = true;
    this.root.hidden = !this.enabled;
  }

  hide() {
    this.visible = false;
    this.root.hidden = true;
  }

  _getOrCreateMarker(key, kind, accent) {
    let el = this._pool.get(key);
    if (el) return el;

    el = document.createElement('div');
    el.style.cssText = `
      position: absolute;
      left: 0;
      top: 0;
      transform: translate(-50%, -100%);
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 2px;
      will-change: transform;
    `;

    if (kind === 'ally') {
      el.innerHTML = `
        <span data-lbl style="font-size:8px;letter-spacing:0.1em;font-weight:700;color:${accent};text-shadow:0 1px 4px rgba(0,0,0,0.9);padding:1px 4px;border-radius:4px;background:rgba(3,16,28,0.68);border:1px solid ${accent}66;"></span>
        <span style="width:0;height:0;border-left:4px solid transparent;border-right:4px solid transparent;border-top:5px solid ${accent};filter:drop-shadow(0 0 4px ${accent});"></span>
      `;
    } else if (kind === 'boss') {
      el.innerHTML = `
        <span data-lbl style="font-size:9px;letter-spacing:0.14em;font-weight:700;color:#fde047;text-shadow:0 1px 6px rgba(0,0,0,0.95);padding:2px 6px;border-radius:999px;background:rgba(42,10,18,0.82);border:1px solid rgba(253,224,71,0.75);white-space:nowrap;">&#9813; BOSS</span>
        <div style="width:68px;height:4px;border-radius:999px;background:rgba(15,23,42,0.85);border:1px solid rgba(253,224,71,0.65);overflow:hidden;">
          <div data-hp style="height:100%;width:100%;background:linear-gradient(90deg,#f43f5e,#fbbf24);"></div>
        </div>
      `;
    } else {
      el.innerHTML = `
        <span data-stagger hidden style="font-size:8px;font-weight:700;color:#fde047;letter-spacing:0.1em;text-shadow:0 1px 4px #000;">STAGGERED</span>
        <div style="width:42px;height:4px;border-radius:999px;background:rgba(15,23,42,0.84);border:1px solid rgba(244,63,94,0.62);overflow:hidden;">
          <div data-hp style="height:100%;width:100%;background:linear-gradient(90deg,#f43f5e,#f97316);"></div>
        </div>
        <span style="width:7px;height:7px;transform:rotate(45deg);background:#f43f5e;border:1px solid #fde047;box-shadow:0 0 6px rgba(244,63,94,0.85);margin-top:1px;"></span>
      `;
    }

    this.root.appendChild(el);
    this._pool.set(key, el);
    return el;
  }

  update({ camera, playerPos, drones = [], targets = [], lockedTarget = null, viewportWidth = window.innerWidth, viewportHeight = window.innerHeight } = {}) {
    if (!this.enabled || !this.visible || !camera || !playerPos) {
      this.root.hidden = true;
      return;
    }
    this.root.hidden = false;

    const usedKeys = new Set();

    // 1. Helper Drone friendly markers
    const shortCallsigns = { bulwark: 'ALLY · B1', striker: 'ALLY · S2', siphon: 'ALLY · S3' };
    for (const d of drones) {
      const dist = d.position.distanceTo(playerPos);
      if (dist > 34) continue;
      _proj.copy(d.position);
      _proj.y += 1.05;
      _proj.project(camera);
      if (_proj.z < -1 || _proj.z > 1) continue;

      const x = (_proj.x * 0.5 + 0.5) * viewportWidth;
      const y = (-_proj.y * 0.5 + 0.5) * viewportHeight;
      if (x < -40 || x > viewportWidth + 40 || y < -40 || y > viewportHeight + 40) continue;

      const key = `ally-${d.id}`;
      usedKeys.add(key);
      const el = this._getOrCreateMarker(key, 'ally', d.downed ? '#fbbf24' : d.accent || '#5eead4');
      el.style.display = 'flex';
      el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
      el.style.opacity = d.downed ? '1' : '0.82';
      const lbl = el.querySelector('[data-lbl]');
      if (lbl) lbl.textContent = d.downed ? 'REPAIR [R]' : shortCallsigns[d.id] || 'ALLY';
    }

    // 2. Hostile & Boss world markers
    for (const t of targets) {
      if (!t || !t.alive || !t.position) continue;
      const dist = t.position.distanceTo(playerPos);
      const maxRange = t.isBoss ? 72 : 34;
      if (dist > maxRange) continue;

      // Show standard hostile markers when within 26m, damaged, locked, or actively telegraphing/aggroed
      const isEngaged =
        t.isBoss ||
        t === lockedTarget ||
        t.integrity < t.maxIntegrity ||
        dist < 25 ||
        t.state === 'TELEGRAPH' ||
        t.state === 'STAGGERED';
      if (!isEngaged) continue;

      _proj.copy(t.position);
      _proj.y += t.isBoss ? 4.9 : (t.hitRadius || 1.5) + 0.95;
      _proj.project(camera);
      if (_proj.z < -1 || _proj.z > 1) continue;

      const x = (_proj.x * 0.5 + 0.5) * viewportWidth;
      const y = (-_proj.y * 0.5 + 0.5) * viewportHeight;
      if (x < -60 || x > viewportWidth + 60 || y < -40 || y > viewportHeight + 40) continue;

      const key = `${t.isBoss ? 'boss' : 'hostile'}-${t.id}`;
      usedKeys.add(key);
      const el = this._getOrCreateMarker(key, t.isBoss ? 'boss' : 'hostile', '#f43f5e');
      el.style.display = 'flex';
      el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
      el.style.opacity = t === lockedTarget || t.isBoss ? '1' : '0.9';

      const hpPct = Math.max(0, Math.min(100, (t.integrity / Math.max(1, t.maxIntegrity)) * 100));
      const hpBar = el.querySelector('[data-hp]');
      if (hpBar) hpBar.style.width = `${hpPct.toFixed(1)}%`;

      if (t.isBoss) {
        const lbl = el.querySelector('[data-lbl]');
        if (lbl) lbl.innerHTML = `&#9813; ${t.id === 'boss-aether-khar' ? 'AETHER-KHAR' : 'VEX-KHAR'}`;
      } else {
        const stag = el.querySelector('[data-stagger]');
        if (stag) stag.hidden = t.state !== 'STAGGERED';
      }
    }

    // Hide unused markers
    for (const [key, el] of this._pool.entries()) {
      if (!usedKeys.has(key)) {
        el.style.display = 'none';
      }
    }
  }

  dispose() {
    this.root?.remove();
    this._pool.clear();
  }
}
