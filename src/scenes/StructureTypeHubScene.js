/**
 * StructureTypeHubScene — Parameterized Per-Type 3D Structure Hub (/structures/<type>) (P11.1)
 *
 * Intermediate 3D staging hub between the 25-portal `/structures` constellation and
 * the interactive Lab (`/structures/<type>/<preset>`):
 *   - Center Live Specimen Stage: renders the currently previewed preset using the
 *     plugin's live 3D renderer (smoothly morphs on preset hover/selection).
 *   - Inner Ring: clickable stylized 3D preset portals (click to preview, click again
 *     or double-click to enter `/structures/<type>/<preset>`).
 *   - Upper Back Arc: clickable Unary & Binary operation beacons launching directly
 *     into the Lab with the operation applied.
 *   - Outer Perimeter: color-coded typed Cross-Structure Relation portals (`functor`,
 *     `duality`, `projection`, `embedding`) linking to sibling `/structures/<other>` hubs.
 *   - Lower-Left Acoustic Loom Portal: 1-click bridge to SoundProofScene.
 *   - `/structures/hypergraph`: dedicated lower-front crescent of 6 Researcher Workbench portals.
 */

import * as THREE from 'three';
import gsap from 'gsap';
import { structureRegistry } from '../math/structures/index.js';
import { HYPERGRAPH_PLUGIN_ID } from '../math/structures/hypergraphPlugin.js';
import { buildStructureTypeHubLayout } from '../math/structureTypeHub.js';
import {
  buildFallbackStructureModel,
  getStructureRenderer,
} from './structures/index.js';
import { hypergraphAudio } from '../audio/hypergraphAudio.js';
import { audioEngine, NOTE_FREQUENCIES } from '../services/audioEngine.js';
import { achievements } from '../services/achievements.js';
import { a11yService } from '../services/a11yService.js';
import { StructureTypeHubHUD } from '../ui/StructureTypeHubHUD.js';

function createSubBloomLabel(text, { accent = '#38bdf8', sub = '', scale = 0.24, track }) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 340;
  canvas.height = sub ? 96 : 74;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.font = '800 30px ui-monospace, SFMono-Regular, Menlo, Consolas, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 7;
    ctx.strokeStyle = 'rgba(4, 8, 18, 0.94)';
    const yMain = sub ? 34 : 34;
    ctx.strokeText(String(text).slice(0, 20), 170, yMain, 320);
    ctx.fillStyle = '#dce6f2';
    ctx.fillText(String(text).slice(0, 20), 170, yMain, 320);

    if (sub) {
      ctx.font = '700 20px ui-monospace, SFMono-Regular, Menlo, Consolas, sans-serif';
      ctx.lineWidth = 5;
      ctx.strokeText(String(sub).slice(0, 24), 170, 68, 320);
      ctx.fillStyle = accent;
      ctx.fillText(String(sub).slice(0, 24), 170, 68, 320);
    } else {
      ctx.fillStyle = accent;
      ctx.fillRect(88, 60, 164, 4);
    }
  }
  const tex = track(new THREE.CanvasTexture(canvas));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const mat = track(
    new THREE.SpriteMaterial({
      map: tex,
      color: new THREE.Color(0.78, 0.8, 0.82), // Strictly sub-bloom
      transparent: true,
      depthWrite: false,
    })
  );
  const sp = new THREE.Sprite(mat);
  sp.scale.set(scale * (canvas.width / canvas.height), scale, 1);
  sp.raycast = () => {};
  return sp;
}

export class StructureTypeHubScene {
  constructor(width, height) {
    this.sceneName = 'StructureTypeHub';
    this.parentScene = null;
    this.structuresScene = null;
    this.soundProofScene = null;
    this.onNavigate = null;
    this.onNavigateQuery = null;
    this.onStateSnapshot = null;

    this.viewportWidth = Math.max(width || window.innerWidth, 1);
    this.viewportHeight = Math.max(height || window.innerHeight, 1);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x060913);

