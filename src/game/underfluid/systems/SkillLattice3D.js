/**
 * SkillLattice3D — Interactive 3D Audiovisual 5-Spoke Crystalline Skill Hypergraph
 *
 * Renders the 16-node silicon skill tree (Genesis Core + 5 branches × 3 tiers)
 * and 5 translucent cross-branch Synergy Hyperedge envelopes directly above
 * The Crystalline Nexus pedestal.
 *
 * Supports Hybrid Orbit + Graph-Snap inspection across KB/Mouse and Xbox Gamepad:
 *  - Hover / snap auditions branch-specific Web Audio harmonic chords
 *  - Unlocking illuminates edges & Synergy Hyperedges with burst VFX and instant stat sync
 */

import * as THREE from 'three';
import {
  SKILL_BRANCHES,
  SKILL_NODES,
  SKILL_NODE_MAP,
  SYNERGY_HYPEREDGES,
} from './ProgressionStore.js';

const BRANCH_MAP = Object.fromEntries(SKILL_BRANCHES.map((b) => [b.id, b]));

export class SkillLattice3D {
  constructor({
    progressionStore,
    audio,
    onSelectionChange = null,
    onUnlock = null,
    onClose = null,
  }) {
    this.store = progressionStore;
    this.audio = audio;
    this.onSelectionChange = typeof onSelectionChange === 'function' ? onSelectionChange : null;
    this.onUnlock = typeof onUnlock === 'function' ? onUnlock : null;
    this.onClose = typeof onClose === 'function' ? onClose : null;

    this.group = new THREE.Group();
    this.isOpen = false;
    this.selectedId = 'genesis';
    this.orbitYaw = 0.28;
    this.orbitPitch = 0.42;
    this.orbitDist = 8.4;

    this._nodeEntries = new Map(); // id -> { node, holder, mesh, halo, mat }
    this._edgeEntries = []; // { fromId, toId, line, mat }
    this._synergyEntries = []; // { synergy, mesh, fillMat, wireMat }
    this._bursts = [];
    this._raycaster = new THREE.Raycaster();
    this._ndc = new THREE.Vector2();
    this._snapCooldown = 0;
    this._cameraRef = null;
    this._canvasRef = null;

    this._buildLattice();
    this._buildSelectionBeacon();
    this.refreshVisuals();
    this._bindPointerEvents();
  }

