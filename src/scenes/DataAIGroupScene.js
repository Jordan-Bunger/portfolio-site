/**
 * DataAIGroupScene — Parameterized 3D Topic Group Scene (/data-ai/<group>) (P9.1)
 *
 * Displays the active group's 6 topics as a 3D hexagonal constellation with
 * Basic/Intermediate/Advanced difficulty rings, mastery halos, and clickable
 * perimeter 3D jump portals to related groups (Prerequisite / Sibling / Applied).
 */

import * as THREE from 'three';
import {
  DATA_AI_GROUPS,
  getDataAIGroupById,
} from '../data/dataAI/manifest.js';
import { getRelatedPortalsForGroup } from '../data/dataAI/relatedHypergraph.js';
import { dataAIMastery } from '../data/dataAI/masteryStore.js';
import { audioEngine, NOTE_FREQUENCIES } from '../services/audioEngine.js';
import { a11yService } from '../services/a11yService.js';
import { DataAIGroupHUD } from '../ui/DataAIGroupHUD.js';
import {
  createSubBloomLabelSprite,
  disposeObject3D,
} from './dataAI/sharedPrimitives.js';

const TIER_COLORS = {
  basic: 0x34d399,
  intermediate: 0x38bdf8,
  advanced: 0xfbbf24,
};

export class DataAIGroupScene {
  constructor(width, height) {
    this.sceneName = 'DataAIGroup';
    this.parentScene = null;
    this.hubScene = null;
    this.topicScene = null;
    this.onNavigate = null;
    this.onStateSnapshot = null;

    this.viewportWidth = Math.max(width || window.innerWidth, 1);
    this.viewportHeight = Math.max(height || window.innerHeight, 1);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x060913);

    this.defaultCameraZ = 6.2;
    this.previewCameraZ = 5.0;
    this.camera = new THREE.PerspectiveCamera(64, this.viewportWidth / this.viewportHeight, 0.1, 100);
    this.camera.position.set(0, 0.2, this.previewCameraZ);

