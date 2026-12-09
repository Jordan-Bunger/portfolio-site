/**
 * AchievementsHallScene — Circular 3D Trophy Rotunda (/achievements, P10.4)
 *
 * Arranges all 50 portfolio achievements in 6 angular category galleries around
 * a two-tier circular rotunda:
 *   - Locked achievements: translucent wireframe geometric beacons
 *   - Unlocked achievements: luminous faceted tier-colored trophies with halo rings
 *   - Single-click: smoothly focuses the rotunda toward that trophy & opens HUD card
 *   - Double-click (or HUD "Go Unlock ->"): teleports straight to its canonical target scene
 */

import * as THREE from 'three';
import gsap from 'gsap';
import { achievements } from '../services/achievements.js';
import {
  HALL_CATEGORIES,
  TIER_VISUAL_META,
  computeRotundaLayout,
} from '../math/achievementsHallLayout.js';
import { AchievementsHallHUD } from '../ui/AchievementsHallHUD.js';
import { createSubBloomLabelSprite, disposeObject3D } from './dataAI/sharedPrimitives.js';
import { audioEngine, NOTE_FREQUENCIES } from '../services/audioEngine.js';
import { a11yService } from '../services/a11yService.js';

function createTrophyGeometry(tier) {
  switch (tier) {
    case 'mythic':
      return new THREE.TorusKnotGeometry(0.18, 0.055, 64, 10, 2, 3);
    case 'epic':
      return new THREE.DodecahedronGeometry(0.24, 0);
    case 'rare':
      return new THREE.IcosahedronGeometry(0.23, 0);
    case 'common':
    default:
      return new THREE.OctahedronGeometry(0.22, 0);
  }
}

export class AchievementsHallScene {
  constructor(width, height) {
    this.sceneName = 'AchievementsHall';
    this.parentScene = null;
    this.onNavigateQuery = null;
    this.onStateSnapshot = null;

    this.viewportWidth = Math.max(width || window.innerWidth, 1);
    this.viewportHeight = Math.max(height || window.innerHeight, 1);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x060913);

    this.camera = new THREE.PerspectiveCamera(
      62,
      this.viewportWidth / this.viewportHeight,
      0.1,
      120
    );
    this.camera.position.set(0, 2.55, 8.9);
    this.camera.lookAt(0, 0.25, 0);

