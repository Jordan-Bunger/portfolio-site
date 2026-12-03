/**
 * RelationCubeScene — 3D (D / O / S) Fundamental Relation Cube Hypergraph
 *
 * Displays the 8 fundamental classes of hypergraphs by binary relation presence/absence
 * (Disjoint, Overlapping, Subsetting) as an actual 3D Cube Hypergraph:
 * - X-axis = D (Disjoint), Y-axis = O (Overlapping), Z-axis = S (Subsetting)
 * - 12 Hamming-distance-1 edges color-coded by relation bit
 * - 3 toggleable translucent 3D face-hyperedge planes (D=1, O=1, S=1)
 * - Every corner vertex is a crystalline 3D chamber containing a live nested 3D grid
 *   of ALL n = 0, 1, 2, 3 hypergraph members of that class!
 * - Clicking any corner chamber navigates straight to PropertyGalleryScene for that class.
 */

import * as THREE from 'three';
import {
  RELATION_CUBE_FACES,
  RELATION_CUBE_VERTICES,
  computeGrid3DLayout,
} from '../math/propertyGalleries.js';
import { buildHypergraphModel } from './components/HypergraphMeshBuilder.js';
import { RelationCubeHUD } from '../ui/RelationCubeHUD.js';
import { audioEngine, NOTE_FREQUENCIES } from '../services/audioEngine.js';

const CUBE_HALF_SPAN = 2.05;
const CHAMBER_SIZE = 1.44;

export class RelationCubeScene {
  constructor(width, height) {
    this.sceneName = 'RelationCube';
    this.parentScene = null;
    this.hypergraphScene = null;
    this.propertyGalleryScene = null;
    this.onNavigate = null;

    this.viewportWidth = Math.max(width || window.innerWidth, 1);
    this.viewportHeight = Math.max(height || window.innerHeight, 1);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x060913);

    this.camera = new THREE.PerspectiveCamera(
      60,
      this.viewportWidth / this.viewportHeight,
      0.1,
      120
    );
    this.camera.position.set(5.4, 3.6, 8.2);
    this.camera.lookAt(0, 0, 0);

