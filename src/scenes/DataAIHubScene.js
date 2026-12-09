/**
 * DataAIHubScene — Interactive 3D Data & AI Encyclopedia Hub (/data-ai) (P9.1)
 *
 * Displays all 14 Senior Data & AI Engineering domain groups arranged across
 * 3 vertical Wave orbital rings around a central 3D Neural Attention Lattice core:
 *   - Wave 1 (Data Engineering): cyan lower ring (5 groups)
 *   - Wave 2 (ML & Deep Learning): violet mid ring (4 groups)
 *   - Wave 3 (Modern AI, LLMs & MLOps): rose upper ring (5 groups)
 *
 * Live flagship groups render as luminous faceted polyhedra with mastery rings;
 * upcoming Wave 1/2/3 groups render as interactive translucent wireframe beacons.
 */

import * as THREE from 'three';
import {
  DATA_AI_GROUPS,
  DATA_AI_WAVES,
  getDataAIGroupById,
} from '../data/dataAI/manifest.js';
import { dataAIMastery } from '../data/dataAI/masteryStore.js';
import { audioEngine, NOTE_FREQUENCIES } from '../services/audioEngine.js';
import { a11yService } from '../services/a11yService.js';
import { achievements } from '../services/achievements.js';
import { DataAIHubHUD } from '../ui/DataAIHubHUD.js';
import {
  buildNeuralAttentionLatticeMini,
  createSubBloomLabelSprite,
  disposeObject3D,
} from './dataAI/sharedPrimitives.js';

export class DataAIHubScene {
  constructor(width, height) {
    this.sceneName = 'DataAIHub';
    this.parentScene = null;
    this.groupScene = null;
    this.topicScene = null;
    this.onNavigate = null;
    this.onNavigateQuery = null;
    this.onStateSnapshot = null;

    this.viewportWidth = Math.max(width || window.innerWidth, 1);
    this.viewportHeight = Math.max(height || window.innerHeight, 1);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x060913);

    this.defaultCameraZ = 6.75;
    this.previewCameraZ = 5.2;
    this.camera = new THREE.PerspectiveCamera(64, this.viewportWidth / this.viewportHeight, 0.1, 100);
    this.camera.position.set(0, 0.25, this.previewCameraZ);

