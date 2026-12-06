/**
 * P8.6 Wave 1 3D Renderer: Computational Models (DFA/NFA, Petri Nets & Quantum Bloch Circuits)
 * All 3D text sprites are calibrated strictly below the 0.85 UnrealBloomPass threshold.
 */

import * as THREE from 'three';
import { AUTOMATA_COMPUTE_PLUGIN_ID } from '../../math/structures/automataComputePlugin.js';

function createSubBloomLabel(text, { color = '#dce6f2', scale = 0.155, track }) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 76;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 256, 76);
    ctx.font = '800 34px ui-monospace, SFMono-Regular, Menlo, Consolas, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 8;
    ctx.strokeStyle = 'rgba(4, 8, 18, 0.94)';
    ctx.strokeText(String(text).slice(0, 14), 128, 38, 236);
    ctx.fillStyle = color;
    ctx.fillText(String(text).slice(0, 14), 128, 38, 236);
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

const GATE_COLORS = {
  H: 0x38bdf8,
  X: 0xf43f5e,
  Y: 0x34d399,
  Z: 0xf59e0b,
  T: 0xc084fc,
  CNOT: 0xec4899,
};

export const automataComputeRenderer = {
  structureId: AUTOMATA_COMPUTE_PLUGIN_ID,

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
    const firingPulses = [];
    const blochRings = [];

    // ------------------------------------------------------------------------
    // 1. Finite Automaton (DFA / NFA) + Floating Input Tape Strip
    // ------------------------------------------------------------------------
    if (d.mode === 'automaton') {
      const activeSet = new Set(d.activeStates || []);
      const acceptSet = new Set(d.acceptStates || []);
      const firedSet = new Set(d.firedEdges || []);
      const posVecs = d.states.map((s) => new THREE.Vector3(...s.pos));
      const coneGeo = track(new THREE.ConeGeometry(0.052, 0.15, 8));

      // Transitions (curved arcs + self-loops)
      d.transitions.forEach((tr, idx) => {
        const pA = posVecs[tr.from];
        const pB = posVecs[tr.to];
        if (!pA || !pB) return;
        const isFired = firedSet.has(idx);
        const colHex = isFired ? 0xfbbf24 : tr.symbol === '1' ? 0x38bdf8 : 0xa855f7;
        let curve;
        if (tr.from === tr.to) {
          // Clean self-loop above state
          const top = pA.clone().add(new THREE.Vector3(0, 0.56, 0.1));
          const left = pA.clone().add(new THREE.Vector3(-0.34, 0.36, 0.14));
          const right = pA.clone().add(new THREE.Vector3(0.34, 0.36, 0.14));
          curve = new THREE.CatmullRomCurve3([pA, left, top, right, pA]);
        } else {
          const mid = new THREE.Vector3().addVectors(pA, pB).multiplyScalar(0.5);
          const dir = new THREE.Vector3().subVectors(pB, pA).normalize();
          const perp = new THREE.Vector3(-dir.y, dir.x, 0.25).normalize();
          mid.addScaledVector(perp, tr.symbol === '1' ? 0.34 : -0.28);
          curve = new THREE.QuadraticBezierCurve3(pA, mid, pB);
        }

        const tube = new THREE.Mesh(
          track(new THREE.TubeGeometry(curve, 18, isFired ? 0.032 : 0.018, 8, false)),
          track(
            new THREE.MeshStandardMaterial({
              color: colHex,
              emissive: colHex,
              emissiveIntensity: isFired ? 0.85 : 0.3,
              roughness: 0.25,
            })
          )
        );
        tube.raycast = () => {};
        group.add(tube);

        const arrowPt = curve.getPoint(tr.from === tr.to ? 0.5 : 0.68);
        const arrowTan = curve.getTangent(tr.from === tr.to ? 0.5 : 0.68).normalize();
        const cone = new THREE.Mesh(
          coneGeo,
          track(new THREE.MeshStandardMaterial({ color: colHex, emissive: colHex, emissiveIntensity: 0.45 }))
        );
        cone.position.copy(arrowPt);
        cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), arrowTan);
        cone.raycast = () => {};
        group.add(cone);

        const symLbl = createSubBloomLabel(tr.symbol, {
          color: isFired ? '#fde68a' : '#cbd5e1',
          scale: 0.125,
          track,
        });
        if (symLbl) {
          symLbl.position.copy(curve.getPoint(0.5)).add(new THREE.Vector3(0, 0.12, 0.08));
          group.add(symLbl);
        }
      });

      // States (double concentric torus ring for accepting states, golden halo for active states)
      const stGeo = track(new THREE.SphereGeometry(0.22, 20, 16));
      const accRingGeo = track(new THREE.TorusGeometry(0.3, 0.022, 10, 32));
      const activeHaloGeo = track(new THREE.TorusGeometry(0.37, 0.024, 10, 32));

      d.states.forEach((st, idx) => {
        const isActive = activeSet.has(st.id);
        const isAccept = acceptSet.has(st.id);
        const colHex = isActive ? 0xfbbf24 : isAccept ? 0x34d399 : 0x7c3aed;
        const mat = track(
          new THREE.MeshStandardMaterial({
            color: colHex,
            emissive: colHex,
            emissiveIntensity: isActive ? 0.72 : 0.34,
            roughness: 0.22,
          })
        );
        const mesh = new THREE.Mesh(stGeo, mat);
        mesh.position.copy(posVecs[idx]);
        mesh.userData = { isStructureBody: true, stateId: st.id };
        group.add(mesh);
        if (interactive) hitTargets.push(mesh);
        pulseNodes.push({ mesh, mat, isActive, baseIntensity: isActive ? 0.72 : 0.34, index: idx });

        if (isAccept) {
          const ring = new THREE.Mesh(
            accRingGeo,
            track(new THREE.MeshBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.85 }))
          );
          ring.position.copy(posVecs[idx]);
          ring.raycast = () => {};
          group.add(ring);
        }
        if (isActive) {
          const halo = new THREE.Mesh(
            activeHaloGeo,
            track(new THREE.MeshBasicMaterial({ color: 0xfde68a, transparent: true, opacity: 0.88 }))
          );
          halo.position.copy(posVecs[idx]);
          halo.rotation.x = Math.PI / 3;
          halo.raycast = () => {};
          group.add(halo);
          blochRings.push(halo);
        }

        const lbl = createSubBloomLabel(st.label, {
          color: isActive ? '#fde68a' : '#dce6f2',
          scale: 0.145,
          track,
        });
        if (lbl) {
          lbl.position.copy(posVecs[idx]).add(new THREE.Vector3(0, -0.36, 0.06));
          group.add(lbl);
        }
      });

      // Floating 3D Input Tape above automaton
      const tapeChars = (d.input || 'ε').slice(0, 12).split('');
      const cellSpacing = 0.28;
      const startX = -((tapeChars.length - 1) * cellSpacing) / 2;
      const cellGeo = track(new THREE.BoxGeometry(0.23, 0.23, 0.08));
      tapeChars.forEach((ch, idx) => {
        const isHead = idx === Math.max(0, d.stepIndex - 1) && d.stepIndex > 0;
        const isRead = idx < d.stepIndex;
        const col = isHead ? 0xfbbf24 : isRead ? 0x34d399 : 0x334155;
        const box = new THREE.Mesh(
          cellGeo,
          track(new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: isHead ? 0.65 : 0.25 }))
        );
        box.position.set(startX + idx * cellSpacing, 1.56, 0);
        box.raycast = () => {};
        group.add(box);
        const chLbl = createSubBloomLabel(ch, { color: isHead ? '#fef08a' : '#e2e8f0', scale: 0.12, track });
        if (chLbl) {
          chLbl.position.set(startX + idx * cellSpacing, 1.56, 0.09);
          group.add(chLbl);
        }
      });
    }

    // ------------------------------------------------------------------------
    // 2. Petri Net with Glowing Places, Orbiting Tokens & Animated Firing Arcs
    // ------------------------------------------------------------------------
    if (d.mode === 'petri') {
      const placePos = d.places.map((p) => new THREE.Vector3(...p.pos));
      const transPos = d.transitions.map((t) => new THREE.Vector3(...t.pos));

      // Place cylinders + orbiting token spheres
      const placeGeo = track(new THREE.CylinderGeometry(0.28, 0.28, 0.1, 24));
      const tokenGeo = track(new THREE.SphereGeometry(0.068, 12, 10));

      d.places.forEach((p, pIdx) => {
        const pMat = track(
          new THREE.MeshStandardMaterial({
            color: 0x38bdf8,
            emissive: 0x0284c7,
            emissiveIntensity: p.tokens > 0 ? 0.45 : 0.18,
            roughness: 0.25,
          })
        );
        const disc = new THREE.Mesh(placeGeo, pMat);
        disc.rotation.x = Math.PI / 2;
        disc.position.copy(placePos[pIdx]);
        disc.userData = { isStructureBody: true, placeId: p.id };
        group.add(disc);
        if (interactive) hitTargets.push(disc);

        // Render up to 6 visible golden tokens inside place
        const visTok = Math.min(p.tokens, 6);
        for (let k = 0; k < visTok; k += 1) {
          const a = (k / Math.max(1, visTok)) * Math.PI * 2;
          const r = visTok === 1 ? 0 : 0.12;
          const tok = new THREE.Mesh(
            tokenGeo,
            track(new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xf59e0b, emissiveIntensity: 0.72 }))
          );
          tok.position.set(placePos[pIdx].x + Math.cos(a) * r, placePos[pIdx].y + Math.sin(a) * r, placePos[pIdx].z + 0.1);
          tok.raycast = () => {};
          group.add(tok);
        }

        const lbl = createSubBloomLabel(`${p.label} (${p.tokens})`, { color: '#7dd3fc', scale: 0.135, track });
        if (lbl) {
          lbl.position.copy(placePos[pIdx]).add(new THREE.Vector3(0, -0.4, 0.06));
          group.add(lbl);
        }
      });

      // Transitions (rectangular bars) + flow arcs + animated token pulse beads
      const trGeo = track(new THREE.BoxGeometry(0.16, 0.48, 0.14));
      const pulseBeadGeo = track(new THREE.SphereGeometry(0.055, 10, 8));

      d.transitions.forEach((tr, tIdx) => {
        const trColor = tr.justFired ? 0xfbbf24 : tr.enabled ? 0x34d399 : 0x64748b;
        const trMat = track(
          new THREE.MeshStandardMaterial({
            color: trColor,
            emissive: trColor,
            emissiveIntensity: tr.justFired ? 0.8 : tr.enabled ? 0.55 : 0.15,
            roughness: 0.25,
          })
        );
        const bar = new THREE.Mesh(trGeo, trMat);
        bar.position.copy(transPos[tIdx]);
        bar.userData = { isStructureBody: true, transitionId: tr.id };
        group.add(bar);
        if (interactive) hitTargets.push(bar);
        pulseNodes.push({ mesh: bar, mat: trMat, isActive: tr.enabled, baseIntensity: tr.enabled ? 0.55 : 0.15, index: tIdx });

        const lbl = createSubBloomLabel(tr.label, { color: tr.enabled ? '#6ee7b7' : '#94a3b8', scale: 0.13, track });
        if (lbl) {
          lbl.position.copy(transPos[tIdx]).add(new THREE.Vector3(0, 0.36, 0.06));
          group.add(lbl);
        }

        // Input arcs (Place -> Transition) & Output arcs (Transition -> Place)
        const drawArc = (fromVec, toVec, colHex, animate) => {
          const mid = new THREE.Vector3().addVectors(fromVec, toVec).multiplyScalar(0.5);
          mid.z += 0.18;
          const curve = new THREE.QuadraticBezierCurve3(fromVec, mid, toVec);
          const line = new THREE.Line(
            track(new THREE.BufferGeometry().setFromPoints(curve.getPoints(16))),
            track(new THREE.LineBasicMaterial({ color: colHex, transparent: true, opacity: animate ? 0.85 : 0.4 }))
          );
          line.raycast = () => {};
          group.add(line);
          if (animate) {
            const bead = new THREE.Mesh(pulseBeadGeo, track(new THREE.MeshBasicMaterial({ color: 0xfde68a })));
            bead.raycast = () => {};
            group.add(bead);
            firingPulses.push({ bead, curve, phase: Math.random() });
          }
        };

        for (const inp of tr.inputs) {
          if (inp.weight > 0) drawArc(placePos[inp.place], transPos[tIdx], tr.enabled ? 0x34d399 : 0x64748b, tr.enabled);
        }
        for (const out of tr.outputs) {
          if (out.weight > 0) drawArc(transPos[tIdx], placePos[out.place], tr.justFired ? 0xfbbf24 : 0xa855f7, tr.enabled || tr.justFired);
        }
      });
    }

    // ------------------------------------------------------------------------
    // 3. Single & 2-Qubit Bloch Sphere(s) + 3D Quantum Gate Circuit Rails
    // ------------------------------------------------------------------------
    if (d.mode === 'quantum') {
      const is2Q = d.numQubits === 2;
      const sphereR = is2Q ? 0.72 : 1.02;
      const centers = is2Q ? [new THREE.Vector3(-0.98, 0.42, 0), new THREE.Vector3(0.98, 0.42, 0)] : [new THREE.Vector3(0, 0.42, 0)];

      d.qubits.forEach((qInfo, qIdx) => {
        const ctr = centers[qIdx];
        const qGroup = new THREE.Group();
        qGroup.position.copy(ctr);
        group.add(qGroup);

        // Translucent Bloch sphere shell + equatorial/meridian rings
        const shell = new THREE.Mesh(
          track(new THREE.SphereGeometry(sphereR, 20, 14)),
          track(
            new THREE.MeshStandardMaterial({
              color: 0x1e293b,
              emissive: 0x3b0764,
              emissiveIntensity: 0.28,
              roughness: 0.24,
              transparent: true,
              opacity: 0.24,
              depthWrite: false,
            })
          )
        );
        shell.userData = { isStructureBody: true, qubitIndex: qIdx };
        qGroup.add(shell);
        if (interactive) hitTargets.push(shell);

        const eqRing = new THREE.Mesh(
          track(new THREE.TorusGeometry(sphereR, 0.011, 8, 48)),
          track(new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.52 }))
        );
        eqRing.rotation.x = Math.PI / 2;
        eqRing.raycast = () => {};
        qGroup.add(eqRing);

        const merRing = new THREE.Mesh(
          track(new THREE.TorusGeometry(sphereR, 0.008, 8, 48)),
          track(new THREE.MeshBasicMaterial({ color: 0xa855f7, transparent: true, opacity: 0.36 }))
        );
        merRing.raycast = () => {};
        qGroup.add(merRing);

        // Orthogonal X, Y, Z Bloch axes (note Three.js Y is Bloch Z so |0⟩ is North Pole!)
        const axPts = [
          new THREE.Vector3(-sphereR * 1.12, 0, 0), new THREE.Vector3(sphereR * 1.12, 0, 0),
          new THREE.Vector3(0, -sphereR * 1.12, 0), new THREE.Vector3(0, sphereR * 1.12, 0),
          new THREE.Vector3(0, 0, -sphereR * 1.12), new THREE.Vector3(0, 0, sphereR * 1.12),
        ];
        const axes = new THREE.LineSegments(
          track(new THREE.BufferGeometry().setFromPoints(axPts)),
          track(new THREE.LineBasicMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.45 }))
        );
        axes.raycast = () => {};
        qGroup.add(axes);

        // Pole labels (|0⟩ north, |1⟩ south, |+⟩ +X, |+i⟩ +Z)
        const poleDefs = [
          ['|0⟩', [0, sphereR + 0.18, 0], '#7dd3fc'],
          ['|1⟩', [0, -sphereR - 0.18, 0], '#fda4af'],
          ['|+⟩', [sphereR + 0.18, 0, 0], '#fde68a'],
          ['|+i⟩', [0, 0, sphereR + 0.18], '#c4b5fd'],
        ];
        for (const [txt, pos, col] of poleDefs) {
          const sp = createSubBloomLabel(txt, { color: col, scale: is2Q ? 0.115 : 0.145, track });
          if (sp) { sp.position.set(...pos); qGroup.add(sp); }
        }

        // Exact Statevector Arrow: Bloch (bx, by, bz) -> Three.js (bx, bz, by)
        const [bx, by, bz] = qInfo.bloch;
        const vec3 = new THREE.Vector3(bx * sphereR, bz * sphereR, by * sphereR);
        const len = vec3.length();
        if (len > 0.04) {
          const dir = vec3.clone().normalize();
          const shaft = new THREE.Mesh(
            track(new THREE.CylinderGeometry(0.024, 0.024, len, 10)),
            track(new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xf59e0b, emissiveIntensity: 0.78 }))
          );
          shaft.position.copy(dir).multiplyScalar(len * 0.5);
          shaft.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
          shaft.raycast = () => {};
          qGroup.add(shaft);

          const tip = new THREE.Mesh(
            track(new THREE.ConeGeometry(0.065, 0.16, 12)),
            track(new THREE.MeshStandardMaterial({ color: 0xfde68a, emissive: 0xfbbf24, emissiveIntensity: 0.85 }))
          );
          tip.position.copy(vec3);
          tip.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
          tip.raycast = () => {};
          qGroup.add(tip);
        } else {
          // Maximally mixed reduced state (e.g. Bell entangled qubit at Bloch center r = 0!)
          const mixCore = new THREE.Mesh(
            track(new THREE.OctahedronGeometry(0.16, 0)),
            track(new THREE.MeshStandardMaterial({ color: 0xec4899, emissive: 0xec4899, emissiveIntensity: 0.85 }))
          );
          mixCore.raycast = () => {};
          qGroup.add(mixCore);
          blochRings.push(mixCore);
        }
      });

      // Entanglement bridge filament between q0 & q1 when S(ρ_A) > 0.05!
      if (is2Q && d.entanglementEntropy > 0.05) {
        const mid = new THREE.Vector3(0, 0.92, 0.25);
        const curve = new THREE.QuadraticBezierCurve3(centers[0], mid, centers[1]);
        const bridge = new THREE.Mesh(
          track(new THREE.TubeGeometry(curve, 24, 0.025 + d.entanglementEntropy * 0.02, 8, false)),
          track(new THREE.MeshStandardMaterial({ color: 0xec4899, emissive: 0xec4899, emissiveIntensity: 0.75 }))
        );
        bridge.raycast = () => {};
        group.add(bridge);
      }

      // 3D Quantum Gate Circuit Wire Rails below Bloch sphere(s)
      const railYs = is2Q ? [-0.92, -1.34] : [-1.14];
      const railSpan = 1.65;
      for (let q = 0; q < d.numQubits; q += 1) {
        const y = railYs[q];
        const rail = new THREE.Line(
          track(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-railSpan, y, 0), new THREE.Vector3(railSpan, y, 0)])),
          track(new THREE.LineBasicMaterial({ color: 0x64748b, transparent: true, opacity: 0.72 }))
        );
        rail.raycast = () => {};
        group.add(rail);
        const qLbl = createSubBloomLabel(`q${q}`, { color: '#7dd3fc', scale: 0.13, track });
        if (qLbl) { qLbl.position.set(-railSpan - 0.22, y, 0); group.add(qLbl); }
      }

      const visGates = d.gates.slice(-8);
      const gateGeo = track(new THREE.BoxGeometry(0.24, 0.24, 0.16));
      visGates.forEach((g, idx) => {
        const gx = visGates.length === 1 ? 0 : ((idx / (visGates.length - 1)) * 2 - 1) * 1.15;
        const gCol = GATE_COLORS[g.gate] || 0x38bdf8;
        if (g.gate === 'CNOT' && is2Q) {
          const ctrl = new THREE.Mesh(
            track(new THREE.SphereGeometry(0.068, 12, 10)),
            track(new THREE.MeshStandardMaterial({ color: gCol, emissive: gCol, emissiveIntensity: 0.7 }))
          );
          ctrl.position.set(gx, railYs[0], 0);
          const targ = new THREE.Mesh(
            track(new THREE.TorusGeometry(0.11, 0.022, 8, 24)),
            track(new THREE.MeshBasicMaterial({ color: gCol }))
          );
          targ.position.set(gx, railYs[1], 0);
          const bridge = new THREE.Line(
            track(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(gx, railYs[0], 0), new THREE.Vector3(gx, railYs[1], 0)])),
            track(new THREE.LineBasicMaterial({ color: gCol }))
          );
          ctrl.raycast = () => {}; targ.raycast = () => {}; bridge.raycast = () => {};
          group.add(ctrl, targ, bridge);
        } else {
          const gy = railYs[Math.min(g.target, railYs.length - 1)];
          const cube = new THREE.Mesh(
            gateGeo,
            track(new THREE.MeshStandardMaterial({ color: gCol, emissive: gCol, emissiveIntensity: 0.45 }))
          );
          cube.position.set(gx, gy, 0);
          cube.raycast = () => {};
          group.add(cube);
          const gLbl = createSubBloomLabel(g.gate, { color: '#f8fafc', scale: 0.115, track });
          if (gLbl) { gLbl.position.set(gx, gy, 0.14); group.add(gLbl); }
        }
      });
    }

    return {
      group,
      hitTargets,
      updateVisuals({ elapsedTime = 0, activeVertices = [], pulseEnergy = 0 } = {}) {
        const activeSet = new Set(activeVertices || []);
        for (const pn of pulseNodes) {
          const hot = activeSet.has(pn.index) || pn.isActive;
          pn.mat.emissiveIntensity = pn.baseIntensity + (hot ? Math.sin(elapsedTime * 4) * 0.18 + 0.15 : 0) + pulseEnergy * 0.25;
        }
        for (const fp of firingPulses) {
          const t = (((elapsedTime * 0.55 + fp.phase) % 1) + 1) % 1;
          fp.bead.position.copy(fp.curve.getPoint(t));
        }
        for (const r of blochRings) {
          r.rotation.y = elapsedTime * 1.25;
          r.rotation.z = elapsedTime * 0.7;
        }
      },
      dispose() {
        for (const r of disposables) r.dispose();
      },
    };
  },
};
