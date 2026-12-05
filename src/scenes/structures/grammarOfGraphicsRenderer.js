/**
 * P8.3 3D Renderer: Native Three.js 3D Grammar of Graphics (`ggplot3D`)
 *
 * Supports:
 *   - Declarative layers: geom_point (scatter), geom_path (line), geom_surface (3D mesh),
 *     geom_bar (3D columns), geom_text (crisp sub-bloom 3D text plaques), plus multi-layer combos
 *   - stat_smooth (3D OLS linear trend vector)
 *   - facet_wrap(~category): spatial small-multiples 3D coordinate frames with headers
 *   - 4 sub-bloom calibrated color palettes (cyber, viridis, plasma, spectral)
 */

import * as THREE from 'three';
import { GRAMMAR_OF_GRAPHICS_PLUGIN_ID } from '../../math/structures/grammarOfGraphicsPlugin.js';

function samplePaletteColor(tRaw, palette, out) {
  const t = Math.max(0, Math.min(1, tRaw));
  if (palette === 'viridis') {
    out.setHSL(0.72 - t * 0.54, 0.74, 0.32 + t * 0.3);
    return out;
  }
  if (palette === 'plasma') {
    out.setHSL(0.82 - t * 0.66, 0.82, 0.34 + t * 0.3);
    return out;
  }
  if (palette === 'spectral') {
    out.setHSL(0.66 - t * 0.64, 0.78, 0.42);
    return out;
  }
  // 'cyber': vibrant emerald -> cyan -> violet -> rose
  out.setHSL((0.46 + t * 0.52) % 1.0, 0.82, 0.48);
  return out;
}

