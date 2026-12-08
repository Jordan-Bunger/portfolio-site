/**
 * WorldMapModal — Interactive Scalable 3D Global World Map ([M])
 *
 * Displays a rotatable miniature 3D model of the entire interconnected world:
 *   - Zone 1 (Sanctuary Tunnel, Shallows, Thermal Canyon, Abyssal Cathedral, Land Atoll, Sky Spires)
 *   - Zone 2 (Fracture Chasm Gorge, Chasm Rest Checkpoint, Arbitral Sanctum)
 *   - Fog-of-War: Visited regions glow solid; unvisited regions render as dark wireframes
 *   - Live Beacons: Player Position, Bosses, Fracture-Drop Corpse Run & Droste Shortcut Arc
 *   - Milestone Progression Checklist showing progress through space & game milestones
 */

import * as THREE from 'three';
import {
  WORLD_MAP_LINKS,
  WORLD_MAP_REGIONS,
  WORLD_MAP_SCALE,
  computeWorldMilestones,
} from '../data/worldMapManifest.js';

function mapVec(arr) {
  // Center map visually around z = -85 so both Zone 1 & Zone 2 fit in the orbital frame
  return new THREE.Vector3(
    arr[0] * WORLD_MAP_SCALE,
    arr[1] * WORLD_MAP_SCALE,
    (arr[2] + 92) * WORLD_MAP_SCALE
  );
}

export class WorldMapModal {
  constructor({ onClose } = {}) {
    this.callbacks = { onClose };
    this.isOpen = false;
    this._snapshot = null;
    this._selectedRegionId = 'sanctuary';

    this._renderer = null;
    this._scene = null;
    this._camera = null;
    this._worldGroup = null;
    this._playerPin = null;
    this._rafId = null;
    this._drag = false;
    this._lastX = 0;
    this._yaw = 0.62;
    this._pitch = 0.56;

    this._buildDOM();
  }

  _buildDOM() {
    this.root = document.createElement('div');
    this.root.dataset.hudInteractive = 'true';
    this.root.style.cssText = `
      position: fixed;
      inset: 0;
      z-index: 71;
      display: none;
      align-items: center;
      justify-content: center;
      background: rgba(2, 8, 18, 0.84);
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
      width: min(1020px, 96vw);
      height: min(690px, 88vh);
      display: flex;
      flex-direction: column;
      border-radius: 14px;
      border: 1px solid rgba(192, 132, 252, 0.45);
      background: linear-gradient(155deg, rgba(6, 16, 32, 0.97), rgba(10, 12, 28, 0.98));
      box-shadow: 0 28px 80px rgba(0, 0, 0, 0.72);
      overflow: hidden;
    `;
    this.root.appendChild(this.card);
    document.body.appendChild(this.root);
  }

  open(snapshot) {
    this._snapshot = snapshot || {};
    this.isOpen = true;
    this.root.style.display = 'flex';
    this._render();
    this._startLoop();
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.root.style.display = 'none';
    this._stopLoop();
    this.callbacks.onClose?.();
  }

  _mount3DCanvas() {
    const mount = this.card.querySelector('[data-el="world-map-3d"]');
    if (!mount) return;

    if (!this._renderer) {
      this._renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      this._renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      this._renderer.setSize(620, 440);
      this._scene = new THREE.Scene();
      this._camera = new THREE.PerspectiveCamera(44, 620 / 440, 0.1, 100);
      this._scene.add(new THREE.AmbientLight(0x93c5fd, 0.95));
      const key = new THREE.DirectionalLight(0xffffff, 1.4);
      key.position.set(8, 14, 10);
      this._scene.add(key);
    }

    const canvas = this._renderer.domElement;
    canvas.style.cssText = 'width:100%;height:100%;display:block;cursor:grab;';
    mount.innerHTML = '';
    mount.appendChild(canvas);

    canvas.onpointerdown = (e) => {
      this._drag = true;
      this._lastX = e.clientX;
      canvas.style.cursor = 'grabbing';
    };
    window.addEventListener('pointerup', this._onUp);
    window.addEventListener('pointermove', this._onMove);

    this._rebuildWorldMesh();
  }