    this.defaultCameraZ = 8.4;
    this.camera = new THREE.PerspectiveCamera(
      62,
      this.viewportWidth / this.viewportHeight,
      0.1,
      120
    );
    this.camera.position.set(0, 0.65, this.defaultCameraZ);
    this.camera.lookAt(0, 0, 0);

    // Balanced lighting across all 8 aesthetics
    this.scene.add(new THREE.AmbientLight(0xdbeafe, 0.85));
    const key = new THREE.DirectionalLight(0xffffff, 1.5);
    key.position.set(5, 7, 7);
    this.scene.add(key);
    const rimA = new THREE.PointLight(0x38bdf8, 1.25, 28);
    rimA.position.set(-5.5, 2.5, 4.5);
    this.scene.add(rimA);
    const rimB = new THREE.PointLight(0xff2a5f, 1.05, 26);
    rimB.position.set(5.5, -2, 4.5);
    this.scene.add(rimB);

    this._buildStars();

    this.stageRig = new THREE.Group();
    this.scene.add(this.stageRig);

    this.centerSpecimenRig = new THREE.Group();
    this.centerSpecimenRig.scale.setScalar(0.74);
    this.stageRig.add(this.centerSpecimenRig);

    this.constellationGroup = new THREE.Group();
    this.stageRig.add(this.constellationGroup);

    this.structureId = HYPERGRAPH_PLUGIN_ID;
    this.layout = null;
    this.selectedPresetId = null;
    this.previewInstance = null;
    this.currentSoundproofSpec = null;
    this.centerModel = null;

    this._disposables = [];
    this._hitTargets = [];
    this._portalEntries = [];
    this._hoveredEntry = null;
    this._pulseEnergy = 0;
    this._lastClickMeta = { id: null, time: 0 };
    this._isSceneActive = false;
    this._keepAudioOnExit = false;

    this.hud = new StructureTypeHubHUD({
      onBackToHub: () => this.backToStructuresHub(),
      onSelectPreset: (presetId) => this.selectPreset(presetId),
      onOpenLab: (presetId) => this.openInLab(presetId),
      onToggleAudio: () => this.toggleAudio(),
      onOpenSoundProof: () => this.openSoundProof(),
      onApplyUnaryOp: (opId) => this.launchLabWithOp('unary', opId, null),
      onApplyBinaryOp: (opId, partnerId) => this.launchLabWithOp('binary', opId, partnerId),
      onJumpRelation: (targetId) => this.setStructureType(targetId),
      onNavigateQuery: (q) => this.onNavigateQuery?.(q),
      onLayoutChange: (animate) => this.updateResponsiveFraming(animate),
    });

