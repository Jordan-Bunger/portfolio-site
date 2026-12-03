/**
 * VisualProofsScene — Animated 3D Theorem Walkthroughs & Cross-Linked Glossary Atlas
 *
 * Drives 3-5 step animated 3D proof walkthroughs with:
 *  - Live side-by-side or single-stage hypergraph models (leftRig, rightRig)
 *  - Animated 3D duality/involution bridge + live 2-section chord overlay G_2(H*)
 *  - Synchronized camera framing via SpacetimeController.focusCamera()
 *  - Autoplay obeying global Spacetime freeze/timeScale
 *  - Embedded 3D FavoriteQuasicrystal bookmarking
 */

import * as THREE from 'three';
import gsap from 'gsap';
import {
  PROOF_CATALOG,
  buildVisualProofSteps,
  resolveGlossaryExample,
} from '../math/visualProofs.js';
import { buildHypergraphModel } from './components/HypergraphMeshBuilder.js';
import { VisualProofsHUD } from '../ui/VisualProofsHUD.js';
import { FavoriteQuasicrystal } from '../ui/FavoriteQuasicrystal.js';
import { hypergraphBookmarks } from '../services/hypergraphBookmarks.js';
import { audioEngine, NOTE_FREQUENCIES } from '../services/audioEngine.js';
import { achievements } from '../services/achievements.js';

export class VisualProofsScene {
  constructor(width, height) {
    this.sceneName = 'VisualProofs';
    this.parentScene = null;
    this.hypergraphScene = null;
    this.propertyGalleryScene = null;
    this.conjecturesScene = null;
    this.onNavigate = null;
    this.onStateSnapshot = null;
    this.onCameraFocus = null; // Wired by SceneManager to spacetime.focusCamera

    this.viewportWidth = Math.max(width || window.innerWidth, 1);
    this.viewportHeight = Math.max(height || window.innerHeight, 1);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x060913);

    this.camera = new THREE.PerspectiveCamera(
      64,
      this.viewportWidth / this.viewportHeight,
      0.1,
      120
    );
    this.camera.position.set(0, 0.25, 6.8);

