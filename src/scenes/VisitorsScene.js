import * as THREE from 'three';
import gsap from 'gsap';
import { visitorStream } from '../services/visitorStream.js';
import { VisitorsHUD, VISITORS_ARCH_STAGES } from '../ui/VisitorsHUD.js';
import { fitPCAEllipsoid } from '../math/hypergraphLayout3D.js';
import { audioEngine } from '../services/audioEngine.js';
import { achievements } from '../services/achievements.js';

const MAX_ACTIVE_ARCS = 32;
const ARC_SEGMENTS = 32;

const NODE_CONFIGS = [
  // Cluster 1: Profile (Upper-Left)
  { name: 'Home', label: 'Home', cluster: 'profile', position: new THREE.Vector3(-1.45, 1.35, 0.45), color: 0x88ccff, emissive: 0x38bdf8, shape: 'box', scale: 1.1 },
  { name: 'About', label: 'About', cluster: 'profile', position: new THREE.Vector3(-2.75, 1.65, -0.15), color: 0xec4899, emissive: 0xdb2777, shape: 'sphere', scale: 0.92 },
  { name: 'Contact', label: 'Contact', cluster: 'profile', position: new THREE.Vector3(-2.45, 0.55, 0.35), color: 0x818cf8, emissive: 0x6366f1, shape: 'icosahedron', scale: 0.9 },

  // Cluster 2: Projects (Upper-Right)
  { name: 'Structures', label: 'Structures', cluster: 'projects', position: new THREE.Vector3(1.15, 1.75, -0.1), color: 0x38bdf8, emissive: 0x0284c7, shape: 'octahedron', scale: 1.04 },
  { name: 'DataAIHub', label: 'Data & AI', cluster: 'projects', position: new THREE.Vector3(2.35, 1.48, 0.25), color: 0xe879f9, emissive: 0xc026d3, shape: 'icosahedron', scale: 1.04 },
  { name: 'DataAIGroup', label: 'AI Groups', cluster: 'projects', position: new THREE.Vector3(3.12, 1.02, -0.22), color: 0xd946ef, emissive: 0xa21caf, shape: 'octahedron', scale: 0.72 },
  { name: 'DataAITopic', label: 'AI Labs', cluster: 'projects', position: new THREE.Vector3(2.85, 0.36, 0.4), color: 0xf0abfc, emissive: 0xc026d3, shape: 'sphere', scale: 0.74 },
  { name: 'Games', label: 'Games', cluster: 'projects', position: new THREE.Vector3(1.72, 0.84, 0.52), color: 0x34d399, emissive: 0x059669, shape: 'icosahedron', scale: 0.92 },
  { name: 'PuzzleHub', label: 'Puzzles', cluster: 'projects', position: new THREE.Vector3(1.22, 0.26, -0.35), color: 0x2dd4bf, emissive: 0x0d9488, shape: 'octahedron', scale: 0.74 },
  { name: 'Visitors', label: 'Visitors', cluster: 'projects', position: new THREE.Vector3(0.42, 0.98, 0.42), color: 0x22d3ee, emissive: 0x0891b2, shape: 'octahedron', scale: 0.98 },

  // Cluster 3: Hypergraph Workbench (Lower-Right)
  { name: 'Hypergraphs', label: 'Hypergraphs', cluster: 'workbench', position: new THREE.Vector3(0.78, -0.78, 0.32), color: 0xff2a5f, emissive: 0xe11d48, shape: 'sphere', scale: 0.96 },
  { name: 'SoundProof', label: 'SoundProof', cluster: 'workbench', position: new THREE.Vector3(1.78, -0.58, -0.22), color: 0x00b4ff, emissive: 0x0284c7, shape: 'octahedron', scale: 0.78 },
  { name: 'HypergraphOps', label: 'Ops', cluster: 'workbench', position: new THREE.Vector3(2.68, -0.72, 0.16), color: 0x34d399, emissive: 0x059669, shape: 'box', scale: 0.72 },
  { name: 'RelationCube', label: 'Rel Cube', cluster: 'workbench', position: new THREE.Vector3(3.15, -1.38, -0.25), color: 0x38bdf8, emissive: 0x0369a1, shape: 'box', scale: 0.7 },
  { name: 'PropertyGallery', label: 'Gallery', cluster: 'workbench', position: new THREE.Vector3(2.15, -1.52, 0.35), color: 0x60a5fa, emissive: 0x2563eb, shape: 'octahedron', scale: 0.72 },
  { name: 'Conjectures', label: 'Conjectures', cluster: 'workbench', position: new THREE.Vector3(1.18, -1.68, -0.18), color: 0xfbbf24, emissive: 0xd97706, shape: 'icosahedron', scale: 0.78 },
  { name: 'VisualProofs', label: 'Proofs', cluster: 'workbench', position: new THREE.Vector3(0.28, -1.52, 0.22), color: 0xc084fc, emissive: 0x9333ea, shape: 'octahedron', scale: 0.78 },
  { name: 'Favorites', label: 'Vault', cluster: 'workbench', position: new THREE.Vector3(1.62, -1.16, 0.52), color: 0xf59e0b, emissive: 0xb45309, shape: 'icosahedron', scale: 0.7 },

  // Cluster 4: Platform & Guides (Lower-Left)
  { name: 'SiteAtlas', label: 'Site Atlas', cluster: 'platform', position: new THREE.Vector3(-1.35, -0.82, 0.28), color: 0x38bdf8, emissive: 0x0284c7, shape: 'icosahedron', scale: 0.92 },
  { name: 'History', label: 'History', cluster: 'platform', position: new THREE.Vector3(-2.55, -0.72, -0.22), color: 0xa78bfa, emissive: 0x7c3aed, shape: 'octahedron', scale: 0.84 },
  { name: 'AchievementsHall', label: 'Trophies', cluster: 'platform', position: new THREE.Vector3(-1.92, -1.62, 0.14), color: 0xfbbf24, emissive: 0xd97706, shape: 'icosahedron', scale: 0.94 },
];

