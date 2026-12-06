/**
 * P8.6 Wave 2 3D Renderer: Matroids, Young Tableaux, MOLS Latin Squares & Steiner BIBD Designs
 * All 3D text sprites are calibrated strictly below the 0.85 UnrealBloomPass threshold.
 */

import * as THREE from 'three';
import { COMBINATORICS_MATROIDS_PLUGIN_ID } from '../../math/structures/combinatoricsMatroidsPlugin.js';

function createSubBloomLabel(text, { color = '#dce6f2', scale = 0.145, track }) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 76;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 256, 76);
    ctx.font = '800 32px ui-monospace, SFMono-Regular, Menlo, Consolas, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 8;
    ctx.strokeStyle = 'rgba(4, 8, 18, 0.94)';
    ctx.strokeText(String(text).slice(0, 14), 128, 38, 236);
    ctx.fillStyle = color;
    ctx.fillText(String(text).slice(0, 14), 128, 38, 236);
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

const SYMBOL_PALETTE = [0xf43f5e, 0x38bdf8, 0x34d399, 0xfbbf24, 0xa855f7, 0xf97316, 0x22d3ee];
const BLOCK_PALETTE = [
  0xf43f5e, 0x38bdf8, 0x34d399, 0xfbbf24, 0xa855f7, 0xf97316,
  0xec4899, 0x14b8a6, 0x60a5fa, 0xeab308, 0xc084fc, 0xfb7185,
];

