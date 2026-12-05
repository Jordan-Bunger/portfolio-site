/**
 * P8.3 3D Renderer: Physical 3-Indexed 3D Data Cubes, Multi-Sheet Spreadsheets & Tensors
 *
 * - High-performance InstancedMesh for up to 12³ = 1,728 voxels/pillars
 * - Translucent ghost lattice for cells excluded by Slice / Dice filters
 * - Crisp sub-bloom (< 0.80 luminance) 3D axis headers, tick labels & 3D numeric value plaques
 * - Active Slice plane frame & Soundproof step illumination
 */

import * as THREE from 'three';
import { DATA_CUBES_PLUGIN_ID } from '../../math/structures/dataCubesPlugin.js';

function sampleCubeColor(cell, dims, colorMode, targetColor) {
  if (colorMode === 'rgb') {
    const [nx, ny, nz] = dims;
    const r = nx > 1 ? cell.x / (nx - 1) : 0.8;
    const g = ny > 1 ? cell.y / (ny - 1) : 0.8;
    const b = nz > 1 ? cell.z / (nz - 1) : 0.8;
    targetColor.setRGB(0.12 + r * 0.72, 0.12 + g * 0.72, 0.12 + b * 0.72);
    return targetColor;
  }
  const t = Math.max(0, Math.min(1, cell.norm));
  if (colorMode === 'diverging') {
    // Cool blue (-t) -> slate neutral -> warm coral (+t)
    if (t < 0.5) {
      const k = t * 2;
      targetColor.setRGB(0.1 + k * 0.65, 0.42 + k * 0.36, 0.82 - k * 0.04);
    } else {
      const k = (t - 0.5) * 2;
      targetColor.setRGB(0.75 + k * 0.12, 0.78 - k * 0.54, 0.78 - k * 0.52);
    }
    return targetColor;
  }
  if (colorMode === 'viridis') {
    // Deep indigo -> teal -> emerald -> warm amber (sub-bloom calibrated)
    targetColor.setHSL(0.68 - t * 0.52, 0.72, 0.28 + t * 0.34);
    return targetColor;
  }
  // Default 'thermal': deep cyan -> emerald -> gold -> magenta-coral
  targetColor.setHSL(0.56 - t * 0.52, 0.78, 0.3 + t * 0.32);
  return targetColor;
}

