/**
 * SpatialNavPrompts — 3D-Embedded Plain-Text Navigational Signposts
 *
 * Displays 2-3 contextually ranked "Where to Go Next" destinations powered by
 * Personalized Hypergraph PageRank + live crowd telemetry + exploration novelty.
 *
 * Architecture:
 * - Renders subtle rotating 3D octahedral beacons + faint tether filaments inside
 *   its own transparent Three.js scene/camera (rendered by SceneManager before Bloom,
 *   just like GlobalNavDock — works across all 13 scenes including Home without ever
 *   leaking into HomeCube's off-screen portal render targets).
 * - Projects crisp plain-text clickable labels anchored directly to the 3D beacons,
 *   showing destination name, 1-line description, and hover PPR trail provenance.
 */

import * as THREE from 'three';
import '../styles/spatial-nav-prompts.css';
import { audioEngine, NOTE_FREQUENCIES } from '../services/audioEngine.js';

const SHARED_BEACON_GEO = new THREE.OctahedronGeometry(0.085, 0);
const SHARED_BEACON_EDGES = new THREE.EdgesGeometry(SHARED_BEACON_GEO);

export class SpatialNavPrompts {
  constructor({ onSelectDestination, onOpenCommandPalette } = {}) {
    this.onSelectDestination = typeof onSelectDestination === 'function' ? onSelectDestination : null;
    this.onOpenCommandPalette = typeof onOpenCommandPalette === 'function' ? onOpenCommandPalette : null;

    this.scene = new THREE.Scene();
    this.viewportWidth = Math.max(window.innerWidth, 1);
    this.viewportHeight = Math.max(window.innerHeight, 1);
    this.camera = new THREE.PerspectiveCamera(
      50,
      this.viewportWidth / this.viewportHeight,
      0.1,
      40
    );
    this.camera.position.set(0, 0, 8);
    this.camera.lookAt(0, 0, 0);

    this.rootGroup = new THREE.Group();
    this.scene.add(this.rootGroup);

    this.items = []; // { dest, group, mesh, mat, edgeMat, filament, filamentMat, anchorEl, hoverBlend }
    this.destinations = [];
    // Calm progressive disclosure default: collapsed on all viewports until 1-click expanded
    this.collapsed = true;
    this._hoveredIndex = -1;
    this._projVec = new THREE.Vector3();
    this._worldPos = new THREE.Vector3();

    this._buildOverlayDOM();
  }