    this.scene.add(new THREE.AmbientLight(0xdbeafe, 0.85));
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.35);
    keyLight.position.set(5, 8, 6);
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xfbbf24, 0.72);
    rimLight.position.set(-6, 3, -5);
    this.scene.add(rimLight);

    const fillLight = new THREE.PointLight(0x38bdf8, 1.4, 24);
    fillLight.position.set(0, 3.2, 0);
    this.scene.add(fillLight);

    this.rotundaRig = new THREE.Group();
    this.scene.add(this.rotundaRig);

    this._buildAmbientStars();

    this.activeCategory = 'all';
    this.activeStatus = 'all';
    this.selectedId = null;
    this.hoveredId = null;
    this._lastClickId = null;
    this._lastClickTime = 0;

    this.trophyMap = new Map();
    this.hitTargets = [];
    this.isSceneActive = false;

    this.hud = new AchievementsHallHUD({
      onSelectCategory: (cat) => {
        this.activeCategory = cat || 'all';
        this._applyFilters();
        this._focusCategory(this.activeCategory);
        this._emitSnapshot();
      },
      onSelectStatus: (st) => {
        this.activeStatus = st || 'all';
        this._applyFilters();
      },
      onTeleport: (item) => this._teleportToAchievement(item),
    });

    this._buildRotunda(achievements.getSnapshot());
    this._unsubAchievements = achievements.subscribe((snap) => {
      this._syncUnlockedVisuals(snap);
      if (this.isSceneActive) {
        this.hud.setSnapshot(snap, this.selectedId);
      }
    });
  }

  _buildAmbientStars() {
    const count = 160;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      const r = 10 + Math.random() * 14;
      const theta = Math.random() * Math.PI * 2;
      const y = (Math.random() - 0.35) * 14;
      pos[i * 3] = Math.cos(theta) * r;
      pos[i * 3 + 1] = y;
      pos[i * 3 + 2] = Math.sin(theta) * r;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.stars = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        color: 0xfde68a,
        size: 0.055,
        transparent: true,
        opacity: 0.45,
        depthWrite: false,
      })
    );
    this.scene.add(this.stars);
  }

  _buildRotunda(snapshot) {
    disposeObject3D(this.rotundaRig);
    while (this.rotundaRig.children.length > 0) {
      this.rotundaRig.remove(this.rotundaRig.children[0]);
    }
    this.trophyMap.clear();
    this.hitTargets = [];

    const items = snapshot?.items || [];
    const layout = computeRotundaLayout(items);
    this._sectors = layout.sectors;

    // 1. Concentric architectural rotunda floor rings & radial gallery dividers
    for (const r of [3.95, 4.75, 5.95]) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(r, 0.015, 8, 96),
        new THREE.MeshBasicMaterial({
          color: r === 4.75 ? 0xfbbf24 : 0x38bdf8,
          transparent: true,
          opacity: r === 4.75 ? 0.36 : 0.22,
          depthWrite: false,
        })
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = -0.82;
      ring.raycast = () => {};
      this.rotundaRig.add(ring);
    }

    // 2. Central Rotunda Monument reflecting overall completion ratio
    const coreGroup = new THREE.Group();
    coreGroup.position.set(0, 0.3, 0);
    const monumentMat = new THREE.MeshPhysicalMaterial({
      color: 0xfbbf24,
      emissive: 0x78350f,
      emissiveIntensity: 0.65,
      metalness: 0.6,
      roughness: 0.22,
      clearcoat: 0.7,
    });
    this._monumentMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.62, 0), monumentMat);
    this._monumentMesh.raycast = () => {};
    coreGroup.add(this._monumentMesh);

    const monumentHalo = new THREE.Mesh(
      new THREE.TorusGeometry(0.95, 0.016, 10, 64),
      new THREE.MeshBasicMaterial({
        color: 0xfde68a,
        transparent: true,
        opacity: 0.56,
        toneMapped: false,
      })
    );
    monumentHalo.rotation.set(Math.PI * 0.38, 0.2, 0);
    monumentHalo.raycast = () => {};
    this._monumentHalo = monumentHalo;
    coreGroup.add(monumentHalo);

    const coreLabel = createSubBloomLabelSprite(
      `${snapshot?.unlockedCount ?? 0} / ${snapshot?.total ?? items.length} TROPHIES`,
      { subtext: 'HALL OF ACHIEVEMENTS', accent: '#fbbf24', scale: 1.15 }
    );
    coreLabel.position.set(0, 1.32, 0);
    this._coreLabel = coreLabel;
    coreGroup.add(coreLabel);
    this.rotundaRig.add(coreGroup);

    // 3. Category gallery sector arcs & floating sub-bloom arch labels
    for (const sector of layout.sectors) {
      const arcPts = [];
      const steps = 20;
      for (let i = 0; i < steps; i += 1) {
        const a0 = sector.startAngle + (i / steps) * (sector.endAngle - sector.startAngle);
        const a1 = sector.startAngle + ((i + 1) / steps) * (sector.endAngle - sector.startAngle);
        arcPts.push(
          new THREE.Vector3(Math.cos(a0) * 5.95, -0.78, Math.sin(a0) * 5.95),
          new THREE.Vector3(Math.cos(a1) * 5.95, -0.78, Math.sin(a1) * 5.95)
        );
      }
      const arcLine = new THREE.LineSegments(
        new THREE.BufferGeometry().setFromPoints(arcPts),
        new THREE.LineBasicMaterial({
          color: sector.colorHex,
          transparent: true,
          opacity: 0.72,
          toneMapped: false,
        })
      );
      arcLine.raycast = () => {};
      this.rotundaRig.add(arcLine);

      const archLabel = createSubBloomLabelSprite(sector.label.toUpperCase(), {
        subtext: `${sector.count} MILESTONES`,
        accent: sector.accent,
        scale: 1.05,
      });
      archLabel.position.set(...sector.archPosition);
      this.rotundaRig.add(archLabel);
    }

    // 4. Individual achievement plinths, wireframe beacons (locked) & luminous trophies (unlocked)
    const itemById = new Map(items.map((it) => [it.id, it]));
    const plinthGeo = new THREE.CylinderGeometry(0.22, 0.28, 0.14, 8);
    const haloGeo = new THREE.RingGeometry(0.28, 0.32, 24);
    const hitGeo = new THREE.SphereGeometry(0.54, 12, 12);
    const hitMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });

    for (const pl of layout.placements) {
      const item = itemById.get(pl.id);
      if (!item) continue;
      const tierMeta = TIER_VISUAL_META[item.tier] || TIER_VISUAL_META.common;
      const catMeta = HALL_CATEGORIES.find((c) => c.id === item.category) || HALL_CATEGORIES[0];

      const holder = new THREE.Group();
      holder.position.set(...pl.position);

      // Pedestal plinth
      const plinthMat = new THREE.MeshStandardMaterial({
        color: 0x0f172a,
        emissive: new THREE.Color(catMeta.colorHex),
        emissiveIntensity: item.unlocked ? 0.32 : 0.1,
        metalness: 0.5,
        roughness: 0.4,
        transparent: true,
        opacity: 0.92,
      });
      const plinth = new THREE.Mesh(plinthGeo, plinthMat);
      plinth.position.y = -0.52;
      plinth.raycast = () => {};
      holder.add(plinth);

      // Trophy / Beacon sculpture
      const geo = createTrophyGeometry(item.tier);
      const solidMat = new THREE.MeshPhysicalMaterial({
        color: tierMeta.hex,
        emissive: new THREE.Color(tierMeta.hex),
        emissiveIntensity: item.unlocked ? 0.95 : 0.15,
        metalness: 0.35,
        roughness: 0.18,
        clearcoat: 0.72,
        transparent: true,
        opacity: item.unlocked ? 0.95 : 0.12,
      });
      const trophyMesh = new THREE.Mesh(geo, solidMat);
      trophyMesh.userData.achievementId = item.id;
      holder.add(trophyMesh);
      this.hitTargets.push(trophyMesh);

      // Crisp wireframe beacon cage (prominent when locked, accent rim when unlocked)
      const wireMat = new THREE.LineBasicMaterial({
        color: item.unlocked ? 0xfef3c7 : tierMeta.hex,
        transparent: true,
        opacity: item.unlocked ? 0.78 : 0.56,
        toneMapped: false,
      });
      const wireCage = new THREE.LineSegments(new THREE.EdgesGeometry(geo), wireMat);
      wireCage.scale.setScalar(1.06);
      wireCage.raycast = () => {};
      trophyMesh.add(wireCage);

      // Selection / Unlock halo ring
      const haloMat = new THREE.MeshBasicMaterial({
        color: item.unlocked ? tierMeta.hex : 0x64748b,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: item.unlocked ? 0.55 : 0.14,
        depthWrite: false,
      });
      const halo = new THREE.Mesh(haloGeo, haloMat);
      halo.rotation.x = Math.PI / 2;
      halo.position.y = -0.44;
      halo.raycast = () => {};
      holder.add(halo);

      // Invisible click target
      const hit = new THREE.Mesh(hitGeo, hitMat);
      hit.userData.achievementId = item.id;
      holder.add(hit);
      this.hitTargets.push(hit);

      this.rotundaRig.add(holder);
      this.trophyMap.set(item.id, {
        id: item.id,
        item,
        placement: pl,
        holder,
        trophyMesh,
        solidMat,
        wireMat,
        haloMat,
        plinthMat,
        hoverBlend: 0,
        dimFactor: 1,
      });
    }

    this._applyFilters();
  }

  _syncUnlockedVisuals(snapshot) {
    if (!snapshot) return;
    const byId = new Map(snapshot.items.map((it) => [it.id, it]));
    for (const [id, rec] of this.trophyMap.entries()) {
      const updated = byId.get(id);
      if (!updated) continue;
      rec.item = updated;
      const tierMeta = TIER_VISUAL_META[updated.tier] || TIER_VISUAL_META.common;
      rec.solidMat.opacity = (updated.unlocked ? 0.95 : 0.12) * rec.dimFactor;
      rec.solidMat.emissiveIntensity = updated.unlocked ? 0.95 : 0.15;
      rec.wireMat.color.setHex(updated.unlocked ? 0xfef3c7 : tierMeta.hex);
      rec.wireMat.opacity = (updated.unlocked ? 0.78 : 0.56) * rec.dimFactor;
      rec.haloMat.color.setHex(updated.unlocked ? tierMeta.hex : 0x64748b);
      rec.haloMat.opacity = (updated.unlocked ? 0.55 : 0.14) * rec.dimFactor;
      rec.plinthMat.emissiveIntensity = updated.unlocked ? 0.32 : 0.1;
    }

    // Keep central rotunda monument sprite counter 100% synced with live unlock count
    if (this._coreLabel && this._coreLabel.parent) {
      const parent = this._coreLabel.parent;
      const prevPos = this._coreLabel.position.clone();
      parent.remove(this._coreLabel);
      this._coreLabel.material?.map?.dispose?.();
      this._coreLabel.material?.dispose?.();
      this._coreLabel = createSubBloomLabelSprite(
        `${snapshot.unlockedCount} / ${snapshot.total} TROPHIES`,
        { subtext: 'HALL OF ACHIEVEMENTS', accent: '#fbbf24', scale: 1.15 }
      );
      this._coreLabel.position.copy(prevPos);
      parent.add(this._coreLabel);
    }
  }

  _applyFilters() {
    for (const rec of this.trophyMap.values()) {
      const catMatch = this.activeCategory === 'all' || rec.item.category === this.activeCategory;
      const statusMatch =
        this.activeStatus === 'all' ||
        (this.activeStatus === 'unlocked' && rec.item.unlocked) ||
        (this.activeStatus === 'locked' && !rec.item.unlocked);
      const visible = catMatch && statusMatch;
      rec.dimFactor = visible ? 1.0 : 0.16;
      rec.solidMat.opacity = (rec.item.unlocked ? 0.95 : 0.14) * rec.dimFactor;
      rec.wireMat.opacity = (rec.item.unlocked ? 0.78 : 0.56) * rec.dimFactor;
      rec.haloMat.opacity = (rec.item.unlocked ? 0.55 : 0.14) * rec.dimFactor;
      rec.plinthMat.opacity = visible ? 0.92 : 0.25;
    }
  }

  _focusCategory(category) {
    if (!category || category === 'all') {
      this._focusAngle(Math.PI * 0.5, 8.9, 2.55);
      return;
    }
    const sector = (this._sectors || []).find((s) => s.id === category);
    if (sector) {
      this._focusAngle(sector.midAngle, 8.2, 2.15);
    }
  }

  _focusAngle(theta, radius = 8.4, y = 2.1) {
    // Rotate rotunda so target angle faces +Z (toward the camera)
    const targetRotY = Math.PI * 0.5 - theta;
    gsap.killTweensOf(this.rotundaRig.rotation);
    gsap.killTweensOf(this.camera.position);

    if (a11yService.isReducedMotion()) {
      this.rotundaRig.rotation.y = targetRotY;
      this.camera.position.set(0, y, radius);
      this.camera.lookAt(0, 0.25, 0);
      return;
    }

    gsap.to(this.rotundaRig.rotation, {
      y: targetRotY,
      duration: 0.72,
      ease: 'power2.out',
    });
    gsap.to(this.camera.position, {
      y,
      z: radius,
      duration: 0.72,
      ease: 'power2.out',
      onUpdate: () => this.camera.lookAt(0, 0.25, 0),
    });
  }

  selectAchievement(id, { focus = true } = {}) {
    const rec = this.trophyMap.get(id);
    if (!rec) return;
    this.selectedId = id;
    this.hud.setSelectedItem(rec.item);
    if (focus) {
      this._focusAngle(rec.placement.angle, 8.0, rec.placement.tierLevel ? 2.25 : 1.75);
    }
    this._emitSnapshot();
  }

  _teleportToAchievement(item) {
    if (!item || !this.onNavigateQuery) return;
    audioEngine.unlock();
    audioEngine.playNote(NOTE_FREQUENCIES.PORTAL * 1.12, { fromGesture: true });
    if (item.targetScene === 'AchievementsHall') {
      this.selectAchievement(item.id, { focus: true });
      return;
    }
    this.onNavigateQuery(item.canonicalQuery ?? '');
  }

  _emitSnapshot() {
    this.onStateSnapshot?.(this.getHistorySnapshot(), 'Hall of Achievements');
  }

  getHistorySnapshot() {
    return {
      category: this.activeCategory !== 'all' ? this.activeCategory : null,
      achievementId: this.selectedId || null,
    };
  }

  restoreHistorySnapshot(snap) {
    if (!snap) return;
    if (snap.category) {
      this.activeCategory = snap.category;
      this.hud.setCategory(this.activeCategory);
      this._applyFilters();
      this._focusCategory(this.activeCategory);
    }
    if (snap.achievementId && this.trophyMap.has(snap.achievementId)) {
      this.selectAchievement(snap.achievementId, { focus: true });
    }
  }

  onEnter() {
    this.isSceneActive = true;
    this.viewportWidth = window.innerWidth;
    this.viewportHeight = window.innerHeight;
    this.camera.aspect = this.viewportWidth / Math.max(this.viewportHeight, 1);
    this.camera.updateProjectionMatrix();

    achievements.recordAchievementsHallVisit();
    const snap = achievements.getSnapshot();
    this._syncUnlockedVisuals(snap);
    this.hud.setSnapshot(snap, this.selectedId);
    this.hud.show();
  }

  onExit() {
    this.isSceneActive = false;
    gsap.killTweensOf(this.rotundaRig.rotation);
    gsap.killTweensOf(this.camera.position);
    this.hud.hide();
    document.body.style.cursor = 'default';
  }

  resize(width, height) {
    this.viewportWidth = Math.max(width, 1);
    this.viewportHeight = Math.max(height, 1);
    this.camera.aspect = this.viewportWidth / this.viewportHeight;
    this.camera.updateProjectionMatrix();
  }

  onClick(raycaster) {
    if (!raycaster || !this.isSceneActive) return;
    const hits = raycaster.intersectObjects(this.hitTargets, false);
    if (hits.length === 0) return;

    const id = hits[0].object?.userData?.achievementId;
    if (!id) return;
    const rec = this.trophyMap.get(id);
    if (!rec) return;

    const now = Date.now();
    const isDoubleClick = this._lastClickId === id && now - this._lastClickTime < 380;
    this._lastClickId = id;
    this._lastClickTime = now;

    audioEngine.unlock();
    audioEngine.playNote(rec.item.unlocked ? NOTE_FREQUENCIES.PORTAL * 1.18 : NOTE_FREQUENCIES.PORTAL, {
      fromGesture: true,
    });

    if (isDoubleClick) {
      this._teleportToAchievement(rec.item);
    } else {
      this.selectAchievement(id, { focus: true });
    }
  }

  update(elapsedTime, deltaTime, _renderer, raycaster, isActive) {
    const dt = Number.isFinite(deltaTime) ? THREE.MathUtils.clamp(deltaTime, -0.1, 0.1) : 0.016;
    const uiDt = Math.max(Math.abs(dt), 0.016);
    const reducedMotion = a11yService.isReducedMotion();
    const t = reducedMotion ? 0.4 : elapsedTime;

    if (this.stars) {
      this.stars.rotation.y = t * 0.012;
    }
    if (this._monumentMesh) {
      this._monumentMesh.rotation.y = t * 0.4;
      this._monumentMesh.rotation.x = Math.sin(t * 0.5) * 0.16;
    }
    if (this._monumentHalo) {
      this._monumentHalo.rotation.z = -t * 0.35;
    }

    // Hover detection across all 50 plinths
    let nextHovered = null;
    if (isActive && raycaster) {
      const hits = raycaster.intersectObjects(this.hitTargets, false);
      if (hits.length > 0) {
        nextHovered = hits[0].object?.userData?.achievementId || null;
      }
      document.body.style.cursor = nextHovered ? 'pointer' : 'default';
    }
    this.hoveredId = nextHovered;

    const blendStep = Math.min(1, uiDt * 9);
    for (const [id, rec] of this.trophyMap.entries()) {
      const active = id === this.hoveredId || id === this.selectedId;
      rec.hoverBlend += ((active ? 1 : 0) - rec.hoverBlend) * blendStep;

      const phase = rec.placement.angle * 2;
      rec.trophyMesh.rotation.y = t * (rec.item.unlocked ? 0.72 : 0.28) + phase;
      rec.trophyMesh.position.y =
        (reducedMotion ? 0 : Math.sin(t * 1.6 + phase) * 0.06) + rec.hoverBlend * 0.1;

      const scale = 1 + rec.hoverBlend * 0.28 + (id === this.selectedId ? 0.1 : 0);
      rec.trophyMesh.scale.setScalar(scale);
    }
  }

  dispose() {
    this.onExit();
    this._unsubAchievements?.();
    this.hud.dispose();
    disposeObject3D(this.scene);
  }
}