const CONSTELLATION_CLUSTERS = [
  { id: 'profile', label: 'PROFILE', colorHex: 0xc084fc, members: ['Home', 'About', 'Contact'] },
  {
    id: 'projects',
    label: 'PROJECTS',
    colorHex: 0x22d3ee,
    members: ['Structures', 'DataAIHub', 'DataAIGroup', 'DataAITopic', 'Games', 'PuzzleHub', 'Visitors'],
  },
  {
    id: 'workbench',
    label: 'WORKBENCH',
    colorHex: 0xfb7185,
    members: ['Hypergraphs', 'SoundProof', 'HypergraphOps', 'RelationCube', 'PropertyGallery', 'Conjectures', 'VisualProofs', 'Favorites'],
  },
  {
    id: 'platform',
    label: 'PLATFORM',
    colorHex: 0x34d399,
    members: ['SiteAtlas', 'History', 'AchievementsHall'],
  },
];

const GUIDE_LINKS = [
  ['Home', 'About'],
  ['Home', 'Contact'],
  ['Home', 'Visitors'],
  ['Home', 'Structures'],
  ['Home', 'DataAIHub'],
  ['Home', 'Games'],
  ['Home', 'SiteAtlas'],
  ['Home', 'AchievementsHall'],
  ['DataAIHub', 'DataAIGroup'],
  ['DataAIGroup', 'DataAITopic'],
  ['Games', 'PuzzleHub'],
  ['Structures', 'Hypergraphs'],
  ['Hypergraphs', 'SoundProof'],
  ['Hypergraphs', 'Conjectures'],
  ['Hypergraphs', 'VisualProofs'],
  ['SiteAtlas', 'History'],
  ['SiteAtlas', 'AchievementsHall'],
];

// Embedded Full-Site 3D Hypergraphical Architecture topology (9 stage vertices, 6 translucent 3D hyperedge envelopes)
const ARCH_STAGE_POSITIONS = {
  frontend: [-2.6, 0.85, 0.25],
  fastapi: [-0.95, 1.38, 0.1],
  kafka: [0.85, 1.2, 0.2],
  scheduler: [2.5, 0.85, -0.05],
  consumer: [1.5, -0.15, 0.15],
  firestore: [-0.72, -0.78, 0.35],
  bigquery: [2.3, -1.22, -0.18],
  geminiAgent: [-2.05, -0.92, -0.25],
  sqlGuardrails: [0.32, -1.48, -0.22],
};

const ARCH_HYPEREDGES = [
  {
    name: 'Edge Ingest',
    members: ['frontend', 'fastapi', 'kafka'],
    colorHex: 0x38bdf8,
  },
  {
    name: 'Stream Broker Core',
    members: ['kafka', 'consumer'],
    colorHex: 0xfbbf24,
  },
  {
    name: 'Scheduled Trigger',
    members: ['scheduler', 'consumer'],
    colorHex: 0x34d399,
  },
  {
    name: 'Hot Path Loop',
    members: ['consumer', 'firestore', 'frontend'],
    colorHex: 0x22d3ee,
  },
  {
    name: 'Cold Path Archive',
    members: ['consumer', 'bigquery'],
    colorHex: 0xf97316,
  },
  {
    name: 'AI Analyst & Guardrails',
    members: ['frontend', 'geminiAgent', 'sqlGuardrails', 'bigquery'],
    colorHex: 0xc084fc,
  },
];

function createLabelSprite(text, color = '#b4cde0') {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.font = '600 26px "JetBrains Mono", Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(text, canvas.width / 2, canvas.height / 2);

  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;

  const material = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthWrite: false,
  });

  const sprite = new THREE.Sprite(material);
  sprite.scale.set(1.55, 0.39, 1);
  return sprite;
}

export class VisitorsScene {
  constructor(width, height, stream = visitorStream) {
    this.sceneName = 'Visitors';
    this.stream = stream;
    this.parentScene = null;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x060913);

    this.defaultCameraZ = 6.6;
    this.camera = new THREE.PerspectiveCamera(75, width / height, 0.1, 100);
    this.camera.position.set(0, 0, this.defaultCameraZ);

    const ambientLight = new THREE.AmbientLight(0x9ec5e8, 0.72);
    this.scene.add(ambientLight);

    const keyLight = new THREE.PointLight(0x88d8ff, 1.45, 30);
    keyLight.position.set(4, 5, 6);
    this.scene.add(keyLight);

    this.constellationGroup = new THREE.Group();
    this.scene.add(this.constellationGroup);

    // Embedded 3D Hypergraphical Architecture group (materializes in-place when toggled)
    this.archGroup = new THREE.Group();
    this.archGroup.visible = false;
    this.archGroup.scale.setScalar(0.01);
    this.scene.add(this.archGroup);

    this.nodes = new Map();
    this.activeArcs = [];
    this.arrivalHalos = [];

    this.archStageNodes = new Map();
    this.archHitTargets = [];
    this.archHyperedgeMeshes = [];
    this.archPulseParticles = [];
    this._archHoveredStage = null;
    this._archSelectedStage = null;
    this._pendingArchOpen = null;

    this._sharedAssets = {
      cyanHeadGeo: new THREE.SphereGeometry(0.075, 12, 12),
      cyanTrailGeo: new THREE.SphereGeometry(0.04, 8, 8),
      goldHeadGeo: new THREE.SphereGeometry(0.115, 16, 16),
      goldTrailGeo: new THREE.SphereGeometry(0.055, 10, 10),
      haloGeo: new THREE.RingGeometry(0.45, 0.54, 32),
      cyanHeadMat: new THREE.MeshBasicMaterial({
        color: new THREE.Color(0.25, 1.35, 1.65),
        toneMapped: false,
      }),
      cyanTrailMat: new THREE.MeshBasicMaterial({
        color: new THREE.Color(0.15, 0.95, 1.15),
        transparent: true,
        opacity: 0.6,
        toneMapped: false,
      }),
      goldHeadMat: new THREE.MeshBasicMaterial({
        color: new THREE.Color(2.4, 1.75, 0.3),
        toneMapped: false,
      }),
      goldTrailMat: new THREE.MeshBasicMaterial({
        color: new THREE.Color(1.6, 1.15, 0.2),
        transparent: true,
        opacity: 0.72,
        toneMapped: false,
      }),
      emeraldHeadMat: new THREE.MeshBasicMaterial({
        color: new THREE.Color(0.35, 1.75, 1.1),
        toneMapped: false,
      }),
      violetHeadMat: new THREE.MeshBasicMaterial({
        color: new THREE.Color(1.55, 0.72, 2.2),
        toneMapped: false,
      }),
    };

