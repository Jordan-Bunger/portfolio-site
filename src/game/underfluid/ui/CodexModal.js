/**
 * CodexModal — Progressive Field Codex (Encyclopedia) with Live 3D Specimen Turntable
 *
 * Categories: All · Chassis (1) · Drones (3) · Hostiles (9) · Bosses (2)
 * Unlock stages:
 *   0 = UNKNOWN     (Classified wireframe silhouette)
 *   1 = ENCOUNTERED (Name, Habitat, Lore & Combat Weakness)
 *   2 = MASTERED    (Full Stats, Drops & Illuminated 3D Model Inspection)
 *
 * Includes a non-destructive "Preview All" toggle for quick recruiter inspection.
 */

import * as THREE from 'three';
import {
  CODEX_CATEGORIES,
  CODEX_ENTRIES,
  CODEX_ENTRY_MAP,
  CODEX_STAGES,
  computeCodexStats,
} from '../data/codexCatalog.js';

function buildSpecimenMesh(entry, locked = false) {
  const group = new THREE.Group();
  const baseColor = locked ? 0x1e293b : entry.coreHex || 0x162232;
  const emissiveColor = locked ? 0x38bdf8 : entry.colorHex || 0x5eead4;

  const bodyMat = locked
    ? new THREE.MeshBasicMaterial({
        color: 0x334155,
        wireframe: true,
        transparent: true,
        opacity: 0.55,
      })
    : new THREE.MeshStandardMaterial({
        color: baseColor,
        emissive: emissiveColor,
        emissiveIntensity: 0.62,
        roughness: 0.3,
        metalness: 0.55,
        flatShading: true,
      });

  const glowMat = new THREE.MeshBasicMaterial({
    color: locked ? 0x475569 : emissiveColor,
    transparent: true,
    opacity: locked ? 0.35 : 0.82,
    wireframe: locked,
  });

  const shape = entry.shape;
  if (shape === 'player') {
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.85, 0), bodyMat);
    core.scale.set(0.9, 0.72, 1.38);
    group.add(core);
    const finGeo = new THREE.ConeGeometry(0.28, 1.45, 4);
    finGeo.rotateX(Math.PI * 0.5);
    for (let i = 0; i < 3; i += 1) {
      const a = (i / 3) * Math.PI * 2 + Math.PI * 0.5;
      const fin = new THREE.Mesh(finGeo, bodyMat);
      fin.position.set(Math.cos(a) * 0.65, Math.sin(a) * 0.52, 0.78);
      fin.scale.set(0.65, 0.3, 1.0);
      group.add(fin);
    }
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.04, 8, 40), glowMat);
    ring.rotation.x = Math.PI * 0.5;
    group.add(ring);
  } else if (shape === 'bulwark') {
    const hex = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 0.5, 6), bodyMat);
    hex.rotation.x = Math.PI * 0.5;
    group.add(hex);
    const shield = new THREE.Mesh(
      new THREE.CircleGeometry(1.25, 6),
      new THREE.MeshBasicMaterial({
        color: locked ? 0x475569 : 0x34d399,
        transparent: true,
        opacity: 0.32,
        side: THREE.DoubleSide,
      })
    );
    shield.position.z = 0.8;
    group.add(shield);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.04, 6, 32), glowMat);
    group.add(ring);
  } else if (shape === 'striker') {
    const dart = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.75, 4), bodyMat);
    dart.rotation.x = Math.PI * 0.5;
    group.add(dart);
    const wings = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.1, 0.52), bodyMat);
    wings.position.z = -0.2;
    group.add(wings);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.035, 6, 28), glowMat);
    group.add(ring);
  } else if (shape === 'siphon') {
    const prism = new THREE.Mesh(new THREE.OctahedronGeometry(0.85, 0), bodyMat);
    group.add(prism);
    const ringA = new THREE.Mesh(new THREE.TorusGeometry(1.25, 0.05, 8, 32), glowMat);
    ringA.rotation.x = Math.PI * 0.35;
    group.add(ringA);
    const ringB = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.035, 8, 32), glowMat);
    ringB.rotation.y = Math.PI * 0.35;
    group.add(ringB);
  } else if (shape === 'stalker') {
    const core = new THREE.Mesh(new THREE.TetrahedronGeometry(1.05, 0), bodyMat);
    group.add(core);
    for (let i = 0; i < 3; i += 1) {
      const a = (i / 3) * Math.PI * 2;
      const plate = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 0), bodyMat);
      plate.scale.set(0.5, 1.4, 0.25);
      plate.position.set(Math.cos(a) * 1.2, 0.15, Math.sin(a) * 1.2);
      group.add(plate);
    }
  } else if (shape === 'weaver') {
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.95, 0), bodyMat);
    core.scale.set(0.75, 1.45, 0.75);
    group.add(core);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.42, 0.05, 8, 36), glowMat);
    ring.rotation.x = Math.PI * 0.32;
    group.add(ring);
  } else if (shape === 'geode') {
    const shell = new THREE.Mesh(new THREE.IcosahedronGeometry(1.12, 0), bodyMat);
    group.add(shell);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.45, 0.06, 8, 24), glowMat);
    ring.rotation.x = Math.PI * 0.5;
    group.add(ring);
  } else if (shape === 'sentinel') {
    const core = new THREE.Mesh(new THREE.DodecahedronGeometry(1.0, 0), bodyMat);
    group.add(core);
    for (let i = 0; i < 4; i += 1) {
      const a = (i / 4) * Math.PI * 2;
      const sh = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.35, 0.8), bodyMat);
      sh.position.set(Math.cos(a) * 1.48, 0, Math.sin(a) * 1.48);
      sh.rotation.y = -a;
      group.add(sh);
    }
  } else if (shape === 'crusher') {
    const body = new THREE.Mesh(new THREE.DodecahedronGeometry(0.92, 0), bodyMat);
    body.scale.set(1.1, 0.82, 1.35);
    group.add(body);
    for (let i = 0; i < 4; i += 1) {
      const sx = i < 2 ? -1 : 1;
      const sz = i % 2 === 0 ? -0.65 : 0.65;
      const leg = new THREE.Mesh(new THREE.ConeGeometry(0.24, 1.05, 4), bodyMat);
      leg.rotation.x = Math.PI;
      leg.position.set(sx * 0.85, -0.55, sz);
      group.add(leg);
    }
    const halo = new THREE.Mesh(new THREE.TorusGeometry(1.42, 0.045, 8, 32), glowMat);
    halo.rotation.x = Math.PI * 0.5;
    group.add(halo);
  } else if (shape === 'ray') {
    const body = new THREE.Mesh(new THREE.OctahedronGeometry(0.75, 0), bodyMat);
    body.scale.set(0.8, 0.5, 1.55);
    group.add(body);
    const wing = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.08, 0.85), bodyMat);
    group.add(wing);
    const halo = new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.045, 8, 32), glowMat);
    halo.rotation.x = Math.PI * 0.5;
    group.add(halo);
  } else if (shape === 'vex-khar' || shape === 'aether-khar') {
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(1.05, 1), bodyMat);
    core.scale.set(1.0, 1.38, 1.0);
    group.add(core);
    const outerRing = new THREE.Mesh(new THREE.TorusGeometry(1.62, 0.06, 10, 44), glowMat);
    group.add(outerRing);
    const crown = new THREE.Mesh(
      new THREE.TorusGeometry(0.95, 0.06, 6, shape === 'aether-khar' ? 8 : 6),
      new THREE.MeshBasicMaterial({ color: locked ? 0x64748b : 0xfde047 })
    );
    crown.rotation.x = Math.PI * 0.5;
    crown.position.y = 1.68;
    group.add(crown);
    if (shape === 'aether-khar') {
      const wMat = new THREE.MeshBasicMaterial({
        color: locked ? 0x475569 : 0xfbbf24,
        transparent: true,
        opacity: 0.55,
        side: THREE.DoubleSide,
      });
      for (const s of [-1, 1]) {
        const w = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.08, 0.85), wMat);
        w.position.set(s * 1.45, 0.15, 0);
        group.add(w);
      }
    } else {
      for (let i = 0; i < 3; i += 1) {
        const a = (i / 3) * Math.PI * 2;
        const py = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), bodyMat);
        py.scale.set(0.65, 2.0, 0.65);
        py.position.set(Math.cos(a) * 1.45, 0, Math.sin(a) * 1.45);
        group.add(py);
      }
    }
  } else {
    // Warden / default elite monolith
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(1.05, 1), bodyMat);
    core.scale.set(0.95, 1.35, 0.95);
    group.add(core);
    const halo = new THREE.Mesh(new THREE.TorusGeometry(1.45, 0.055, 8, 32), glowMat);
    halo.rotation.x = Math.PI * 0.5;
    group.add(halo);
  }

  return group;
}

