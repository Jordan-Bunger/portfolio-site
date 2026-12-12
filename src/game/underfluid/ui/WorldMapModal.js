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
  WORLD_MAP_SCALE,
  computeWorldMilestones,
  getWorldMapRegions,
} from '../data/worldMapManifest.js';
import { ALL_DUNGEON_GRAPHS } from '../data/dungeonGraph.js';

const CHAMBER_TO_REGION_ID = Object.freeze({
  'l1-sanctuary-bowl': 'shallows',
  'l1-kelp-junction': 'shallows',
  'l1-sun-grotto': 'shallows',
  'l1-mid-hub': 'canyon',
  'l1-keystone-vault': 'canyon',
  'l1-thermal-cavern': 'canyon',
  'l1-relic-alcove': 'canyon',
  'l1-sentinel-vault': 'canyon',
  'l1-cathedral': 'cathedral',
  'l2-chasm-entry': 'chasm',
  'l2-twin-crossroads': 'chasm',
  'l2-sniper-gallery': 'chasm',
  'l2-west-relic-vault': 'chasm',
  'l2-sunken-pit': 'chasm',
  'l2-abyssal-basin': 'chasm',
  'l2-chasm-rest': 'chasm_rest',
  'l2-colonnade-bend': 'arbitral_sanctum',
  'l2-obsidian-shortcut': 'arbitral_sanctum',
  'l2-sanctum-antechamber': 'arbitral_sanctum',
  'l2-arbitral-sanctum': 'arbitral_sanctum',
});

const CAVE_REPLACED_REGIONS = new Set([
  'shallows',
  'canyon',
  'cathedral',
  'chasm',
  'chasm_rest',
  'arbitral_sanctum',
]);

function mapVec(arr) {
  // Center map visually around z = -355 so the full 777m Level 1 + Level 2 slice fits cleanly in frame
  return new THREE.Vector3(
    arr[0] * WORLD_MAP_SCALE,
    arr[1] * WORLD_MAP_SCALE,
    (arr[2] + 355) * WORLD_MAP_SCALE
  );
}

export class WorldMapModal {
  constructor({ onClose, onFastTravel, onSwitchHub } = {}) {
    this.callbacks = { onClose, onFastTravel, onSwitchHub };
    this.isOpen = false;
    this._snapshot = null;
    this._selectedRegionId = 'sanctuary';

    this._renderer = null;
    this._scene = null;
    this._camera = null;
    this._worldGroup = null;
    this._playerPin = null;
    this._rafId = null;
    this._dragMode = null; // null | 'orbit' | 'pan'
    this._lastX = 0;
    this._lastY = 0;
    this._yaw = 0.62;
    this._pitch = 0.56;
    this._dist = 16.2;
    this._target = new THREE.Vector3(0, -0.3, 0);
    this._autoOrbit = true;
    this._keysHeld = new Set();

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
    if (this._snapshot.activeRealm === 'nexus') {
      this._selectedRegionId = 'nexus';
    }
    this.isOpen = true;
    this.root.style.display = 'flex';
    this._keysHeld.clear();
    window.addEventListener('keydown', this._onKeyDown, { capture: true });
    window.addEventListener('keyup', this._onKeyUp, { capture: true });
    this._render();
    this._startLoop();
  }

  rotateBy(dx, dy = 0) {
    if (!this.isOpen) return;
    if (Number.isFinite(dx) && Math.abs(dx) > 1e-4) {
      this._yaw += dx;
      this._autoOrbit = false;
    }
    if (Number.isFinite(dy) && Math.abs(dy) > 1e-4) {
      this._pitch = THREE.MathUtils.clamp(this._pitch + dy, -0.18, 1.38);
      this._autoOrbit = false;
    }
  }

  zoomBy(delta) {
    if (!this.isOpen || !Number.isFinite(delta)) return;
    this._dist = THREE.MathUtils.clamp(this._dist + delta, 3.2, 28.0);
    this._autoOrbit = false;
  }