    this._buildAmbientStars();
    this._buildConstellationNodes();
    this._buildGuideArcs();
    this._buildEmbedded3DHypergraphArchitecture();

    this.viewportWidth = width;
    this.viewportHeight = height;
    this.hud = new VisitorsHUD(this.stream, {
      onLayoutChange: (animate) => this.updateResponsiveFraming(animate),
      onArchitectureToggle: (open) => this._setArchitectureMode(open),
      onSelectStage: (stageId) => {
        this._archSelectedStage = stageId;
      },
    });
    this.isSceneActive = false;
    this.isPreviewMode = false;
    this._isSubscribed = false;
    this._isTransitioning = false;

    this._onStreamEvent = this._handleStreamEvent.bind(this);
  }

  _buildAmbientStars() {
    const count = 160;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      positions[i * 3] = (Math.random() - 0.5) * 18;
      positions[i * 3 + 1] = (Math.random() - 0.5) * 14;
      positions[i * 3 + 2] = -2.5 - Math.random() * 9;
    }

    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    const starMat = new THREE.PointsMaterial({
      color: 0x3b6682,
      size: 0.045,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    });

    this.stars = new THREE.Points(starGeo, starMat);
    this.scene.add(this.stars);
  }

  _buildEmbedded3DHypergraphArchitecture() {
    const unitSphereGeo = new THREE.SphereGeometry(1, 28, 20);
    const rimPts = [];
    for (let i = 0; i < 56; i += 1) {
      const a0 = (i / 56) * Math.PI * 2;
      const a1 = ((i + 1) / 56) * Math.PI * 2;
      rimPts.push(new THREE.Vector3(Math.cos(a0), Math.sin(a0), 0));
      rimPts.push(new THREE.Vector3(Math.cos(a1), Math.sin(a1), 0));
    }
    const unitRimGeo = new THREE.BufferGeometry().setFromPoints(rimPts);

    // 1. Translucent 3D Hyperedge Envelopes wrapping multi-node pipeline subsystems
    ARCH_HYPEREDGES.forEach((he, idx) => {
      const pts = he.members.map((id) => ARCH_STAGE_POSITIONS[id]);
      const shape = fitPCAEllipsoid(pts, idx, 0.52);

      const holder = new THREE.Group();
      holder.position.set(shape.center[0], shape.center[1], shape.center[2]);
      if (shape.basis) {
        const b = shape.basis;
        const m4 = new THREE.Matrix4().set(
          b[0][0], b[1][0], b[2][0], 0,
          b[0][1], b[1][1], b[2][1], 0,
          b[0][2], b[1][2], b[2][2], 0,
          0, 0, 0, 1
        );
        holder.quaternion.setFromRotationMatrix(m4);
      }

      const color = new THREE.Color(he.colorHex);
      const shellMat = new THREE.MeshPhysicalMaterial({
        color: color.clone(),
        emissive: color.clone(),
        emissiveIntensity: 0.22,
        roughness: 0.2,
        clearcoat: 0.6,
        transparent: true,
        opacity: 0.14,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const shell = new THREE.Mesh(unitSphereGeo, shellMat);
      shell.scale.set(shape.radii[0], shape.radii[1], shape.radii[2]);
      shell.raycast = () => {};
      holder.add(shell);

      const rimMat = new THREE.LineBasicMaterial({
        color: color.clone(),
        transparent: true,
        opacity: 0.45,
        depthWrite: false,
      });
      const rim = new THREE.LineSegments(unitRimGeo, rimMat);
      rim.scale.set(shape.radii[0] * 1.008, shape.radii[1] * 1.008, shape.radii[2] * 1.008);
      rim.raycast = () => {};
      holder.add(rim);

      this.archGroup.add(holder);
      this.archHyperedgeMeshes.push({
        name: he.name,
        members: he.members,
        shellMat,
        rimMat,
        baseOpacity: 0.14,
      });
    });

    // 2. 7 Interactive 3D Stage Vertex Nodes
    VISITORS_ARCH_STAGES.forEach((stage) => {
      const p = ARCH_STAGE_POSITIONS[stage.id];
      const nodeGrp = new THREE.Group();
      nodeGrp.position.set(p[0], p[1], p[2]);

      const color = new THREE.Color(stage.accent);
      const geo =
        stage.id === 'kafka'
          ? new THREE.DodecahedronGeometry(0.28, 0)
          : stage.id === 'scheduler' || stage.id === 'geminiAgent'
            ? new THREE.IcosahedronGeometry(0.24, 0)
            : stage.id === 'sqlGuardrails'
              ? new THREE.BoxGeometry(0.34, 0.34, 0.34)
              : new THREE.OctahedronGeometry(0.24, 0);
      const mat = new THREE.MeshStandardMaterial({
        color: color.clone(),
        emissive: color.clone(),
        emissiveIntensity: 0.85,
        roughness: 0.25,
        metalness: 0.28,
      });
      const mesh = new THREE.Mesh(geo, mat);
      nodeGrp.add(mesh);

      const edges = new THREE.LineSegments(
        new THREE.EdgesGeometry(geo),
        new THREE.LineBasicMaterial({ color: 0xe2f6ff, transparent: true, opacity: 0.72 })
      );
      edges.scale.setScalar(1.03);
      edges.raycast = () => {};
      mesh.add(edges);

      if (stage.id === 'scheduler') {
        const cronHalo = new THREE.Mesh(
          new THREE.TorusGeometry(0.34, 0.014, 8, 36),
          new THREE.MeshBasicMaterial({
            color: 0x34d399,
            transparent: true,
            opacity: 0.65,
            toneMapped: false,
          })
        );
        cronHalo.rotation.x = Math.PI * 0.36;
        cronHalo.raycast = () => {};
        nodeGrp.add(cronHalo);
      }

      const sprite = createLabelSprite(stage.shortLabel || stage.name.split(' ')[0], '#d8eefc');
      sprite.position.set(0, -0.45, 0);
      sprite.scale.set(1.25, 0.32, 1);
      nodeGrp.add(sprite);

      const hit = new THREE.Mesh(
        new THREE.SphereGeometry(0.46, 10, 10),
        new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
      );
      hit.userData.archStageId = stage.id;
      nodeGrp.add(hit);
      this.archHitTargets.push(hit);

      this.archGroup.add(nodeGrp);
      this.archStageNodes.set(stage.id, { stage, group: nodeGrp, mesh, mat, hoverBlend: 0 });
    });

    // 3. Flowing 3D Data Pulse Splines (Hot Path Cyan + Cold Path Gold + Cron Trigger Emerald)
    const pt = (id) => new THREE.Vector3(...ARCH_STAGE_POSITIONS[id]);
    const hotCurve = new THREE.CatmullRomCurve3(
      [pt('frontend'), pt('fastapi'), pt('kafka'), pt('consumer'), pt('firestore'), pt('frontend')],
      true
    );
    const coldCurve = new THREE.CatmullRomCurve3([
      pt('kafka'),
      pt('consumer'),
      pt('bigquery'),
    ]);
    const triggerMid = pt('scheduler')
      .clone()
      .add(pt('consumer'))
      .multiplyScalar(0.5)
      .add(new THREE.Vector3(0.22, 0.18, 0.12));
    const triggerCurve = new THREE.CatmullRomCurve3([
      pt('scheduler'),
      triggerMid,
      pt('consumer'),
    ]);
    const aiAnalystCurve = new THREE.CatmullRomCurve3([
      pt('frontend'),
      pt('geminiAgent'),
      pt('sqlGuardrails'),
      pt('bigquery'),
    ]);

    this.archGroup.add(
      new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(hotCurve.getPoints(72)),
        new THREE.LineBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.55 })
      )
    );
    this.archGroup.add(
      new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(coldCurve.getPoints(36)),
        new THREE.LineBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.55 })
      )
    );
    this.archGroup.add(
      new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(triggerCurve.getPoints(28)),
        new THREE.LineBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.62 })
      )
    );
    this.archGroup.add(
      new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(aiAnalystCurve.getPoints(48)),
        new THREE.LineBasicMaterial({ color: 0xc084fc, transparent: true, opacity: 0.64 })
      )
    );

    const pulseSpecs = [
      { curve: hotCurve, offset: 0, speed: 0.18, kind: 'hot' },
      { curve: hotCurve, offset: 0.5, speed: 0.18, kind: 'hot' },
      { curve: coldCurve, offset: 0.15, speed: 0.32, kind: 'cold' },
      { curve: coldCurve, offset: 0.65, speed: 0.32, kind: 'cold' },
      { curve: triggerCurve, offset: 0.1, speed: 0.42, kind: 'trigger' },
      { curve: aiAnalystCurve, offset: 0.05, speed: 0.24, kind: 'ai' },
      { curve: aiAnalystCurve, offset: 0.55, speed: 0.24, kind: 'ai' },
    ];
    for (const s of pulseSpecs) {
      const geo =
        s.kind === 'cold' ? this._sharedAssets.goldHeadGeo : this._sharedAssets.cyanHeadGeo;
      const mat =
        s.kind === 'cold'
          ? this._sharedAssets.goldHeadMat
          : s.kind === 'trigger'
            ? this._sharedAssets.emeraldHeadMat
            : s.kind === 'ai'
              ? this._sharedAssets.violetHeadMat
              : this._sharedAssets.cyanHeadMat;
      const dot = new THREE.Mesh(geo, mat);
      this.archGroup.add(dot);
      this.archPulseParticles.push({ ...s, mesh: dot });
    }
  }

  getHistorySnapshot() {
    return {
      archOpen: Boolean(this.hud?.isArchitectureOpen?.()),
    };
  }

  restoreHistorySnapshot(snap) {
    if (!snap) return;
    if (typeof snap.archOpen === 'boolean') {
      this._pendingArchOpen = snap.archOpen;
      this.hud?.setArchitectureOpen(snap.archOpen);
    }
  }

  _setArchitectureMode(open) {
    this.onStateSnapshot?.(
      this.getHistorySnapshot(),
      open ? 'Visitors · 3D Architecture' : 'Visitors'
    );
    gsap.killTweensOf(this.constellationGroup.scale);
    gsap.killTweensOf(this.archGroup.scale);

    // Avoid starting premature GSAP tweens before onEnter() when hydrated via deep-link
    if (!this.isSceneActive) {
      if (open) {
        this.archGroup.visible = true;
        this.archGroup.scale.setScalar(1);
        this.constellationGroup.visible = false;
        this.constellationGroup.scale.setScalar(0.01);
      } else {
        this._archHoveredStage = null;
        this._archSelectedStage = null;
        this.constellationGroup.visible = true;
        this.constellationGroup.scale.setScalar(1);
        this.archGroup.visible = false;
        this.archGroup.scale.setScalar(0.01);
      }
      return;
    }

    if (open) {
      achievements.recordVisitors3DArchitecture();
      this.archGroup.visible = true;
      gsap.to(this.constellationGroup.scale, {
        x: 0.01,
        y: 0.01,
        z: 0.01,
        duration: 0.42,
        ease: 'power2.in',
        onComplete: () => {
          if (this.hud.isArchitectureOpen()) this.constellationGroup.visible = false;
        },
      });
      gsap.to(this.archGroup.scale, {
        x: 1,
        y: 1,
        z: 1,
        duration: 0.62,
        delay: 0.15,
        ease: 'back.out(1.25)',
      });
    } else {
      this._archHoveredStage = null;
      this._archSelectedStage = null;
      this.constellationGroup.visible = true;
      gsap.to(this.archGroup.scale, {
        x: 0.01,
        y: 0.01,
        z: 0.01,
        duration: 0.38,
        ease: 'power2.in',
        onComplete: () => {
          if (!this.hud.isArchitectureOpen()) this.archGroup.visible = false;
        },
      });
      gsap.to(this.constellationGroup.scale, {
        x: 1,
        y: 1,
        z: 1,
        duration: 0.55,
        delay: 0.1,
        ease: 'power3.out',
      });
    }
  }

  _createShellGeometry(shape) {
    switch (shape) {
      case 'box':
        return new THREE.BoxGeometry(0.76, 0.76, 0.76);
      case 'sphere':
        return new THREE.SphereGeometry(0.48, 16, 16);
      case 'icosahedron':
        return new THREE.IcosahedronGeometry(0.5, 0);
      case 'octahedron':
      default:
        return new THREE.OctahedronGeometry(0.54, 0);
    }
  }

  _buildConstellationNodes() {
    // 1. Translucent 3D PCA hyperedge cluster envelopes grouping all 21 site scenes
    const unitSphereGeo = new THREE.SphereGeometry(1, 24, 18);
    const rimPts = [];
    for (let i = 0; i < 48; i += 1) {
      const a0 = (i / 48) * Math.PI * 2;
      const a1 = ((i + 1) / 48) * Math.PI * 2;
      rimPts.push(new THREE.Vector3(Math.cos(a0), Math.sin(a0), 0));
      rimPts.push(new THREE.Vector3(Math.cos(a1), Math.sin(a1), 0));
    }
    const unitRimGeo = new THREE.BufferGeometry().setFromPoints(rimPts);

    CONSTELLATION_CLUSTERS.forEach((cluster, idx) => {
      const pts = cluster.members
        .map((m) => NODE_CONFIGS.find((c) => c.name === m)?.position)
        .filter(Boolean)
        .map((v) => [v.x, v.y, v.z]);
      if (pts.length < 2) return;
      const shape = fitPCAEllipsoid(pts, idx, 0.56);
      const holder = new THREE.Group();
      holder.position.set(shape.center[0], shape.center[1], shape.center[2]);
      if (shape.basis) {
        const b = shape.basis;
        const m4 = new THREE.Matrix4().set(
          b[0][0], b[1][0], b[2][0], 0,
          b[0][1], b[1][1], b[2][1], 0,
          b[0][2], b[1][2], b[2][2], 0,
          0, 0, 0, 1
        );
        holder.quaternion.setFromRotationMatrix(m4);
      }

      const color = new THREE.Color(cluster.colorHex);
      const shell = new THREE.Mesh(
        unitSphereGeo,
        new THREE.MeshPhysicalMaterial({
          color: color.clone(),
          emissive: color.clone(),
          emissiveIntensity: 0.16,
          roughness: 0.25,
          transparent: true,
          opacity: 0.08,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      );
      shell.scale.set(shape.radii[0], shape.radii[1], shape.radii[2]);
      shell.raycast = () => {};
      holder.add(shell);

      const rim = new THREE.LineSegments(
        unitRimGeo,
        new THREE.LineBasicMaterial({
          color: color.clone(),
          transparent: true,
          opacity: 0.28,
          depthWrite: false,
        })
      );
      rim.scale.set(shape.radii[0] * 1.006, shape.radii[1] * 1.006, shape.radii[2] * 1.006);
      rim.raycast = () => {};
      holder.add(rim);

      this.constellationGroup.add(holder);
    });

    // 2. All 21 interactive 3D scene constellation nodes
    for (const cfg of NODE_CONFIGS) {
      const group = new THREE.Group();
      group.position.copy(cfg.position);
      const s = cfg.scale || 0.85;

      const shellGeo = this._createShellGeometry(cfg.shape);
      const shellMat = new THREE.MeshBasicMaterial({
        color: cfg.color,
        wireframe: true,
        transparent: true,
        opacity: 0.44,
      });
      const shell = new THREE.Mesh(shellGeo, shellMat);
      shell.scale.setScalar(0.56 * s);
      group.add(shell);

      const coreGeo = new THREE.SphereGeometry(0.145 * s, 16, 16);
      const coreMat = new THREE.MeshStandardMaterial({
        color: cfg.color,
        emissive: new THREE.Color(cfg.emissive),
        emissiveIntensity: 1.15,
        roughness: 0.26,
        metalness: 0.2,
      });
      const core = new THREE.Mesh(coreGeo, coreMat);
      group.add(core);

      const ringGeo = new THREE.RingGeometry(0.32 * s, 0.35 * s, 28);
      const ringMat = new THREE.MeshBasicMaterial({
        color: cfg.color,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.2,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = Math.PI * 0.38;
      group.add(ring);

      const label = createLabelSprite(cfg.label || cfg.name, '#b8cfe0');
      label.position.set(0, -0.44 * s - 0.08, 0);
      label.scale.set(1.08, 0.27, 1);
      group.add(label);

      this.constellationGroup.add(group);
      this.nodes.set(cfg.name, {
        name: cfg.name,
        position: cfg.position.clone(),
        baseColor: new THREE.Color(cfg.color),
        baseEmissive: new THREE.Color(cfg.emissive),
        group,
        shell,
        core,
        ring,
        pulse: 0,
        pulseIsSelf: false,
      });
    }
  }

  _buildGuideArcs() {
    for (const [fromName, toName] of GUIDE_LINKS) {
      const fromNode = this.nodes.get(fromName);
      const toNode = this.nodes.get(toName);
      if (!fromNode || !toNode) continue;

      const curve = this._createArcCurve(fromNode.position, toNode.position, 0);
      const points = curve.getPoints(ARC_SEGMENTS);
      const geo = new THREE.BufferGeometry().setFromPoints(points);
      const mat = new THREE.LineBasicMaterial({
        color: 0x246585,
        transparent: true,
        opacity: 0.48,
        depthWrite: false,
      });
      const line = new THREE.Line(geo, mat);
      this.constellationGroup.add(line);
    }
  }

  _createArcCurve(startPos, endPos, jitterIndex = 1) {
    const mid = startPos.clone().add(endPos).multiplyScalar(0.5);
    const dir = endPos.clone().sub(startPos);
    const len = Math.max(dir.length(), 0.5);

    const liftY = len * 0.24 + jitterIndex * 0.12;
    const liftZ = 0.45 + jitterIndex * 0.22;
    const perpX = Math.abs(dir.x) < 0.25 ? (jitterIndex >= 0 ? 0.55 : -0.55) : 0;

    const control = new THREE.Vector3(mid.x + perpX, mid.y + liftY, mid.z + liftZ);
    return new THREE.QuadraticBezierCurve3(startPos.clone(), control, endPos.clone());
  }

  _handleStreamEvent(event) {
    if (!event) return;
    if (this.isSceneActive) {
      this.hud.refresh();
    }
    if (typeof document !== 'undefined' && document.hidden) return;
    if (!this.isSceneActive && !this.isPreviewMode) return;

    const fromNode = event.from_scene ? this.nodes.get(event.from_scene) : null;
    const toNode = event.to_scene ? this.nodes.get(event.to_scene) : null;
    if (!toNode) return;

    if (!fromNode || fromNode === toNode) {
      this._triggerNodePulse(toNode, event.is_self);
      if (event.is_self) {
        this._spawnArrivalHalo(toNode.position, true);
      }
      return;
    }

    this._triggerNodePulse(fromNode, event.is_self);
    this._spawnParticleArc(fromNode, toNode, Boolean(event.is_self));
  }

  _triggerNodePulse(node, isSelf) {
    node.pulse = 1.0;
    node.pulseIsSelf = Boolean(isSelf);
  }

  _spawnArrivalHalo(position, isSelf) {
    const mat = new THREE.MeshBasicMaterial({
      color: isSelf
        ? new THREE.Color(2.2, 1.65, 0.3)
        : new THREE.Color(0.2, 1.15, 1.4),
      side: THREE.DoubleSide,
      transparent: true,
      opacity: isSelf ? 0.85 : 0.45,
      depthWrite: false,
      toneMapped: false,
    });
    const mesh = new THREE.Mesh(this._sharedAssets.haloGeo, mat);
    mesh.position.copy(position);
    this.constellationGroup.add(mesh);

    this.arrivalHalos.push({
      mesh,
      material: mat,
      elapsed: 0,
      duration: isSelf ? 0.85 : 0.55,
      maxScale: isSelf ? 2.6 : 1.7,
    });
  }

  _spawnParticleArc(fromNode, toNode, isSelf) {
    if (this.activeArcs.length >= MAX_ACTIVE_ARCS) {
      const evictIdx = this.activeArcs.findIndex((a) => !a.isSelf);
      const removed = this.activeArcs.splice(evictIdx >= 0 ? evictIdx : 0, 1)[0];
      this._disposeArc(removed);
    }

    const jitter = (Math.random() - 0.5) * 2.2;
    const curve = this._createArcCurve(fromNode.position, toNode.position, jitter);
    const points = curve.getPoints(ARC_SEGMENTS);

    const lineGeo = new THREE.BufferGeometry().setFromPoints(points);
    const lineMat = new THREE.LineBasicMaterial({
      color: isSelf ? 0xffcc33 : 0x00d8ff,
      transparent: true,
      opacity: isSelf ? 0.85 : 0.38,
      depthWrite: false,
    });
    const line = new THREE.Line(lineGeo, lineMat);
    this.constellationGroup.add(line);

    const head = new THREE.Mesh(
      isSelf ? this._sharedAssets.goldHeadGeo : this._sharedAssets.cyanHeadGeo,
      isSelf ? this._sharedAssets.goldHeadMat : this._sharedAssets.cyanHeadMat
    );
    head.position.copy(fromNode.position);
    this.constellationGroup.add(head);

    const trailOffsets = [0.055, 0.11];
    const trails = trailOffsets.map((lag) => {
      const dot = new THREE.Mesh(
        isSelf ? this._sharedAssets.goldTrailGeo : this._sharedAssets.cyanTrailGeo,
        isSelf ? this._sharedAssets.goldTrailMat : this._sharedAssets.cyanTrailMat
      );
      dot.position.copy(fromNode.position);
      dot.scale.setScalar(1 - lag * 4);
      this.constellationGroup.add(dot);
      return { mesh: dot, lag };
    });

    this.activeArcs.push({
      curve,
      line,
      lineGeo,
      lineMat,
      head,
      trails,
      toNode,
      isSelf,
      progress: 0,
      duration: isSelf ? 1.55 : 1.25,
      fadeTime: 0,
      fadeDuration: isSelf ? 0.75 : 0.35,
      arrived: false,
    });
  }

  _disposeArc(arc) {
    if (!arc) return;
    this.constellationGroup.remove(arc.line);
    this.constellationGroup.remove(arc.head);
    for (const trail of arc.trails) {
      this.constellationGroup.remove(trail.mesh);
    }
    arc.lineGeo.dispose();
    arc.lineMat.dispose();
  }

  clearActiveArcs() {
    while (this.activeArcs.length > 0) {
      this._disposeArc(this.activeArcs.pop());
    }
    while (this.arrivalHalos.length > 0) {
      const halo = this.arrivalHalos.pop();
      this.constellationGroup.remove(halo.mesh);
      halo.material.dispose();
    }
  }

  _syncSubscription() {
    const shouldSubscribe = this.isSceneActive || this.isPreviewMode;
    if (shouldSubscribe && !this._isSubscribed) {
      this.stream.subscribe(this._onStreamEvent);
      this._isSubscribed = true;
    } else if (!shouldSubscribe && this._isSubscribed) {
      this.stream.unsubscribe(this._onStreamEvent);
      this._isSubscribed = false;
      this.clearActiveArcs();
    }
  }

  setPreviewMode(enabled) {
    this.isPreviewMode = Boolean(enabled);
    this._syncSubscription();
  }

  updateResponsiveFraming(animate = false) {
    if (!this.isSceneActive || this._isTransitioning) return;

    const width = Math.max(this.viewportWidth || window.innerWidth, 1);
    const height = Math.max(this.viewportHeight || window.innerHeight, 1);
    const aspect = width / height;
    const tanHalfFov = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));

    const reservedRightPx = this.hud.getReservedRightWidth();
    const effectiveReservedPx =
      reservedRightPx > 0 ? Math.min(reservedRightPx, width * 0.42) : 0;
    const freeFraction = Math.max((width - effectiveReservedPx) / width, 0.52);

    const constellationHalfWidth = 3.2;
    const requiredZ =
      constellationHalfWidth / (0.85 * freeFraction * aspect * tanHalfFov);
    const targetZ = THREE.MathUtils.clamp(
      Math.max(this.defaultCameraZ, requiredZ),
      this.defaultCameraZ,
      9.4
    );

    const worldHalfWidth = targetZ * tanHalfFov * aspect;
    const rawShiftX =
      effectiveReservedPx > 0 ? -(effectiveReservedPx / width) * worldHalfWidth : 0;
    const maxLeftShift = Math.max(0, worldHalfWidth - constellationHalfWidth - 0.35);
    const targetOffsetX = Math.max(rawShiftX, -maxLeftShift);

    gsap.killTweensOf(this.constellationGroup.position);
    gsap.killTweensOf(this.archGroup.position);
    gsap.killTweensOf(this.camera.position);

    if (animate) {
      gsap.to(this.constellationGroup.position, { x: targetOffsetX, duration: 0.45, ease: 'power2.out' });
      gsap.to(this.archGroup.position, { x: targetOffsetX, y: 0.62, duration: 0.45, ease: 'power2.out' });
      gsap.to(this.camera.position, { z: targetZ, duration: 0.45, ease: 'power2.out' });
    } else {
      this.constellationGroup.position.x = targetOffsetX;
      this.archGroup.position.set(targetOffsetX, 0.62, 0);
      this.camera.position.z = targetZ;
    }
  }

  onEnter() {
    this.isSceneActive = true;
    this._isTransitioning = false;
    this.viewportWidth = window.innerWidth;
    this.viewportHeight = window.innerHeight;
    this.camera.position.set(0, 0, this.defaultCameraZ);

    const shouldOpenArch =
      this._pendingArchOpen !== null
        ? this._pendingArchOpen
        : Boolean(this.hud?.isArchitectureOpen?.());
    this._pendingArchOpen = null;

    this._syncSubscription();
    this.hud.show();
    if (this.hud?.isArchitectureOpen?.() !== shouldOpenArch) {
      this.hud?.setArchitectureOpen(shouldOpenArch);
    }

    gsap.killTweensOf(this.constellationGroup.scale);
    gsap.killTweensOf(this.archGroup.scale);
    if (shouldOpenArch) {
      achievements.recordVisitors3DArchitecture();
      this.constellationGroup.visible = false;
      this.constellationGroup.scale.setScalar(0.01);
      this.archGroup.visible = true;
      this.archGroup.scale.setScalar(1);
    } else {
      this.constellationGroup.visible = true;
      this.constellationGroup.scale.setScalar(1);
      this.archGroup.visible = false;
      this.archGroup.scale.setScalar(0.01);
    }

    this.updateResponsiveFraming(false);
  }

  onExit() {
    this.isSceneActive = false;
    this._isTransitioning = false;
    document.body.style.cursor = 'default';
    gsap.killTweensOf(this.constellationGroup.position);
    gsap.killTweensOf(this.constellationGroup.scale);
    gsap.killTweensOf(this.archGroup.position);
    gsap.killTweensOf(this.archGroup.scale);
    gsap.killTweensOf(this.camera.position);

    this.constellationGroup.visible = true;
    this.constellationGroup.scale.setScalar(1);
    this.constellationGroup.position.x = 0;
    this.archGroup.visible = false;
    this.archGroup.scale.setScalar(0.01);
    this.camera.position.set(0, 0, this.defaultCameraZ);

    this.hud.hide();
    this._syncSubscription();
  }

  resize(width, height) {
    this.viewportWidth = width;
    this.viewportHeight = height;
    this.camera.aspect = width / Math.max(height, 1);
    this.camera.updateProjectionMatrix();

    if (this.isSceneActive) {
      this.hud.syncViewport(width);
      this.updateResponsiveFraming(false);
    }
  }

  handleEscape() {
    if (this.hud.isArchitectureOpen()) {
      this.hud.setArchitectureOpen(false);
      return true;
    }
    return false;
  }

  onClick(raycaster) {
    if (!raycaster || this._isTransitioning) return;

    if (this.hud.isArchitectureOpen() && this.archGroup.visible) {
      const hits = raycaster.intersectObjects(this.archHitTargets, false);
      if (hits.length > 0) {
        const id = hits[0].object.userData?.archStageId;
        if (id) {
          this._archSelectedStage = this._archSelectedStage === id ? null : id;
          this.hud.inspectStage(this._archSelectedStage);
          audioEngine.playNote(440, { fromGesture: true });
        }
      } else {
        this._archSelectedStage = null;
        this.hud.inspectStage(null);
      }
    }
  }

  _updateNodes(elapsedTime, dt) {
    for (const node of this.nodes.values()) {
      node.shell.rotation.x = elapsedTime * 0.22;
      node.shell.rotation.y = elapsedTime * 0.34;
      node.ring.rotation.z = elapsedTime * 0.45;

      if (node.pulse > 0) {
        node.pulse = Math.max(0, node.pulse - dt * 1.45);
        const p = node.pulse;
        const boost = node.pulseIsSelf ? 1.85 : 0.75;
        node.core.material.emissiveIntensity = 1.35 + p * boost;
        node.ring.material.opacity = 0.22 + p * (node.pulseIsSelf ? 0.7 : 0.4);
        node.ring.scale.setScalar(1 + p * (node.pulseIsSelf ? 0.35 : 0.16));
        node.ring.material.color.setHex(node.pulseIsSelf ? 0xffcc33 : 0x00d8ff);
      } else {
        node.core.material.emissiveIntensity = 1.35;
        node.ring.material.opacity = 0.22;
        node.ring.scale.setScalar(1);
        node.ring.material.color.copy(node.baseColor);
      }
    }
  }

  _updateArcs(dt) {
    for (let i = this.activeArcs.length - 1; i >= 0; i -= 1) {
      const arc = this.activeArcs[i];
      if (!arc.arrived) {
        arc.progress = Math.max(0, arc.progress + dt / arc.duration);
        if (arc.progress >= 1) {
          arc.progress = 1;
          arc.arrived = true;
          arc.head.visible = false;
          for (const trail of arc.trails) trail.mesh.visible = false;
          this._triggerNodePulse(arc.toNode, arc.isSelf);
          this._spawnArrivalHalo(arc.toNode.position, arc.isSelf);
        } else {
          const eased =
            arc.progress < 0.5
              ? 2 * arc.progress * arc.progress
              : 1 - Math.pow(-2 * arc.progress + 2, 2) / 2;
          arc.head.position.copy(arc.curve.getPoint(eased));
          for (const trail of arc.trails) {
            const trailT = Math.max(0, eased - trail.lag);
            trail.mesh.position.copy(arc.curve.getPoint(trailT));
            trail.mesh.visible = eased > trail.lag;
          }
        }
      } else {
        arc.fadeTime += dt;
        const remaining = Math.max(0, 1 - arc.fadeTime / arc.fadeDuration);
        arc.lineMat.opacity = (arc.isSelf ? 0.85 : 0.38) * remaining;
        if (arc.fadeTime >= arc.fadeDuration) {
          this.activeArcs.splice(i, 1);
          this._disposeArc(arc);
        }
      }
    }

    for (let i = this.arrivalHalos.length - 1; i >= 0; i -= 1) {
      const halo = this.arrivalHalos[i];
      halo.elapsed += dt;
      const t = Math.min(1, halo.elapsed / halo.duration);
      halo.mesh.scale.setScalar(1 + t * (halo.maxScale - 1));
      halo.mesh.lookAt(this.camera.position);
      halo.material.opacity = (1 - t) * 0.75;
      if (t >= 1) {
        this.arrivalHalos.splice(i, 1);
        this.constellationGroup.remove(halo.mesh);
        halo.material.dispose();
      }
    }
  }

  _updateEmbeddedArchitecture(elapsedTime, dt, raycaster, isActive) {
    if (!this.archGroup.visible) return;

    this.archGroup.rotation.y = Math.sin(elapsedTime * 0.25) * 0.22;
    this.archGroup.rotation.x = Math.cos(elapsedTime * 0.18) * 0.08;

    let hoveredId = null;
    if (isActive && raycaster && this.hud.isArchitectureOpen()) {
      const hits = raycaster.intersectObjects(this.archHitTargets, false);
      if (hits.length > 0) {
        hoveredId = hits[0].object.userData?.archStageId || null;
      }
    }

    if (hoveredId !== this._archHoveredStage) {
      this._archHoveredStage = hoveredId;
      if (hoveredId) {
        this.hud.inspectStage(hoveredId);
      } else {
        this.hud.inspectStage(this._archSelectedStage);
      }
    }

    if (isActive && raycaster && this.hud.isArchitectureOpen()) {
      document.body.style.cursor = hoveredId ? 'pointer' : 'default';
    }

    const activeId = this._archHoveredStage || this._archSelectedStage;

    for (const [id, node] of this.archStageNodes.entries()) {
      node.mesh.rotation.y = elapsedTime * 0.65;
      node.mesh.rotation.x = elapsedTime * 0.35;
      const isFocus = activeId === id;
      node.hoverBlend += ((isFocus ? 1 : 0) - node.hoverBlend) * Math.min(1, dt * 10);
      node.mesh.scale.setScalar(1 + node.hoverBlend * 0.35);
      node.mat.emissiveIntensity = 0.8 + node.hoverBlend * 1.4;
    }

    for (const he of this.archHyperedgeMeshes) {
      const hasFocus = Boolean(activeId);
      const contains = hasFocus && he.members.includes(activeId);
      const targetOp = hasFocus ? (contains ? 0.28 : 0.04) : he.baseOpacity;
      he.shellMat.opacity += (targetOp - he.shellMat.opacity) * Math.min(1, dt * 8);
      he.rimMat.opacity = hasFocus ? (contains ? 0.92 : 0.12) : 0.45;
    }

    for (const p of this.archPulseParticles) {
      const u = (elapsedTime * p.speed + p.offset) % 1;
      p.mesh.position.copy(p.curve.getPoint(u));
    }
  }

  update(elapsedTime, deltaTime, renderer, raycaster, isActive = true) {
    const dt = Number.isFinite(deltaTime) ? THREE.MathUtils.clamp(deltaTime, -0.1, 0.1) : 0.016;

    this.constellationGroup.rotation.y = Math.sin(elapsedTime * 0.22) * 0.24;
    this.constellationGroup.rotation.x = Math.cos(elapsedTime * 0.16) * 0.07;

    if (this.stars) {
      this.stars.rotation.y = elapsedTime * 0.015;
    }

    this._updateNodes(elapsedTime, dt);
    this._updateArcs(dt);
    this._updateEmbeddedArchitecture(elapsedTime, dt, raycaster, isActive);

    if (!isActive) {
      renderer.render(this.scene, this.camera);
    }
  }

  dispose() {
    this.onExit();
    this.setPreviewMode(false);
    this.clearActiveArcs();
    this.hud.dispose();
  }
}