  _buildLattice() {
    // 1. Build 16 crystal nodes
    for (const node of SKILL_NODES) {
      const holder = new THREE.Group();
      holder.position.set(node.position[0], node.position[1], node.position[2]);

      let geo;
      if (node.id === 'genesis') {
        geo = new THREE.IcosahedronGeometry(0.56, 0);
      } else if (node.isKeystone) {
        geo = new THREE.DodecahedronGeometry(0.46, 0);
      } else if (node.tier === 2) {
        geo = new THREE.OctahedronGeometry(0.38, 0);
      } else {
        geo = new THREE.OctahedronGeometry(0.32, 0);
      }

      const mat = new THREE.MeshStandardMaterial({
        color: node.colorHex,
        emissive: node.colorHex,
        emissiveIntensity: 0.35,
        roughness: 0.25,
        metalness: 0.2,
        transparent: true,
        opacity: 0.9,
      });

      const mesh = new THREE.Mesh(geo, mat);
      mesh.userData.skillNodeId = node.id;
      holder.add(mesh);

      // Subtle wireframe cage / keystone halo
      const haloGeo = node.isKeystone
        ? new THREE.TorusGeometry(0.68, 0.032, 8, 36)
        : new THREE.TorusGeometry(0.48, 0.02, 8, 28);
      const haloMat = new THREE.MeshBasicMaterial({
        color: node.isKeystone ? 0xfde047 : node.colorHex,
        transparent: true,
        opacity: 0.35,
        toneMapped: false,
      });
      const halo = new THREE.Mesh(haloGeo, haloMat);
      halo.rotation.x = Math.PI * 0.5;
      holder.add(halo);

      this.group.add(holder);
      this._nodeEntries.set(node.id, { node, holder, mesh, halo, mat, haloMat });
    }

    // 2. Build 15 parent->child radial filaments
    for (const node of SKILL_NODES) {
      if (!node.parentId) continue;
      const parent = SKILL_NODE_MAP[node.parentId];
      if (!parent) continue;
      const pts = [
        new THREE.Vector3(...parent.position),
        new THREE.Vector3(...node.position),
      ];
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      const mat = new THREE.LineBasicMaterial({
        color: node.colorHex,
        transparent: true,
        opacity: 0.28,
      });
      const line = new THREE.Line(geo, mat);
      this.group.add(line);
      this._edgeEntries.push({ fromId: parent.id, toId: node.id, line, mat });
    }

    // 3. Build 5 Cross-Branch Synergy Hyperedge translucent envelopes
    for (const syn of SYNERGY_HYPEREDGES) {
      const p0 = new THREE.Vector3(...SKILL_NODE_MAP[syn.members[0]].position);
      const p1 = new THREE.Vector3(...SKILL_NODE_MAP[syn.members[1]].position);
      const p2 = new THREE.Vector3(...SKILL_NODE_MAP[syn.members[2]].position);

      // Slightly elevated triangular crystalline hyperedge hull
      const mid = new THREE.Vector3().add(p0).add(p1).add(p2).divideScalar(3);
      mid.y += 0.35;

      const triGeo = new THREE.BufferGeometry();
      const verts = new Float32Array([
        p0.x, p0.y, p0.z,
        p1.x, p1.y, p1.z,
        mid.x, mid.y, mid.z,

        p1.x, p1.y, p1.z,
        p2.x, p2.y, p2.z,
        mid.x, mid.y, mid.z,

        p2.x, p2.y, p2.z,
        p0.x, p0.y, p0.z,
        mid.x, mid.y, mid.z,
      ]);
      triGeo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
      triGeo.computeVertexNormals();

      const fillMat = new THREE.MeshBasicMaterial({
        color: syn.colorHex,
        transparent: true,
        opacity: 0.04,
        side: THREE.DoubleSide,
        depthWrite: false,
        toneMapped: false,
      });
      const fillMesh = new THREE.Mesh(triGeo, fillMat);
      this.group.add(fillMesh);

      const borderGeo = new THREE.BufferGeometry().setFromPoints([p0, p1, p2, p0]);
      const wireMat = new THREE.LineBasicMaterial({
        color: syn.colorHex,
        transparent: true,
        opacity: 0.16,
      });
      const borderLine = new THREE.Line(borderGeo, wireMat);
      this.group.add(borderLine);

      this._synergyEntries.push({
        synergy: syn,
        fillMesh,
        fillMat,
        borderLine,
        wireMat,
      });
    }
  }

