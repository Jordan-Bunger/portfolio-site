/**
 * Animated 3D Icosahedral Quasicrystal Favorite Button
 *
 * Embedded directly in every hypergraph scene (HypergraphScene, SoundProofScene,
 * HypergraphOpsScene). Counter-rotating golden-ratio dodecahedron + icosahedron
 * compound with glowing Penrose symmetry rings that ignites into liquid-gold /
 * rose-gold bloom when toggled ON.
 */

import * as THREE from 'three';
import { audioEngine } from '../services/audioEngine.js';

const OFF_WIRE_COLOR = new THREE.Color(0x94a3b8);
const OFF_CORE_COLOR = new THREE.Color(0x334155);
const ON_GOLD_COLOR = new THREE.Color(1.75, 1.32, 0.28);
const ON_ROSE_COLOR = new THREE.Color(1.55, 0.35, 0.62);

export class FavoriteQuasicrystal {
  constructor(scene, { position = new THREE.Vector3(-3.3, 1.35, 0.2), onToggle = null } = {}) {
    this.scene = scene;
    this.onToggle = typeof onToggle === 'function' ? onToggle : null;

    this.group = new THREE.Group();
    this.group.position.copy(position);
    this.scene.add(this.group);

    this._disposables = [];
    const track = (r) => {
      if (r && typeof r.dispose === 'function') this._disposables.push(r);
      return r;
    };

    // Outer Penrose/icosahedral dodecahedron wireframe shell
    const dodecaGeo = track(new THREE.DodecahedronGeometry(0.32, 0));
    this.outerEdgeMat = track(
      new THREE.LineBasicMaterial({
        color: OFF_WIRE_COLOR.clone(),
        transparent: true,
        opacity: 0.72,
        toneMapped: false,
      })
    );
    this.outerShell = new THREE.LineSegments(
      track(new THREE.EdgesGeometry(dodecaGeo)),
      this.outerEdgeMat
    );
    this.outerShell.raycast = () => {};
    this.group.add(this.outerShell);

    // Dual counter-rotating icosahedron stellation wireframe
    const icosaGeo = track(new THREE.IcosahedronGeometry(0.24, 0));
    this.innerEdgeMat = track(
      new THREE.LineBasicMaterial({
        color: OFF_WIRE_COLOR.clone(),
        transparent: true,
        opacity: 0.58,
        toneMapped: false,
      })
    );
    this.innerShell = new THREE.LineSegments(
      track(new THREE.EdgesGeometry(icosaGeo)),
      this.innerEdgeMat
    );
    this.innerShell.raycast = () => {};
    this.group.add(this.innerShell);

    // Glowing crystalline core
    const coreGeo = track(new THREE.OctahedronGeometry(0.14, 0));
    this.coreMat = track(
      new THREE.MeshBasicMaterial({
        color: OFF_CORE_COLOR.clone(),
        transparent: true,
        opacity: 0.85,
        toneMapped: false,
      })
    );
    this.coreMesh = new THREE.Mesh(coreGeo, this.coreMat);
    this.coreMesh.raycast = () => {};
    this.group.add(this.coreMesh);

    // Tilted Penrose orbital halo
    const ringGeo = track(new THREE.TorusGeometry(0.39, 0.01, 8, 48));
    this.ringMat = track(
      new THREE.MeshBasicMaterial({
        color: OFF_WIRE_COLOR.clone(),
        transparent: true,
        opacity: 0.25,
        toneMapped: false,
      })
    );
    this.ringMesh = new THREE.Mesh(ringGeo, this.ringMat);
    this.ringMesh.rotation.x = Math.PI * 0.36;
    this.ringMesh.raycast = () => {};
    this.group.add(this.ringMesh);

    // Toggle burst pulse ring
    this.burstMat = track(
      new THREE.MeshBasicMaterial({
        color: ON_GOLD_COLOR.clone(),
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        toneMapped: false,
      })
    );
    this.burstRing = new THREE.Mesh(track(new THREE.RingGeometry(0.32, 0.37, 36)), this.burstMat);
    this.burstRing.raycast = () => {};
    this.group.add(this.burstRing);

    // Forgiving invisible hit sphere
    const hitGeo = track(new THREE.SphereGeometry(0.52, 12, 12));
    const hitMat = track(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }));
    this.hitTarget = new THREE.Mesh(hitGeo, hitMat);
    this.hitTarget.userData.isFavoriteQuasicrystal = true;
    this.group.add(this.hitTarget);

    // Screen-projected label pill (clickable/tappable on touch devices)
    this.labelEl = document.createElement('button');
    this.labelEl.type = 'button';
    this.labelEl.className = 'quasicrystal-label';
    this.labelEl.textContent = '☆ FAVORITE';
    this.labelEl.hidden = true;
    this.labelEl.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.labelEl.addEventListener('click', (e) => {
      e.stopPropagation();
      this.triggerClick();
    });
    document.body.appendChild(this.labelEl);

    this.isFavorited = false;
    this.hovered = false;
    this._activeBlend = 0;
    this._hoverBlend = 0;
    this._burstTime = 1;
    this._visible = false;
    this._projVec = new THREE.Vector3();
    this._worldPos = new THREE.Vector3();
  }

  setFavorited(favorited, { celebrate = false } = {}) {
    const next = Boolean(favorited);
    this.isFavorited = next;
    this.labelEl.textContent = next ? '★ FAVORITED' : '☆ FAVORITE';
    this.labelEl.classList.toggle('is-favorited', next);
    if (celebrate) {
      this._burstTime = 0;
      audioEngine.playFavoriteChime(next);
    }
  }

  show(camera) {
    this._visible = true;
    this.group.visible = true;
    this.labelEl.hidden = false;
    if (camera) this.updateLabelPosition(camera);
  }

  hide() {
    this._visible = false;
    this.group.visible = false;
    this.labelEl.hidden = true;
    this.hovered = false;
    this.labelEl.classList.remove('is-hovered');
  }

  isHit(raycaster) {
    if (!this._visible || !raycaster) return false;
    return raycaster.intersectObject(this.hitTarget, false).length > 0;
  }

  triggerClick() {
    audioEngine.unlock();
    this.onToggle?.();
  }

  updateLabelPosition(camera) {
    if (!this._visible || !camera) return;
    camera.updateMatrixWorld();
    this.group.getWorldPosition(this._worldPos);
    this._projVec.set(this._worldPos.x, this._worldPos.y - 0.5, this._worldPos.z);
    this._projVec.project(camera);

    if (this._projVec.z > 1) {
      this.labelEl.style.opacity = '0';
      return;
    }
    const w = window.innerWidth;
    const h = window.innerHeight;
    const margin = 10;
    const halfW = Math.min(this.labelEl.offsetWidth || 72, w * 0.4) * 0.5;
    const rawX = (this._projVec.x * 0.5 + 0.5) * w;
    const rawY = (-this._projVec.y * 0.5 + 0.5) * h;
    const x = THREE.MathUtils.clamp(rawX, halfW + margin, w - halfW - margin);
    const y = THREE.MathUtils.clamp(rawY, w <= 860 ? 108 : 84, h - (w <= 860 ? 168 : 96));
    this.labelEl.style.opacity = '1';
    this.labelEl.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, 0)`;
  }

  update(dt, camera, raycaster, isActive, interactive = true) {
    if (!this._visible) return false;

    const safeDt = Math.min(Math.max(dt || 0.016, 0), 0.1);
    const hit = isActive && interactive && raycaster ? this.isHit(raycaster) : false;

    if (hit !== this.hovered) {
      this.hovered = hit;
      this.labelEl.classList.toggle('is-hovered', hit);
      if (hit) {
        audioEngine.playNote(this.isFavorited ? 659.25 : 523.25);
      }
    }

    const step = Math.min(1, safeDt * 9);
    this._activeBlend += ((this.isFavorited ? 1 : 0) - this._activeBlend) * step;
    this._hoverBlend += ((this.hovered ? 1 : 0) - this._hoverBlend) * step;

    const speed = 0.55 + this._activeBlend * 0.85 + this._hoverBlend * 1.1;
    this.outerShell.rotation.y += safeDt * speed;
    this.outerShell.rotation.x += safeDt * speed * 0.45;
    this.innerShell.rotation.y -= safeDt * speed * 1.25;
    this.innerShell.rotation.z += safeDt * speed * 0.7;
    this.coreMesh.rotation.x -= safeDt * speed * 0.9;
    this.coreMesh.rotation.y += safeDt * speed * 1.4;
    this.ringMesh.rotation.z += safeDt * (0.4 + this._activeBlend * 0.9);

    const s = 1 + this._hoverBlend * 0.18 + this._activeBlend * 0.08;
    this.group.scale.setScalar(s);

    this.outerEdgeMat.color.copy(OFF_WIRE_COLOR).lerp(ON_GOLD_COLOR, this._activeBlend);
    this.outerEdgeMat.opacity = 0.62 + this._activeBlend * 0.35 + this._hoverBlend * 0.15;

    this.innerEdgeMat.color.copy(OFF_WIRE_COLOR).lerp(ON_ROSE_COLOR, this._activeBlend);
    this.innerEdgeMat.opacity = 0.48 + this._activeBlend * 0.42;

    this.coreMat.color.copy(OFF_CORE_COLOR).lerp(ON_GOLD_COLOR, Math.max(this._activeBlend, this._hoverBlend * 0.4));
    this.ringMat.color.copy(OFF_WIRE_COLOR).lerp(ON_GOLD_COLOR, this._activeBlend);
    this.ringMat.opacity = 0.22 + this._activeBlend * 0.55 + this._hoverBlend * 0.2;

    if (this._burstTime < 1) {
      this._burstTime = Math.min(1, this._burstTime + safeDt * 1.8);
      const eased = 1 - Math.pow(1 - this._burstTime, 3);
      this.burstRing.scale.setScalar(1 + eased * 2.1);
      this.burstMat.opacity = (1 - this._burstTime) * 0.85;
      if (camera) this.burstRing.lookAt(camera.position);
    } else {
      this.burstMat.opacity = 0;
    }

    if (isActive && camera) {
      this.updateLabelPosition(camera);
    }
    return this.hovered;
  }

  dispose() {
    this.hide();
    if (this.labelEl && this.labelEl.parentNode) {
      this.labelEl.parentNode.removeChild(this.labelEl);
    }
    for (const r of this._disposables) r.dispose();
    this._disposables = [];
  }
}
