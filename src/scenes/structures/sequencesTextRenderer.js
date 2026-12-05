/**
 * P8.2 3D Renderer: Actual Crisp 3D Syntax-Highlighted Text for Code ASTs & Multi-Script DAG,
 * Live Per-Keystroke 3D Character Glyphs, Labeled LIFO Stack Frames & Annotated Sequences
 *
 * Uses calibrated sub-bloom luminance (< 0.82) on high-DPI CanvasTextures so UnrealBloomPass
 * keeps every character razor-sharp across all 8 aesthetics.
 */

import * as THREE from 'three';
import { SEQUENCES_TEXT_PLUGIN_ID } from '../../math/structures/sequencesTextPlugin.js';

const SYNTAX_COLORS = {
  keyword: 0xc084fc,
  identifier: 0x38bdf8,
  string: 0x34d399,
  number: 0xfbbf24,
  operator: 0xff2a5f,
  comment: 0x94a3b8,
};

const SYNTAX_TEXT_CSS = {
  keyword: '#d8b4fe',
  identifier: '#7dd3fc',
  string: '#6ee7b7',
  number: '#fcd34d',
  operator: '#fda4af',
  comment: '#94a3b8',
};

/**
 * Renders crisp sub-bloom 3D text onto a sleek chamfered 3D plaque (front face + extruded depth).
 */
