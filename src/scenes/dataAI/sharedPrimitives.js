/**
 * Shared 3D Primitives, Sub-Bloom Labels, Neural Attention Lattice Mini
 * & Reusable 3D System Architecture Blueprint Builder for Data & AI (P9.1)
 */

import * as THREE from 'three';

/**
 * Recursively disposes geometries, materials, and canvas textures inside a Three.js subtree.
 */
export function disposeObject3D(root) {
  if (!root) return;
  root.traverse((obj) => {
    if (obj.geometry && typeof obj.geometry.dispose === 'function') {
      obj.geometry.dispose();
    }
    const mats = Array.isArray(obj.material) ? obj.material : obj.material ? [obj.material] : [];
    for (const mat of mats) {
      if (!mat) continue;
      if (mat.map && typeof mat.map.dispose === 'function') {
        mat.map.dispose();
      }
      if (typeof mat.dispose === 'function') {
        mat.dispose();
      }
    }
  });
}

/**
 * Creates a crisp sub-bloom (< 0.80 luminance) floating THREE.Sprite label
 * legible across all 8 aesthetics (especially Drafting Light & Risograph).
 */
export function createSubBloomLabelSprite(
  text,
  {
    subtext = '',
    accent = '#38bdf8',
    scale = 1.0,
    maxWidth = 360,
  } = {}
) {
  if (typeof document === 'undefined') {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true }));
    sprite.scale.set(1.2 * scale, 0.32 * scale, 1);
    return sprite;
  }
  const canvas = document.createElement('canvas');
  const dpr = 2;
  const w = maxWidth;
  const h = subtext ? 84 : 56;
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);

    // Dark glass pill kept well under UnrealBloom threshold (0.85)
    ctx.fillStyle = 'rgba(8, 13, 28, 0.82)';
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    const r = 12;
    ctx.beginPath();
    ctx.roundRect(6, 6, w - 12, h - 12, r);
    ctx.fill();
    ctx.stroke();

    // Primary text (< 0.78 luminance to avoid bloom haloing)
    ctx.fillStyle = '#c8d6ea';
    ctx.font = '700 18px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const labelStr = String(text || '').slice(0, 32);
    ctx.fillText(labelStr, w / 2, subtext ? h * 0.37 : h * 0.52);

    if (subtext) {
      ctx.fillStyle = '#8fa8c8';
      ctx.font = '600 13px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
      ctx.fillText(String(subtext).slice(0, 38), w / 2, h * 0.7);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;

  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    toneMapped: true,
  });
  mat.userData = { isSubBloomSprite: true };

  const sprite = new THREE.Sprite(mat);
  const aspect = w / h;
  const baseH = (subtext ? 0.36 : 0.25) * scale;
  sprite.scale.set(baseH * aspect, baseH, 1);
  sprite.raycast = () => {};
  return sprite;
}

/**
 * Bespoke 3D Neural Attention Lattice emblem used both as the live `Data & AI`
 * portal inside HomeCube's PROJECTS hyperedge (and Droste mirror) and as the
 * central core of DataAIHubScene.
 */
export function buildNeuralAttentionLatticeMini({
  scale = 1.0,
  primaryHex = 0xe879f9,
  secondaryHex = 0x38bdf8,
  tertiaryHex = 0x22d3ee,
  interactive = true,
} = {}) {
  const group = new THREE.Group();
  group.scale.setScalar(scale);

  // 3 parallel neural layers (Q, K, V) forming a 3D attention lattice cube
  const layerXs = [-0.34, 0, 0.34];
  const layerColors = [secondaryHex, primaryHex, tertiaryHex];
  const nodePositions = [];
  const nodeMeshes = [];

  const nodeGeo = new THREE.OctahedronGeometry(0.082, 0);
  layerXs.forEach((x, li) => {
    const mat = new THREE.MeshStandardMaterial({
      color: layerColors[li],
      emissive: layerColors[li],
      emissiveIntensity: 0.42,
      roughness: 0.26,
      metalness: 0.24,
    });
    const layerNodes = [];
    for (let j = 0; j < 4; j += 1) {
      const a = (j / 4) * Math.PI * 2 + li * 0.42;
      const y = Math.cos(a) * 0.29;
      const z = Math.sin(a) * 0.29;
      const mesh = new THREE.Mesh(nodeGeo, mat);
      mesh.position.set(x, y, z);
      if (!interactive) mesh.raycast = () => {};
      group.add(mesh);
      layerNodes.push(mesh.position.clone());
      nodeMeshes.push(mesh);
    }
    nodePositions.push(layerNodes);
  });

  // Cross-layer attention filaments connecting Q -> K -> V
  const linePts = [];
  for (let l = 0; l < 2; l += 1) {
    for (const a of nodePositions[l]) {
      for (const b of nodePositions[l + 1]) {
        linePts.push(a, b);
      }
    }
  }
  const lineGeo = new THREE.BufferGeometry().setFromPoints(linePts);
  const lineMat = new THREE.LineBasicMaterial({
    color: primaryHex,
    transparent: true,
    opacity: 0.56,
    depthWrite: false,
  });
  const latticeLines = new THREE.LineSegments(lineGeo, lineMat);
  if (!interactive) latticeLines.raycast = () => {};
  group.add(latticeLines);

  // Dual orbiting multi-head attention rings
  const ringAMat = new THREE.MeshBasicMaterial({
    color: secondaryHex,
    transparent: true,
    opacity: 0.68,
  });
  const ringA = new THREE.Mesh(new THREE.TorusGeometry(0.64, 0.014, 10, 52), ringAMat);
  ringA.rotation.set(0.68, 0.35, 0);
  if (!interactive) ringA.raycast = () => {};
  group.add(ringA);

  const ringBMat = new THREE.MeshBasicMaterial({
    color: primaryHex,
    transparent: true,
    opacity: 0.58,
  });
  const ringB = new THREE.Mesh(new THREE.TorusGeometry(0.74, 0.011, 10, 52), ringBMat);
  ringB.rotation.set(-0.62, -0.45, 0.2);
  if (!interactive) ringB.raycast = () => {};
  group.add(ringB);

  return {
    group,
    ringA,
    ringB,
    latticeLines,
    lineMat,
    ringAMat,
    ringBMat,
    nodeMeshes,
    animate(elapsed, boost = 1.0) {
      ringA.rotation.z = elapsed * 0.48 * boost;
      ringB.rotation.z = -elapsed * 0.36 * boost;
      group.rotation.y = elapsed * 0.32 * boost;
    },
  };
}

