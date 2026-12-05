/**
 * P8.4 3D Renderer: Directed, Weighted & Parallel-Edge Multigraphs
 * Highlights Dijkstra Shortest Path, Kruskal MST, PageRank sizing & curved parallel bridges.
 */

import * as THREE from 'three';
import { GRAPHS_NETWORKS_PLUGIN_ID } from '../../math/structures/graphsNetworksPlugin.js';

function createTextSprite(text, { color = '#dbe7f5', scale = 0.18, track }) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 80;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 256, 80);
    ctx.font = '800 36px ui-monospace, SFMono-Regular, Menlo, Consolas, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 8;
    ctx.strokeStyle = 'rgba(4, 8, 18, 0.94)';
    ctx.strokeText(String(text).slice(0, 14), 128, 40, 236);
    ctx.fillStyle = color;
    ctx.fillText(String(text).slice(0, 14), 128, 40, 236);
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
  sp.scale.set(scale * 3.1, scale, 1);
  sp.raycast = () => {};
  return sp;
}

export const graphsNetworksRenderer = {
  structureId: GRAPHS_NETWORKS_PLUGIN_ID,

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

    const posVecs = d.nodes.map((n) => new THREE.Vector3(...n.pos));
    const maxPR = Math.max(0.01, ...d.nodes.map((n) => n.pagerank || 0));
    const arrowGeo = track(new THREE.ConeGeometry(0.048, 0.14, 8));

    // Render Edges (curved parallel multi-edges + highlighted MST/Dijkstra tubes + directed arrowheads)
    for (const e of d.edges) {
      const pA = posVecs[e.from];
      const pB = posVecs[e.to];
      if (!pA || !pB) continue;

      const isPathHi = d.highlightMode === 'shortest-path' && e.inPath;
      const isMstHi = d.highlightMode === 'mst' && e.inMST;
      const isHighlighted = isPathHi || isMstHi;

      const mid = new THREE.Vector3().addVectors(pA, pB).multiplyScalar(0.5);
      const offsetAmt = (e.parallelOffset || 0) * 0.34 + (d.directed ? 0.12 : 0);
      if (Math.abs(offsetAmt) > 0.001) {
        const dir = new THREE.Vector3().subVectors(pB, pA).normalize();
        const perp = new THREE.Vector3(-dir.y, dir.x, 0.35).normalize();
        mid.addScaledVector(perp, offsetAmt);
      }
      const curve = new THREE.QuadraticBezierCurve3(pA, mid, pB);

      if (isHighlighted || d.multigraph) {
        const edgeColor = isPathHi ? 0xfbbf24 : isMstHi ? 0x34d399 : 0x38bdf8;
        const tube = new THREE.Mesh(
          track(new THREE.TubeGeometry(curve, 16, isHighlighted ? 0.032 : 0.02, 8, false)),
          track(
            new THREE.MeshStandardMaterial({
              color: edgeColor,
              emissive: edgeColor,
              emissiveIntensity: isHighlighted ? 0.55 : 0.28,
              roughness: 0.25,
            })
          )
        );
        tube.raycast = () => {};
        group.add(tube);
      } else {
        const pts = curve.getPoints(12);
        const dimOpacity = d.highlightMode === 'mst' || d.highlightMode === 'shortest-path' ? 0.24 : 0.62;
        const line = new THREE.Line(
          track(new THREE.BufferGeometry().setFromPoints(pts)),
          track(new THREE.LineBasicMaterial({ color: 0x94a3b8, transparent: true, opacity: dimOpacity }))
        );
        line.raycast = () => {};
        group.add(line);
      }

      // Directed arrowhead at t = 0.72
      if (d.directed) {
        const pt = curve.getPoint(0.72);
        const tan = curve.getTangent(0.72).normalize();
        const cone = new THREE.Mesh(
          arrowGeo,
          track(new THREE.MeshStandardMaterial({ color: 0xc084fc, emissive: 0x9333ea, emissiveIntensity: 0.4 }))
        );
        cone.position.copy(pt);
        cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tan);
        cone.raycast = () => {};
        group.add(cone);
      }

      // Weight label for weighted networks (keep uncluttered for <= 24 edges)
      if (d.edges.length <= 20 && e.weight && e.weight !== 1) {
        const wSp = createTextSprite(String(e.weight), {
          color: isHighlighted ? '#fcd34d' : '#94a3b8',
          scale: 0.13,
          track,
        });
        if (wSp) {
          wSp.position.copy(curve.getPoint(0.5)).add(new THREE.Vector3(0, 0.08, 0));
          group.add(wSp);
        }
      }
    }

    // Render Vertices + floating labels
    const sphereGeo = track(new THREE.SphereGeometry(1, 18, 16));
    const nodeRefs = [];
    const showLabels = d.nodes.length <= 16;

    for (let i = 0; i < d.nodes.length; i += 1) {
      const n = d.nodes[i];
      const prFrac = n.pagerank / maxPR;
      const isSource = d.highlightMode === 'shortest-path' && i === d.sourceNode;
      const isTarget = d.highlightMode === 'shortest-path' && i === d.targetNode;
      const isOnPath = d.highlightMode === 'shortest-path' && n.onPath;

      const colorHex = isSource
        ? 0x34d399
        : isTarget
          ? 0xf43f5e
          : isOnPath
            ? 0xfbbf24
            : d.highlightMode === 'pagerank'
              ? new THREE.Color().setHSL(0.76 - prFrac * 0.45, 0.85, 0.54).getHex()
              : 0xc084fc;

      const mat = track(
        new THREE.MeshStandardMaterial({
          color: colorHex,
          emissive: colorHex,
          emissiveIntensity: isSource || isTarget || isOnPath ? 0.55 : 0.3,
          roughness: 0.25,
          metalness: 0.2,
        })
      );
      const baseR =
        (d.nodes.length > 24 ? 0.068 : 0.11) *
        (d.highlightMode === 'pagerank' ? 0.7 + prFrac * 1.15 : isSource || isTarget ? 1.35 : 1.0);
      const mesh = new THREE.Mesh(sphereGeo, mat);
      mesh.scale.setScalar(baseR);
      mesh.position.copy(posVecs[i]);
      mesh.userData = { isStructureBody: true, vertexIndex: i };
      group.add(mesh);
      if (interactive) hitTargets.push(mesh);
      nodeRefs.push({ mesh, mat, baseR, index: i });

      if (showLabels) {
        const sp = createTextSprite(n.label, {
          color: isSource ? '#6ee7b7' : isTarget ? '#fda4af' : '#dbe7f5',
          scale: 0.165,
          track,
        });
        if (sp) {
          sp.position.set(n.pos[0], n.pos[1] + baseR + 0.14, n.pos[2]);
          group.add(sp);
        }
      }
    }

    return {
      group,
      hitTargets,
      updateVisuals({ activeStep = -1 } = {}) {
        const total = Math.max(1, Math.min(14, nodeRefs.length));
        for (const ref of nodeRefs) {
          const lit = activeStep >= 0 && ref.index === activeStep % total;
          ref.mat.emissiveIntensity = lit ? 0.92 : 0.34;
          ref.mesh.scale.setScalar(ref.baseR * (lit ? 1.38 : 1.0));
        }
      },
      dispose() {
        for (const r of disposables) r.dispose();
      },
    };
  },
};
