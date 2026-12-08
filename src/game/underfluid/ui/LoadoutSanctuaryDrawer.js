/**
 * LoadoutSanctuaryDrawer — Clean Full-Screen Tabbed Overlay for:
 *   1. GEAR & SOCKETS (4 Player Slots + Inventory + Socketable Biome Cores)
 *   2. HYBRID EVOLUTION (3 Free Slots · 6 Cross-Biome Fluid/Land/Air Traits)
 *   3. CRAFT & DRONES (Forge Relic/Apex Gear, Socket Cores & Upgrade Bulwark/Striker/Siphon T1->T3)
 *   4. WORLD & SAVES (3 Biome Strongholds, Tri-Biome Apex Status & 3 localStorage Save Slots)
 */

import * as THREE from 'three';
import {
  DRONE_UPGRADE_COSTS,
  EVOLUTION_TRAITS,
  GEAR_CATALOG,
  GEAR_CATALOG_MAP,
  GEAR_SLOTS,
  RARITY_META,
  SOCKET_CORES,
  SOCKET_CORE_MAP,
  computeRpgLoadoutModifiers,
} from '../systems/RpgEvolutionSystem.js';
import { DRONE_BLUEPRINTS } from '../systems/HelperDroneMath.js';

const DRONE_UNLOCK_HINTS = Object.freeze({
  bulwark: 'UNLOCK: Attune Monolith or defeat 2 Shallows foes',
  striker: 'UNLOCK: Vanquish VEX-KHAR (Abyssal Cathedral Boss)',
  siphon: 'UNLOCK: Light Chasm Rest Monolith in Zone 2',
});

function buildLoadoutPreviewMesh(mode, rpg, rigAtt) {
  const group = new THREE.Group();
  const bodyMat = (color, emissive, intensity = 0.65) =>
    new THREE.MeshStandardMaterial({
      color,
      emissive,
      emissiveIntensity: intensity,
      roughness: 0.28,
      metalness: 0.6,
      flatShading: true,
    });

  if (mode === 'bulwark' || mode === 'striker' || mode === 'siphon') {
    const bp = DRONE_BLUEPRINTS[mode];
    const tier = rpg?.droneTiers?.[mode] || 1;
    const mat = bodyMat(0x162436, bp.colorHex, 0.72);
    const glowMat = new THREE.MeshBasicMaterial({ color: bp.colorHex, transparent: true, opacity: 0.8 });
    if (mode === 'bulwark') {
      const hex = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.65, 0.45, 6), mat);
      hex.rotation.x = Math.PI * 0.5;
      group.add(hex);
      const shield = new THREE.Mesh(
        new THREE.CircleGeometry(1.1, 6),
        new THREE.MeshBasicMaterial({ color: bp.colorHex, transparent: true, opacity: 0.34, side: THREE.DoubleSide })
      );
      shield.position.z = 0.75;
      group.add(shield);
    } else if (mode === 'striker') {
      const dart = new THREE.Mesh(new THREE.ConeGeometry(0.5, 1.55, 4), mat);
      dart.rotation.x = Math.PI * 0.5;
      group.add(dart);
      group.add(new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.08, 0.45), mat));
    } else {
      group.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.75, 0), mat));
      const r = new THREE.Mesh(new THREE.TorusGeometry(1.12, 0.045, 8, 32), glowMat);
      r.rotation.x = Math.PI * 0.35;
      group.add(r);
    }
    if (tier >= 2) {
      for (const s of [-1, 1]) {
        const fin = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.72, 4), mat);
        fin.position.set(s * 0.85, 0.28, 0);
        fin.rotation.z = -s * 0.65;
        group.add(fin);
      }
    }
    if (tier >= 3) {
      const crown = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.04, 6, 6), glowMat);
      crown.rotation.x = Math.PI * 0.35;
      group.add(crown);
    }
    return group;
  }

  // Default: Live 3D Silicate Organism Chassis reflecting ALL equipped gear + slotted traits!
  const att = rigAtt || {};
  const coreMat = bodyMat(0x0c2438, 0x22f3e8, 0.68);
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.76, 0), coreMat);
  core.scale.set(0.92, 0.72, 1.38);
  group.add(core);

  const finGeo = new THREE.ConeGeometry(0.24, 1.25, 4);
  finGeo.rotateX(Math.PI * 0.5);
  for (let i = 0; i < 3; i += 1) {
    const a = (i / 3) * Math.PI * 2 + Math.PI * 0.5;
    const fin = new THREE.Mesh(finGeo, coreMat);
    fin.position.set(Math.cos(a) * 0.55, Math.sin(a) * 0.44, 0.72);
    fin.scale.set(0.62, 0.28, 1.0);
    group.add(fin);
  }

  if (att.hullTier >= 1 || att.pressurePlates) {
    const hMat = bodyMat(0x102a40, att.hullRarityHex || 0x38bdf8, 0.78);
    for (const s of [-1, 1]) {
      const p = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 0), hMat);
      p.scale.set(0.7, 0.9, 1.4);
      p.position.set(s * 0.72, 0.25, -0.1);
      group.add(p);
    }
  }
  if (att.weaponTier >= 1 || att.fractureClaws) {
    const wMat = new THREE.MeshBasicMaterial({ color: att.weaponRarityHex || 0x67e8f9 });
    for (const s of [-1, 1]) {
      const blade = new THREE.Mesh(new THREE.ConeGeometry(0.13, 1.35, 4), wMat);
      blade.rotation.x = -Math.PI * 0.5;
      blade.position.set(s * 0.62, 0.0, -0.95);
      group.add(blade);
    }
  }
  if (att.gliderWings || att.ionPinions) {
    const wingMat = new THREE.MeshBasicMaterial({
      color: att.ionPinions ? 0xe879f9 : 0xa78bfa,
      transparent: true,
      opacity: 0.48,
      side: THREE.DoubleSide,
    });
    for (const s of [-1, 1]) {
      const w = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.05, 0.7), wingMat);
      w.position.set(s * 1.15, 0.18, 0.15);
      group.add(w);
    }
  }
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(1.18, 0.04, 8, 40),
    new THREE.MeshBasicMaterial({ color: att.coreRarityHex || 0x5eead4 })
  );
  ring.rotation.x = Math.PI * 0.42;
  group.add(ring);

  return group;
}

