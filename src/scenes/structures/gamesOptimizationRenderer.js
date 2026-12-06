/**
 * P8.6 Wave 2 3D Renderer (Pack 8): Game Theory & LP Optimization Polytopes
 * All 3D text sprites are calibrated strictly below the 0.85 UnrealBloomPass threshold.
 */

import * as THREE from 'three';
import { GAMES_OPTIMIZATION_PLUGIN_ID } from '../../math/structures/gamesOptimizationPlugin.js';

function createSubBloomLabel(text, { color = '#dce6f2', scale = 0.16, track, compact = false, texCache = null }) {
  if (typeof document === 'undefined') return null;
  const labelText = String(text).slice(0, 18);
  const cacheKey = texCache ? `${labelText}|${color}|${compact ? 1 : 0}` : null;
  let tex = cacheKey ? texCache.get(cacheKey) : null;
  if (!tex) {
    const w = compact ? 160 : 288;
    const h = compact ? 52 : 80;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, w, h);
      ctx.font = compact
        ? '800 24px ui-monospace, SFMono-Regular, Menlo, Consolas, sans-serif'
        : '800 32px ui-monospace, SFMono-Regular, Menlo, Consolas, sans-serif';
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
  sp.scale.set(scale * (compact ? 2.8 : 3.4), scale, 1);
  sp.raycast = () => {};
  return sp;
}

function addLineSegment(parent, pA, pB, colorHex, opacity, track) {
  const geo = track(new THREE.BufferGeometry().setFromPoints([pA, pB]));
  const mat = track(
    new THREE.LineBasicMaterial({ color: colorHex, transparent: true, opacity })
  );
  const line = new THREE.Line(geo, mat);
  line.raycast = () => {};
  parent.add(line);
  return line;
}