    this.scene.add(new THREE.AmbientLight(0xdbeafe, 0.8));
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.5);
    keyLight.position.set(6, 7, 8);
    this.scene.add(keyLight);
    const violetLight = new THREE.PointLight(0xc084fc, 1.25, 28);
    violetLight.position.set(-5, 3, 5);
    this.scene.add(violetLight);
    const cyanLight = new THREE.PointLight(0x38bdf8, 1.15, 28);
    cyanLight.position.set(5, -2, 5);
    this.scene.add(cyanLight);

    this._buildAmbientStars();

    this.stageRig = new THREE.Group();
    this.scene.add(this.stageRig);

    this.leftRig = new THREE.Group();
    this.stageRig.add(this.leftRig);

    this.rightRig = new THREE.Group();
    this.rightRig.visible = false;
    this.stageRig.add(this.rightRig);

    this.chordsGroup = new THREE.Group();
    this.rightRig.add(this.chordsGroup);

    this._buildBridge();

    this.favoriteCrystal = new FavoriteQuasicrystal(this.scene, {
      position: new THREE.Vector3(-3.6, 1.75, 0.25),
      onToggle: () => this._toggleFavoriteCurrent(),
    });
    this.favoriteCrystal.hide();

    // Proof & Glossary state
    this.proofId = 'berge-gilmore';
    this.stepIndex = 0;
    this.gyoCyclic = false;
    this.hudMode = 'proofs'; // 'proofs' | 'glossary'
    this.autoPlaying = false;
    this._autoTimer = 0;

    this.steps = buildVisualProofSteps(this.proofId, { gyoCyclic: this.gyoCyclic });
    this.leftModel = null;
    this.rightModel = null;
    this._chordLines = null;
    this.isSceneActive = false;

    this.hud = new VisualProofsHUD({
      onSelectProof: (id) => {
        this.setProof(id, 0);
      },
      onSetStep: (idx) => {
        this.autoPlaying = false;
        this.setStep(idx);
      },
      onToggleAutoplay: () => {
        this.autoPlaying = !this.autoPlaying;
        this._autoTimer = 0;
        this._syncHUD();
      },
      onToggleGyoCyclic: (val) => {
        this.gyoCyclic = Boolean(val);
        this.steps = buildVisualProofSteps(this.proofId, { gyoCyclic: this.gyoCyclic });
        this.stepIndex = 0;
        this._applyStep({ animate: true });
      },
      onSetHudMode: (mode) => {
        this.hudMode = mode === 'glossary' ? 'glossary' : 'proofs';
        this._syncHUD();
      },
      onGlossaryInspectWitness: (entry) => {
        if (!this.hypergraphScene || !this.onNavigate) return;
        const exampleHg = resolveGlossaryExample(entry);
        this.hypergraphScene.setHypergraph(exampleHg, {
          resetLayoutMode: true,
          openTab: 'encyclopedia',
          witnessKey: entry.witnessKey || null,
        });
        this.onNavigate(this.hypergraphScene);
      },
      onGlossaryOpenGrid: (entry) => {
        if (!this.propertyGalleryScene || !this.onNavigate) return;
        if (entry.booleanQuery) {
          this.propertyGalleryScene.setBooleanQuery?.(entry.booleanQuery);
        } else if (entry.galleryId) {
          this.propertyGalleryScene.setGallery?.(entry.galleryId);
        }
        this.onNavigate(this.propertyGalleryScene);
      },
      onGlossaryOpenProof: (proofId) => {
        this.hudMode = 'proofs';
        this.setProof(proofId, 0);
      },
      onOpenConjectures: () => {
        if (this.conjecturesScene && this.onNavigate) {
          const cur = this.steps[this.stepIndex]?.leftHg;
          if (cur) this.conjecturesScene.setHypergraph?.(cur);
          this.onNavigate(this.conjecturesScene);
        }
      },
      onOpenEncyclopedia: () => {
        if (this.hypergraphScene && this.onNavigate) {
          const cur = this.steps[this.stepIndex]?.leftHg;
          if (cur) this.hypergraphScene.setHypergraph(cur, { resetLayoutMode: false });
          this.onNavigate(this.hypergraphScene);
        }
      },
    });

    this._applyStep({ animate: false });
  }

  _buildAmbientStars() {
    const count = 110;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      pos[i * 3] = (Math.random() - 0.5) * 24;
      pos[i * 3 + 1] = (Math.random() - 0.5) * 16;
      pos[i * 3 + 2] = -4 - Math.random() * 10;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.stars = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        color: 0x64748b,
        size: 0.042,
        transparent: true,
        opacity: 0.44,
        depthWrite: false,
      })
    );
    this.scene.add(this.stars);
  }

  _buildBridge() {
    const curve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(-0.95, 0.5, 0),
      new THREE.Vector3(0, 1.25, 0.35),
      new THREE.Vector3(0.95, 0.5, 0)
    );
    const geo = new THREE.BufferGeometry().setFromPoints(curve.getPoints(30));
    const mat = new THREE.LineDashedMaterial({
      color: 0xc084fc,
      dashSize: 0.14,
      gapSize: 0.08,
      transparent: true,
      opacity: 0.85,
    });
    this.bridgeLine = new THREE.Line(geo, mat);
    this.bridgeLine.computeLineDistances();
    this.bridgeLine.visible = false;
    this.stageRig.add(this.bridgeLine);
  }

  _clearModels() {
    if (this.leftModel) {
      this.leftRig.remove(this.leftModel.group);
      this.leftModel.dispose();
      this.leftModel = null;
    }
    if (this.rightModel) {
      this.rightRig.remove(this.rightModel.group);
      this.rightModel.dispose();
      this.rightModel = null;
    }
    if (this._chordLines) {
      this.chordsGroup.remove(this._chordLines);
      this._chordLines.geometry?.dispose?.();
      this._chordLines.material?.dispose?.();
      this._chordLines = null;
    }
  }

  _buildTwoSectionChords(hg, model) {
    if (!hg || !model?.layout?.vertexPositions) return;
    const m = hg.matrix || [];
    const positions = model.layout.vertexPositions;
    const scale = model.group.scale.x || 1;
    const pairs = new Set();
    const pts = [];

    for (let e = 0; e < m.length; e += 1) {
      const verts = [];
      for (let v = 0; v < m[e].length; v += 1) {
        if (m[e][v]) verts.push(v);
      }
      for (let a = 0; a < verts.length; a += 1) {
        for (let b = a + 1; b < verts.length; b += 1) {
          const key = `${verts[a]}-${verts[b]}`;
          if (pairs.has(key)) continue;
          pairs.add(key);
          const pA = positions[verts[a]];
          const pB = positions[verts[b]];
          if (pA && pB) {
            pts.push(
              new THREE.Vector3(pA[0] * scale, pA[1] * scale, pA[2] * scale),
              new THREE.Vector3(pB[0] * scale, pB[1] * scale, pB[2] * scale)
            );
          }
        }
      }
    }

    if (pts.length > 0) {
      this._chordLines = new THREE.LineSegments(
        new THREE.BufferGeometry().setFromPoints(pts),
        new THREE.LineBasicMaterial({
          color: 0xfb7185,
          transparent: true,
          opacity: 0.92,
          toneMapped: false,
        })
      );
      this._chordLines.raycast = () => {};
      this.chordsGroup.add(this._chordLines);
    }
  }

  setProof(proofId, stepIndex = 0, { gyoCyclic = null } = {}) {
    if (PROOF_CATALOG.some((p) => p.id === proofId)) {
      this.proofId = proofId;
    }
    if (gyoCyclic !== null) this.gyoCyclic = Boolean(gyoCyclic);
    this.steps = buildVisualProofSteps(this.proofId, { gyoCyclic: this.gyoCyclic });
    this.stepIndex = Math.max(0, Math.min(stepIndex, this.steps.length - 1));
    this.autoPlaying = false;
    this._applyStep({ animate: true });
    if (this.isSceneActive) {
      achievements.recordVisualProof?.();
    }
  }

  setStep(idx) {
    const clamped = Math.max(0, Math.min(idx, this.steps.length - 1));
    if (clamped === this.stepIndex && this.leftModel) return;
    this.stepIndex = clamped;
    audioEngine.playNote(NOTE_FREQUENCIES.PORTAL);
    this._applyStep({ animate: true });
  }

  _applyStep({ animate = true } = {}) {
    this._clearModels();
    const step = this.steps[this.stepIndex] || this.steps[0];
    if (!step) return;

    const hasRight = Boolean(step.rightHg);
    const leftScale = hasRight ? 0.78 : 1.0;

    if (step.leftHg) {
      this.leftModel = buildHypergraphModel(step.leftHg, {
        layoutMode:
          step.leftHg.numEdges > 3 && step.leftHg.numVertices > 3 ? 'force-hull-3d' : 'auto',
        scale: leftScale,
        interactive: false,
      });
      this.leftRig.add(this.leftModel.group);
    }

    if (hasRight) {
      this.rightModel = buildHypergraphModel(step.rightHg, {
        layoutMode:
          step.rightHg.numEdges > 3 && step.rightHg.numVertices > 3 ? 'force-hull-3d' : 'auto',
        scale: 0.78,
        interactive: false,
      });
      this.rightRig.add(this.rightModel.group);
      this.rightRig.visible = true;
      this.bridgeLine.visible = true;

      if (step.showTwoSectionRight) {
        this._buildTwoSectionChords(step.rightHg, this.rightModel);
      }

      gsap.killTweensOf(this.leftRig.position);
      gsap.killTweensOf(this.rightRig.position);
      gsap.killTweensOf(this.rightRig.scale);
      if (animate) {
        this.rightRig.position.set(1.92, 0, 0);
        this.rightRig.scale.setScalar(0.05);
        gsap.to(this.leftRig.position, { x: -1.92, duration: 0.55, ease: 'power3.out' });
        gsap.to(this.rightRig.scale, { x: 1, y: 1, z: 1, duration: 0.6, ease: 'back.out(1.25)' });
      } else {
        this.leftRig.position.set(-1.92, 0, 0);
        this.rightRig.position.set(1.92, 0, 0);
        this.rightRig.scale.setScalar(1);
      }
    } else {
      this.rightRig.visible = false;
      this.bridgeLine.visible = false;
      gsap.killTweensOf(this.leftRig.position);
      if (animate) {
        gsap.to(this.leftRig.position, { x: 0, duration: 0.48, ease: 'power2.out' });
      } else {
        this.leftRig.position.set(0, 0, 0);
      }
    }

    if (step.leftHg) {
      this.favoriteCrystal.setFavorited(hypergraphBookmarks.isFavorited(step.leftHg));
    }

    this._updateStageAndCamera(animate);
    this._syncHUD();

    if (this.isSceneActive) {
      this.onStateSnapshot?.(
        this.getHistorySnapshot(),
        `Proof · ${this.proofId} #${this.stepIndex + 1}`
      );
    }
  }

  _updateStageAndCamera(animate = false) {
    if (!this.isSceneActive) return;
    const isNarrow = this.viewportWidth <= 960;
    const step = this.steps[this.stepIndex] || this.steps[0];
    const baseCam = step?.cameraPos || [0, 0.25, 6.8];
    const targetZ = baseCam[2] + (isNarrow ? 1.5 : 0);
    const stageX = isNarrow ? 0 : -1.45;

    gsap.killTweensOf(this.stageRig.position);
    if (animate) {
      gsap.to(this.stageRig.position, { x: stageX, y: 0.15, duration: 0.45, ease: 'power2.out' });
    } else {
      this.stageRig.position.set(stageX, 0.15, 0);
    }

    // Drive smooth camera framing cleanly through SpacetimeController so Orbit/Fly stay synced
    if (this.onCameraFocus) {
      this.onCameraFocus([baseCam[0], baseCam[1], targetZ], [0, 0, 0], animate ? 0.55 : 0);
    } else {
      this.camera.position.set(baseCam[0], baseCam[1], targetZ);
      this.camera.lookAt(0, 0, 0);
    }

    const aspect = Math.max(this.viewportWidth / Math.max(this.viewportHeight, 1), 0.35);
    const tanHalfFov = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const worldHalfW = targetZ * tanHalfFov * aspect;
    const worldHalfH = targetZ * tanHalfFov;
    this.favoriteCrystal.group.position.set(-worldHalfW * 0.74, worldHalfH * 0.36, 0.25);
  }

  _toggleFavoriteCurrent() {
    const cur = this.steps[this.stepIndex]?.leftHg;
    if (!cur) return;
    const nowFav = hypergraphBookmarks.toggleFavorite(cur);
    this.favoriteCrystal.setFavorited(nowFav, { celebrate: true });
  }

  _syncHUD() {
    this.hud.setState({
      proofId: this.proofId,
      stepIndex: this.stepIndex,
      steps: this.steps,
      gyoCyclic: this.gyoCyclic,
      hudMode: this.hudMode,
      autoPlaying: this.autoPlaying,
    });
  }

  getHistorySnapshot() {
    return {
      proofId: this.proofId,
      stepIndex: this.stepIndex,
      gyoCyclic: this.gyoCyclic,
      hudMode: this.hudMode,
      name: `${this.proofId} (${this.stepIndex + 1}/${this.steps.length})`,
    };
  }

  restoreHistorySnapshot(snap) {
    if (!snap) return;
    this.hudMode = snap.hudMode === 'glossary' ? 'glossary' : 'proofs';
    this.setProof(snap.proofId || 'berge-gilmore', snap.stepIndex || 0, {
      gyoCyclic: Boolean(snap.gyoCyclic),
    });
  }

  onEnter() {
    this.isSceneActive = true;
    this.viewportWidth = window.innerWidth;
    this.viewportHeight = window.innerHeight;
    this.camera.aspect = this.viewportWidth / Math.max(this.viewportHeight, 1);
    this.camera.updateProjectionMatrix();
    this.hud.mount();
    this._syncHUD();
    const cur = this.steps[this.stepIndex]?.leftHg;
    if (cur) this.favoriteCrystal.setFavorited(hypergraphBookmarks.isFavorited(cur));
    this.favoriteCrystal.show(this.camera);
    this._updateStageAndCamera(false);
    achievements.recordVisualProof?.();
  }

  onExit() {
    this.isSceneActive = false;
    this.autoPlaying = false;
    this.hud.unmount();
    this.favoriteCrystal.hide();
    document.body.style.cursor = 'default';
  }

  resize(width, height) {
    this.viewportWidth = Math.max(width || window.innerWidth, 1);
    this.viewportHeight = Math.max(height || window.innerHeight, 1);
    this.camera.aspect = this.viewportWidth / this.viewportHeight;
    this.camera.updateProjectionMatrix();
    if (this.isSceneActive) {
      this._updateStageAndCamera(false);
      this.favoriteCrystal.updateLabelPosition(this.camera);
    }
  }

  handleEscape() {
    if (this.hudMode === 'glossary') {
      this.hudMode = 'proofs';
      this._syncHUD();
      return true;
    }
    if (this.autoPlaying) {
      this.autoPlaying = false;
      this._syncHUD();
      return true;
    }
    return false;
  }

  onClick(raycaster) {
    if (!raycaster || !this.isSceneActive) return;
    audioEngine.unlock();
    if (this.favoriteCrystal.isHit(raycaster)) {
      this.favoriteCrystal.triggerClick();
    }
  }

  update(elapsedTime, deltaTime, renderer, raycaster, isActive = true) {
    const dt = Number.isFinite(deltaTime) ? THREE.MathUtils.clamp(deltaTime, -0.1, 0.1) : 0.016;
    const uiDt = Math.max(Math.abs(dt), 0.016);

    if (this.stars) this.stars.rotation.y = elapsedTime * 0.012;

    // Autoplay respects global Spacetime freeze / timeScale
    if (isActive && this.autoPlaying && dt > 0) {
      this._autoTimer += dt;
      if (this._autoTimer >= 3.6) {
        this._autoTimer = 0;
        const next = (this.stepIndex + 1) % this.steps.length;
        this.stepIndex = next;
        this._applyStep({ animate: true });
      }
    }

    const step = this.steps[this.stepIndex];
    this.leftRig.rotation.y = elapsedTime * 0.25;
    this.leftRig.rotation.x = Math.sin(elapsedTime * 0.3) * 0.12;
    this.leftModel?.updateVisuals({
      elapsedTime,
      dt,
      camera: this.camera,
      witness: step?.leftWitness || null,
    });

    if (this.rightRig.visible && this.rightModel) {
      this.rightRig.rotation.y = elapsedTime * 0.25;
      this.rightRig.rotation.x = Math.sin(elapsedTime * 0.3) * 0.12;
      this.rightModel.updateVisuals({
        elapsedTime: elapsedTime + 1.0,
        dt,
        camera: this.camera,
        witness: step?.rightWitness || null,
      });
    }

    const favHovered = this.favoriteCrystal.update(uiDt, this.camera, raycaster, isActive, true);
    if (isActive && raycaster) {
      document.body.style.cursor = favHovered ? 'pointer' : 'default';
    }

    if (!isActive) {
      renderer.render(this.scene, this.camera);
    }
  }

  dispose() {
    this.onExit();
    this._clearModels();
    this.favoriteCrystal.dispose();
    this.hud.dispose();
  }
}
