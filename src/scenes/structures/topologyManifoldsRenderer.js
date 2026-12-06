/**
 * P8.6 Wave 1 3D Renderer: Topological Complexes, Parametric Manifolds & (p, q) Torus Knots
 * All 3D text sprites are calibrated strictly below the 0.85 UnrealBloomPass threshold.
 */

import * as THREE from 'three';
import { TOPOLOGY_MANIFOLDS_PLUGIN_ID } from '../../math/structures/topologyManifoldsPlugin.js';

function createSubBloomLabel(text, { color = '#dce6f2', scale = 0.17, track }) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 80;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 320, 80);
    ctx.font = '800 32px ui-monospace, SFMono-Regular, Menlo, Consolas, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 8;
    ctx.strokeStyle = 'rgba(4, 8, 18, 0.94)';
    ctx.strokeText(String(text).slice(0, 22), 160, 40, 300);
    ctx.fillStyle = color;
    ctx.fillText(String(text).slice(0, 22), 160, 40, 300);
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
  sp.scale.set(scale * 3.6, scale, 1);
  sp.raycast = () => {};
  return sp;
}

const KNOT_COLORS = [0xec4899, 0x38bdf8, 0x34d399, 0xf59e0b, 0xc084fc];

export const topologyManifoldsRenderer = {
  structureId: TOPOLOGY_MANIFOLDS_PLUGIN_ID,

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

    if (!d) return { group, hitTargets, updateVisuals() {}, dispose() {} };

    const animBeads = [];
    const vertexRefs = [];

    // ------------------------------------------------------------------------
    // 1. Simplicial / Vietoris–Rips / Čech Filtration Complex
    // ------------------------------------------------------------------------
    if (d.mode === 'simplicial') {
      const pts = d.points.map((p) => new THREE.Vector3(...p));

      // Translucent ε/2 Čech balls
      if (d.showBalls) {
        const ballGeo = track(new THREE.SphereGeometry(Math.max(0.08, d.epsilon * 0.5), 14, 10));
        const ballMat = track(
          new THREE.MeshStandardMaterial({
            color: 0x38bdf8,
            emissive: 0x0c4a6e,
            emissiveIntensity: 0.25,
            roughness: 0.25,
            transparent: true,
            opacity: 0.14,
            depthWrite: false,
            side: THREE.DoubleSide,
          })
        );
        for (const p of pts) {
          const b = new THREE.Mesh(ballGeo, ballMat);
          b.position.copy(p);
          b.raycast = () => {};
          group.add(b);
        }
      }

      // Filled translucent 2-simplex triangle facets
      if (d.triangles.length > 0) {
        const triPositions = [];
        for (const [a, b, c] of d.triangles) {
          if (!pts[a] || !pts[b] || !pts[c]) continue;
          triPositions.push(
            pts[a].x, pts[a].y, pts[a].z,
            pts[b].x, pts[b].y, pts[b].z,
            pts[c].x, pts[c].y, pts[c].z
          );
        }
        const triGeo = track(new THREE.BufferGeometry());
        triGeo.setAttribute('position', new THREE.Float32BufferAttribute(triPositions, 3));
        triGeo.computeVertexNormals();
        const triMesh = new THREE.Mesh(
          triGeo,
          track(
            new THREE.MeshStandardMaterial({
              color: 0xec4899,
              emissive: 0x831843,
              emissiveIntensity: 0.42,
              roughness: 0.32,
              transparent: true,
              opacity: 0.36,
              side: THREE.DoubleSide,
              depthWrite: false,
            })
          )
        );
        triMesh.userData = { isStructureBody: true };
        group.add(triMesh);
        if (interactive) hitTargets.push(triMesh);
      }

      // 1-simplex edges
      if (d.edges.length > 0) {
        const edgePts = [];
        for (const [u, v] of d.edges) {
          if (!pts[u] || !pts[v]) continue;
          edgePts.push(pts[u], pts[v]);
        }
        const edgeLines = new THREE.LineSegments(
          track(new THREE.BufferGeometry().setFromPoints(edgePts)),
          track(new THREE.LineBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.88 }))
        );
        edgeLines.raycast = () => {};
        group.add(edgeLines);
      }

      // 0-simplex vertices
      const vGeo = track(new THREE.SphereGeometry(0.088, 16, 12));
      pts.forEach((p, idx) => {
        const vMat = track(
          new THREE.MeshStandardMaterial({
            color: 0xf472b6,
            emissive: 0xec4899,
            emissiveIntensity: 0.48,
            roughness: 0.22,
          })
        );
        const vMesh = new THREE.Mesh(vGeo, vMat);
        vMesh.position.copy(p);
        vMesh.userData = { isStructureBody: true, vertexIndex: idx };
        group.add(vMesh);
        if (interactive) hitTargets.push(vMesh);
        vertexRefs.push({ mesh: vMesh, mat: vMat, index: idx });
      });

      // Live Betti readout floating crest below complex
      const [b0, b1, b2] = d.homology.betti;
      const bettiLbl = createSubBloomLabel(`β=(${b0}, ${b1}, ${b2}) · χ=${d.homology.euler}`, {
        color: '#f9a8d4',
        scale: 0.18,
        track,
      });
      if (bettiLbl) {
        bettiLbl.position.set(0, -1.78, 0);
        group.add(bettiLbl);
      }
    }

    // ------------------------------------------------------------------------
    // 2. Parametric 3D Manifold (Torus T², Möbius Strip, Klein Bottle)
    // ------------------------------------------------------------------------
    if (d.mode === 'manifold') {
      const positions = [];
      const colors = [];
      const indices = [];
      const tmpColor = new THREE.Color();

      for (const [x, y, z, uNorm, vNorm] of d.vertices) {
        positions.push(x, y, z);
        const hue = d.surfaceKind === 'klein'
          ? (0.78 + uNorm * 0.25 + vNorm * 0.15) % 1
          : d.surfaceKind === 'mobius'
            ? (0.52 + uNorm * 0.35) % 1
            : (0.86 + uNorm * 0.32) % 1;
        tmpColor.setHSL(hue, 0.78, 0.56);
        colors.push(tmpColor.r, tmpColor.g, tmpColor.b);
      }
      for (const [a, b, c, dd] of d.quads) {
        indices.push(a, b, c, a, c, dd);
      }

      const surfGeo = track(new THREE.BufferGeometry());
      surfGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      surfGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      surfGeo.setIndex(indices);
      surfGeo.computeVertexNormals();

      const surfMat = track(
        new THREE.MeshStandardMaterial({
          vertexColors: true,
          roughness: 0.3,
          metalness: 0.12,
          transparent: true,
          opacity: d.surfaceKind === 'klein' ? 0.76 : 0.86,
          side: THREE.DoubleSide,
        })
      );
      const surfMesh = new THREE.Mesh(surfGeo, surfMat);
      surfMesh.userData = { isStructureBody: true };
      group.add(surfMesh);
      if (interactive) hitTargets.push(surfMesh);

      const wire = new THREE.Mesh(
        surfGeo,
        track(
          new THREE.MeshBasicMaterial({
            color: 0xe2e8f0,
            wireframe: true,
            transparent: true,
            opacity: 0.14,
          })
        )
      );
      wire.raycast = () => {};
      group.add(wire);

      const tag = createSubBloomLabel(
        `${d.orientable ? 'Orientable' : 'Non-Orientable'} · χ=${d.euler}`,
        { color: d.orientable ? '#7dd3fc' : '#f9a8d4', scale: 0.175, track }
      );
      if (tag) {
        tag.position.set(0, -1.68, 0);
        group.add(tag);
      }
    }

    // ------------------------------------------------------------------------
    // 3. Trefoil & (p, q) Torus Knots
    // ------------------------------------------------------------------------
    if (d.mode === 'knot') {
      // Subtle translucent reference torus ghost
      const refTorus = new THREE.Mesh(
        track(new THREE.TorusGeometry(d.R, d.r, 16, 48)),
        track(
          new THREE.MeshBasicMaterial({
            color: 0x38bdf8,
            wireframe: true,
            transparent: true,
            opacity: 0.12,
          })
        )
      );
      refTorus.rotation.x = Math.PI / 2;
      refTorus.raycast = () => {};
      group.add(refTorus);

      const beadGeo = track(new THREE.SphereGeometry(0.095, 12, 10));
      d.curves.forEach((ptsArr, cIdx) => {
        const vecs = ptsArr.map((p) => new THREE.Vector3(...p));
        if (vecs.length > 2 && vecs[0].distanceToSquared(vecs[vecs.length - 1]) < 1e-6) {
          vecs.pop();
        }
        const curve = new THREE.CatmullRomCurve3(vecs, true);
        const colHex = KNOT_COLORS[cIdx % KNOT_COLORS.length];
        const tube = new THREE.Mesh(
          track(new THREE.TubeGeometry(curve, 112, 0.068, 10, true)),
          track(
            new THREE.MeshStandardMaterial({
              color: colHex,
              emissive: colHex,
              emissiveIntensity: 0.42,
              roughness: 0.22,
              metalness: 0.28,
            })
          )
        );
        tube.userData = { isStructureBody: true };
        group.add(tube);
        if (interactive) hitTargets.push(tube);

        const bead = new THREE.Mesh(
          beadGeo,
          track(new THREE.MeshBasicMaterial({ color: 0xfde68a }))
        );
        bead.raycast = () => {};
        group.add(bead);
        animBeads.push({ bead, curve, phase: cIdx * 0.37 });
      });

      const knotTag = createSubBloomLabel(`T(${d.p}, ${d.q}) · ${d.components} loop${d.components > 1 ? 's' : ''}`, {
        color: '#f9a8d4',
        scale: 0.175,
        track,
      });
      if (knotTag) {
        knotTag.position.set(0, -1.68, 0);
        group.add(knotTag);
      }
    }

    return {
      group,
      hitTargets,
      updateVisuals({ elapsedTime = 0, activeVertices = [], pulseEnergy = 0 } = {}) {
        const activeSet = new Set(activeVertices || []);
        for (const vr of vertexRefs) {
          const hot = activeSet.has(vr.index);
          vr.mesh.scale.setScalar(hot ? 1.45 : 1.0);
          vr.mat.emissiveIntensity = hot ? 1.25 : 0.48 + pulseEnergy * 0.35;
        }
        for (const b of animBeads) {
          const t = (((elapsedTime * 0.16 + b.phase) % 1) + 1) % 1;
          b.bead.position.copy(b.curve.getPoint(t));
        }
      },
      dispose() {
        for (const r of disposables) r.dispose();
      },
    };
  },
};
