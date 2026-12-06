/**
 * P8.6 Wave 2 3D Renderer (Pack 10): Spatial & Probabilistic CS Data Structures
 * All 3D text sprites are calibrated strictly below the 0.85 UnrealBloomPass threshold.
 */

import * as THREE from 'three';
import { SPATIAL_PROBABILISTIC_PLUGIN_ID } from '../../math/structures/spatialProbabilisticPlugin.js';

function createSubBloomLabel(text, { color = '#dce6f2', scale = 0.16, track, compact = false, texCache = null }) {
  if (typeof document === 'undefined') return null;
  const labelText = String(text).slice(0, 18);
  const cacheKey = texCache ? `${labelText}|${color}|${compact ? 1 : 0}` : null;
  let tex = cacheKey ? texCache.get(cacheKey) : null;
  if (!tex) {
    const w = compact ? 156 : 284;
    const h = compact ? 50 : 78;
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
  sp.scale.set(scale * (compact ? 2.6 : 3.3), scale, 1);
  sp.raycast = () => {};
  return sp;
}

function addLineSegment(parent, pA, pB, colorHex, opacity, track) {
  const geo = track(new THREE.BufferGeometry().setFromPoints([pA, pB]));
  const mat = track(new THREE.LineBasicMaterial({ color: colorHex, transparent: true, opacity }));
  const line = new THREE.Line(geo, mat);
  line.raycast = () => {};
  parent.add(line);
  return line;
}

function addWireCube(parent, center, size, colorHex, opacity, track) {
  const boxGeo = track(new THREE.BoxGeometry(size, size, size));
  const edgesGeo = track(new THREE.EdgesGeometry(boxGeo));
  const mat = track(new THREE.LineBasicMaterial({ color: colorHex, transparent: true, opacity }));
  const wire = new THREE.LineSegments(edgesGeo, mat);
  wire.position.set(center[0], center[1], center[2]);
  wire.raycast = () => {};
  parent.add(wire);
  return wire;
}

export const spatialProbabilisticRenderer = {
  structureId: SPATIAL_PROBABILISTIC_PLUGIN_ID,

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
    let queryBoxMesh = null;
    let nnSphereMesh = null;
    let skipTracer = null;
    let skipPathPts = [];
    let crownGroup = null;

    // ========================================================================
    // 1. 3D Spatial Octree & Live Range-Query Box
    // ========================================================================
    if (d.mode === 'octree-3d') {
      // Nested octree cells: intersected in bright emerald/cyan, pruned dim slate
      for (const node of d.nodes) {
        if (node.depth > 3) continue;
        const size = node.halfSize * 2;
        const col = node.intersected
          ? node.isLeaf
            ? 0x34d399
            : 0x22d3ee
          : 0x475569;
        const op = node.intersected ? (node.isLeaf ? 0.65 : 0.42) : 0.14;
        addWireCube(group, node.center, size, col, op, track);
      }

      // Glowing translucent Range-Query Box
      const qSide = d.queryRadius * 2;
      const qMat = track(
        new THREE.MeshStandardMaterial({
          color: 0xfacc15,
          emissive: 0xeab308,
          emissiveIntensity: 0.35,
          transparent: true,
          opacity: 0.16,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      queryBoxMesh = new THREE.Mesh(track(new THREE.BoxGeometry(qSide, qSide, qSide)), qMat);
      queryBoxMesh.position.set(...d.queryCenter);
      queryBoxMesh.raycast = () => {};
      group.add(queryBoxMesh);
      addWireCube(group, d.queryCenter, qSide, 0xfde047, 0.95, track);

      // 48 Indexed 3D points (matched gold, unmatched cool slate)
      const ptGeo = track(new THREE.SphereGeometry(1, 12, 10));
      d.points.forEach((pt, idx) => {
        const col = pt.matched ? 0xfacc15 : 0x64748b;
        const r = pt.matched ? 0.082 : 0.048;
        const mat = track(
          new THREE.MeshStandardMaterial({
            color: col,
            emissive: col,
            emissiveIntensity: pt.matched ? 0.82 : 0.22,
            roughness: 0.22,
          })
        );
        const mesh = new THREE.Mesh(ptGeo, mat);
        mesh.scale.setScalar(r);
        mesh.position.set(...pt.pos);
        mesh.userData = { isStructureBody: true, pointId: pt.id, matched: pt.matched };
        group.add(mesh);
        if (interactive && (pt.matched || idx % 3 === 0)) hitTargets.push(mesh);
        animItems.push({ mesh, mat, baseScale: r, stepIndex: idx % 8, baseEmissive: mat.emissiveIntensity });
      });

      const badge = createSubBloomLabel(`Hits: ${d.octreeHits} · Pruned ${Math.round(d.pruningRatio * 100)}%`, {
        color: '#fde68a',
        scale: 0.155,
        track,
        texCache,
      });
      if (badge) {
        badge.position.set(0, 1.72, 0);
        group.add(badge);
      }
    }

    // ========================================================================
    // 2. 3D k-d Tree Splitting Planes & Nearest-Neighbor Sphere
    // ========================================================================
    if (d.mode === 'kdtree-3d') {
      addWireCube(group, [0, 0, 0], 2.8, 0x334155, 0.45, track);

      const axisColors = [0xf43f5e, 0x34d399, 0x38bdf8]; // X=rose, Y=emerald, Z=sky
      for (const node of d.nodes) {
        if (node.depth > 3) continue;
        const [minX, minY, minZ] = node.boundsMin;
        const [maxX, maxY, maxZ] = node.boundsMax;
        const wX = Math.max(0.05, maxX - minX);
        const wY = Math.max(0.05, maxY - minY);
        const wZ = Math.max(0.05, maxZ - minZ);
        const cx = (minX + maxX) * 0.5;
        const cy = (minY + maxY) * 0.5;
        const cz = (minZ + maxZ) * 0.5;

        const pMat = track(
          new THREE.MeshBasicMaterial({
            color: axisColors[node.axis],
            transparent: true,
            opacity: node.visited ? 0.14 : 0.05,
            side: THREE.DoubleSide,
            depthWrite: false,
          })
        );
        let plane;
        if (node.axis === 0) {
          plane = new THREE.Mesh(track(new THREE.PlaneGeometry(wZ, wY)), pMat);
          plane.rotation.y = Math.PI / 2;
          plane.position.set(node.splitValue, cy, cz);
        } else if (node.axis === 1) {
          plane = new THREE.Mesh(track(new THREE.PlaneGeometry(wX, wZ)), pMat);
          plane.rotation.x = Math.PI / 2;
          plane.position.set(cx, node.splitValue, cz);
        } else {
          plane = new THREE.Mesh(track(new THREE.PlaneGeometry(wX, wY)), pMat);
          plane.position.set(cx, cy, node.splitValue);
        }
        plane.raycast = () => {};
        group.add(plane);
      }

      // 24 k-d Points
      const ptGeo = track(new THREE.SphereGeometry(1, 14, 12));
      const nnId = d.nearestPoint?.id;
      const visitedSet = new Set(d.nodes.filter((n) => n.visited).map((n) => n.point.id));
      d.points.forEach((pt, idx) => {
        const isNN = pt.id === nnId;
        const isVis = visitedSet.has(pt.id);
        const col = isNN ? 0xfacc15 : isVis ? 0x22d3ee : 0x64748b;
        const r = isNN ? 0.115 : isVis ? 0.07 : 0.052;
        const mat = track(
          new THREE.MeshStandardMaterial({
            color: col,
            emissive: col,
            emissiveIntensity: isNN ? 0.86 : isVis ? 0.48 : 0.18,
            roughness: 0.22,
          })
        );
        const mesh = new THREE.Mesh(ptGeo, mat);
        mesh.scale.setScalar(r);
        mesh.position.set(...pt.pos);
        mesh.userData = { isStructureBody: true, pointId: pt.id, isNearest: isNN };
        group.add(mesh);
        if (interactive) hitTargets.push(mesh);
        animItems.push({ mesh, mat, baseScale: r, stepIndex: idx % 8, baseEmissive: mat.emissiveIntensity });
      });

      // Query orb + translucent Nearest-Neighbor distance sphere + connecting chord
      const qPos = new THREE.Vector3(...d.query);
      const qMat = track(
        new THREE.MeshStandardMaterial({ color: 0xf472b6, emissive: 0xec4899, emissiveIntensity: 0.85 })
      );
      const qOrb = new THREE.Mesh(track(new THREE.OctahedronGeometry(0.105, 0)), qMat);
      qOrb.position.copy(qPos);
      qOrb.userData = { isStructureBody: true, isQuery: true };
      group.add(qOrb);
      if (interactive) hitTargets.push(qOrb);

      if (d.nearestPoint) {
        const nnPos = new THREE.Vector3(...d.nearestPoint.pos);
        addLineSegment(group, qPos, nnPos, 0xfde047, 0.95, track);
        nnSphereMesh = new THREE.Mesh(
          track(new THREE.SphereGeometry(Math.max(0.08, d.nearestDist), 24, 18)),
          track(
            new THREE.MeshBasicMaterial({
              color: 0xfacc15,
              transparent: true,
              opacity: 0.14,
              wireframe: true,
            })
          )
        );
        nnSphereMesh.position.copy(qPos);
        nnSphereMesh.raycast = () => {};
        group.add(nnSphereMesh);

        const lbl = createSubBloomLabel(`NN d=${d.nearestDist}`, { color: '#fde68a', scale: 0.145, track, compact: true, texCache });
        if (lbl) {
          lbl.position.copy(nnPos).add(new THREE.Vector3(0, 0.24, 0));
          group.add(lbl);
        }
      }
    }

    // ========================================================================
    // 3. Multi-Level 3D Skip List Express Lanes & Staircase Search Path
    // ========================================================================
    if (d.mode === 'skip-list') {
      const colCount = d.columns.length;
      const colX = (i) => ((i / (colCount - 1)) * 2 - 1) * 1.9;
      const lvlY = (l) => (l - 1.5) * 0.62;
      const lvlZ = (l) => (1.5 - l) * 0.14;

      const nodeGeo = track(new THREE.BoxGeometry(0.14, 0.14, 0.14));
      const levelColors = [0x38bdf8, 0x22d3ee, 0x34d399, 0x818cf8];

      // Draw all tower nodes & dim base express-lane rails
      d.columns.forEach((col, cIdx) => {
        const x = colX(cIdx);
        for (let lvl = 0; lvl < col.height; lvl += 1) {
          const pos = new THREE.Vector3(x, lvlY(lvl), lvlZ(lvl));
          const isTarget = !col.isHead && col.key === d.targetKey;
          const isLanded = cIdx === d.landedIdx && lvl === 0;
          const hex = isTarget ? 0xfacc15 : isLanded ? 0x34d399 : col.isHead ? 0xc084fc : levelColors[lvl];
          const mat = track(
            new THREE.MeshStandardMaterial({
              color: hex,
              emissive: hex,
              emissiveIntensity: isTarget || isLanded ? 0.78 : 0.3,
              roughness: 0.24,
            })
          );
          const mesh = new THREE.Mesh(nodeGeo, mat);
          mesh.position.copy(pos);
          mesh.userData = { isStructureBody: true, key: col.key, level: lvl };
          group.add(mesh);
          if (interactive && lvl === 0) hitTargets.push(mesh);
          animItems.push({ mesh, mat, baseScale: 1.0, stepIndex: cIdx % 8, baseEmissive: mat.emissiveIntensity });

          // Vertical link within column
          if (lvl > 0) {
            addLineSegment(
              group,
              new THREE.Vector3(x, lvlY(lvl - 1), lvlZ(lvl - 1)),
              pos,
              0x475569,
              0.42,
              track
            );
          }
          // Forward pointer rail
          const nextIdx = d.forward[cIdx][lvl];
          if (nextIdx !== -1) {
            addLineSegment(
              group,
              pos,
              new THREE.Vector3(colX(nextIdx), lvlY(lvl), lvlZ(lvl)),
              levelColors[lvl],
              0.32,
              track
            );
          }
        }

        // Bottom key label (every 2nd key or landed/target key to avoid clutter)
        if (col.isHead || cIdx % 2 === 1 || cIdx === d.landedIdx || col.key === d.targetKey) {
          const sp = createSubBloomLabel(col.label, {
            color: col.key === d.targetKey ? '#fde68a' : '#dce6f2',
            scale: 0.12,
            track,
            compact: true,
            texCache,
          });
          if (sp) {
            sp.position.set(x, lvlY(0) - 0.25, lvlZ(0));
            group.add(sp);
          }
        }
      });

      // Illuminated Golden Staircase Search Path
      skipPathPts = [];
      for (const hop of d.searchPath) {
        const pA = new THREE.Vector3(colX(hop.fromIdx), lvlY(hop.level), lvlZ(hop.level) + 0.05);
        const pB =
          hop.action === 'forward'
            ? new THREE.Vector3(colX(hop.toIdx), lvlY(hop.level), lvlZ(hop.level) + 0.05)
            : new THREE.Vector3(colX(hop.fromIdx), lvlY(hop.toLevel), lvlZ(hop.toLevel) + 0.05);
        const curve = new THREE.LineCurve3(pA, pB);
        const tube = new THREE.Mesh(
          track(new THREE.TubeGeometry(curve, 6, 0.032, 7, false)),
          track(
            new THREE.MeshStandardMaterial({
              color: 0xfacc15,
              emissive: 0xfacc15,
              emissiveIntensity: 0.8,
            })
          )
        );
        tube.raycast = () => {};
        group.add(tube);
        skipPathPts.push(...curve.getPoints(8));
      }

      if (skipPathPts.length > 2) {
        skipTracer = new THREE.Mesh(
          track(new THREE.SphereGeometry(0.08, 14, 12)),
          track(new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfacc15, emissiveIntensity: 0.92 }))
        );
        skipTracer.position.copy(skipPathPts[0]);
        skipTracer.raycast = () => {};
        group.add(skipTracer);
      }
    }

    // ========================================================================
    // 4. Circular 3D Bloom Filter Bit-Ring & Glowing k Hash Arcs
    // ========================================================================
    if (d.mode === 'bloom-filter') {
      const m = d.bitSize;
      const R = 1.34;
      const querySet = new Set(d.queryIndices);
      const tileGeo = track(new THREE.BoxGeometry(0.22, 0.16, 0.22));
      const bitPos = [];

      d.bits.forEach((bit, idx) => {
        const ang = (idx / m) * Math.PI * 2 - Math.PI / 2;
        const x = R * Math.cos(ang);
        const z = R * Math.sin(ang);
        const pos = new THREE.Vector3(x, -0.35, z);
        bitPos.push(pos);

        const isQueried = querySet.has(idx);
        const isCollision = bit.setBy.length > 1;
        let col = bit.value === 1 ? 0x22d3ee : 0x1e293b;
        if (isCollision) col = 0xc084fc;
        if (isQueried) col = bit.value === 1 ? 0x34d399 : 0xf43f5e;

        const mat = track(
          new THREE.MeshStandardMaterial({
            color: col,
            emissive: col,
            emissiveIntensity: isQueried ? 0.84 : bit.value === 1 ? 0.48 : 0.12,
            roughness: 0.25,
          })
        );
        const mesh = new THREE.Mesh(tileGeo, mat);
        mesh.position.copy(pos);
        mesh.rotation.y = -ang;
        mesh.scale.y = bit.value === 1 ? 1.55 : 0.75;
        mesh.userData = { isStructureBody: true, bitIndex: idx, value: bit.value };
        group.add(mesh);
        if (interactive) hitTargets.push(mesh);
        animItems.push({ mesh, mat, baseScale: 1.0, isBloomBit: true, baseSy: mesh.scale.y, stepIndex: idx % 6, baseEmissive: mat.emissiveIntensity });

        if (isQueried || idx % 4 === 0) {
          const sp = createSubBloomLabel(`${idx}:${bit.value}`, {
            color: isQueried ? '#fde68a' : '#94a3b8',
            scale: 0.115,
            track,
            compact: true,
            texCache,
          });
          if (sp) {
            sp.position.set(x * 1.22, -0.32, z * 1.22);
            group.add(sp);
          }
        }
      });

      // Elevated Query Hub Orb + k glowing hash arcs into queried bit slots
      const hubPos = new THREE.Vector3(0, 0.78, 0);
      const hubCol = d.verdict.startsWith('True Positive')
        ? 0x34d399
        : d.verdict.startsWith('False Positive')
          ? 0xf59e0b
          : 0xf43f5e;
      const hubMat = track(
        new THREE.MeshStandardMaterial({
          color: hubCol,
          emissive: hubCol,
          emissiveIntensity: 0.75,
          roughness: 0.2,
        })
      );
      const hub = new THREE.Mesh(track(new THREE.OctahedronGeometry(0.2, 0)), hubMat);
      hub.position.copy(hubPos);
      hub.userData = { isStructureBody: true, queryWord: d.queryWord };
      group.add(hub);
      if (interactive) hitTargets.push(hub);

      const qLbl = createSubBloomLabel(`"${d.queryWord}"`, { color: '#fde68a', scale: 0.165, track, texCache });
      if (qLbl) {
        qLbl.position.set(0, 1.16, 0);
        group.add(qLbl);
      }

      d.queryBitStates.forEach((qs, i) => {
        const target = bitPos[qs.index];
        if (!target) return;
        const mid = new THREE.Vector3(target.x * 0.5, 0.62 + i * 0.12, target.z * 0.5);
        const curve = new THREE.QuadraticBezierCurve3(hubPos, mid, target.clone().add(new THREE.Vector3(0, 0.16, 0)));
        const arcCol = qs.isSet ? 0x34d399 : 0xf43f5e;
        const tube = new THREE.Mesh(
          track(new THREE.TubeGeometry(curve, 20, 0.024, 8, false)),
          track(
            new THREE.MeshStandardMaterial({
              color: arcCol,
              emissive: arcCol,
              emissiveIntensity: 0.78,
            })
          )
        );
        tube.raycast = () => {};
        group.add(tube);
      });
    }

    // ========================================================================
    // 5. 3D HyperLogLog Register Bar Crown (m = 16)
    // ========================================================================
    if (d.mode === 'hyperloglog-sketch') {
      crownGroup = new THREE.Group();
      group.add(crownGroup);

      const m = d.registerCount;
      const R = 1.24;
      const maxRho = Math.max(4, d.maxRho);

      // Ring base pedestal
      const ringBase = new THREE.Mesh(
        track(new THREE.TorusGeometry(R, 0.04, 10, 48)),
        track(new THREE.MeshStandardMaterial({ color: 0x1e293b, emissive: 0x0f172a, emissiveIntensity: 0.35 }))
      );
      ringBase.rotation.x = Math.PI / 2;
      ringBase.position.y = -0.82;
      ringBase.raycast = () => {};
      crownGroup.add(ringBase);

      d.registers.forEach((rho, idx) => {
        const ang = (idx / m) * Math.PI * 2;
        const x = R * Math.cos(ang);
        const z = R * Math.sin(ang);
        const h = Math.max(0.12, (rho / maxRho) * 1.65);
        const ratio = rho / maxRho;
        const col = new THREE.Color().setHSL(0.52 - ratio * 0.38, 0.85, 0.55);

        const mat = track(
          new THREE.MeshStandardMaterial({
            color: col,
            emissive: col,
            emissiveIntensity: 0.4 + ratio * 0.42,
            roughness: 0.22,
            metalness: 0.25,
          })
        );
        const bar = new THREE.Mesh(track(new THREE.BoxGeometry(0.18, h, 0.18)), mat);
        bar.position.set(x, -0.82 + h / 2, z);
        bar.rotation.y = -ang;
        bar.userData = { isStructureBody: true, registerIndex: idx, rho };
        crownGroup.add(bar);
        if (interactive) hitTargets.push(bar);
        animItems.push({ mesh: bar, mat, baseScale: 1.0, isBloomBit: true, baseSy: 1.0, stepIndex: idx, baseEmissive: mat.emissiveIntensity });

        const sp = createSubBloomLabel(`ρ=${rho}`, {
          color: ratio > 0.7 ? '#fde68a' : '#dce6f2',
          scale: 0.12,
          track,
          compact: true,
          texCache,
        });
        if (sp) {
          sp.position.set(x, -0.82 + h + 0.18, z);
          crownGroup.add(sp);
        }
      });

      // Central harmonic-mean estimator spire & halo
      const estRatio = Math.min(1.15, d.estimate / Math.max(1, d.trueCardinality));
      const spireH = 0.85 * estRatio;
      const spireMat = track(
        new THREE.MeshStandardMaterial({
          color: 0xfacc15,
          emissive: 0xf59e0b,
          emissiveIntensity: 0.62,
          roughness: 0.2,
        })
      );
      const spire = new THREE.Mesh(track(new THREE.CylinderGeometry(0.12, 0.22, spireH, 16)), spireMat);
      spire.position.set(0, -0.82 + spireH / 2, 0);
      spire.userData = { isStructureBody: true, estimate: d.estimate };
      crownGroup.add(spire);
      if (interactive) hitTargets.push(spire);

      const estLbl = createSubBloomLabel(`n̂=${Math.round(d.estimate)} (N=${d.trueCardinality})`, {
        color: '#fde68a',
        scale: 0.16,
        track,
        texCache,
      });
      if (estLbl) {
        estLbl.position.set(0, 1.18, 0);
        group.add(estLbl);
      }
    }

    return {
      group,
      hitTargets,
      updateVisuals({ elapsedTime = 0, activeRow = -1, pulseEnergy = 0 } = {}) {
        for (const item of animItems) {
          const isHot = activeRow >= 0 && item.stepIndex === activeRow;
          if (item.isBloomBit) {
            item.mesh.scale.y = item.baseSy * (isHot ? 1.25 : 1.0);
          } else {
            const s = item.baseScale * (isHot ? 1.3 : 1.0 + Math.sin(elapsedTime * 2.2 + item.stepIndex) * 0.03);
            item.mesh.scale.setScalar(s);
          }
          item.mat.emissiveIntensity = (isHot ? 1.08 : item.baseEmissive) + pulseEnergy * 0.26;
        }

        if (queryBoxMesh) {
          queryBoxMesh.material.opacity = 0.13 + 0.06 * Math.sin(elapsedTime * 2.4) + pulseEnergy * 0.08;
        }

        if (nnSphereMesh) {
          nnSphereMesh.rotation.y = elapsedTime * 0.35;
        }

        if (skipTracer && skipPathPts.length > 2) {
          const u = ((elapsedTime * 0.22) % 1) * (skipPathPts.length - 1);
          const idx = Math.floor(u);
          const frac = u - idx;
          skipTracer.position.lerpVectors(
            skipPathPts[idx],
            skipPathPts[Math.min(skipPathPts.length - 1, idx + 1)],
            frac
          );
        }

        if (crownGroup) {
          crownGroup.rotation.y = elapsedTime * 0.14;
        }
      },
      dispose() {
        for (const r of disposables) r.dispose();
      },
    };
  },
};