export class LoadoutSanctuaryDrawer {
  constructor({
    onClose,
    onEquipItem,
    onSocketCore,
    onUnlockTrait,
    onToggleTrait,
    onCraftGear,
    onCraftCore,
    onUpgradeDrone,
    onSwitchSaveSlot,
    onTeleportBiome,
  } = {}) {
    this.callbacks = {
      onClose,
      onEquipItem,
      onSocketCore,
      onUnlockTrait,
      onToggleTrait,
      onCraftGear,
      onCraftCore,
      onUpgradeDrone,
      onSwitchSaveSlot,
      onTeleportBiome,
    };
    this.isOpen = false;
    this.activeTab = 'evolution'; // 'gear' | 'evolution' | 'craft' | 'world'
    this.previewTarget = 'chassis'; // 'chassis' | 'bulwark' | 'striker' | 'siphon'
    this._snapshot = null;
    this._previewRenderer = null;
    this._previewScene = null;
    this._previewCamera = null;
    this._previewMesh = null;
    this._previewRaf = null;
    this._previewRotY = 0.5;
    this._buildDOM();
  }

  _buildDOM() {
    this.root = document.createElement('div');
    this.root.dataset.hudInteractive = 'true';
    this.root.style.cssText = `
      position: fixed;
      inset: 0;
      z-index: 65;
      display: none;
      align-items: center;
      justify-content: center;
      background: rgba(3, 11, 20, 0.78);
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
      width: min(920px, 95vw);
      max-height: 86vh;
      display: flex;
      flex-direction: column;
      border-radius: 14px;
      border: 1px solid rgba(94, 234, 212, 0.35);
      background: linear-gradient(160deg, rgba(8, 22, 36, 0.96), rgba(11, 18, 32, 0.97));
      box-shadow: 0 24px 70px rgba(0, 0, 0, 0.65);
      overflow: hidden;
    `;
    this.root.appendChild(this.card);
    document.body.appendChild(this.root);
  }

  open(snapshot, initialTab = null) {
    if (initialTab) this.activeTab = initialTab;
    this.isOpen = true;
    this.root.style.display = 'flex';
    this.update(snapshot);
    this._startPreviewLoop();
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.root.style.display = 'none';
    this._stopPreviewLoop();
    this.callbacks.onClose?.();
  }

