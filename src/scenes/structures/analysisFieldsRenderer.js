/**
 * P8.6 Wave 1 3D Renderer: Analytic & Spectral Fields
 *   - 3D Complex Function Domain Coloring & Riemann Surfaces (w = f(z))
 *   - 3D Fourier / Wavelet Harmonic Synthesis Waterfalls & Frequency Bars
 *   - 3D Vector Fields & RK4 ODE Phase Portraits (Lorenz, Rössler, Curl Dipole)
 * All 3D text sprites are calibrated strictly below the 0.85 UnrealBloomPass threshold.
 */

import * as THREE from 'three';
import { ANALYSIS_FIELDS_PLUGIN_ID } from '../../math/structures/analysisFieldsPlugin.js';

function createSubBloomLabel(text, { color = '#dce6f2', scale = 0.16, track }) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 280;
  canvas.height = 76;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 280, 76);
    ctx.font = '800 32px ui-monospace, SFMono-Regular, Menlo, Consolas, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 8;
    ctx.strokeStyle = 'rgba(4, 8, 18, 0.94)';
    ctx.strokeText(String(text).slice(0, 20), 140, 38, 260);
    ctx.fillStyle = color;
    ctx.fillText(String(text).slice(0, 20), 140, 38, 260);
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
  sp.scale.set(scale * 3.4, scale, 1);
  sp.raycast = () => {};
  return sp;
}

