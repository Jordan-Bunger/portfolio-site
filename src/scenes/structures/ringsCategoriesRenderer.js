/**
 * P8.6 Wave 2 3D Renderer: Rings, Fields, Vector Spaces & Categories
 * - Tracks and disposes all geometries, materials, and canvas textures in dispose().
 * - All 3D canvas text sprites are calibrated strictly below UnrealBloomPass 0.85 threshold
 *   (color: new THREE.Color(0.8, 0.82, 0.84), raycast = () => {}).
 */

import * as THREE from 'three';
import { RINGS_CATEGORIES_PLUGIN_ID } from '../../math/structures/ringsCategoriesPlugin.js';

const ORBIT_PALETTE = [
  0xf59e0b, // amber
  0x38bdf8, // sky
  0xf97316, // orange
  0x34d399, // emerald
  0xc084fc, // violet
  0xec4899, // pink
  0x22d3ee, // cyan
];

function createSubBloomLabel(
  text,
  { color = '#dce6f2', scale = 0.16, track, compact = false, texCache = null }
) {
  if (typeof document === 'undefined') return null;
  const labelText = String(text).slice(0, 14);
  const cacheKey = texCache ? `${labelText}|${color}|${compact ? 1 : 0}` : null;
  let tex = cacheKey ? texCache.get(cacheKey) : null;
  if (!tex) {
    const w = compact ? 144 : 256;
    const h = compact ? 48 : 80;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, w, h);
      ctx.font = compact
        ? '800 22px ui-monospace, SFMono-Regular, Menlo, Consolas, sans-serif'
        : '800 34px ui-monospace, SFMono-Regular, Menlo, Consolas, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.lineWidth = compact ? 5 : 8;
      ctx.strokeStyle = 'rgba(4, 8, 18, 0.94)';
      ctx.strokeText(labelText, w / 2, h / 2, w - 14);
      ctx.fillStyle = color;
      ctx.fillText(labelText, w / 2, h / 2, w - 14);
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
  sp.scale.set(scale * (compact ? 2.7 : 3.1), scale, 1);
  sp.raycast = () => {};
  return sp;
}

function buildArrowTube(parent, pA, pB, { color, radius = 0.022, bend = 0.16, coneGeo, track, label = null, texCache = null }) {
  const edgeColor = new THREE.Color(color || '#38bdf8');
  const dir = new THREE.Vector3().subVectors(pB, pA);
  const len = dir.length();
  if (len < 1e-4) return null;

  const mid = new THREE.Vector3().addVectors(pA, pB).multiplyScalar(0.5);
  const unitDir = dir.clone().divideScalar(len);
  const perp = new THREE.Vector3(-unitDir.y, unitDir.x, 0.35);
  if (perp.lengthSq() < 1e-4) perp.set(0, 0, 1);
  perp.normalize();
  mid.addScaledVector(perp, bend);

  // Pull endpoints slightly inward so arrows meet node surfaces cleanly
  const start = pA.clone().addScaledVector(unitDir, Math.min(0.14, len * 0.16));
  const end = pB.clone().addScaledVector(unitDir, -Math.min(0.16, len * 0.18));
  const curve = new THREE.QuadraticBezierCurve3(start, mid, end);

  const tubeMat = track(
    new THREE.MeshStandardMaterial({
      color: edgeColor,
      emissive: edgeColor,
      emissiveIntensity: 0.42,
      roughness: 0.24,
      metalness: 0.2,
    })
  );
  const tube = new THREE.Mesh(track(new THREE.TubeGeometry(curve, 18, radius, 8, false)), tubeMat);
  tube.raycast = () => {};
  parent.add(tube);

  const tip = curve.getPoint(0.92);
  const tan = curve.getTangent(0.92).normalize();
  const coneMat = track(
    new THREE.MeshStandardMaterial({
      color: edgeColor,
      emissive: edgeColor,
      emissiveIntensity: 0.55,
      roughness: 0.2,
    })
  );
  const arrow = new THREE.Mesh(coneGeo, coneMat);
  arrow.position.copy(tip);
  arrow.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tan);
  arrow.raycast = () => {};
  parent.add(arrow);

  if (label) {
    const sp = createSubBloomLabel(label, {
      color: '#e2e8f0',
      scale: 0.13,
      track,
      compact: true,
      texCache,
    });
    if (sp) {
      sp.position.copy(curve.getPoint(0.5)).addScaledVector(perp, 0.12);
      parent.add(sp);
    }
  }

  return { tubeMat, coneMat, curve };
}

