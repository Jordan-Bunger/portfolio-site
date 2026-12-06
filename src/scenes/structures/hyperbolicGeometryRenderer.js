/**
 * P8.6 Wave 2 3D Renderer: Non-Euclidean & Hyperbolic Geometry
 * - Tracks and disposes all geometries, materials, and canvas textures in dispose().
 * - All 3D canvas text sprites are calibrated strictly below UnrealBloomPass 0.85 threshold
 *   (color: new THREE.Color(0.8, 0.82, 0.84), raycast = () => {}).
 */

import * as THREE from 'three';
import { HYPERBOLIC_GEOMETRY_PLUGIN_ID } from '../../math/structures/hyperbolicGeometryPlugin.js';

const DISK_RADIUS = 1.85;

const SHELL_PALETTE = [
  0xec4899, // shell 0: vibrant pink
  0x38bdf8, // shell 1: sky cyan
  0xa855f7, // shell 2: violet
  0xf59e0b, // shell 3: amber
];

function createSubBloomLabel(
  text,
  { color = '#dce6f2', scale = 0.15, track, compact = false, texCache = null }
) {
  if (typeof document === 'undefined') return null;
  const labelText = String(text).slice(0, 18);
  const cacheKey = texCache ? `${labelText}|${color}|${compact ? 1 : 0}` : null;
  let tex = cacheKey ? texCache.get(cacheKey) : null;
  if (!tex) {
    const w = compact ? 128 : 256;
    const h = compact ? 48 : 76;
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
      ctx.strokeText(labelText, w / 2, h / 2, w - 12);
      ctx.fillStyle = color;
      ctx.fillText(labelText, w / 2, h / 2, w - 12);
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
  sp.scale.set(scale * (compact ? 2.4 : 3.2), scale, 1);
  sp.raycast = () => {};
  return sp;
}

/**
 * Builds a translucent triangle-fan polygon mesh in the XY plane from center + sampled perimeter.
 */
function buildDiskTilePolygonMesh(center, perimeter, { radiusScale = DISK_RADIUS, z = 0, material, track }) {
  const n = perimeter.length;
  if (n < 3) return null;
  const positions = [center[0] * radiusScale, center[1] * radiusScale, z];
  for (let i = 0; i < n; i += 1) {
    positions.push(perimeter[i][0] * radiusScale, perimeter[i][1] * radiusScale, z);
  }
  const indices = [];
  for (let i = 0; i < n; i += 1) {
    indices.push(0, i + 1, ((i + 1) % n) + 1);
  }
  const geo = track(new THREE.BufferGeometry());
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, material);
}

/**
 * Maps exact Minkowski coordinates [X, Y, T] into balanced 3D display space (Y-up).
 */
function minkowskiToDisplay3D([hx, hy, ht], diskY = -0.78, scaleXZ = 0.62, scaleT = 0.56) {
  // Smoothly compress extreme outer hyperboloid flares while preserving exact bowl topology
  const r = Math.hypot(hx, hy);
  const maxR = 2.65;
  const factor = r > maxR ? maxR / r : 1;
  const sx = hx * factor;
  const sy = hy * factor;
  const st = Math.sqrt(1 + sx * sx + sy * sy);
  return new THREE.Vector3(sx * scaleXZ, diskY + st * scaleT, sy * scaleXZ);
}