  _mountPreview3D() {
    const mount = this.card.querySelector('[data-el="loadout-3d-mount"]');
    if (!mount) return;
    if (!this._previewRenderer) {
      this._previewRenderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      this._previewRenderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      this._previewRenderer.setSize(220, 145);
      this._previewScene = new THREE.Scene();
      this._previewCamera = new THREE.PerspectiveCamera(42, 220 / 145, 0.1, 30);
      this._previewCamera.position.set(0, 0.65, 4.4);
      this._previewCamera.lookAt(0, 0, 0);
      this._previewScene.add(new THREE.AmbientLight(0x93c5fd, 0.95));
      const key = new THREE.DirectionalLight(0xffffff, 1.45);
      key.position.set(4, 6, 5);
      this._previewScene.add(key);
    }
    const canvas = this._previewRenderer.domElement;
    canvas.style.cssText = 'width:100%;height:100%;display:block;';
    mount.innerHTML = '';
    mount.appendChild(canvas);

    if (this._previewMesh) {
      this._previewScene.remove(this._previewMesh);
      this._previewMesh = null;
    }
    const rpg = this._snapshot?.rpg;
    const mods = computeRpgLoadoutModifiers(rpg);
    this._previewMesh = buildLoadoutPreviewMesh(this.previewTarget, rpg, mods.rigAttachments);
    this._previewScene.add(this._previewMesh);
  }

  _startPreviewLoop() {
    if (this._previewRaf) return;
    const tick = () => {
      if (!this.isOpen) {
        this._previewRaf = null;
        return;
      }
      this._previewRaf = requestAnimationFrame(tick);
      if (this._previewMesh) {
        this._previewRotY += 0.015;
        this._previewMesh.rotation.y = this._previewRotY;
        this._previewMesh.rotation.x = 0.15;
      }
      if (this._previewRenderer && this._previewScene && this._previewCamera) {
        this._previewRenderer.render(this._previewScene, this._previewCamera);
      }
    };
    tick();
  }

  _stopPreviewLoop() {
    if (this._previewRaf) {
      cancelAnimationFrame(this._previewRaf);
      this._previewRaf = null;
    }
  }

  update(snapshot) {
    this._snapshot = snapshot;
    if (!this.isOpen || !snapshot) return;
    this._render();
  }