  _onUp = () => {
    this._drag = false;
    if (this._renderer?.domElement) this._renderer.domElement.style.cursor = 'grab';
  };

  _onMove = (e) => {
    if (!this._drag || !this.isOpen) return;
    const dx = e.clientX - this._lastX;
    this._lastX = e.clientX;
    this._yaw += dx * 0.012;
  };

  _rebuildWorldMesh() {
    if (!this._scene) return;
    if (this._worldGroup) {
      this._scene.remove(this._worldGroup);
      this._worldGroup = null;
    }

    const snap = this._snapshot || {};
    const discovered = new Set(snap.discoveredZones || ['sanctuary', 'shallows']);
    discovered.add('sanctuary');
    discovered.add('shallows');

    const group = new THREE.Group();
    const regionCenters = new Map();

    // Subtle spatial reference grid beneath the miniature world
    const grid = new THREE.GridHelper(18, 18, 0x334155, 0x1e293b);
    grid.position.y = -1.6;
    group.add(grid);

    for (const r of WORLD_MAP_REGIONS) {
      const visited = Boolean(r.alwaysDiscovered || discovered.has(r.id));
      const selected = r.id === this._selectedRegionId;
      const pos = mapVec(r.worldPos);
      regionCenters.set(r.id, pos);

      const sx = r.size[0] * WORLD_MAP_SCALE;
      const sy = r.size[1] * WORLD_MAP_SCALE;
      const sz = r.size[2] * WORLD_MAP_SCALE;

      let geo;
      if (r.shape === 'cylinder') {
        geo = new THREE.CylinderGeometry(sx * 0.5, sx * 0.5, sy, 18);
      } else if (r.shape === 'ring') {
        geo = new THREE.TorusGeometry(sx * 0.45, sy * 0.35, 8, 28);
        geo.rotateX(Math.PI * 0.5);
      } else if (r.shape === 'octa') {
        geo = new THREE.OctahedronGeometry(sx * 0.38, 0);
      } else {
        geo = new THREE.BoxGeometry(sx, sy, sz);
      }

      const mat = visited
        ? new THREE.MeshStandardMaterial({
            color: r.colorHex,
            emissive: r.colorHex,
            emissiveIntensity: selected ? 0.9 : 0.45,
            transparent: true,
            opacity: selected ? 0.85 : 0.52,
            roughness: 0.35,
            flatShading: true,
          })
        : new THREE.MeshBasicMaterial({
            color: 0x475569,
            wireframe: true,
            transparent: true,
            opacity: selected ? 0.72 : 0.28,
          });

      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(pos);
      group.add(mesh);

      if (selected) {
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(Math.max(sx, sz) * 0.58, 0.04, 6, 32),
          new THREE.MeshBasicMaterial({ color: 0xfde047 })
        );
        ring.rotation.x = Math.PI * 0.5;
        ring.position.copy(pos);
        group.add(ring);
      }
    }