/**
 * Builds an interactive 3D System Architecture Blueprint stage from any topic's
 * `architecture: { title, nodes, edges }` descriptor.
 */
export function buildArchitectureDiagram3D(archSpec) {
  const group = new THREE.Group();
  const nodeMap = new Map();
  const packets = [];

  if (!archSpec || !Array.isArray(archSpec.nodes)) {
    return {
      group,
      setActiveNode() {},
      update() {},
      dispose() {
        disposeObject3D(group);
      },
    };
  }

  // Subtle architectural drafting floor grid
  const floorGrid = new THREE.GridHelper(7.5, 14, 0x334155, 0x1e293b);
  floorGrid.position.y = -1.35;
  floorGrid.material.transparent = true;
  floorGrid.material.opacity = 0.28;
  group.add(floorGrid);

  for (const n of archSpec.nodes) {
    const nodeGroup = new THREE.Group();
    nodeGroup.position.set(n.pos[0], n.pos[1], n.pos[2]);

    const color = new THREE.Color(n.accent || '#38bdf8');
    const bodyGeo = new THREE.BoxGeometry(0.76, 0.52, 0.54);
    const bodyMat = new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 0.25,
      roughness: 0.32,
      metalness: 0.25,
      transparent: true,
      opacity: 0.88,
    });
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    nodeGroup.add(body);

    const wire = new THREE.LineSegments(
      new THREE.EdgesGeometry(bodyGeo),
      new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.85 })
    );
    nodeGroup.add(wire);

    const haloMat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
    });
    const halo = new THREE.Mesh(new THREE.RingGeometry(0.48, 0.56, 32), haloMat);
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = -0.34;
    nodeGroup.add(halo);

    const label = createSubBloomLabelSprite(n.label, {
      subtext: n.role,
      accent: n.accent || '#38bdf8',
      scale: 0.92,
      maxWidth: 340,
    });
    label.position.set(0, 0.62, 0);
    nodeGroup.add(label);

    group.add(nodeGroup);
    nodeMap.set(n.id, { nodeGroup, body, bodyMat, halo, haloMat, baseY: n.pos[1], accent: color });
  }

  for (const rawEdge of archSpec.edges || []) {
    const fromId = Array.isArray(rawEdge) ? rawEdge[0] : rawEdge?.from;
    const toId = Array.isArray(rawEdge) ? rawEdge[1] : rawEdge?.to;
    const a = nodeMap.get(fromId);
    const b = nodeMap.get(toId);
    if (!a || !b) continue;

    const p0 = a.nodeGroup.position.clone();
    const p1 = b.nodeGroup.position.clone();
    const mid = p0.clone().add(p1).multiplyScalar(0.5);
    mid.y += 0.36;

    const curve = new THREE.QuadraticBezierCurve3(p0, mid, p1);
    const tubeGeo = new THREE.BufferGeometry().setFromPoints(curve.getPoints(28));
    const tubeMat = new THREE.LineBasicMaterial({
      color: 0x60a5fa,
      transparent: true,
      opacity: 0.65,
    });
    group.add(new THREE.Line(tubeGeo, tubeMat));

    const packetMat = new THREE.MeshBasicMaterial({ color: 0xfde68a });
    const packet = new THREE.Mesh(new THREE.SphereGeometry(0.068, 12, 12), packetMat);
    group.add(packet);
    packets.push({ mesh: packet, curve, offset: Math.random(), fromId, toId });
  }

  let activeId = null;

  return {
    group,
    setActiveNode(nodeId) {
      activeId = nodeId;
      for (const [id, entry] of nodeMap.entries()) {
        const isAct = id === activeId;
        entry.bodyMat.emissiveIntensity = isAct ? 0.92 : 0.22;
        entry.haloMat.opacity = isAct ? 0.85 : 0.22;
        entry.nodeGroup.scale.setScalar(isAct ? 1.14 : 0.96);
      }
    },
    update(elapsed, reducedMotion = false) {
      const speed = reducedMotion ? 0.14 : 0.45;
      for (const [id, entry] of nodeMap.entries()) {
        const isAct = id === activeId;
        const bob = reducedMotion ? 0 : Math.sin(elapsed * 2.1 + entry.baseY * 3) * (isAct ? 0.08 : 0.03);
        entry.nodeGroup.position.y = entry.baseY + bob;
        if (isAct && !reducedMotion) {
          entry.halo.rotation.z = elapsed * 1.4;
        }
      }
      for (const pkt of packets) {
        const t = (elapsed * speed + pkt.offset) % 1;
        pkt.curve.getPoint(t, pkt.mesh.position);
        const boost = pkt.fromId === activeId || pkt.toId === activeId ? 1.35 : 0.78;
        pkt.mesh.scale.setScalar(boost);
      }
    },
    dispose() {
      disposeObject3D(group);
    },
  };
}
