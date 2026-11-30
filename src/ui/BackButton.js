import * as THREE from 'three';
import { audioEngine, NOTE_FREQUENCIES } from '../services/audioEngine.js';

const IDLE_COLOR = new THREE.Color(0.88, 0.24, 0.28);
const HOVER_COLOR = new THREE.Color(1.85, 0.42, 0.46);
const IDLE_EDGE_OPACITY = 0.55;
const HOVER_EDGE_OPACITY = 0.96;

export class BackButton {
  constructor(scene, { position = new THREE.Vector3(0, -2.85, 0), labelOffsetY = -0.54 } = {}) {
    this.scene = scene;
    this.labelOffsetY = labelOffsetY;

    this.group = new THREE.Group();
    this.group.position.copy(position);

    const octGeo = new THREE.OctahedronGeometry(0.3);
    this.meshMaterial = new THREE.MeshBasicMaterial({
      color: IDLE_COLOR.clone(),
      toneMapped: false,
    });
    this.mesh = new THREE.Mesh(octGeo, this.meshMaterial);
    this.mesh.userData.isInteractable = true;
    this.group.add(this.mesh);

    const edgesGeo = new THREE.EdgesGeometry(octGeo);
    this.edgeMaterial = new THREE.LineBasicMaterial({
      color: 0xfca5a5,
      transparent: true,
      opacity: IDLE_EDGE_OPACITY,
    });
    this.edges = new THREE.LineSegments(edgesGeo, this.edgeMaterial);
    this.edges.scale.setScalar(1.008);
    this.edges.raycast = () => {};
    this.mesh.add(this.edges);

    // Slightly larger invisible hit sphere for comfortable pointer targeting
    const hitGeo = new THREE.SphereGeometry(0.56, 12, 12);
    const hitMat = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    this.hitTarget = new THREE.Mesh(hitGeo, hitMat);
    this.hitTarget.userData.isInteractable = true;
    this.group.add(this.hitTarget);

    this.scene.add(this.group);

    this.hovered = false;
    this.targetScale = 1.0;
    this.currentScale = 1.0;
    this.hoverBlend = 0;
    this._labelVisible = false;
    this._projVec = new THREE.Vector3();
    this._worldPos = new THREE.Vector3();

    this.labelEl = document.createElement('div');
    this.labelEl.className = 'back-button-label';
    this.labelEl.textContent = '\u2190 HOME [ESC]';
    this.labelEl.hidden = true;
    document.body.appendChild(this.labelEl);
  }

  show(camera) {
    this._labelVisible = true;
    this.labelEl.hidden = false;
    if (camera) {
      this.updateLabelPosition(camera);
    }
  }

  hide() {
    this._labelVisible = false;
    this.labelEl.hidden = true;
    this.resetHover();
  }

  setLabelVisible(visible, camera) {
    const next = Boolean(visible);
    this._labelVisible = next;
    this.labelEl.hidden = !next;
    if (next && camera) {
      this.updateLabelPosition(camera);
    }
  }

  resetHover() {
    if (this.hovered) {
      this.hovered = false;
      this.targetScale = 1.0;
      this.labelEl.classList.remove('is-hovered');
      document.body.style.cursor = 'default';
    }
  }

  isHit(raycaster) {
    if (!raycaster) return false;
    return raycaster.intersectObject(this.hitTarget, false).length > 0;
  }

  updateLabelPosition(camera) {
    if (!this._labelVisible || !camera) return;

    camera.updateMatrixWorld();
    this.group.getWorldPosition(this._worldPos);
    this._projVec.set(
      this._worldPos.x,
      this._worldPos.y + this.labelOffsetY,
      this._worldPos.z
    );
    this._projVec.project(camera);

    if (this._projVec.z > 1) {
      this.labelEl.style.opacity = '0';
      return;
    }

    const x = (this._projVec.x * 0.5 + 0.5) * window.innerWidth;
    const y = (-this._projVec.y * 0.5 + 0.5) * window.innerHeight;
    this.labelEl.style.opacity = '1';
    this.labelEl.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, 0)`;
  }

  update(dt, camera, raycaster, isActive, interactive = true) {
    const safeDt = Math.min(Math.max(dt || 0.016, 0), 0.1);

    if (isActive && interactive && raycaster) {
      const hit = this.isHit(raycaster);
      if (hit && !this.hovered) {
        this.hovered = true;
        this.targetScale = 1.45;
        this.labelEl.classList.add('is-hovered');
        document.body.style.cursor = 'pointer';
        audioEngine.playNote(NOTE_FREQUENCIES.BACK);
      } else if (!hit && this.hovered) {
        this.resetHover();
      }
    } else if (this.hovered) {
      this.resetHover();
    }

    // Smooth spin acceleration, scale, and crimson glow on hover
    const targetBlend = this.hovered ? 1 : 0;
    this.hoverBlend += (targetBlend - this.hoverBlend) * Math.min(1, safeDt * 10);

    const spinSpeedY = 0.85 + this.hoverBlend * 2.55;
    const spinSpeedX = 0.18 + this.hoverBlend * 1.05;
    this.mesh.rotation.y += safeDt * spinSpeedY;
    this.mesh.rotation.x += safeDt * spinSpeedX;

    this.currentScale += (this.targetScale - this.currentScale) * Math.min(1, safeDt * 9);
    this.mesh.scale.setScalar(this.currentScale);

    this.meshMaterial.color.copy(IDLE_COLOR).lerp(HOVER_COLOR, this.hoverBlend);
    this.edgeMaterial.opacity =
      IDLE_EDGE_OPACITY + (HOVER_EDGE_OPACITY - IDLE_EDGE_OPACITY) * this.hoverBlend;

    if (isActive) {
      this.updateLabelPosition(camera);
    }
  }

  dispose() {
    this.hide();
    if (this.labelEl && this.labelEl.parentNode) {
      this.labelEl.parentNode.removeChild(this.labelEl);
    }
  }
}