    // Interconnecting region pathways & Droste Shortcut arc
    for (const link of WORLD_MAP_LINKS) {
      const a = regionCenters.get(link.from);
      const b = regionCenters.get(link.to);
      if (!a || !b) continue;
      if (link.kind === 'shortcut' && !snap.chasmShortcutUnlocked) continue;
      const color =
        link.kind === 'shortcut'
          ? 0x5eead4
          : link.kind === 'seal'
          ? snap.zone2Unlocked
            ? 0xfbbf24
            : 0xf43f5e
          : 0x64748b;
      const mid = a.clone().lerp(b, 0.5);
      if (link.kind === 'shortcut') mid.y += 2.6;
      const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
      const pts = curve.getPoints(18);
      const line = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(pts),
        new THREE.LineBasicMaterial({ color, transparent: true, opacity: link.kind === 'shortcut' ? 0.92 : 0.6 })
      );
      group.add(line);
    }

    // Live Pulsing Player Beacon
    if (snap.playerPos) {
      const pPos = mapVec([snap.playerPos.x, snap.playerPos.y, snap.playerPos.z]);
      const pin = new THREE.Mesh(
        new THREE.ConeGeometry(0.24, 0.72, 4),
        new THREE.MeshBasicMaterial({ color: 0x5eead4 })
      );
      pin.rotation.x = Math.PI;
      pin.position.set(pPos.x, pPos.y + 0.65, pPos.z);
      group.add(pin);
      this._playerPin = pin;
    }

    // Active Fracture-Drop (Corpse Run) Beacon if present
    if (snap.corpsePos) {
      const cPos = mapVec([snap.corpsePos.x, snap.corpsePos.y, snap.corpsePos.z]);
      const drop = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.26, 0),
        new THREE.MeshBasicMaterial({ color: 0xfde047 })
      );
      drop.position.set(cPos.x, cPos.y + 0.55, cPos.z);
      group.add(drop);
    }

    this._worldGroup = group;
    this._scene.add(group);
  }

  _startLoop() {
    if (this._rafId) return;
    let t = 0;
    const tick = () => {
      if (!this.isOpen) {
        this._rafId = null;
        return;
      }
      this._rafId = requestAnimationFrame(tick);
      t += 0.016;
      if (!this._drag) this._yaw += 0.004;
      const dist = 16.2;
      if (this._camera) {
        this._camera.position.set(
          Math.sin(this._yaw) * Math.cos(this._pitch) * dist,
          Math.sin(this._pitch) * dist + 1.2,
          Math.cos(this._yaw) * Math.cos(this._pitch) * dist
        );
        this._camera.lookAt(0, -0.3, 0);
      }
      if (this._playerPin) {
        this._playerPin.rotation.y = t * 3.0;
      }
      if (this._renderer && this._scene && this._camera) {
        this._renderer.render(this._scene, this._camera);
      }
    };
    tick();
  }

  _stopLoop() {
    if (this._rafId) {
      cancelAnimationFrame(this._rafId);
      this._rafId = null;
    }
    window.removeEventListener('pointerup', this._onUp);
    window.removeEventListener('pointermove', this._onMove);
  }

  _render() {
    const snap = this._snapshot || {};
    const discovered = new Set(snap.discoveredZones || ['sanctuary', 'shallows']);
    discovered.add('sanctuary');
    discovered.add('shallows');

    const visitedCount = WORLD_MAP_REGIONS.filter((r) => r.alwaysDiscovered || discovered.has(r.id)).length;
    const milestones = computeWorldMilestones(snap.state || {});
    const doneMs = milestones.filter((m) => m.done).length;
    const selected = WORLD_MAP_REGIONS.find((r) => r.id === this._selectedRegionId) || WORLD_MAP_REGIONS[0];
    const selVisited = Boolean(selected.alwaysDiscovered || discovered.has(selected.id));

    this.card.innerHTML = `
      <!-- Header -->
      <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;padding:13px 18px;border-bottom:1px solid rgba(192,132,252,0.24);background:rgba(4,12,24,0.86);">
        <div>
          <div style="font-size:10px;letter-spacing:0.18em;color:#c084fc;">3D GLOBAL WORLD ATLAS // INTERCONNECTED BASIN &amp; CHASM</div>
          <div style="font-size:12px;color:#f0fdfa;margin-top:2px;">
            <strong>${visitedCount}/${WORLD_MAP_REGIONS.length} REGIONS CHARTED</strong>
            <span style="color:#5eead4;"> &middot; ${doneMs}/${milestones.length} MILESTONES COMPLETE</span>
          </div>
        </div>
        <button type="button" data-action="close" style="cursor:pointer;padding:6px 14px;border-radius:8px;border:1px solid rgba(94,234,212,0.72);background:rgba(13,148,136,0.3);color:#f0fdfa;font-family:inherit;font-size:10px;font-weight:700;">
          CLOSE [M / ESC]
        </button>
      </div>

      <!-- Body -->
      <div style="display:grid;grid-template-columns:minmax(360px,1.45fr) minmax(270px,0.95fr);flex:1;min-height:0;overflow:hidden;">
        <!-- 3D Miniature Map Viewport -->
        <div style="position:relative;border-right:1px solid rgba(148,163,184,0.16);background:radial-gradient(circle at 50% 45%, rgba(16,28,54,0.68), rgba(3,8,18,0.96));display:flex;flex-direction:column;">
          <div data-el="world-map-3d" style="flex:1;min-height:320px;"></div>
          <div style="padding:10px 14px;border-top:1px solid rgba(148,163,184,0.16);background:rgba(4,12,24,0.85);display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
            <div>
              <div style="font-size:11px;font-weight:700;color:${selVisited ? selected.accent : '#64748b'};">
                ${selVisited ? selected.name : '??? UNCHARTED REGION'} <span style="font-size:9px;color:#94a3b8;">&middot; ${selected.zoneLabel}</span>
              </div>
              <div style="font-size:10px;color:#cbd5e1;margin-top:2px;">
                ${selVisited ? selected.desc : 'Explore further into the interconnected world to chart this sector.'}
              </div>
            </div>
            <span style="font-size:9px;color:#64748b;">DRAG TO ORBIT &middot; &#9660; CYAN PIN = YOU</span>
          </div>
        </div>

        <!-- Region Roster & Milestones Column -->
        <div style="padding:12px 14px;overflow-y:auto;display:flex;flex-direction:column;gap:12px;">
          <div>
            <div style="font-size:9px;letter-spacing:0.14em;color:#fde047;font-weight:700;margin-bottom:6px;">WORLD MILESTONES</div>
            <div style="display:flex;flex-direction:column;gap:5px;">
              ${milestones
                .map(
                  (m) => `
                <div style="display:flex;align-items:center;gap:7px;padding:6px 8px;border-radius:7px;border:1px solid ${
                    m.done ? 'rgba(52,211,153,0.45)' : 'rgba(148,163,184,0.18)'
                  };background:${m.done ? 'rgba(6,78,59,0.28)' : 'rgba(15,23,42,0.5)'};font-size:10px;color:${
                    m.done ? '#a7f3d0' : '#94a3b8'
                  };">
                  <span>${m.done ? '&#10003;' : '&#9675;'}</span>
                  <span>${m.label}</span>
                </div>
              `
                )
                .join('')}
            </div>
          </div>

          <div>
            <div style="font-size:9px;letter-spacing:0.14em;color:#7dd3fc;font-weight:700;margin-bottom:6px;">INTERCONNECTED SECTORS</div>
            <div style="display:flex;flex-direction:column;gap:5px;">
              ${WORLD_MAP_REGIONS.map((r) => {
                const vis = Boolean(r.alwaysDiscovered || discovered.has(r.id));
                const act = r.id === selected.id;
                return `
                  <button type="button" data-region="${r.id}" style="cursor:pointer;text-align:left;padding:7px 9px;border-radius:8px;border:1px solid ${
                  act ? `${r.accent}cc` : 'rgba(148,163,184,0.18)'
                };background:${act ? 'rgba(15,38,62,0.75)' : 'rgba(10,20,36,0.55)'};color:#f0fdfa;font-family:inherit;display:flex;justify-content:space-between;align-items:center;font-size:10px;">
                    <span style="color:${vis ? '#f0fdfa' : '#64748b'};font-weight:${act ? '700' : '500'};">${vis ? r.name : '??? UNCHARTED'}</span>
                    <span style="font-size:8px;color:${vis ? r.accent : '#475569'};">${vis ? 'CHARTED' : 'FOG'}</span>
                  </button>
                `;
              }).join('')}
            </div>
          </div>
        </div>
      </div>
    `;

    this.card.querySelector('[data-action="close"]')?.addEventListener('click', () => this.close());
    this.card.querySelectorAll('[data-region]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this._selectedRegionId = btn.dataset.region;
        this._render();
      });
    });

    this._mount3DCanvas();
  }

  dispose() {
    this._stopLoop();
    this._renderer?.dispose();
    this._renderer = null;
    this.root?.remove();
  }
}