function createCrispSprite(text, { color = '#cbd5e1', border = '#38bdf8', scale = 0.22, fontPx = 28, widthPx = 280, track }) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = widthPx;
  canvas.height = 68;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = 'rgba(6, 11, 24, 0.92)';
    ctx.beginPath();
    ctx.roundRect(4, 6, widthPx - 8, 56, 10);
    ctx.fill();
    ctx.strokeStyle = border;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.font = `700 ${fontPx}px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(text).slice(0, 20), widthPx / 2, 35, widthPx - 20);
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
  sprite.scale.set(scale * (widthPx / 68), scale, 1);
  sprite.raycast = () => {};
  return sprite;
}

/**
 * Renders pure floating 3D typographic text (100% transparent background — zero solid boxes!)
 * with a crisp dark outline stroke and sub-bloom luminance calibration so every glyph floats cleanly in 3D.
 */
function createFloating3DTextNode(text, { accentHex, width3D, height3D, track }) {
  const clean = String(text ?? '').trim() || '·';
  const node = new THREE.Group();

  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = 360;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const hexStr = `#${accentHex.getHexString()}`;

      // Pure floating typography: crisp dark halo stroke + luminous colored fill (zero rectangle/box!)
      const fontSize = clean.length <= 4 ? 66 : clean.length <= 8 ? 52 : 40;
      ctx.font = `800 ${fontSize}px ui-monospace, "Noto Sans JP", "Yu Gothic", SFMono-Regular, Menlo, Consolas, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 10;
      ctx.strokeStyle = 'rgba(4, 8, 18, 0.94)';
      ctx.strokeText(clean.slice(0, 14), 180, 62, 336);

      ctx.fillStyle = hexStr;
      ctx.fillText(clean.slice(0, 14), 180, 62, 336);

      // Subtle crisp white inner highlight offset for legibility across dark & light aesthetics
      ctx.fillStyle = 'rgba(235, 244, 255, 0.65)';
      ctx.fillText(clean.slice(0, 14), 180, 61, 336);
    }

    const tex = track(new THREE.CanvasTexture(canvas));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;

    const mat = track(
      new THREE.SpriteMaterial({
        map: tex,
        color: new THREE.Color(0.8, 0.82, 0.84),
        transparent: true,
        depthWrite: false,
      })
    );
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(width3D, height3D, 1);
    sprite.userData = { isStructureBody: true };
    node.add(sprite);
  }

  return node;
}

function createCellTextPlaque(text, { accentHex, width3D, height3D, depth3D, track }) {
  const clean = String(text ?? '').trim() || '·';
  const body = new THREE.Mesh(
    track(new THREE.BoxGeometry(width3D, height3D, depth3D)),
    track(
      new THREE.MeshStandardMaterial({
        color: 0x0a1324,
        emissive: accentHex,
        emissiveIntensity: 0.22,
        roughness: 0.35,
        metalness: 0.2,
      })
    )
  );
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = 224;
    canvas.height = 96;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const hexStr = `#${accentHex.getHexString()}`;
      ctx.fillStyle = 'rgba(7, 13, 28, 0.96)';
      ctx.fillRect(0, 0, 224, 96);
      ctx.strokeStyle = hexStr;
      ctx.lineWidth = 5;
      ctx.strokeRect(3, 3, 218, 90);
      ctx.fillStyle = '#dbe7f5';
      const fontSize = clean.length <= 6 ? 38 : 30;
      ctx.font = `700 ${fontSize}px ui-monospace, "Noto Sans JP", SFMono-Regular, Menlo, Consolas, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(clean.slice(0, 12), 112, 50, 204);
    }
    const tex = track(new THREE.CanvasTexture(canvas));
    tex.colorSpace = THREE.SRGBColorSpace;
    const faceMat = track(
      new THREE.MeshBasicMaterial({
        map: tex,
        color: new THREE.Color(0.76, 0.78, 0.8),
      })
    );
    const faceGeo = track(new THREE.PlaneGeometry(width3D * 0.96, height3D * 0.94));
    const front = new THREE.Mesh(faceGeo, faceMat);
    front.position.z = depth3D * 0.5 + 0.004;
    front.raycast = () => {};
    body.add(front);
    const back = new THREE.Mesh(faceGeo, faceMat);
    back.position.z = -(depth3D * 0.5 + 0.004);
    back.rotation.y = Math.PI;
    back.raycast = () => {};
    body.add(back);
  }
  return body;
}

export const dataCubesRenderer = {
  structureId: DATA_CUBES_PLUGIN_ID,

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

    if (!d || !Array.isArray(d.cells)) {
      return { group, hitTargets, updateVisuals() {}, dispose() {} };
    }

    const [nx, ny, nz] = d.dims;
    const maxDim = Math.max(nx, ny, nz, 1);
    const span = 2.75;
    const stepX = nx > 1 ? span / Math.max(nx - 1, maxDim - 1) : 0;
    const stepY = ny > 1 ? span / Math.max(ny - 1, maxDim - 1) : 0;
    const stepZ = nz > 1 ? span / Math.max(nz - 1, maxDim - 1) : 0;
    const cellPitch = span / Math.max(2, maxDim);

    const coordToPos = (x, y, z) => [
      nx > 1 ? (x - (nx - 1) / 2) * (span / Math.max(1, nx - 1)) * (nx / maxDim) : 0,
      ny > 1 ? (y - (ny - 1) / 2) * (span / Math.max(1, ny - 1)) * (ny / maxDim) : 0,
      nz > 1 ? (z - (nz - 1) / 2) * (span / Math.max(1, nz - 1)) * (nz / maxDim) : 0,
    ];

    const halfW = (nx > 1 ? (span * (nx / maxDim)) / 2 : 0.32) + cellPitch * 0.48;
    const halfH = (ny > 1 ? (span * (ny / maxDim)) / 2 : 0.32) + cellPitch * 0.48;
    const halfD = (nz > 1 ? (span * (nz / maxDim)) / 2 : 0.32) + cellPitch * 0.48;

    // 1. Sleek 3D Bounding Frame & RGB-coded Coordinate Axes (X = emerald, Y = cyan, Z = violet)
    const boxEdges = new THREE.LineSegments(
      track(new THREE.EdgesGeometry(track(new THREE.BoxGeometry(halfW * 2, halfH * 2, halfD * 2)))),
      track(new THREE.LineBasicMaterial({ color: 0x334155, transparent: true, opacity: 0.48 }))
    );
    boxEdges.raycast = () => {};
    group.add(boxEdges);

    const addAxisArrow = (from, to, colorHex, titleText, labels, axisIdx) => {
      const line = new THREE.Line(
        track(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(...from), new THREE.Vector3(...to)])),
        track(new THREE.LineBasicMaterial({ color: colorHex, transparent: true, opacity: 0.88 }))
      );
      line.raycast = () => {};
      group.add(line);

      const mid = [(from[0] + to[0]) * 0.5, (from[1] + to[1]) * 0.5, (from[2] + to[2]) * 0.5];
      const offset = axisIdx === 0 ? [0, -0.28, 0.24] : axisIdx === 1 ? [-0.34, 0, 0.24] : [-0.28, -0.26, 0];
      const cssHex = `#${new THREE.Color(colorHex).getHexString()}`;
      const titleSprite = createCrispSprite(titleText, {
        color: '#dbe7f5',
        border: cssHex,
        scale: 0.2,
        fontPx: 26,
        widthPx: 270,
        track,
      });
      if (titleSprite) {
        titleSprite.position.set(mid[0] + offset[0], mid[1] + offset[1], mid[2] + offset[2]);
        group.add(titleSprite);
      }

      // Render crisp tick labels (strided when axis > 6)
      const stride = labels.length > 6 ? Math.ceil(labels.length / 5) : 1;
      for (let i = 0; i < labels.length; i += stride) {
        const p =
          axisIdx === 0
            ? coordToPos(i, 0, nz - 1)
            : axisIdx === 1
              ? coordToPos(0, i, nz - 1)
              : coordToPos(0, 0, i);
        const tickPos =
          axisIdx === 0
            ? [p[0], -halfH - 0.14, halfD + 0.1]
            : axisIdx === 1
              ? [-halfW - 0.18, p[1], halfD + 0.1]
              : [-halfW - 0.16, -halfH - 0.12, p[2]];
        const tick = createCrispSprite(labels[i], {
          color: '#94a3b8',
          border: cssHex,
          scale: 0.135,
          fontPx: 24,
          widthPx: 140,
          track,
        });
        if (tick) {
          tick.position.set(tickPos[0], tickPos[1], tickPos[2]);
          group.add(tick);
        }
      }
    };

    addAxisArrow([-halfW, -halfH, halfD], [halfW, -halfH, halfD], 0x34d399, `X · ${d.axes[0].name}`, d.axes[0].labels, 0);
    addAxisArrow([-halfW, -halfH, halfD], [-halfW, halfH, halfD], 0x38bdf8, `Y · ${d.axes[1].name}`, d.axes[1].labels, 1);
    addAxisArrow([-halfW, -halfH, -halfD], [-halfW, -halfH, halfD], 0xc084fc, `Z · ${d.axes[2].name}`, d.axes[2].labels, 2);

    // 2. Active Slice Plane Indicator
    if (d.sliceAxis !== 'none') {
      const p =
        d.sliceAxis === 'X'
          ? coordToPos(d.sliceIndex, 0, 0)
          : d.sliceAxis === 'Y'
            ? coordToPos(0, d.sliceIndex, 0)
            : coordToPos(0, 0, d.sliceIndex);
      const planeW = d.sliceAxis === 'X' ? halfD * 2.04 : halfW * 2.04;
      const planeH = d.sliceAxis === 'Y' ? halfD * 2.04 : halfH * 2.04;
      const slicePlane = new THREE.Mesh(
        track(new THREE.PlaneGeometry(planeW, planeH)),
        track(
          new THREE.MeshBasicMaterial({
            color: 0x38bdf8,
            transparent: true,
            opacity: 0.08,
            side: THREE.DoubleSide,
            depthWrite: false,
          })
        )
      );
      const sliceOutline = new THREE.LineSegments(
        track(new THREE.EdgesGeometry(slicePlane.geometry)),
        track(new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.78 }))
      );
      slicePlane.add(sliceOutline);
      if (d.sliceAxis === 'X') {
        slicePlane.rotation.y = Math.PI / 2;
        slicePlane.position.set(p[0], 0, 0);
      } else if (d.sliceAxis === 'Y') {
        slicePlane.rotation.x = Math.PI / 2;
        slicePlane.position.set(0, p[1], 0);
      } else {
        slicePlane.position.set(0, 0, p[2]);
      }
      slicePlane.raycast = () => {};
      group.add(slicePlane);
    }

    // 3. Partition Active vs Ghost cells
    const activeCells = [];
    const ghostCells = [];
    for (const c of d.cells) {
      if (c.active) activeCells.push(c);
      else ghostCells.push(c);
    }

    const baseSize = Math.min(0.46, Math.max(0.11, cellPitch * 0.72));
    const useFloatingTextArray = d.displayMode === 'text-array';
    const useSpreadsheetText = d.displayMode === 'spreadsheet' && activeCells.length <= 160;
    const dummy = new THREE.Object3D();
    const tmpColor = new THREE.Color();

    let activeInstanced = null;
    const plaqueRefs = [];

    if (useFloatingTextArray) {
      // Never fall back to solid blocks when Floating 3D Text is selected — stride large tensors cleanly!
      const stride = activeCells.length > 220 ? Math.ceil(activeCells.length / 216) : 1;
      const shownCells = stride > 1 ? activeCells.filter((_, idx) => idx % stride === 0) : activeCells;
      const latticePositions = new Float32Array(shownCells.length * 3);
      for (let i = 0; i < shownCells.length; i += 1) {
        const c = shownCells[i];
        const [px, py, pz] = coordToPos(c.x, c.y, c.z);
        latticePositions[i * 3] = px;
        latticePositions[i * 3 + 1] = py - baseSize * 0.28;
        latticePositions[i * 3 + 2] = pz;

        sampleCubeColor(c, d.dims, d.colorMode, tmpColor);
        const textNode = createFloating3DTextNode(c.text, {
          accentHex: tmpColor.clone(),
          width3D: Math.min(0.95, Math.max(0.32, cellPitch * 1.08)),
          height3D: Math.min(0.36, Math.max(0.14, cellPitch * 0.44)),
          track,
        });
        textNode.position.set(px, py, pz);
        textNode.userData = { isStructureBody: true, cellX: c.x };
        group.add(textNode);
        if (interactive && textNode.children[0]) hitTargets.push(textNode.children[0]);
        plaqueRefs.push({ mesh: textNode, x: c.x, baseY: py });
      }
      const ptsGeo = track(new THREE.BufferGeometry());
      ptsGeo.setAttribute('position', new THREE.BufferAttribute(latticePositions, 3));
      const latticeDots = new THREE.Points(
        ptsGeo,
        track(new THREE.PointsMaterial({ color: 0x38bdf8, size: 0.036, transparent: true, opacity: 0.32 }))
      );
      latticeDots.raycast = () => {};
      group.add(latticeDots);
    } else if (useSpreadsheetText) {
      for (const c of activeCells) {
        const [px, py, pz] = coordToPos(c.x, c.y, c.z);
        sampleCubeColor(c, d.dims, d.colorMode, tmpColor);
        const plaque = createCellTextPlaque(c.text, {
          accentHex: tmpColor.clone(),
          width3D: baseSize * 1.12,
          height3D: baseSize * 0.64,
          depth3D: baseSize * 0.38,
          track,
        });
        plaque.position.set(px, py, pz);
        plaque.userData = { isStructureBody: true, cellX: c.x };
        group.add(plaque);
        if (interactive) hitTargets.push(plaque);
        plaqueRefs.push({ mesh: plaque, x: c.x, baseY: py });
      }
    } else if (activeCells.length > 0) {
      const boxGeo = track(new THREE.BoxGeometry(1, 1, 1));
      const boxMat = track(
        new THREE.MeshStandardMaterial({
          color: 0xffffff,
          roughness: 0.28,
          metalness: 0.18,
        })
      );
      activeInstanced = new THREE.InstancedMesh(boxGeo, boxMat, activeCells.length);
      activeInstanced.userData = { isStructureBody: true };

      for (let i = 0; i < activeCells.length; i += 1) {
        const c = activeCells[i];
        const [px, py, pz] = coordToPos(c.x, c.y, c.z);
        sampleCubeColor(c, d.dims, d.colorMode, tmpColor);
        if (d.displayMode === 'pillars') {
          const h = baseSize * (0.22 + c.norm * 1.15);
          dummy.position.set(px, py - baseSize * 0.45 + h * 0.5, pz);
          dummy.scale.set(baseSize * 0.68, h, baseSize * 0.68);
        } else {
          const s = baseSize * (0.34 + c.norm * 0.64);
          dummy.position.set(px, py, pz);
          dummy.scale.set(s, s, s);
        }
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        activeInstanced.setMatrixAt(i, dummy.matrix);
        activeInstanced.setColorAt(i, tmpColor);
      }
      activeInstanced.instanceMatrix.needsUpdate = true;
      if (activeInstanced.instanceColor) activeInstanced.instanceColor.needsUpdate = true;
      group.add(activeInstanced);
      if (interactive) hitTargets.push(activeInstanced);
    }

    // Translucent ghost cubes for filtered-out cells (shows spatial slice/dice context!)
    if (ghostCells.length > 0 && ghostCells.length <= 1800) {
      const gGeo = track(new THREE.BoxGeometry(baseSize * 0.45, baseSize * 0.45, baseSize * 0.45));
      const gMat = track(
        new THREE.MeshBasicMaterial({
          color: 0x475569,
          wireframe: true,
          transparent: true,
          opacity: 0.16,
          depthWrite: false,
        })
      );
      const ghostInst = new THREE.InstancedMesh(gGeo, gMat, ghostCells.length);
      for (let i = 0; i < ghostCells.length; i += 1) {
        const c = ghostCells[i];
        const [px, py, pz] = coordToPos(c.x, c.y, c.z);
        dummy.position.set(px, py, pz);
        dummy.scale.set(1, 1, 1);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        ghostInst.setMatrixAt(i, dummy.matrix);
      }
      ghostInst.instanceMatrix.needsUpdate = true;
      ghostInst.raycast = () => {};
      group.add(ghostInst);
    }

    // Subtle Soundproof scan plane sweeping X during playback
    const scanPlane = new THREE.Mesh(
      track(new THREE.PlaneGeometry(halfD * 2.02, halfH * 2.02)),
      track(
        new THREE.MeshBasicMaterial({
          color: 0x34d399,
          transparent: true,
          opacity: 0.16,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      )
    );
    scanPlane.rotation.y = Math.PI / 2;
    scanPlane.visible = false;
    scanPlane.raycast = () => {};
    group.add(scanPlane);

    return {
      group,
      hitTargets,
      updateVisuals({ elapsedTime = 0, activeStep = -1, reducedMotion = false } = {}) {
        const hasBeat = activeStep >= 0 && nx > 0;
        scanPlane.visible = hasBeat;
        if (hasBeat) {
          const sx = activeStep % nx;
          const [px] = coordToPos(sx, 0, 0);
          scanPlane.position.set(px, 0, 0);
        }
        if (!reducedMotion && plaqueRefs.length > 0) {
          for (const ref of plaqueRefs) {
            const lit = hasBeat && ref.x === activeStep % nx;
            ref.mesh.position.y = ref.baseY + (lit ? 0.08 : Math.sin(elapsedTime * 1.4 + ref.x) * 0.012);
          }
        }
      },
      dispose() {
        for (const r of disposables) r.dispose();
      },
    };
  },
};
