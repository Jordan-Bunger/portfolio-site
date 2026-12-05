/**
 * P8.4 3D Renderer: Rooted/Unrooted Trees, Live Prefix Tries & Multi-Tree Forests
 */

import * as THREE from 'three';
import { TREES_FORESTS_PLUGIN_ID } from '../../math/structures/treesForestsPlugin.js';

function createFloatingLabel(text, { color = '#e2e8f0', scale = 0.2, track }) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 84;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 256, 84);
    ctx.font = '800 38px ui-monospace, SFMono-Regular, Menlo, Consolas, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 8;
    ctx.strokeStyle = 'rgba(4, 8, 18, 0.94)';
    ctx.strokeText(String(text).slice(0, 12), 128, 42, 236);
    ctx.fillStyle = color;
    ctx.fillText(String(text).slice(0, 12), 128, 42, 236);
  }
  const tex = track(new THREE.CanvasTexture(canvas));
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = track(
    new THREE.SpriteMaterial({
      map: tex,
      color: new THREE.Color(0.8, 0.82, 0.84),
      transparent: true,
      depthWrite: false,
    })
  );
  const sp = new THREE.Sprite(mat);
  sp.scale.set(scale * 3.0, scale, 1);
  sp.raycast = () => {};
  return sp;
}

export const treesForestsRenderer = {
  structureId: TREES_FORESTS_PLUGIN_ID,

  buildModel(instance, { scale = 1.0, interactive = true } = {}) {
    const group = new THREE.Group();
    group.scale.setScalar(scale);
    const d = instance?.data;
    const disposables = [];
    const hitTargets = [];
    const track = (r) => {
      if (r && typeof r.dispose === 'function') disposables.push(r);
      return r;
    };
    if (!d || !Array.isArray(d.nodes)) return { group, hitTargets, updateVisuals() {}, dispose() {} };

    const posById = new Map(d.nodes.map((n) => [n.id, new THREE.Vector3(...n.pos)]));
    const maxD = Math.max(1, d.stats.height);

    // Branches (smooth curved quadratic arcs from parent to child)
    const edgeVerts = [];
    const edgeColors = [];
    const c1 = new THREE.Color();
    const c2 = new THREE.Color();
    for (const e of d.edges) {
      const p1 = posById.get(e.from);
      const p2 = posById.get(e.to);
      if (!p1 || !p2) continue;
      const mid = new THREE.Vector3().addVectors(p1, p2).multiplyScalar(0.5);
      mid.y += 0.08;
      const curve = new THREE.QuadraticBezierCurve3(p1, mid, p2);
      const pts = curve.getPoints(8);
      c1.setHSL(0.76 - (p1.y + 1.4) * 0.1, 0.78, 0.56);
      c2.setHSL(0.45 + (p2.y + 1.4) * 0.08, 0.78, 0.56);
      for (let i = 0; i < pts.length - 1; i += 1) {
        edgeVerts.push(pts[i].x, pts[i].y, pts[i].z, pts[i + 1].x, pts[i + 1].y, pts[i + 1].z);
        const t = i / Math.max(1, pts.length - 1);
        edgeColors.push(
          c1.r * (1 - t) + c2.r * t,
          c1.g * (1 - t) + c2.g * t,
          c1.b * (1 - t) + c2.b * t,
          c1.r * (1 - t) + c2.r * t,
          c1.g * (1 - t) + c2.g * t,
          c1.b * (1 - t) + c2.b * t
        );
      }
    }
    if (edgeVerts.length > 0) {
      const geo = track(new THREE.BufferGeometry());
      geo.setAttribute('position', new THREE.Float32BufferAttribute(edgeVerts, 3));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(edgeColors, 3));
      const lines = new THREE.LineSegments(
        geo,
        track(new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.78 }))
      );
      lines.raycast = () => {};
      group.add(lines);
    }

    // Nodes + crisp floating 3D labels
    const nodeGeo = track(new THREE.OctahedronGeometry(1, 1));
    const nodeRefs = [];
    const showLabels = d.nodes.length <= 42;
    const baseR = d.nodes.length > 45 ? 0.068 : d.nodes.length > 22 ? 0.092 : 0.125;

    for (const n of d.nodes) {
      const hue = n.isRoot ? 0.11 : n.isWord ? 0.42 : (0.78 - (n.depth / maxD) * 0.34 + n.component * 0.12) % 1;
      const color = new THREE.Color().setHSL(hue, 0.8, n.isRoot ? 0.56 : 0.5);
      const mat = track(
        new THREE.MeshStandardMaterial({
          color,
          emissive: color,
          emissiveIntensity: n.isRoot ? 0.45 : 0.28,
          roughness: 0.25,
          metalness: 0.2,
        })
      );
      const mesh = new THREE.Mesh(nodeGeo, mat);
      const r = baseR * (n.isRoot ? 1.38 : n.isWord ? 1.2 : 1.0);
      mesh.scale.setScalar(r);
      mesh.position.set(n.pos[0], n.pos[1], n.pos[2]);
      mesh.userData = { isStructureBody: true, nodeId: n.id };
      group.add(mesh);
      if (interactive) hitTargets.push(mesh);
      nodeRefs.push({ mesh, mat, baseR: r, orderIndex: n.orderIndex });

      if (showLabels) {
        const sp = createFloatingLabel(n.label, {
          color: n.isRoot ? '#fcd34d' : n.isWord ? '#6ee7b7' : '#dbe7f5',
          scale: d.nodes.length > 24 ? 0.14 : 0.175,
          track,
        });
        if (sp) {
          sp.position.set(n.pos[0], n.pos[1] + r + 0.12, n.pos[2]);
          group.add(sp);
        }
      }
    }

    return {
      group,
      hitTargets,
      updateVisuals({ activeStep = -1, elapsedTime = 0, reducedMotion = false } = {}) {
        const total = Math.max(1, Math.min(24, nodeRefs.length));
        for (const ref of nodeRefs) {
          const lit = activeStep >= 0 && ref.orderIndex === activeStep % total;
          ref.mat.emissiveIntensity = lit ? 0.92 : 0.28;
          const bump = lit ? 1.42 : reducedMotion ? 1.0 : 1.0 + Math.sin(elapsedTime * 1.8 + ref.orderIndex) * 0.04;
          ref.mesh.scale.setScalar(ref.baseR * bump);
        }
      },
      dispose() {
        for (const r of disposables) r.dispose();
      },
    };
  },
};