  _buildSelectionBeacon() {
    this.selectionRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.76, 0.042, 10, 48),
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.92,
        toneMapped: false,
      })
    );
    this.selectionRing.visible = false;
    this.group.add(this.selectionRing);
  }

  _bindPointerEvents() {
    this._onPointerMove = (e) => {
      if (!this.isOpen || !this._cameraRef || !this._canvasRef) return;
      if (e.target?.closest?.('[data-hud-interactive]')) return;
      const hitId = this._pickNode(e.clientX, e.clientY);
      if (hitId && hitId !== this.selectedId) {
        this.selectNode(hitId, { playAudio: true });
      }
      if (this._canvasRef) {
        this._canvasRef.style.cursor = hitId ? 'pointer' : 'grab';
      }
    };

    this._onClick = (e) => {
      if (!this.isOpen || !this._cameraRef || !this._canvasRef) return;
      if (e.button !== 0) return;
      if (e.target?.closest?.('[data-hud-interactive]')) return;
      const hitId = this._pickNode(e.clientX, e.clientY);
      if (hitId) {
        if (hitId !== this.selectedId) {
          this.selectNode(hitId, { playAudio: true });
        } else {
          this.attemptUnlockSelected();
        }
      }
    };
  }

  _pickNode(clientX, clientY) {
    if (!this._canvasRef || !this._cameraRef) return null;
    const rect = this._canvasRef.getBoundingClientRect();
    this._ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this._ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this._raycaster.setFromCamera(this._ndc, this._cameraRef);

    const meshes = Array.from(this._nodeEntries.values()).map((e) => e.mesh);
    const hits = this._raycaster.intersectObjects(meshes, false);
    if (!hits.length) return null;
    return hits[0].object.userData.skillNodeId || null;
  }

  open(camera, canvas) {
    this.isOpen = true;
    this._cameraRef = camera;
    this._canvasRef = canvas || document.querySelector('canvas.webgl');
    this.selectionRing.visible = true;
    this.refreshVisuals();

    // Auto-focus first ready/affordable node if available, else genesis
    const ready = SKILL_NODES.find((n) => this.store.canUnlock(n.id).ok);
    this.selectNode(ready ? ready.id : this.selectedId || 'genesis', { playAudio: true });

    window.addEventListener('pointermove', this._onPointerMove);
    window.addEventListener('click', this._onClick);
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.selectionRing.visible = false;
    if (this._canvasRef) this._canvasRef.style.cursor = '';
    window.removeEventListener('pointermove', this._onPointerMove);
    window.removeEventListener('click', this._onClick);
    this.onClose?.();
  }

  selectNode(nodeId, { playAudio = true } = {}) {
    if (!SKILL_NODE_MAP[nodeId]) return;
    this.selectedId = nodeId;
    const node = SKILL_NODE_MAP[nodeId];

    if (playAudio) {
      const branch = BRANCH_MAP[node.branchId];
      if (branch) {
        this.audio?.playSkillChord(branch.rootFreq, branch.chordRatios, node.tier);
      } else {
        this.audio?.playSkillChord(220, [1.0, 1.5, 2.0], 1);
      }
    }

    this.onSelectionChange?.(this.getSelectionSnapshot());
  }

  /**
   * Snaps selection to the best node along a 2D input direction (Gamepad Stick / D-Pad).
   */
  snapDirection(dx, dy, camera) {
    if (!this.isOpen || this._snapCooldown > 0) return false;
    const mag = Math.hypot(dx, dy);
    if (mag < 0.35) return false;
    const ndx = dx / mag;
    const ndy = dy / mag;

    const curEntry = this._nodeEntries.get(this.selectedId);
    if (!curEntry || !camera) return false;

    const curWorld = new THREE.Vector3();
    curEntry.holder.getWorldPosition(curWorld);
    const curProj = curWorld.clone().project(camera);

    let bestId = null;
    let bestScore = Infinity;

    for (const [id, entry] of this._nodeEntries.entries()) {
      if (id === this.selectedId) continue;
      const w = new THREE.Vector3();
      entry.holder.getWorldPosition(w);
      const p = w.project(camera);
      const vx = p.x - curProj.x;
      const vy = p.y - curProj.y;
      const dist = Math.hypot(vx, vy);
      if (dist < 0.02) continue;

      const dot = (vx / dist) * ndx + (vy / dist) * ndy;
      if (dot < 0.42) continue;

      // Prefer aligned nearby nodes
      const score = dist / Math.pow(dot, 2);
      if (score < bestScore) {
        bestScore = score;
        bestId = id;
      }
    }

    if (bestId) {
      this._snapCooldown = 0.22;
      this.selectNode(bestId, { playAudio: true });
      return true;
    }
    return false;
  }

  attemptUnlockSelected() {
    const res = this.store.unlockNode(this.selectedId);
    if (!res.unlocked) return res;

    const entry = this._nodeEntries.get(this.selectedId);
    if (entry) {
      this._spawnUnlockBurst(entry.holder.position, entry.node.colorHex);
    }
    this.audio?.playSkillUnlock({
      isKeystone: Boolean(res.node?.isKeystone),
      synergyLit: res.newlyLitSynergies.length > 0,
    });
    this.refreshVisuals();
    this.onUnlock?.(res);
    this.onSelectionChange?.(this.getSelectionSnapshot());
    return res;
  }

  performRespec() {
    const res = this.store.respec();
    this.refreshVisuals();
    this.audio?.playAttune?.();
    this.onSelectionChange?.(this.getSelectionSnapshot());
    return res;
  }

  _spawnUnlockBurst(localPos, colorHex) {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.45, 0.04, 8, 40),
      new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.95,
        toneMapped: false,
      })
    );
    ring.position.copy(localPos);
    ring.rotation.x = Math.PI * 0.5;
    this.group.add(ring);
    this._bursts.push({ mesh: ring, life: 0.65, maxLife: 0.65 });
  }

  refreshVisuals() {
    const activeSynIds = new Set(this.store.getActiveSynergies().map((s) => s.id));

    for (const [id, entry] of this._nodeEntries.entries()) {
      const unlocked = this.store.isUnlocked(id);
      const check = this.store.canUnlock(id);

      if (unlocked) {
        entry.mat.opacity = 0.98;
        entry.mat.wireframe = false;
        entry.mat.emissiveIntensity = 0.92;
        entry.haloMat.opacity = 0.88;
      } else if (check.ok) {
        entry.mat.opacity = 0.82;
        entry.mat.wireframe = false;
        entry.mat.emissiveIntensity = 0.52;
        entry.haloMat.opacity = 0.66;
      } else {
        entry.mat.opacity = 0.34;
        entry.mat.wireframe = true;
        entry.mat.emissiveIntensity = 0.14;
        entry.haloMat.opacity = 0.18;
      }
    }

    for (const e of this._edgeEntries) {
      const bothUnlocked = this.store.isUnlocked(e.fromId) && this.store.isUnlocked(e.toId);
      const parentUnlocked = this.store.isUnlocked(e.fromId);
      e.mat.opacity = bothUnlocked ? 0.95 : parentUnlocked ? 0.42 : 0.14;
    }

    for (const s of this._synergyEntries) {
      const lit = activeSynIds.has(s.synergy.id);
      s.fillMat.opacity = lit ? 0.24 : 0.035;
      s.wireMat.opacity = lit ? 0.86 : 0.14;
    }
  }

  getSelectionSnapshot() {
    const node = SKILL_NODE_MAP[this.selectedId] || SKILL_NODES[0];
    const unlocked = this.store.isUnlocked(node.id);
    const check = this.store.canUnlock(node.id);
    const currentStats = this.store.computeDerivedStats();
    const previewStats = unlocked ? currentStats : this.store.previewStatsWithNode(node.id);

    const relatedSynergies = SYNERGY_HYPEREDGES.filter((syn) =>
      syn.requires.includes(node.id)
    ).map((syn) => ({
      ...syn,
      active: this.store.getActiveSynergies().some((a) => a.id === syn.id),
    }));

    return {
      isOpen: this.isOpen,
      node,
      unlocked,
      canUnlock: check.ok,
      lockReason: check.reason,
      shards: this.store.state.shards,
      bossCores: this.store.state.bossCores,
      unlockedCount: currentStats.unlockedCount,
      totalNodes: SKILL_NODES.length - 1,
      activeSynergies: currentStats.activeSynergies,
      relatedSynergies,
      currentStats,
      previewStats,
    };
  }

  /**
   * Animates crystal rotation, synergy shimmer, and Inspector camera orbit.
   */
  update(dt, elapsedTime, { camera = null, frameInput = null } = {}) {
    this._snapCooldown = Math.max(0, this._snapCooldown - dt);

    // Subtle idle animation of all 16 crystals even while swimming in the Nexus
    for (const [id, entry] of this._nodeEntries.entries()) {
      const isSel = this.isOpen && id === this.selectedId;
      entry.mesh.rotation.y = elapsedTime * (entry.node.isKeystone ? 0.9 : 0.55) + entry.node.tier;
      entry.mesh.rotation.x = Math.sin(elapsedTime * 0.7 + entry.node.tier) * 0.22;
      entry.halo.rotation.z = -elapsedTime * (isSel ? 1.8 : 0.6);

      const targetScale = isSel ? 1.32 + Math.sin(elapsedTime * 5.2) * 0.08 : 1.0;
      entry.holder.scale.lerp(new THREE.Vector3(targetScale, targetScale, targetScale), Math.min(1, dt * 10));
    }

    // Pulse illuminated Synergy Hyperedges
    for (const s of this._synergyEntries) {
      if (s.wireMat.opacity > 0.5) {
        s.fillMat.opacity = 0.2 + Math.sin(elapsedTime * 2.4) * 0.06;
      }
    }

    // Update unlock ring bursts
    for (let i = this._bursts.length - 1; i >= 0; i -= 1) {
      const b = this._bursts[i];
      b.life -= dt;
      if (b.life <= 0) {
        this.group.remove(b.mesh);
        b.mesh.geometry.dispose();
        b.mesh.material.dispose();
        this._bursts.splice(i, 1);
        continue;
      }
      const p = 1 - b.life / b.maxLife;
      b.mesh.scale.setScalar(1 + p * 3.4);
      b.mesh.material.opacity = (1 - p) * 0.92;
    }

    if (!this.isOpen || !camera) return;

    // Position selection beacon on selected crystal
    const selEntry = this._nodeEntries.get(this.selectedId);
    if (selEntry) {
      this.selectionRing.position.copy(selEntry.holder.position);
      this.selectionRing.lookAt(camera.position);
      this.selectionRing.rotation.z = elapsedTime * 1.4;
    }

    // Handle Gamepad & keyboard navigation inside Inspector
    if (frameInput) {
      this.orbitYaw -= (frameInput.lookX || 0) * 0.85;
      this.orbitPitch = THREE.MathUtils.clamp(
        this.orbitPitch + (frameInput.lookY || 0) * 0.65,
        0.12,
        1.15
      );

      let snapX = frameInput.right || 0;
      let snapY = frameInput.forward || 0;
      if (frameInput.actions?.dpadLeft) snapX = -1;
      if (frameInput.actions?.dpadRight) snapX = 1;
      if (frameInput.actions?.dpadUp) snapY = 1;
      if (frameInput.actions?.dpadDown) snapY = -1;
      if (Math.abs(snapX) > 0.35 || Math.abs(snapY) > 0.35) {
        this.snapDirection(snapX, snapY, camera);
      }

      if (frameInput.actions?.uiConfirm) {
        this.attemptUnlockSelected();
      }
      if (frameInput.actions?.uiRespec) {
        this.performRespec();
      }
      if (frameInput.actions?.uiCancel) {
        this.close();
        return;
      }
    }

    // Smooth camera orbit framing the 3D crystal lattice above the pedestal
    const center = new THREE.Vector3();
    this.group.getWorldPosition(center);
    center.y += 0.85;

    const desiredPos = new THREE.Vector3(
      center.x + Math.sin(this.orbitYaw) * Math.cos(this.orbitPitch) * this.orbitDist,
      center.y + Math.sin(this.orbitPitch) * this.orbitDist,
      center.z + Math.cos(this.orbitYaw) * Math.cos(this.orbitPitch) * this.orbitDist
    );
    camera.position.lerp(desiredPos, Math.min(1, dt * 7.5));
    camera.lookAt(center);
  }

  dispose() {
    this.close();
  }
}