  _render() {
    const s = this._snapshot;
    if (!s) return;
    const rpg = s.rpg;
    const tabs = [
      { id: 'evolution', label: 'EVOLUTION (3 SLOTS)' },
      { id: 'gear', label: 'GEAR & SOCKETS' },
      { id: 'craft', label: 'CRAFT & DRONES' },
      { id: 'world', label: 'ATOLL & SAVES' },
    ];

    const bodyHtml =
      this.activeTab === 'evolution'
        ? this._renderEvolutionTab(rpg)
        : this.activeTab === 'gear'
        ? this._renderGearTab(rpg)
        : this.activeTab === 'craft'
        ? this._renderCraftTab(s)
        : this._renderWorldTab(s);

    this.card.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;padding:14px 18px;border-bottom:1px solid rgba(148,163,184,0.2);gap:12px;flex-wrap:wrap;">
        <div>
          <div style="font-size:10px;letter-spacing:0.16em;color:#5eead4;">ATOLL SANCTUARY // TRI-BIOME BUILDCRAFT</div>
          <div style="font-size:15px;font-weight:700;margin-top:2px;">EXO-ORGANISM LOADOUT &amp; SQUAD FORGE</div>
        </div>
        <div style="display:flex;gap:10px;align-items:center;font-size:11px;flex-wrap:wrap;">
          <span style="color:#fde047;">✦ ${s.shards} Shards</span>
          <span style="color:#22d3ee;">💧 ${rpg.essence.hydro} Hydro</span>
          <span style="color:#fb923c;">🪨 ${rpg.essence.lithic} Lithic</span>
          <span style="color:#c084fc;">🪽 ${rpg.essence.aero} Aero</span>
          <button data-action="close" style="cursor:pointer;padding:6px 12px;border-radius:8px;border:1px solid rgba(248,113,113,0.45);background:rgba(127,29,29,0.35);color:#fecaca;font-family:inherit;font-size:11px;">CLOSE [I / ESC]</button>
        </div>
      </div>
      <div style="display:flex;gap:6px;padding:10px 18px;border-bottom:1px solid rgba(148,163,184,0.16);background:rgba(4,12,22,0.55);flex-wrap:wrap;">
        ${tabs
          .map(
            (t) => `
          <button data-tab="${t.id}" style="cursor:pointer;padding:7px 13px;border-radius:8px;border:1px solid ${
            this.activeTab === t.id ? '#5eead4' : 'rgba(148,163,184,0.22)'
          };background:${
              this.activeTab === t.id ? 'rgba(20,184,166,0.22)' : 'rgba(15,23,42,0.55)'
            };color:${this.activeTab === t.id ? '#99f6e4' : '#94a3b8'};font-family:inherit;font-size:11px;font-weight:600;">
            ${t.label}
          </button>`
          )
          .join('')}
      </div>
      <!-- Live 3D Build Turntable Strip (Updates Instantly with Equipped Gear, Traits & Drone Tiers!) -->
      <div style="display:flex;align-items:center;gap:14px;padding:10px 18px;border-bottom:1px solid rgba(148,163,184,0.16);background:radial-gradient(circle at 18% 50%, rgba(14,48,70,0.65), rgba(4,12,22,0.85));flex-wrap:wrap;">
        <div data-el="loadout-3d-mount" style="width:210px;height:130px;border-radius:10px;border:1px solid rgba(94,234,212,0.38);background:rgba(3,10,20,0.85);overflow:hidden;flex-shrink:0;"></div>
        <div style="flex:1;min-width:220px;display:flex;flex-direction:column;gap:6px;">
          <div style="font-size:10px;letter-spacing:0.14em;color:#5eead4;font-weight:700;">
            LIVE 3D RIG PREVIEW &middot; ${this.previewTarget.toUpperCase()}
          </div>
          <div style="font-size:10px;color:#cbd5e1;line-height:1.45;">
            Equipping higher-rarity Hull, Weapon, Propulsion, Core gear &amp; Hybrid Evolution traits visibly transforms your organism&rsquo;s 3D silhouette, slash arcs, and thruster wakes.
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            ${['chassis', 'bulwark', 'striker', 'siphon']
              .map(
                (pt) => `
              <button type="button" data-preview-target="${pt}" style="cursor:pointer;padding:4px 9px;border-radius:999px;border:1px solid ${
                  this.previewTarget === pt ? '#5eead4' : 'rgba(148,163,184,0.32)'
                };background:${
                  this.previewTarget === pt ? 'rgba(13,148,136,0.28)' : 'rgba(15,23,42,0.7)'
                };color:${this.previewTarget === pt ? '#f0fdfa' : '#94a3b8'};font-family:inherit;font-size:9px;font-weight:700;">
                3D: ${pt.toUpperCase()}
              </button>
            `
              )
              .join('')}
          </div>
        </div>
      </div>

      <div style="padding:16px 18px;overflow-y:auto;flex:1;">
        ${bodyHtml}
      </div>
    `;

    this.card.querySelector('[data-action="close"]')?.addEventListener('click', () => this.close());
    this.card.querySelectorAll('[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.activeTab = btn.dataset.tab;
        this._render();
      });
    });
    this.card.querySelectorAll('[data-preview-target]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.previewTarget = btn.dataset.previewTarget;
        this._render();
      });
    });

    this._bindTabActions();
    this._mountPreview3D();
  }

  _renderEvolutionTab(rpg) {
    const slotted = rpg.slottedTraits || [];
    return `
      <div style="margin-bottom:14px;padding:10px 12px;border-radius:10px;border:1px solid rgba(94,234,212,0.25);background:rgba(15,23,42,0.62);font-size:11px;">
        <strong>ACTIVE HYBRID SLOTS (${slotted.length}/3):</strong>
        <span style="color:#94a3b8;margin-left:8px;">Mix or stack Fluid, Land &amp; Air mutations — every slotted trait visibly morphs your 3D rig and cross-pollinates across all biomes!</span>
      </div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(265px,1fr));gap:10px;">
        ${EVOLUTION_TRAITS.map((tr) => {
          const unlocked = rpg.unlockedTraits.includes(tr.id);
          const active = slotted.includes(tr.id);
          const avail = rpg.essence[tr.essenceKey] || 0;
          const canAfford = avail >= tr.cost;
          return `
            <div style="padding:12px;border-radius:10px;border:1px solid ${
              active ? tr.accent : 'rgba(148,163,184,0.22)'
            };background:${active ? 'rgba(30,41,59,0.85)' : 'rgba(15,23,42,0.55)'};display:flex;flex-direction:column;gap:6px;">
              <div style="display:flex;justify-content:space-between;align-items:center;font-size:10px;">
                <span style="color:${tr.accent};font-weight:700;letter-spacing:0.1em;">${tr.biome.toUpperCase()} MUTATION</span>
                <span style="color:${active ? '#34d399' : unlocked ? '#94a3b8' : '#fde047'};">
                  ${active ? '● SLOTTED' : unlocked ? 'UNLOCKED' : `${tr.cost} ${tr.essenceKey.toUpperCase()}`}
                </span>
              </div>
              <div style="font-size:12px;font-weight:700;color:#f8fafc;">${tr.name}</div>
              <div style="font-size:10px;color:#cbd5e1;">In-Biome: ${tr.inBiome}</div>
              <div style="font-size:10px;color:#93c5fd;">Cross-Biome: ${tr.crossBiome}</div>
              <div style="margin-top:auto;padding-top:6px;">
                ${
                  unlocked
                    ? `<button data-toggle-trait="${tr.id}" style="width:100%;cursor:pointer;padding:6px;border-radius:7px;border:1px solid ${tr.accent};background:${
                        active ? 'rgba(239,68,68,0.2)' : 'rgba(20,184,166,0.22)'
                      };color:#f8fafc;font-family:inherit;font-size:11px;">${
                        active ? 'UNSLOT TRAIT' : 'EQUIP INTO HYBRID SLOT'
                      }</button>`
                    : `<button data-unlock-trait="${tr.id}" ${canAfford ? '' : 'disabled'} style="width:100%;cursor:${
                        canAfford ? 'pointer' : 'not-allowed'
                      };opacity:${canAfford ? 1 : 0.45};padding:6px;border-radius:7px;border:1px solid ${tr.accent};background:rgba(15,23,42,0.8);color:${tr.accent};font-family:inherit;font-size:11px;">EVOLVE (${tr.cost} ${tr.essenceKey.toUpperCase()})</button>`
                }
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;
  }

  _renderGearTab(rpg) {
    const invMap = new Map((rpg.inventory || []).map((it) => [it.uid, it]));
    const availCores = rpg.socketCores || [];

    return `
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px;margin-bottom:16px;">
        ${GEAR_SLOTS.map((slot) => {
          const item = invMap.get(rpg.equipped?.[slot]);
          const tpl = item ? GEAR_CATALOG_MAP[item.catalogId] : null;
          const rar = item ? RARITY_META[item.rarity] || RARITY_META.common : RARITY_META.common;
          const openSockets = item ? Math.max(0, (item.maxSockets || 0) - (item.sockets?.length || 0)) : 0;
          return `
            <div style="padding:11px;border-radius:10px;border:1px solid ${rar.color};background:rgba(15,23,42,0.72);">
              <div style="font-size:9px;letter-spacing:0.12em;color:${rar.color};">${slot.toUpperCase()} · ${rar.label}</div>
              <div style="font-size:12px;font-weight:700;margin:4px 0;">${item?.name || 'Empty'}</div>
              <div style="font-size:10px;color:#94a3b8;">${tpl?.summary || ''}</div>
              <div style="margin-top:8px;font-size:10px;color:#cbd5e1;">
                Sockets (${item?.sockets?.length || 0}/${item?.maxSockets || 0}):
                ${(item?.sockets || [])
                  .map((cid) => `<span style="display:inline-block;margin:2px 3px 0 0;padding:2px 6px;border-radius:999px;background:rgba(56,189,248,0.2);color:#7dd3fc;">${SOCKET_CORE_MAP[cid]?.name || cid}</span>`)
                  .join('')}
              </div>
              ${
                openSockets > 0 && availCores.length > 0
                  ? `<div style="margin-top:8px;display:flex;gap:4px;flex-wrap:wrap;">
                      ${[...new Set(availCores)]
                        .map(
                          (cid) =>
                            `<button data-socket-item="${item.uid}" data-socket-core="${cid}" style="cursor:pointer;padding:4px 7px;border-radius:6px;border:1px solid #38bdf8;background:rgba(14,116,144,0.3);color:#e0f2fe;font-family:inherit;font-size:9px;">+ ${SOCKET_CORE_MAP[cid]?.name || cid}</button>`
                        )
                        .join('')}
                    </div>`
                  : ''
              }
            </div>
          `;
        }).join('')}
      </div>
      <div style="font-size:11px;font-weight:700;color:#5eead4;margin-bottom:8px;">INVENTORY (${rpg.inventory.length} ITEMS) · LOOSE CORES: ${availCores.length}</div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:8px;">
        ${rpg.inventory
          .map((it) => {
            const isEq = rpg.equipped?.[it.slot] === it.uid;
            const tpl = GEAR_CATALOG_MAP[it.catalogId];
            const rar = RARITY_META[it.rarity] || RARITY_META.common;
            return `
              <div style="padding:9px;border-radius:8px;border:1px solid ${
                isEq ? '#34d399' : 'rgba(148,163,184,0.22)'
              };background:rgba(15,23,42,0.5);display:flex;justify-content:space-between;align-items:center;gap:8px;">
                <div>
                  <div style="font-size:9px;color:${rar.color};">${it.slot.toUpperCase()} · ${rar.label}</div>
                  <div style="font-size:11px;font-weight:700;">${it.name}</div>
                  <div style="font-size:9px;color:#94a3b8;">${tpl?.summary || ''}</div>
                </div>
                ${
                  isEq
                    ? `<span style="font-size:10px;color:#34d399;">EQUIPPED</span>`
                    : `<button data-equip-uid="${it.uid}" style="cursor:pointer;padding:5px 9px;border-radius:6px;border:1px solid #5eead4;background:rgba(20,184,166,0.2);color:#ccfbf1;font-family:inherit;font-size:10px;">EQUIP</button>`
                }
              </div>
            `;
          })
          .join('')}
      </div>
    `;
  }

  _renderCraftTab(s) {
    const rpg = s.rpg;
    const cat = rpg.catalysts;
    const craftables = GEAR_CATALOG.filter((g) => Boolean(g.craftCost));

    return `
      <div style="display:flex;gap:14px;flex-wrap:wrap;margin-bottom:14px;padding:9px 12px;border-radius:9px;background:rgba(15,23,42,0.7);font-size:11px;">
        <span style="color:#22d3ee;">Abyssal Pearls: <strong>${cat.abyssal_pearl}</strong></span>
        <span style="color:#fb923c;">Caldera Shards: <strong>${cat.caldera_shard}</strong></span>
        <span style="color:#c084fc;">Tempest Crystals: <strong>${cat.tempest_crystal}</strong></span>
      </div>

      <div style="font-size:11px;font-weight:700;color:#34d399;margin-bottom:8px;">HELPER DRONE SQUAD (EARNED UNLOCKS &amp; T1 → T3 VISUAL EVOLUTION)</div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:10px;margin-bottom:16px;">
        ${['bulwark', 'striker', 'siphon']
          .map((id) => {
            const bp = DRONE_BLUEPRINTS[id];
            const unlockedDrones = Array.isArray(s.unlockedDrones) ? s.unlockedDrones : [];
            const isUnlocked = unlockedDrones.includes(id);
            const tier = rpg.droneTiers?.[id] || 1;
            const nextCost = DRONE_UPGRADE_COSTS[tier + 1];
            const catKey =
              id === 'bulwark' ? 'abyssal_pearl' : id === 'striker' ? 'caldera_shard' : 'tempest_crystal';
            const canUp =
              isUnlocked && nextCost && s.shards >= nextCost.shards && (cat[catKey] || 0) >= nextCost.catalyst;
            return `
              <div style="padding:11px;border-radius:10px;border:1px solid ${
                isUnlocked ? bp.accent : 'rgba(148,163,184,0.28)'
              };background:${isUnlocked ? 'rgba(15,23,42,0.68)' : 'rgba(10,16,28,0.55)'};">
                <div style="display:flex;justify-content:space-between;font-size:10px;color:${
                  isUnlocked ? bp.accent : '#64748b'
                };">
                  <strong>${bp.name} (${bp.role})</strong>
                  <span>${isUnlocked ? `TIER ${tier}/3` : 'LOCKED'}</span>
                </div>
                <div style="font-size:10px;color:#94a3b8;margin:4px 0 8px;">${
                  isUnlocked ? `${bp.specialty} · Combo: ${bp.comboName}` : DRONE_UNLOCK_HINTS[id]
                }</div>
                ${
                  !isUnlocked
                    ? `<div style="font-size:9px;color:#fbbf24;text-align:center;padding:5px;border-radius:6px;border:1px dashed rgba(251,191,36,0.35);">COMPLETE MILESTONE TO DEPLOY</div>`
                    : nextCost
                    ? `<button data-upgrade-drone="${id}" ${canUp ? '' : 'disabled'} style="width:100%;cursor:${
                        canUp ? 'pointer' : 'not-allowed'
                      };opacity:${canUp ? 1 : 0.45};padding:6px;border-radius:7px;border:1px solid ${bp.accent};background:rgba(30,41,59,0.8);color:#f8fafc;font-family:inherit;font-size:10px;">
                        UPGRADE TO T${tier + 1} (${nextCost.shards}✦ + ${nextCost.catalyst} ${catKey.replace('_', ' ').toUpperCase()})
                      </button>`
                    : `<div style="font-size:10px;color:#34d399;text-align:center;padding:5px;">MAX TIER REACHED</div>`
                }
              </div>
            `;
          })
          .join('')}
      </div>

      <div style="font-size:11px;font-weight:700;color:#fbbf24;margin-bottom:8px;">FORGE RELIC &amp; APEX EQUIPMENT</div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:9px;margin-bottom:16px;">
        ${craftables
          .map((g) => {
            const rar = RARITY_META[g.rarity] || RARITY_META.rare;
            const c = g.craftCost;
            const ok =
              s.shards >= (c.shards || 0) &&
              (cat.abyssal_pearl || 0) >= (c.abyssal_pearl || 0) &&
              (cat.caldera_shard || 0) >= (c.caldera_shard || 0) &&
              (cat.tempest_crystal || 0) >= (c.tempest_crystal || 0);
            const costParts = [`${c.shards}✦`];
            if (c.abyssal_pearl) costParts.push(`${c.abyssal_pearl} Pearl`);
            if (c.caldera_shard) costParts.push(`${c.caldera_shard} Caldera`);
            if (c.tempest_crystal) costParts.push(`${c.tempest_crystal} Tempest`);
            return `
              <div style="padding:10px;border-radius:9px;border:1px solid ${rar.color};background:rgba(15,23,42,0.58);">
                <div style="font-size:9px;color:${rar.color};">${g.slot.toUpperCase()} · ${rar.label}</div>
                <div style="font-size:11px;font-weight:700;margin:2px 0;">${g.name}</div>
                <div style="font-size:10px;color:#94a3b8;margin-bottom:7px;">${g.summary}</div>
                <button data-craft-gear="${g.id}" ${ok ? '' : 'disabled'} style="width:100%;cursor:${
                  ok ? 'pointer' : 'not-allowed'
                };opacity:${ok ? 1 : 0.45};padding:5px;border-radius:6px;border:1px solid ${rar.color};background:rgba(30,41,59,0.78);color:#f8fafc;font-family:inherit;font-size:10px;">
                  CRAFT (${costParts.join(' · ')})
                </button>
              </div>
            `;
          })
          .join('')}
      </div>

      <div style="font-size:11px;font-weight:700;color:#7dd3fc;margin-bottom:8px;">FORGE SOCKETABLE BIOME CORES</div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:8px;">
        ${SOCKET_CORES.map((core) => {
          const c = core.craftCost;
          const ok =
            s.shards >= (c.shards || 0) &&
            (cat.abyssal_pearl || 0) >= (c.abyssal_pearl || 0) &&
            (cat.caldera_shard || 0) >= (c.caldera_shard || 0) &&
            (cat.tempest_crystal || 0) >= (c.tempest_crystal || 0);
          return `
            <div style="padding:9px;border-radius:8px;border:1px solid ${core.accent};background:rgba(15,23,42,0.55);">
              <div style="font-size:11px;font-weight:700;color:${core.accent};">${core.name}</div>
              <div style="font-size:10px;color:#cbd5e1;margin:3px 0 6px;">${core.summary}</div>
              <button data-craft-core="${core.id}" ${ok ? '' : 'disabled'} style="width:100%;cursor:${
                ok ? 'pointer' : 'not-allowed'
              };opacity:${ok ? 1 : 0.45};padding:5px;border-radius:6px;border:1px solid ${core.accent};background:rgba(30,41,59,0.75);color:#f8fafc;font-family:inherit;font-size:10px;">FORGE CORE (${c.shards}✦)</button>
            </div>
          `;
        }).join('')}
      </div>
    `;
  }

  _renderWorldTab(s) {
    const cs = s.rpg.clearedStrongholds || {};
    const clearedCount = Object.values(cs).filter(Boolean).length;
    return `
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px;margin-bottom:16px;">
        ${[
          { key: 'fluid', name: '01 · ABYSSAL VENT', biome: 'UNDERFLUID', color: '#22d3ee' },
          { key: 'land', name: '02 · CALDERA RIDGE', biome: 'LAND ATOLL', color: '#fb923c' },
          { key: 'air', name: '03 · SKY SPIRE', biome: 'AIR STRATOSPHERE', color: '#c084fc' },
        ]
          .map(
            (sh) => `
          <div style="padding:12px;border-radius:10px;border:1px solid ${
            cs[sh.key] ? '#34d399' : sh.color
          };background:rgba(15,23,42,0.68);">
            <div style="font-size:9px;color:${sh.color};">${sh.biome} STRONGHOLD</div>
            <div style="font-size:12px;font-weight:700;margin:4px 0;">${sh.name}</div>
            <div style="font-size:10px;color:${cs[sh.key] ? '#34d399' : '#fde047'};margin-bottom:8px;">
              ${cs[sh.key] ? '✓ CLEARED' : '● ACTIVE SEAL'}
            </div>
            <button data-tp-biome="${sh.key}" style="width:100%;cursor:pointer;padding:6px;border-radius:7px;border:1px solid ${sh.color};background:rgba(30,41,59,0.8);color:#f8fafc;font-family:inherit;font-size:10px;">FAST-TRAVEL TO BIOME →</button>
          </div>
        `
          )
          .join('')}
      </div>

      <div style="padding:12px;border-radius:10px;border:1px solid rgba(251,191,36,0.45);background:rgba(69,26,3,0.28);margin-bottom:16px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
        <div>
          <div style="font-size:10px;color:#fbbf24;letter-spacing:0.12em;">TRI-BIOME APEX ENCOUNTER (${clearedCount}/3 STRONGHOLDS CLEARED)</div>
          <div style="font-size:13px;font-weight:700;margin-top:2px;">AETHER-KHAR · FLUID → LAND → AIR SOVEREIGN</div>
          <div style="font-size:10px;color:#cbd5e1;">${
            s.rpg.apexDefeated
              ? 'VICTORY RECORDED · Sovereign Tri-Biome Core Unlocked'
              : clearedCount >= 3
              ? 'AWAKENED at East Convergence — Engage across Fluid, Land & Sky!'
              : 'Clear Strongholds (or challenge directly at East Convergence)!'
          }</div>
        </div>
        <button data-tp-biome="apex" style="cursor:pointer;padding:7px 13px;border-radius:8px;border:1px solid #fbbf24;background:rgba(217,119,6,0.28);color:#fef08a;font-family:inherit;font-size:11px;font-weight:700;">DEPLOY TO CONVERGENCE →</button>
      </div>

      <div style="font-size:11px;font-weight:700;color:#5eead4;margin-bottom:8px;">PERSISTENT SAVE SLOTS (localStorage)</div>
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px;">
        ${(s.saveSlots || [])
          .map(
            (sl) => `
          <button data-save-slot="${sl.slot}" style="cursor:pointer;text-align:left;padding:11px;border-radius:10px;border:1px solid ${
            sl.active ? '#5eead4' : 'rgba(148,163,184,0.25)'
          };background:${sl.active ? 'rgba(20,184,166,0.2)' : 'rgba(15,23,42,0.6)'};color:#f8fafc;font-family:inherit;">
            <div style="font-size:11px;font-weight:700;">SLOT 0${sl.slot} ${sl.active ? '(ACTIVE)' : ''}</div>
            <div style="font-size:10px;color:#94a3b8;margin-top:4px;">${
              sl.empty
                ? 'Empty Profile'
                : `${sl.shards}✦ · ${sl.strongholds}/3 Strongholds · ${sl.traits} Traits`
            }</div>
          </button>
        `
          )
          .join('')}
      </div>
    `;
  }

  _bindTabActions() {
    this.card.querySelectorAll('[data-unlock-trait]').forEach((b) =>
      b.addEventListener('click', () => this.callbacks.onUnlockTrait?.(b.dataset.unlockTrait))
    );
    this.card.querySelectorAll('[data-toggle-trait]').forEach((b) =>
      b.addEventListener('click', () => this.callbacks.onToggleTrait?.(b.dataset.toggleTrait))
    );
    this.card.querySelectorAll('[data-equip-uid]').forEach((b) =>
      b.addEventListener('click', () => this.callbacks.onEquipItem?.(b.dataset.equipUid))
    );
    this.card.querySelectorAll('[data-socket-item]').forEach((b) =>
      b.addEventListener('click', () =>
        this.callbacks.onSocketCore?.(b.dataset.socketItem, b.dataset.socketCore)
      )
    );
    this.card.querySelectorAll('[data-craft-gear]').forEach((b) =>
      b.addEventListener('click', () => this.callbacks.onCraftGear?.(b.dataset.craftGear))
    );
    this.card.querySelectorAll('[data-craft-core]').forEach((b) =>
      b.addEventListener('click', () => this.callbacks.onCraftCore?.(b.dataset.craftCore))
    );
    this.card.querySelectorAll('[data-upgrade-drone]').forEach((b) =>
      b.addEventListener('click', () => this.callbacks.onUpgradeDrone?.(b.dataset.upgradeDrone))
    );
    this.card.querySelectorAll('[data-save-slot]').forEach((b) =>
      b.addEventListener('click', () => this.callbacks.onSwitchSaveSlot?.(Number(b.dataset.saveSlot)))
    );
    this.card.querySelectorAll('[data-tp-biome]').forEach((b) =>
      b.addEventListener('click', () => {
        this.callbacks.onTeleportBiome?.(b.dataset.tpBiome);
        this.close();
      })
    );
  }

  dispose() {
    this._stopPreviewLoop();
    this._previewRenderer?.dispose();
    this._previewRenderer = null;
    if (this.root && this.root.parentNode) {
      this.root.parentNode.removeChild(this.root);
    }
  }
}