export class CodexModal {
  constructor({ onClose, onToggleRevealAll } = {}) {
    this.callbacks = { onClose, onToggleRevealAll };
    this.isOpen = false;
    this.activeCategory = 'all';
    this.selectedId = CODEX_ENTRIES[0].id;
    this.codexState = {};
    this.revealAll = false;

    // Dedicated lightweight 3D preview turntable (only rendered while open)
    this._previewRenderer = null;
    this._previewScene = null;
    this._previewCamera = null;
    this._previewSpecimen = null;
    this._rafId = null;
    this._drag = false;
    this._lastX = 0;
    this._rotY = 0.5;
    this._rotX = 0.16;

    this._buildDOM();
  }

  _buildDOM() {
    this.root = document.createElement('div');
    this.root.dataset.hudInteractive = 'true';
    this.root.style.cssText = `
      position: fixed;
      inset: 0;
      z-index: 70;
      display: none;
      align-items: center;
      justify-content: center;
      background: rgba(2, 10, 20, 0.82);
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
      width: min(980px, 96vw);
      height: min(680px, 88vh);
      display: flex;
      flex-direction: column;
      border-radius: 14px;
      border: 1px solid rgba(56, 189, 248, 0.42);
      background: linear-gradient(155deg, rgba(6, 20, 34, 0.97), rgba(10, 16, 30, 0.98));
      box-shadow: 0 28px 80px rgba(0, 0, 0, 0.72);
      overflow: hidden;
    `;
    this.root.appendChild(this.card);
    document.body.appendChild(this.root);
  }

