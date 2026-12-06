/**
 * P8.6 Wave 2 3D Renderer (Pack 9): Elliptic Curves & Euclidean Point Lattices
 * All 3D text sprites are calibrated strictly below the 0.85 UnrealBloomPass threshold.
 */

import * as THREE from 'three';
import { CRYPTO_LATTICES_PLUGIN_ID } from '../../math/structures/cryptoLatticesPlugin.js';

function createSubBloomLabel(text, { color = '#dce6f2', scale = 0.16, track, compact = false, texCache = null }) {
  if (typeof document === 'undefined') return null;
  const labelText = String(text).slice(0, 18);
  const cacheKey = texCache ? `${labelText}|${color}|${compact ? 1 : 0}` : null;
  let tex = cacheKey ? texCache.get(cacheKey) : null;
  if (!tex) {
    const w = compact ? 156 : 280;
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
  sp.scale.set(scale * (compact ? 2.7 : 3.3), scale, 1);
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

function addArrow3D(parent, origin, tip, colorHex, radius, track) {
  const dir = new THREE.Vector3().subVectors(tip, origin);
  const len = dir.length();
  if (len < 1e-4) return;
  const unit = dir.clone().normalize();
  const shaftEnd = origin.clone().addScaledVector(unit, Math.max(0.05, len - 0.16));
  const curve = new THREE.LineCurve3(origin, shaftEnd);
  const mat = track(
    new THREE.MeshStandardMaterial({
      color: colorHex,
      emissive: colorHex,
      emissiveIntensity: 0.52,
      roughness: 0.25,
    })
  );
  const shaft = new THREE.Mesh(track(new THREE.TubeGeometry(curve, 4, radius, 8, false)), mat);
  shaft.raycast = () => {};
  parent.add(shaft);

  const head = new THREE.Mesh(track(new THREE.ConeGeometry(radius * 2.7, 0.18, 10)), mat);
  head.position.copy(origin.clone().addScaledVector(unit, len - 0.08));
  head.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), unit);
  head.raycast = () => {};
  parent.add(head);
}

const PENROSE_AXIS_COLORS = [0x818cf8, 0x38bdf8, 0x34d399, 0xfacc15, 0xf472b6];