    this.scene.add(new THREE.AmbientLight(0xdbeafe, 0.85));
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.5);
    keyLight.position.set(5, 7, 7);
    this.scene.add(keyLight);
    const cyanLight = new THREE.PointLight(0x22d3ee, 1.25, 24);
    cyanLight.position.set(-5, -2, 4);
    this.scene.add(cyanLight);
    const magentaLight = new THREE.PointLight(0xe879f9, 1.25, 24);
    magentaLight.position.set(5, 3, 4);
    this.scene.add(magentaLight);

    this._buildStars();

    this.stageGroup = new THREE.Group();
    this.scene.add(this.stageGroup);

    // Central 3D Neural Attention Lattice core
    this.centerLattice = buildNeuralAttentionLatticeMini({ scale: 1.08 });
    this.stageGroup.add(this.centerLattice.group);

    this.nodesGroup = new THREE.Group();
    this.stageGroup.add(this.nodesGroup);

    this.waveFilter = 'all';
    this.selectedGroupId = 'sql-query-internals';
    this._hoveredGroupId = null;
    this._groupNodes = [];
    this._hitTargets = [];
    this._edgeLines = [];
    this.isSceneActive = false;

    this._rebuildHub();

    this.hud = new DataAIHubHUD({
      onFilterWave: (wave) => this.setWaveFilter(wave),
      onSelectGroup: (groupId) => this.selectGroup(groupId),
      onOpenGroup: (groupId) => this.openGroup(groupId),
      onOpenTopic: (groupId, topicId) => this.openTopic(groupId, topicId),
    });

    this._unsubMastery = dataAIMastery.subscribe(() => {
      this._syncMasteryRings();
    });
  }

  _buildStars() {
    const count = 130;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      pos[i * 3] = (Math.random() - 0.5) * 24;
      pos[i * 3 + 1] = (Math.random() - 0.5) * 16;
      pos[i * 3 + 2] = -3.5 - Math.random() * 11;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.scene.add(
      new THREE.Points(
        geo,
        new THREE.PointsMaterial({ color: 0x94a3b8, size: 0.045, transparent: true, opacity: 0.45 })
      )
    );
  }

  _rebuildHub() {
    disposeObject3D(this.nodesGroup);
    while (this.nodesGroup.children.length > 0) {
      this.nodesGroup.remove(this.nodesGroup.children[0]);
    }
    this._groupNodes = [];
    this._hitTargets = [];
    this._edgeLines = [];

    // 3 Wave orbital rings
    for (const w of DATA_AI_WAVES) {
      const activeWave = this.waveFilter === 'all' || Number(this.waveFilter) === w.id;
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(w.ringRadius, 0.012, 8, 72),
        new THREE.MeshBasicMaterial({
          color: new THREE.Color(w.accent),
          transparent: true,
          opacity: activeWave ? 0.36 : 0.08,
        })
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = w.ringY;
      ring.raycast = () => {};
      this.nodesGroup.add(ring);
    }

    const posById = new Map();
    for (const g of DATA_AI_GROUPS) {
      posById.set(g.id, new THREE.Vector3(...g.hubPosition));
    }

    // Related-group semantic hyperedge filaments
    const seenEdges = new Set();
    for (const g of DATA_AI_GROUPS) {
      const fromPos = posById.get(g.id);
      const targets = [
        ...g.relatedGroups.applied,
        ...g.relatedGroups.siblings,
      ];
      for (const toId of targets) {
        const pairKey = [g.id, toId].sort().join('::');
        if (seenEdges.has(pairKey)) continue;
        const toPos = posById.get(toId);
        if (!toPos) continue;
        seenEdges.add(pairKey);
        const lineMat = new THREE.LineBasicMaterial({
          color: new THREE.Color(g.accent),
          transparent: true,
          opacity: 0.16,
          depthWrite: false,
        });
        const line = new THREE.Line(
          new THREE.BufferGeometry().setFromPoints([fromPos, toPos]),
          lineMat
        );
        line.raycast = () => {};
        this.nodesGroup.add(line);
        this._edgeLines.push({ line, mat: lineMat, a: g.id, b: toId });
      }
    }

    // 14 Group 3D Nodes
    for (const g of DATA_AI_GROUPS) {
      const holder = new THREE.Group();
      holder.position.set(...g.hubPosition);
      const isLive = g.liveCount > 0;
      const matchesFilter = this.waveFilter === 'all' || Number(this.waveFilter) === g.wave;
      const col = new THREE.Color(g.accent);

      const geom =
        g.wave === 1
          ? new THREE.OctahedronGeometry(isLive ? 0.32 : 0.23, 0)
          : g.wave === 2
          ? new THREE.IcosahedronGeometry(isLive ? 0.32 : 0.23, 0)
          : new THREE.DodecahedronGeometry(isLive ? 0.32 : 0.23, 0);

      const mat = new THREE.MeshStandardMaterial({
        color: col,
        emissive: col,
        emissiveIntensity: isLive ? 0.56 : 0.2,
        roughness: 0.28,
        metalness: 0.24,
        transparent: true,
        opacity: matchesFilter ? (isLive ? 0.94 : 0.44) : 0.16,
        wireframe: !isLive,
      });
      const mesh = new THREE.Mesh(geom, mat);
      holder.add(mesh);

      // Mastery Halo Ring
      const mastery = dataAIMastery.getGroupMastery(g.id);
      const haloMat = new THREE.MeshBasicMaterial({
        color: mastery.masteredTopics > 0 ? 0xfbbf24 : col,
        transparent: true,
        opacity: matchesFilter ? (mastery.masteredTopics > 0 ? 0.92 : isLive ? 0.55 : 0.2) : 0.06,
      });
      const halo = new THREE.Mesh(
        new THREE.TorusGeometry(isLive ? 0.44 : 0.33, 0.015, 8, 36),
        haloMat
      );
      halo.rotation.x = Math.PI * 0.42;
      halo.raycast = () => {};
      holder.add(halo);

      // Sub-bloom sprite label
      const lbl = createSubBloomLabelSprite(`${g.symbol} ${g.fallbackTitle}`, {
        subtext: isLive ? `LIVE · ${g.liveCount}/${g.totalCount}` : `Wave ${g.wave}`,
        accent: g.accent,
        scale: isLive ? 0.72 : 0.56,
        maxWidth: 310,
      });
      lbl.position.set(0, isLive ? 0.58 : 0.46, 0);
      lbl.visible = matchesFilter;
      holder.add(lbl);

      // Generous hit box covering both the 3D crystal node and its floating label pill
      const hit = new THREE.Mesh(
        new THREE.BoxGeometry(1.05, 0.95, 0.72),
        new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
      );
      hit.position.set(0, 0.22, 0);
      hit.userData = { groupId: g.id };
      holder.add(hit);
      this._hitTargets.push(hit);

      this.nodesGroup.add(holder);
      this._groupNodes.push({
        group: g,
        holder,
        mesh,
        mat,
        halo,
        haloMat,
        lbl,
        basePos: new THREE.Vector3(...g.hubPosition),
      });
    }
  }

  _syncMasteryRings() {
    for (const entry of this._groupNodes) {
      const m = dataAIMastery.getGroupMastery(entry.group.id);
      entry.haloMat.color.set(m.masteredTopics > 0 ? 0xfbbf24 : entry.group.accent);
    }
  }

  setWaveFilter(wave = 'all') {
    this.waveFilter = wave === 'all' ? 'all' : Number(wave);
    this._rebuildHub();
    this.hud.setState({ waveFilter: this.waveFilter, selectedGroupId: this.selectedGroupId });
    this._emitSnapshot();
  }

  selectGroup(groupId) {
    const g = getDataAIGroupById(groupId);
    if (!g) return;
    this.selectedGroupId = g.id;
    this.hud.setState({ selectedGroupId: g.id });
    this._emitSnapshot();
  }

  openGroup(groupId) {
    const g = getDataAIGroupById(groupId);
    if (!g || !this.groupScene || !this.onNavigate) return;
    this.groupScene.setGroup(g.id);
    this.onNavigate(this.groupScene);
  }

  openTopic(groupId, topicId) {
    if (!this.topicScene || !this.onNavigate) return;
    this.topicScene.setTopic(groupId, topicId);
    this.onNavigate(this.topicScene);
  }

  _emitSnapshot() {
    this.onStateSnapshot?.(this.getHistorySnapshot(), 'Data & AI Hub');
  }

  getHistorySnapshot() {
    return {
      waveFilter: this.waveFilter,
      selectedGroupId: this.selectedGroupId,
    };
  }

  restoreHistorySnapshot(snap = {}) {
    if (snap?.waveFilter !== undefined) {
      this.waveFilter = snap.waveFilter === 'all' ? 'all' : Number(snap.waveFilter) || 'all';
    }
    if (snap?.selectedGroupId && getDataAIGroupById(snap.selectedGroupId)) {
      this.selectedGroupId = snap.selectedGroupId;
    }
    this._rebuildHub();
    if (this.isSceneActive) {
      this.hud.setState({ waveFilter: this.waveFilter, selectedGroupId: this.selectedGroupId });
    }
  }

  getSpatialPromptContext() {
    return {
      sceneName: 'DataAIHub',
      snapshot: this.getHistorySnapshot(),
    };
  }

  onEnter() {
    this.isSceneActive = true;
    this.camera.position.set(0, 0.35, this.defaultCameraZ);
    this.camera.lookAt(0, 0.1, 0);
    this.hud.show({ waveFilter: this.waveFilter, selectedGroupId: this.selectedGroupId });
    achievements.recordDataAIVisit?.('hub');
    this._emitSnapshot();
  }

  onExit() {
    this.isSceneActive = false;
    this._hoveredGroupId = null;
    this.hud.hide();
    if (document.body.style.cursor === 'pointer') {
      document.body.style.cursor = 'default';
    }
  }

  resize(width, height) {
    this.onResize(width, height);
  }

  onResize(width, height) {
    this.viewportWidth = Math.max(width || window.innerWidth, 1);
    this.viewportHeight = Math.max(height || window.innerHeight, 1);
    this.camera.aspect = this.viewportWidth / this.viewportHeight;
    this.camera.updateProjectionMatrix();
  }

  onPointerMove(raycaster) {
    if (!this.isSceneActive) return;
    const hits = raycaster.intersectObjects(this._hitTargets, false);
    const nextHover = hits.length > 0 ? hits[0].object.userData.groupId : null;
    if (nextHover !== this._hoveredGroupId) {
      this._hoveredGroupId = nextHover;
      document.body.style.cursor = nextHover ? 'pointer' : 'default';
      if (nextHover) {
        audioEngine.playNote(NOTE_FREQUENCIES.DATA_AI, { fromGesture: false });
      }
      for (const edge of this._edgeLines) {
        const highlight = nextHover && (edge.a === nextHover || edge.b === nextHover);
        edge.mat.opacity = highlight ? 0.72 : 0.15;
      }
    }
  }

  onClick(raycaster, navigate) {
    if (!this.isSceneActive || !raycaster) return;
    const hits = raycaster.intersectObjects(this._hitTargets, false);
    if (hits.length === 0) return;
    const groupId = hits[0].object.userData.groupId;
    audioEngine.unlock();
    audioEngine.playNote(NOTE_FREQUENCIES.PORTAL, { fromGesture: true });
    this.selectedGroupId = groupId;
    const navFn = typeof navigate === 'function' ? navigate : this.onNavigate;
    if (this.groupScene && navFn) {
      this.groupScene.setGroup(groupId);
      navFn(this.groupScene);
    }
  }

  onPointerClick(raycaster, navigate) {
    this.onClick(raycaster, navigate);
  }

  update(elapsed, delta = 0.016, renderer = null, raycaster = null, isActive = true) {
    if (isActive && raycaster) {
      this.onPointerMove(raycaster);
    }
    const reduced = a11yService.isReducedMotion();
    const rate = reduced ? 0.14 : 1.0;
    this.centerLattice.animate(elapsed, rate);
    if (!reduced) {
      this.stageGroup.rotation.y = Math.sin(elapsed * 0.14) * 0.18;
    }

    for (const entry of this._groupNodes) {
      const isFocus =
        entry.group.id === this._hoveredGroupId || entry.group.id === this.selectedGroupId;
      const targetScale = isFocus ? 1.24 : 1.0;
      entry.holder.scale.lerp(new THREE.Vector3(targetScale, targetScale, targetScale), 0.14);
      if (!reduced) {
        entry.mesh.rotation.y = elapsed * (entry.group.liveCount > 0 ? 0.65 : 0.28);
        entry.halo.rotation.z = -elapsed * 0.45;
      }
    }
  }
}
