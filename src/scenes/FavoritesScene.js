/**
 * FavoritesScene — 3D Spatial Bookmarked Hypergraphs Gallery
 *
 * Displays every favorited hypergraph as a live rotating miniature 3D Euler/DB orb
 * arranged along a golden-ratio orbital gallery ring around a central glowing
 * quasicrystal centerpiece. Clicking any 3D orb opens it in HypergraphScene.
 */

import * as THREE from 'three';
import { getDefaultHypergraph } from '../math/hypergraphs.js';
import { buildHypergraphModel } from './components/HypergraphMeshBuilder.js';
import { hypergraphBookmarks } from '../services/hypergraphBookmarks.js';
import { audioEngine, NOTE_FREQUENCIES } from '../services/audioEngine.js';
import { FavoritesHUD } from '../ui/FavoritesHUD.js';

export class FavoritesScene {
  constructor(width, height) {
    this.sceneName = 'Favorites';
    this.parentScene = null;
    this.hypergraphScene = null;
    this.soundProofScene = null;
    this.opsScene = null;
    this.onNavigate = null;

    this.viewportWidth = Math.max(width || window.innerWidth, 1);
    this.viewportHeight = Math.max(height || window.innerHeight, 1);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x060913);

    this.camera = new THREE.PerspectiveCamera(
      65,
      this.viewportWidth / this.viewportHeight,
      0.1,
      100
    );
    this.camera.position.set(0, 0.35, 7.2);

    this.scene.add(new THREE.AmbientLight(0xdbeafe, 0.72));
    const goldLight = new THREE.PointLight(0xfbbf24, 1.5, 28);
    goldLight.position.set(4, 5, 6);
    this.scene.add(goldLight);
    const roseLight = new THREE.PointLight(0xff2a5f, 1.1, 24);
    roseLight.position.set(-4, -2, 5);
    this.scene.add(roseLight);

    this.galleryRig = new THREE.Group();
    this.scene.add(this.galleryRig);

    // Central luminous quasicrystal centerpiece
    const centerGeo = new THREE.DodecahedronGeometry(0.45, 0);
    this.centerCrystal = new THREE.LineSegments(
      new THREE.EdgesGeometry(centerGeo),
      new THREE.LineBasicMaterial({
        color: new THREE.Color(1.6, 1.2, 0.32),
        transparent: true,
        opacity: 0.78,
        toneMapped: false,
      })
    );
    this.galleryRig.add(this.centerCrystal);

    this.orbGroup = new THREE.Group();
    this.galleryRig.add(this.orbGroup);

    this.orbItems = [];
    this.hitTargets = [];
    this.hoveredIndex = -1;
    this.isSceneActive = false;
    this._unsubBookmarks = null;