  open({ codexState = {}, revealAll = false, initialEntryId = null } = {}) {
    this.codexState = codexState || {};
    this.revealAll = Boolean(revealAll);
    if (initialEntryId && CODEX_ENTRY_MAP[initialEntryId]) {
      this.selectedId = initialEntryId;
    }
    this.isOpen = true;
    this.root.style.display = 'flex';
    this._render();
    this._startPreviewLoop();
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.root.style.display = 'none';
    this._stopPreviewLoop();
    this.callbacks.onClose?.();
  }

  update({ codexState = null, revealAll = null } = {}) {
    if (codexState) this.codexState = codexState;
    if (revealAll !== null) this.revealAll = Boolean(revealAll);
    if (this.isOpen) this._render();
  }

  _getEffectiveStage(entry) {
    if (this.revealAll) return CODEX_STAGES.MASTERED;
    const rec = this.codexState[entry.id];
    return rec ? Math.max(entry.defaultStage, Number(rec.stage || 0)) : entry.defaultStage;
  }

  _mountPreviewCanvas() {
    const mount = this.card.querySelector('[data-el="codex-3d-mount"]');
    if (!mount) return;

    if (!this._previewRenderer) {
      this._previewRenderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      this._previewRenderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      this._previewRenderer.setSize(320, 220);

      this._previewScene = new THREE.Scene();
      this._previewCamera = new THREE.PerspectiveCamera(42, 320 / 220, 0.1, 40);
      this._previewCamera.position.set(0, 0.55, 5.2);
      this._previewCamera.lookAt(0, 0, 0);

      this._previewScene.add(new THREE.AmbientLight(0x93c5fd, 0.85));
      const key = new THREE.DirectionalLight(0xffffff, 1.5);
      key.position.set(4, 6, 5);
      this._previewScene.add(key);
      const rim = new THREE.DirectionalLight(0x38bdf8, 0.9);
      rim.position.set(-4, -2, -4);
      this._previewScene.add(rim);
    }

    const canvas = this._previewRenderer.domElement;
    canvas.style.cssText = 'width:100%;height:100%;display:block;cursor:grab;';
    mount.innerHTML = '';
    mount.appendChild(canvas);

    canvas.onpointerdown = (e) => {
      this._drag = true;
      this._lastX = e.clientX;
      canvas.style.cursor = 'grabbing';
    };
    window.addEventListener('pointerup', this._onPointerUp);
    window.addEventListener('pointermove', this._onPointerMove);

    this._rebuildSpecimen();
  }

  _onPointerUp = () => {
    this._drag = false;
    if (this._previewRenderer?.domElement) {
      this._previewRenderer.domElement.style.cursor = 'grab';
    }
  };