function buildSurfaceMeshFromGrid(grid, track, material) {
  const rows = grid.length;
  const cols = grid[0]?.length || 0;
  const positions = [];
  const indices = [];

  for (let i = 0; i < rows; i += 1) {
    for (let j = 0; j < cols; j += 1) {
      const p = grid[i][j];
      positions.push(p[0], p[1], p[2]);
    }
  }
  for (let i = 0; i < rows - 1; i += 1) {
    for (let j = 0; j < cols - 1; j += 1) {
      const a = i * cols + j;
      const b = a + 1;
      const c = (i + 1) * cols + j;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = track(new THREE.BufferGeometry());
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, material);
  return mesh;
}

export const ringsCategoriesRenderer = {
  structureId: RINGS_CATEGORIES_PLUGIN_ID,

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

    const nodeRefs = [];
    const tableCubes = [];
    const pulseMaterials = [];
    const spinRings = [];

    const sphereGeo = track(new THREE.SphereGeometry(1, 20, 18));
    const coneGeo = track(new THREE.ConeGeometry(0.056, 0.16, 10));
    const haloGeo = track(new THREE.TorusGeometry(0.185, 0.017, 8, 28));

    // ========================================================================
    // 1. Modular Ring ℤ/nℤ (Ring Orbit / Multiplication Table / Ideal Lattice)
    // ========================================================================
    if (d.mode === 'ring-zn') {
      const viewMode = d.viewMode || 'ring-orbit';

      if (viewMode === 'mul-table') {
        const tableGroup = new THREE.Group();
        tableGroup.rotation.x = -0.32;
        group.add(tableGroup);

        const n = Math.min(d.n, 16);
        const spacing = Math.min(0.38, 3.15 / Math.max(1, n));
        const half = ((n - 1) * spacing) / 2;
        const cubeGeo = track(new THREE.BoxGeometry(spacing * 0.78, spacing * 0.78, spacing * 0.5));
        const showCellText = n <= 9;

        for (let r = 0; r < n; r += 1) {
          for (let c = 0; c < n; c += 1) {
            const val = d.mulTable[r][c];
            const isZeroDivCell = val === 0 && r > 0 && c > 0;
            const isUnitPair = val === 1;
            const color = isZeroDivCell
              ? new THREE.Color(0xf43f5e)
              : isUnitPair
              ? new THREE.Color(0xf59e0b)
              : new THREE.Color().setHSL((val / n) * 0.78 + 0.05, 0.72, 0.5);
            const hFactor = isZeroDivCell ? 1.45 : isUnitPair ? 1.35 : 0.65 + (val / n) * 0.55;

            const mat = track(
              new THREE.MeshStandardMaterial({
                color,
                emissive: color,
                emissiveIntensity: isZeroDivCell ? 0.68 : isUnitPair ? 0.58 : 0.24,
                roughness: 0.24,
                metalness: 0.22,
              })
            );
            const cell = new THREE.Mesh(cubeGeo, mat);
            const cx = c * spacing - half;
            const cy = half - r * spacing;
            cell.position.set(cx, cy, (hFactor - 1) * 0.14);
            cell.scale.set(1, 1, hFactor);
            cell.userData = { isStructureBody: true, rowIndex: r, colIndex: c, val };
            tableGroup.add(cell);
            if (interactive) hitTargets.push(cell);
            tableCubes.push({
              mesh: cell,
              mat,
              rowIndex: r,
              colIndex: c,
              val,
              baseZ: cell.position.z,
              baseEmissive: mat.emissiveIntensity,
            });

            if (showCellText) {
              const lbl = createSubBloomLabel(String(val), {
                color: isZeroDivCell ? '#fecdd3' : isUnitPair ? '#fde68a' : '#dce6f2',
                scale: spacing * 0.34,
                track,
                compact: true,
                texCache,
              });
              if (lbl) {
                lbl.position.set(cx, cy, cell.position.z + spacing * 0.32 * hFactor + 0.05);
                tableGroup.add(lbl);
              }
            }
          }

          if (n <= 12) {
            const hdrR = createSubBloomLabel(String(r), {
              color: '#fb923c',
              scale: spacing * 0.38,
              track,
              compact: true,
              texCache,
            });
            if (hdrR) {
              hdrR.position.set(-half - spacing * 0.85, half - r * spacing, 0.08);
              tableGroup.add(hdrR);
            }
            const hdrC = createSubBloomLabel(String(r), {
              color: '#38bdf8',
              scale: spacing * 0.38,
              track,
              compact: true,
              texCache,
            });
            if (hdrC) {
              hdrC.position.set(r * spacing - half, half + spacing * 0.82, 0.08);
              tableGroup.add(hdrC);
            }
          }
        }
      } else if (viewMode === 'ideal-lattice') {
        const ideals = d.principalIdeals || [];
        const posVecs = ideals.map((id) => new THREE.Vector3(...id.pos));

        for (const cov of d.idealCovers || []) {
          const pA = posVecs[cov.from];
          const pB = posVecs[cov.to];
          if (!pA || !pB) continue;
          buildArrowTube(group, pA, pB, {
            color: '#38bdf8',
            radius: 0.02,
            bend: 0.06,
            coneGeo,
            track,
            label: `÷${cov.primeStep}`,
            texCache,
          });
        }

        ideals.forEach((ideal, idx) => {
          const color = ideal.isMaximal
            ? 0xf59e0b
            : ideal.generator === 1
            ? 0x38bdf8
            : ideal.generator === d.n
            ? 0x94a3b8
            : 0xc084fc;
          const r = 0.11 + (ideal.order / Math.max(1, d.n)) * 0.095;
          const mat = track(
            new THREE.MeshStandardMaterial({
              color,
              emissive: color,
              emissiveIntensity: ideal.isMaximal ? 0.58 : 0.34,
              roughness: 0.22,
              metalness: 0.25,
            })
          );
          const mesh = new THREE.Mesh(sphereGeo, mat);
          mesh.scale.setScalar(r);
          mesh.position.copy(posVecs[idx]);
          mesh.userData = { isStructureBody: true, idealIndex: idx };
          group.add(mesh);
          if (interactive) hitTargets.push(mesh);
          nodeRefs.push({ mesh, mat, baseR: r, index: idx, baseEmissive: mat.emissiveIntensity });

          if (ideal.isMaximal) {
            const halo = new THREE.Mesh(
              haloGeo,
              track(new THREE.MeshBasicMaterial({ color: 0xfde68a, transparent: true, opacity: 0.78 }))
            );
            halo.position.copy(posVecs[idx]);
            halo.scale.setScalar(r / 0.14);
            halo.raycast = () => {};
            group.add(halo);
            spinRings.push(halo);
          }

          const sp = createSubBloomLabel(`${ideal.label} [${ideal.order}]`, {
            color: ideal.isMaximal ? '#fde68a' : '#dce6f2',
            scale: 0.15,
            track,
            texCache,
          });
          if (sp) {
            sp.position.copy(posVecs[idx]).add(new THREE.Vector3(0, r + 0.16, 0));
            group.add(sp);
          }
        });
      } else {
        // Default: 'ring-orbit' (Units outer golden ring + crimson zero-divisor chords)
        const unitRing = new THREE.Mesh(
          track(new THREE.TorusGeometry(1.56, 0.012, 8, 64)),
          track(new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.38 }))
        );
        unitRing.position.z = 0.16;
        unitRing.raycast = () => {};
        group.add(unitRing);

        const zdRing = new THREE.Mesh(
          track(new THREE.TorusGeometry(1.18, 0.01, 8, 48)),
          track(new THREE.MeshBasicMaterial({ color: 0xf43f5e, transparent: true, opacity: 0.28 }))
        );
        zdRing.position.z = -0.18;
        zdRing.raycast = () => {};
        group.add(zdRing);

        const posVecs = d.elements.map((el) => new THREE.Vector3(...el.pos));

        // Crimson chords for every zero-divisor pair a*b ≡ 0 (mod n)
        for (const [a, b] of d.zeroDivisorPairs || []) {
          const pA = posVecs[a];
          const pB = posVecs[b];
          if (!pA || !pB) continue;
          if (a === b) {
            // Self-annihilating element (a^2 ≡ 0) -> crimson loop ring
            const loop = new THREE.Mesh(
              track(new THREE.TorusGeometry(0.19, 0.016, 8, 24)),
              track(
                new THREE.MeshStandardMaterial({
                  color: 0xf43f5e,
                  emissive: 0xf43f5e,
                  emissiveIntensity: 0.65,
                })
              )
            );
            loop.position.copy(pA);
            loop.raycast = () => {};
            group.add(loop);
            spinRings.push(loop);
            continue;
          }
          const mid = new THREE.Vector3().addVectors(pA, pB).multiplyScalar(0.5);
          mid.z -= 0.28;
          const curve = new THREE.QuadraticBezierCurve3(pA, mid, pB);
          const chordMat = track(
            new THREE.MeshStandardMaterial({
              color: 0xf43f5e,
              emissive: 0xf43f5e,
              emissiveIntensity: 0.56,
              roughness: 0.25,
            })
          );
          const tube = new THREE.Mesh(track(new THREE.TubeGeometry(curve, 16, 0.02, 8, false)), chordMat);
          tube.raycast = () => {};
          group.add(tube);
          pulseMaterials.push({ mat: chordMat, base: 0.56 });
        }

        // Subtle emerald chords connecting multiplicative unit inverse pairs a <-> a^-1
        const seenInv = new Set();
        for (const u of d.units || []) {
          const inv = d.unitInverses[u];
          if (!inv || inv === u) continue;
          const key = `${Math.min(u, inv)}-${Math.max(u, inv)}`;
          if (seenInv.has(key)) continue;
          seenInv.add(key);
          const mid = new THREE.Vector3().addVectors(posVecs[u], posVecs[inv]).multiplyScalar(0.5);
          mid.z += 0.34;
          const curve = new THREE.QuadraticBezierCurve3(posVecs[u], mid, posVecs[inv]);
          const line = new THREE.Line(
            track(new THREE.BufferGeometry().setFromPoints(curve.getPoints(16))),
            track(new THREE.LineBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.55 }))
          );
          line.raycast = () => {};
          group.add(line);
        }

        // Element nodes
        d.elements.forEach((el, idx) => {
          const color = el.isZero
            ? 0x94a3b8
            : el.isUnit
            ? 0xf59e0b
            : el.isNilpotent
            ? 0xc084fc
            : 0xf43f5e;
          const r = el.isZero || el.isOne ? 0.14 : el.isUnit ? 0.12 : 0.108;
          const mat = track(
            new THREE.MeshStandardMaterial({
              color,
              emissive: color,
              emissiveIntensity: el.isUnit ? 0.52 : 0.38,
              roughness: 0.22,
              metalness: 0.26,
            })
          );
          const mesh = new THREE.Mesh(sphereGeo, mat);
          mesh.scale.setScalar(r);
          mesh.position.copy(posVecs[idx]);
          mesh.userData = { isStructureBody: true, elementIndex: idx };
          group.add(mesh);
          if (interactive) hitTargets.push(mesh);
          nodeRefs.push({ mesh, mat, baseR: r, index: idx, baseEmissive: mat.emissiveIntensity });

          if (el.isNilpotent && !el.isZero) {
            const halo = new THREE.Mesh(
              haloGeo,
              track(new THREE.MeshBasicMaterial({ color: 0xc084fc, transparent: true, opacity: 0.8 }))
            );
            halo.position.copy(posVecs[idx]);
            halo.raycast = () => {};
            group.add(halo);
            spinRings.push(halo);
          }

          const sp = createSubBloomLabel(el.label, {
            color: el.isUnit ? '#fde68a' : el.isZeroDivisor ? '#fecdd3' : '#dce6f2',
            scale: d.n > 12 ? 0.13 : 0.155,
            track,
            compact: true,
            texCache,
          });
          if (sp) {
            sp.position.copy(posVecs[idx]).add(new THREE.Vector3(0, r + 0.13, 0));
            group.add(sp);
          }
        });
      }
    }

    // ========================================================================
    // 2. Prime Galois Field 𝔽_p (Discrete-Log Golden Spiral)
    // ========================================================================
    else if (d.mode === 'field-gf-p') {
      const posVecs = d.elements.map((el) => new THREE.Vector3(...el.pos));

      // Smooth golden spiral tube connecting g^0 -> g^1 -> ... -> g^(p-2) -> g^0
      const spiralPts = d.expTable.map((val) => posVecs[val].clone());
      if (spiralPts.length >= 2) {
        const spiralCurve = new THREE.CatmullRomCurve3(spiralPts, false);
        const spiralMat = track(
          new THREE.MeshStandardMaterial({
            color: 0xf59e0b,
            emissive: 0xf97316,
            emissiveIntensity: 0.5,
            roughness: 0.22,
          })
        );
        const spiralTube = new THREE.Mesh(
          track(new THREE.TubeGeometry(spiralCurve, Math.max(36, spiralPts.length * 10), 0.022, 8, false)),
          spiralMat
        );
        spiralTube.raycast = () => {};
        group.add(spiralTube);
        pulseMaterials.push({ mat: spiralMat, base: 0.5 });

        // Directional arrowheads along each discrete-log step
        for (let k = 0; k < d.expTable.length - 1; k += 1) {
          const pA = posVecs[d.expTable[k]];
          const pB = posVecs[d.expTable[k + 1]];
          const mid = new THREE.Vector3().addVectors(pA, pB).multiplyScalar(0.5);
          const dir = new THREE.Vector3().subVectors(pB, pA).normalize();
          const arrow = new THREE.Mesh(
            coneGeo,
            track(
              new THREE.MeshStandardMaterial({
                color: 0xfbbf24,
                emissive: 0xf59e0b,
                emissiveIntensity: 0.5,
              })
            )
          );
          arrow.scale.setScalar(0.8);
          arrow.position.copy(mid);
          arrow.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
          arrow.raycast = () => {};
          group.add(arrow);
        }

        // Closing return line from g^(p-2) back to 1
        const closeCurve = new THREE.QuadraticBezierCurve3(
          spiralPts[spiralPts.length - 1],
          new THREE.Vector3(0, 0, 0.9),
          spiralPts[0]
        );
        const closeLine = new THREE.Line(
          track(new THREE.BufferGeometry().setFromPoints(closeCurve.getPoints(20))),
          track(new THREE.LineBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.45 }))
        );
        closeLine.raycast = () => {};
        group.add(closeLine);
      }

      // Inverse chords a <-> a^-1
      const seenInv = new Set();
      for (let a = 1; a < d.p; a += 1) {
        const inv = d.inverses[a];
        if (!inv || inv === a) continue;
        const key = `${Math.min(a, inv)}-${Math.max(a, inv)}`;
        if (seenInv.has(key)) continue;
        seenInv.add(key);
        const line = new THREE.Line(
          track(new THREE.BufferGeometry().setFromPoints([posVecs[a], posVecs[inv]])),
          track(new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.34 }))
        );
        line.raycast = () => {};
        group.add(line);
      }

      d.elements.forEach((el, idx) => {
        const color =
          el.id === 0
            ? 0x64748b
            : el.id === d.primitiveRoot
            ? 0xf97316
            : el.isQR
            ? 0x38bdf8
            : 0xc084fc;
        const r = el.id === d.primitiveRoot ? 0.145 : el.id === 1 ? 0.135 : 0.115;
        const mat = track(
          new THREE.MeshStandardMaterial({
            color,
            emissive: color,
            emissiveIntensity: el.id === d.primitiveRoot ? 0.64 : 0.38,
            roughness: 0.22,
            metalness: 0.25,
          })
        );
        const mesh = new THREE.Mesh(sphereGeo, mat);
        mesh.scale.setScalar(r);
        mesh.position.copy(posVecs[idx]);
        mesh.userData = { isStructureBody: true, elementIndex: idx };
        group.add(mesh);
        if (interactive) hitTargets.push(mesh);
        nodeRefs.push({ mesh, mat, baseR: r, index: idx, baseEmissive: mat.emissiveIntensity });

        if (el.isPrimitive) {
          const halo = new THREE.Mesh(
            haloGeo,
            track(new THREE.MeshBasicMaterial({ color: 0xfde68a, transparent: true, opacity: 0.8 }))
          );
          halo.position.copy(posVecs[idx]);
          halo.raycast = () => {};
          group.add(halo);
          spinRings.push(halo);
        }

        const labelText = el.id === 0 ? '0' : `${el.label} (${d.primitiveRoot}^${el.dlog})`;
        const sp = createSubBloomLabel(labelText, {
          color: el.id === d.primitiveRoot ? '#fde68a' : el.isQR ? '#bae6fd' : '#e9d5ff',
          scale: d.p > 10 ? 0.125 : 0.145,
          track,
          compact: true,
          texCache,
        });
        if (sp) {
          sp.position.copy(posVecs[idx]).add(new THREE.Vector3(0, r + 0.13, 0));
          group.add(sp);
        }
      });
    }

    // ========================================================================
    // 3. Extension Field 𝔽_{p^k} (3D Polynomial Cube / Grid + Frobenius Orbits)
    // ========================================================================
    else if (d.mode === 'field-gf-pn') {
      const posVecs = d.elements.map((el) => new THREE.Vector3(...el.pos));

      // Coefficient cube/grid lattice wireframe
      for (const [u, v] of d.latticeEdges || []) {
        const line = new THREE.Line(
          track(new THREE.BufferGeometry().setFromPoints([posVecs[u], posVecs[v]])),
          track(new THREE.LineBasicMaterial({ color: 0x475569, transparent: true, opacity: 0.42 }))
        );
        line.raycast = () => {};
        group.add(line);
      }

      // Frobenius Automorphism φ(a) = a^p Orbit Rings & Directed Arrows
      d.frobeniusOrbits.forEach((orbit, orbIdx) => {
        const orbColor = ORBIT_PALETTE[orbIdx % ORBIT_PALETTE.length];
        if (orbit.length === 1) {
          const p = posVecs[orbit[0]];
          const ring = new THREE.Mesh(
            haloGeo,
            track(new THREE.MeshBasicMaterial({ color: 0xfde68a, transparent: true, opacity: 0.78 }))
          );
          ring.position.copy(p);
          ring.raycast = () => {};
          group.add(ring);
          spinRings.push(ring);
        } else {
          for (let i = 0; i < orbit.length; i += 1) {
            const fromIdx = orbit[i];
            const toIdx = orbit[(i + 1) % orbit.length];
            const built = buildArrowTube(group, posVecs[fromIdx], posVecs[toIdx], {
              color: orbColor,
              radius: 0.024,
              bend: orbit.length === 2 ? 0.28 : 0.14,
              coneGeo,
              track,
            });
            if (built?.tubeMat) pulseMaterials.push({ mat: built.tubeMat, base: 0.45 });
          }
        }
      });

      d.elements.forEach((el, idx) => {
        const color = el.isFixedUnderFrobenius
          ? 0xf59e0b
          : ORBIT_PALETTE[el.orbitIndex % ORBIT_PALETTE.length];
        const r = el.isPrimitive ? 0.145 : el.isFixedUnderFrobenius ? 0.13 : 0.118;
        const mat = track(
          new THREE.MeshStandardMaterial({
            color,
            emissive: color,
            emissiveIntensity: el.isPrimitive ? 0.62 : 0.4,
            roughness: 0.2,
            metalness: 0.28,
          })
        );
        const mesh = new THREE.Mesh(sphereGeo, mat);
        mesh.scale.setScalar(r);
        mesh.position.copy(posVecs[idx]);
        mesh.userData = { isStructureBody: true, elementIndex: idx };
        group.add(mesh);
        if (interactive) hitTargets.push(mesh);
        nodeRefs.push({ mesh, mat, baseR: r, index: idx, baseEmissive: mat.emissiveIntensity });

        const sp = createSubBloomLabel(el.label, {
          color: el.isFixedUnderFrobenius ? '#fde68a' : '#dce6f2',
          scale: 0.15,
          track,
          compact: true,
          texCache,
        });
        if (sp) {
          sp.position.copy(posVecs[idx]).add(new THREE.Vector3(0, r + 0.15, 0));
          group.add(sp);
        }
      });
    }

    // ========================================================================
    // 4. ℝ³ Linear Operator & SVD Ellipsoid
    // ========================================================================
    else if (d.mode === 'vector-space-r3') {
      // Reference wireframe unit sphere S²
      const unitSphereMat = track(
        new THREE.MeshBasicMaterial({
          color: 0x64748b,
          wireframe: true,
          transparent: true,
          opacity: 0.24,
        })
      );
      const unitSphere = new THREE.Mesh(track(new THREE.SphereGeometry(1, 20, 14)), unitSphereMat);
      unitSphere.raycast = () => {};
      group.add(unitSphere);

      // Deformed SVD Ellipsoid A(S²) translucent glowing shell + wireframe ribs
      const ellipMat = track(
        new THREE.MeshStandardMaterial({
          color: d.det < -1e-5 ? 0xec4899 : d.rank < 3 ? 0xf59e0b : 0xf97316,
          emissive: d.det < -1e-5 ? 0xbe185d : 0xea580c,
          emissiveIntensity: 0.34,
          roughness: 0.22,
          metalness: 0.18,
          transparent: true,
          opacity: 0.42,
          side: THREE.DoubleSide,
        })
      );
      const ellipMesh = buildSurfaceMeshFromGrid(d.ellipsoidGrid, track, ellipMat);
      ellipMesh.userData = { isStructureBody: true, part: 'ellipsoid' };
      group.add(ellipMesh);
      if (interactive) hitTargets.push(ellipMesh);
      pulseMaterials.push({ mat: ellipMat, base: 0.34 });

      const ellipWireMat = track(
        new THREE.MeshBasicMaterial({
          color: 0xfdba74,
          wireframe: true,
          transparent: true,
          opacity: 0.26,
        })
      );
      const ellipWire = buildSurfaceMeshFromGrid(d.ellipsoidGrid, track, ellipWireMat);
      ellipWire.raycast = () => {};
      group.add(ellipWire);

      // Principal SVD Image Axes (σ₁ u₁, σ₂ u₂, σ₃ u₃)
      const axisColors = ['#fb923c', '#38bdf8', '#34d399'];
      const origin = new THREE.Vector3(0, 0, 0);

      d.principalAxes.forEach((ax, idx) => {
        if (!ax.inKernel) {
          const tip = new THREE.Vector3(...ax.imageVector);
          const built = buildArrowTube(group, origin, tip, {
            color: axisColors[idx],
            radius: 0.032,
            bend: 0.0,
            coneGeo,
            track,
            label: `σ${idx + 1}=${ax.sigma.toFixed(2)}`,
            texCache,
          });
          if (built?.tubeMat) pulseMaterials.push({ mat: built.tubeMat, base: 0.5 });

          // Tip anchor sphere for hitTarget & beat pulse
          const tipMat = track(
            new THREE.MeshStandardMaterial({
              color: axisColors[idx],
              emissive: axisColors[idx],
              emissiveIntensity: 0.55,
            })
          );
          const tipNode = new THREE.Mesh(sphereGeo, tipMat);
          tipNode.scale.setScalar(0.085);
          tipNode.position.copy(tip);
          tipNode.userData = { isStructureBody: true, axisIndex: idx };
          group.add(tipNode);
          if (interactive) hitTargets.push(tipNode);
          nodeRefs.push({ mesh: tipNode, mat: tipMat, baseR: 0.085, index: idx, baseEmissive: 0.55 });
        } else {
          // Kernel direction: glowing crimson line through origin showing dim(ker A)
          const kv = new THREE.Vector3(...ax.rightVector).normalize();
          const kA = kv.clone().multiplyScalar(-1.75);
          const kB = kv.clone().multiplyScalar(1.75);
          const curve = new THREE.LineCurve3(kA, kB);
          const kerMat = track(
            new THREE.MeshStandardMaterial({
              color: 0xf43f5e,
              emissive: 0xf43f5e,
              emissiveIntensity: 0.72,
            })
          );
          const kerRod = new THREE.Mesh(track(new THREE.TubeGeometry(curve, 8, 0.028, 8, false)), kerMat);
          kerRod.raycast = () => {};
          group.add(kerRod);
          pulseMaterials.push({ mat: kerMat, base: 0.72 });

          const sp = createSubBloomLabel('ker(A)', {
            color: '#fecdd3',
            scale: 0.16,
            track,
            texCache,
          });
          if (sp) {
            sp.position.copy(kB).add(new THREE.Vector3(0, 0.14, 0));
            group.add(sp);
          }
        }
      });

      // Faint standard basis coordinate frame (e₁, e₂, e₃)
      const basisVecs = [
        [1.35, 0, 0],
        [0, 1.35, 0],
        [0, 0, 1.35],
      ];
      for (const bv of basisVecs) {
        const line = new THREE.Line(
          track(
            new THREE.BufferGeometry().setFromPoints([
              new THREE.Vector3(-bv[0], -bv[1], -bv[2]),
              new THREE.Vector3(bv[0], bv[1], bv[2]),
            ])
          ),
          track(new THREE.LineBasicMaterial({ color: 0x334155, transparent: true, opacity: 0.5 }))
        );
        line.raycast = () => {};
        group.add(line);
      }
    }

    // ========================================================================
    // 5 & 6. Category Square & Natural Transformation 2-Cell (F ⇒ G)
    // ========================================================================
    else {
      const posVecs = d.objects.map((o) => new THREE.Vector3(...o.pos));

      // Translucent glowing commutativity / naturality 2-cell sheet
      if (Array.isArray(d.twoCellQuad) && d.twoCellQuad.length === 4) {
        const [i0, i1, i2, i3] = d.twoCellQuad;
        const p0 = posVecs[i0];
        const p1 = posVecs[i1];
        const p2 = posVecs[i2];
        const p3 = posVecs[i3];
        const quadGeo = track(new THREE.BufferGeometry());
        quadGeo.setAttribute(
          'position',
          new THREE.Float32BufferAttribute(
            [p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, p2.x, p2.y, p2.z, p3.x, p3.y, p3.z],
            3
          )
        );
        quadGeo.setIndex([0, 1, 2, 0, 2, 3]);
        quadGeo.computeVertexNormals();
        const sheetMat = track(
          new THREE.MeshStandardMaterial({
            color: d.opposite ? 0xc084fc : 0xf97316,
            emissive: d.opposite ? 0x9333ea : 0xea580c,
            emissiveIntensity: 0.34,
            transparent: true,
            opacity: 0.24,
            side: THREE.DoubleSide,
            depthWrite: false,
          })
        );
        const sheet = new THREE.Mesh(quadGeo, sheetMat);
        sheet.raycast = () => {};
        group.add(sheet);
        pulseMaterials.push({ mat: sheetMat, base: 0.34 });

        const center2Cell = new THREE.Vector3()
          .add(p0)
          .add(p1)
          .add(p2)
          .add(p3)
          .multiplyScalar(0.25);
        const cellGlyph =
          d.kind === 'category-nat-trans'
            ? d.opposite
              ? 'ηᵒᵖ : Gᵒᵖ ⇒ Fᵒᵖ'
              : 'η : F ⇒ G'
            : d.opposite
            ? '𝒞ᵒᵖ Commutes'
            : 'g∘f = k∘m';
        const sp2 = createSubBloomLabel(cellGlyph, {
          color: '#fde68a',
          scale: 0.145,
          track,
          texCache,
        });
        if (sp2) {
          sp2.position.copy(center2Cell).add(new THREE.Vector3(0, 0, 0.16));
          group.add(sp2);
        }
      }

      // Functor lift rays (dashed glowing arcs from 𝒞 to 𝒟 in category-nat-trans)
      for (const lift of d.functorLifts || []) {
        const pA = posVecs[lift.from];
        const pB = posVecs[lift.to];
        if (!pA || !pB) continue;
        const mid = new THREE.Vector3().addVectors(pA, pB).multiplyScalar(0.5);
        mid.z += lift.label === 'F' ? 0.36 : -0.32;
        const curve = new THREE.QuadraticBezierCurve3(pA, mid, pB);
        const line = new THREE.Line(
          track(new THREE.BufferGeometry().setFromPoints(curve.getPoints(20))),
          track(
            new THREE.LineBasicMaterial({
              color: new THREE.Color(lift.color),
              transparent: true,
              opacity: 0.45,
            })
          )
        );
        line.raycast = () => {};
        group.add(line);
      }

      // Curved morphism arrow tubes + labels
      d.morphisms.forEach((m, idx) => {
        const pA = posVecs[m.from];
        const pB = posVecs[m.to];
        if (!pA || !pB) return;
        const built = buildArrowTube(group, pA, pB, {
          color: m.color,
          radius: m.kind === 'composite' ? 0.026 : 0.022,
          bend: m.kind === 'composite' ? 0.06 : 0.14 + (idx % 2) * 0.04,
          coneGeo,
          track,
          label: m.label,
          texCache,
        });
        if (built?.tubeMat) pulseMaterials.push({ mat: built.tubeMat, base: 0.42 });
      });

      // Category Objects as glowing spheres
      d.objects.forEach((obj, idx) => {
        const isExtremum = obj.shortLabel === d.initialObject || obj.shortLabel === d.terminalObject;
        const r = isExtremum ? 0.165 : 0.14;
        const col = new THREE.Color(obj.color || '#38bdf8');
        const mat = track(
          new THREE.MeshStandardMaterial({
            color: col,
            emissive: col,
            emissiveIntensity: isExtremum ? 0.58 : 0.38,
            roughness: 0.2,
            metalness: 0.28,
          })
        );
        const mesh = new THREE.Mesh(sphereGeo, mat);
        mesh.scale.setScalar(r);
        mesh.position.copy(posVecs[idx]);
        mesh.userData = { isStructureBody: true, objectIndex: idx };
        group.add(mesh);
        if (interactive) hitTargets.push(mesh);
        nodeRefs.push({ mesh, mat, baseR: r, index: idx, baseEmissive: mat.emissiveIntensity });

        if (isExtremum) {
          const halo = new THREE.Mesh(
            haloGeo,
            track(new THREE.MeshBasicMaterial({ color: 0xfde68a, transparent: true, opacity: 0.78 }))
          );
          halo.position.copy(posVecs[idx]);
          halo.scale.setScalar(1.2);
          halo.raycast = () => {};
          group.add(halo);
          spinRings.push(halo);
        }

        const sp = createSubBloomLabel(obj.label, {
          color: isExtremum ? '#fde68a' : '#dce6f2',
          scale: 0.16,
          track,
          texCache,
        });
        if (sp) {
          sp.position.copy(posVecs[idx]).add(new THREE.Vector3(0, r + 0.18, 0));
          group.add(sp);
        }
      });
    }

    return {
      group,
      hitTargets,
      updateVisuals({ elapsedTime = 0, activeRow = -1, activeVertices = [], pulseEnergy = 0 } = {}) {
        const activeSet = new Set(activeVertices || []);
        for (const nr of nodeRefs) {
          const isHot = nr.index === activeRow || activeSet.has(nr.index);
          const s = nr.baseR * (isHot ? 1.35 : 1.0 + Math.sin(elapsedTime * 2.2 + nr.index) * 0.035);
          nr.mesh.scale.setScalar(s);
          nr.mat.emissiveIntensity = isHot ? 1.05 : nr.baseEmissive + pulseEnergy * 0.28;
        }
        for (const tc of tableCubes) {
          const isStep = tc.rowIndex === activeRow;
          const isHot = isStep && activeSet.has(tc.val);
          tc.mesh.position.z = tc.baseZ + (isHot ? 0.16 : isStep ? 0.06 : 0);
          tc.mat.emissiveIntensity = isHot ? 1.05 : isStep ? 0.62 : tc.baseEmissive + pulseEnergy * 0.22;
        }
        for (const pm of pulseMaterials) {
          pm.mat.emissiveIntensity = pm.base + pulseEnergy * 0.32 + Math.sin(elapsedTime * 2.4) * 0.05;
        }
        for (let i = 0; i < spinRings.length; i += 1) {
          spinRings[i].rotation.z = elapsedTime * 0.7 + i * 0.6;
          spinRings[i].rotation.x = Math.PI / 2.6 + Math.sin(elapsedTime * 1.1 + i) * 0.25;
        }
      },
      dispose() {
        for (const r of disposables) r.dispose();
      },
    };
  },
};