    this.setStructureType(HYPERGRAPH_PLUGIN_ID, { silent: true });
  }

  _buildStars() {
    const count = 120;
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
        size: 0.044,
        transparent: true,
        opacity: 0.5,
        depthWrite: false,
      })
    );
    this.scene.add(this.stars);
  }

  _clearConstellation() {
    while (this.constellationGroup.children.length > 0) {
      this.constellationGroup.remove(this.constellationGroup.children[0]);
    }
    for (const d of this._disposables) {
      if (typeof d?.dispose === 'function') d.dispose();
    }
    this._disposables = [];
    this._hitTargets = [];
    this._portalEntries = [];
    this._hoveredEntry = null;
  }

  _clearCenterModel() {
    if (this.centerModel) {
      this.centerSpecimenRig.remove(this.centerModel.group);
      this.centerModel.dispose?.();
      this.centerModel = null;
    }
  }

  setStructureType(structureId, { presetId = null, silent = false } = {}) {
    const layout = buildStructureTypeHubLayout(structureId, structureRegistry);
    this.structureId = layout.structureId;
    this.layout = layout;

    const validPreset =
      (presetId && layout.presetNodes.find((p) => p.id === presetId)?.id) ||
      layout.presetNodes[0]?.id ||
      null;
    this.selectedPresetId = validPreset;

    this._rebuildConstellation();
    this._rebuildCenterSpecimen(this.selectedPresetId);
    this.hud.setState({ layout: this.layout, selectedPresetId: this.selectedPresetId });

    if (this._isSceneActive) {
      achievements.recordStructureHubVisited?.(this.structureId);
      achievements.recordTypeHubVisited?.(this.structureId);
    }
    if (!silent) {
      this._emitSnapshot();
    }
  }

  selectPreset(presetId, { silent = false } = {}) {
    if (!this.layout || !presetId) return;
    const exists = this.layout.presetNodes.some((p) => p.id === presetId);
    if (!exists) return;
    if (this.selectedPresetId === presetId && this.centerModel) return;
    this.selectedPresetId = presetId;
    this._pulseEnergy = 0.55;
    this._rebuildCenterSpecimen(presetId);
    this.hud.setState({ layout: this.layout, selectedPresetId: this.selectedPresetId });
    if (hypergraphAudio.isPlaying && this.currentSoundproofSpec) {
      hypergraphAudio.setSoundproofSpec(this.currentSoundproofSpec, { preservePlayback: true });
    }
    if (!silent) {
      this._emitSnapshot();
    }
  }

  _rebuildCenterSpecimen(presetId) {
    this._clearCenterModel();
    const plugin = structureRegistry.get(this.structureId);
    if (!plugin) return;

    const instance = structureRegistry.resolveInstance(plugin.id, presetId || null, {});
    if (!instance) return;
    this.previewInstance = instance;
    this.currentSoundproofSpec = structureRegistry.buildSoundproof(instance);

    const renderer = getStructureRenderer(plugin.id);
    if (renderer) {
      this.centerModel = renderer.buildModel(instance, {
        params: {},
        scale: 1.0,
        interactive: false,
      });
    } else {
      this.centerModel = buildFallbackStructureModel(instance, {
        soundproofSpec: this.currentSoundproofSpec,
        scale: 1.0,
        interactive: false,
      });
    }
    this.centerSpecimenRig.add(this.centerModel.group);
  }

  _rebuildConstellation() {
    this._clearConstellation();
    if (!this.layout) return;

    const track = (obj) => {
      this._disposables.push(obj);
      return obj;
    };

    const accentColor = new THREE.Color(this.layout.plugin.accent || '#38bdf8');

    // Center pedestal halo ring
    const ringPts = [];
    for (let i = 0; i <= 72; i += 1) {
      const a = (i / 72) * Math.PI * 2;
      ringPts.push(new THREE.Vector3(Math.cos(a) * 1.48, -1.08, Math.sin(a) * 1.48));
    }
    const pedestalRing = new THREE.Line(
      track(new THREE.BufferGeometry().setFromPoints(ringPts)),
      track(
        new THREE.LineBasicMaterial({
          color: accentColor,
          transparent: true,
          opacity: 0.34,
          depthWrite: false,
        })
      )
    );
    pedestalRing.raycast = () => {};
    this.constellationGroup.add(pedestalRing);

    // 1. Inner Ring — Stylized Preset Portals
    const presetGeo = track(new THREE.OctahedronGeometry(0.24, 0));
    const presetRingGeo = track(new THREE.TorusGeometry(0.35, 0.016, 10, 36));
    const hitGeo = track(new THREE.SphereGeometry(0.46, 10, 8));
    const hitMat = track(
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
    );

    for (const node of this.layout.presetNodes) {
      const group = new THREE.Group();
      group.position.set(node.position[0], node.position[1], node.position[2]);

      const coreMat = track(
        new THREE.MeshStandardMaterial({
          color: accentColor,
          emissive: accentColor,
          emissiveIntensity: 0.36,
          roughness: 0.24,
          metalness: 0.25,
        })
      );
      const core = new THREE.Mesh(presetGeo, coreMat);
      core.raycast = () => {};
      group.add(core);

      const haloMat = track(
        new THREE.MeshBasicMaterial({
          color: accentColor,
          transparent: true,
          opacity: 0.55,
        })
      );
      const halo = new THREE.Mesh(presetRingGeo, haloMat);
      halo.rotation.x = Math.PI * 0.45;
      halo.raycast = () => {};
      group.add(halo);

      const label = createSubBloomLabel(node.shortName, {
        accent: this.layout.plugin.accent,
        scale: 0.22,
        track,
      });
      if (label) {
        label.position.set(0, -0.46, 0);
        group.add(label);
      }

      const hit = new THREE.Mesh(hitGeo, hitMat);
      hit.userData = { portalKind: 'preset', id: node.id };
      group.add(hit);
      this._hitTargets.push(hit);

      // Connecting filament to center stage
      const lineMat = track(
        new THREE.LineBasicMaterial({
          color: accentColor,
          transparent: true,
          opacity: 0.2,
          depthWrite: false,
        })
      );
      const lineGeo = track(
        new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(0, 0, 0),
          new THREE.Vector3(node.position[0], node.position[1], node.position[2]),
        ])
      );
      const line = new THREE.Line(lineGeo, lineMat);
      line.raycast = () => {};
      this.constellationGroup.add(line);

      this.constellationGroup.add(group);
      this._portalEntries.push({
        kind: 'preset',
        id: node.id,
        group,
        core,
        halo,
        coreMat,
        haloMat,
        lineMat,
        baseY: node.position[1],
        phase: node.index * 0.7,
      });
    }

    // 2. Upper Back Arc — Unary & Binary Operation Beacons
    const opGeo = track(new THREE.TetrahedronGeometry(0.19, 0));
    const opHitGeo = track(new THREE.SphereGeometry(0.38, 10, 8));
    for (let i = 0; i < this.layout.operationPortals.length; i += 1) {
      const op = this.layout.operationPortals[i];
      const group = new THREE.Group();
      group.position.set(op.position[0], op.position[1], op.position[2]);

      const col = new THREE.Color(op.hex);
      const coreMat = track(
        new THREE.MeshStandardMaterial({
          color: col,
          emissive: col,
          emissiveIntensity: 0.34,
          roughness: 0.3,
          metalness: 0.2,
        })
      );
      const core = new THREE.Mesh(opGeo, coreMat);
      core.raycast = () => {};
      group.add(core);

      const label = createSubBloomLabel(`${op.symbol} ${op.shortLabel}`, {
        accent: op.color,
        scale: 0.19,
        track,
      });
      if (label) {
        label.position.set(0, 0.34, 0);
        group.add(label);
      }

      const hit = new THREE.Mesh(opHitGeo, hitMat);
      hit.userData = {
        portalKind: 'op',
        id: op.id,
        opType: op.opType,
        opId: op.opId,
        partnerId: op.partnerId,
      };
      group.add(hit);
      this._hitTargets.push(hit);

      this.constellationGroup.add(group);
      this._portalEntries.push({
        kind: 'op',
        id: op.id,
        group,
        core,
        coreMat,
        baseY: op.position[1],
        phase: i * 0.55 + 1.2,
      });
    }

    // 3. Outer Perimeter — Typed Cross-Structure Relation Portals
    const relGeo = track(new THREE.DodecahedronGeometry(0.24, 0));
    const relRingGeo = track(new THREE.TorusGeometry(0.34, 0.014, 8, 32));
    for (let i = 0; i < this.layout.relationPortals.length; i += 1) {
      const rel = this.layout.relationPortals[i];
      const group = new THREE.Group();
      group.position.set(rel.position[0], rel.position[1], rel.position[2]);

      const col = new THREE.Color(rel.hex);
      const coreMat = track(
        new THREE.MeshStandardMaterial({
          color: col,
          emissive: col,
          emissiveIntensity: 0.35,
          roughness: 0.28,
          metalness: 0.25,
        })
      );
      const core = new THREE.Mesh(relGeo, coreMat);
      core.raycast = () => {};
      group.add(core);

      const haloMat = track(
        new THREE.MeshBasicMaterial({
          color: col,
          transparent: true,
          opacity: 0.52,
        })
      );
      const halo = new THREE.Mesh(relRingGeo, haloMat);
      halo.rotation.y = Math.PI * 0.35;
      halo.raycast = () => {};
      group.add(halo);

      const label = createSubBloomLabel(`${rel.targetSymbol} ${rel.targetName}`, {
        accent: rel.color,
        sub: `${rel.kindSymbol} ${rel.kindLabel}`,
        scale: 0.24,
        track,
      });
      if (label) {
        label.position.set(0, -0.48, 0);
        group.add(label);
      }

      const hit = new THREE.Mesh(hitGeo, hitMat);
      hit.userData = { portalKind: 'relation', id: rel.id, targetId: rel.targetId };
      group.add(hit);
      this._hitTargets.push(hit);

      // Curved dashed relation filament
      const mid = new THREE.Vector3(
        rel.position[0] * 0.5,
        rel.position[1] * 0.5 + 0.45,
        rel.position[2] * 0.5
      );
      const curve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(0, 0, 0),
        mid,
        new THREE.Vector3(rel.position[0], rel.position[1], rel.position[2])
      );
      const lineMat = track(
        new THREE.LineBasicMaterial({
          color: col,
          transparent: true,
          opacity: 0.26,
          depthWrite: false,
        })
      );
      const curveLine = new THREE.Line(
        track(new THREE.BufferGeometry().setFromPoints(curve.getPoints(24))),
        lineMat
      );
      curveLine.raycast = () => {};
      this.constellationGroup.add(curveLine);

      this.constellationGroup.add(group);
      this._portalEntries.push({
        kind: 'relation',
        id: rel.id,
        group,
        core,
        halo,
        coreMat,
        haloMat,
        lineMat,
        baseY: rel.position[1],
        phase: i * 0.8 + 2.1,
      });
    }

    // 4. Lower-Left Soundproof Acoustic Loom Portal
    const sp = this.layout.soundproofPortal;
    if (sp) {
      const group = new THREE.Group();
      group.position.set(sp.position[0], sp.position[1], sp.position[2]);
      const spGeo = track(new THREE.IcosahedronGeometry(0.32, 0));
      const spCol = new THREE.Color(sp.hex);
      const coreMat = track(
        new THREE.MeshStandardMaterial({
          color: spCol,
          emissive: spCol,
          emissiveIntensity: 0.42,
          roughness: 0.25,
          metalness: 0.25,
        })
      );
      const core = new THREE.Mesh(spGeo, coreMat);
      core.raycast = () => {};
      group.add(core);

      const wire = new THREE.LineSegments(
        track(new THREE.EdgesGeometry(spGeo)),
        track(new THREE.LineBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.85 }))
      );
      wire.scale.setScalar(1.06);
      wire.raycast = () => {};
      core.add(wire);

      const label = createSubBloomLabel('♫ SOUND PROOF →', {
        accent: sp.color,
        scale: 0.23,
        track,
      });
      if (label) {
        label.position.set(0, -0.52, 0);
        group.add(label);
      }

      const hit = new THREE.Mesh(track(new THREE.SphereGeometry(0.55, 10, 8)), hitMat);
      hit.userData = { portalKind: 'soundproof', id: sp.id };
      group.add(hit);
      this._hitTargets.push(hit);

      this.constellationGroup.add(group);
      this._portalEntries.push({
        kind: 'soundproof',
        id: sp.id,
        group,
        core,
        coreMat,
        baseY: sp.position[1],
        phase: 0.3,
      });
    }

    // 5. Special Researcher Workbench Crescent for /structures/hypergraph
    const wbGeo = track(new THREE.BoxGeometry(0.28, 0.28, 0.28));
    for (let i = 0; i < this.layout.workbenchPortals.length; i += 1) {
      const wb = this.layout.workbenchPortals[i];
      const group = new THREE.Group();
      group.position.set(wb.position[0], wb.position[1], wb.position[2]);
      const col = new THREE.Color(wb.hex);
      const coreMat = track(
        new THREE.MeshStandardMaterial({
          color: col,
          emissive: col,
          emissiveIntensity: 0.35,
          roughness: 0.26,
          metalness: 0.25,
        })
      );
      const core = new THREE.Mesh(wbGeo, coreMat);
      core.raycast = () => {};
      group.add(core);

      const label = createSubBloomLabel(`${wb.symbol} ${wb.shortLabel}`, {
        accent: wb.color,
        scale: 0.2,
        track,
      });
      if (label) {
        label.position.set(0, -0.38, 0);
        group.add(label);
      }

      const hit = new THREE.Mesh(opHitGeo, hitMat);
      hit.userData = { portalKind: 'workbench', id: wb.id, canonicalQuery: wb.canonicalQuery };
      group.add(hit);
      this._hitTargets.push(hit);

      this.constellationGroup.add(group);
      this._portalEntries.push({
        kind: 'workbench',
        id: wb.id,
        group,
        core,
        coreMat,
        baseY: wb.position[1],
        phase: i * 0.65 + 3.0,
      });
    }
  }

  backToStructuresHub() {
    if (!this.structuresScene || !this.onNavigate) return;
    this.structuresScene.enterHub({ silent: true });
    this.onNavigate(this.structuresScene);
  }

  openInLab(presetId = null) {
    if (!this.structuresScene || !this.onNavigate) return;
    const targetPreset = presetId || this.selectedPresetId || null;
    this.structuresScene.selectStructure(this.structureId, {
      presetId: targetPreset,
      silent: true,
    });
    this.onNavigate(this.structuresScene);
  }

  launchLabWithOp(opType, opId, partnerId = null) {
    if (!this.structuresScene || !this.onNavigate) return;
    this.structuresScene.selectStructure(this.structureId, {
      presetId: this.selectedPresetId || null,
      silent: true,
    });
    if (opType === 'binary' && partnerId) {
      this.structuresScene.applyBinaryOp(opId, partnerId);
    } else {
      this.structuresScene.applyUnaryOp(opId);
    }
    this.structuresScene.hud?.setTab?.('ops');
    this.onNavigate(this.structuresScene);
  }

  toggleAudio() {
    if (!this.currentSoundproofSpec) return;
    audioEngine.unlock();
    const playing = hypergraphAudio.toggleSoundproof(this.currentSoundproofSpec);
    if (playing) this._pulseEnergy = 0.6;
  }

  openSoundProof() {
    if (!this.soundProofScene || !this.onNavigate) return;
    audioEngine.unlock();
    audioEngine.playNote(NOTE_FREQUENCIES.PORTAL, { fromGesture: true });
    this._keepAudioOnExit = true;
    if (this.currentSoundproofSpec) {
      this.soundProofScene.setSoundproofSpec(this.currentSoundproofSpec, {
        sourceHypergraph:
          this.previewInstance?.structureId === HYPERGRAPH_PLUGIN_ID
            ? this.previewInstance.data
            : null,
        returnScene: this,
        returnLabel: `← ${this.layout?.plugin?.shortName || 'TYPE HUB'}`,
        returnButtonLabel: `← ${this.layout?.plugin?.shortName || 'Structure Hub'}`,
        keepPlaying: hypergraphAudio.isPlaying,
      });
    }
    this.onNavigate(this.soundProofScene);
  }

  _emitSnapshot() {
    if (!this._isSceneActive) return;
    const label = this.layout?.plugin?.shortName
      ? `${this.layout.plugin.shortName} Hub`
      : 'Structure Type Hub';
    this.onStateSnapshot?.(this.getHistorySnapshot(), label);
  }

  getHistorySnapshot() {
    return {
      structureId: this.structureId,
      presetId: this.selectedPresetId,
      name: this.layout?.plugin?.name || this.structureId,
    };
  }

  restoreHistorySnapshot(snap) {
    if (!snap) return;
    this.setStructureType(snap.structureId || HYPERGRAPH_PLUGIN_ID, {
      presetId: snap.presetId || null,
      silent: true,
    });
  }

  updateResponsiveFraming(animate = false) {
    if (!this._isSceneActive) return;
    const width = Math.max(this.viewportWidth || window.innerWidth, 1);
    const height = Math.max(this.viewportHeight || window.innerHeight, 1);
    const aspect = Math.max(width / height, 0.35);
    const tanHalfFov = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));

    const reservedRightPx = this.hud.getReservedRightWidth(width);
    const effectiveReservedPx = reservedRightPx > 0 ? Math.min(reservedRightPx, width * 0.44) : 0;
    const freeFraction = Math.max((width - effectiveReservedPx) / width, 0.5);

    const reqZWidth = 4.6 / (0.85 * freeFraction * aspect * tanHalfFov);
    const reqZHeight = 3.25 / tanHalfFov;
    const targetZ = THREE.MathUtils.clamp(
      Math.max(this.defaultCameraZ, reqZWidth, reqZHeight),
      this.defaultCameraZ,
      13.5
    );

    const worldHalfW = targetZ * tanHalfFov * aspect;
    const rawShiftX = effectiveReservedPx > 0 ? -(effectiveReservedPx / width) * worldHalfW : 0;
    const targetX = Math.max(rawShiftX, -Math.max(0, worldHalfW - 3.6));
    const targetY = 0.05;

    gsap.killTweensOf(this.stageRig.position);
    gsap.killTweensOf(this.camera.position);
    if (animate && !a11yService.isReducedMotion()) {
      gsap.to(this.stageRig.position, { x: targetX, y: targetY, duration: 0.5, ease: 'power2.out' });
      gsap.to(this.camera.position, { x: 0, y: 0.65, z: targetZ, duration: 0.5, ease: 'power2.out' });
    } else {
      this.stageRig.position.set(targetX, targetY, 0);
      this.camera.position.set(0, 0.65, targetZ);
      this.camera.lookAt(0, 0, 0);
    }
  }

  onEnter() {
    this._isSceneActive = true;
    this._keepAudioOnExit = false;
    this.viewportWidth = window.innerWidth;
    this.viewportHeight = window.innerHeight;
    this.camera.aspect = this.viewportWidth / Math.max(this.viewportHeight, 1);
    this.camera.updateProjectionMatrix();

    this.hud.mount();
    this.hud.setState({ layout: this.layout, selectedPresetId: this.selectedPresetId });
    achievements.recordStructureHubVisited?.(this.structureId);
    achievements.recordTypeHubVisited?.(this.structureId);
    this.updateResponsiveFraming(false);
  }

  onExit() {
    this._isSceneActive = false;
    gsap.killTweensOf(this.stageRig.position);
    gsap.killTweensOf(this.camera.position);
    if (!this._keepAudioOnExit) {
      hypergraphAudio.stop();
    }
    this._keepAudioOnExit = false;
    this.hud.unmount();
    document.body.style.cursor = 'default';
  }

  resize(width, height) {
    this.viewportWidth = Math.max(width || window.innerWidth, 1);
    this.viewportHeight = Math.max(height || window.innerHeight, 1);
    this.camera.aspect = this.viewportWidth / this.viewportHeight;
    this.camera.updateProjectionMatrix();
    this.updateResponsiveFraming(false);
  }

  onClick(raycaster) {
    if (!this._isSceneActive || !raycaster || !this._hitTargets.length) return;
    const hits = raycaster.intersectObjects(this._hitTargets, false);
    if (hits.length === 0) return;
    const data = hits[0].object?.userData;
    if (!data) return;

    audioEngine.unlock();
    audioEngine.playNote(NOTE_FREQUENCIES.PORTAL, { fromGesture: true });

    if (data.portalKind === 'preset') {
      const now = performance.now();
      const isSecondClick =
        data.id === this.selectedPresetId ||
        (this._lastClickMeta.id === data.id && now - this._lastClickMeta.time < 550);
      this._lastClickMeta = { id: data.id, time: now };
      if (isSecondClick) {
        this.openInLab(data.id);
      } else {
        this.selectPreset(data.id);
      }
      return;
    }

    if (data.portalKind === 'op') {
      this.launchLabWithOp(data.opType, data.opId, data.partnerId);
      return;
    }

    if (data.portalKind === 'relation' && data.targetId) {
      this.setStructureType(data.targetId);
      return;
    }

    if (data.portalKind === 'soundproof') {
      this.openSoundProof();
      return;
    }

    if (data.portalKind === 'workbench' && data.canonicalQuery) {
      this.onNavigateQuery?.(data.canonicalQuery);
    }
  }

  update(elapsedTime, delta, renderer, raycaster, isActive) {
    const dt = Number.isFinite(delta) ? THREE.MathUtils.clamp(delta, -0.1, 0.1) : 0.016;
    const uiDt = Math.max(Math.abs(dt), 0.016);
    const reduced = a11yService.isReducedMotion();
    this._pulseEnergy = Math.max(0, this._pulseEnergy - uiDt * 1.4);

    if (this.stars && !reduced) {
      this.stars.rotation.y = elapsedTime * 0.012;
    }

    if (this.centerModel) {
      if (!reduced) {
        this.centerSpecimenRig.rotation.y = elapsedTime * 0.34;
      }
      this.centerModel.updateVisuals?.({
        elapsedTime,
        dt: uiDt,
        delta: uiDt,
        pulseEnergy: this._pulseEnergy,
        camera: this.camera,
      });
    }

    let nextHover = null;
    if (isActive && raycaster && this._hitTargets.length) {
      const hits = raycaster.intersectObjects(this._hitTargets, false);
      if (hits.length > 0) {
        const hitData = hits[0].object?.userData;
        nextHover = hitData?.id || null;
        if (hitData?.portalKind === 'preset' && hitData.id !== this.selectedPresetId) {
          // Hover previews preset live in center specimen!
          this.selectPreset(hitData.id, { silent: true });
        }
      }
    }

    if (nextHover && nextHover !== this._hoveredEntry) {
      audioEngine.playNote(NOTE_FREQUENCIES.PORTAL * 1.08);
    }
    this._hoveredEntry = nextHover;
    if (isActive && raycaster) {
      document.body.style.cursor = nextHover ? 'pointer' : 'default';
    }

    for (const entry of this._portalEntries) {
      const isHovered = entry.id === this._hoveredEntry;
      const isSelected = entry.kind === 'preset' && entry.id === this.selectedPresetId;
      const targetScale = isHovered ? 1.24 : isSelected ? 1.14 : 1.0;
      entry.group.scale.lerp(new THREE.Vector3(targetScale, targetScale, targetScale), Math.min(1, uiDt * 10));

      if (!reduced) {
        entry.group.position.y =
          entry.baseY + Math.sin(elapsedTime * 1.4 + entry.phase) * 0.055;
        entry.core.rotation.y += uiDt * (isHovered ? 1.6 : 0.55);
        entry.core.rotation.x += uiDt * 0.25;
        if (entry.halo) {
          entry.halo.rotation.z += uiDt * (isHovered ? 1.4 : 0.45);
        }
      }
      if (entry.coreMat) {
        entry.coreMat.emissiveIntensity = isHovered ? 0.72 : isSelected ? 0.55 : 0.34;
      }
      if (entry.lineMat) {
        entry.lineMat.opacity = isHovered ? 0.82 : isSelected ? 0.55 : 0.22;
      }
    }

    if (!isActive && renderer) {
      renderer.render(this.scene, this.camera);
    }
  }

  dispose() {
    this.onExit();
    this._clearCenterModel();
    this._clearConstellation();
    this.hud.dispose();
  }
}