  _onPointerMove = (e) => {
    if (!this._drag || !this.isOpen) return;
    const dx = e.clientX - this._lastX;
    this._lastX = e.clientX;
    this._rotY += dx * 0.014;
  };

  _rebuildSpecimen() {
    if (!this._previewScene) return;
    if (this._previewSpecimen) {
      this._previewScene.remove(this._previewSpecimen);
      this._previewSpecimen = null;
    }
    const entry = CODEX_ENTRY_MAP[this.selectedId] || CODEX_ENTRIES[0];
    const stage = this._getEffectiveStage(entry);
    this._previewSpecimen = buildSpecimenMesh(entry, stage === CODEX_STAGES.UNKNOWN);
    if (entry.faction === 'boss') {
      this._previewSpecimen.scale.setScalar(0.8);
      this._previewSpecimen.position.y = -0.22;
    }
    this._previewScene.add(this._previewSpecimen);
  }

  _startPreviewLoop() {
    if (this._rafId) return;
    const tick = () => {
      if (!this.isOpen) {
        this._rafId = null;
        return;
      }
      this._rafId = requestAnimationFrame(tick);
      if (this._previewSpecimen) {
        if (!this._drag) this._rotY += 0.011;
        this._previewSpecimen.rotation.y = this._rotY;
        this._previewSpecimen.rotation.x = this._rotX;
      }
      if (this._previewRenderer && this._previewScene && this._previewCamera) {
        this._previewRenderer.render(this._previewScene, this._previewCamera);
      }
    };
    tick();
  }

  _stopPreviewLoop() {
    if (this._rafId) {
      cancelAnimationFrame(this._rafId);
      this._rafId = null;
    }
    window.removeEventListener('pointerup', this._onPointerUp);
    window.removeEventListener('pointermove', this._onPointerMove);
  }