    this.hud = new FavoritesHUD({
      onOpenEncyclopedia: (hg) => this._openInEncyclopedia(hg),
      onOpenLoom: (hg) => {
        if (this.soundProofScene && this.onNavigate && hg) {
          this.soundProofScene.setHypergraph(hg);
          this.onNavigate(this.soundProofScene);
        }
      },
      onOpenOps: (hg) => {
        if (this.opsScene && this.onNavigate && hg) {
          this.opsScene.setPrimaryOperand(hg);
          this.onNavigate(this.opsScene);
        }
      },
      onRemove: (id) => {
        hypergraphBookmarks.remove(id);
        audioEngine.playFavoriteChime(false);
      },
      onBookmarkDefault: () => {
        hypergraphBookmarks.toggleFavorite(getDefaultHypergraph());
        audioEngine.playFavoriteChime(true);
      },
    });
  }

  _openInEncyclopedia(hg) {
    if (!this.hypergraphScene || !this.onNavigate || !hg) return;
    this.hypergraphScene.setHypergraph(hg, {
      resetLayoutMode: hg.source !== 'database',
      openTab: hg.source === 'database' ? 'database' : 'encyclopedia',
    });
    this.onNavigate(this.hypergraphScene);
  }

  _clearOrbs() {
    while (this.orbItems.length > 0) {
      const it = this.orbItems.pop();
      this.orbGroup.remove(it.holder);
      it.model.dispose();
      it.ringGeo.dispose();
      it.ringMat.dispose();
      it.hitGeo.dispose();
      it.hitMat.dispose();
    }
    this.hitTargets = [];
    this.hoveredIndex = -1;
  }

  _rebuildGallery(items) {
    this._clearOrbs();
    const list = items.slice(0, 12);
    const n = list.length;
    if (n === 0) return;

    const radius = n === 1 ? 0 : Math.min(2.35, 1.5 + n * 0.14);

    list.forEach((hg, idx) => {
      const angle = (idx / n) * Math.PI * 2;
      const x = n === 1 ? 0 : Math.cos(angle) * radius;
      const y = n === 1 ? 0.15 : Math.sin(angle) * radius * 0.72 + 0.12;
      const z = n === 1 ? 0.6 : Math.sin(angle * 2) * 0.45;

      const holder = new THREE.Group();
      holder.position.set(x, y, z);

      const model = buildHypergraphModel(hg, {
        layoutMode: hg.source === 'database' ? 'force-hull-3d' : 'auto',
        scale: n === 1 ? 0.72 : 0.36,
        interactive: false,
      });
      holder.add(model.group);

      const ringGeo = new THREE.TorusGeometry(n === 1 ? 1.55 : 0.78, 0.014, 8, 42);
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xfbbf24,
        transparent: true,
        opacity: 0.35,
        toneMapped: false,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = Math.PI * 0.42;
      holder.add(ring);

      const hitGeo = new THREE.SphereGeometry(n === 1 ? 1.3 : 0.82, 10, 10);
      const hitMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });
      const hit = new THREE.Mesh(hitGeo, hitMat);
      hit.userData.favIndex = idx;
      holder.add(hit);
      this.hitTargets.push(hit);

      this.orbGroup.add(holder);
      this.orbItems.push({
        index: idx,
        hg,
        holder,
        model,
        ring,
        ringGeo,
        ringMat,
        hitGeo,
        hitMat,
        hoverBlend: 0,
      });
    });
  }

  onEnter() {
    this.isSceneActive = true;
    this.resize(window.innerWidth, window.innerHeight);
    const items = hypergraphBookmarks.getAll();
    this._rebuildGallery(items);
    this.hud.mount();
    this.hud.render(items);

    this._unsubBookmarks = hypergraphBookmarks.subscribe((nextItems) => {
      if (!this.isSceneActive) return;
      this._rebuildGallery(nextItems);
      this.hud.render(nextItems);
    });
  }

  onExit() {
    this.isSceneActive = false;
    this._unsubBookmarks?.();
    this._unsubBookmarks = null;
    this.hud.unmount();
    document.body.style.cursor = 'default';
  }

  resize(width, height) {
    this.viewportWidth = Math.max(width || window.innerWidth, 1);
    this.viewportHeight = Math.max(height || window.innerHeight, 1);
    this.camera.aspect = this.viewportWidth / this.viewportHeight;
    this.camera.updateProjectionMatrix();

    const isNarrow = this.viewportWidth <= 900;
    this.galleryRig.position.set(isNarrow ? 0 : -1.35, isNarrow ? 0.6 : 0.2, 0);
    this.camera.position.z = isNarrow ? 8.8 : 7.0;
  }

  onClick(raycaster) {
    if (!raycaster || !this.isSceneActive) return;
    audioEngine.unlock();
    const hits = raycaster.intersectObjects(this.hitTargets, false);
    if (hits.length > 0) {
      const idx = hits[0].object.userData?.favIndex;
      const item = this.orbItems[idx];
      if (item) {
        audioEngine.playNote(NOTE_FREQUENCIES.PORTAL, { fromGesture: true });
        this._openInEncyclopedia(item.hg);
      }
    }
  }

  update(elapsedTime, deltaTime, renderer, raycaster, isActive = true) {
    const dt = Number.isFinite(deltaTime) ? THREE.MathUtils.clamp(deltaTime, -0.1, 0.1) : 0.016;
    this.centerCrystal.rotation.y = elapsedTime * 0.55;
    this.centerCrystal.rotation.x = elapsedTime * 0.32;
    this.orbGroup.rotation.y = Math.sin(elapsedTime * 0.18) * 0.25;

    let nextHover = -1;
    if (isActive && raycaster) {
      const hits = raycaster.intersectObjects(this.hitTargets, false);
      if (hits.length > 0) nextHover = hits[0].object.userData?.favIndex ?? -1;
    }
    this.hoveredIndex = nextHover;
    if (isActive && raycaster) {
      document.body.style.cursor = nextHover !== -1 ? 'pointer' : 'default';
    }

    for (const it of this.orbItems) {
      const isHov = it.index === this.hoveredIndex;
      it.hoverBlend += ((isHov ? 1 : 0) - it.hoverBlend) * Math.min(1, dt * 10);
      it.model.group.rotation.y = elapsedTime * 0.45 + it.index;
      it.ring.rotation.z = elapsedTime * 0.6;
      it.ringMat.opacity = 0.3 + it.hoverBlend * 0.65;
      it.holder.scale.setScalar(1 + it.hoverBlend * 0.22);
      it.model.updateVisuals({ elapsedTime, dt, camera: this.camera });
    }

    if (!isActive) {
      renderer.render(this.scene, this.camera);
    }
  }

  dispose() {
    this.onExit();
    this._clearOrbs();
    this.hud.dispose();
  }
}