    this.scene.add(new THREE.AmbientLight(0xdbeafe, 0.8));
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.5);
    keyLight.position.set(7, 8, 9);
    this.scene.add(keyLight);
    const pinkRim = new THREE.PointLight(0xff2a5f, 1.15, 32);
    pinkRim.position.set(-7, 2, 5);
    this.scene.add(pinkRim);
    const blueRim = new THREE.PointLight(0x00b4ff, 1.25, 32);
    blueRim.position.set(7, -3, 5);
    this.scene.add(blueRim);

    this.stageRig = new THREE.Group();
    this.scene.add(this.stageRig);

    this.cubeGroup = new THREE.Group();
    this.stageRig.add(this.cubeGroup);

    this.vertexNodes = [];
    this.hitTargets = [];
    this.faceMeshes = new Map();
    this._nestedModels = [];
    this._hoveredBits = null;
    this._hudHoveredBits = null;
    this.isSceneActive = false;

    this._projVec = new THREE.Vector3();
    this._worldPos = new THREE.Vector3();

    this._buildAmbientStars();
    this._buildCubeEdgesAndFaces();
    this._buildEightClassChambers();
    this._buildCornerLabels();

    this.hud = new RelationCubeHUD({
      onOpenClassGallery: (classId) => this._openClassGallery(classId),
      onHoverClass: (bits) => {
        this._hudHoveredBits = bits;
      },
      onToggleFace: (faceId, visible) => {
        const fm = this.faceMeshes.get(faceId);
        if (fm) fm.visible = visible;
      },
      onOpenAllProperties: () => this._openClassGallery('all-catalog'),
      onBackEncyclopedia: () => {
        if (this.hypergraphScene && this.onNavigate) {
          this.onNavigate(this.hypergraphScene);
        }
      },
    });
  }

  _buildAmbientStars() {
    const count = 130;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      pos[i * 3] = (Math.random() - 0.5) * 26;
      pos[i * 3 + 1] = (Math.random() - 0.5) * 18;
      pos[i * 3 + 2] = -5 - Math.random() * 12;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.stars = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        color: 0x64748b,
        size: 0.045,
        transparent: true,
        opacity: 0.48,
        depthWrite: false,
      })
    );
    this.scene.add(this.stars);
  }

  _coordsToWorld([d, o, s]) {
    return new THREE.Vector3(
      d ? CUBE_HALF_SPAN : -CUBE_HALF_SPAN,
      o ? CUBE_HALF_SPAN : -CUBE_HALF_SPAN,
      s ? CUBE_HALF_SPAN : -CUBE_HALF_SPAN
    );
  }

  _buildCubeEdgesAndFaces() {
    const axisColors = [0xff2a5f, 0x00b4ff, 0xfbbf24]; // D, O, S

    // 12 Hamming-distance-1 edges connecting the 8 (D,O,S) vertices
    for (let i = 0; i < RELATION_CUBE_VERTICES.length; i += 1) {
      for (let j = i + 1; j < RELATION_CUBE_VERTICES.length; j += 1) {
        const a = RELATION_CUBE_VERTICES[i].coords;
        const b = RELATION_CUBE_VERTICES[j].coords;
        const diffs = [];
        for (let k = 0; k < 3; k += 1) {
          if (a[k] !== b[k]) diffs.push(k);
        }
        if (diffs.length !== 1) continue;

        const axisIdx = diffs[0];
        const pA = this._coordsToWorld(a);
        const pB = this._coordsToWorld(b);
        const line = new THREE.Line(
          new THREE.BufferGeometry().setFromPoints([pA, pB]),
          new THREE.LineBasicMaterial({
            color: axisColors[axisIdx],
            transparent: true,
            opacity: 0.65,
          })
        );
        line.raycast = () => {};
        this.cubeGroup.add(line);
      }
    }

    // 3 Translucent Face Hyperedge Envelopes (D=1, O=1, S=1 — each wrapping 4 vertices!)
    const planeSize = CUBE_HALF_SPAN * 2 + CHAMBER_SIZE * 0.65;
    for (const face of RELATION_CUBE_FACES) {
      const geo = new THREE.PlaneGeometry(planeSize, planeSize);
      const mat = new THREE.MeshPhysicalMaterial({
        color: face.accentHex,
        emissive: face.accentHex,
        emissiveIntensity: 0.16,
        transparent: true,
        opacity: 0.065,
        roughness: 0.25,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const plane = new THREE.Mesh(geo, mat);
      plane.raycast = () => {};

      if (face.axis === 'D') {
        plane.position.set(CUBE_HALF_SPAN, 0, 0);
        plane.rotation.y = Math.PI / 2;
      } else if (face.axis === 'O') {
        plane.position.set(0, CUBE_HALF_SPAN, 0);
        plane.rotation.x = Math.PI / 2;
      } else if (face.axis === 'S') {
        plane.position.set(0, 0, CUBE_HALF_SPAN);
      }

      const border = new THREE.LineSegments(
        new THREE.EdgesGeometry(geo),
        new THREE.LineBasicMaterial({
          color: face.accentHex,
          transparent: true,
          opacity: 0.3,
        })
      );
      border.raycast = () => {};
      plane.add(border);

      this.cubeGroup.add(plane);
      this.faceMeshes.set(face.id, plane);
    }
  }

  _buildEightClassChambers() {
    const boxGeo = new THREE.BoxGeometry(CHAMBER_SIZE, CHAMBER_SIZE, CHAMBER_SIZE);
    const boxEdgeGeo = new THREE.EdgesGeometry(boxGeo);
    const hitGeo = new THREE.BoxGeometry(CHAMBER_SIZE * 1.12, CHAMBER_SIZE * 1.12, CHAMBER_SIZE * 1.12);
    const hitMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });

    for (const v of RELATION_CUBE_VERTICES) {
      const worldCenter = this._coordsToWorld(v.coords);
      const chamber = new THREE.Group();
      chamber.position.copy(worldCenter);

      // Subtle translucent glass containment chamber
      const shellMat = new THREE.MeshPhysicalMaterial({
        color: v.accentHex,
        emissive: v.accentHex,
        emissiveIntensity: 0.14,
        transparent: true,
        opacity: 0.075,
        roughness: 0.22,
        depthWrite: false,
      });
      const shell = new THREE.Mesh(boxGeo, shellMat);
      shell.raycast = () => {};
      chamber.add(shell);

      const edgeMat = new THREE.LineBasicMaterial({
        color: v.accentHex,
        transparent: true,
        opacity: 0.68,
        toneMapped: false,
      });
      const edges = new THREE.LineSegments(boxEdgeGeo, edgeMat);
      edges.raycast = () => {};
      chamber.add(edges);

      // Arrange ALL n = 0, 1, 2, 3 members of this (D,O,S) class in a nested 3D grid inside the chamber!
      const members = v.members;
      const count = members.length;
      const spacing = count > 8 ? 0.36 : count > 4 ? 0.44 : 0.52;
      const miniScale = count > 8 ? 0.078 : count > 4 ? 0.102 : 0.128;
      const grid = computeGrid3DLayout(count, {
        spacingX: spacing,
        spacingY: spacing,
        spacingZ: spacing,
      });

      const miniGroup = new THREE.Group();
      members.forEach((hg, idx) => {
        const p = grid.positions[idx];
        const model = buildHypergraphModel(hg, {
          layoutMode: 'auto',
          scale: miniScale,
          interactive: false,
          vertexScale: 1.25,
        });
        model.group.position.set(p[0], p[1], p[2]);
        miniGroup.add(model.group);
        this._nestedModels.push(model);
      });
      chamber.add(miniGroup);

      // Invisible clickable hit volume for the corner chamber
      const hit = new THREE.Mesh(hitGeo, hitMat);
      hit.userData = { cubeClassId: v.id, cubeBits: v.bits };
      chamber.add(hit);
      this.hitTargets.push(hit);

      this.cubeGroup.add(chamber);
      this.vertexNodes.push({
        meta: v,
        chamber,
        miniGroup,
        shellMat,
        edgeMat,
        hoverBlend: 0,
        labelEl: null,
      });
    }
  }

  _buildCornerLabels() {
    this.labelsLayer = document.createElement('div');
    this.labelsLayer.className = 'cube-labels-layer';
    this.labelsLayer.hidden = true;

    for (const node of this.vertexNodes) {
      const el = document.createElement('div');
      el.className = 'cube-vertex-label';
      el.textContent = `${node.meta.shortLabel} · ${node.meta.members.length}`;
      this.labelsLayer.appendChild(el);
      node.labelEl = el;
    }

    document.body.appendChild(this.labelsLayer);
  }

  _updateCornerLabels() {
    if (!this.isSceneActive || !this.labelsLayer || this.labelsLayer.hidden) return;
    this.camera.updateMatrixWorld();
    const w = window.innerWidth;
    const h = window.innerHeight;
    const focusBits = this._hoveredBits || this._hudHoveredBits;

    for (const node of this.vertexNodes) {
      const el = node.labelEl;
      if (!el) continue;
      node.chamber.getWorldPosition(this._worldPos);
      this._projVec.set(this._worldPos.x, this._worldPos.y - CHAMBER_SIZE * 0.62, this._worldPos.z);
      this._projVec.project(this.camera);

      if (this._projVec.z > 1) {
        el.style.opacity = '0';
        continue;
      }
      const x = (this._projVec.x * 0.5 + 0.5) * w;
      const y = (-this._projVec.y * 0.5 + 0.5) * h;
      el.style.opacity = '1';
      el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, 0)`;
      el.classList.toggle('is-hovered', node.meta.bits === focusBits);
    }
  }

  _openClassGallery(classId) {
    if (!this.propertyGalleryScene || !this.onNavigate) return;
    audioEngine.unlock();
    audioEngine.playNote(NOTE_FREQUENCIES.PORTAL, { fromGesture: true });
    this.propertyGalleryScene.setGallery(classId);
    this.onNavigate(this.propertyGalleryScene);
  }

  onEnter() {
    this.isSceneActive = true;
    this._hoveredBits = null;
    this._hudHoveredBits = null;
    this.resize(window.innerWidth, window.innerHeight);
    this.labelsLayer.hidden = false;
    this.hud.mount();
    this._updateCornerLabels();
  }

  onExit() {
    this.isSceneActive = false;
    this.labelsLayer.hidden = true;
    this.hud.unmount();
    document.body.style.cursor = 'default';
  }

  resize(width, height) {
    this.viewportWidth = Math.max(width || window.innerWidth, 1);
    this.viewportHeight = Math.max(height || window.innerHeight, 1);
    this.camera.aspect = this.viewportWidth / this.viewportHeight;
    this.camera.updateProjectionMatrix();

    const isNarrow = this.viewportWidth <= 920;
    this.stageRig.position.set(isNarrow ? 0 : -1.55, isNarrow ? 0.55 : 0.15, 0);
    if (!isNarrow) {
      this.camera.position.set(5.2, 3.4, 8.6);
    } else {
      this.camera.position.set(5.8, 3.8, 10.6);
    }
    this.camera.lookAt(0, 0, 0);
  }

  onClick(raycaster) {
    if (!raycaster || !this.isSceneActive) return;
    const hits = raycaster.intersectObjects(this.hitTargets, false);
    if (hits.length > 0) {
      const classId = hits[0].object.userData?.cubeClassId;
      if (classId) {
        this._openClassGallery(classId);
      }
    }
  }

  update(elapsedTime, deltaTime, renderer, raycaster, isActive = true) {
    const dt = Number.isFinite(deltaTime) ? THREE.MathUtils.clamp(deltaTime, -0.1, 0.1) : 0.016;
    const uiDt = Math.max(Math.abs(dt), 0.016);

    if (this.stars) this.stars.rotation.y = elapsedTime * 0.012;

    // Gentle orbital breathing rotation of the entire 3D Relation Cube
    this.cubeGroup.rotation.y = elapsedTime * 0.12;
    this.cubeGroup.rotation.x = Math.sin(elapsedTime * 0.14) * 0.08;

    let nextHover = null;
    if (isActive && raycaster) {
      const hits = raycaster.intersectObjects(this.hitTargets, false);
      if (hits.length > 0) {
        nextHover = hits[0].object.userData?.cubeBits || null;
      }
    }

    if (nextHover !== this._hoveredBits) {
      this._hoveredBits = nextHover;
      this.hud.setHoveredBits(nextHover || this._hudHoveredBits);
      if (nextHover) audioEngine.playNote(440);
    }

    if (isActive && raycaster) {
      document.body.style.cursor = nextHover ? 'pointer' : 'default';
    }

    const focusBits = this._hoveredBits || this._hudHoveredBits;
    for (const node of this.vertexNodes) {
      const isFocus = node.meta.bits === focusBits;
      node.hoverBlend += ((isFocus ? 1 : 0) - node.hoverBlend) * Math.min(1, uiDt * 10);
      node.chamber.scale.setScalar(1 + node.hoverBlend * 0.14);
      node.shellMat.opacity = 0.075 + node.hoverBlend * 0.16;
      node.edgeMat.opacity = 0.62 + node.hoverBlend * 0.38;
      node.miniGroup.rotation.y = elapsedTime * 0.32;
    }

    if (isActive) {
      this._updateCornerLabels();
    } else {
      renderer.render(this.scene, this.camera);
    }
  }

  dispose() {
    this.onExit();
    for (const m of this._nestedModels) m.dispose();
    this._nestedModels = [];
    if (this.labelsLayer && this.labelsLayer.parentNode) {
      this.labelsLayer.parentNode.removeChild(this.labelsLayer);
    }
    this.hud.dispose();
  }
}