export const cryptoLatticesRenderer = {
  structureId: CRYPTO_LATTICES_PLUGIN_ID,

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
    let orbitTracer = null;
    let orbitPoints = [];
    let crystalGroup = null;

    // ========================================================================
    // 1. Real Elliptic Curve Ribbon + Secant Chord + Vertical Reflection
    // ========================================================================
    if (d.mode === 'ec-real-chord') {
      const xyScale = 0.62;
      const to3D = (x, y, z = 0) => new THREE.Vector3(x * xyScale, y * xyScale, z);

      // Axes & subtle backdrop grid
      addLineSegment(group, to3D(-2.7, 0, -0.02), to3D(2.9, 0, -0.02), 0x475569, 0.75, track);
      addLineSegment(group, to3D(0, -2.5, -0.02), to3D(0, 2.5, -0.02), 0x475569, 0.75, track);

      const ribbonMat = track(
        new THREE.MeshStandardMaterial({
          color: 0x6366f1,
          emissive: 0x4f46e5,
          emissiveIntensity: 0.62,
          roughness: 0.22,
          metalness: 0.3,
        })
      );

      const renderBranch = (branch) => {
        if (!branch || branch.length < 2) return;
        const pts = branch.map(([x, y]) => to3D(x, y, 0));
        const curve = new THREE.CatmullRomCurve3(pts);
        const tube = new THREE.Mesh(
          track(new THREE.TubeGeometry(curve, Math.min(120, pts.length * 2), 0.032, 8, false)),
          ribbonMat
        );
        tube.raycast = () => {};
        group.add(tube);
      };
      for (const br of d.upperBranches) renderBranch(br);
      for (const br of d.lowerBranches) renderBranch(br);

      // Secant line spanning P, Q, and -R (clamped cleanly within viewport)
      const pVec = to3D(d.P.exact[0], d.P.exact[1], 0.04);
      const qVec = to3D(d.Q.exact[0], d.Q.exact[1], 0.04);
      const negRVec = to3D(d.negR.exact[0], d.negR.exact[1], 0.04);
      const rVec = to3D(d.R.exact[0], d.R.exact[1], 0.04);

      const xs = [d.P.exact[0], d.Q.exact[0], d.negR.exact[0]];
      const minX = Math.max(-2.5, Math.min(...xs) - 0.45);
      const maxX = Math.min(2.8, Math.max(...xs) + 0.45);
      const yAt = (x) => d.P.exact[1] + d.slope * (x - d.P.exact[0]);
      const secCurve = new THREE.LineCurve3(to3D(minX, yAt(minX), 0.04), to3D(maxX, yAt(maxX), 0.04));
      const secTube = new THREE.Mesh(
        track(new THREE.TubeGeometry(secCurve, 12, 0.018, 7, false)),
        track(
          new THREE.MeshStandardMaterial({
            color: 0x38bdf8,
            emissive: 0x38bdf8,
            emissiveIntensity: 0.65,
          })
        )
      );
      secTube.raycast = () => {};
      group.add(secTube);

      // Vertical reflection chord from -R across x-axis to R = P + Q
      const reflCurve = new THREE.LineCurve3(negRVec, rVec);
      const reflTube = new THREE.Mesh(
        track(new THREE.TubeGeometry(reflCurve, 8, 0.018, 7, false)),
        track(
          new THREE.MeshStandardMaterial({
            color: 0xfacc15,
            emissive: 0xfacc15,
            emissiveIntensity: 0.7,
          })
        )
      );
      reflTube.raycast = () => {};
      group.add(reflTube);

      const specialPts = [
        { label: `P(${d.P.x},${d.P.y})`, pos: pVec, color: 0x38bdf8, r: 0.095, idx: 0 },
        { label: `Q(${d.Q.x},${d.Q.y})`, pos: qVec, color: 0x22d3ee, r: 0.095, idx: 1 },
        { label: '−R', pos: negRVec, color: 0xf43f5e, r: 0.085, idx: 2 },
        { label: `R=P+Q`, pos: rVec, color: 0xfacc15, r: 0.12, idx: 3 },
      ];
      const sphereGeo = track(new THREE.SphereGeometry(1, 18, 16));
      for (const pt of specialPts) {
        const mat = track(
          new THREE.MeshStandardMaterial({
            color: pt.color,
            emissive: pt.color,
            emissiveIntensity: pt.idx === 3 ? 0.82 : 0.55,
            roughness: 0.2,
          })
        );
        const mesh = new THREE.Mesh(sphereGeo, mat);
        mesh.scale.setScalar(pt.r);
        mesh.position.copy(pt.pos);
        mesh.userData = { isStructureBody: true, pointLabel: pt.label };
        group.add(mesh);
        if (interactive) hitTargets.push(mesh);
        animItems.push({ mesh, mat, baseScale: pt.r, stepIndex: pt.idx, baseEmissive: mat.emissiveIntensity });

        const sp = createSubBloomLabel(pt.label, {
          color: pt.idx === 3 ? '#fde68a' : '#dce6f2',
          scale: 0.145,
          track,
          compact: true,
          texCache,
        });
        if (sp) {
          sp.position.copy(pt.pos).add(new THREE.Vector3(0, pt.idx === 3 ? -0.24 : 0.22, 0.08));
          group.add(sp);
        }
      }
    }

    // ========================================================================
    // 2. Finite-Field E(𝔽_p) Point Grid + Glowing Discrete-Log k·G Jump Arcs
    // ========================================================================
    if (d.mode === 'ec-finite-fp') {
      const p = d.p;
      const span = 2.9;
      const toGrid = (x, y, h = 0) =>
        new THREE.Vector3((x / (p - 1) - 0.5) * span, h, (0.5 - y / (p - 1)) * span);

      // Modular plane base + border frame
      const floor = new THREE.Mesh(
        track(new THREE.PlaneGeometry(span + 0.3, span + 0.3)),
        track(
          new THREE.MeshStandardMaterial({
            color: 0x0f172a,
            emissive: 0x1e1b4b,
            emissiveIntensity: 0.28,
            transparent: true,
            opacity: 0.72,
            side: THREE.DoubleSide,
          })
        )
      );
      floor.rotation.x = -Math.PI / 2;
      floor.position.y = -0.58;
      floor.raycast = () => {};
      group.add(floor);

      // Subtle lattice ticks
      const stepTick = Math.max(1, Math.floor(p / 6));
      for (let g = 0; g < p; g += stepTick) {
        addLineSegment(group, toGrid(g, 0, -0.57), toGrid(g, p - 1, -0.57), 0x334155, 0.35, track);
        addLineSegment(group, toGrid(0, g, -0.57), toGrid(p - 1, g, -0.57), 0x334155, 0.35, track);
      }

      // Map orbit order index k for each point
      const orbitMap = new Map();
      d.orbit.forEach((o) => orbitMap.set(`${o.point[0]},${o.point[1]}`, o.k));

      const sphereGeo = track(new THREE.SphereGeometry(1, 14, 12));
      d.affinePoints.forEach(([x, y], idx) => {
        const k = orbitMap.get(`${x},${y}`) || 0;
        const isGen = k === 1;
        const pos = toGrid(x, y, -0.45);
        const col = isGen ? 0xfacc15 : k > 0 ? 0x818cf8 : 0x38bdf8;
        const r = isGen ? 0.11 : 0.072;
        const mat = track(
          new THREE.MeshStandardMaterial({
            color: col,
            emissive: col,
            emissiveIntensity: isGen ? 0.8 : 0.48,
            roughness: 0.22,
          })
        );
        const mesh = new THREE.Mesh(sphereGeo, mat);
        mesh.scale.setScalar(r);
        mesh.position.copy(pos);
        mesh.userData = { isStructureBody: true, fpPoint: [x, y], k };
        group.add(mesh);
        if (interactive) hitTargets.push(mesh);
        animItems.push({ mesh, mat, baseScale: r, stepIndex: (k > 0 ? k - 1 : idx) % 10, baseEmissive: mat.emissiveIntensity });

        if (isGen || k === 2 || k === 3) {
          const sp = createSubBloomLabel(`${k}G(${x},${y})`, {
            color: isGen ? '#fde68a' : '#dce6f2',
            scale: 0.135,
            track,
            compact: true,
            texCache,
          });
          if (sp) {
            sp.position.copy(pos).add(new THREE.Vector3(0, 0.24, 0));
            group.add(sp);
          }
        }
      });

      // Glowing discrete-log jump arcs kG -> (k+1)G
      const maxArcs = Math.min(d.orbit.length - 1, 14);
      orbitPoints = [];
      for (let i = 0; i < maxArcs; i += 1) {
        const pA = toGrid(d.orbit[i].point[0], d.orbit[i].point[1], -0.45);
        const pB = toGrid(d.orbit[i + 1].point[0], d.orbit[i + 1].point[1], -0.45);
        const dist = pA.distanceTo(pB);
        const mid = new THREE.Vector3().addVectors(pA, pB).multiplyScalar(0.5);
        mid.y += 0.3 + Math.min(0.95, dist * 0.34);
        const curve = new THREE.QuadraticBezierCurve3(pA, mid, pB);
        const arcPts = curve.getPoints(16);
        orbitPoints.push(...arcPts);
        const hue = 0.56 + (i / Math.max(1, maxArcs)) * 0.28;
        const arcColor = new THREE.Color().setHSL(hue % 1, 0.85, 0.62);
        const line = new THREE.Line(
          track(new THREE.BufferGeometry().setFromPoints(arcPts)),
          track(new THREE.LineBasicMaterial({ color: arcColor, transparent: true, opacity: 0.72 }))
        );
        line.raycast = () => {};
        group.add(line);
      }

      if (orbitPoints.length > 2) {
        const tracerMat = track(
          new THREE.MeshStandardMaterial({
            color: 0xfde047,
            emissive: 0xfacc15,
            emissiveIntensity: 0.9,
          })
        );
        orbitTracer = new THREE.Mesh(track(new THREE.SphereGeometry(0.068, 12, 10)), tracerMat);
        orbitTracer.position.copy(orbitPoints[0]);
        orbitTracer.raycast = () => {};
        group.add(orbitTracer);
      }
    }

    // ========================================================================
    // 3. 2D Euclidean Point Lattice, Skewed vs LLL Basis & Voronoi Polygon
    // ========================================================================
    if (d.mode === 'lattice-lll-2d') {
      const s = 0.48;
      const toXZ = (x, y, h = 0) => new THREE.Vector3(x * s, h, -y * s);

      // Lattice point cloud
      const dotGeo = track(new THREE.SphereGeometry(0.058, 12, 10));
      d.points.forEach((pt, idx) => {
        const isOrigin = pt.m === 0 && pt.n === 0;
        const col = isOrigin ? 0xfacc15 : 0x818cf8;
        const mat = track(
          new THREE.MeshStandardMaterial({
            color: col,
            emissive: col,
            emissiveIntensity: isOrigin ? 0.85 : 0.42,
            roughness: 0.25,
          })
        );
        const mesh = new THREE.Mesh(dotGeo, mat);
        const pos = toXZ(pt.x, pt.y, 0);
        mesh.position.copy(pos);
        if (isOrigin) mesh.scale.setScalar(1.5);
        mesh.userData = { isStructureBody: true, latticeCoord: [pt.m, pt.n] };
        group.add(mesh);
        if (interactive) hitTargets.push(mesh);
        animItems.push({ mesh, mat, baseScale: isOrigin ? 1.5 : 1.0, stepIndex: idx % 6, baseEmissive: mat.emissiveIntensity });
      });

      // Glowing Voronoi / First Brillouin Zone polygon around origin
      if (d.voronoi.length >= 3) {
        const vShape = new THREE.Shape();
        d.voronoi.forEach(([vx, vy], i) => {
          if (i === 0) vShape.moveTo(vx * s, vy * s);
          else vShape.lineTo(vx * s, vy * s);
        });
        vShape.closePath();
        const vGeo = track(new THREE.ShapeGeometry(vShape));
        const vMesh = new THREE.Mesh(
          vGeo,
          track(
            new THREE.MeshStandardMaterial({
              color: 0xfacc15,
              emissive: 0xeab308,
              emissiveIntensity: 0.35,
              transparent: true,
              opacity: 0.26,
              side: THREE.DoubleSide,
              depthWrite: false,
            })
          )
        );
        vMesh.rotation.x = -Math.PI / 2;
        vMesh.position.y = -0.02;
        vMesh.raycast = () => {};
        group.add(vMesh);

        for (let i = 0; i < d.voronoi.length; i += 1) {
          const a = d.voronoi[i];
          const b = d.voronoi[(i + 1) % d.voronoi.length];
          addLineSegment(group, toXZ(a[0], a[1], 0.01), toXZ(b[0], b[1], 0.01), 0xfde047, 0.9, track);
        }
      }

      const origin = toXZ(0, 0, 0.03);
      // Skewed raw basis vectors (rose / coral)
      const rb1 = toXZ(d.rawBasis[0][0], d.rawBasis[0][1], 0.03);
      const rb2 = toXZ(d.rawBasis[1][0], d.rawBasis[1][1], 0.03);
      addArrow3D(group, origin, rb1, 0xf43f5e, 0.024, track);
      addArrow3D(group, origin, rb2, 0xfb7185, 0.024, track);
      addLineSegment(group, rb1, rb1.clone().add(rb2), 0xf43f5e, 0.35, track);
      addLineSegment(group, rb2, rb1.clone().add(rb2), 0xf43f5e, 0.35, track);

      const lblRaw = createSubBloomLabel('Raw b₂', { color: '#fda4af', scale: 0.14, track, compact: true, texCache });
      if (lblRaw) {
        lblRaw.position.copy(rb2).add(new THREE.Vector3(0, 0.24, 0));
        group.add(lblRaw);
      }

      // Gauss / LLL Reduced basis vectors (emerald & cyan) when toggled on
      if (d.showReduced) {
        const vb1 = toXZ(d.reducedBasis[0][0], d.reducedBasis[0][1], 0.08);
        const vb2 = toXZ(d.reducedBasis[1][0], d.reducedBasis[1][1], 0.08);
        const oUp = toXZ(0, 0, 0.08);
        addArrow3D(group, oUp, vb1, 0x34d399, 0.034, track);
        addArrow3D(group, oUp, vb2, 0x38bdf8, 0.034, track);
        addLineSegment(group, vb1, vb1.clone().add(vb2).sub(oUp), 0x34d399, 0.65, track);
        addLineSegment(group, vb2, vb1.clone().add(vb2).sub(oUp), 0x38bdf8, 0.65, track);

        const lblV1 = createSubBloomLabel('SVP v₁', { color: '#6ee7b7', scale: 0.145, track, compact: true, texCache });
        if (lblV1) {
          lblV1.position.copy(vb1).add(new THREE.Vector3(0, 0.25, 0));
          group.add(lblV1);
        }
        const lblV2 = createSubBloomLabel('LLL v₂', { color: '#7dd3fc', scale: 0.145, track, compact: true, texCache });
        if (lblV2) {
          lblV2.position.copy(vb2).add(new THREE.Vector3(0, 0.25, 0));
          group.add(lblV2);
        }
      }
    }

    // ========================================================================
    // 4. 3D Bravais Crystal Unit Cell
    // ========================================================================
    if (d.mode === 'lattice-3d-bravais') {
      crystalGroup = new THREE.Group();
      group.add(crystalGroup);

      // Unit cell cage edges
      for (const [a, b] of d.cageEdges) {
        addLineSegment(crystalGroup, new THREE.Vector3(...a), new THREE.Vector3(...b), 0x818cf8, 0.72, track);
      }
      // Nearest-neighbor bond struts
      for (const [i, j] of d.bonds) {
        addLineSegment(
          crystalGroup,
          new THREE.Vector3(...d.sites[i].pos),
          new THREE.Vector3(...d.sites[j].pos),
          0x38bdf8,
          0.38,
          track
        );
      }

      const atomGeo = track(new THREE.SphereGeometry(d.sphereRadius || 0.26, 22, 18));
      d.sites.forEach((site, idx) => {
        const isInterior = site.role !== 'corner';
        const col =
          site.role === 'body-center'
            ? 0xfacc15
            : site.role === 'face-center'
              ? 0x34d399
              : site.role === 'mid-layer'
                ? 0xf472b6
                : site.role === 'hex-center'
                  ? 0xfacc15
                  : 0x6366f1;
        const mat = track(
          new THREE.MeshStandardMaterial({
            color: col,
            emissive: col,
            emissiveIntensity: isInterior ? 0.56 : 0.36,
            roughness: 0.2,
            metalness: 0.38,
          })
        );
        const mesh = new THREE.Mesh(atomGeo, mat);
        mesh.position.set(...site.pos);
        mesh.userData = { isStructureBody: true, siteId: site.id, role: site.role };
        crystalGroup.add(mesh);
        if (interactive) hitTargets.push(mesh);
        animItems.push({ mesh, mat, baseScale: 1.0, stepIndex: idx % 6, baseEmissive: mat.emissiveIntensity });
      });

      const badge = createSubBloomLabel(`${d.bravaisKind.toUpperCase()} · η=${d.packingPercent}%`, {
        color: '#fde68a',
        scale: 0.16,
        track,
        texCache,
      });
      if (badge) {
        badge.position.set(0, 1.52, 0);
        group.add(badge);
      }
    }

    // ========================================================================
    // 5. Radiant 5-Fold Penrose Cut-and-Project Quasicrystal Web
    // ========================================================================
    if (d.mode === 'penrose-cut-project') {
      const vPos = d.vertices.map((v) => new THREE.Vector3(...v.pos));

      // Group edges by 5D axis k ∈ {0..4} for fast batched colored line segments
      for (let axis = 0; axis < 5; axis += 1) {
        const positions = [];
        for (const e of d.edges) {
          if (e.axis !== axis) continue;
          const a = vPos[e.from];
          const b = vPos[e.to];
          positions.push(a.x, a.y, a.z, b.x, b.y, b.z);
        }
        if (positions.length === 0) continue;
        const segGeo = track(new THREE.BufferGeometry());
        segGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        const segMat = track(
          new THREE.LineBasicMaterial({
            color: PENROSE_AXIS_COLORS[axis],
            transparent: true,
            opacity: 0.84,
          })
        );
        const segs = new THREE.LineSegments(segGeo, segMat);
        segs.raycast = () => {};
        group.add(segs);
      }

      // Quasicrystal vertices
      const beadGeo = track(new THREE.SphereGeometry(0.044, 10, 8));
      d.vertices.forEach((v, idx) => {
        const col = v.sliceSum === 0 ? 0xfacc15 : 0x818cf8;
        const mat = track(
          new THREE.MeshStandardMaterial({
            color: col,
            emissive: col,
            emissiveIntensity: v.sliceSum === 0 ? 0.65 : 0.45,
            roughness: 0.24,
          })
        );
        const mesh = new THREE.Mesh(beadGeo, mat);
        mesh.position.copy(vPos[idx]);
        mesh.userData = { isStructureBody: true, vertexId: v.id };
        group.add(mesh);
        if (interactive && idx % 2 === 0) hitTargets.push(mesh);
        animItems.push({ mesh, mat, baseScale: 1.0, stepIndex: idx % 6, baseEmissive: mat.emissiveIntensity });
      });

      // Translucent perpendicular acceptance-window halo beneath the web
      const halo = new THREE.Mesh(
        track(new THREE.RingGeometry(d.windowRadius * 0.72, d.windowRadius * 0.76, 40)),
        track(
          new THREE.MeshBasicMaterial({
            color: 0x6366f1,
            transparent: true,
            opacity: 0.42,
            side: THREE.DoubleSide,
          })
        )
      );
      halo.rotation.x = -Math.PI / 2;
      halo.position.y = -0.52;
      halo.raycast = () => {};
      group.add(halo);
    }

    return {
      group,
      hitTargets,
      updateVisuals({ elapsedTime = 0, activeRow = -1, pulseEnergy = 0 } = {}) {
        for (const item of animItems) {
          const isHot = activeRow >= 0 && item.stepIndex === activeRow;
          const s = item.baseScale * (isHot ? 1.28 : 1.0 + Math.sin(elapsedTime * 2.1 + item.stepIndex) * 0.03);
          item.mesh.scale.setScalar(s);
          item.mat.emissiveIntensity = (isHot ? 1.05 : item.baseEmissive) + pulseEnergy * 0.25;
        }

        if (orbitTracer && orbitPoints.length > 2) {
          const u = ((elapsedTime * 0.14) % 1) * (orbitPoints.length - 1);
          const idx = Math.floor(u);
          const frac = u - idx;
          orbitTracer.position.lerpVectors(
            orbitPoints[idx],
            orbitPoints[Math.min(orbitPoints.length - 1, idx + 1)],
            frac
          );
        }

        if (crystalGroup) {
          crystalGroup.rotation.y = elapsedTime * 0.18;
        }
      },
      dispose() {
        for (const r of disposables) r.dispose();
      },
    };
  },
};