export const analysisFieldsRenderer = {
  structureId: ANALYSIS_FIELDS_PLUGIN_ID,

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

    const animFlowBeads = [];
    const specBars = [];

    // ------------------------------------------------------------------------
    // 1. 3D Complex Domain Coloring & Riemann Surface
    // ------------------------------------------------------------------------
    if (d.mode === 'complex') {
      const N = d.gridSize;
      const positions = [];
      const colors = [];
      const indices = [];
      const cTmp = new THREE.Color();

      for (const cell of d.cells) {
        positions.push(cell.x, cell.y, cell.z);
        // Domain coloring: hue = arg(f(z)), lightness modulated by modulus bands
        const band = 0.44 + 0.18 * Math.sin(Math.log1p(cell.mag) * 4.5);
        cTmp.setHSL(cell.hue, 0.85, Math.max(0.28, Math.min(0.7, band)));
        colors.push(cTmp.r, cTmp.g, cTmp.b);
      }

      const rowStride = N + 1;
      for (let iy = 0; iy < N; iy += 1) {
        for (let ix = 0; ix < N; ix += 1) {
          const a = iy * rowStride + ix;
          const b = a + 1;
          const c = a + rowStride + 1;
          const dd = a + rowStride;
          indices.push(a, b, c, a, c, dd);
        }
      }

      const geo = track(new THREE.BufferGeometry());
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      geo.setIndex(indices);
      geo.computeVertexNormals();

      const surfMesh = new THREE.Mesh(
        geo,
        track(
          new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.28,
            metalness: 0.12,
            side: THREE.DoubleSide,
          })
        )
      );
      surfMesh.userData = { isStructureBody: true };
      group.add(surfMesh);
      if (interactive) hitTargets.push(surfMesh);

      const wire = new THREE.Mesh(
        geo,
        track(
          new THREE.MeshBasicMaterial({
            color: 0xe2e8f0,
            wireframe: true,
            transparent: true,
            opacity: 0.12,
          })
        )
      );
      wire.raycast = () => {};
      group.add(wire);

      // Complex plane Re/Im axes below surface
      const axisPts = [
        new THREE.Vector3(-1.7, -0.82, 0), new THREE.Vector3(1.7, -0.82, 0),
        new THREE.Vector3(0, -0.82, -1.7), new THREE.Vector3(0, -0.82, 1.7),
      ];
      const axes = new THREE.LineSegments(
        track(new THREE.BufferGeometry().setFromPoints(axisPts)),
        track(new THREE.LineBasicMaterial({ color: 0x64748b, transparent: true, opacity: 0.55 }))
      );
      axes.raycast = () => {};
      group.add(axes);

      const reLbl = createSubBloomLabel('Re(z)', { color: '#7dd3fc', scale: 0.14, track });
      if (reLbl) { reLbl.position.set(1.78, -0.82, 0); group.add(reLbl); }
      const imLbl = createSubBloomLabel('Im(z)', { color: '#f9a8d4', scale: 0.14, track });
      if (imLbl) { imLbl.position.set(0, -0.82, 1.78); group.add(imLbl); }

      // Highlight zeros (emerald torus) and poles (crimson beacon)
      for (const zPt of d.zeros || []) {
        const px = (zPt.re / d.extent) * 1.55;
        const pz = (zPt.im / d.extent) * 1.55;
        if (Math.abs(px) > 1.65 || Math.abs(pz) > 1.65) continue;
        const ring = new THREE.Mesh(
          track(new THREE.TorusGeometry(0.11, 0.022, 8, 24)),
          track(new THREE.MeshBasicMaterial({ color: 0x34d399 }))
        );
        ring.position.set(px, -0.45, pz);
        ring.rotation.x = Math.PI / 2;
        ring.raycast = () => {};
        group.add(ring);
        const lbl = createSubBloomLabel(zPt.label, { color: '#6ee7b7', scale: 0.135, track });
        if (lbl) { lbl.position.set(px, -0.96, pz); group.add(lbl); }
      }
      for (const pPt of d.poles || []) {
        const px = (pPt.re / d.extent) * 1.55;
        const pz = (pPt.im / d.extent) * 1.55;
        const pillar = new THREE.Mesh(
          track(new THREE.CylinderGeometry(0.03, 0.08, 1.9, 10)),
          track(new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0xf43f5e, emissiveIntensity: 0.65, transparent: true, opacity: 0.72 }))
        );
        pillar.position.set(px, 0.18, pz);
        pillar.raycast = () => {};
        group.add(pillar);
        const lbl = createSubBloomLabel(pPt.label, { color: '#fda4af', scale: 0.14, track });
        if (lbl) { lbl.position.set(px, 1.25, pz); group.add(lbl); }
      }
    }

    // ------------------------------------------------------------------------
    // 2. 3D Fourier / Wavelet Harmonic Synthesis Waterfall & Spectrum Bars
    // ------------------------------------------------------------------------
    if (d.mode === 'fourier') {
      // Front composite synthesized waveform tube (z = +0.95)
      const sumPts = d.sumCurve.map(([x, y]) => new THREE.Vector3(x, y + 0.32, 0.95));
      const sumCurve = new THREE.CatmullRomCurve3(sumPts);
      const sumTube = new THREE.Mesh(
        track(new THREE.TubeGeometry(sumCurve, 96, 0.045, 10, false)),
        track(
          new THREE.MeshStandardMaterial({
            color: 0x38bdf8,
            emissive: 0x0ea5e9,
            emissiveIntensity: 0.62,
            roughness: 0.2,
          })
        )
      );
      sumTube.userData = { isStructureBody: true };
      group.add(sumTube);
      if (interactive) hitTargets.push(sumTube);

      const sumLbl = createSubBloomLabel(`∑₁^${d.harmonics} cₖ sin(kωt)`, { color: '#7dd3fc', scale: 0.155, track });
      if (sumLbl) { sumLbl.position.set(0, 1.25, 0.95); group.add(sumLbl); }

      // Receding 3D harmonic sinusoid waterfall + frequency magnitude bars along Z
      const N = d.partials.length;
      const zSpan = 1.95;
      const barGeo = track(new THREE.BoxGeometry(0.14, 1, 0.12));

      d.partials.forEach((p, idx) => {
        const z = 0.55 - (idx / Math.max(1, N - 1)) * zSpan;
        const hue = (0.55 + (idx / Math.max(1, N)) * 0.42) % 1;
        const col = new THREE.Color().setHSL(hue, 0.82, 0.56);

        if (p.absAmp > 1e-3) {
          const pts = p.curve.map(([x, y]) => new THREE.Vector3(x, y + 0.32, z));
          const line = new THREE.Line(
            track(new THREE.BufferGeometry().setFromPoints(pts)),
            track(new THREE.LineBasicMaterial({ color: col, transparent: true, opacity: 0.78 }))
          );
          line.raycast = () => {};
          group.add(line);
        }

        // Frequency spectrum bar along lower deck (y = -0.95)
        const barH = Math.max(0.05, p.absAmp * 0.92);
        const barMat = track(
          new THREE.MeshStandardMaterial({
            color: col,
            emissive: col,
            emissiveIntensity: 0.38,
            roughness: 0.25,
          })
        );
        const bar = new THREE.Mesh(barGeo, barMat);
        const bx = ((idx / Math.max(1, N - 1)) * 2 - 1) * 1.48;
        bar.scale.set(1, barH, 1);
        bar.position.set(bx, -1.1 + barH * 0.5, 0.15);
        bar.userData = { isStructureBody: true, partialIndex: idx };
        group.add(bar);
        if (interactive) hitTargets.push(bar);
        specBars.push({ bar, barMat, baseH: barH, index: idx });
      });

      const freqLbl = createSubBloomLabel(`Spectrum |cₖ| · Centroid ${d.spectralCentroid}f₀`, {
        color: '#fde68a',
        scale: 0.145,
        track,
      });
      if (freqLbl) { freqLbl.position.set(0, -1.35, 0.25); group.add(freqLbl); }
    }

    // ------------------------------------------------------------------------
    // 3. 3D Vector Field & RK4 ODE Phase Portraits
    // ------------------------------------------------------------------------
    if (d.mode === 'vector-field') {
      const trajColors = [0x06b6d4, 0xf59e0b, 0xec4899, 0x34d399];
      const beadGeo = track(new THREE.SphereGeometry(0.075, 12, 10));

      d.trajectories.forEach((ptsArr, tIdx) => {
        if (ptsArr.length < 3) return;
        const vecs = ptsArr.map((p) => new THREE.Vector3(...p));
        const curve = new THREE.CatmullRomCurve3(vecs);
        const colHex = trajColors[tIdx % trajColors.length];
        const tube = new THREE.Mesh(
          track(new THREE.TubeGeometry(curve, Math.min(180, ptsArr.length), 0.028, 6, false)),
          track(
            new THREE.MeshStandardMaterial({
              color: colHex,
              emissive: colHex,
              emissiveIntensity: 0.48,
              roughness: 0.25,
            })
          )
        );
        tube.userData = { isStructureBody: true };
        group.add(tube);
        if (interactive) hitTargets.push(tube);

        const bead = new THREE.Mesh(beadGeo, track(new THREE.MeshBasicMaterial({ color: 0xfde68a })));
        bead.raycast = () => {};
        group.add(bead);
        animFlowBeads.push({ bead, curve, phase: tIdx * 0.25 });
      });

      // 3D Vector Lattice Arrows (clean shafts + tip cones)
      const shaftPts = [];
      const tipGeo = track(new THREE.ConeGeometry(0.028, 0.085, 6));
      const tipMat = track(
        new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.42 })
      );
      for (const v of d.vectors) {
        const p = new THREE.Vector3(...v.pos);
        const dir = new THREE.Vector3(...v.dir);
        const end = p.clone().addScaledVector(dir, 0.24);
        shaftPts.push(p, end);
        const tip = new THREE.Mesh(tipGeo, tipMat);
        tip.position.copy(end);
        tip.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
        tip.raycast = () => {};
        group.add(tip);
      }
      const shafts = new THREE.LineSegments(
        track(new THREE.BufferGeometry().setFromPoints(shaftPts)),
        track(new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.34 }))
      );
      shafts.raycast = () => {};
      group.add(shafts);

      const flowTag = createSubBloomLabel(`∇·F=${d.divergence} · |∇×F|=${d.curlMagnitude}`, {
        color: '#67e8f9',
        scale: 0.16,
        track,
      });
      if (flowTag) { flowTag.position.set(0, -1.72, 0); group.add(flowTag); }
    }

    return {
      group,
      hitTargets,
      updateVisuals({ elapsedTime = 0, activeVertices = [], pulseEnergy = 0 } = {}) {
        const activeSet = new Set(activeVertices || []);
        for (const sb of specBars) {
          const hot = activeSet.has(sb.index);
          const h = sb.baseH * (hot ? 1.32 : 1 + pulseEnergy * 0.14);
          sb.bar.scale.y = h;
          sb.bar.position.y = -1.1 + h * 0.5;
          sb.barMat.emissiveIntensity = hot ? 1.15 : 0.38 + pulseEnergy * 0.25;
        }
        for (const fb of animFlowBeads) {
          const t = (((elapsedTime * 0.12 + fb.phase) % 1) + 1) % 1;
          fb.bead.position.copy(fb.curve.getPoint(t));
        }
      },
      dispose() {
        for (const r of disposables) r.dispose();
      },
    };
  },
};
