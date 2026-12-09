/**
 * HistoryScene — 3D Spatial Non-Destructive Branching DAG Timeline (P10.7)
 *
 * Renders the user's complete session navigation graph as a branching 3D DAG of
 * distinct scene-shaped polyhedra with crisp localized sub-bloom THREE.Sprite
 * scene-name labels, chronological spine & branch-fork splines, and translucent
 * hyperedge groupings.
 */

import * as THREE from 'three';
import { navigationHistory } from '../services/navigationHistory.js';
import { HistoryHUD } from '../ui/HistoryHUD.js';
import { audioEngine, NOTE_FREQUENCIES } from '../services/audioEngine.js';
import { navigatorTools } from '../services/navigatorTools.js';
import { subscribeLocale, t } from '../services/i18n.js';
import { createSubBloomLabelSprite } from './dataAI/sharedPrimitives.js';
import { createScenePolyhedron } from './components/historyPolyhedra.js';

const SCENE_LOCALE_KEYS = {
  Home: 'crumb.home',
  About: 'crumb.about',
  Contact: 'crumb.contact',
  Visitors: 'crumb.visitors',
  Structures: 'crumb.structures',
  DataAIHub: 'crumb.dataAI',
  DataAIGroup: 'crumb.dataAIGroup',
  DataAITopic: 'crumb.dataAITopic',
  Games: 'crumb.games',
  PuzzleHub: 'crumb.puzzleHub',
  Hypergraphs: 'crumb.hypergraphs',
  SoundProof: 'crumb.soundProof',
  HypergraphOps: 'crumb.ops',
  RelationCube: 'crumb.relationCube',
  PropertyGallery: 'crumb.propertyGallery',
  Conjectures: 'crumb.conjectures',
  VisualProofs: 'crumb.visualProofs',
  Favorites: 'crumb.favorites',
  SiteAtlas: 'crumb.siteAtlas',
  History: 'crumb.history',
  AchievementsHall: 'crumb.achievementsHall',
};

function getLocalizedSceneLabel(sceneName, fallbackLabel) {
  const key = SCENE_LOCALE_KEYS[sceneName];
  if (key) {
    return t(key, null, fallbackLabel || sceneName);
  }
  return fallbackLabel || sceneName;
}

export class HistoryScene {
  constructor(width, height) {
    this.sceneName = 'History';
    this.parentScene = null;
    this.onJumpToHistory = null; // Legacy index jump
    this.onJumpToHistoryNode = null; // P10.7 non-destructive DAG node jump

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
    this.camera.position.set(0, 0.4, 7.6);

    this.scene.add(new THREE.AmbientLight(0xdbeafe, 0.78));
    const keyLight = new THREE.PointLight(0xc4b5fd, 1.6, 30);
    keyLight.position.set(4, 5, 7);
    this.scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.78);
    rimLight.position.set(-5, -2, -4);
    this.scene.add(rimLight);

    this.timelineRig = new THREE.Group();
    this.scene.add(this.timelineRig);

    this._buildAmbientStars();

    this.nodes = [];
    this.hitTargets = [];
    this.hoveredNodeId = null;
    this.isSceneActive = false;

    this.hud = new HistoryHUD({
      onJump: (idx) => this.onJumpToHistory?.(idx),
      onJumpNode: (nodeId) => this.onJumpToHistoryNode?.(nodeId),
    });