  _render() {
    const stats = computeCodexStats(this.codexState);
    const filtered = CODEX_ENTRIES.filter(
      (e) => this.activeCategory === 'all' || e.category === this.activeCategory
    );
    if (!filtered.some((e) => e.id === this.selectedId) && filtered.length > 0) {
      this.selectedId = filtered[0].id;
    }
    const selected = CODEX_ENTRY_MAP[this.selectedId] || CODEX_ENTRIES[0];
    const stage = this._getEffectiveStage(selected);
    const rec = this.codexState[selected.id] || { encounters: 0, defeats: 0 };

    const factionBadge = (faction) => {
      if (faction === 'ally') return { lbl: 'ALLY', color: '#5eead4', bg: 'rgba(13,148,136,0.22)' };
      if (faction === 'boss') return { lbl: 'BOSS', color: '#fde047', bg: 'rgba(113,63,18,0.34)' };
      return { lbl: 'HOSTILE', color: '#fb7185', bg: 'rgba(159,18,57,0.28)' };
    };

    const listHtml = filtered
      .map((entry) => {
        const st = this._getEffectiveStage(entry);
        const active = entry.id === selected.id;
        const fb = factionBadge(entry.faction);
        const stageTag =
          st === CODEX_STAGES.MASTERED
            ? '★ MASTERED'
            : st === CODEX_STAGES.ENCOUNTERED
            ? '◉ ENCOUNTERED'
            : '??? LOCKED';
        return `
          <button type="button" data-entry="${entry.id}" style="cursor:pointer;text-align:left;width:100%;padding:9px 11px;border-radius:10px;border:1px solid ${
          active ? `${entry.accent}cc` : 'rgba(148,163,184,0.2)'
        };background:${active ? 'rgba(14,42,66,0.72)' : 'rgba(8,20,34,0.58)'};color:#f0fdfa;font-family:inherit;display:flex;flex-direction:column;gap:4px;">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
              <span style="font-size:11px;font-weight:700;color:${st === 0 ? '#64748b' : '#f0fdfa'};">
                ${st === 0 ? '??? CLASSIFIED SPECIMEN' : entry.name}
              </span>
              <span style="font-size:8px;padding:1px 6px;border-radius:999px;background:${fb.bg};color:${fb.color};font-weight:700;">${fb.lbl}</span>
            </div>
            <div style="display:flex;justify-content:space-between;font-size:9px;color:#94a3b8;">
              <span>${st === 0 ? entry.biome.split('(')[0].trim() : entry.subtitle}</span>
              <span style="color:${st === 2 ? '#5eead4' : st === 1 ? '#fde047' : '#475569'};">${stageTag}</span>
            </div>
          </button>
        `;
      })
      .join('');

    const fbSel = factionBadge(selected.faction);
    const statRowsHtml =
      stage >= CODEX_STAGES.MASTERED
        ? Object.entries(selected.stats)
            .map(
              ([k, v]) => `
            <div style="padding:7px 9px;border-radius:8px;border:1px solid rgba(148,163,184,0.18);background:rgba(15,23,42,0.55);">
              <div style="font-size:8px;letter-spacing:0.12em;color:#7dd3fc;text-transform:uppercase;">${k}</div>
              <div style="font-size:11px;color:#f0fdfa;font-weight:600;margin-top:2px;">${v}</div>
            </div>
          `
            )
            .join('')
        : `<div style="grid-column:1/-1;padding:10px;border-radius:8px;border:1px dashed rgba(148,163,184,0.3);font-size:10px;color:#94a3b8;">
            Defeat this specimen once to decrypt full biometric stats &amp; loot drop tables.
          </div>`;

    this.card.innerHTML = `
      <!-- Header -->
      <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;padding:14px 18px;border-bottom:1px solid rgba(56,189,248,0.22);background:rgba(4,14,24,0.85);">
        <div>
          <div style="font-size:10px;letter-spacing:0.16em;color:#38bdf8;">FIELD CODEX // PROGRESSIVE ENCYCLOPEDIA</div>
          <div style="display:flex;align-items:center;gap:10px;margin-top:3px;font-size:12px;">
            <strong style="color:#f0fdfa;">${stats.discovered}/${stats.total} DISCOVERED</strong>
            <span style="color:#5eead4;">&middot; ${stats.mastered}/${stats.total} MASTERED</span>
            ${this.revealAll ? '<span style="font-size:9px;padding:2px 7px;border-radius:999px;background:rgba(250,204,21,0.2);border:1px solid rgba(250,204,21,0.65);color:#fef08a;">PREVIEW ALL ACTIVE</span>' : ''}
          </div>
        </div>
        <div style="display:flex;gap:8px;align-items:center;">
          <button type="button" data-action="toggle-reveal" style="cursor:pointer;padding:6px 11px;border-radius:8px;border:1px solid ${
            this.revealAll ? 'rgba(250,204,21,0.75)' : 'rgba(148,163,184,0.38)'
          };background:${this.revealAll ? 'rgba(113,63,18,0.35)' : 'rgba(15,23,42,0.75)'};color:${
      this.revealAll ? '#fef08a' : '#cbd5e1'
    };font-family:inherit;font-size:10px;font-weight:700;">
            ${this.revealAll ? 'HIDE LOCKED' : 'PREVIEW ALL (DEMO)'}
          </button>
          <button type="button" data-action="close" style="cursor:pointer;padding:6px 13px;border-radius:8px;border:1px solid rgba(94,234,212,0.68);background:rgba(13,148,136,0.28);color:#f0fdfa;font-family:inherit;font-size:10px;font-weight:700;">
            CLOSE [J / ESC]
          </button>
        </div>
      </div>

      <!-- Category Tabs -->
      <div style="display:flex;gap:6px;padding:9px 18px;border-bottom:1px solid rgba(148,163,184,0.16);overflow-x:auto;background:rgba(6,16,28,0.62);">
        ${CODEX_CATEGORIES.map(
          (c) => `
          <button type="button" data-cat="${c.id}" style="cursor:pointer;padding:5px 12px;border-radius:999px;border:1px solid ${
            this.activeCategory === c.id ? 'rgba(56,189,248,0.85)' : 'rgba(148,163,184,0.28)'
          };background:${
            this.activeCategory === c.id ? 'rgba(14,116,144,0.35)' : 'rgba(15,23,42,0.55)'
          };color:${this.activeCategory === c.id ? '#f0fdfa' : '#94a3b8'};font-family:inherit;font-size:10px;font-weight:700;letter-spacing:0.08em;">
            ${c.label}
          </button>
        `
        ).join('')}
      </div>

      <!-- Split Body -->
      <div style="display:grid;grid-template-columns:minmax(240px,0.9fr) minmax(300px,1.35fr);flex:1;min-height:0;overflow:hidden;">
        <!-- Roster Column -->
        <div style="padding:12px 14px;overflow-y:auto;border-right:1px solid rgba(148,163,184,0.16);display:flex;flex-direction:column;gap:7px;">
          ${listHtml}
        </div>

        <!-- Specimen Dossier Column -->
        <div style="padding:14px 18px;overflow-y:auto;display:flex;flex-direction:column;gap:12px;">
          <div style="position:relative;height:210px;border-radius:12px;border:1px solid ${
            stage === 0 ? 'rgba(148,163,184,0.28)' : `${selected.accent}66`
          };background:radial-gradient(circle at 50% 42%, rgba(15,40,64,0.72), rgba(4,12,22,0.95));overflow:hidden;">
            <div data-el="codex-3d-mount" style="width:100%;height:100%;"></div>
            <div style="position:absolute;top:10px;left:12px;display:flex;gap:6px;align-items:center;pointer-events:none;">
              <span style="font-size:9px;padding:2px 7px;border-radius:999px;background:${fbSel.bg};border:1px solid ${fbSel.color}88;color:${fbSel.color};font-weight:700;">${fbSel.lbl}</span>
              <span style="font-size:9px;color:#94a3b8;">${selected.biome}</span>
            </div>
            <div style="position:absolute;bottom:8px;right:10px;font-size:9px;color:#64748b;pointer-events:none;">
              DRAG TO ROTATE 3D SPECIMEN
            </div>
          </div>

          <div>
            <div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px;flex-wrap:wrap;">
              <h2 style="margin:0;font-size:18px;color:${stage === 0 ? '#64748b' : '#f0fdfa'};">
                ${stage === 0 ? '??? CLASSIFIED SPECIMEN' : selected.name}
              </h2>
              <span style="font-size:10px;color:#94a3b8;">
                ${selected.faction === 'ally' ? 'SQUAD UNIT' : `Encounters: ${rec.encounters || 0} · Defeats: ${rec.defeats || 0}`}
              </span>
            </div>
            <div style="font-size:11px;color:${stage === 0 ? '#475569' : selected.accent};margin-top:2px;">
              ${stage === 0 ? 'Encounter this organism in the Tri-Biome Basin to decrypt.' : selected.subtitle}
            </div>
          </div>

          ${
            stage >= CODEX_STAGES.ENCOUNTERED
              ? `
            <div style="padding:10px 12px;border-radius:10px;border:1px solid rgba(148,163,184,0.18);background:rgba(15,23,42,0.52);font-size:11px;line-height:1.5;color:#cbd5e1;">
              ${selected.lore}
            </div>
            <div style="padding:10px 12px;border-radius:10px;border:1px solid rgba(94,234,212,0.3);background:rgba(8,34,42,0.5);font-size:11px;line-height:1.45;color:#99f6e4;">
              <strong style="color:#5eead4;letter-spacing:0.08em;">TACTICAL COUNTER:</strong> ${selected.tactics}
            </div>
            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px;">
              ${statRowsHtml}
            </div>
            ${
              stage >= CODEX_STAGES.MASTERED
                ? `<div style="font-size:10px;color:#fde047;"><strong>REWARDS / UPGRADES:</strong> ${selected.drops}</div>`
                : ''
            }
          `
              : `
            <div style="padding:14px;border-radius:10px;border:1px dashed rgba(148,163,184,0.3);background:rgba(15,23,42,0.4);font-size:11px;line-height:1.55;color:#94a3b8;">
              Approach this organism in <strong>${selected.biome}</strong> to record an Encounter entry, or defeat it to unlock complete stats and illuminated 3D inspection.
            </div>
          `
          }
        </div>
      </div>
    `;

    this.card.querySelector('[data-action="close"]')?.addEventListener('click', () => this.close());
    this.card.querySelector('[data-action="toggle-reveal"]')?.addEventListener('click', () => {
      this.callbacks.onToggleRevealAll?.();
    });
    this.card.querySelectorAll('[data-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.activeCategory = btn.dataset.cat;
        this._render();
      });
    });
    this.card.querySelectorAll('[data-entry]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.selectedId = btn.dataset.entry;
        this._render();
      });
    });

    this._mountPreviewCanvas();
  }

  dispose() {
    this._stopPreviewLoop();
    this._previewRenderer?.dispose();
    this._previewRenderer = null;
    this.root?.remove();
  }
}