export const hyperbolicGeometryRenderer = {
  structureId: HYPERBOLIC_GEOMETRY_PLUGIN_ID,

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

    const tileRefs = [];
    const beadRefs = [];
    const pulseMaterials = [];
    const sphereGeo = track(new THREE.SphereGeometry(1, 14, 12));

    // ========================================================================
    // 1. Poincaré Disk {p, q} Regular Hyperbolic Tiling
    // ========================================================================
    if (d.mode === 'poincare-disk') {
      // Subtle translucent disk base + glowing boundary horizon ∂𝔻²
      const baseDisc = new THREE.Mesh(
        track(new THREE.CircleGeometry(DISK_RADIUS, 72)),
        track(
          new THREE.MeshBasicMaterial({
            color: 0x0b1120,
            transparent: true,
            opacity: 0.58,
            side: THREE.DoubleSide,
          })
        )
      );
      baseDisc.position.z = -0.025;
      baseDisc.raycast = () => {};
      group.add(baseDisc);

      const rimMat = track(
        new THREE.MeshStandardMaterial({
          color: 0xec4899,
          emissive: 0xec4899,
          emissiveIntensity: 0.55,
          roughness: 0.2,
        })
      );
      const rim = new THREE.Mesh(track(new THREE.TorusGeometry(DISK_RADIUS, 0.026, 12, 96)), rimMat);
      rim.raycast = () => {};
      group.add(rim);
      pulseMaterials.push({ mat: rimMat, base: 0.55 });

      // Translucent colored hyperbolic tile polygons (color-coded by BFS shell)
      for (const tile of d.tiles || []) {
        const colHex = SHELL_PALETTE[tile.shell % SHELL_PALETTE.length];
        const baseOpacity = tile.shell === 0 ? 0.52 : tile.shell === 1 ? 0.36 : 0.25;
        const tileMat = track(
          new THREE.MeshStandardMaterial({
            color: colHex,
            emissive: colHex,
            emissiveIntensity: tile.shell === 0 ? 0.44 : 0.22,
            roughness: 0.3,
            metalness: 0.15,
            transparent: true,
            opacity: baseOpacity,
            side: THREE.DoubleSide,
          })
        );
        const zOff = (3 - tile.shell) * 0.008;
        const mesh = buildDiskTilePolygonMesh(tile.center, tile.polygonSampled, {
          radiusScale: DISK_RADIUS,
          z: zOff,
          material: tileMat,
          track,
        });
        if (mesh) {
          mesh.userData = { isStructureBody: true, tileId: tile.id, shell: tile.shell };
          group.add(mesh);
          if (interactive) hitTargets.push(mesh);
          tileRefs.push({
            mesh,
            mat: tileMat,
            index: tile.id,
            shell: tile.shell,
            baseZ: zOff,
            baseEmissive: tileMat.emissiveIntensity,
            baseOpacity,
          });
        }
      }

      // Curved Poincaré geodesic edge arcs
      for (const edge of d.edges || []) {
        const pts = edge.arc.map(([x, y]) => new THREE.Vector3(x * DISK_RADIUS, y * DISK_RADIUS, 0.036));
        const lineColor = edge.shell === 0 ? 0xf9a8d4 : edge.shell === 1 ? 0x7dd3fc : 0xc4b5fd;
        const line = new THREE.Line(
          track(new THREE.BufferGeometry().setFromPoints(pts)),
          track(new THREE.LineBasicMaterial({ color: lineColor, transparent: true, opacity: 0.86 }))
        );
        line.raycast = () => {};
        group.add(line);
      }

      // Optional Dual {q, p} Tiling Overlay
      if (d.showDual) {
        const dualLineMat = track(
          new THREE.LineBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.92 })
        );
        for (const de of d.dualEdges || []) {
          const pts = de.arc.map(([x, y]) => new THREE.Vector3(x * DISK_RADIUS, y * DISK_RADIUS, 0.068));
          const line = new THREE.Line(track(new THREE.BufferGeometry().setFromPoints(pts)), dualLineMat);
          line.raycast = () => {};
          group.add(line);
        }

        const beadMat = track(
          new THREE.MeshStandardMaterial({
            color: 0xfde047,
            emissive: 0xf59e0b,
            emissiveIntensity: 0.62,
          })
        );
        for (const tile of d.tiles || []) {
          const bead = new THREE.Mesh(sphereGeo, beadMat);
          const br = tile.shell === 0 ? 0.055 : 0.036;
          bead.scale.setScalar(br);
          bead.position.set(tile.center[0] * DISK_RADIUS, tile.center[1] * DISK_RADIUS, 0.072);
          bead.raycast = () => {};
          group.add(bead);
          beadRefs.push({ mesh: bead, baseR: br, index: tile.id });
        }
      }

      // Boundary Horizon Label
      const rimLbl = createSubBloomLabel(`∂𝔻² · ${d.schlafli}`, {
        color: '#f9a8d4',
        scale: 0.14,
        track,
        texCache,
      });
      if (rimLbl) {
        rimLbl.position.set(0, DISK_RADIUS + 0.2, 0.05);
        group.add(rimLbl);
      }
    }

    // ========================================================================
    // 2. Minkowski Hyperboloid Model ℍ² ⊂ ℝ^{2,1} + Stereographic Rays
    // ========================================================================
    else if (d.mode === 'hyperboloid-lift') {
      const diskY = -0.82;
      const diskR = 1.24;
      const southPole = new THREE.Vector3(0, diskY - 0.58, 0);

      // Lower Poincaré Disk at t = 0 (horizontal XZ plane)
      const baseDisc = new THREE.Mesh(
        track(new THREE.CircleGeometry(diskR, 64)),
        track(
          new THREE.MeshBasicMaterial({
            color: 0x0f172a,
            transparent: true,
            opacity: 0.62,
            side: THREE.DoubleSide,
          })
        )
      );
      baseDisc.rotation.x = -Math.PI / 2;
      baseDisc.position.y = diskY;
      baseDisc.raycast = () => {};
      group.add(baseDisc);

      const rimMat = track(
        new THREE.MeshStandardMaterial({
          color: 0xec4899,
          emissive: 0xec4899,
          emissiveIntensity: 0.55,
        })
      );
      const rim = new THREE.Mesh(track(new THREE.TorusGeometry(diskR, 0.02, 10, 72)), rimMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.y = diskY;
      rim.raycast = () => {};
      group.add(rim);
      pulseMaterials.push({ mat: rimMat, base: 0.55 });

      // Translucent Hyperboloid Upper Sheet Surface t = √(1 + x² + y²)
      const radialSegs = 16;
      const angularSegs = 40;
      const sheetPositions = [];
      const sheetIndices = [];
      for (let i = 0; i <= radialSegs; i += 1) {
        const r = (i / radialSegs) * 2.45;
        for (let j = 0; j <= angularSegs; j += 1) {
          const theta = (j / angularSegs) * Math.PI * 2;
          const hx = r * Math.cos(theta);
          const hy = r * Math.sin(theta);
          const ht = Math.sqrt(1 + hx * hx + hy * hy);
          const pt = minkowskiToDisplay3D([hx, hy, ht], diskY, 0.62, 0.54);
          sheetPositions.push(pt.x, pt.y, pt.z);
        }
      }
      for (let i = 0; i < radialSegs; i += 1) {
        for (let j = 0; j < angularSegs; j += 1) {
          const a = i * (angularSegs + 1) + j;
          const b = a + 1;
          const c = (i + 1) * (angularSegs + 1) + j;
          const dd = c + 1;
          sheetIndices.push(a, c, b, b, c, dd);
        }
      }
      const sheetGeo = track(new THREE.BufferGeometry());
      sheetGeo.setAttribute('position', new THREE.Float32BufferAttribute(sheetPositions, 3));
      sheetGeo.setIndex(sheetIndices);
      sheetGeo.computeVertexNormals();

      const sheetMat = track(
        new THREE.MeshStandardMaterial({
          color: 0x38bdf8,
          emissive: 0x0ea5e9,
          emissiveIntensity: 0.22,
          roughness: 0.25,
          transparent: true,
          opacity: 0.24,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      const sheetMesh = new THREE.Mesh(sheetGeo, sheetMat);
      sheetMesh.userData = { isStructureBody: true, part: 'hyperboloid-sheet' };
      group.add(sheetMesh);
      if (interactive) hitTargets.push(sheetMesh);
      pulseMaterials.push({ mat: sheetMat, base: 0.22 });

      // Lifted hyperboloid geodesic edges + lower Poincaré disk shadow edges
      for (const edge of d.edges || []) {
        const diskPts = edge.arc.map(([x, y]) => new THREE.Vector3(x * diskR, diskY + 0.015, y * diskR));
        const diskLine = new THREE.Line(
          track(new THREE.BufferGeometry().setFromPoints(diskPts)),
          track(new THREE.LineBasicMaterial({ color: 0xf472b6, transparent: true, opacity: 0.65 }))
        );
        diskLine.raycast = () => {};
        group.add(diskLine);

        const liftPts = edge.hyperboloidArc.map((hp) => minkowskiToDisplay3D(hp, diskY, 0.62, 0.54));
        const liftColor = edge.shell === 0 ? 0xfde047 : edge.shell === 1 ? 0x38bdf8 : 0xc084fc;
        const liftLine = new THREE.Line(
          track(new THREE.BufferGeometry().setFromPoints(liftPts)),
          track(new THREE.LineBasicMaterial({ color: liftColor, transparent: true, opacity: 0.92 }))
        );
        liftLine.raycast = () => {};
        group.add(liftLine);
      }

      // Stereographic projection rays & glowing lifted tile center beads
      const rayMat = track(new THREE.LineBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.34 }));
      for (const tile of (d.tiles || []).slice(0, 28)) {
        const colHex = SHELL_PALETTE[tile.shell % SHELL_PALETTE.length];
        const liftCenter = minkowskiToDisplay3D(tile.hyperboloidCenter, diskY, 0.62, 0.54);
        const diskCenter = new THREE.Vector3(tile.center[0] * diskR, diskY + 0.02, tile.center[1] * diskR);

        const beadMat = track(
          new THREE.MeshStandardMaterial({
            color: colHex,
            emissive: colHex,
            emissiveIntensity: tile.shell === 0 ? 0.65 : 0.4,
          })
        );
        const bead = new THREE.Mesh(sphereGeo, beadMat);
        const br = tile.shell === 0 ? 0.07 : 0.048;
        bead.scale.setScalar(br);
        bead.position.copy(liftCenter);
        bead.userData = { isStructureBody: true, tileId: tile.id };
        group.add(bead);
        if (interactive) hitTargets.push(bead);
        beadRefs.push({ mesh: bead, mat: beadMat, baseR: br, index: tile.id, baseEmissive: beadMat.emissiveIntensity });

        if (tile.shell <= 1) {
          const ray = new THREE.Line(
            track(new THREE.BufferGeometry().setFromPoints([liftCenter, diskCenter, southPole])),
            rayMat
          );
          ray.raycast = () => {};
          group.add(ray);
        }
      }

      // South Pole marker (0, 0, -1)
      const poleMesh = new THREE.Mesh(
        sphereGeo,
        track(new THREE.MeshStandardMaterial({ color: 0xfde047, emissive: 0xf59e0b, emissiveIntensity: 0.7 }))
      );
      poleMesh.scale.setScalar(0.065);
      poleMesh.position.copy(southPole);
      poleMesh.raycast = () => {};
      group.add(poleMesh);

      const topLbl = createSubBloomLabel('ℍ²: t = √(1+x²+y²)', { color: '#7dd3fc', scale: 0.145, track, texCache });
      if (topLbl) {
        topLbl.position.set(0, 1.38, 0);
        group.add(topLbl);
      }
      const poleLbl = createSubBloomLabel('South Pole (0,0,-1)', { color: '#fde68a', scale: 0.125, track, texCache });
      if (poleLbl) {
        poleLbl.position.set(0, southPole.y - 0.16, 0);
        group.add(poleLbl);
      }
    }

    // ========================================================================
    // 3. Ideal Triangle & Ford-Circle Horocycle Tiling {∞, 3}
    // ========================================================================
    else if (d.mode === 'ideal-farey') {
      const baseDisc = new THREE.Mesh(
        track(new THREE.CircleGeometry(DISK_RADIUS, 72)),
        track(new THREE.MeshBasicMaterial({ color: 0x0b1120, transparent: true, opacity: 0.62, side: THREE.DoubleSide }))
      );
      baseDisc.position.z = -0.025;
      baseDisc.raycast = () => {};
      group.add(baseDisc);

      const rimMat = track(
        new THREE.MeshStandardMaterial({ color: 0xec4899, emissive: 0xec4899, emissiveIntensity: 0.56 })
      );
      const rim = new THREE.Mesh(track(new THREE.TorusGeometry(DISK_RADIUS, 0.026, 12, 96)), rimMat);
      rim.raycast = () => {};
      group.add(rim);
      pulseMaterials.push({ mat: rimMat, base: 0.56 });

      // Ideal Triangles
      for (const tile of d.tiles || []) {
        const colHex = SHELL_PALETTE[tile.shell % SHELL_PALETTE.length];
        const baseOpacity = tile.shell === 0 ? 0.34 : 0.22;
        const tileMat = track(
          new THREE.MeshStandardMaterial({
            color: colHex,
            emissive: colHex,
            emissiveIntensity: tile.shell === 0 ? 0.36 : 0.2,
            transparent: true,
            opacity: baseOpacity,
            side: THREE.DoubleSide,
          })
        );
        const zOff = (3 - tile.shell) * 0.006;
        const mesh = buildDiskTilePolygonMesh(tile.center, tile.polygonSampled, {
          radiusScale: DISK_RADIUS,
          z: zOff,
          material: tileMat,
          track,
        });
        if (mesh) {
          mesh.userData = { isStructureBody: true, tileId: tile.id };
          group.add(mesh);
          if (interactive) hitTargets.push(mesh);
          tileRefs.push({
            mesh,
            mat: tileMat,
            index: tile.id,
            shell: tile.shell,
            baseZ: zOff,
            baseEmissive: tileMat.emissiveIntensity,
            baseOpacity,
          });
        }
      }

      // Orthogonal Ideal Geodesic Arcs
      for (const edge of d.edges || []) {
        const pts = edge.arc.map(([x, y]) => new THREE.Vector3(x * DISK_RADIUS, y * DISK_RADIUS, 0.032));
        const line = new THREE.Line(
          track(new THREE.BufferGeometry().setFromPoints(pts)),
          track(new THREE.LineBasicMaterial({ color: 0xf9a8d4, transparent: true, opacity: 0.88 }))
        );
        line.raycast = () => {};
        group.add(line);
      }

      // Tangent Ford-Circle Horocycles + Farey Fraction Sprites on ∂𝔻²
      const horoMat = track(
        new THREE.MeshStandardMaterial({
          color: 0x38bdf8,
          emissive: 0x0ea5e9,
          emissiveIntensity: 0.48,
          roughness: 0.25,
        })
      );
      pulseMaterials.push({ mat: horoMat, base: 0.48 });

      for (const h of d.horocycles || []) {
        const r = h.radius * DISK_RADIUS;
        if (r >= 0.035) {
          const tubeR = Math.max(0.008, Math.min(0.018, r * 0.05));
          const ring = new THREE.Mesh(track(new THREE.TorusGeometry(r, tubeR, 8, 48)), horoMat);
          ring.position.set(h.center[0] * DISK_RADIUS, h.center[1] * DISK_RADIUS, 0.052);
          ring.raycast = () => {};
          group.add(ring);
        }

        // Crisp Farey fraction sprites around ∂𝔻² for low-denominator boundary cusps
        if (h.den <= 3) {
          const [bx, by] = h.boundaryPoint;
          const sp = createSubBloomLabel(h.label, {
            color: h.den <= 1 ? '#fde68a' : '#bae6fd',
            scale: h.den <= 1 ? 0.145 : 0.115,
            track,
            compact: true,
            texCache,
          });
          if (sp) {
            sp.position.set(bx * (DISK_RADIUS + 0.22), by * (DISK_RADIUS + 0.22), 0.06);
            group.add(sp);
          }
        }
      }

      // Optional Dual {3, ∞} Tree Overlay
      if (d.showDual) {
        const dualMat = track(new THREE.LineBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.92 }));
        for (const de of d.dualEdges || []) {
          const pts = de.arc.map(([x, y]) => new THREE.Vector3(x * DISK_RADIUS, y * DISK_RADIUS, 0.075));
          const line = new THREE.Line(track(new THREE.BufferGeometry().setFromPoints(pts)), dualMat);
          line.raycast = () => {};
          group.add(line);
        }
      }
    }

    // ========================================================================
    // 4. Spherical Curvature K = +1 ({3, 5} Icosahedron on S²)
    // ========================================================================
    else if (d.mode === 'curvature-spherical') {
      const sphMat = track(
        new THREE.MeshStandardMaterial({
          color: 0x10b981,
          emissive: 0x059669,
          emissiveIntensity: 0.26,
          roughness: 0.25,
          transparent: true,
          opacity: 0.32,
        })
      );
      const sphMesh = new THREE.Mesh(track(new THREE.SphereGeometry(d.radius * 0.985, 36, 28)), sphMat);
      sphMesh.userData = { isStructureBody: true, part: 'sphere' };
      group.add(sphMesh);
      if (interactive) hitTargets.push(sphMesh);
      pulseMaterials.push({ mat: sphMat, base: 0.26 });

      // Great-circle geodesic edges
      for (const e of d.edges || []) {
        const pts = e.arc.map(([x, y, z]) => new THREE.Vector3(x, y, z));
        const line = new THREE.Line(
          track(new THREE.BufferGeometry().setFromPoints(pts)),
          track(new THREE.LineBasicMaterial({ color: 0x6ee7b7, transparent: true, opacity: 0.92 }))
        );
        line.raycast = () => {};
        group.add(line);
      }

      // Spherical triangle vertex beads
      d.vertices.forEach((v, idx) => {
        const mat = track(
          new THREE.MeshStandardMaterial({
            color: 0x34d399,
            emissive: 0x10b981,
            emissiveIntensity: 0.55,
          })
        );
        const bead = new THREE.Mesh(sphereGeo, mat);
        bead.scale.setScalar(0.072);
        bead.position.set(v[0], v[1], v[2]);
        bead.userData = { isStructureBody: true, vertexIndex: idx };
        group.add(bead);
        if (interactive) hitTargets.push(bead);
        beadRefs.push({ mesh: bead, mat, baseR: 0.072, index: idx, baseEmissive: 0.55 });
      });

      const lbl = createSubBloomLabel('S² · {3,5} · K=+1', { color: '#6ee7b7', scale: 0.15, track, texCache });
      if (lbl) {
        lbl.position.set(0, d.radius + 0.28, 0);
        group.add(lbl);
      }
    }

    // ========================================================================
    // 5. Euclidean Curvature K = 0 ({6, 3} Regular Hexagonal Honeycomb)
    // ========================================================================
    else if (d.mode === 'curvature-euclidean') {
      for (const tile of d.tiles || []) {
        const colHex = SHELL_PALETTE[(tile.shell + 1) % SHELL_PALETTE.length];
        const baseOpacity = tile.shell === 0 ? 0.52 : 0.3;
        const tileMat = track(
          new THREE.MeshStandardMaterial({
            color: colHex,
            emissive: colHex,
            emissiveIntensity: tile.shell === 0 ? 0.45 : 0.24,
            transparent: true,
            opacity: baseOpacity,
            side: THREE.DoubleSide,
          })
        );
        const mesh = buildDiskTilePolygonMesh(tile.center, tile.vertices, {
          radiusScale: 1.0,
          z: 0,
          material: tileMat,
          track,
        });
        if (mesh) {
          mesh.userData = { isStructureBody: true, tileId: tile.id };
          group.add(mesh);
          if (interactive) hitTargets.push(mesh);
          tileRefs.push({
            mesh,
            mat: tileMat,
            index: tile.id,
            shell: tile.shell,
            baseZ: 0,
            baseEmissive: tileMat.emissiveIntensity,
            baseOpacity,
          });
        }

        const loopPts = [...tile.vertices, tile.vertices[0]].map(
          ([x, y]) => new THREE.Vector3(x, y, 0.025)
        );
        const loop = new THREE.Line(
          track(new THREE.BufferGeometry().setFromPoints(loopPts)),
          track(new THREE.LineBasicMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.88 }))
        );
        loop.raycast = () => {};
        group.add(loop);
      }

      const lbl = createSubBloomLabel('ℝ² · {6,3} · K=0', { color: '#bae6fd', scale: 0.15, track, texCache });
      if (lbl) {
        lbl.position.set(0, 1.88, 0.05);
        group.add(lbl);
      }
    }

    return {
      group,
      hitTargets,
      updateVisuals({ elapsedTime = 0, activeRow = -1, activeVertices = [], pulseEnergy = 0 } = {}) {
        const activeSet = new Set(activeVertices || []);
        for (const tr of tileRefs) {
          const isHot = tr.index === activeRow || activeSet.has(tr.shell);
          tr.mesh.position.z = tr.baseZ + (isHot ? 0.045 : Math.sin(elapsedTime * 2 + tr.shell) * 0.008);
          tr.mat.emissiveIntensity = isHot ? 0.92 : tr.baseEmissive + pulseEnergy * 0.28;
          tr.mat.opacity = Math.min(0.82, tr.baseOpacity + (isHot ? 0.28 : pulseEnergy * 0.1));
        }
        for (const br of beadRefs) {
          const isHot = br.index === activeRow || activeSet.has(br.index % 8);
          const s = br.baseR * (isHot ? 1.4 : 1.0 + Math.sin(elapsedTime * 2.4 + br.index) * 0.05);
          br.mesh.scale.setScalar(s);
          if (br.mat && br.baseEmissive !== undefined) {
            br.mat.emissiveIntensity = isHot ? 1.05 : br.baseEmissive + pulseEnergy * 0.26;
          }
        }
        for (const pm of pulseMaterials) {
          pm.mat.emissiveIntensity = pm.base + pulseEnergy * 0.3 + Math.sin(elapsedTime * 2.1) * 0.04;
        }
      },
      dispose() {
        for (const r of disposables) r.dispose();
      },
    };
  },
};
