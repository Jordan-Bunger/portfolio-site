/**
 * P8.6 Wave 2 3D Renderer: Cellular Automata, L-Systems & Fractals
 * Uses THREE.InstancedMesh cleanly for:
 *   1. Wolfram 1D Elementary CA Cylindrical Towers / Planar Spacetime Grids
 *   2. Conway's Game of Life 3D Spacetime Voxel Stacks
 *   3. Menger Sponge (20^d cubes) & Sierpiński Tetrahedron (4^d tetrahedra) IFS Fractals
 * Plus:
 *   4. Glowing 3D Turtle Line/Tube Branches for L-Systems (Fern3D, Hilbert3D, Dragon)
 *   5. Vertex-Colored Smooth 3D BufferGeometry Surface for Julia / Mandelbrot Heightfields
 *
 * All 3D canvas text sprites are calibrated strictly below the 0.85 UnrealBloomPass threshold.
 */

import * as THREE from 'three';
import { CELLULAR_FRACTALS_PLUGIN_ID } from '../../math/structures/cellularFractalsPlugin.js';

function createSubBloomLabel(text, { color = '#dce6f2', scale = 0.15, track, width = 320, height = 72 }) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, width, height);
    ctx.font = '800 30px ui-monospace, SFMono-Regular, Menlo, Consolas, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 7;
    ctx.strokeStyle = 'rgba(4, 8, 18, 0.94)';
    ctx.strokeText(String(text).slice(0, 26), width / 2, height / 2, width - 16);
    ctx.fillStyle = color;
    ctx.fillText(String(text).slice(0, 26), width / 2, height / 2, width - 16);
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
  sp.scale.set(scale * (width / height), scale, 1);
  sp.raycast = () => {};
  return sp;
}