  _buildOverlayDOM() {
    this.layerEl = document.createElement('div');
    this.layerEl.className = 'spatial-nav-layer';
    this.layerEl.setAttribute('aria-label', 'Recommended next destinations');

    this.headerEl = document.createElement('div');
    this.headerEl.className = 'spatial-nav-header';
    this.headerEl.innerHTML = `
      <button type="button" class="spatial-nav-toggle" data-action="toggle-prompts" aria-expanded="false" title="Toggle 3D Where-To-Go-Next Signposts">
        <span class="spatial-nav-toggle__dot" aria-hidden="true"></span>
        <span data-toggle-label>Next Trails ▸</span>
      </button>
      <button type="button" class="spatial-nav-cmd-btn" data-action="open-cmd" title="Open Natural-Language Navigator (Ctrl+K / ⌘K)">⌘K</button>
    `;

    this.headerEl.querySelector('[data-action="toggle-prompts"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.setCollapsed(!this.collapsed);
    });
    this.headerEl.querySelector('[data-action="open-cmd"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.onOpenCommandPalette?.();
    });

    this.promptsContainer = document.createElement('div');
    this.promptsContainer.className = 'spatial-nav-prompts';

    this.layerEl.appendChild(this.headerEl);
    this.layerEl.appendChild(this.promptsContainer);
    document.body.appendChild(this.layerEl);

    this._onDocClick = (e) => {
      if (this.collapsed) return;
      if (!this._isPopoverMode()) return;
      if (!this.layerEl.contains(e.target)) {
        this.setCollapsed(true);
      }
    };
    window.addEventListener('click', this._onDocClick);

    this._syncCollapsedUI();
  }

  _isPopoverMode() {
    return this.viewportWidth < 1040;
  }

  setCollapsed(collapsed) {
    this.collapsed = Boolean(collapsed);
    this._syncCollapsedUI();
    if (!this.collapsed) {
      this._positionHeaderAndLabels();
    }
  }

  _syncCollapsedUI() {
    const isPopover = this._isPopoverMode();
    this.layerEl.classList.toggle('is-collapsed', this.collapsed);
    this.layerEl.classList.toggle('is-popover-mode', isPopover);
    this.rootGroup.visible = !this.collapsed && !isPopover;
    const toggleBtn = this.headerEl?.querySelector('[data-action="toggle-prompts"]');
    toggleBtn?.setAttribute('aria-expanded', String(!this.collapsed));
    const lbl = this.headerEl?.querySelector('[data-toggle-label]');
    if (lbl) {
      lbl.textContent = this.collapsed ? 'Next Trails ▸' : 'Next Trails ▾';
    }
  }

  _clearBeacons() {
    while (this.items.length > 0) {
      const it = this.items.pop();
      this.rootGroup.remove(it.group);
      it.mat.dispose();
      it.edgeMat.dispose();
      it.filamentGeo.dispose();
      it.filamentMat.dispose();
    }
    this.promptsContainer.innerHTML = '';
    this._hoveredIndex = -1;
  }

  setDestinations(destinations = []) {
    this.destinations = (destinations || []).slice(0, 3);
    this._clearBeacons();

    const slots = this._computeBeaconWorldSlots(this.destinations.length);

    this.destinations.forEach((dest, idx) => {
      const pos = slots[idx];
      const accent = new THREE.Color(dest.accent || '#38bdf8');

      const group = new THREE.Group();
      group.position.copy(pos);

      const mat = new THREE.MeshBasicMaterial({
        color: accent.clone(),
        transparent: true,
        opacity: 0.78,
        toneMapped: false,
      });
      const mesh = new THREE.Mesh(SHARED_BEACON_GEO, mat);
      group.add(mesh);

      const edgeMat = new THREE.LineBasicMaterial({
        color: accent.clone().multiplyScalar(1.35),
        transparent: true,
        opacity: 0.85,
        toneMapped: false,
      });
      const edges = new THREE.LineSegments(SHARED_BEACON_EDGES, edgeMat);
      edges.scale.setScalar(1.25);
      group.add(edges);

      // Subtle 3D leader tether pointing right toward the plain-text prompt
      const filamentGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0.12, 0, 0),
        new THREE.Vector3(0.42, 0, 0),
      ]);
      const filamentMat = new THREE.LineBasicMaterial({
        color: accent.clone(),
        transparent: true,
        opacity: 0.45,
      });
      const filament = new THREE.Line(filamentGeo, filamentMat);
      group.add(filament);

      this.rootGroup.add(group);

      // Plain-text floating clickable prompt anchored directly to the 3D beacon
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'spatial-nav-prompt';
      el.style.setProperty('--prompt-accent', dest.accent || '#38bdf8');
      el.innerHTML = `
        <span class="spatial-nav-prompt__title">→ ${dest.title}</span>
        <span class="spatial-nav-prompt__desc">${dest.shortDesc}</span>
        <span class="spatial-nav-prompt__meta">${dest.reason}</span>
      `;

      el.addEventListener('mouseenter', () => {
        this._hoveredIndex = idx;
        el.classList.add('is-hovered');
        audioEngine.playNote(NOTE_FREQUENCIES.PORTAL * (0.94 + idx * 0.06));
      });
      el.addEventListener('mouseleave', () => {
        if (this._hoveredIndex === idx) this._hoveredIndex = -1;
        el.classList.remove('is-hovered');
      });
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        audioEngine.unlock();
        audioEngine.playNote(NOTE_FREQUENCIES.PORTAL, { fromGesture: true });
        if (this._isPopoverMode()) {
          this.setCollapsed(true);
        }
        this.onSelectDestination?.(dest);
      });

      this.promptsContainer.appendChild(el);

      this.items.push({
        dest,
        group,
        mesh,
        mat,
        edgeMat,
        filamentGeo,
        filamentMat,
        anchorEl: el,
        basePos: pos.clone(),
        hoverBlend: 0,
      });
    });

    this._positionHeaderAndLabels();
  }

  _computeBeaconWorldSlots(count) {
    const dist = this.camera.position.z;
    const halfH = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) * dist;
    const aspect = Math.max(this.viewportWidth / Math.max(this.viewportHeight, 1), 0.35);
    const halfW = halfH * aspect;

    // Anchor cleanly along the open mid-left margin (y ≈ 44%, 53%, 62% of viewport)
    // clear of top header, FavoriteQuasicrystal (32%), SoundProof portal (68%), and Spacetime bar (92%)
    const anchorX = -halfW * 0.91;
    const stepY = halfH * 0.24;
    const baseY = halfH * 0.14;

    const slots = [];
    for (let i = 0; i < count; i += 1) {
      slots.push(new THREE.Vector3(anchorX, baseY - i * stepY, 0));
    }
    return slots;
  }

  resize(width, height) {
    this.viewportWidth = Math.max(width || window.innerWidth, 1);
    this.viewportHeight = Math.max(height || window.innerHeight, 1);
    this.camera.aspect = this.viewportWidth / this.viewportHeight;
    this.camera.updateProjectionMatrix();

    const slots = this._computeBeaconWorldSlots(this.items.length);
    this.items.forEach((it, idx) => {
      if (slots[idx]) {
        it.basePos.copy(slots[idx]);
        it.group.position.copy(slots[idx]);
      }
    });
    this._syncCollapsedUI();
    this._positionHeaderAndLabels();
  }

  _positionHeaderAndLabels() {
    if (!this.layerEl) return;
    const isPopover = this._isPopoverMode();

    if (this.collapsed || isPopover) {
      for (const it of this.items) {
        it.anchorEl.style.transform = '';
      }
      return;
    }

    this.camera.updateMatrixWorld();
    const w = this.viewportWidth;
    const h = this.viewportHeight;

    for (const it of this.items) {
      it.group.getWorldPosition(this._worldPos);
      this._projVec.set(this._worldPos.x + 0.46, this._worldPos.y, this._worldPos.z);
      this._projVec.project(this.camera);
      const x = (this._projVec.x * 0.5 + 0.5) * w;
      const y = (-this._projVec.y * 0.5 + 0.5) * h;
      it.anchorEl.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(0, -50%)`;
    }
  }

  update(rawDeltaTime, elapsedTime = 0) {
    if (this.collapsed || this._isPopoverMode() || this.items.length === 0) return;
    const dt = Math.min(Math.max(rawDeltaTime || 0.016, 0.004), 0.06);

    for (let i = 0; i < this.items.length; i += 1) {
      const it = this.items[i];
      const isHov = i === this._hoveredIndex;
      it.hoverBlend += ((isHov ? 1 : 0) - it.hoverBlend) * Math.min(1, dt * 11);

      const bob = Math.sin(elapsedTime * 1.6 + i * 1.4) * 0.032;
      it.group.position.set(it.basePos.x, it.basePos.y + bob, it.basePos.z);
      it.mesh.rotation.y += dt * (0.75 + it.hoverBlend * 2.2);
      it.mesh.rotation.x += dt * (0.35 + it.hoverBlend * 0.9);
      const s = 1 + it.hoverBlend * 0.42;
      it.mesh.scale.setScalar(s);
      it.filamentMat.opacity = 0.32 + it.hoverBlend * 0.6;
    }

    this._positionHeaderAndLabels();
  }

  dispose() {
    window.removeEventListener('click', this._onDocClick);
    this._clearBeacons();
    if (this.layerEl && this.layerEl.parentNode) {
      this.layerEl.parentNode.removeChild(this.layerEl);
    }
  }
}
