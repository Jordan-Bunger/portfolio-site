/**
 * HistoryScene — 3D Spatial Hypergraphical Breadcrumb Timeline
 *
 * Renders the user's live session navigation history as a winding 3D constellation
 * of scene-shaped polyhedra connected by a glowing chronological spline, with
 * translucent 3D hyperedge envelopes grouping repeated visits to the same scene.
 */

import * as THREE from 'three';
import { navigationHistory } from '../services/navigationHistory.js';
import { HistoryHUD } from '../ui/HistoryHUD.js';
import { audioEngine, NOTE_FREQUENCIES } from '../services/audioEngine.js';
import { navigatorTools } from '../services/navigatorTools.js';

function createScenePolyhedron(sceneName) {
  switch (sceneName) {
    case 'Home':
      return new THREE.TetrahedronGeometry(0.32, 0);
    case 'About':
      return new THREE.BoxGeometry(0.42, 0.42, 0.42);
    case 'Contact':
      return new THREE.IcosahedronGeometry(0.28, 0);
    case 'Visitors':
      return new THREE.DodecahedronGeometry(0.28, 0);
    case 'Hypergraphs':
      return new THREE.SphereGeometry(0.28, 18, 18);
    case 'SoundProof':
      return new THREE.CylinderGeometry(0.22, 0.22, 0.42, 8);
    case 'HypergraphOps':
      return new THREE.OctahedronGeometry(0.3, 0);
    case 'Favorites':
      return new THREE.IcosahedronGeometry(0.3, 1);
    case 'RelationCube':
      return new THREE.BoxGeometry(0.4, 0.4, 0.4);
    case 'PropertyGallery':
      return new THREE.TorusGeometry(0.24, 0.08, 8, 16);
    case 'SiteAtlas':
      return new THREE.IcosahedronGeometry(0.29, 0);
    default:
      return new THREE.OctahedronGeometry(0.26, 0);
  }
}

export class HistoryScene {
  constructor(width, height) {
    this.sceneName = 'History';
    this.parentScene = null;
    this.onJumpToHistory = null; // Wired by SceneManager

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
    this.camera.position.set(0, 0.4, 7.2);

    this.scene.add(new THREE.AmbientLight(0xdbeafe, 0.72));
    const keyLight = new THREE.PointLight(0xc4b5fd, 1.6, 30);
    keyLight.position.set(4, 5, 7);
    this.scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.75);
    rimLight.position.set(-5, -2, -4);
    this.scene.add(rimLight);

    this.timelineRig = new THREE.Group();
    this.scene.add(this.timelineRig);

    this._buildAmbientStars();

    this.nodes = [];
    this.hitTargets = [];
    this.hoveredIndex = -1;
    this.isSceneActive = false;

    this.hud = new HistoryHUD({
      onJump: (idx) => this.onJumpToHistory?.(idx),
    });