    this._unsubHistory = null;
    this._unsubTraces = null;
    this._unsubLocale = null;
    this._pointerNdc = { x: 0, y: 0 };
    this._onPointerMove = (e) => {
      if (!this.isSceneActive) return;
      this._pointerNdc.x = (e.clientX / Math.max(window.innerWidth, 1)) * 2 - 1;
      this._pointerNdc.y = -(e.clientY / Math.max(window.innerHeight, 1)) * 2 + 1;
    };
  }

  _buildAmbientStars() {
    const count = 110;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      pos[i * 3] = (Math.random() - 0.5) * 20;
      pos[i * 3 + 1] = (Math.random() - 0.5) * 14;
      pos[i * 3 + 2] = -3 - Math.random() * 9;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.stars = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        color: 0x7c6fa0,
        size: 0.042,
        transparent: true,
        opacity: 0.52,
        depthWrite: false,
      })
    );
    this.scene.add(this.stars);
  }

  _clearTimeline() {
    while (this.timelineRig.children.length > 0) {
      const child = this.timelineRig.children.pop();
      child.traverse?.((obj) => {
        obj.geometry?.dispose?.();
        const mats = Array.isArray(obj.material)
          ? obj.material
          : obj.material
          ? [obj.material]
          : [];
        for (const m of mats) {
          m?.map?.dispose?.();
          m?.dispose?.();
        }
      });
    }
    this.nodes = [];
    this.hitTargets = [];
    this.hoveredNodeId = null;
  }

  _rebuildTimeline(snapshot) {
    this._clearTimeline();
    const visitNodes = snapshot?.visitNodes?.length ? snapshot.visitNodes : snapshot?.entries || [];
    const activeNodeId = snapshot?.activeNodeId ?? snapshot?.entries?.[snapshot.cursor]?.id ?? null;
    if (visitNodes.length === 0) return;

    const activeStackIds = new Set((snapshot?.entries || []).map((e) => e.id));
    const maxDepth = Math.max(1, ...visitNodes.map((n) => n.depth || 0));
    const spanX = Math.min(6.4, Math.max(2.8, (maxDepth + 1) * 0.92));

    // Assign deterministic Y/Z lane offsets per branchId so forked branches fan cleanly in 3D
    const uniqueBranches = [...new Set(visitNodes.map((n) => n.branchId ?? 0))].sort((a, b) => a - b);
    const branchLane = new Map();
    uniqueBranches.forEach((bId, rank) => {
      if (rank === 0) {
        branchLane.set(bId, { yOff: 0, zOff: 0 });
      } else {
        const sign = rank % 2 === 1 ? 1 : -1;
        const mag = Math.ceil(rank / 2);
        branchLane.set(bId, { yOff: sign * mag * 1.15, zOff: sign * mag * 0.48 });
      }
    });

    const posById = new Map();

    visitNodes.forEach((node, idx) => {
      const d = node.depth ?? idx;
      const frac = maxDepth === 0 ? 0 : d / maxDepth - 0.5;
      const lane = branchLane.get(node.branchId ?? 0) || { yOff: 0, zOff: 0 };
      const x = frac * spanX;
      const y = Math.sin(d * 0.85) * 0.52 + 0.12 + lane.yOff;
      const z = Math.cos(d * 0.85) * 0.55 - 0.1 + lane.zOff;
      const pos = new THREE.Vector3(x, y, z);
      posById.set(node.id, pos);

      const isCurrent = node.id === activeNodeId;
      const isOffBranch = activeStackIds.size > 0 && !activeStackIds.has(node.id);
      const baseColor = new THREE.Color(node.accent || '#38bdf8');

      const group = new THREE.Group();
      group.position.copy(pos);

      const geo = createScenePolyhedron(node.sceneName);
      const mat = new THREE.MeshStandardMaterial({
        color: baseColor.clone(),
        emissive: isCurrent ? new THREE.Color(0xfbbf24) : baseColor.clone(),
        emissiveIntensity: isCurrent ? 1.45 : isOffBranch ? 0.5 : 0.8,
        roughness: 0.28,
        metalness: 0.25,
        transparent: true,
        opacity: isOffBranch ? 0.72 : 0.94,
      });
      const mesh = new THREE.Mesh(geo, mat);
      group.add(mesh);

      const edges = new THREE.LineSegments(
        new THREE.EdgesGeometry(geo),
        new THREE.LineBasicMaterial({
          color: isCurrent ? 0xfde68a : baseColor.clone(),
          transparent: true,
          opacity: isOffBranch ? 0.58 : 0.88,
        })
      );
      edges.scale.setScalar(1.03);
      edges.raycast = () => {};
      mesh.add(edges);

      if (isCurrent) {
        const halo = new THREE.Mesh(
          new THREE.RingGeometry(0.42, 0.48, 36),
          new THREE.MeshBasicMaterial({
            color: new THREE.Color(2.0, 1.55, 0.35),
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.85,
            toneMapped: false,
          })
        );
        group.add(halo);
      }

      // Crisp localized sub-bloom (< 0.80 luminance) 3D Sprite scene-name label directly on every node!
      const displayScene = getLocalizedSceneLabel(node.sceneName, node.label);
      const branchTag = (node.branchId ?? 0) > 0 ? `B${node.branchId}` : '';
      const labelSprite = createSubBloomLabelSprite(displayScene, {
        subtext: branchTag ? `Branch ${node.branchId}` : '',
        accent: isCurrent ? '#fbbf24' : node.accent || '#38bdf8',
        scale: isCurrent ? 0.92 : 0.78,
        maxWidth: 260,
      });
      labelSprite.position.set(0, 0.56, 0);
      group.add(labelSprite);

      const hit = new THREE.Mesh(
        new THREE.SphereGeometry(0.48, 10, 10),
        new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
      );
      hit.userData.historyNodeId = node.id;
      hit.userData.historyIndex = idx;
      group.add(hit);
      this.hitTargets.push(hit);

      this.timelineRig.add(group);
      this.nodes.push({
        id: node.id,
        index: idx,
        group,
        mesh,
        mat,
        isCurrent,
        isOffBranch,
        hoverBlend: 0,
      });
    });

    // Directed DAG parent -> child curved splines (main spine violet; forked branches cyan/amber!)
    for (const node of visitNodes) {
      if (node.parentId == null) continue;
      const pPos = posById.get(node.parentId);
      const cPos = posById.get(node.id);
      if (!pPos || !cPos) continue;
      const isFork = (node.branchId ?? 0) > 0;
      const mid = pPos.clone().add(cPos).multiplyScalar(0.5);
      mid.y += isFork ? 0.24 : 0.08;
      const curve = new THREE.QuadraticBezierCurve3(pPos, mid, cPos);
      const lineGeo = new THREE.BufferGeometry().setFromPoints(curve.getPoints(18));
      const lineMat = new THREE.LineBasicMaterial({
        color: isFork ? 0x38bdf8 : 0xa78bfa,
        transparent: true,
        opacity: isFork ? 0.78 : 0.65,
      });
      this.timelineRig.add(new THREE.Line(lineGeo, lineMat));
    }

    // Translucent 3D hyperedge groupings encircling repeated visits to the same scene
    const byScene = new Map();
    visitNodes.forEach((n) => {
      const p = posById.get(n.id);
      if (!p) return;
      if (!byScene.has(n.sceneName)) byScene.set(n.sceneName, []);
      byScene.get(n.sceneName).push({ pos: p, accent: n.accent });
    });
    for (const groupItems of byScene.values()) {
      if (groupItems.length < 2) continue;
      const center = new THREE.Vector3();
      groupItems.forEach((it) => center.add(it.pos));
      center.divideScalar(groupItems.length);
      let maxD = 0.55;
      groupItems.forEach((it) => {
        maxD = Math.max(maxD, center.distanceTo(it.pos) + 0.45);
      });
      const shell = new THREE.Mesh(
        new THREE.SphereGeometry(maxD, 22, 16),
        new THREE.MeshPhysicalMaterial({
          color: new THREE.Color(groupItems[0].accent || '#818cf8'),
          transparent: true,
          opacity: 0.075,
          roughness: 0.25,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      );
      shell.position.copy(center);
      shell.scale.set(1, 0.72, 0.72);
      shell.raycast = () => {};
      this.timelineRig.add(shell);
    }

    // Golden Agent Trace Hyperedge envelopes grouping nodes traversed via ⌘K / Persona Tours / Hunter
    const agentTraces = navigatorTools.getAgentTraces();
    if (agentTraces.length > 0) {
      const tracedScenes = new Set();
      agentTraces.forEach((tr) => (tr.scenes || []).forEach((s) => tracedScenes.add(s)));
      const tracePts = [];
      visitNodes.forEach((n) => {
        const p = posById.get(n.id);
        if (p && tracedScenes.has(n.sceneName)) tracePts.push(p);
      });
      if (tracePts.length >= 2) {
        const center = new THREE.Vector3();
        tracePts.forEach((p) => center.add(p));
        center.divideScalar(tracePts.length);
        let maxD = 0.65;
        tracePts.forEach((p) => {
          maxD = Math.max(maxD, center.distanceTo(p) + 0.52);
        });
        const agentShell = new THREE.Mesh(
          new THREE.SphereGeometry(maxD, 24, 18),
          new THREE.MeshPhysicalMaterial({
            color: new THREE.Color(0xfbbf24),
            emissive: new THREE.Color(0xf59e0b),
            emissiveIntensity: 0.25,
            transparent: true,
            opacity: 0.09,
            roughness: 0.22,
            depthWrite: false,
            side: THREE.DoubleSide,
          })
        );
        agentShell.position.copy(center);
        agentShell.scale.set(1.06, 0.76, 0.76);
        agentShell.raycast = () => {};
        this.timelineRig.add(agentShell);

        const agentRim = new THREE.Mesh(
          new THREE.TorusGeometry(maxD * 0.92, 0.014, 8, 56),
          new THREE.MeshBasicMaterial({
            color: new THREE.Color(1.8, 1.35, 0.35),
            transparent: true,
            opacity: 0.45,
            toneMapped: false,
          })
        );
        agentRim.position.copy(center);
        agentRim.rotation.x = Math.PI * 0.42;
        agentRim.raycast = () => {};
        this.timelineRig.add(agentRim);
      }
    }
  }

  onEnter() {
    this.isSceneActive = true;
    this.viewportWidth = window.innerWidth;
    this.viewportHeight = window.innerHeight;
    this.resize(this.viewportWidth, this.viewportHeight);

    this.hud.mount();
    const snap = navigationHistory.getSnapshot();
    this.hud.render(snap, navigatorTools.getAgentTraces());
    this._rebuildTimeline(snap);

    this._unsubHistory = navigationHistory.subscribe((nextSnap) => {
      if (!this.isSceneActive) return;
      this.hud.render(nextSnap, navigatorTools.getAgentTraces());
      this._rebuildTimeline(nextSnap);
    });

    this._unsubTraces = navigatorTools.subscribe(() => {
      if (!this.isSceneActive) return;
      const curSnap = navigationHistory.getSnapshot();
      this.hud.render(curSnap, navigatorTools.getAgentTraces());
      this._rebuildTimeline(curSnap);
    });

    this._unsubLocale = subscribeLocale(() => {
      if (!this.isSceneActive) return;
      this._rebuildTimeline(navigationHistory.getSnapshot());
    });

    window.addEventListener('pointermove', this._onPointerMove, { passive: true });
  }

  onExit() {
    this.isSceneActive = false;
    window.removeEventListener('pointermove', this._onPointerMove);
    this._unsubHistory?.();
    this._unsubHistory = null;
    this._unsubTraces?.();
    this._unsubTraces = null;
    this._unsubLocale?.();
    this._unsubLocale = null;
    this.hud.unmount();
    document.body.style.cursor = 'default';
  }

  resize(width, height) {
    this.viewportWidth = Math.max(width || window.innerWidth, 1);
    this.viewportHeight = Math.max(height || window.innerHeight, 1);
    this.camera.aspect = this.viewportWidth / this.viewportHeight;
    this.camera.updateProjectionMatrix();

    const isNarrow = this.viewportWidth <= 860;
    this.timelineRig.position.set(isNarrow ? 0 : -1.15, isNarrow ? 0.55 : 0.25, 0);
    this.camera.position.z = isNarrow ? 9.0 : 7.4;
  }

  onClick(raycaster) {
    if (!raycaster || !this.isSceneActive) return;
    const hits = raycaster.intersectObjects(this.hitTargets, false);
    if (hits.length > 0) {
      const nodeId = hits[0].object.userData?.historyNodeId;
      const idx = hits[0].object.userData?.historyIndex;
      audioEngine.playNote(NOTE_FREQUENCIES.HISTORY, { fromGesture: true });
      if (nodeId != null && this.onJumpToHistoryNode) {
        this.onJumpToHistoryNode(nodeId);
      } else if (Number.isInteger(idx)) {
        this.onJumpToHistory?.(idx);
      }
    }
  }

  update(elapsedTime, deltaTime, renderer, raycaster, isActive = true) {
    const dt = Number.isFinite(deltaTime) ? THREE.MathUtils.clamp(deltaTime, -0.1, 0.1) : 0.016;
    if (this.stars) this.stars.rotation.y = elapsedTime * 0.014;

    if (isActive) {
      this.timelineRig.rotation.y +=
        (this._pointerNdc.x * 0.28 - this.timelineRig.rotation.y) * Math.min(1, dt * 4);
      this.timelineRig.rotation.x +=
        (-this._pointerNdc.y * 0.16 - this.timelineRig.rotation.x) * Math.min(1, dt * 4);
    }

    let nextHover = null;
    if (isActive && raycaster) {
      const hits = raycaster.intersectObjects(this.hitTargets, false);
      if (hits.length > 0) {
        nextHover = hits[0].object.userData?.historyNodeId ?? null;
      }
    }
    this.hoveredNodeId = nextHover;
    if (isActive && raycaster) {
      document.body.style.cursor = nextHover !== null ? 'pointer' : 'default';
    }

    for (const node of this.nodes) {
      node.mesh.rotation.y = elapsedTime * 0.5 + node.index * 0.4;
      node.mesh.rotation.x = elapsedTime * 0.25;
      const isHov = node.id === this.hoveredNodeId;
      node.hoverBlend += ((isHov ? 1 : 0) - node.hoverBlend) * Math.min(1, dt * 10);
      const s = (node.isCurrent ? 1.18 : 1.0) + node.hoverBlend * 0.28;
      node.mesh.scale.setScalar(s);
    }

    if (!isActive && renderer) {
      renderer.render(this.scene, this.camera);
    }
  }

  dispose() {
    this.onExit();
    this._clearTimeline();
    this.hud.dispose();
  }
}