export const combinatoricsMatroidsRenderer = {
  structureId: COMBINATORICS_MATROIDS_PLUGIN_ID,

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

    const pulseNodes = [];
    const spinItems = [];
    const stepHighlightGroups = []; // { row, mat, baseOpacity, baseEmissive }

    // ------------------------------------------------------------------------
    // 1. 3D Matroid Base Polytope / Hypersimplex Δ(r,n)
    // ------------------------------------------------------------------------
    if (d.mode === 'matroid') {
      const pts = d.polytopePositions.map((p) => new THREE.Vector3(...p));
      const greedyIdx = d.greedyBasis?.basisIndex ?? 0;

      // Exchange edges (basis-exchange 1-skeleton)
      const regularPts = [];
      const greedyEdgePts = [];
      for (const [u, v] of d.exchangeEdges) {
        if (!pts[u] || !pts[v]) continue;
        if (u === greedyIdx || v === greedyIdx) {
          greedyEdgePts.push(pts[u], pts[v]);
        } else {
          regularPts.push(pts[u], pts[v]);
        }
      }

      if (regularPts.length > 0) {
        const edgeGeo = track(new THREE.BufferGeometry().setFromPoints(regularPts));
        const edgeMat = track(
          new THREE.LineBasicMaterial({
            color: d.dual ? 0x38bdf8 : 0xf43f5e,
            transparent: true,
            opacity: d.baseCount > 20 ? 0.28 : 0.56,
          })
        );
        const lines = new THREE.LineSegments(edgeGeo, edgeMat);
        lines.raycast = () => {};
        group.add(lines);
      }

      // Highlighted exchange tubes emanating from the Greedy Min-Weight Basis
      if (greedyEdgePts.length > 0) {
        const greedyLineGeo = track(new THREE.BufferGeometry().setFromPoints(greedyEdgePts));
        const greedyLineMat = track(
          new THREE.LineBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.92 })
        );
        const gLines = new THREE.LineSegments(greedyLineGeo, greedyLineMat);
        gLines.raycast = () => {};
        group.add(gLines);
      }

      // Polytope translucent facets for small clean polytopes like Δ(2,4) Octahedron or simplices
      if (d.baseCount <= 8 && d.exchangeEdges.length >= 6) {
        const adj = Array.from({ length: d.baseCount }, () => new Set());
        for (const [u, v] of d.exchangeEdges) {
          adj[u].add(v);
          adj[v].add(u);
        }
        const triVerts = [];
        for (let a = 0; a < d.baseCount; a += 1) {
          for (let b = a + 1; b < d.baseCount; b += 1) {
            if (!adj[a].has(b)) continue;
            for (let c = b + 1; c < d.baseCount; c += 1) {
              if (adj[a].has(c) && adj[b].has(c)) {
                triVerts.push(
                  pts[a].x, pts[a].y, pts[a].z,
                  pts[b].x, pts[b].y, pts[b].z,
                  pts[c].x, pts[c].y, pts[c].z
                );
              }
            }
          }
        }
        if (triVerts.length > 0) {
          const hullGeo = track(new THREE.BufferGeometry());
          hullGeo.setAttribute('position', new THREE.Float32BufferAttribute(triVerts, 3));
          hullGeo.computeVertexNormals();
          const hullMat = track(
            new THREE.MeshStandardMaterial({
              color: 0xf43f5e,
              emissive: 0x9f1239,
              emissiveIntensity: 0.25,
              transparent: true,
              opacity: 0.16,
              side: THREE.DoubleSide,
              depthWrite: false,
            })
          );
          const hull = new THREE.Mesh(hullGeo, hullMat);
          hull.raycast = () => {};
          group.add(hull);
        }
      }

      // Basis vertices
      const radius = d.baseCount > 20 ? 0.085 : d.baseCount > 10 ? 0.11 : 0.145;
      const vertGeo = track(new THREE.SphereGeometry(radius, 18, 14));
      const greedyGeo = track(new THREE.OctahedronGeometry(radius * 1.45, 0));
      const haloGeo = track(new THREE.TorusGeometry(radius * 2.15, 0.02, 10, 32));

      d.bases.forEach((basis, idx) => {
        const isGreedy = idx === greedyIdx;
        const colHex = isGreedy ? 0xfbbf24 : d.dual ? 0x38bdf8 : 0xf43f5e;
        const mat = track(
          new THREE.MeshStandardMaterial({
            color: colHex,
            emissive: colHex,
            emissiveIntensity: isGreedy ? 0.78 : 0.34,
            roughness: 0.22,
            metalness: 0.15,
          })
        );
        const mesh = new THREE.Mesh(isGreedy ? greedyGeo : vertGeo, mat);
        mesh.position.copy(pts[idx]);
        mesh.userData = { isStructureBody: true, basisIndex: idx };
        group.add(mesh);
        if (interactive) hitTargets.push(mesh);
        pulseNodes.push({
          mesh,
          mat,
          row: idx,
          isWitness: isGreedy,
          witnessKey: 'greedy-basis',
          baseIntensity: isGreedy ? 0.78 : 0.34,
        });

        if (isGreedy) {
          const halo = new THREE.Mesh(
            haloGeo,
            track(new THREE.MeshBasicMaterial({ color: 0xfde68a, transparent: true, opacity: 0.88 }))
          );
          halo.position.copy(pts[idx]);
          halo.raycast = () => {};
          group.add(halo);
          spinItems.push(halo);
        }

        // Add crisp sub-bloom labels for small polytopes or greedy vertex
        if (isGreedy || d.baseCount <= 10) {
          const lbl = createSubBloomLabel(isGreedy ? `★ ${d.basisLabels[idx]}` : d.basisLabels[idx], {
            color: isGreedy ? '#fde68a' : '#dce6f2',
            scale: isGreedy ? 0.145 : 0.115,
            track,
          });
          if (lbl) {
            lbl.position.copy(pts[idx]).add(new THREE.Vector3(0, radius + 0.17, 0.05));
            group.add(lbl);
          }
        }
      });

      // Floating title/rank badge at base
      const footer = createSubBloomLabel(
        d.dual ? `M* · r=${d.rank} · |ℬ|=${d.baseCount}` : `M · r=${d.rank} · |ℬ|=${d.baseCount}`,
        { color: '#fda4af', scale: 0.135, track }
      );
      if (footer) {
        footer.position.set(0, -1.62, 0);
        group.add(footer);
      }
    }

    // ------------------------------------------------------------------------
    // 2. 3D Stacked Translucent Young Tableau / Plane Partition + Hook-Arm Bar
    // ------------------------------------------------------------------------
    if (d.mode === 'young-rsk') {
      const boxFoot = 0.38;
      const hookArmPts = [];
      const hookLegPts = [];

      // Subtle dark glass platform under the Young diagram
      const colsMax = d.shape[0] || 1;
      const rowsMax = d.shape.length || 1;
      const plateGeo = track(new THREE.BoxGeometry(colsMax * 0.48 + 0.35, rowsMax * 0.48 + 0.35, 0.05));
      const plateMat = track(
        new THREE.MeshStandardMaterial({
          color: 0x0f172a,
          emissive: 0x1e293b,
          emissiveIntensity: 0.25,
          transparent: true,
          opacity: 0.72,
          roughness: 0.4,
        })
      );
      const plate = new THREE.Mesh(plateGeo, plateMat);
      plate.position.set(0, 0, -0.04);
      plate.raycast = () => {};
      group.add(plate);

      d.cubes3D.forEach((cell, idx) => {
        const inHook = cell.inCornerHook;
        const baseCol = inHook ? 0xfbbf24 : SYMBOL_PALETTE[cell.row % SYMBOL_PALETTE.length];
        const geo = track(new THREE.BoxGeometry(boxFoot, boxFoot, cell.height));
        const mat = track(
          new THREE.MeshStandardMaterial({
            color: baseCol,
            emissive: baseCol,
            emissiveIntensity: inHook ? 0.5 : 0.3,
            transparent: true,
            opacity: 0.82,
            roughness: 0.18,
            metalness: 0.12,
          })
        );
        const cube = new THREE.Mesh(geo, mat);
        cube.position.set(cell.pos[0], cell.pos[1], cell.pos[2]);
        cube.userData = { isStructureBody: true, row: cell.row, col: cell.col };
        group.add(cube);
        if (interactive) hitTargets.push(cube);

        // Crisp wireframe bevel outline
        const wire = new THREE.LineSegments(
          track(new THREE.EdgesGeometry(geo)),
          track(new THREE.LineBasicMaterial({ color: inHook ? 0xfef08a : 0xfda4af, transparent: true, opacity: 0.72 }))
        );
        wire.position.copy(cube.position);
        wire.raycast = () => {};
        group.add(wire);

        pulseNodes.push({
          mesh: cube,
          mat,
          row: cell.row,
          col: cell.col,
          isWitness: inHook,
          witnessKey: 'corner-hook',
          baseIntensity: inHook ? 0.5 : 0.3,
          index: idx,
        });

        // Entry sprite showing P[r][c] and hook length h
        const lbl = createSubBloomLabel(`${cell.pVal} · h${cell.hook}`, {
          color: inHook ? '#fef08a' : '#e2e8f0',
          scale: 0.115,
          track,
        });
        if (lbl) {
          lbl.position.set(cell.pos[0], cell.pos[1], cell.height + 0.14);
          group.add(lbl);
        }

        if (cell.row === 0) {
          hookArmPts.push(new THREE.Vector3(cell.pos[0], cell.pos[1], cell.height + 0.05));
        }
        if (cell.col === 0) {
          hookLegPts.push(new THREE.Vector3(cell.pos[0], cell.pos[1], cell.height + 0.05));
        }
      });

      // Glowing L-shaped Hook-Arm & Hook-Leg Bar across corner cell (0,0)
      const hookMat = track(
        new THREE.MeshStandardMaterial({
          color: 0x38bdf8,
          emissive: 0x38bdf8,
          emissiveIntensity: 0.8,
          roughness: 0.2,
        })
      );
      if (hookArmPts.length >= 2) {
        const armCurve = new THREE.CatmullRomCurve3(hookArmPts);
        const armBar = new THREE.Mesh(track(new THREE.TubeGeometry(armCurve, 16, 0.032, 8, false)), hookMat);
        armBar.raycast = () => {};
        group.add(armBar);
      }
      if (hookLegPts.length >= 2) {
        const legCurve = new THREE.CatmullRomCurve3(hookLegPts);
        const legBar = new THREE.Mesh(track(new THREE.TubeGeometry(legCurve, 16, 0.032, 8, false)), hookMat);
        legBar.raycast = () => {};
        group.add(legBar);
      }

      // Slight tilt so the 3D stacked cube heights are immediately legible
      group.rotation.x = -0.42;
      group.rotation.y = 0.28;

      const badge = createSubBloomLabel(`f^λ = ${d.fLambda} · λ=(${d.shape.join(',')})`, {
        color: '#7dd3fc',
        scale: 0.14,
        track,
      });
      if (badge) {
        badge.position.set(0, -((rowsMax * 0.44) / 2) - 0.56, 0.15);
        group.add(badge);
      }
    }

    // ------------------------------------------------------------------------
    // 3. 3D Graeco–Latin MOLS Tower Grid (Height/Color = L₁, Nested Glyph = L₂)
    // ------------------------------------------------------------------------
    if (d.mode === 'latin-mols') {
      const n = d.n;
      const spacing = n === 5 ? 0.54 : n === 4 ? 0.64 : 0.78;
      const offset = ((n - 1) * spacing) / 2;

      // Shared nested glyph geometries for L₂ symbols (0..4)
      const glyphGeos = [
        track(new THREE.OctahedronGeometry(0.11, 0)),
        track(new THREE.TorusGeometry(0.095, 0.03, 8, 20)),
        track(new THREE.ConeGeometry(0.095, 0.2, 6)),
        track(new THREE.BoxGeometry(0.15, 0.15, 0.15)),
        track(new THREE.IcosahedronGeometry(0.1, 0)),
      ];

      // Base grid frame
      const boardGeo = track(new THREE.BoxGeometry(n * spacing + 0.24, 0.06, n * spacing + 0.24));
      const boardMat = track(
        new THREE.MeshStandardMaterial({ color: 0x0f172a, emissive: 0x1e1b4b, emissiveIntensity: 0.25 })
      );
      const board = new THREE.Mesh(boardGeo, boardMat);
      board.position.set(0, -0.58, 0);
      board.raycast = () => {};
      group.add(board);

      const transRingGeo = track(new THREE.TorusGeometry(0.22, 0.022, 8, 24));

      d.cells.forEach((cell, idx) => {
        const x = cell.col * spacing - offset;
        const z = cell.row * spacing - offset;
        const h = 0.26 + (cell.sym1 / Math.max(1, n - 1)) * 0.82;
        const col1 = SYMBOL_PALETTE[cell.sym1 % SYMBOL_PALETTE.length];
        const col2 = SYMBOL_PALETTE[(cell.sym2 + 2) % SYMBOL_PALETTE.length];

        const towerGeo = track(new THREE.BoxGeometry(spacing * 0.62, h, spacing * 0.62));
        const towerMat = track(
          new THREE.MeshStandardMaterial({
            color: col1,
            emissive: col1,
            emissiveIntensity: cell.isTransversal ? 0.62 : 0.28,
            transparent: true,
            opacity: 0.84,
            roughness: 0.24,
          })
        );
        const tower = new THREE.Mesh(towerGeo, towerMat);
        tower.position.set(x, -0.55 + h * 0.5, z);
        tower.userData = { isStructureBody: true, row: cell.row, col: cell.col };
        group.add(tower);
        if (interactive) hitTargets.push(tower);

        pulseNodes.push({
          mesh: tower,
          mat: towerMat,
          row: cell.row,
          col: cell.sym1,
          isWitness: cell.isTransversal,
          witnessKey: 'transversal',
          baseIntensity: cell.isTransversal ? 0.62 : 0.28,
          index: idx,
        });

        // Floating L₂ nested glyph hovering above tower
        const gMat = track(
          new THREE.MeshStandardMaterial({
            color: cell.isTransversal ? 0xfde68a : col2,
            emissive: cell.isTransversal ? 0xfbbf24 : col2,
            emissiveIntensity: cell.isTransversal ? 0.8 : 0.45,
            roughness: 0.2,
          })
        );
        const glyph = new THREE.Mesh(glyphGeos[cell.sym2 % glyphGeos.length], gMat);
        glyph.position.set(x, -0.55 + h + 0.19, z);
        glyph.raycast = () => {};
        group.add(glyph);
        spinItems.push(glyph);

        if (cell.isTransversal) {
          const ring = new THREE.Mesh(
            transRingGeo,
            track(new THREE.MeshBasicMaterial({ color: 0xfde68a, transparent: true, opacity: 0.88 }))
          );
          ring.rotation.x = Math.PI / 2;
          ring.position.set(x, -0.52, z);
          ring.raycast = () => {};
          group.add(ring);
        }

        const lbl = createSubBloomLabel(`(${cell.sym1},${cell.sym2})`, {
          color: cell.isTransversal ? '#fef08a' : '#dce6f2',
          scale: n === 5 ? 0.095 : 0.11,
          track,
        });
        if (lbl) {
          lbl.position.set(x, -0.55 + h + 0.37, z);
          group.add(lbl);
        }
      });

      group.rotation.x = 0.24;
      group.rotation.y = -0.35;
    }

    // ------------------------------------------------------------------------
    // 4. 3D Steiner Block-Design Constellation with Translucent Triangular Facets
    // ------------------------------------------------------------------------
    if (d.mode === 'steiner-bibd') {
      const pts = d.pointPositions.map((p) => new THREE.Vector3(...p));

      // Translucent triangular block facets + crisp perimeter lines
      d.blocks.forEach((blk, bIdx) => {
        const [a, b, c] = blk;
        const pA = pts[a];
        const pB = pts[b];
        const pC = pts[c];
        if (!pA || !pB || !pC) return;

        const colHex = BLOCK_PALETTE[bIdx % BLOCK_PALETTE.length];
        const triGeo = track(new THREE.BufferGeometry());
        triGeo.setAttribute(
          'position',
          new THREE.Float32BufferAttribute(
            [pA.x, pA.y, pA.z, pB.x, pB.y, pB.z, pC.x, pC.y, pC.z],
            3
          )
        );
        triGeo.computeVertexNormals();

        const triMat = track(
          new THREE.MeshStandardMaterial({
            color: colHex,
            emissive: colHex,
            emissiveIntensity: 0.28,
            transparent: true,
            opacity: d.b > 8 ? 0.14 : 0.22,
            side: THREE.DoubleSide,
            depthWrite: false,
            roughness: 0.3,
          })
        );
        const facet = new THREE.Mesh(triGeo, triMat);
        facet.raycast = () => {};
        group.add(facet);
        stepHighlightGroups.push({
          row: bIdx,
          mat: triMat,
          baseOpacity: d.b > 8 ? 0.14 : 0.22,
          baseEmissive: 0.28,
        });

        // Triangle border loop
        const borderGeo = track(new THREE.BufferGeometry().setFromPoints([pA, pB, pC, pA]));
        const borderMat = track(
          new THREE.LineBasicMaterial({ color: colHex, transparent: true, opacity: 0.62 })
        );
        const border = new THREE.Line(borderGeo, borderMat);
        border.raycast = () => {};
        group.add(border);
      });

      // Glowing design point spheres
      const ptGeo = track(new THREE.SphereGeometry(0.14, 18, 14));
      pts.forEach((pt, pIdx) => {
        const colHex = pIdx === 0 && d.kind === 'sts7' ? 0xfbbf24 : 0xf43f5e;
        const mat = track(
          new THREE.MeshStandardMaterial({
            color: colHex,
            emissive: colHex,
            emissiveIntensity: 0.52,
            roughness: 0.2,
          })
        );
        const sphere = new THREE.Mesh(ptGeo, mat);
        sphere.position.copy(pt);
        sphere.userData = { isStructureBody: true, pointIndex: pIdx };
        group.add(sphere);
        if (interactive) hitTargets.push(sphere);
        pulseNodes.push({ mesh: sphere, mat, col: pIdx, baseIntensity: 0.52, index: pIdx });

        const lbl = createSubBloomLabel(d.points[pIdx], {
          color: '#fde68a',
          scale: 0.13,
          track,
        });
        if (lbl) {
          lbl.position.copy(pt).add(new THREE.Vector3(0, 0.24, 0.05));
          group.add(lbl);
        }
      });
    }

    return {
      group,
      hitTargets,
      updateVisuals({ elapsedTime = 0, activeRow = -1, activeVertices = [], pulseEnergy = 0, witnessOverlay = null } = {}) {
        const activeVertSet = new Set(activeVertices || []);
        for (const pn of pulseNodes) {
          const isRowMatch = activeRow >= 0 && pn.row === activeRow;
          const isColMatch = pn.col !== undefined && activeVertSet.has(pn.col);
          const isWitnessHot = Boolean(witnessOverlay && pn.witnessKey === witnessOverlay && pn.isWitness);
          const hot = isRowMatch || isColMatch || isWitnessHot;
          const wave = hot ? Math.sin(elapsedTime * 4.2) * 0.18 + 0.22 : 0;
          pn.mat.emissiveIntensity = pn.baseIntensity + wave + pulseEnergy * 0.22;
        }
        for (const sg of stepHighlightGroups) {
          const hot = activeRow >= 0 && sg.row === activeRow;
          sg.mat.opacity = hot ? Math.min(0.62, sg.baseOpacity + 0.34) : sg.baseOpacity;
          sg.mat.emissiveIntensity = hot ? 0.72 + pulseEnergy * 0.2 : sg.baseEmissive;
        }
        for (let i = 0; i < spinItems.length; i += 1) {
          spinItems[i].rotation.y = elapsedTime * 1.15 + i * 0.3;
          spinItems[i].rotation.x = Math.sin(elapsedTime * 0.8 + i) * 0.35;
        }
      },
      dispose() {
        for (const r of disposables) r.dispose();
      },
    };
  },
};