export const gamesOptimizationRenderer = {
  structureId: GAMES_OPTIMIZATION_PLUGIN_ID,

  buildModel(instance, { scale = 1.0, interactive = true } = {}) {
    const group = new THREE.Group();
    group.scale.setScalar(scale);
    const d = instance?.data;
    const disposables = [];
    const hitTargets = [];
    const texCache = new Map();
    const track = (r) => {
      if (r && typeof r.dispose === 'function') disposables.push(r);
      return r;
    };

    if (!d) {
      return { group, hitTargets, updateVisuals() {}, dispose() {} };
    }

    const animItems = [];
    const tracers = [];
    let hyperPlaneMesh = null;
    let balanceBeam = null;

    // ========================================================================
    // 1. 2×2 Bimatrix Payoff Twin Towers & Nash Saddle Marker
    // ========================================================================
    if (d.mode === 'nash-bimatrix') {
      const board = new THREE.Mesh(
        track(new THREE.BoxGeometry(2.85, 0.08, 2.85)),
        track(
          new THREE.MeshStandardMaterial({
            color: 0x0f172a,
            emissive: 0x1e293b,
            emissiveIntensity: 0.25,
            roughness: 0.45,
            metalness: 0.35,
          })
        )
      );
      board.position.set(0, -0.58, 0);
      board.raycast = () => {};
      group.add(board);

      // Divider cross lines on board
      addLineSegment(group, new THREE.Vector3(-1.42, -0.53, 0), new THREE.Vector3(1.42, -0.53, 0), 0x475569, 0.75, track);
      addLineSegment(group, new THREE.Vector3(0, -0.53, -1.42), new THREE.Vector3(0, -0.53, 1.42), 0x475569, 0.75, track);

      const maxAbs = Math.max(
        1,
        ...d.cells.flatMap((c) => [Math.abs(c.payoff1), Math.abs(c.payoff2)])
      );
      const cellOffset = 0.68;
      const haloGeo = track(new THREE.TorusGeometry(0.46, 0.028, 10, 28));
      const paretoGeo = track(new THREE.RingGeometry(0.5, 0.56, 24));

      d.cells.forEach((cell, idx) => {
        const cx = (cell.col === 0 ? -1 : 1) * cellOffset;
        const cz = (cell.row === 0 ? -1 : 1) * cellOffset;

        const h1 = Math.max(0.14, (Math.abs(cell.payoff1) / maxAbs) * 1.35);
        const h2 = Math.max(0.14, (Math.abs(cell.payoff2) / maxAbs) * 1.35);
        const s1 = cell.payoff1 < 0 ? -1 : 1;
        const s2 = cell.payoff2 < 0 ? -1 : 1;

        const mat1 = track(
          new THREE.MeshStandardMaterial({
            color: cell.payoff1 < 0 ? 0xf43f5e : 0x38bdf8,
            emissive: cell.payoff1 < 0 ? 0xf43f5e : 0x38bdf8,
            emissiveIntensity: cell.isPureNash ? 0.58 : 0.3,
            roughness: 0.25,
            metalness: 0.25,
          })
        );
        const tower1 = new THREE.Mesh(track(new THREE.BoxGeometry(0.28, h1, 0.28)), mat1);
        tower1.position.set(cx - 0.17, -0.54 + (s1 * h1) / 2, cz);
        tower1.userData = { isStructureBody: true, cellIndex: idx, player: 1 };
        group.add(tower1);
        if (interactive) hitTargets.push(tower1);
        animItems.push({ mesh: tower1, mat: mat1, baseY: tower1.position.y, stepIndex: idx, baseEmissive: mat1.emissiveIntensity });

        const mat2 = track(
          new THREE.MeshStandardMaterial({
            color: cell.payoff2 < 0 ? 0xfb7185 : 0xf59e0b,
            emissive: cell.payoff2 < 0 ? 0xfb7185 : 0xf59e0b,
            emissiveIntensity: cell.isPureNash ? 0.58 : 0.3,
            roughness: 0.25,
            metalness: 0.25,
          })
        );
        const tower2 = new THREE.Mesh(track(new THREE.BoxGeometry(0.28, h2, 0.28)), mat2);
        tower2.position.set(cx + 0.17, -0.54 + (s2 * h2) / 2, cz);
        tower2.userData = { isStructureBody: true, cellIndex: idx, player: 2 };
        group.add(tower2);
        if (interactive) hitTargets.push(tower2);
        animItems.push({ mesh: tower2, mat: mat2, baseY: tower2.position.y, stepIndex: idx, baseEmissive: mat2.emissiveIntensity });

        const topY = -0.54 + Math.max(s1 > 0 ? h1 : 0.1, s2 > 0 ? h2 : 0.1) + 0.24;
        const lbl = createSubBloomLabel(`(${cell.payoff1}, ${cell.payoff2})${cell.isPureNash ? ' ★' : ''}`, {
          color: cell.isPureNash ? '#fde68a' : '#dce6f2',
          scale: 0.16,
          track,
          compact: true,
          texCache,
        });
        if (lbl) {
          lbl.position.set(cx, topY, cz);
          group.add(lbl);
        }

        if (cell.isPureNash) {
          const halo = new THREE.Mesh(
            haloGeo,
            track(new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.85 }))
          );
          halo.rotation.x = Math.PI / 2;
          halo.position.set(cx, -0.51, cz);
          halo.raycast = () => {};
          group.add(halo);
        } else if (cell.isParetoOptimal) {
          const ring = new THREE.Mesh(
            paretoGeo,
            track(
              new THREE.MeshBasicMaterial({
                color: 0x34d399,
                side: THREE.DoubleSide,
                transparent: true,
                opacity: 0.5,
              })
            )
          );
          ring.rotation.x = -Math.PI / 2;
          ring.position.set(cx, -0.52, cz);
          ring.raycast = () => {};
          group.add(ring);
        }
      });

      // Row & Column labels
      d.rowStrategies.forEach((s, i) => {
        const sp = createSubBloomLabel(`P1:${s.split(' ')[0]}`, { color: '#7dd3fc', scale: 0.15, track, compact: true, texCache });
        if (sp) {
          sp.position.set(-1.72, -0.45, (i === 0 ? -1 : 1) * cellOffset);
          group.add(sp);
        }
      });
      d.colStrategies.forEach((s, j) => {
        const sp = createSubBloomLabel(`P2:${s.split(' ')[0]}`, { color: '#fbbf24', scale: 0.15, track, compact: true, texCache });
        if (sp) {
          sp.position.set((j === 0 ? -1 : 1) * cellOffset, -0.45, -1.72);
          group.add(sp);
        }
      });

      // Floating Mixed Nash saddle marker if interior mixed NE exists
      if (d.mixedEquilibrium) {
        const mx = (1 - 2 * d.mixedEquilibrium.qExact) * cellOffset;
        const mz = (1 - 2 * d.mixedEquilibrium.pExact) * cellOffset;
        const saddleMat = track(
          new THREE.MeshStandardMaterial({
            color: 0xfde047,
            emissive: 0xfacc15,
            emissiveIntensity: 0.72,
            roughness: 0.18,
            metalness: 0.35,
          })
        );
        const saddleOrb = new THREE.Mesh(track(new THREE.OctahedronGeometry(0.18, 0)), saddleMat);
        saddleOrb.position.set(mx, 0.92, mz);
        saddleOrb.userData = { isStructureBody: true, mixedNash: true };
        group.add(saddleOrb);
        if (interactive) hitTargets.push(saddleOrb);
        animItems.push({ mesh: saddleOrb, mat: saddleMat, baseY: 0.92, stepIndex: 0, spin: true, baseEmissive: 0.72 });

        addLineSegment(group, new THREE.Vector3(mx, -0.52, mz), new THREE.Vector3(mx, 0.85, mz), 0xfacc15, 0.75, track);
        const mLbl = createSubBloomLabel(`Mixed NE (${d.mixedEquilibrium.p}, ${d.mixedEquilibrium.q})`, {
          color: '#fde68a',
          scale: 0.16,
          track,
          texCache,
        });
        if (mLbl) {
          mLbl.position.set(mx, 1.24, mz);
          group.add(mLbl);
        }
      }
    }

    // ========================================================================
    // 2. RPS Replicator Dynamics on Simplex Δ²
    // ========================================================================
    if (d.mode === 'rps-replicator') {
      const cVecs = d.corners.map((c) => new THREE.Vector3(...c));
      // Translucent simplex base triangle
      const triGeo = track(new THREE.BufferGeometry());
      triGeo.setAttribute(
        'position',
        new THREE.Float32BufferAttribute(
          [...d.corners[0], ...d.corners[1], ...d.corners[2]],
          3
        )
      );
      triGeo.computeVertexNormals();
      const triMesh = new THREE.Mesh(
        triGeo,
        track(
          new THREE.MeshStandardMaterial({
            color: 0x0f172a,
            emissive: 0x1e293b,
            emissiveIntensity: 0.3,
            transparent: true,
            opacity: 0.58,
            side: THREE.DoubleSide,
            roughness: 0.4,
          })
        )
      );
      triMesh.position.y = -0.35;
      triMesh.raycast = () => {};
      group.add(triMesh);

      // Simplex border edges
      const edgeColors = [0xf43f5e, 0x38bdf8, 0x34d399];
      for (let i = 0; i < 3; i += 1) {
        const a = cVecs[i].clone().add(new THREE.Vector3(0, -0.35, 0));
        const b = cVecs[(i + 1) % 3].clone().add(new THREE.Vector3(0, -0.35, 0));
        addLineSegment(group, a, b, 0x94a3b8, 0.85, track);

        const cornerMat = track(
          new THREE.MeshStandardMaterial({
            color: edgeColors[i],
            emissive: edgeColors[i],
            emissiveIntensity: 0.5,
            roughness: 0.25,
          })
        );
        const cornerMesh = new THREE.Mesh(track(new THREE.SphereGeometry(0.14, 18, 16)), cornerMat);
        cornerMesh.position.copy(a);
        cornerMesh.userData = { isStructureBody: true, strategyIndex: i };
        group.add(cornerMesh);
        if (interactive) hitTargets.push(cornerMesh);
        animItems.push({ mesh: cornerMesh, mat: cornerMat, baseY: a.y, stepIndex: i, baseEmissive: 0.5 });

        const sp = createSubBloomLabel(d.strategies[i], {
          color: '#dce6f2',
          scale: 0.16,
          track,
          compact: true,
          texCache,
        });
        if (sp) {
          sp.position.copy(a).add(new THREE.Vector3(0, 0.3, 0));
          group.add(sp);
        }
      }

      // Interior Nash equilibrium spire at (1/3, 1/3, 1/3)
      const eqPos = new THREE.Vector3(...d.equilibriumPos);
      const eqMat = track(
        new THREE.MeshStandardMaterial({
          color: 0xfacc15,
          emissive: 0xfacc15,
          emissiveIntensity: 0.72,
          roughness: 0.2,
        })
      );
      const eqMesh = new THREE.Mesh(track(new THREE.OctahedronGeometry(0.13, 0)), eqMat);
      eqMesh.position.copy(eqPos);
      eqMesh.userData = { isStructureBody: true, equilibrium: true };
      group.add(eqMesh);
      if (interactive) hitTargets.push(eqMesh);
      animItems.push({ mesh: eqMesh, mat: eqMat, baseY: eqPos.y, stepIndex: 0, spin: true, baseEmissive: 0.72 });
      addLineSegment(group, new THREE.Vector3(eqPos.x, -0.35, eqPos.z), eqPos, 0xfacc15, 0.7, track);

      const eqLbl = createSubBloomLabel('NE (⅓,⅓,⅓)', { color: '#fde68a', scale: 0.15, track, compact: true, texCache });
      if (eqLbl) {
        eqLbl.position.copy(eqPos).add(new THREE.Vector3(0, 0.28, 0));
        group.add(eqLbl);
      }

      // Luminous RK4 Replicator Trajectories + animated tracers
      const trajColors = [0xfacc15, 0x38bdf8];
      d.trajectories.forEach((traj, tIdx) => {
        const pts = traj.samples.map((s) => new THREE.Vector3(...s.pos));
        const curve = new THREE.CatmullRomCurve3(pts);
        const tube = new THREE.Mesh(
          track(new THREE.TubeGeometry(curve, 140, tIdx === 0 ? 0.024 : 0.017, 7, false)),
          track(
            new THREE.MeshStandardMaterial({
              color: trajColors[tIdx % trajColors.length],
              emissive: trajColors[tIdx % trajColors.length],
              emissiveIntensity: tIdx === 0 ? 0.65 : 0.42,
              roughness: 0.22,
            })
          )
        );
        tube.raycast = () => {};
        group.add(tube);

        const beadMat = track(
          new THREE.MeshStandardMaterial({
            color: 0xfef08a,
            emissive: trajColors[tIdx % trajColors.length],
            emissiveIntensity: 0.85,
            roughness: 0.15,
          })
        );
        const bead = new THREE.Mesh(track(new THREE.SphereGeometry(0.075, 14, 12)), beadMat);
        bead.position.copy(pts[0]);
        bead.raycast = () => {};
        group.add(bead);
        tracers.push({ mesh: bead, pts, speed: 0.16 + tIdx * 0.04, phase: tIdx * 0.45 });
      });
    }

    // ========================================================================
    // 3. Extensive-Form Minimax & Alpha–Beta Pruned Game Tree
    // ========================================================================
    if (d.mode === 'minimax-game-tree') {
      const posVecs = d.nodes.map((n) => new THREE.Vector3(...n.pos));

      // Tree edges
      for (const edge of d.edges) {
        const pA = posVecs[edge.from];
        const pB = posVecs[edge.to];
        if (edge.onSPE) {
          const curve = new THREE.LineCurve3(pA, pB);
          const tube = new THREE.Mesh(
            track(new THREE.TubeGeometry(curve, 6, 0.032, 8, false)),
            track(
              new THREE.MeshStandardMaterial({
                color: 0xfacc15,
                emissive: 0xfacc15,
                emissiveIntensity: 0.72,
                roughness: 0.2,
              })
            )
          );
          tube.raycast = () => {};
          group.add(tube);
        } else {
          addLineSegment(
            group,
            pA,
            pB,
            edge.pruned ? 0x64748b : 0x38bdf8,
            edge.pruned ? 0.26 : 0.72,
            track
          );
          if (edge.pruned && !d.nodes[edge.from].pruned) {
            // Red alpha-beta cutoff slash marker at midpoint
            const mid = new THREE.Vector3().addVectors(pA, pB).multiplyScalar(0.5);
            const cutMat = track(
              new THREE.MeshBasicMaterial({ color: 0xf43f5e, transparent: true, opacity: 0.85 })
            );
            const bar = new THREE.Mesh(track(new THREE.BoxGeometry(0.18, 0.03, 0.03)), cutMat);
            bar.position.copy(mid);
            bar.rotation.z = Math.PI / 5;
            bar.raycast = () => {};
            group.add(bar);
          }
        }
      }

      const maxGeo = track(new THREE.OctahedronGeometry(0.13, 0));
      const minGeo = track(new THREE.ConeGeometry(0.125, 0.22, 6));
      const leafGeo = track(new THREE.BoxGeometry(0.17, 0.17, 0.17));

      d.nodes.forEach((node, idx) => {
        const colorHex = node.pruned
          ? 0x475569
          : node.onSPE
            ? 0xfacc15
            : node.role === 'MAX'
              ? 0x38bdf8
              : node.role === 'MIN'
                ? 0xf472b6
                : 0x34d399;
        const mat = track(
          new THREE.MeshStandardMaterial({
            color: colorHex,
            emissive: colorHex,
            emissiveIntensity: node.pruned ? 0.08 : node.onSPE ? 0.74 : 0.35,
            transparent: node.pruned,
            opacity: node.pruned ? 0.35 : 1.0,
            roughness: 0.24,
            metalness: 0.25,
          })
        );
        const geo = node.role === 'MAX' ? maxGeo : node.role === 'MIN' ? minGeo : leafGeo;
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.copy(posVecs[idx]);
        if (node.role === 'MIN') mesh.rotation.x = Math.PI;
        mesh.userData = { isStructureBody: true, nodeId: idx };
        group.add(mesh);
        if (interactive) hitTargets.push(mesh);
        animItems.push({ mesh, mat, baseY: posVecs[idx].y, stepIndex: idx % 10, baseEmissive: mat.emissiveIntensity });

        const text = node.role === 'LEAF'
          ? `${node.leafVal}${node.pruned ? '✕' : ''}`
          : `${node.role}:${node.minimaxVal}`;
        const sp = createSubBloomLabel(text, {
          color: node.pruned ? '#94a3b8' : node.onSPE ? '#fde68a' : '#dce6f2',
          scale: node.role === 'LEAF' ? 0.13 : 0.145,
          track,
          compact: true,
          texCache,
        });
        if (sp) {
          sp.position.copy(posVecs[idx]).add(new THREE.Vector3(0, node.role === 'LEAF' ? -0.22 : 0.22, 0));
          group.add(sp);
        }
      });
    }

    // ========================================================================
    // 4. 3D LP Feasible Polytope & Simplex Vertex Pivot Path
    // ========================================================================
    if (d.mode === 'lp-simplex-3d') {
      const vPos = d.vertices.map((v) => new THREE.Vector3(...v.pos));

      // Translucent convex polytope faces (fan triangulated)
      const facePositions = [];
      for (const face of d.faces) {
        const idxs = face.vertexIndices;
        if (idxs.length < 3) continue;
        const p0 = vPos[idxs[0]];
        for (let i = 1; i < idxs.length - 1; i += 1) {
          const p1 = vPos[idxs[i]];
          const p2 = vPos[idxs[i + 1]];
          facePositions.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, p2.x, p2.y, p2.z);
        }
      }
      const polyGeo = track(new THREE.BufferGeometry());
      polyGeo.setAttribute('position', new THREE.Float32BufferAttribute(facePositions, 3));
      polyGeo.computeVertexNormals();
      const polyMesh = new THREE.Mesh(
        polyGeo,
        track(
          new THREE.MeshStandardMaterial({
            color: 0x0ea5e9,
            emissive: 0x0284c7,
            emissiveIntensity: 0.22,
            transparent: true,
            opacity: 0.2,
            side: THREE.DoubleSide,
            depthWrite: false,
            roughness: 0.3,
          })
        )
      );
      polyMesh.raycast = () => {};
      group.add(polyMesh);

      // Polytope wireframe edges
      for (const [a, b] of d.edges) {
        addLineSegment(group, vPos[a], vPos[b], 0x38bdf8, 0.55, track);
      }

      // Simplex pivot path tubes (golden up to current pivotStep, dimmer preview beyond)
      for (let s = 0; s < d.pivotPath.length - 1; s += 1) {
        const pA = vPos[d.pivotPath[s]];
        const pB = vPos[d.pivotPath[s + 1]];
        const reached = s < d.pivotStep;
        const curve = new THREE.LineCurve3(pA, pB);
        const tube = new THREE.Mesh(
          track(new THREE.TubeGeometry(curve, 8, reached ? 0.04 : 0.02, 8, false)),
          track(
            new THREE.MeshStandardMaterial({
              color: reached ? 0xfacc15 : 0xf59e0b,
              emissive: reached ? 0xfacc15 : 0xf59e0b,
              emissiveIntensity: reached ? 0.8 : 0.25,
              transparent: !reached,
              opacity: reached ? 1.0 : 0.45,
              roughness: 0.2,
            })
          )
        );
        tube.raycast = () => {};
        group.add(tube);
      }

      // Polytope vertices
      const vertGeo = track(new THREE.SphereGeometry(1, 16, 14));
      const pathSet = new Set(d.pivotPath.slice(0, d.pivotStep + 1));
      d.vertices.forEach((v, idx) => {
        const isCurrent = idx === d.currentVertexIdx;
        const isOpt = idx === d.optimalVertexIdx;
        const onPath = pathSet.has(idx);
        const radius = isCurrent ? 0.125 : isOpt ? 0.105 : onPath ? 0.085 : 0.055;
        const col = isCurrent ? 0xfde047 : isOpt ? 0x34d399 : onPath ? 0xf59e0b : 0x7dd3fc;
        const mat = track(
          new THREE.MeshStandardMaterial({
            color: col,
            emissive: col,
            emissiveIntensity: isCurrent ? 0.82 : isOpt ? 0.55 : onPath ? 0.45 : 0.22,
            roughness: 0.22,
          })
        );
        const mesh = new THREE.Mesh(vertGeo, mat);
        mesh.scale.setScalar(radius);
        mesh.position.copy(vPos[idx]);
        mesh.userData = { isStructureBody: true, vertexIndex: idx };
        group.add(mesh);
        if (interactive) hitTargets.push(mesh);
        animItems.push({ mesh, mat, baseY: vPos[idx].y, stepIndex: d.pivotPath.indexOf(idx), baseEmissive: mat.emissiveIntensity });

        if (isCurrent || isOpt || idx === d.pivotPath[0]) {
          const tag = isCurrent
            ? `x*(${v.coord.join(',')})`
            : isOpt
              ? `OPT(${v.coord.join(',')})`
              : 'v₀(0,0,0)';
          const sp = createSubBloomLabel(tag, {
            color: isCurrent ? '#fde68a' : '#dce6f2',
            scale: 0.14,
            track,
            compact: true,
            texCache,
          });
          if (sp) {
            sp.position.copy(vPos[idx]).add(new THREE.Vector3(0, 0.22, 0));
            group.add(sp);
          }
        }
      });

      // Sweeping Objective Hyperplane c^T x = c^T x_curr + Normal Vector Arrow
      const cNormal = new THREE.Vector3(...d.objective).normalize();
      const currP = new THREE.Vector3(...d.currentPos);
      const planeMat = track(
        new THREE.MeshStandardMaterial({
          color: 0xfacc15,
          emissive: 0xf59e0b,
          emissiveIntensity: 0.35,
          transparent: true,
          opacity: 0.22,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      hyperPlaneMesh = new THREE.Mesh(track(new THREE.PlaneGeometry(2.4, 2.4)), planeMat);
      hyperPlaneMesh.position.copy(currP);
      hyperPlaneMesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), cNormal);
      hyperPlaneMesh.raycast = () => {};
      group.add(hyperPlaneMesh);

      const arrowTip = currP.clone().addScaledVector(cNormal, 0.78);
      addLineSegment(group, currP, arrowTip, 0xfde047, 0.95, track);
      const cone = new THREE.Mesh(
        track(new THREE.ConeGeometry(0.065, 0.18, 10)),
        track(new THREE.MeshStandardMaterial({ color: 0xfde047, emissive: 0xfacc15, emissiveIntensity: 0.6 }))
      );
      cone.position.copy(arrowTip);
      cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), cNormal);
      cone.raycast = () => {};
      group.add(cone);
    }

    // ========================================================================
    // 5. Primal–Dual LP Strong Duality Twin Balance Pillars
    // ========================================================================
    if (d.mode === 'lp-primal-dual') {
      const baseFloor = new THREE.Mesh(
        track(new THREE.BoxGeometry(3.4, 0.08, 1.85)),
        track(new THREE.MeshStandardMaterial({ color: 0x0f172a, emissive: 0x1e293b, emissiveIntensity: 0.24, roughness: 0.45 }))
      );
      baseFloor.position.set(0, -1.05, 0);
      baseFloor.raycast = () => {};
      group.add(baseFloor);

      // Left: Primal Feasible Polygon footprint + Optimal Pillar (c^T x*)
      const maxX = Math.max(1, ...d.primalPolygon.map((v) => Math.max(v[0], v[1])));
      const polyPts = d.primalPolygon.map(
        (v) => new THREE.Vector3(-1.35 + (v[0] / maxX) * 0.95, -0.98, 0.55 - (v[1] / maxX) * 1.1)
      );
      for (let i = 0; i < polyPts.length; i += 1) {
        addLineSegment(group, polyPts[i], polyPts[(i + 1) % polyPts.length], 0x38bdf8, 0.85, track);
      }

      const pillarH = 1.65;
      const pMat = track(
        new THREE.MeshStandardMaterial({
          color: 0x38bdf8,
          emissive: 0x0ea5e9,
          emissiveIntensity: 0.45,
          roughness: 0.22,
          metalness: 0.25,
        })
      );
      const primalPillar = new THREE.Mesh(track(new THREE.CylinderGeometry(0.24, 0.28, pillarH, 20)), pMat);
      primalPillar.position.set(-0.92, -1.01 + pillarH / 2, 0);
      primalPillar.userData = { isStructureBody: true, side: 'primal' };
      group.add(primalPillar);
      if (interactive) hitTargets.push(primalPillar);
      animItems.push({ mesh: primalPillar, mat: pMat, baseY: primalPillar.position.y, stepIndex: 0, baseEmissive: 0.45 });

      const dMat = track(
        new THREE.MeshStandardMaterial({
          color: 0xf59e0b,
          emissive: 0xd97706,
          emissiveIntensity: 0.45,
          roughness: 0.22,
          metalness: 0.25,
        })
      );
      const dualPillar = new THREE.Mesh(track(new THREE.CylinderGeometry(0.24, 0.28, pillarH, 20)), dMat);
      dualPillar.position.set(0.92, -1.01 + pillarH / 2, 0);
      dualPillar.userData = { isStructureBody: true, side: 'dual' };
      group.add(dualPillar);
      if (interactive) hitTargets.push(dualPillar);
      animItems.push({ mesh: dualPillar, mat: dMat, baseY: dualPillar.position.y, stepIndex: 2, baseEmissive: 0.45 });

      // Dual shadow-price mini bars flanking the right pillar
      const maxY = Math.max(0.5, ...d.yStar);
      d.yStar.forEach((yv, i) => {
        const bh = Math.max(0.12, (yv / maxY) * 0.72);
        const bMat = track(
          new THREE.MeshStandardMaterial({
            color: yv > 1e-5 ? 0xc084fc : 0x475569,
            emissive: yv > 1e-5 ? 0xa855f7 : 0x1e293b,
            emissiveIntensity: yv > 1e-5 ? 0.5 : 0.15,
          })
        );
        const bar = new THREE.Mesh(track(new THREE.BoxGeometry(0.14, bh, 0.14)), bMat);
        bar.position.set(1.42, -1.01 + bh / 2, (i - 1) * 0.32);
        bar.raycast = () => {};
        group.add(bar);
      });

      // Strong Duality golden equilibrium beam bridging the exact equal tops
      const topY = -1.01 + pillarH + 0.08;
      const beamMat = track(
        new THREE.MeshStandardMaterial({
          color: 0xfde047,
          emissive: 0xfacc15,
          emissiveIntensity: 0.72,
          roughness: 0.2,
          metalness: 0.4,
        })
      );
      balanceBeam = new THREE.Mesh(track(new THREE.BoxGeometry(2.25, 0.075, 0.16)), beamMat);
      balanceBeam.position.set(0, topY, 0);
      balanceBeam.userData = { isStructureBody: true, strongDuality: true };
      group.add(balanceBeam);
      if (interactive) hitTargets.push(balanceBeam);

      // Fulcrum diamond at center
      const fulcrum = new THREE.Mesh(
        track(new THREE.OctahedronGeometry(0.16, 0)),
        track(new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x10b981, emissiveIntensity: 0.65 }))
      );
      fulcrum.position.set(0, topY + 0.24, 0);
      fulcrum.raycast = () => {};
      group.add(fulcrum);

      const lblP = createSubBloomLabel(`Primal cᵀx*=${d.primalOpt}`, { color: '#7dd3fc', scale: 0.15, track, texCache });
      if (lblP) {
        lblP.position.set(-0.92, topY + 0.28, 0);
        group.add(lblP);
      }
      const lblD = createSubBloomLabel(`Dual bᵀy*=${d.dualOpt}`, { color: '#fde68a', scale: 0.15, track, texCache });
      if (lblD) {
        lblD.position.set(0.92, topY + 0.28, 0);
        group.add(lblD);
      }
      const lblEq = createSubBloomLabel('Strong Duality: Gap = 0', { color: '#6ee7b7', scale: 0.145, track, texCache });
      if (lblEq) {
        lblEq.position.set(0, topY + 0.56, 0);
        group.add(lblEq);
      }
    }

    return {
      group,
      hitTargets,
      updateVisuals({ elapsedTime = 0, activeRow = -1, pulseEnergy = 0 } = {}) {
        for (const item of animItems) {
          const isHot = activeRow >= 0 && item.stepIndex === activeRow;
          if (item.spin) {
            item.mesh.rotation.y = elapsedTime * 1.1;
            item.mesh.position.y = item.baseY + Math.sin(elapsedTime * 2.2) * 0.05;
          }
          item.mat.emissiveIntensity =
            (isHot ? 1.05 : item.baseEmissive) + pulseEnergy * 0.28;
        }

        for (const tr of tracers) {
          const n = tr.pts.length;
          if (n < 2) continue;
          const u = ((elapsedTime * tr.speed + tr.phase) % 1) * (n - 1);
          const idx = Math.floor(u);
          const frac = u - idx;
          const pA = tr.pts[idx];
          const pB = tr.pts[Math.min(n - 1, idx + 1)];
          tr.mesh.position.lerpVectors(pA, pB, frac);
        }

        if (hyperPlaneMesh) {
          hyperPlaneMesh.material.opacity = 0.18 + 0.08 * Math.sin(elapsedTime * 2.4) + pulseEnergy * 0.12;
        }

        if (balanceBeam) {
          // Subtle microscopic equilibrium shimmer around exact 0° level
          balanceBeam.rotation.z = Math.sin(elapsedTime * 2.0) * 0.012;
        }
      },
      dispose() {
        for (const r of disposables) r.dispose();
      },
    };
  },
};