    this._unsubHistory = null;
    this._unsubTraces = null;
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
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose?.());
        else obj.material?.dispose?.();
      });
    }
    this.nodes = [];
    this.hitTargets = [];
    this.hoveredIndex = -1;
  }

  _rebuildTimeline(snapshot) {
    this._clearTimeline();
    const entries = snapshot?.entries || [];
    const cursor = snapshot?.cursor ?? -1;
    if (entries.length === 0) return;

    const count = entries.length;
    const points = [];

    // Lay out breadcrumb nodes along a graceful 3D helical ribbon
    entries.forEach((entry, idx) => {
      const t = count === 1 ? 0 : idx / (count - 1) - 0.5;
      const x = t * Math.min(5.6, Math.max(2.6, count * 0.85));
      const y = Math.sin(idx * 0.85) * 0.92 + 0.15;
      const z = Math.cos(idx * 0.85) * 0.78 - 0.1;
      const pos = new THREE.Vector3(x, y, z);
      points.push(pos);

      const isCurrent = idx === cursor;
      const isFuture = idx > cursor;
      const baseColor = new THREE.Color(entry.accent || '#38bdf8');

      const group = new THREE.Group();
      group.position.copy(pos);

      const geo = createScenePolyhedron(entry.sceneName);
      const mat = new THREE.MeshStandardMaterial({
        color: baseColor.clone(),
        emissive: isCurrent ? new THREE.Color(0xfbbf24) : baseColor.clone(),
        emissiveIntensity: isCurrent ? 1.5 : isFuture ? 0.35 : 0.75,
        roughness: 0.28,
        metalness: 0.25,
        transparent: true,
        opacity: isFuture ? 0.55 : 0.92,
      });
      const mesh = new THREE.Mesh(geo, mat);
      group.add(mesh);

      const edges = new THREE.LineSegments(
        new THREE.EdgesGeometry(geo),
        new THREE.LineBasicMaterial({
          color: isCurrent ? 0xfde68a : baseColor.clone(),
          transparent: true,
          opacity: isFuture ? 0.45 : 0.85,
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

      const hit = new THREE.Mesh(
        new THREE.SphereGeometry(0.46, 10, 10),
        new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
      );
      hit.userData.historyIndex = idx;
      group.add(hit);
      this.hitTargets.push(hit);

      this.timelineRig.add(group);
      this.nodes.push({ index: idx, group, mesh, mat, isCurrent, isFuture, hoverBlend: 0 });
    });

    // Chronological spine spline
    if (points.length >= 2) {
      const curve = new THREE.CatmullRomCurve3(points);
      const spineGeo = new THREE.BufferGeometry().setFromPoints(curve.getPoints(Math.max(24, count * 12)));
      const spineMat = new THREE.LineBasicMaterial({
        color: 0xa78bfa,
        transparent: true,
        opacity: 0.65,
      });
      this.timelineRig.add(new THREE.Line(spineGeo, spineMat));
    }

    // Translucent 3D hyperedge groupings encircling repeated visits to the same scene
    const byScene = new Map();
    entries.forEach((e, idx) => {
      if (!byScene.has(e.sceneName)) byScene.set(e.sceneName, []);
      byScene.get(e.sceneName).push({ pos: points[idx], accent: e.accent });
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
          opacity: 0.08,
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
      entries.forEach((e, idx) => {
        if (tracedScenes.has(e.sceneName)) tracePts.push(points[idx]);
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

    window.addEventListener('pointermove', this._onPointerMove, { passive: true });
  }

  onExit() {
    this.isSceneActive = false;
    window.removeEventListener('pointermove', this._onPointerMove);
    this._unsubHistory?.();
    this._unsubHistory = null;
    this._unsubTraces?.();
    this._unsubTraces = null;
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
    this.camera.position.z = isNarrow ? 8.6 : 7.0;
  }

  onClick(raycaster) {
    if (!raycaster || !this.isSceneActive) return;
    const hits = raycaster.intersectObjects(this.hitTargets, false);
    if (hits.length > 0) {
      const idx = hits[0].object.userData?.historyIndex;
      if (Number.isInteger(idx)) {
        audioEngine.playNote(NOTE_FREQUENCIES.HISTORY, { fromGesture: true });
        this.onJumpToHistory?.(idx);
      }
    }
  }

  update(elapsedTime, deltaTime, renderer, raycaster, isActive = true) {
    const dt = Number.isFinite(deltaTime) ? THREE.MathUtils.clamp(deltaTime, -0.1, 0.1) : 0.016;
    if (this.stars) this.stars.rotation.y = elapsedTime * 0.014;

    if (isActive) {
      this.timelineRig.rotation.y += (this._pointerNdc.x * 0.28 - this.timelineRig.rotation.y) * Math.min(1, dt * 4);
      this.timelineRig.rotation.x += (-this._pointerNdc.y * 0.16 - this.timelineRig.rotation.x) * Math.min(1, dt * 4);
    }

    let nextHover = -1;
    if (isActive && raycaster) {
      const hits = raycaster.intersectObjects(this.hitTargets, false);
      if (hits.length > 0) {
        nextHover = hits[0].object.userData?.historyIndex ?? -1;
      }
    }
    this.hoveredIndex = nextHover;
    if (isActive && raycaster) {
      document.body.style.cursor = nextHover !== -1 ? 'pointer' : 'default';
    }

    for (const node of this.nodes) {
      node.mesh.rotation.y = elapsedTime * 0.5 + node.index * 0.4;
      node.mesh.rotation.x = elapsedTime * 0.25;
      const isHov = node.index === this.hoveredIndex;
      node.hoverBlend += ((isHov ? 1 : 0) - node.hoverBlend) * Math.min(1, dt * 10);
      const s = (node.isCurrent ? 1.18 : 1.0) + node.hoverBlend * 0.28;
      node.mesh.scale.setScalar(s);
    }

    if (!isActive) {
      renderer.render(this.scene, this.camera);
    }
  }

  dispose() {
    this.onExit();
    this._clearTimeline();
    this.hud.dispose();
  }
}