function create3DTextToken(text, { textCss = '#cbd5e1', borderHex = 0x38bdf8, bgCss = 'rgba(7, 13, 29, 0.94)', height3D = 0.28, depth3D = 0.14, fontPx = 40, minWidth3D = 0.24, maxWidth3D = 1.6, track }) {
  const clean = String(text ?? '');
  const charCount = Math.max(1, clean.length);
  const width3D = Math.max(minWidth3D, Math.min(maxWidth3D, charCount * (height3D * 0.44) + height3D * 0.48));

  const bodyGeo = track(new THREE.BoxGeometry(width3D, height3D, depth3D));
  const bodyMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x0b1326,
      emissive: borderHex,
      emissiveIntensity: 0.18,
      roughness: 0.35,
      metalness: 0.25,
    })
  );
  const mesh = new THREE.Mesh(bodyGeo, bodyMat);

  if (typeof document !== 'undefined') {
    const pxW = Math.max(96, Math.min(512, Math.round((width3D / height3D) * 96)));
    const pxH = 96;
    const canvas = document.createElement('canvas');
    canvas.width = pxW;
    canvas.height = pxH;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = bgCss;
      ctx.fillRect(0, 0, pxW, pxH);
      ctx.strokeStyle = textCss;
      ctx.lineWidth = 4;
      ctx.strokeRect(3, 3, pxW - 6, pxH - 6);

      ctx.fillStyle = textCss;
      ctx.font = `700 ${fontPx}px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(clean.slice(0, 22), pxW / 2, pxH / 2 + 2, pxW - 18);
    }

    const tex = track(new THREE.CanvasTexture(canvas));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    // Slight color attenuation (0.76) prevents UnrealBloomPass from blurring the crisp glyphs!
    const faceMat = track(
      new THREE.MeshBasicMaterial({
        map: tex,
        color: new THREE.Color(0.78, 0.8, 0.82),
        transparent: false,
      })
    );
    const faceGeo = track(new THREE.PlaneGeometry(width3D * 0.98, height3D * 0.96));
    const frontFace = new THREE.Mesh(faceGeo, faceMat);
    frontFace.position.z = depth3D * 0.5 + 0.004;
    frontFace.raycast = () => {};
    mesh.add(frontFace);

    const backFace = new THREE.Mesh(faceGeo, faceMat);
    backFace.position.z = -(depth3D * 0.5 + 0.004);
    backFace.rotation.y = Math.PI;
    backFace.raycast = () => {};
    mesh.add(backFace);
  }

  return { mesh, mat: bodyMat, width3D };
}

/**
 * Renders a full multi-line syntax-highlighted 3D script pane for the Multi-Script DAG!
 */
function create3DScriptPane(script, { width3D = 2.05, height3D = 1.24, track }) {
  const paneGeo = track(new THREE.BoxGeometry(width3D, height3D, 0.09));
  const accentHex = script.language === 'sql' ? 0xfbbf24 : script.language === 'python' ? 0x34d399 : 0x38bdf8;
  const paneMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x091022,
      emissive: accentHex,
      emissiveIntensity: 0.16,
      roughness: 0.3,
      metalness: 0.25,
    })
  );
  const mesh = new THREE.Mesh(paneGeo, paneMat);

  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = 640;
    canvas.height = 384;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#070d1d';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Header bar with filename + language badge
      ctx.fillStyle = '#0f1b36';
      ctx.fillRect(0, 0, canvas.width, 58);
      ctx.strokeStyle = script.language === 'sql' ? '#fcd34d' : '#7dd3fc';
      ctx.lineWidth = 4;
      ctx.strokeRect(3, 3, canvas.width - 6, canvas.height - 6);

      ctx.fillStyle = '#e2e8f0';
      ctx.font = '700 28px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(script.id, 22, 30);

      ctx.fillStyle = script.language === 'sql' ? '#fcd34d' : '#7dd3fc';
      ctx.textAlign = 'right';
      ctx.fillText(script.language.toUpperCase(), canvas.width - 22, 30);

      // Render syntax-highlighted tokens line by line!
      const byLine = new Map();
      for (const tk of script.parsed?.tokens || []) {
        if (!byLine.has(tk.line)) byLine.set(tk.line, []);
        byLine.get(tk.line).push(tk);
      }
      const lineNums = [...byLine.keys()].sort((a, b) => a - b).slice(0, 7);
      ctx.font = '600 22px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = 'left';

      lineNums.forEach((ln, idx) => {
        const y = 96 + idx * 40;
        ctx.fillStyle = '#475569';
        ctx.fillText(String(ln).padStart(2, ' '), 16, y);
        let x = 58;
        for (const tk of byLine.get(ln)) {
          ctx.fillStyle = SYNTAX_TEXT_CSS[tk.kind] || '#cbd5e1';
          const str = tk.text;
          ctx.fillText(str, x, y);
          x += ctx.measureText(`${str} `).width;
          if (x > canvas.width - 28) break;
        }
      });
    }

    const tex = track(new THREE.CanvasTexture(canvas));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    const faceMat = track(
      new THREE.MeshBasicMaterial({
        map: tex,
        color: new THREE.Color(0.76, 0.78, 0.8),
      })
    );
    const face = new THREE.Mesh(track(new THREE.PlaneGeometry(width3D * 0.98, height3D * 0.96)), faceMat);
    face.position.z = 0.05;
    face.raycast = () => {};
    mesh.add(face);
  }

  return { mesh, mat: paneMat };
}

export const sequencesTextRenderer = {
  structureId: SEQUENCES_TEXT_PLUGIN_ID,

  buildModel(instance, { scale = 1.0, interactive = true } = {}) {
    const group = new THREE.Group();
    group.scale.setScalar(scale);
    const d = instance?.data || {};
    const disposables = [];
    const hitTargets = [];
    const stepItems = [];

    const track = (r) => {
      if (r && typeof r.dispose === 'function') disposables.push(r);
      return r;
    };

    // 1. MULTI-SCRIPT ARBOREAL HYPERGRAPH (DAG) WITH REAL READABLE 3D CODE PANES
    if (d.kind === 'code-dag') {
      const scripts = d.scripts || [];
      const anchors = [
        new THREE.Vector3(-1.5, 0.95, 0.25),
        new THREE.Vector3(1.15, 0.85, -0.25),
        new THREE.Vector3(1.45, -0.85, 0.2),
        new THREE.Vector3(-1.35, -0.95, -0.2),
      ];

      scripts.forEach((sc, idx) => {
        const pos = anchors[idx % anchors.length];
        const { mesh, mat } = create3DScriptPane(sc, { track });
        mesh.position.copy(pos);
        mesh.userData = { isStructureBody: true, script: sc.id };
        group.add(mesh);
        if (interactive) hitTargets.push(mesh);
        stepItems.push({ stepIndex: idx, mesh, mat, baseScale: 1 });
      });

      for (const [u, v] of d.edges || []) {
        const a = anchors[u];
        const b = anchors[v];
        if (!a || !b) continue;
        const mid = a.clone().add(b).multiplyScalar(0.5);
        mid.z += 0.72;
        const pts = new THREE.QuadraticBezierCurve3(a, mid, b).getPoints(28);
        const line = new THREE.Line(
          track(new THREE.BufferGeometry().setFromPoints(pts)),
          track(new THREE.LineBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.78 }))
        );
        line.raycast = () => {};
        group.add(line);
      }
    }

    // 2. SINGLE SCRIPT 3D SYNTAX-HIGHLIGHTED AST (ACTUAL 3D TEXT PER TOKEN, LAYERED BY DEPTH Z!)
    else if (d.kind === 'code') {
      const tokens = d.tokens || [];
      const byLine = new Map();
      for (const tk of tokens) {
        if (!byLine.has(tk.line)) byLine.set(tk.line, []);
        byLine.get(tk.line).push(tk);
      }
      const lineKeys = [...byLine.keys()].sort((a, b) => a - b).slice(0, 11);
      const numLines = Math.max(1, lineKeys.length);
      const rowHeight = Math.min(0.46, 3.3 / Math.max(1, numLines));
      const tokenH = Math.min(0.32, rowHeight * 0.74);

      lineKeys.forEach((ln, rowIdx) => {
        const rowToks = byLine.get(ln).slice(0, 12);
        const y = ((numLines - 1) * 0.5 - rowIdx) * rowHeight;

        // First build tokens to compute exact centered row width
        const built = rowToks.map((tk) => ({
          tk,
          ...create3DTextToken(tk.text, {
            textCss: SYNTAX_TEXT_CSS[tk.kind] || '#cbd5e1',
            borderHex: SYNTAX_COLORS[tk.kind] || 0x38bdf8,
            height3D: tokenH,
            depth3D: 0.12,
            fontPx: 42,
            minWidth3D: 0.2,
            maxWidth3D: 1.35,
            track,
          }),
        }));

        const gap = 0.065;
        const totalW = built.reduce((acc, b) => acc + b.width3D, 0) + Math.max(0, built.length - 1) * gap;
        const scaleFit = totalW > 4.6 ? 4.6 / totalW : 1;
        let cursorX = -(totalW * scaleFit) * 0.5;

        built.forEach(({ tk, mesh, mat, width3D }) => {
          const wScaled = width3D * scaleFit;
          mesh.scale.set(scaleFit, scaleFit, 1);
          mesh.position.set(cursorX + wScaled * 0.5, y, tk.depth * 0.36);
          mesh.userData = { isStructureBody: true, token: tk.text };
          group.add(mesh);
          if (interactive) hitTargets.push(mesh);
          stepItems.push({ stepIndex: tk.index % 16, mesh, mat, baseScale: scaleFit });
          cursorX += (width3D + gap) * scaleFit;
        });
      });
    }

    // 3. LIFO CALL STACK TOWER WITH REAL 3D FRAME LABELS
    else if (d.kind === 'stack') {
      const frames = d.frames || [];
      const n = Math.max(1, frames.length);
      const totalH = Math.min(3.6, Math.max(1.2, n * 0.42));
      const stepY = totalH / Math.max(1, n);
      const slabH = Math.max(0.03, Math.min(0.32, stepY * 0.76));

      if (n > 28) {
        const slabGeo = track(new THREE.BoxGeometry(2.2, slabH, 0.9));
        const instMat = track(new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x0c4a6e, emissiveIntensity: 0.35, roughness: 0.25 }));
        const inst = new THREE.InstancedMesh(slabGeo, instMat, n);
        const dummy = new THREE.Object3D();
        const col = new THREE.Color();
        for (let i = 0; i < n; i += 1) {
          dummy.position.set(0, -totalH * 0.5 + (i + 0.5) * stepY, 0);
          dummy.updateMatrix();
          inst.setMatrixAt(i, dummy.matrix);
          col.setHSL((0.52 + (i / n) * 0.44) % 1, 0.8, 0.54);
          inst.setColorAt(i, col);
        }
        inst.instanceMatrix.needsUpdate = true;
        if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
        inst.userData = { isStructureBody: true };
        group.add(inst);
        if (interactive) hitTargets.push(inst);

        // Top & Base 3D text callout badges for huge stacks
        const topLbl = create3DTextToken(`TOP · frame_${n - 1}() [n=${n}]`, { textCss: '#fda4af', borderHex: 0xff2a5f, height3D: 0.3, minWidth3D: 2.3, maxWidth3D: 2.8, fontPx: 34, track });
        topLbl.mesh.position.set(0, totalH * 0.5 + 0.26, 0.2);
        group.add(topLbl.mesh);
      } else {
        frames.forEach((fr, idx) => {
          const y = -totalH * 0.5 + (idx + 0.5) * stepY;
          const borderHex = new THREE.Color(fr.accent || '#38bdf8').getHex();
          const { mesh, mat } = create3DTextToken(fr.label, {
            textCss: fr.accent || '#7dd3fc',
            borderHex,
            height3D: slabH,
            depth3D: 0.72,
            minWidth3D: 2.35,
            maxWidth3D: 2.65,
            fontPx: 36,
            track,
          });
          mesh.position.set(0, y, 0);
          mesh.userData = { isStructureBody: true, frame: fr.label };
          group.add(mesh);
          if (interactive) hitTargets.push(mesh);
          stepItems.push({ stepIndex: idx % 16, mesh, mat, baseScale: 1 });
        });
      }
    }

    // 4. LIVE PER-KEYSTROKE UNICODE STRING WITH ACTUAL 3D CHARACTER GLYPH TILES!
    else if (d.kind === 'string') {
      const chars = d.chars || [];
      const n = Math.max(1, chars.length);
      const alphaLen = Math.max(1, d.alphabet?.length || 1);
      const pts = [];
      const tileH = n > 24 ? 0.26 : n > 14 ? 0.34 : 0.44;

      chars.forEach((c, idx) => {
        const t = n === 1 ? 0 : idx / (n - 1) - 0.5;
        const x = t * 4.4;
        const y = ((c.alphaIndex / Math.max(1, alphaLen - 1)) - 0.5) * 1.85;
        const z = Math.sin(idx * 0.75) * 0.58;
        const pos = new THREE.Vector3(x, y, z);
        pts.push(pos);

        const col = new THREE.Color().setHSL((c.alphaIndex / alphaLen) * 0.8 + 0.08, 0.82, 0.64);
        const cssCol = `#${col.getHexString()}`;
        const { mesh, mat } = create3DTextToken(c.char === ' ' ? '␣' : c.char, {
          textCss: cssCol,
          borderHex: col.getHex(),
          height3D: tileH,
          depth3D: 0.14,
          minWidth3D: tileH * 0.95,
          maxWidth3D: tileH * 1.05,
          fontPx: 58,
          track,
        });
        mesh.position.copy(pos);
        mesh.userData = { isStructureBody: true, char: c.char };
        group.add(mesh);
        if (interactive) hitTargets.push(mesh);
        stepItems.push({ stepIndex: idx % 16, mesh, mat, baseScale: 1 });
      });

      if (pts.length >= 2) {
        const line = new THREE.Line(
          track(new THREE.BufferGeometry().setFromPoints(new THREE.CatmullRomCurve3(pts).getPoints(96))),
          track(new THREE.LineBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.65 }))
        );
        line.raycast = () => {};
        group.add(line);
      }
    }

    // 5. ORDERED SEQUENCES WITH ACTUAL 3D VALUE TEXT CAPS!
    else {
      const vals = d.values || [];
      const n = Math.max(1, vals.length);
      const minV = Math.min(...vals, 0);
      const maxV = Math.max(...vals, 1);
      const useLog = maxV - minV > 200 && minV >= 0;
      const norm = (v) =>
        useLog
          ? Math.log1p(Math.max(0, v)) / Math.max(1e-6, Math.log1p(maxV))
          : (v - minV) / Math.max(1e-6, maxV - minV);

      const spanX = 4.5;
      const barW = Math.max(0.05, Math.min(0.28, (spanX / Math.max(1, n)) * 0.66));
      const pts = [];
      const labelStep = n <= 16 ? 1 : Math.ceil(n / 12);

      vals.forEach((v, idx) => {
        const x = n === 1 ? 0 : (idx / (n - 1) - 0.5) * spanX;
        const nv = norm(v);
        const h = Math.max(0.14, nv * 2.15);
        const y = -1.15 + h * 0.5;
        const topY = -1.15 + h;
        pts.push(new THREE.Vector3(x, topY, 0));

        const col = new THREE.Color().setHSL(0.45 + nv * 0.35, 0.82, 0.56);
        const mat = track(new THREE.MeshStandardMaterial({ color: col, emissive: col.clone(), emissiveIntensity: 0.38, roughness: 0.26 }));
        const mesh = new THREE.Mesh(track(new THREE.BoxGeometry(barW, h, barW)), mat);
        mesh.position.set(x, y, 0);
        mesh.userData = { isStructureBody: true, value: v };
        group.add(mesh);
        if (interactive) hitTargets.push(mesh);
        stepItems.push({ stepIndex: idx % 24, mesh, mat, baseScale: 1 });

        if (idx % labelStep === 0 || idx === n - 1) {
          const cap = create3DTextToken(String(v), {
            textCss: '#cbd5e1',
            borderHex: col.getHex(),
            height3D: 0.22,
            depth3D: 0.05,
            minWidth3D: 0.24,
            maxWidth3D: 0.68,
            fontPx: 38,
            track,
          });
          cap.mesh.position.set(x, topY + 0.18, 0.06);
          cap.mesh.raycast = () => {};
          group.add(cap.mesh);
        }
      });

      if (pts.length >= 2) {
        const line = new THREE.Line(
          track(new THREE.BufferGeometry().setFromPoints(pts)),
          track(new THREE.LineBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.72 }))
        );
        line.raycast = () => {};
        group.add(line);
      }
    }

    const tmp = new THREE.Vector3();
    return {
      group,
      hitTargets,
      updateVisuals({ elapsedTime = 0, activeRow = -1, pulseEnergy = 0 } = {}) {
        for (const item of stepItems) {
          const isLit = item.stepIndex === activeRow;
          const mult = isLit ? 1.18 : 1.0 + Math.sin(elapsedTime * 1.6 + item.stepIndex * 0.4) * 0.015;
          tmp.set(item.baseScale * mult, item.baseScale * mult, 1);
          item.mesh.scale.lerp(tmp, 0.2);
          item.mat.emissiveIntensity = isLit ? 0.85 : 0.22 + pulseEnergy * 0.25;
        }
      },
      dispose() {
        for (const r of disposables) r.dispose();
      },
    };
  },
};