    this.scene.add(new THREE.AmbientLight(0xdbeafe, 0.85));
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.5);
    keyLight.position.set(5, 6, 7);
    this.scene.add(keyLight);
    const rim = new THREE.PointLight(0x38bdf8, 1.25, 24);
    rim.position.set(-5, 2, 4);
    this.scene.add(rim);

    this.stageGroup = new THREE.Group();
    this.scene.add(this.stageGroup);

    this.groupId = DATA_AI_GROUPS[0].id;
    this.tierFilter = 'all';
    this.selectedTopicId = DATA_AI_GROUPS[0].topics[0].id;
    this._hoveredId = null;
    this._topicMeshes = [];
    this._hitTargets = [];
    this.isSceneActive = false;

    this._rebuildConstellation();

    this.hud = new DataAIGroupHUD({
      onBackHub: () => this.backToHub(),
      onFilterTier: (tier) => this.setTierFilter(tier),
      onSelectTopic: (topicId) => this.selectTopic(topicId),
      onOpenTopic: (gId, tId) => this.openTopic(gId, tId),
      onJumpGroup: (gId) => this.setGroup(gId),
    });

    this._unsubMastery = dataAIMastery.subscribe(() => {
      if (this.isSceneActive) this._rebuildConstellation();
    });
  }

  _rebuildConstellation() {
    disposeObject3D(this.stageGroup);
    while (this.stageGroup.children.length > 0) {
      this.stageGroup.remove(this.stageGroup.children[0]);
    }
    this._topicMeshes = [];
    this._hitTargets = [];

    const group = getDataAIGroupById(this.groupId) || DATA_AI_GROUPS[0];
    const accent = new THREE.Color(group.accent);

    // Central group emblem polyhedron
    const core = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.54, 1),
      new THREE.MeshStandardMaterial({
        color: accent,
        emissive: accent,
        emissiveIntensity: 0.42,
        wireframe: true,
      })
    );
    core.raycast = () => {};
    this.stageGroup.add(core);

    const coreLabel = createSubBloomLabelSprite(`${group.symbol} ${group.fallbackTitle}`, {
      subtext: `Wave ${group.wave} · ${group.liveCount}/${group.totalCount} LIVE`,
      accent: group.accent,
      scale: 0.84,
      maxWidth: 360,
    });
    coreLabel.position.set(0, 0.92, 0);
    this.stageGroup.add(coreLabel);

    // 6 Topics arranged on hexagonal 3D crown
    const radius = 2.25;
    group.topics.forEach((topic, idx) => {
      const a = (idx / group.topics.length) * Math.PI * 2 - Math.PI / 2;
      const x = Math.cos(a) * radius;
      const y = Math.sin(a) * 1.12;
      const z = Math.sin(a * 2) * 0.42;

      const isLive = topic.status === 'live';
      const matchesTier = this.tierFilter === 'all' || topic.primaryTier === this.tierFilter;
      const mastery = dataAIMastery.getTopicMastery(group.id, topic.id);
      const tierCol = new THREE.Color(TIER_COLORS[topic.primaryTier] || 0x38bdf8);

      const holder = new THREE.Group();
      holder.position.set(x, y, z);

      const mesh = new THREE.Mesh(
        new THREE.OctahedronGeometry(isLive ? 0.34 : 0.24, 0),
        new THREE.MeshStandardMaterial({
          color: isLive ? accent : tierCol,
          emissive: isLive ? accent : tierCol,
          emissiveIntensity: isLive ? 0.62 : 0.22,
          roughness: 0.26,
          metalness: 0.22,
          transparent: true,
          opacity: matchesTier ? (isLive ? 0.95 : 0.45) : 0.14,
          wireframe: !isLive,
        })
      );
      holder.add(mesh);

      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(isLive ? 0.46 : 0.34, 0.015, 8, 36),
        new THREE.MeshBasicMaterial({
          color: mastery.mastered ? 0xfbbf24 : tierCol,
          transparent: true,
          opacity: matchesTier ? (mastery.mastered ? 0.95 : 0.55) : 0.1,
        })
      );
      ring.rotation.x = Math.PI * 0.42;
      ring.raycast = () => {};
      holder.add(ring);

      const lbl = createSubBloomLabelSprite(topic.fallbackTitle, {
        subtext: isLive
          ? `LIVE · ${topic.primaryTier.toUpperCase()} (${mastery.solvedCount}/3)`
          : `Wave ${topic.wave} · ${topic.primaryTier}`,
        accent: isLive ? group.accent : '#94a3b8',
        scale: isLive ? 0.72 : 0.58,
        maxWidth: 320,
      });
      lbl.position.set(0, 0.54, 0);
      lbl.visible = matchesTier;
      holder.add(lbl);

      // Spoke line to center
      const spoke = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(x, y, z)]),
        new THREE.LineBasicMaterial({
          color: accent,
          transparent: true,
          opacity: matchesTier ? 0.32 : 0.07,
        })
      );
      spoke.raycast = () => {};
      this.stageGroup.add(spoke);

      const hit = new THREE.Mesh(
        new THREE.BoxGeometry(1.15, 0.95, 0.75),
        new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
      );
      hit.position.set(0, 0.22, 0);
      hit.userData = { kind: 'topic', topicId: topic.id, groupId: group.id };
      holder.add(hit);
      this._hitTargets.push(hit);

      this.stageGroup.add(holder);
      this._topicMeshes.push({ id: topic.id, holder, mesh, ring, isLive });
    });

    // Perimeter Related-Group 3D Jump Portals
    const relatedGroups = getRelatedPortalsForGroup(group.id, { maxPortals: 4 });
    relatedGroups.forEach((rg, idx) => {
      const x = -2.4 + (idx / Math.max(1, relatedGroups.length - 1)) * 4.8;
      const y = -2.05;
      const holder = new THREE.Group();
      holder.position.set(x, y, 0.35);

      const col = new THREE.Color(rg.accent || '#38bdf8');
      const gate = new THREE.Mesh(
        new THREE.TorusGeometry(0.22, 0.028, 10, 28),
        new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.85 })
      );
      holder.add(gate);

      const lbl = createSubBloomLabelSprite(`${rg.glyph} ${rg.title}`, {
        subtext: rg.relationLabel,
        accent: rg.accent || '#38bdf8',
        scale: 0.55,
        maxWidth: 280,
      });
      lbl.position.set(0, -0.36, 0);
      holder.add(lbl);

      const hit = new THREE.Mesh(
        new THREE.BoxGeometry(1.0, 0.72, 0.5),
        new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
      );
      hit.position.set(0, -0.14, 0);
      hit.userData = { kind: 'group-portal', groupId: rg.groupId };
      holder.add(hit);
      this._hitTargets.push(hit);

      this.stageGroup.add(holder);
    });
  }

  setGroup(groupId, { tierFilter = 'all' } = {}) {
    const g = getDataAIGroupById(groupId) || DATA_AI_GROUPS[0];
    this.groupId = g.id;
    this.tierFilter = tierFilter || 'all';
    const liveFirst = g.topics.find((t) => t.status === 'live') || g.topics[0];
    this.selectedTopicId = liveFirst?.id || null;
    this._rebuildConstellation();
    if (this.isSceneActive) {
      this.hud.setState({
        groupId: this.groupId,
        tierFilter: this.tierFilter,
        selectedTopicId: this.selectedTopicId,
      });
      this._emitSnapshot();
    }
  }

  setTierFilter(tier = 'all') {
    this.tierFilter = tier || 'all';
    this._rebuildConstellation();
    this.hud.setState({ tierFilter: this.tierFilter });
    this._emitSnapshot();
  }

  selectTopic(topicId) {
    this.selectedTopicId = topicId;
    this.hud.setState({ selectedTopicId: topicId });
  }

  openTopic(groupId, topicId) {
    if (!this.topicScene || !this.onNavigate) return;
    this.topicScene.setTopic(groupId || this.groupId, topicId);
    this.onNavigate(this.topicScene);
  }

  backToHub() {
    if (this.hubScene && this.onNavigate) {
      this.onNavigate(this.hubScene);
    }
  }

  _emitSnapshot() {
    const g = getDataAIGroupById(this.groupId);
    this.onStateSnapshot?.(this.getHistorySnapshot(), g ? g.fallbackTitle : 'Topic Group');
  }

  getHistorySnapshot() {
    return {
      groupId: this.groupId,
      tierFilter: this.tierFilter,
    };
  }

  restoreHistorySnapshot(snap = {}) {
    this.setGroup(snap?.groupId || this.groupId, { tierFilter: snap?.tierFilter || 'all' });
  }

  getSpatialPromptContext() {
    return {
      sceneName: 'DataAIGroup',
      snapshot: this.getHistorySnapshot(),
    };
  }

  onEnter() {
    this.isSceneActive = true;
    this.camera.position.set(0, 0.15, this.defaultCameraZ);
    this.camera.lookAt(0, -0.1, 0);
    this._rebuildConstellation();
    this.hud.show({
      groupId: this.groupId,
      tierFilter: this.tierFilter,
      selectedTopicId: this.selectedTopicId,
    });
    this._emitSnapshot();
  }

  onExit() {
    this.isSceneActive = false;
    this._hoveredId = null;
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
    const data = hits.length > 0 ? hits[0].object.userData : null;
    const nextId = data ? `${data.kind}:${data.topicId || data.groupId}` : null;
    if (nextId !== this._hoveredId) {
      this._hoveredId = nextId;
      document.body.style.cursor = nextId ? 'pointer' : 'default';
      if (nextId) {
        audioEngine.playNote(NOTE_FREQUENCIES.DATA_AI, { fromGesture: false });
      }
    }
  }

  onClick(raycaster, navigate) {
    if (!this.isSceneActive || !raycaster) return;
    const hits = raycaster.intersectObjects(this._hitTargets, false);
    if (hits.length === 0) return;
    const data = hits[0].object.userData;
    audioEngine.unlock();
    audioEngine.playNote(NOTE_FREQUENCIES.PORTAL, { fromGesture: true });

    if (data.kind === 'group-portal') {
      this.setGroup(data.groupId);
      return;
    }
    if (data.kind === 'topic') {
      this.selectedTopicId = data.topicId;
      const navFn = typeof navigate === 'function' ? navigate : this.onNavigate;
      if (this.topicScene && navFn) {
        this.topicScene.setTopic(data.groupId, data.topicId);
        navFn(this.topicScene);
      }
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
    if (!reduced) {
      this.stageGroup.rotation.y = Math.sin(elapsed * 0.16) * 0.12;
    }
    for (const item of this._topicMeshes) {
      const isFocus =
        item.id === this.selectedTopicId || this._hoveredId === `topic:${item.id}`;
      const s = isFocus ? 1.22 : 1.0;
      item.holder.scale.lerp(new THREE.Vector3(s, s, s), 0.15);
      if (!reduced) {
        item.mesh.rotation.y = elapsed * (item.isLive ? 0.72 : 0.3);
        item.ring.rotation.z = -elapsed * 0.45;
      }
    }
  }
}