export const cellularFractalsRenderer = {
  structureId: CELLULAR_FRACTALS_PLUGIN_ID,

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

    let spinTarget = null;
    let pulseMaterial = null;
    let baseEmissive = 0.42;
    let scanRing = null;
    let scanMinY = -1.0;
    let scanMaxY = 1.0;

    // ------------------------------------------------------------------------
    // 1. 1D Elementary CA Spacetime Tower (InstancedMesh)
    // ------------------------------------------------------------------------
    if (d.mode === 'eca') {
      const tower = new THREE.Group();
      group.add(tower);
      spinTarget = tower;

      const liveCoords = [];
      for (let g = 0; g < d.generations; g += 1) {
        for (let i = 0; i < d.width; i += 1) {
          if (d.rows[g][i]) liveCoords.push({ g, i });
        }
      }

      const count = Math.max(1, liveCoords.length);
      const cellH = Math.min(0.16, 2.2 / Math.max(1, d.generations));
      const radius = 0.92;
      const cellW = d.layout === 'cylinder' ? (2 * Math.PI * radius) / d.width * 0.84 : Math.min(0.14, 2.6 / d.width);
      const geo = track(new THREE.BoxGeometry(cellW, cellH * 0.88, cellW * 0.88));
      const mat = track(
        new THREE.MeshStandardMaterial({
          color: 0xffffff,
          emissive: 0x0f766e,
          emissiveIntensity: 0.42,
          roughness: 0.24,
          metalness: 0.18,
        })
      );
      pulseMaterial = mat;
      baseEmissive = 0.42;

      const instMesh = new THREE.InstancedMesh(geo, mat, count);
      const dummy = new THREE.Object3D();
      const color = new THREE.Color();
      const totalH = d.generations * cellH;
      scanMinY = -totalH * 0.5;
      scanMaxY = totalH * 0.5;

      liveCoords.forEach(({ g, i }, idx) => {
        const y = totalH * 0.5 - g * cellH;
        if (d.layout === 'cylinder') {
          const theta = (i / d.width) * Math.PI * 2;
          dummy.position.set(Math.cos(theta) * radius, y, Math.sin(theta) * radius);
          dummy.rotation.set(0, -theta + Math.PI / 2, 0);
        } else {
          const x = (i - (d.width - 1) * 0.5) * (cellW * 1.12);
          dummy.position.set(x, y, 0);
          dummy.rotation.set(0, 0, 0);
        }
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        instMesh.setMatrixAt(idx, dummy.matrix);

        const t = g / Math.max(1, d.generations - 1);
        color.setHSL(0.47 - t * 0.22, 0.82, 0.55);
        instMesh.setColorAt(idx, color);
      });
      instMesh.instanceMatrix.needsUpdate = true;
      if (instMesh.instanceColor) instMesh.instanceColor.needsUpdate = true;
      instMesh.userData = { isStructureBody: true };
      tower.add(instMesh);
      if (interactive) hitTargets.push(instMesh);

      // Subtle inner core cylinder when in cylinder layout
      if (d.layout === 'cylinder') {
        const core = new THREE.Mesh(
          track(new THREE.CylinderGeometry(radius * 0.86, radius * 0.86, totalH, 24, 1, true)),
          track(
            new THREE.MeshBasicMaterial({
              color: 0x0f172a,
              transparent: true,
              opacity: 0.42,
              side: THREE.DoubleSide,
              depthWrite: false,
            })
          )
        );
        core.raycast = () => {};
        tower.add(core);

        scanRing = new THREE.Mesh(
          track(new THREE.TorusGeometry(radius + 0.14, 0.014, 8, 40)),
          track(new THREE.MeshBasicMaterial({ color: 0x5eead4, transparent: true, opacity: 0.72 }))
        );
        scanRing.rotation.x = Math.PI / 2;
        scanRing.raycast = () => {};
        tower.add(scanRing);
      }

      const lbl = createSubBloomLabel(`Rule ${d.rule} · H₃=${d.blockEntropy3.toFixed(2)}b`, {
        color: '#5eead4',
        scale: 0.145,
        track,
      });
      if (lbl) {
        lbl.position.set(0, totalH * 0.5 + 0.34, 0);
        group.add(lbl);
      }
    }

    // ------------------------------------------------------------------------
    // 2. Conway's Game of Life 3D Spacetime Stack (InstancedMesh)
    // ------------------------------------------------------------------------
    else if (d.mode === 'gol') {
      const stackGroup = new THREE.Group();
      group.add(stackGroup);
      spinTarget = stackGroup;

      const spacing = 2.0 / Math.max(1, d.size);
      const layerH = Math.min(0.22, 2.2 / Math.max(1, d.steps));
      const geo = track(new THREE.BoxGeometry(spacing * 0.84, layerH * 0.65, spacing * 0.84));
      const mat = track(
        new THREE.MeshStandardMaterial({
          color: 0xffffff,
          emissive: 0x0d9488,
          emissiveIntensity: 0.46,
          roughness: 0.22,
          metalness: 0.2,
        })
      );
      pulseMaterial = mat;
      baseEmissive = 0.46;

      const count = Math.max(1, d.liveVoxels.length);
      const instMesh = new THREE.InstancedMesh(geo, mat, count);
      const dummy = new THREE.Object3D();
      const color = new THREE.Color();
      const halfGrid = (d.size - 1) * 0.5;
      const totalH = (d.steps - 1) * layerH;
      scanMinY = -totalH * 0.5;
      scanMaxY = totalH * 0.5;

      d.liveVoxels.forEach(({ r, c, t }, idx) => {
        const x = (c - halfGrid) * spacing;
        const z = (r - halfGrid) * spacing;
        const y = -totalH * 0.5 + t * layerH;
        dummy.position.set(x, y, z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        instMesh.setMatrixAt(idx, dummy.matrix);

        const frac = t / Math.max(1, d.steps - 1);
        color.setHSL(0.52 - frac * 0.34, 0.84, 0.56);
        instMesh.setColorAt(idx, color);
      });
      instMesh.instanceMatrix.needsUpdate = true;
      if (instMesh.instanceColor) instMesh.instanceColor.needsUpdate = true;
      instMesh.userData = { isStructureBody: true };
      stackGroup.add(instMesh);
      if (interactive) hitTargets.push(instMesh);

      // Wireframe spacetime bounding box
      const frame = new THREE.LineSegments(
        track(new THREE.EdgesGeometry(track(new THREE.BoxGeometry(d.size * spacing, totalH + layerH, d.size * spacing)))),
        track(new THREE.LineBasicMaterial({ color: 0x14b8a6, transparent: true, opacity: 0.32 }))
      );
      frame.raycast = () => {};
      stackGroup.add(frame);

      const lbl = createSubBloomLabel(`Life (${d.pattern}) · ${d.totalVoxels} voxels`, {
        color: '#5eead4',
        scale: 0.145,
        track,
      });
      if (lbl) {
        lbl.position.set(0, totalH * 0.5 + 0.36, 0);
        group.add(lbl);
      }
    }

    // ------------------------------------------------------------------------
    // 3. 3D IFS Fractals: Menger Sponge & Sierpiński Tetrahedron (InstancedMesh)
    // ------------------------------------------------------------------------
    else if (d.mode === 'ifs') {
      const ifsGroup = new THREE.Group();
      group.add(ifsGroup);
      spinTarget = ifsGroup;

      const geo =
        d.fractalKind === 'menger'
          ? track(new THREE.BoxGeometry(d.cellSize * 0.94, d.cellSize * 0.94, d.cellSize * 0.94))
          : track(new THREE.TetrahedronGeometry(d.cellSize * 0.96, 0));

      const mat = track(
        new THREE.MeshStandardMaterial({
          color: 0xffffff,
          emissive: 0x0f766e,
          emissiveIntensity: 0.38,
          roughness: 0.25,
          metalness: 0.25,
        })
      );
      pulseMaterial = mat;
      baseEmissive = 0.38;

      const instMesh = new THREE.InstancedMesh(geo, mat, Math.max(1, d.centers.length));
      const dummy = new THREE.Object3D();
      const color = new THREE.Color();

      d.centers.forEach(([x, y, z], idx) => {
        dummy.position.set(x, y, z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        instMesh.setMatrixAt(idx, dummy.matrix);

        const dist = Math.hypot(x, y, z) / 1.7;
        color.setHSL(0.46 + dist * 0.18, 0.78, 0.48 + (y + 1.2) * 0.08);
        instMesh.setColorAt(idx, color);
      });
      instMesh.instanceMatrix.needsUpdate = true;
      if (instMesh.instanceColor) instMesh.instanceColor.needsUpdate = true;
      instMesh.userData = { isStructureBody: true };
      ifsGroup.add(instMesh);
      if (interactive) hitTargets.push(instMesh);

      const lbl = createSubBloomLabel(`D_H = ${d.hausdorffDim.toFixed(4)} (${d.count} cells)`, {
        color: '#5eead4',
        scale: 0.145,
        track,
        width: 340,
      });
      if (lbl) {
        lbl.position.set(0, 1.48, 0);
        group.add(lbl);
      }
    }

    // ------------------------------------------------------------------------
    // 4. 3D Parametric L-System Glowing Turtle Branches
    // ------------------------------------------------------------------------
    else if (d.mode === 'lsystem') {
      const treeGroup = new THREE.Group();
      group.add(treeGroup);
      spinTarget = treeGroup;

      const posArr = [];
      const colArr = [];
      const cRoot = new THREE.Color(0x0ea5e9);
      const cMid = new THREE.Color(0x14b8a6);
      const cTip = new THREE.Color(0xa7f3d0);
      const tmp = new THREE.Color();
      const total = Math.max(1, d.segments.length);

      d.segments.forEach((seg, idx) => {
        posArr.push(seg.from[0], seg.from[1], seg.from[2], seg.to[0], seg.to[1], seg.to[2]);
        const t = idx / total;
        if (t < 0.5) tmp.lerpColors(cRoot, cMid, t * 2);
        else tmp.lerpColors(cMid, cTip, (t - 0.5) * 2);
        colArr.push(tmp.r, tmp.g, tmp.b, tmp.r, tmp.g, tmp.b);
      });

      const lineGeo = track(new THREE.BufferGeometry());
      lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(posArr, 3));
      lineGeo.setAttribute('color', new THREE.Float32BufferAttribute(colArr, 3));
      const lines = new THREE.LineSegments(
        lineGeo,
        track(new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.94 }))
      );
      lines.raycast = () => {};
      treeGroup.add(lines);

      // Instanced glowing node beads at branch endpoints for crisp 3D depth + click target
      const stepStride = Math.max(1, Math.floor(d.segments.length / 180));
      const sampled = d.segments.filter((_, idx) => idx % stepStride === 0);
      const beadGeo = track(new THREE.SphereGeometry(0.032, 8, 8));
      const beadMat = track(
        new THREE.MeshStandardMaterial({
          color: 0x2dd4bf,
          emissive: 0x14b8a6,
          emissiveIntensity: 0.65,
          roughness: 0.2,
        })
      );
      pulseMaterial = beadMat;
      baseEmissive = 0.65;
      const beads = new THREE.InstancedMesh(beadGeo, beadMat, Math.max(1, sampled.length));
      const dummy = new THREE.Object3D();
      sampled.forEach((seg, idx) => {
        dummy.position.set(seg.to[0], seg.to[1], seg.to[2]);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        beads.setMatrixAt(idx, dummy.matrix);
      });
      beads.instanceMatrix.needsUpdate = true;
      beads.userData = { isStructureBody: true };
      treeGroup.add(beads);
      if (interactive) hitTargets.push(beads);

      const lbl = createSubBloomLabel(`${d.grammarName} · ${d.segmentCount} segs`, {
        color: '#5eead4',
        scale: 0.145,
        track,
        width: 360,
      });
      if (lbl) {
        lbl.position.set(0, 1.52, 0);
        group.add(lbl);
      }
    }

    // ------------------------------------------------------------------------
    // 5. Julia / Mandelbrot 3D Smooth Escape-Time Heightfield Surface
    // ------------------------------------------------------------------------
    else if (d.mode === 'julia') {
      const surfGroup = new THREE.Group();
      surfGroup.rotation.x = 0.12;
      group.add(surfGroup);
      spinTarget = surfGroup;

      const N = d.gridSize;
      const span = 2.6;
      const positions = [];
      const colors = [];
      const indices = [];
      const col = new THREE.Color();

      for (let iy = 0; iy < N; iy += 1) {
        for (let ix = 0; ix < N; ix += 1) {
          const h = d.heights[iy][ix];
          const x = (ix / (N - 1) - 0.5) * span;
          const z = (iy / (N - 1) - 0.5) * span;
          const y = -0.55 + h * 1.25;
          positions.push(x, y, z);

          // Deep indigo valley -> teal slope -> glowing gold-emerald bounded plateau
          if (h > 0.96) {
            col.setRGB(0.2, 0.92, 0.78);
          } else {
            col.setHSL(0.66 - h * 0.45, 0.82, 0.22 + h * 0.46);
          }
          colors.push(col.r, col.g, col.b);
        }
      }

      for (let iy = 0; iy < N - 1; iy += 1) {
        for (let ix = 0; ix < N - 1; ix += 1) {
          const a = iy * N + ix;
          const b = iy * N + ix + 1;
          const c = (iy + 1) * N + ix + 1;
          const dd = (iy + 1) * N + ix;
          indices.push(a, dd, b, b, dd, c);
        }
      }

      const geo = track(new THREE.BufferGeometry());
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      geo.setIndex(indices);
      geo.computeVertexNormals();

      const surfMat = track(
        new THREE.MeshStandardMaterial({
          vertexColors: true,
          emissive: 0x0f766e,
          emissiveIntensity: 0.24,
          roughness: 0.28,
          metalness: 0.18,
          side: THREE.DoubleSide,
        })
      );
      pulseMaterial = surfMat;
      baseEmissive = 0.24;

      const mesh = new THREE.Mesh(geo, surfMat);
      mesh.userData = { isStructureBody: true };
      surfGroup.add(mesh);
      if (interactive) hitTargets.push(mesh);

      // Crisp wireframe contour overlay
      const wire = new THREE.Mesh(
        geo,
        track(
          new THREE.MeshBasicMaterial({
            color: 0x5eead4,
            wireframe: true,
            transparent: true,
            opacity: 0.18,
          })
        )
      );
      wire.position.y = 0.006;
      wire.raycast = () => {};
      surfGroup.add(wire);

      const lbl = createSubBloomLabel(
        d.isMandelbrot ? 'Mandelbrot Potential Surface' : `Julia c = ${d.cRe.toFixed(2)} + ${d.cIm.toFixed(2)}i`,
        { color: '#5eead4', scale: 0.145, track, width: 360 }
      );
      if (lbl) {
        lbl.position.set(0, 1.18, 0);
        group.add(lbl);
      }
    }

    return {
      group,
      hitTargets,
      updateVisuals({ elapsedTime = 0, activeRow = -1, pulseEnergy = 0 } = {}) {
        if (spinTarget) {
          spinTarget.rotation.y = elapsedTime * 0.16;
        }
        if (pulseMaterial) {
          pulseMaterial.emissiveIntensity = baseEmissive + pulseEnergy * 0.42 + (activeRow >= 0 ? 0.14 : 0);
        }
        if (scanRing) {
          const frac = activeRow >= 0 && d.generations ? (activeRow % d.generations) / Math.max(1, d.generations - 1) : (elapsedTime * 0.22) % 1;
          scanRing.position.y = scanMaxY - frac * (scanMaxY - scanMinY);
        }
      },
      dispose() {
        for (const r of disposables) r.dispose();
      },
    };
  },
};
