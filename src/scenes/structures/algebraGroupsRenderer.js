/**
 * P8.6 Wave 1 3D Renderer: Algebraic Groups (3D Cayley Graphs & Floating Cayley Tables)
 * All 3D text sprites are calibrated strictly below the 0.85 UnrealBloomPass threshold.
 */

import * as THREE from 'three';
import { ALGEBRA_GROUPS_PLUGIN_ID } from '../../math/structures/algebraGroupsPlugin.js';

const COSET_PALETTE = [
  0xf59e0b, // amber (subgroup H itself)
  0x38bdf8, // sky
  0xec4899, // rose
  0x34d399, // emerald
  0xc084fc, // violet
  0xf97316, // orange
  0x22d3ee, // cyan
  0xa3e635, // lime
];

function createSubBloomLabel(text, { color = '#dce6f2', scale = 0.16, track, compact = false, texCache = null }) {
  if (typeof document === 'undefined') return null;
  const labelText = String(text).slice(0, 12);
  const cacheKey = texCache ? `${labelText}|${color}|${compact ? 1 : 0}` : null;
  let tex = cacheKey ? texCache.get(cacheKey) : null;
  if (!tex) {
    const w = compact ? 128 : 256;
    const h = compact ? 48 : 80;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, w, h);
      ctx.font = compact
        ? '800 24px ui-monospace, SFMono-Regular, Menlo, Consolas, sans-serif'
        : '800 36px ui-monospace, SFMono-Regular, Menlo, Consolas, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.lineWidth = compact ? 5 : 8;
      ctx.strokeStyle = 'rgba(4, 8, 18, 0.94)';
      ctx.strokeText(labelText, w / 2, h / 2, w - 16);
      ctx.fillStyle = color;
      ctx.fillText(labelText, w / 2, h / 2, w - 16);
    }
    tex = track(new THREE.CanvasTexture(canvas));
    tex.colorSpace = THREE.SRGBColorSpace;
    if (cacheKey) texCache.set(cacheKey, tex);
  }
  const mat = track(
    new THREE.SpriteMaterial({
      map: tex,
      color: new THREE.Color(0.8, 0.82, 0.84),
      transparent: true,
      depthWrite: false,
    })
  );
  const sp = new THREE.Sprite(mat);
  sp.scale.set(scale * (compact ? 2.6 : 3.0), scale, 1);
  sp.raycast = () => {};
  return sp;
}

