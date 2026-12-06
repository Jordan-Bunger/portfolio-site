/**
 * P8.6 Wave 2 3D Renderer: Turing Machines & Neural Computation Graphs
 * (Busy Beaver BB(3), Binary Inc, Palindrome, XOR Backprop MLP, Self-Attention & Autodiff DAG)
 * All 3D text sprites are calibrated strictly below the 0.85 UnrealBloomPass threshold.
 */

import * as THREE from 'three';
import { TURING_NEURAL_PLUGIN_ID } from '../../math/structures/turingNeuralPlugin.js';

function createSubBloomLabel(text, { color = '#dce6f2', scale = 0.14, track }) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 76;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 256, 76);
    ctx.font = '800 32px ui-monospace, SFMono-Regular, Menlo, Consolas, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 8;
    ctx.strokeStyle = 'rgba(4, 8, 18, 0.94)';
    ctx.strokeText(String(text).slice(0, 16), 128, 38, 236);
    ctx.fillStyle = color;
    ctx.fillText(String(text).slice(0, 16), 128, 38, 236);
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
  sp.scale.set(scale * 3.1, scale, 1);
  sp.raycast = () => {};
  return sp;
}

export const turingNeuralRenderer = {
  structureId: TURING_NEURAL_PLUGIN_ID,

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

    const pulseNodes = [];
    const flowPulses = []; // { bead, curve, speed, phase, reverse }
    const floaters = [];   // { mesh, baseY, amp, freq, spin }

    // ------------------------------------------------------------------------
    // 1. Turing Machine: Glowing 3D Tape + Crystalline Head + Spacetime Curtain
    // ------------------------------------------------------------------------
    if (d.mode === 'turing-machine') {
      const cells = d.activeCells || [];
      const nCells = Math.max(1, cells.length);
      const cellSpacing = Math.min(0.32, 3.1 / nCells);
      const cellW = cellSpacing * 0.84;
      const startX = -((nCells - 1) * cellSpacing) / 2;
      const tapeY = 0.88;

      const cellGeo = track(new THREE.BoxGeometry(cellW, 0.24, 0.16));
      let headX = 0;

      cells.forEach((cell, idx) => {
        const cx = startX + idx * cellSpacing;
        const isHead = cell.pos === d.headPos;
        if (isHead) headX = cx;
        const isOne = cell.sym === '1';
        const isZero = cell.sym === '0';
        const colHex = isHead ? 0xfbbf24 : isOne ? 0x38bdf8 : isZero ? 0x6366f1 : 0x1e293b;

        const mat = track(
          new THREE.MeshStandardMaterial({
            color: colHex,
            emissive: colHex,
            emissiveIntensity: isHead ? 0.78 : isOne ? 0.5 : 0.2,
            roughness: 0.24,
          })
        );
        const box = new THREE.Mesh(cellGeo, mat);
        box.position.set(cx, tapeY, 0);
        box.userData = { isStructureBody: true, tapePos: cell.pos };
        group.add(box);
        if (interactive) hitTargets.push(box);
        pulseNodes.push({ mesh: box, mat, col: idx, isActive: isHead, baseIntensity: isHead ? 0.78 : isOne ? 0.5 : 0.2 });

        const symLbl = createSubBloomLabel(cell.sym, {
          color: isHead ? '#fef08a' : isOne ? '#e0f2fe' : '#94a3b8',
          scale: Math.min(0.115, cellSpacing * 0.42),
          track,
        });
        if (symLbl) {
          symLbl.position.set(cx, tapeY, 0.13);
          group.add(symLbl);
        }
      });

      // Floating Crystalline Read/Write Head above active tape cell
      const headColor =
        d.currentState === 'ACCEPT' || d.currentState === 'HALT'
          ? 0x34d399
          : d.currentState === 'REJECT'
            ? 0xf43f5e
            : 0xc084fc;
      const headMat = track(
        new THREE.MeshStandardMaterial({
          color: headColor,
          emissive: headColor,
          emissiveIntensity: 0.75,
          roughness: 0.15,
          metalness: 0.2,
        })
      );
      const headCrystal = new THREE.Mesh(track(new THREE.OctahedronGeometry(0.16, 0)), headMat);
      headCrystal.position.set(headX, tapeY + 0.44, 0.04);
      headCrystal.userData = { isStructureBody: true, role: 'tm-head' };
      group.add(headCrystal);
      if (interactive) hitTargets.push(headCrystal);
      floaters.push({ mesh: headCrystal, baseY: tapeY + 0.44, amp: 0.045, freq: 2.6, spin: 1.4 });

      // Pointer tip below crystal pointing down to active cell
      const tip = new THREE.Mesh(
        track(new THREE.ConeGeometry(0.065, 0.14, 6)),
        track(new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xf59e0b, emissiveIntensity: 0.8 }))
      );
      tip.rotation.x = Math.PI;
      tip.position.set(headX, tapeY + 0.22, 0.04);
      tip.raycast = () => {};
      group.add(tip);

      const stateLbl = createSubBloomLabel(`HEAD: ${d.currentState}`, {
        color: '#fde68a',
        scale: 0.135,
        track,
      });
      if (stateLbl) {
        stateLbl.position.set(headX, tapeY + 0.74, 0.08);
        group.add(stateLbl);
      }

      // Vertical Spacetime Execution Curtain below active tape (up to 16 steps up to stepIndex)
      const histSlice = d.history.slice(0, d.stepIndex + 1);
      const visHist = histSlice.slice(-16);
      const rowCount = visHist.length;
      const rowStepY = Math.min(0.115, 1.55 / Math.max(1, rowCount));
      const curtainTopY = 0.54;
      const tileGeo = track(new THREE.BoxGeometry(cellW * 0.9, rowStepY * 0.78, 0.05));
      const headPathPts = [];

      visHist.forEach((frame, rIdx) => {
        const y = curtainTopY - rIdx * rowStepY;
        const ageRatio = rowCount > 1 ? rIdx / (rowCount - 1) : 1;
        frame.cells.forEach((cell, cIdx) => {
          const cx = startX + cIdx * cellSpacing;
          const isH = cell.pos === frame.head;
          if (isH) headPathPts.push(new THREE.Vector3(cx, y, 0.065));
          const isOne = cell.sym === '1';
          if (!isOne && !isH) {
            // Subtle dim grid tile for blank/0 spacetime cells
            const dimMat = track(
              new THREE.MeshBasicMaterial({
                color: 0x1e293b,
                transparent: true,
                opacity: 0.2 + ageRatio * 0.18,
              })
            );
            const tile = new THREE.Mesh(tileGeo, dimMat);
            tile.position.set(cx, y, -0.02);
            tile.raycast = () => {};
            group.add(tile);
            return;
          }
          const tileCol = isH ? 0xfbbf24 : 0x38bdf8;
          const tileMat = track(
            new THREE.MeshStandardMaterial({
              color: tileCol,
              emissive: tileCol,
              emissiveIntensity: isH ? 0.68 : 0.32 + ageRatio * 0.25,
              transparent: true,
              opacity: 0.52 + ageRatio * 0.42,
              roughness: 0.3,
            })
          );
          const tile = new THREE.Mesh(tileGeo, tileMat);
          tile.position.set(cx, y, 0);
          tile.raycast = () => {};
          group.add(tile);
        });
      });

      // Glowing golden head trajectory thread through the spacetime curtain
      if (headPathPts.length >= 2) {
        const pathGeo = track(new THREE.BufferGeometry().setFromPoints(headPathPts));
        const pathMat = track(new THREE.LineBasicMaterial({ color: 0xfde68a, transparent: true, opacity: 0.9 }));
        const pathLine = new THREE.Line(pathGeo, pathMat);
        pathLine.raycast = () => {};
        group.add(pathLine);
      }
    }

    // ------------------------------------------------------------------------
    // 2. 2-Layer MLP (2 → 3 → 1) XOR Forward + Backprop Graph + 3D Decision Surface
    // ------------------------------------------------------------------------
    if (d.mode === 'nn-xor') {
      const inPos = [new THREE.Vector3(-1.35, 0.72, 0.12), new THREE.Vector3(-1.35, 0.04, -0.12)];
      const hidPos = [
        new THREE.Vector3(0, 0.96, 0.18),
        new THREE.Vector3(0, 0.38, 0),
        new THREE.Vector3(0, -0.2, -0.18),
      ];
      const outPos = new THREE.Vector3(1.35, 0.38, 0.04);

      const beadGeo = track(new THREE.SphereGeometry(0.046, 10, 8));

      const addWeightedEdge = (pA, pB, weight, grad, edgeIdx) => {
        const colHex = weight >= 0 ? 0x38bdf8 : 0xf43f5e;
        const radius = Math.min(0.044, 0.011 + Math.abs(weight) * 0.0085);
        const mid = new THREE.Vector3().addVectors(pA, pB).multiplyScalar(0.5);
        mid.z += (edgeIdx % 2 === 0 ? 1 : -1) * 0.12;
        const curve = new THREE.QuadraticBezierCurve3(pA, mid, pB);

        const tube = new THREE.Mesh(
          track(new THREE.TubeGeometry(curve, 16, radius, 8, false)),
          track(
            new THREE.MeshStandardMaterial({
              color: colHex,
              emissive: colHex,
              emissiveIntensity: 0.35 + Math.min(0.45, Math.abs(weight) * 0.1),
              transparent: true,
              opacity: 0.8,
              roughness: 0.25,
            })
          )
        );
        tube.raycast = () => {};
        group.add(tube);

        // Cyan forward activation pulse
        const fwdBead = new THREE.Mesh(beadGeo, track(new THREE.MeshBasicMaterial({ color: 0x22d3ee })));
        fwdBead.raycast = () => {};
        group.add(fwdBead);
        flowPulses.push({ bead: fwdBead, curve, speed: 0.48, phase: (edgeIdx * 0.19) % 1, reverse: false });

        // Magenta backward gradient pulse
        if (Math.abs(grad) > 1e-4) {
          const bwdBead = new THREE.Mesh(beadGeo, track(new THREE.MeshBasicMaterial({ color: 0xe879f9 })));
          bwdBead.raycast = () => {};
          group.add(bwdBead);
          flowPulses.push({ bead: bwdBead, curve, speed: 0.42, phase: (edgeIdx * 0.27 + 0.5) % 1, reverse: true });
        }
      };

      // Input -> Hidden edges
      let eIdx = 0;
      for (let j = 0; j < 3; j += 1) {
        for (let i = 0; i < 2; i += 1) {
          addWeightedEdge(inPos[i], hidPos[j], d.W1[j][i], d.gradW1[j][i], eIdx);
          eIdx += 1;
        }
      }
      // Hidden -> Output edges
      for (let j = 0; j < 3; j += 1) {
        addWeightedEdge(hidPos[j], outPos, d.W2[j], d.gradW2[j], eIdx);
        eIdx += 1;
      }

      // Neurons
      const neuronGeo = track(new THREE.SphereGeometry(0.175, 20, 16));
      const allNeurons = [
        { pos: inPos[0], val: d.x1, lbl: `x₁=${d.x1}`, col: 0x38bdf8, ch: 0 },
        { pos: inPos[1], val: d.x2, lbl: `x₂=${d.x2}`, col: 0x38bdf8, ch: 1 },
        { pos: hidPos[0], val: d.hiddenActivations[0], lbl: `h₀=${d.hiddenActivations[0].toFixed(2)}`, col: 0xa855f7, ch: 2 },
        { pos: hidPos[1], val: d.hiddenActivations[1], lbl: `h₁=${d.hiddenActivations[1].toFixed(2)}`, col: 0xa855f7, ch: 3 },
        { pos: hidPos[2], val: d.hiddenActivations[2], lbl: `h₂=${d.hiddenActivations[2].toFixed(2)}`, col: 0xa855f7, ch: 4 },
        { pos: outPos, val: d.output, lbl: `ŷ=${d.output.toFixed(2)}`, col: 0xfbbf24, ch: 5 },
      ];

      allNeurons.forEach((nr) => {
        const mat = track(
          new THREE.MeshStandardMaterial({
            color: nr.col,
            emissive: nr.col,
            emissiveIntensity: 0.22 + nr.val * 0.62,
            roughness: 0.2,
          })
        );
        const sph = new THREE.Mesh(neuronGeo, mat);
        sph.position.copy(nr.pos);
        sph.scale.setScalar(0.84 + nr.val * 0.3);
        sph.userData = { isStructureBody: true, neuronChannel: nr.ch };
        group.add(sph);
        if (interactive) hitTargets.push(sph);
        pulseNodes.push({ mesh: sph, mat, col: nr.ch, baseIntensity: 0.22 + nr.val * 0.62 });

        const sp = createSubBloomLabel(nr.lbl, { color: '#e2e8f0', scale: 0.125, track });
        if (sp) {
          sp.position.copy(nr.pos).add(new THREE.Vector3(0, 0.28, 0.06));
          group.add(sp);
        }
      });

      // Miniature 3D XOR Decision Surface (7×7) below network
      const surfGroup = new THREE.Group();
      surfGroup.position.set(0, -1.16, 0.1);
      surfGroup.rotation.x = 0.25;
      surfGroup.rotation.y = -0.32;
      group.add(surfGroup);

      const gridN = d.decisionSurface.length;
      const span = 1.3;
      const surfGeo = track(new THREE.BufferGeometry());
      const positions = [];
      const colors = [];
      const indices = [];

      const cLow = new THREE.Color(0x1d4ed8);
      const cHigh = new THREE.Color(0xf43f5e);
      const tmpC = new THREE.Color();

      for (let r = 0; r < gridN; r += 1) {
        for (let c = 0; c < gridN; c += 1) {
          const val = d.decisionSurface[r][c];
          const x = (c / (gridN - 1) - 0.5) * span;
          const z = (r / (gridN - 1) - 0.5) * span;
          const y = val * 0.55;
          positions.push(x, y, z);
          tmpC.copy(cLow).lerp(cHigh, val);
          colors.push(tmpC.r, tmpC.g, tmpC.b);
        }
      }
      for (let r = 0; r < gridN - 1; r += 1) {
        for (let c = 0; c < gridN - 1; c += 1) {
          const a = r * gridN + c;
          const b = a + 1;
          const cIdx = (r + 1) * gridN + c;
          const dIdx = cIdx + 1;
          indices.push(a, cIdx, b, b, cIdx, dIdx);
        }
      }
      surfGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      surfGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      surfGeo.setIndex(indices);
      surfGeo.computeVertexNormals();

      const surfMesh = new THREE.Mesh(
        surfGeo,
        track(
          new THREE.MeshStandardMaterial({
            vertexColors: true,
            transparent: true,
            opacity: 0.78,
            side: THREE.DoubleSide,
            roughness: 0.32,
          })
        )
      );
      surfMesh.raycast = () => {};
      surfGroup.add(surfMesh);

      const surfWire = new THREE.Mesh(
        surfGeo,
        track(new THREE.MeshBasicMaterial({ color: 0xe2e8f0, wireframe: true, transparent: true, opacity: 0.25 }))
      );
      surfWire.raycast = () => {};
      surfGroup.add(surfWire);

      // 4 XOR corner truth markers
      const markerGeo = track(new THREE.SphereGeometry(0.058, 12, 10));
      for (const p of d.predictions) {
        const mx = (p.x1 - 0.5) * span;
        const mz = (p.x2 - 0.5) * span;
        const my = p.target * 0.55 + 0.06;
        const mCol = p.target === 1 ? 0xfbbf24 : 0x38bdf8;
        const mk = new THREE.Mesh(
          markerGeo,
          track(new THREE.MeshStandardMaterial({ color: mCol, emissive: mCol, emissiveIntensity: 0.7 }))
        );
        mk.position.set(mx, my, mz);
        mk.raycast = () => {};
        surfGroup.add(mk);
      }
    }

    // ------------------------------------------------------------------------
    // 3. Transformer Self-Attention Head: Arc Web + 4×4 Heatmap Matrix
    // ------------------------------------------------------------------------
    if (d.mode === 'nn-attention') {
      const n = d.tokens.length;
      const qPositions = d.tokens.map((_, i) => new THREE.Vector3(-1.25, 0.96 - i * 0.54, 0.12));
      const kPositions = d.tokens.map((_, j) => new THREE.Vector3(1.25, 0.96 - j * 0.54, -0.12));

      const nodeGeo = track(new THREE.SphereGeometry(0.165, 18, 14));
      const beadGeo = track(new THREE.SphereGeometry(0.044, 10, 8));

      // Attention Arcs from Query i -> Key j
      for (let i = 0; i < n; i += 1) {
        for (let j = 0; j < n; j += 1) {
          const w = d.weights[i][j];
          if (w < 0.03) continue;
          const mid = new THREE.Vector3().addVectors(qPositions[i], kPositions[j]).multiplyScalar(0.5);
          mid.z += 0.25 + (i - j) * 0.08;
          mid.y += 0.08;
          const curve = new THREE.QuadraticBezierCurve3(qPositions[i], mid, kPositions[j]);
          const colHex = w > 0.42 ? 0xfbbf24 : w > 0.22 ? 0x38bdf8 : 0xa855f7;
          const tube = new THREE.Mesh(
            track(new THREE.TubeGeometry(curve, 18, 0.008 + w * 0.042, 8, false)),
            track(
              new THREE.MeshStandardMaterial({
                color: colHex,
                emissive: colHex,
                emissiveIntensity: 0.25 + w * 0.72,
                transparent: true,
                opacity: Math.min(0.95, 0.2 + w * 1.15),
                roughness: 0.22,
              })
            )
          );
          tube.raycast = () => {};
          group.add(tube);

          if (w >= 0.18) {
            const bead = new THREE.Mesh(beadGeo, track(new THREE.MeshBasicMaterial({ color: 0x38bdf8 })));
            bead.raycast = () => {};
            group.add(bead);
            flowPulses.push({ bead, curve, speed: 0.35 + w * 0.4, phase: ((i * 4 + j) * 0.17) % 1, reverse: false });
          }
        }
      }

      // Query & Key token spheres + labels
      d.tokens.forEach((tok, idx) => {
        const qMat = track(
          new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.55, roughness: 0.2 })
        );
        const qMesh = new THREE.Mesh(nodeGeo, qMat);
        qMesh.position.copy(qPositions[idx]);
        qMesh.userData = { isStructureBody: true, queryIndex: idx };
        group.add(qMesh);
        if (interactive) hitTargets.push(qMesh);
        pulseNodes.push({ mesh: qMesh, mat: qMat, row: idx, baseIntensity: 0.55 });

        const qLbl = createSubBloomLabel(`Q:${tok}`, { color: '#7dd3fc', scale: 0.13, track });
        if (qLbl) {
          qLbl.position.copy(qPositions[idx]).add(new THREE.Vector3(-0.46, 0, 0.06));
          group.add(qLbl);
        }

        const kMat = track(
          new THREE.MeshStandardMaterial({ color: 0xa855f7, emissive: 0x7e22ce, emissiveIntensity: 0.55, roughness: 0.2 })
        );
        const kMesh = new THREE.Mesh(nodeGeo, kMat);
        kMesh.position.copy(kPositions[idx]);
        kMesh.userData = { isStructureBody: true, keyIndex: idx };
        group.add(kMesh);
        if (interactive) hitTargets.push(kMesh);
        pulseNodes.push({ mesh: kMesh, mat: kMat, col: idx, baseIntensity: 0.55 });

        const kLbl = createSubBloomLabel(`K:${tok}`, { color: '#d8b4fe', scale: 0.13, track });
        if (kLbl) {
          kLbl.position.copy(kPositions[idx]).add(new THREE.Vector3(0.46, 0, 0.06));
          group.add(kLbl);
        }
      });

      // Miniature 4×4 Softmax Heatmap Pedestal below
      const cellS = 0.22;
      const offset = ((n - 1) * cellS) / 2;
      for (let i = 0; i < n; i += 1) {
        for (let j = 0; j < n; j += 1) {
          const w = d.weights[i][j];
          const barH = 0.04 + w * 0.38;
          const col = new THREE.Color(0x3b0764).lerp(new THREE.Color(0xfbbf24), w);
          const bar = new THREE.Mesh(
            track(new THREE.BoxGeometry(cellS * 0.84, barH, cellS * 0.84)),
            track(
              new THREE.MeshStandardMaterial({
                color: col,
                emissive: col,
                emissiveIntensity: 0.25 + w * 0.65,
              })
            )
          );
          bar.position.set(j * cellS - offset, -1.25 + barH * 0.5, i * cellS - offset);
          bar.raycast = () => {};
          group.add(bar);
        }
      }
    }

    // ------------------------------------------------------------------------
    // 4. Reverse-Mode Scalar Autodiff DAG: Operator Nodes + Primal/Adjoint Pulses
    // ------------------------------------------------------------------------
    if (d.mode === 'nn-autodiff') {
      const nodePos = d.nodes.map((nd) => new THREE.Vector3(...nd.pos));
      const beadGeo = track(new THREE.SphereGeometry(0.046, 10, 8));

      // Directed edges with dual Cyan (forward primal) + Magenta (reverse adjoint) pulses
      d.edges.forEach((edge, idx) => {
        const pA = nodePos[edge.from];
        const pB = nodePos[edge.to];
        if (!pA || !pB) return;
        const mid = new THREE.Vector3().addVectors(pA, pB).multiplyScalar(0.5);
        mid.z += idx % 2 === 0 ? 0.16 : -0.14;
        const curve = new THREE.QuadraticBezierCurve3(pA, mid, pB);

        const gradMag = Math.min(1, Math.abs(edge.gradFlow) * 0.35);
        const colHex = edge.gradFlow >= 0 ? 0x38bdf8 : 0xf43f5e;
        const tube = new THREE.Mesh(
          track(new THREE.TubeGeometry(curve, 18, 0.015 + gradMag * 0.018, 8, false)),
          track(
            new THREE.MeshStandardMaterial({
              color: colHex,
              emissive: colHex,
              emissiveIntensity: 0.35 + gradMag * 0.4,
              roughness: 0.25,
            })
          )
        );
        tube.raycast = () => {};
        group.add(tube);

        const fwdBead = new THREE.Mesh(beadGeo, track(new THREE.MeshBasicMaterial({ color: 0x22d3ee })));
        fwdBead.raycast = () => {};
        group.add(fwdBead);
        flowPulses.push({ bead: fwdBead, curve, speed: 0.44, phase: (idx * 0.14) % 1, reverse: false });

        const bwdBead = new THREE.Mesh(beadGeo, track(new THREE.MeshBasicMaterial({ color: 0xe879f9 })));
        bwdBead.raycast = () => {};
        group.add(bwdBead);
        flowPulses.push({ bead: bwdBead, curve, speed: 0.38, phase: (idx * 0.19 + 0.45) % 1, reverse: true });
      });

      const inGeo = track(new THREE.SphereGeometry(0.18, 18, 14));
      const opGeo = track(new THREE.BoxGeometry(0.28, 0.28, 0.28));
      const outGeo = track(new THREE.OctahedronGeometry(0.22, 0));

      d.nodes.forEach((nd, idx) => {
        const isInput = nd.op === 'input';
        const isOut = nd.id === d.nodes.length - 1;
        const colHex = isOut ? 0xfbbf24 : isInput ? 0x38bdf8 : 0xa855f7;
        const mat = track(
          new THREE.MeshStandardMaterial({
            color: colHex,
            emissive: colHex,
            emissiveIntensity: isOut ? 0.72 : 0.44,
            roughness: 0.22,
          })
        );
        const mesh = new THREE.Mesh(isOut ? outGeo : isInput ? inGeo : opGeo, mat);
        mesh.position.copy(nodePos[idx]);
        mesh.userData = { isStructureBody: true, dagNodeId: nd.id };
        group.add(mesh);
        if (interactive) hitTargets.push(mesh);
        pulseNodes.push({ mesh, mat, col: idx, row: idx, baseIntensity: isOut ? 0.72 : 0.44 });

        if (isOut) {
          floaters.push({ mesh, baseY: nodePos[idx].y, amp: 0.04, freq: 2.0, spin: 0.9 });
        }

        const topLbl = createSubBloomLabel(`${nd.formula}=${nd.primal.toFixed(2)}`, {
          color: '#7dd3fc',
          scale: 0.118,
          track,
        });
        if (topLbl) {
          topLbl.position.copy(nodePos[idx]).add(new THREE.Vector3(0, 0.29, 0.08));
          group.add(topLbl);
        }

        const botLbl = createSubBloomLabel(`∂=${nd.adjoint.toFixed(2)}`, {
          color: '#f0abfc',
          scale: 0.112,
          track,
        });
        if (botLbl) {
          botLbl.position.copy(nodePos[idx]).add(new THREE.Vector3(0, -0.29, 0.08));
          group.add(botLbl);
        }
      });
    }

    return {
      group,
      hitTargets,
      updateVisuals({ elapsedTime = 0, activeRow = -1, activeVertices = [], pulseEnergy = 0 } = {}) {
        const activeSet = new Set(activeVertices || []);
        for (const pn of pulseNodes) {
          const hot =
            pn.isActive ||
            (pn.row !== undefined && activeRow >= 0 && pn.row === activeRow) ||
            (pn.col !== undefined && activeSet.has(pn.col));
          const wave = hot ? Math.sin(elapsedTime * 4.0) * 0.18 + 0.16 : 0;
          pn.mat.emissiveIntensity = pn.baseIntensity + wave + pulseEnergy * 0.24;
        }
        for (const fp of flowPulses) {
          const rawT = (((elapsedTime * fp.speed + fp.phase) % 1) + 1) % 1;
          const t = fp.reverse ? 1 - rawT : rawT;
          fp.bead.position.copy(fp.curve.getPoint(t));
        }
        for (const fl of floaters) {
          fl.mesh.position.y = fl.baseY + Math.sin(elapsedTime * fl.freq) * fl.amp;
          fl.mesh.rotation.y = elapsedTime * fl.spin;
        }
      },
      dispose() {
        for (const r of disposables) r.dispose();
      },
    };
  },
};