function makeAxisSprite(text, { color = '#cbd5e1', border = '#10b981', scale = 0.18, widthPx = 260, fontPx = 26, track }) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = widthPx;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = 'rgba(6, 11, 24, 0.94)';
    ctx.beginPath();
    ctx.roundRect(4, 5, widthPx - 8, 54, 10);
    ctx.fill();
    ctx.strokeStyle = border;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.font = `700 ${fontPx}px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(text).slice(0, 18), widthPx / 2, 33, widthPx - 18);
  }
  const tex = track(new THREE.CanvasTexture(canvas));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const mat = track(
    new THREE.SpriteMaterial({
      map: tex,
      color: new THREE.Color(0.76, 0.78, 0.8),
      transparent: true,
      depthWrite: false,
    })
  );
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(scale * (widthPx / 64), scale, 1);
  sprite.raycast = () => {};
  return sprite;
}

/**
 * Builds a smooth triangulated 3D surface mesh for either gridded or scattered points.
 */
function buildSurfaceMesh(points, { size, gridShape, palette, track }) {
  const half = size * 0.5;
  let cols = 12;
  let rows = 12;
  let heights;
  let colorsT;

  if (gridShape && gridShape[0] * gridShape[1] === points.length) {
    [cols, rows] = gridShape;
    heights = new Float32Array(cols * rows);
    colorsT = new Float32Array(cols * rows);
    for (let i = 0; i < points.length; i += 1) {
      heights[i] = points[i].ny;
      colorsT[i] = points[i].colorT;
    }
  } else {
    // Inverse-distance weighted interpolation onto a clean 14×14 grid so ANY dataset works as a 3D surface!
    cols = 14;
    rows = 14;
    heights = new Float32Array(cols * rows);
    colorsT = new Float32Array(cols * rows);
    for (let i = 0; i < cols; i += 1) {
      const u = i / (cols - 1);
      for (let j = 0; j < rows; j += 1) {
        const v = j / (rows - 1);
        let wSum = 0;
        let hSum = 0;
        let cSum = 0;
        for (const p of points) {
          const d2 = (p.nx - u) ** 2 + (p.nz - v) ** 2 + 0.008;
          const w = 1 / d2;
          wSum += w;
          hSum += w * p.ny;
          cSum += w * p.colorT;
        }
        heights[i * rows + j] = wSum > 0 ? hSum / wSum : 0.5;
        colorsT[i * rows + j] = wSum > 0 ? cSum / wSum : 0.5;
      }
    }
  }

  const positions = new Float32Array(cols * rows * 3);
  const colors = new Float32Array(cols * rows * 3);
  const tmpC = new THREE.Color();

  for (let i = 0; i < cols; i += 1) {
    const u = i / Math.max(1, cols - 1);
    for (let j = 0; j < rows; j += 1) {
      const v = j / Math.max(1, rows - 1);
      const idx = i * rows + j;
      positions[idx * 3] = (u - 0.5) * size;
      positions[idx * 3 + 1] = (heights[idx] - 0.5) * size;
      positions[idx * 3 + 2] = (v - 0.5) * size;
      samplePaletteColor(colorsT[idx], palette, tmpC);
      colors[idx * 3] = tmpC.r;
      colors[idx * 3 + 1] = tmpC.g;
      colors[idx * 3 + 2] = tmpC.b;
    }
  }

  const indices = [];
  for (let i = 0; i < cols - 1; i += 1) {
    for (let j = 0; j < rows - 1; j += 1) {
      const a = i * rows + j;
      const b = (i + 1) * rows + j;
      const c = (i + 1) * rows + (j + 1);
      const d = i * rows + (j + 1);
      indices.push(a, b, d, b, c, d);
    }
  }

  const geo = track(new THREE.BufferGeometry());
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const solidMat = track(
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.42,
      metalness: 0.12,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.88,
    })
  );
  const mesh = new THREE.Mesh(geo, solidMat);
  mesh.userData = { isStructureBody: true };

  const wire = new THREE.Mesh(
    geo,
    track(
      new THREE.MeshBasicMaterial({
        color: 0x0f172a,
        wireframe: true,
        transparent: true,
        opacity: 0.25,
      })
    )
  );
  wire.position.y = 0.004;
  wire.raycast = () => {};
  mesh.add(wire);

  // Subtle drop skirt grid at bottom
  const floorLine = new THREE.LineSegments(
    track(new THREE.EdgesGeometry(track(new THREE.PlaneGeometry(size, size)))),
    track(new THREE.LineBasicMaterial({ color: 0x334155, transparent: true, opacity: 0.4 }))
  );
  floorLine.rotation.x = Math.PI / 2;
  floorLine.position.y = -half;
  floorLine.raycast = () => {};
  mesh.add(floorLine);

  return mesh;
}

export const grammarOfGraphicsRenderer = {
  structureId: GRAMMAR_OF_GRAPHICS_PLUGIN_ID,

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

    if (!d || !Array.isArray(d.points)) {
      return { group, hitTargets, updateVisuals() {}, dispose() {} };
    }

    const facetCount = d.facetValues.length;
    const isFaceted = facetCount > 1;
    const gridCols = facetCount <= 1 ? 1 : facetCount <= 2 ? 2 : facetCount <= 4 ? 2 : 3;
    const gridRows = Math.ceil(facetCount / gridCols);
    const frameSize = isFaceted ? (facetCount <= 2 ? 1.85 : 1.42) : 2.85;
    const gap = isFaceted ? 0.62 : 0;

    const scanPlanes = [];
    const tmpColor = new THREE.Color();
    const dummy = new THREE.Object3D();

    const sphereGeo = track(new THREE.SphereGeometry(1, 14, 12));
    const barGeo = track(new THREE.BoxGeometry(1, 1, 1));

    for (let fIdx = 0; fIdx < facetCount; fIdx += 1) {
      const fLabel = d.facetValues[fIdx];
      const fPts = isFaceted ? d.points.filter((p) => p.facetIdx === fIdx) : d.points;
      const facetGroup = new THREE.Group();

      if (isFaceted) {
        const col = fIdx % gridCols;
        const row = Math.floor(fIdx / gridCols);
        const cx = (col - (gridCols - 1) / 2) * (frameSize + gap);
        const cy = ((gridRows - 1) / 2 - row) * (frameSize + gap * 0.85);
        facetGroup.position.set(cx, cy, 0);
      }
      group.add(facetGroup);

      const half = frameSize * 0.5;
      const to3D = (nx, ny, nz) => [(nx - 0.5) * frameSize, (ny - 0.5) * frameSize, (nz - 0.5) * frameSize];

      // 3D Coordinate Frame + Floor Grid
      const frameWire = new THREE.LineSegments(
        track(new THREE.EdgesGeometry(track(new THREE.BoxGeometry(frameSize, frameSize, frameSize)))),
        track(new THREE.LineBasicMaterial({ color: 0x334155, transparent: true, opacity: 0.42 }))
      );
      frameWire.raycast = () => {};
      facetGroup.add(frameWire);

      const floorGrid = new THREE.GridHelper(frameSize, isFaceted ? 4 : 8, 0x334155, 0x1e293b);
      floorGrid.position.y = -half;
      floorGrid.raycast = () => {};
      facetGroup.add(floorGrid);

      // Colored Axis Bars
      const addAxis = (p1, p2, hex) => {
        const l = new THREE.Line(
          track(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(...p1), new THREE.Vector3(...p2)])),
          track(new THREE.LineBasicMaterial({ color: hex, transparent: true, opacity: 0.9 }))
        );
        l.raycast = () => {};
        facetGroup.add(l);
      };
      addAxis([-half, -half, half], [half, -half, half], 0x34d399);
      addAxis([-half, -half, half], [-half, half, half], 0x38bdf8);
      addAxis([-half, -half, -half], [-half, -half, half], 0xc084fc);

      // Facet Header or Global Axis Labels
      if (isFaceted) {
        const header = makeAxisSprite(`${d.facetCol}: ${fLabel}`, {
          color: '#dbe7f5',
          border: '#34d399',
          scale: 0.16,
          widthPx: 260,
          fontPx: 25,
          track,
        });
        if (header) {
          header.position.set(0, half + 0.18, 0);
          facetGroup.add(header);
        }
      } else {
        const xSp = makeAxisSprite(`x: ${d.aes.x}`, { border: '#34d399', scale: 0.18, track });
        if (xSp) {
          xSp.position.set(0, -half - 0.24, half + 0.12);
          facetGroup.add(xSp);
        }
        const ySp = makeAxisSprite(`y: ${d.aes.y}`, { border: '#38bdf8', scale: 0.18, track });
        if (ySp) {
          ySp.position.set(-half - 0.34, 0, half + 0.12);
          facetGroup.add(ySp);
        }
        const zSp = makeAxisSprite(`z: ${d.aes.z}`, { border: '#c084fc', scale: 0.18, track });
        if (zSp) {
          zSp.position.set(-half - 0.28, -half - 0.22, 0);
          facetGroup.add(zSp);
        }
      }

      const wantsScatter = d.geom === 'scatter' || d.geom === 'scatter+line' || d.geom === 'scatter+text';
      const wantsLine = d.geom === 'line' || d.geom === 'scatter+line';
      const wantsSurface = d.geom === 'surface';
      const wantsBar = d.geom === 'bar';
      const wantsText = d.geom === 'text' || d.geom === 'scatter+text';

      // GEOM: SURFACE
      if (wantsSurface && fPts.length >= 4) {
        const surf = buildSurfaceMesh(fPts, {
          size: frameSize,
          gridShape: isFaceted ? null : d.gridShape,
          palette: d.palette,
          track,
        });
        facetGroup.add(surf);
        if (interactive) hitTargets.push(surf);
      }

      // GEOM: SCATTER (InstancedMesh)
      if (wantsScatter && fPts.length > 0) {
        const ptMat = track(
          new THREE.MeshStandardMaterial({
            color: 0xffffff,
            roughness: 0.25,
            metalness: 0.15,
          })
        );
        const inst = new THREE.InstancedMesh(sphereGeo, ptMat, fPts.length);
        inst.userData = { isStructureBody: true };
        const baseR = frameSize * (fPts.length > 200 ? 0.014 : fPts.length > 60 ? 0.022 : 0.032);
        for (let i = 0; i < fPts.length; i += 1) {
          const p = fPts[i];
          const [px, py, pz] = to3D(p.nx, p.ny, p.nz);
          const r = baseR * (0.65 + p.ns * 1.05);
          dummy.position.set(px, py, pz);
          dummy.scale.set(r, r, r);
          dummy.rotation.set(0, 0, 0);
          dummy.updateMatrix();
          inst.setMatrixAt(i, dummy.matrix);
          samplePaletteColor(p.colorT, d.palette, tmpColor);
          inst.setColorAt(i, tmpColor);
        }
        inst.instanceMatrix.needsUpdate = true;
        if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
        facetGroup.add(inst);
        if (interactive) hitTargets.push(inst);

        // Clean vertical stems to floor for small/medium scatter plots
        if (fPts.length <= 60) {
          const stemPos = new Float32Array(fPts.length * 6);
          for (let i = 0; i < fPts.length; i += 1) {
            const [px, py, pz] = to3D(fPts[i].nx, fPts[i].ny, fPts[i].nz);
            stemPos[i * 6] = px;
            stemPos[i * 6 + 1] = -half;
            stemPos[i * 6 + 2] = pz;
            stemPos[i * 6 + 3] = px;
            stemPos[i * 6 + 4] = py;
            stemPos[i * 6 + 5] = pz;
          }
          const stemGeo = track(new THREE.BufferGeometry());
          stemGeo.setAttribute('position', new THREE.BufferAttribute(stemPos, 3));
          const stems = new THREE.LineSegments(
            stemGeo,
            track(new THREE.LineBasicMaterial({ color: 0x475569, transparent: true, opacity: 0.32 }))
          );
          stems.raycast = () => {};
          facetGroup.add(stems);
        }
      }

      // GEOM: LINE / PATH (grouped by color category when categorical, or continuous vertex-colored path when numeric)
      if (wantsLine && fPts.length >= 2) {
        const groups = d.colorIsNumeric
          ? [fPts]
          : [...new Set(fPts.map((p) => p.colorKey))].map((k) => fPts.filter((p) => p.colorKey === k));
        for (const seq of groups) {
          if (seq.length < 2) continue;
          const posArr = new Float32Array(seq.length * 3);
          const colArr = new Float32Array(seq.length * 3);
          for (let i = 0; i < seq.length; i += 1) {
            const [px, py, pz] = to3D(seq[i].nx, seq[i].ny, seq[i].nz);
            posArr[i * 3] = px;
            posArr[i * 3 + 1] = py;
            posArr[i * 3 + 2] = pz;
            samplePaletteColor(seq[i].colorT, d.palette, tmpColor);
            colArr[i * 3] = tmpColor.r;
            colArr[i * 3 + 1] = tmpColor.g;
            colArr[i * 3 + 2] = tmpColor.b;
          }
          const lineGeo = track(new THREE.BufferGeometry());
          lineGeo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
          lineGeo.setAttribute('color', new THREE.BufferAttribute(colArr, 3));
          const line = new THREE.Line(
            lineGeo,
            track(new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.92 }))
          );
          line.userData = { isStructureBody: true };
          facetGroup.add(line);
          if (interactive && !wantsScatter) hitTargets.push(line);
        }
      }

      // GEOM: BAR / VOXEL COLUMNS
      if (wantsBar && fPts.length > 0) {
        const barMat = track(
          new THREE.MeshStandardMaterial({
            color: 0xffffff,
            roughness: 0.3,
            metalness: 0.2,
          })
        );
        const inst = new THREE.InstancedMesh(barGeo, barMat, fPts.length);
        inst.userData = { isStructureBody: true };
        const w = frameSize / Math.max(6, Math.sqrt(fPts.length) * 2.2);
        for (let i = 0; i < fPts.length; i += 1) {
          const p = fPts[i];
          const [px, py, pz] = to3D(p.nx, p.ny, p.nz);
          const h = Math.max(0.05, py + half);
          dummy.position.set(px, -half + h * 0.5, pz);
          dummy.scale.set(w, h, w);
          dummy.rotation.set(0, 0, 0);
          dummy.updateMatrix();
          inst.setMatrixAt(i, dummy.matrix);
          samplePaletteColor(p.colorT, d.palette, tmpColor);
          inst.setColorAt(i, tmpColor);
        }
        inst.instanceMatrix.needsUpdate = true;
        if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
        facetGroup.add(inst);
        if (interactive) hitTargets.push(inst);
      }

      // GEOM: 3D TEXT LABELS (Crisp Sub-Bloom 3D Labels positioned right on observations!)
      if (wantsText && fPts.length > 0) {
        const maxLabels = isFaceted ? 18 : 44;
        const stride = Math.max(1, Math.ceil(fPts.length / maxLabels));
        for (let i = 0; i < fPts.length; i += stride) {
          const p = fPts[i];
          const [px, py, pz] = to3D(p.nx, p.ny, p.nz);
          samplePaletteColor(p.colorT, d.palette, tmpColor);
          const hex = `#${tmpColor.getHexString()}`;
          const sp = makeAxisSprite(p.label, {
            color: '#e2e8f0',
            border: hex,
            scale: isFaceted ? 0.11 : 0.145,
            widthPx: 180,
            fontPx: 26,
            track,
          });
          if (sp) {
            sp.position.set(px, py + (wantsScatter ? 0.12 : 0), pz);
            facetGroup.add(sp);
          }
        }
      }

      // STAT: SMOOTH TREND LINE (3D OLS Regression Vector)
      if (d.stat === 'smooth-trend' && d.trendLine?.length === 2) {
        const [a, b] = d.trendLine;
        const pA = new THREE.Vector3(...to3D(a.nx, a.ny, a.nz));
        const pB = new THREE.Vector3(...to3D(b.nx, b.ny, b.nz));
        const curve = new THREE.LineCurve3(pA, pB);
        const tube = new THREE.Mesh(
          track(new THREE.TubeGeometry(curve, 12, frameSize * 0.012, 8, false)),
          track(
            new THREE.MeshStandardMaterial({
              color: 0xfbbf24,
              emissive: 0xd97706,
              emissiveIntensity: 0.45,
              roughness: 0.25,
            })
          )
        );
        tube.raycast = () => {};
        facetGroup.add(tube);
      }

      // Soundproof sweeping X-cursor plane inside each frame
      const scan = new THREE.Mesh(
        track(new THREE.PlaneGeometry(frameSize, frameSize)),
        track(
          new THREE.MeshBasicMaterial({
            color: 0x10b981,
            transparent: true,
            opacity: 0.14,
            side: THREE.DoubleSide,
            depthWrite: false,
          })
        )
      );
      scan.rotation.y = Math.PI / 2;
      scan.visible = false;
      scan.raycast = () => {};
      facetGroup.add(scan);
      scanPlanes.push({ mesh: scan, frameSize });
    }

    return {
      group,
      hitTargets,
      updateVisuals({ activeStep = -1 } = {}) {
        const lit = activeStep >= 0;
        const frac = lit ? ((activeStep % 12) + 0.5) / 12 - 0.5 : 0;
        for (const s of scanPlanes) {
          s.mesh.visible = lit;
          if (lit) s.mesh.position.x = frac * s.frameSize;
        }
      },
      dispose() {
        for (const r of disposables) r.dispose();
      },
    };
  },
};