export const algebraGroupsRenderer = {
  structureId: ALGEBRA_GROUPS_PLUGIN_ID,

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

    if (!d || !Array.isArray(d.elements)) {
      return { group, hitTargets, updateVisuals() {}, dispose() {} };
    }

    const viewMode = d.viewMode || 'cayley-graph';
    const showGraph = viewMode === 'cayley-graph' || viewMode === 'hybrid';
    const showTable = viewMode === 'cayley-table' || viewMode === 'hybrid';
    const nodeRefs = [];
    const tableCubes = [];

    // ------------------------------------------------------------------------
    // 1. 3D Cayley Graph
    // ------------------------------------------------------------------------
    if (showGraph) {
      const graphGroup = new THREE.Group();
      if (viewMode === 'hybrid') {
        graphGroup.position.set(0, 0.72, 0);
        graphGroup.scale.setScalar(0.68);
      }
      group.add(graphGroup);

      const posVecs = d.elements.map((el) => new THREE.Vector3(...el.pos));
      const coneGeo = track(new THREE.ConeGeometry(0.048, 0.14, 8));
      const n = d.elements.length;

      // Generator-colored curved Cayley edges
      for (const e of d.cayleyEdges) {
        const pA = posVecs[e.from];
        const pB = posVecs[e.to];
        if (!pA || !pB) continue;

        const edgeColor = new THREE.Color(e.color || '#38bdf8');
        const mid = new THREE.Vector3().addVectors(pA, pB).multiplyScalar(0.5);
        const offsetAmt = e.directed ? 0.14 + e.genIdx * 0.08 : 0.04;
        const dir = new THREE.Vector3().subVectors(pB, pA);
        if (dir.lengthSq() > 1e-4) {
          dir.normalize();
          const perp = new THREE.Vector3(-dir.y, dir.x, 0.35).normalize();
          mid.addScaledVector(perp, offsetAmt);
        }
        const curve = new THREE.QuadraticBezierCurve3(pA, mid, pB);

        if (n <= 12) {
          const tube = new THREE.Mesh(
            track(new THREE.TubeGeometry(curve, 14, 0.022, 8, false)),
            track(
              new THREE.MeshStandardMaterial({
                color: edgeColor,
                emissive: edgeColor,
                emissiveIntensity: 0.38,
                roughness: 0.25,
              })
            )
          );
          tube.raycast = () => {};
          graphGroup.add(tube);
        } else {
          const line = new THREE.Line(
            track(new THREE.BufferGeometry().setFromPoints(curve.getPoints(10))),
            track(new THREE.LineBasicMaterial({ color: edgeColor, transparent: true, opacity: 0.78 }))
          );
          line.raycast = () => {};
          graphGroup.add(line);
        }

        if (e.directed) {
          const pt = curve.getPoint(0.72);
          const tan = curve.getTangent(0.72).normalize();
          const arrow = new THREE.Mesh(
            coneGeo,
            track(
              new THREE.MeshStandardMaterial({
                color: edgeColor,
                emissive: edgeColor,
                emissiveIntensity: 0.42,
              })
            )
          );
          arrow.position.copy(pt);
          arrow.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tan);
          arrow.raycast = () => {};
          graphGroup.add(arrow);
        }
      }

      // Group elements as spheres colored by coset, with golden ring halo on subgroup H
      const sphereGeo = track(new THREE.SphereGeometry(1, 18, 16));
      const haloGeo = track(new THREE.TorusGeometry(0.18, 0.018, 8, 24));
      const showLabels = n <= 16;

      d.elements.forEach((el, idx) => {
        const cosetHex = COSET_PALETTE[el.cosetIndex % COSET_PALETTE.length];
        const isId = idx === 0;
        const baseR = n > 16 ? 0.092 : isId ? 0.145 : 0.118;
        const mat = track(
          new THREE.MeshStandardMaterial({
            color: cosetHex,
            emissive: cosetHex,
            emissiveIntensity: el.inSubgroup ? 0.56 : 0.3,
            roughness: 0.22,
            metalness: 0.25,
          })
        );
        const mesh = new THREE.Mesh(sphereGeo, mat);
        mesh.scale.setScalar(baseR);
        mesh.position.copy(posVecs[idx]);
        mesh.userData = { isStructureBody: true, elementIndex: idx };
        graphGroup.add(mesh);
        if (interactive) hitTargets.push(mesh);
        nodeRefs.push({ mesh, mat, baseR, index: idx, inSubgroup: el.inSubgroup });

        if (el.inSubgroup) {
          const halo = new THREE.Mesh(
            haloGeo,
            track(
              new THREE.MeshBasicMaterial({
                color: isId ? 0xfde68a : 0xf59e0b,
                transparent: true,
                opacity: 0.72,
              })
            )
          );
          halo.position.copy(posVecs[idx]);
          halo.rotation.x = Math.PI / 2.2;
          halo.raycast = () => {};
          graphGroup.add(halo);
        }

        if (showLabels) {
          const sp = createSubBloomLabel(el.label, {
            color: isId ? '#fde68a' : '#dce6f2',
            scale: n > 10 ? 0.135 : 0.165,
            track,
          });
          if (sp) {
            sp.position.copy(posVecs[idx]).add(new THREE.Vector3(0, baseR + 0.14, 0));
            graphGroup.add(sp);
          }
        }
      });
    }

    // ------------------------------------------------------------------------
    // 2. 3D Cayley Multiplication Table (Floating Text & Color Cubes)
    // ------------------------------------------------------------------------
    if (showTable) {
      const tableGroup = new THREE.Group();
      if (viewMode === 'hybrid') {
        tableGroup.position.set(0, -1.08, 0);
        tableGroup.rotation.x = -0.78;
        tableGroup.scale.setScalar(0.58);
      } else {
        tableGroup.rotation.x = -0.35;
      }
      group.add(tableGroup);

      const maxDim = Math.min(d.elements.length, 12);
      const spacing = Math.min(0.42, 3.1 / Math.max(1, maxDim));
      const half = ((maxDim - 1) * spacing) / 2;
      const cubeGeo = track(new THREE.BoxGeometry(spacing * 0.78, spacing * 0.78, spacing * 0.52));
      const showCellText = maxDim <= 8;
      const texCache = new Map();

      for (let r = 0; r < maxDim; r += 1) {
        for (let c = 0; c < maxDim; c += 1) {
          const prodIdx = d.table[r][c];
          const prodEl = d.elements[prodIdx];
          const hue = (prodIdx / Math.max(1, d.elements.length)) * 0.85;
          const color = new THREE.Color().setHSL(hue, 0.76, 0.54);
          const heightFactor = 0.65 + ((prodEl?.order || 1) / Math.max(1, d.stats?.exponent || 4)) * 0.75;

          const mat = track(
            new THREE.MeshStandardMaterial({
              color,
              emissive: color,
              emissiveIntensity: prodIdx === 0 ? 0.62 : 0.28,
              roughness: 0.24,
              metalness: 0.2,
            })
          );
          const cell = new THREE.Mesh(cubeGeo, mat);
          const cx = c * spacing - half;
          const cy = half - r * spacing;
          cell.position.set(cx, cy, (heightFactor - 1) * 0.14);
          cell.scale.set(1, 1, heightFactor);
          cell.userData = { isStructureBody: true, rowIndex: r, colIndex: c, prodIdx };
          tableGroup.add(cell);
          if (interactive) hitTargets.push(cell);
          tableCubes.push({ mesh: cell, mat, rowIndex: r, colIndex: c, baseZ: cell.position.z, prodIdx });

          if (showCellText && prodEl) {
            const lbl = createSubBloomLabel(prodEl.label, {
              color: prodIdx === 0 ? '#fde68a' : '#dce6f2',
              scale: spacing * 0.34,
              track,
              compact: true,
              texCache,
            });
            if (lbl) {
              lbl.position.set(cx, cy, cell.position.z + spacing * 0.34 * heightFactor + 0.06);
              tableGroup.add(lbl);
            }
          }
        }

        // Row and Column Headers
        const hdrR = createSubBloomLabel(d.elements[r].label, { color: '#7dd3fc', scale: spacing * 0.38, track, compact: true, texCache });
        if (hdrR) {
          hdrR.position.set(-half - spacing * 0.85, half - r * spacing, 0.08);
          tableGroup.add(hdrR);
        }
        const hdrC = createSubBloomLabel(d.elements[r].label, { color: '#fbbf24', scale: spacing * 0.38, track, compact: true, texCache });
        if (hdrC) {
          hdrC.position.set(r * spacing - half, half + spacing * 0.82, 0.08);
          tableGroup.add(hdrC);
        }
      }
    }

    return {
      group,
      hitTargets,
      updateVisuals({ elapsedTime = 0, activeRow = -1, activeVertices = [], pulseEnergy = 0 } = {}) {
        const activeSet = new Set(activeVertices || []);
        for (const nr of nodeRefs) {
          const isHot = nr.index === activeRow || activeSet.has(nr.index);
          const s = nr.baseR * (isHot ? 1.38 : 1.0 + Math.sin(elapsedTime * 2 + nr.index) * 0.03);
          nr.mesh.scale.setScalar(s);
          nr.mat.emissiveIntensity = isHot ? 1.15 : (nr.inSubgroup ? 0.56 : 0.3) + pulseEnergy * 0.3;
        }
        for (const tc of tableCubes) {
          const isStep = tc.rowIndex === activeRow;
          const isHot = isStep && activeSet.has(tc.prodIdx);
          tc.mesh.position.z = tc.baseZ + (isHot ? 0.16 : isStep ? 0.06 : 0);
          tc.mat.emissiveIntensity = isHot ? 1.15 : isStep ? 0.62 : (tc.prodIdx === 0 ? 0.55 : 0.26) + pulseEnergy * 0.25;
        }
      },
      dispose() {
        for (const r of disposables) r.dispose();
      },
    };
  },
};