  panBy(rightAmt, forwardAmt, upAmt = 0) {
    if (!this.isOpen) return;
    const scale = Math.max(0.4, this._dist * 0.085);
    const rx = Math.cos(this._yaw);
    const rz = -Math.sin(this._yaw);
    const fx = -Math.sin(this._yaw);
    const fz = -Math.cos(this._yaw);
    this._target.x = THREE.MathUtils.clamp(
      this._target.x + (rx * rightAmt + fx * forwardAmt) * scale,
      -9.5,
      9.5
    );
    this._target.z = THREE.MathUtils.clamp(
      this._target.z + (rz * rightAmt + fz * forwardAmt) * scale,
      -10.5,
      10.5
    );
    this._target.y = THREE.MathUtils.clamp(this._target.y + upAmt * scale, -4.5, 5.5);
    this._autoOrbit = false;
  }

  resetCamera() {
    this._yaw = 0.62;
    this._pitch = 0.56;
    this._dist = 16.2;
    this._target.set(0, -0.3, 0);
    this._autoOrbit = true;
  }

  focusOnPlayer() {
    if (this._playerPin) {
      this._target.copy(this._playerPin.position);
      this._target.y -= 0.45;
      this._dist = 7.2;
      this._autoOrbit = false;
    } else {
      this.resetCamera();
    }
  }

  /**
   * Full Gamepad 3D Map Camera Control:
   *  - Right Stick: Orbit Yaw & Pitch
   *  - Left Stick:  Pan / Translate 3D camera target
   *  - LT / RT:     Smooth Zoom Out / Zoom In
   *  - R3:          Reset View
   */
  applyGamepadCamera(dt, { lookX = 0, lookY = 0, panX = 0, panZ = 0, lt = 0, rt = 0, reset = false } = {}) {
    if (!this.isOpen) return;
    if (reset) {
      this.resetCamera();
      return;
    }
    if (Math.abs(lookX) > 0.001 || Math.abs(lookY) > 0.001) {
      this.rotateBy(lookX * 1.45, lookY * 1.15);
    }
    if (Math.abs(panX) > 0.12 || Math.abs(panZ) > 0.12) {
      this.panBy(panX * dt * 6.5, panZ * dt * 6.5, 0);
    }
    if (lt > 0.1 || rt > 0.1) {
      this.zoomBy((lt - rt) * dt * 13.5);
    }
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.root.style.display = 'none';
    this._keysHeld.clear();
    window.removeEventListener('keydown', this._onKeyDown, { capture: true });
    window.removeEventListener('keyup', this._onKeyUp, { capture: true });
    this._stopLoop();
    this.callbacks.onClose?.();
  }

  _onKeyDown = (e) => {
    if (!this.isOpen) return;
    const code = e.code;
    if (
      code === 'KeyW' ||
      code === 'KeyA' ||
      code === 'KeyS' ||
      code === 'KeyD' ||
      code === 'KeyQ' ||
      code === 'KeyE'
    ) {
      this._keysHeld.add(code);
      this._autoOrbit = false;
      e.stopPropagation();
    } else if (code === 'Equal' || code === 'NumpadAdd') {
      this.zoomBy(-1.6);
      e.preventDefault();
      e.stopPropagation();
    } else if (code === 'Minus' || code === 'NumpadSubtract') {
      this.zoomBy(1.6);
      e.preventDefault();
      e.stopPropagation();
    } else if (code === 'KeyR') {
      this.resetCamera();
      e.preventDefault();
      e.stopPropagation();
    } else if (code === 'KeyF') {
      this.focusOnPlayer();
      e.preventDefault();
      e.stopPropagation();
    }
  };

  _onKeyUp = (e) => {
    this._keysHeld.delete(e.code);
  };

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

    canvas.oncontextmenu = (e) => e.preventDefault();
    canvas.onpointerdown = (e) => {
      this._dragMode = e.button === 2 || e.button === 1 || e.shiftKey ? 'pan' : 'orbit';
      this._lastX = e.clientX;
      this._lastY = e.clientY;
      this._autoOrbit = false;
      canvas.style.cursor = this._dragMode === 'pan' ? 'move' : 'grabbing';
    };
    canvas.onwheel = (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.zoomBy(Math.sign(e.deltaY) * 1.35);
    };
    window.addEventListener('pointerup', this._onUp);
    window.addEventListener('pointermove', this._onMove);

    this._rebuildWorldMesh();
  }

  _onUp = () => {
    this._dragMode = null;
    if (this._renderer?.domElement) this._renderer.domElement.style.cursor = 'grab';
  };

  _onMove = (e) => {
    if (!this._dragMode || !this.isOpen) return;
    const dx = e.clientX - this._lastX;
    const dy = e.clientY - this._lastY;
    this._lastX = e.clientX;
    this._lastY = e.clientY;
    if (this._dragMode === 'orbit') {
      this._yaw += dx * 0.011;
      this._pitch = THREE.MathUtils.clamp(this._pitch + dy * 0.0085, -0.18, 1.38);
    } else if (this._dragMode === 'pan') {
      this.panBy(-dx * 0.018, dy * 0.018, 0);
    }
  };

  _rebuildWorldMesh() {
    if (!this._scene) return;
    if (this._worldGroup) {
      this._scene.remove(this._worldGroup);
      this._worldGroup = null;
    }

    const snap = this._snapshot || {};
    const includeAct3 = Boolean(snap.includeAct3);
    const regions = getWorldMapRegions({ includeAct3, includeNexus: true });
    const discovered = new Set(snap.discoveredZones || ['sanctuary', 'shallows']);
    discovered.add('sanctuary');
    discovered.add('shallows');
    if (snap.state?.nexusUnlocked) discovered.add('nexus');

    const group = new THREE.Group();
    const regionCenters = new Map();
    const regionVisitedMap = new Map();

    // Subtle spatial reference grid beneath the miniature world
    const grid = new THREE.GridHelper(18, 18, 0x334155, 0x1e293b);
    grid.position.y = -1.6;
    group.add(grid);

    for (const r of regions) {
      const visited = Boolean(
        r.alwaysDiscovered ||
          discovered.has(r.id) ||
          (r.id === 'nexus' && snap.state?.nexusUnlocked)
      );
      regionVisitedMap.set(r.id, visited);
      const selected = r.id === this._selectedRegionId;
      const pos = mapVec(r.worldPos);
      regionCenters.set(r.id, pos);

      // Regions represented by real 3D Cave Chambers & Tunnels skip legacy box placeholders
      if (CAVE_REPLACED_REGIONS.has(r.id)) {
        if (selected) {
          const selRing = new THREE.Mesh(
            new THREE.TorusGeometry(0.62, 0.045, 6, 32),
            new THREE.MeshBasicMaterial({ color: 0xfde047 })
          );
          selRing.rotation.x = Math.PI * 0.5;
          selRing.position.copy(pos);
          group.add(selRing);
        }
        continue;
      }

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
        geo = new THREE.OctahedronGeometry(sx * 0.46, 0);
      } else {
        geo = new THREE.BoxGeometry(sx, sy, sz);
      }

      const mat = visited
        ? new THREE.MeshStandardMaterial({
            color: r.colorHex,
            emissive: r.colorHex,
            emissiveIntensity: selected ? 0.95 : r.isPocketRealm ? 0.72 : 0.45,
            transparent: true,
            opacity: selected ? 0.88 : r.isPocketRealm ? 0.78 : 0.52,
            roughness: 0.32,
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

      // Floating crystalline orbital halo around The Crystalline Nexus pocket realm
      if (r.isPocketRealm) {
        const nexusHalo = new THREE.Mesh(
          new THREE.TorusGeometry(sx * 0.76, 0.035, 8, 42),
          new THREE.MeshBasicMaterial({
            color: visited ? 0xc084fc : 0x475569,
            transparent: true,
            opacity: visited ? 0.8 : 0.32,
          })
        );
        nexusHalo.rotation.x = Math.PI * 0.38;
        nexusHalo.position.copy(pos);
        group.add(nexusHalo);
      }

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

    // Phase 8C: Miniature Holographic 3D Cave Dungeons (Chambers, Curving Tunnels, Gates, Keys, Pylons & Secrets!)
    const collectedKeys = new Set(snap.state?.collectedKeys || []);
    const activatedPylons = new Set(snap.state?.activatedPylons || []);
    const unlockedGates = new Set(snap.state?.unlockedGates || []);
    const brokenSecrets = new Set(snap.state?.brokenSecrets || []);

    for (const graph of ALL_DUNGEON_GRAPHS) {
      const chamberPosMap = new Map();

      // 1. Sculpted 3D Cave Chambers (ellipsoids) colored by biome & fog-of-war discovery
      for (const ch of graph.chambers) {
        const regId = CHAMBER_TO_REGION_ID[ch.id] || (graph.zone === 2 ? 'chasm' : 'shallows');
        const visited = Boolean(regionVisitedMap.get(regId));
        const selected = regId === this._selectedRegionId;
        const pos = mapVec(ch.center);
        chamberPosMap.set(ch.id, { pos, visited });

        const chCol = new THREE.Color(ch.accent || (graph.zone === 2 ? '#a855f7' : '#22d3ee'));
        const chGeo = new THREE.SphereGeometry(1.0, 12, 8);
        const chMat = visited
          ? new THREE.MeshStandardMaterial({
              color: chCol,
              emissive: chCol,
              emissiveIntensity: selected ? 0.95 : 0.5,
              transparent: true,
              opacity: selected ? 0.86 : 0.6,
              roughness: 0.32,
              flatShading: true,
            })
          : new THREE.MeshBasicMaterial({
              color: 0x475569,
              wireframe: true,
              transparent: true,
              opacity: selected ? 0.65 : 0.25,
            });
        const mesh = new THREE.Mesh(chGeo, chMat);
        mesh.position.copy(pos);
        mesh.scale.set(
          Math.max(0.18, ch.rx * WORLD_MAP_SCALE * 1.15),
          Math.max(0.14, ch.ry * WORLD_MAP_SCALE * 1.15),
          Math.max(0.18, ch.rz * WORLD_MAP_SCALE * 1.15)
        );
        group.add(mesh);

        if (selected) {
          const halo = new THREE.Mesh(
            new THREE.TorusGeometry(Math.max(ch.rx, ch.rz) * WORLD_MAP_SCALE * 1.25, 0.025, 6, 20),
            new THREE.MeshBasicMaterial({ color: 0xfde047 })
          );
          halo.rotation.x = Math.PI * 0.5;
          halo.position.copy(pos);
          group.add(halo);
        }
      }

      // 2. Winding Curving Cave Tunnels (real CatmullRomCurve3 miniature tubes!)
      for (const tun of graph.tunnels) {
        const isSecret = Boolean(tun.secretWallId);
        const secretBroken = isSecret && brokenSecrets.has(tun.secretWallId);
        if (isSecret && !secretBroken) continue; // Keep secret passages hidden on map until shattered!

        const fromInfo = chamberPosMap.get(tun.from);
        const toInfo = chamberPosMap.get(tun.to);
        const anyVisited = Boolean(fromInfo?.visited || toInfo?.visited);
        const gateLocked = Boolean(tun.gateId && !unlockedGates.has(tun.gateId));

        const pts = [
          ...(fromInfo ? [fromInfo.pos] : []),
          ...tun.points.map((p) => mapVec(p)),
          ...(toInfo ? [toInfo.pos] : []),
        ];
        if (pts.length < 2) continue;
        const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.35);
        const tubeGeo = new THREE.TubeGeometry(
          curve,
          Math.max(8, pts.length * 4),
          Math.max(0.055, tun.radius * WORLD_MAP_SCALE * 0.9),
          6,
          false
        );
        const tubeColor = isSecret
          ? 0xfbbf24
          : gateLocked
          ? 0xf43f5e
          : anyVisited
          ? graph.zone === 2
            ? 0xa855f7
            : 0x38bdf8
          : 0x334155;
        const tubeMat = new THREE.MeshBasicMaterial({
          color: tubeColor,
          transparent: true,
          opacity: isSecret ? 0.9 : anyVisited ? 0.72 : 0.28,
          wireframe: !anyVisited && !isSecret,
        });
        group.add(new THREE.Mesh(tubeGeo, tubeMat));
      }

      // 3. Locked / Unlocked Cave Gate Rings
      for (const g of graph.gates || []) {
        const isOpen = unlockedGates.has(g.id);
        const gPos = mapVec(g.pos);
        const gateRing = new THREE.Mesh(
          new THREE.TorusGeometry(0.18, 0.045, 6, 16),
          new THREE.MeshBasicMaterial({ color: isOpen ? 0x34d399 : 0xf43f5e })
        );
        gateRing.position.copy(gPos);
        group.add(gateRing);
      }

      // 4. Uncollected Key Relic Beacons (glowing gold diamonds)
      for (const k of graph.keys || []) {
        if (collectedKeys.has(k.id)) continue;
        const kPos = mapVec(k.pos);
        const keyPin = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.19, 0),
          new THREE.MeshBasicMaterial({ color: 0xfde047 })
        );
        keyPin.position.set(kPos.x, kPos.y + 0.32, kPos.z);
        group.add(keyPin);
      }

      // 5. Resonance Pylon Beacons + Conduit Arcs (Level 2 Twin-Fault Puzzle!)
      for (const py of graph.pylons || []) {
        const active = activatedPylons.has(py.id);
        const pPos = mapVec(py.pos);
        const pyPin = new THREE.Mesh(
          new THREE.CylinderGeometry(0.06, 0.14, 0.42, 6),
          new THREE.MeshBasicMaterial({ color: active ? 0x5eead4 : py.colorHex || 0xfbbf24 })
        );
        pyPin.position.set(pPos.x, pPos.y + 0.3, pPos.z);
        group.add(pyPin);

        const targetGate = (graph.gates || []).find((g) => g.id === py.gateId);
        if (targetGate) {
          const gPos = mapVec(targetGate.pos);
          const mid = pPos.clone().lerp(gPos, 0.5);
          mid.y += 0.45;
          const arcPts = new THREE.QuadraticBezierCurve3(pPos, mid, gPos).getPoints(14);
          const arcLine = new THREE.Line(
            new THREE.BufferGeometry().setFromPoints(arcPts),
            new THREE.LineBasicMaterial({
              color: active ? 0x5eead4 : 0x64748b,
              transparent: true,
              opacity: active ? 0.88 : 0.34,
            })
          );
          group.add(arcLine);
        }
      }
    }

    // Interconnecting high-level links (Sanctuary -> Shallows, Cathedral Rift Seal, Droste Shortcut & Nexus Conduit)
    for (const link of WORLD_MAP_LINKS) {
      if (link.kind === 'path' && CAVE_REPLACED_REGIONS.has(link.from) && CAVE_REPLACED_REGIONS.has(link.to)) {
        continue; // Replaced by exact curving 3D cave tunnels!
      }
      const a = regionCenters.get(link.from);
      const b = regionCenters.get(link.to);
      if (!a || !b) continue;
      if (link.kind === 'shortcut' && !snap.chasmShortcutUnlocked) continue;
      const color =
        link.kind === 'conduit'
          ? snap.state?.nexusUnlocked
            ? 0xc084fc
            : 0x475569
          : link.kind === 'shortcut'
          ? 0x5eead4
          : link.kind === 'seal'
          ? snap.zone2Unlocked
            ? 0xfbbf24
            : 0xf43f5e
          : 0x64748b;
      const mid = a.clone().lerp(b, 0.5);
      if (link.kind === 'shortcut') mid.y += 2.6;
      if (link.kind === 'conduit') mid.y += 1.6;
      const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
      const pts = curve.getPoints(20);
      const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
      const lineMat =
        link.kind === 'conduit'
          ? new THREE.LineDashedMaterial({
              color,
              dashSize: 0.28,
              gapSize: 0.18,
              transparent: true,
              opacity: snap.state?.nexusUnlocked ? 0.88 : 0.32,
            })
          : new THREE.LineBasicMaterial({
              color,
              transparent: true,
              opacity: link.kind === 'shortcut' ? 0.92 : 0.6,
            });
      const line = new THREE.Line(lineGeo, lineMat);
      if (link.kind === 'conduit') line.computeLineDistances();
      group.add(line);
    }

    // Live Pulsing Player Beacon (placed cleanly on Nexus node when inside Crystalline Nexus!)
    if (snap.activeRealm === 'nexus' && regionCenters.has('nexus')) {
      const nPos = regionCenters.get('nexus');
      const pin = new THREE.Mesh(
        new THREE.ConeGeometry(0.26, 0.76, 4),
        new THREE.MeshBasicMaterial({ color: 0x5eead4 })
      );
      pin.rotation.x = Math.PI;
      pin.position.set(nPos.x, nPos.y + 1.05, nPos.z);
      group.add(pin);
      this._playerPin = pin;
    } else if (snap.playerPos && snap.activeRealm !== 'tutorial') {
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

    // Live Boss Beacons (crimson octahedrons above undefeated bosses)
    for (const b of snap.bosses || []) {
      if (!b?.alive || !b.position) continue;
      const bPos = mapVec([b.position.x, b.position.y, b.position.z]);
      const bossPin = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.28, 0),
        new THREE.MeshBasicMaterial({ color: 0xf43f5e })
      );
      bossPin.position.set(bPos.x, bPos.y + 0.7, bPos.z);
      group.add(bossPin);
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
      // Smooth KB WASD / Q-E translation while map is open
      const kbRight = (this._keysHeld.has('KeyD') ? 1 : 0) - (this._keysHeld.has('KeyA') ? 1 : 0);
      const kbFwd = (this._keysHeld.has('KeyW') ? 1 : 0) - (this._keysHeld.has('KeyS') ? 1 : 0);
      const kbUp = (this._keysHeld.has('KeyE') ? 1 : 0) - (this._keysHeld.has('KeyQ') ? 1 : 0);
      if (kbRight !== 0 || kbFwd !== 0 || kbUp !== 0) {
        this.panBy(kbRight * 0.11, kbFwd * 0.11, kbUp * 0.09);
      }
      if (!this._dragMode && this._autoOrbit) this._yaw += 0.0035;
      const dist = this._dist;
      if (this._camera) {
        this._camera.position.set(
          this._target.x + Math.sin(this._yaw) * Math.cos(this._pitch) * dist,
          this._target.y + Math.sin(this._pitch) * dist + 0.6,
          this._target.z + Math.cos(this._yaw) * Math.cos(this._pitch) * dist
        );
        this._camera.lookAt(this._target);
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
    const includeAct3 = Boolean(snap.includeAct3);
    const regions = getWorldMapRegions({ includeAct3, includeNexus: true });
    const discovered = new Set(snap.discoveredZones || ['sanctuary', 'shallows']);
    discovered.add('sanctuary');
    discovered.add('shallows');
    const nexusUnlocked = Boolean(snap.state?.nexusUnlocked);
    if (nexusUnlocked) discovered.add('nexus');

    const visitedCount = regions.filter((r) => r.alwaysDiscovered || discovered.has(r.id)).length;
    const milestones = computeWorldMilestones(snap.state || {}, { includeAct3 });
    const doneMs = milestones.filter((m) => m.done).length;
    const selected = regions.find((r) => r.id === this._selectedRegionId) || regions[0];
    this._selectedRegionId = selected.id;
    const selVisited = Boolean(
      selected.alwaysDiscovered ||
        discovered.has(selected.id) ||
        (selected.id === 'nexus' && nexusUnlocked)
    );
    const isPad = snap.activeDevice === 'gamepad';
    const canFastTravel = Boolean(
      selVisited &&
        !snap.bossLocked &&
        snap.activeRealm !== 'tutorial' &&
        (selected.id === 'nexus' ? snap.activeRealm !== 'nexus' : true)
    );

    this.card.innerHTML = `
      <!-- Expedition Hub Top Switcher -->
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 18px;border-bottom:1px solid rgba(192,132,252,0.22);background:rgba(2,10,18,0.94);flex-wrap:wrap;">
        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
          <span style="font-size:9px;letter-spacing:0.14em;color:#64748b;margin-right:4px;">EXPEDITION HUB</span>
          <button type="button" data-hub-switch="map" data-active="true" style="cursor:pointer;padding:4px 10px;border-radius:999px;border:1px solid rgba(192,132,252,0.85);background:rgba(88,28,135,0.45);color:#f0fdfa;font-family:inherit;font-size:9px;font-weight:700;">&#9678; 3D MAP</button>
          <button type="button" data-hub-switch="objectives" style="cursor:pointer;padding:4px 10px;border-radius:999px;border:1px solid rgba(250,204,21,0.4);background:rgba(15,23,42,0.65);color:#cbd5e1;font-family:inherit;font-size:9px;font-weight:700;">&#10022; OBJECTIVES</button>
          <button type="button" data-hub-switch="codex" style="cursor:pointer;padding:4px 10px;border-radius:999px;border:1px solid rgba(56,189,248,0.35);background:rgba(15,23,42,0.65);color:#cbd5e1;font-family:inherit;font-size:9px;font-weight:700;">&#9672; CODEX</button>
          <button type="button" data-hub-switch="loadout" style="cursor:pointer;padding:4px 10px;border-radius:999px;border:1px solid rgba(52,211,153,0.35);background:rgba(15,23,42,0.65);color:#cbd5e1;font-family:inherit;font-size:9px;font-weight:700;">&#11041; LOADOUT</button>
          ${
            nexusUnlocked
              ? `<button type="button" data-hub-switch="nexus" style="cursor:pointer;padding:4px 10px;border-radius:999px;border:1px solid rgba(94,234,212,0.52);background:rgba(6,78,59,0.55);color:#a7f3d0;font-family:inherit;font-size:9px;font-weight:700;">&#10022; ${
                  snap.activeRealm === 'nexus' ? 'IN NEXUS' : 'ENTER NEXUS'
                }</button>`
              : ''
          }
        </div>
        <span style="font-size:9px;color:#64748b;">${isPad ? 'D-Pad Select · LS Pan · RS Orbit · LT/RT Zoom · R3 Reset · A Travel · B Close' : 'L-Drag Orbit · R-Drag/WASD Pan · Wheel Zoom · F Player · R Reset · Esc Close'}</span>
      </div>

      <!-- Header -->
      <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;padding:12px 18px;border-bottom:1px solid rgba(192,132,252,0.24);background:rgba(4,12,24,0.86);">
        <div>
          <div style="font-size:10px;letter-spacing:0.18em;color:#c084fc;">3D GLOBAL WORLD ATLAS // INTERCONNECTED BASIN, CHASM &amp; NEXUS</div>
          <div style="font-size:12px;color:#f0fdfa;margin-top:2px;">
            <strong>${visitedCount}/${regions.length} REGIONS CHARTED</strong>
            <span style="color:#5eead4;"> &middot; ${doneMs}/${milestones.length} MILESTONES COMPLETE</span>
          </div>
        </div>
        <button type="button" data-action="close" style="cursor:pointer;padding:6px 14px;border-radius:8px;border:1px solid rgba(94,234,212,0.72);background:rgba(13,148,136,0.3);color:#f0fdfa;font-family:inherit;font-size:10px;font-weight:700;">
          ${isPad ? 'CLOSE [B]' : 'CLOSE [M / ESC]'}
        </button>
      </div>

      <!-- Body -->
      <div style="display:grid;grid-template-columns:minmax(360px,1.45fr) minmax(270px,0.95fr);flex:1;min-height:0;overflow:hidden;">
        <!-- 3D Miniature Map Viewport -->
        <div style="position:relative;border-right:1px solid rgba(148,163,184,0.16);background:radial-gradient(circle at 50% 45%, rgba(16,28,54,0.68), rgba(3,8,18,0.96));display:flex;flex-direction:column;">
          <div data-el="world-map-3d" style="flex:1;min-height:300px;"></div>
          <!-- Floating 3D Camera Controls Toolbar -->
          <div style="position:absolute;top:10px;right:10px;display:flex;gap:5px;z-index:4;">
            <button type="button" data-map-cam="zoom-in" title="Zoom In (+ / RT)" style="cursor:pointer;padding:4px 8px;border-radius:6px;border:1px solid rgba(148,163,184,0.35);background:rgba(4,12,24,0.82);color:#e2e8f0;font-family:inherit;font-size:11px;font-weight:700;">+</button>
            <button type="button" data-map-cam="zoom-out" title="Zoom Out (- / LT)" style="cursor:pointer;padding:4px 8px;border-radius:6px;border:1px solid rgba(148,163,184,0.35);background:rgba(4,12,24,0.82);color:#e2e8f0;font-family:inherit;font-size:11px;font-weight:700;">&minus;</button>
            <button type="button" data-map-cam="focus-player" title="Center on Player (F)" style="cursor:pointer;padding:4px 8px;border-radius:6px;border:1px solid rgba(94,234,212,0.45);background:rgba(4,18,28,0.85);color:#5eead4;font-family:inherit;font-size:9px;font-weight:700;">&#9678; YOU</button>
            <button type="button" data-map-cam="reset" title="Reset View (R / R3)" style="cursor:pointer;padding:4px 8px;border-radius:6px;border:1px solid rgba(192,132,252,0.45);background:rgba(16,12,32,0.85);color:#e9d5ff;font-family:inherit;font-size:9px;font-weight:700;">&#8634; RESET</button>
          </div>
          <div style="padding:10px 14px;border-top:1px solid rgba(148,163,184,0.16);background:rgba(4,12,24,0.88);display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;">
            <div style="flex:1;min-width:210px;">
              <div style="font-size:11px;font-weight:700;color:${selVisited ? selected.accent : '#64748b'};">
                ${selVisited ? selected.name : '??? UNCHARTED REGION'} <span style="font-size:9px;color:#94a3b8;">&middot; ${selected.zoneLabel}</span>
              </div>
              <div style="font-size:10px;color:#cbd5e1;margin-top:2px;">
                ${selVisited ? selected.desc : 'Explore further into the interconnected world to chart this sector.'}
              </div>
            </div>
            <div style="display:flex;flex-direction:column;align-items:flex-end;gap:5px;">
              ${
                canFastTravel
                  ? `<button type="button" data-action="fast-travel" data-region-id="${selected.id}"${
                      this._justSelectedRegion ? ' data-autofocus="true"' : ''
                    } style="cursor:pointer;padding:7px 14px;border-radius:8px;border:1px solid rgba(94,234,212,0.88);background:linear-gradient(135deg,rgba(13,148,136,0.48),rgba(6,182,212,0.36));color:#ffffff;font-family:inherit;font-size:10px;font-weight:700;letter-spacing:0.08em;box-shadow:0 0 18px rgba(34,211,238,0.28);">&#9889; FAST TRAVEL${isPad ? ' [A]' : ''}</button>`
                  : snap.bossLocked
                  ? `<span style="font-size:9px;color:#fb7185;font-weight:700;">&#9888; FAST TRAVEL LOCKED IN BOSS ARENA</span>`
                  : selected.id === 'nexus' && snap.activeRealm === 'nexus'
                  ? `<span style="font-size:9px;color:#5eead4;font-weight:700;">&#9679; CURRENT LOCATION</span>`
                  : !selVisited
                  ? `<span style="font-size:9px;color:#64748b;">CHART SECTOR TO UNLOCK FAST TRAVEL</span>`
                  : ''
              }
              <span style="font-size:8px;color:#64748b;">${isPad ? 'RS ORBIT · LS PAN · LT/RT ZOOM' : 'L-DRAG ORBIT · R-DRAG/WASD PAN · WHEEL ZOOM'} &middot; &#9660; YOU &middot; &#9670; KEY/PYLON &middot; &#9711; GATE</span>
            </div>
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
            <div style="font-size:9px;letter-spacing:0.14em;color:#7dd3fc;font-weight:700;margin-bottom:6px;">FAST TRAVEL &amp; SECTORS</div>
            <div style="display:flex;flex-direction:column;gap:5px;">
              ${regions
                .map((r) => {
                  const vis = Boolean(
                    r.alwaysDiscovered ||
                      discovered.has(r.id) ||
                      (r.id === 'nexus' && nexusUnlocked)
                  );
                  const act = r.id === selected.id;
                  return `
                  <button type="button" data-region="${r.id}" style="cursor:pointer;text-align:left;padding:7px 9px;border-radius:8px;border:1px solid ${
                    act ? `${r.accent}cc` : 'rgba(148,163,184,0.18)'
                  };background:${act ? 'rgba(15,38,62,0.75)' : 'rgba(10,20,36,0.55)'};color:#f0fdfa;font-family:inherit;display:flex;justify-content:space-between;align-items:center;font-size:10px;">
                    <span style="color:${vis ? '#f0fdfa' : '#64748b'};font-weight:${act ? '700' : '500'};">${
                      r.isPocketRealm ? '&#10022; ' : ''
                    }${vis ? r.name : '??? UNCHARTED'}</span>
                    <span style="font-size:8px;color:${vis ? r.accent : '#475569'};">${
                      vis ? (r.isPocketRealm ? 'HUB' : 'CHARTED') : 'FOG'
                    }</span>
                  </button>
                `;
                })
                .join('')}
            </div>
          </div>
        </div>
      </div>
    `;

    this._justSelectedRegion = false;

    this.card.querySelector('[data-action="close"]')?.addEventListener('click', () => this.close());
    this.card.querySelectorAll('[data-map-cam]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const op = btn.dataset.mapCam;
        if (op === 'zoom-in') this.zoomBy(-2.2);
        else if (op === 'zoom-out') this.zoomBy(2.2);
        else if (op === 'focus-player') this.focusOnPlayer();
        else if (op === 'reset') this.resetCamera();
      });
    });
    this.card.querySelectorAll('[data-hub-switch]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const dest = btn.dataset.hubSwitch;
        if (dest !== 'map') this.callbacks.onSwitchHub?.(dest);
      });
    });
    this.card.querySelector('[data-action="fast-travel"]')?.addEventListener('click', (e) => {
      const targetId = e.currentTarget.dataset.regionId;
      if (targetId) {
        this.callbacks.onFastTravel?.(targetId);
        this.close();
      }
    });
    this.card.querySelectorAll('[data-region]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this._selectedRegionId = btn.dataset.region;
        this._justSelectedRegion = true;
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
