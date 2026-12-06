/**
 * P8.6 Wave 2 3D Renderer: Probability, Markov Chains & Information Theory
 * Renders:
 *   1. Ergodic 3-State Markov Simplex Δ² with glowing stationary point π & power-iteration trajectory
 *   2. Absorbing Markov Chain (Gambler's Ruin) 5-state probability ladder
 *   3. Bayesian Causal DAG with severed dashed edge on do(Sprinkler) intervention
 *   4. Hamming [7,4] 3D Parity-Check Syndrome Cube + Binary Entropy / KL Surface
 *   5. 2D / 3D Pólya Random Walk Lattice Ribbon
 *
 * All 3D canvas text sprites are calibrated strictly below the 0.85 UnrealBloomPass threshold.
 */

import * as THREE from 'three';
import { STOCHASTIC_INFO_PLUGIN_ID } from '../../math/structures/stochasticInfoPlugin.js';

function createSubBloomLabel(text, { color = '#dce6f2', scale = 0.16, track, width = 256, height = 72 }) {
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
    ctx.strokeText(String(text).slice(0, 22), width / 2, height / 2, width - 16);
    ctx.fillStyle = color;
    ctx.fillText(String(text).slice(0, 22), width / 2, height / 2, width - 16);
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

function addDirectedArc(parent, pA, pB, { color, curveAmt = 0.22, dashed = false, track }) {
  const mid = new THREE.Vector3().addVectors(pA, pB).multiplyScalar(0.5);
  const dir = new THREE.Vector3().subVectors(pB, pA);
  if (dir.lengthSq() > 1e-4) {
    dir.normalize();
    const perp = new THREE.Vector3(-dir.y, dir.x, 0.25).normalize();
    mid.addScaledVector(perp, curveAmt);
  }
  const curve = new THREE.QuadraticBezierCurve3(pA, mid, pB);
  const pts = curve.getPoints(20);
  const geo = track(new THREE.BufferGeometry().setFromPoints(pts));
  if (dashed) {
    const mat = track(
      new THREE.LineDashedMaterial({
        color,
        dashSize: 0.08,
        gapSize: 0.06,
        transparent: true,
        opacity: 0.62,
      })
    );
    const line = new THREE.Line(geo, mat);
    line.computeLineDistances();
    line.raycast = () => {};
    parent.add(line);
    return curve;
  }
  const tube = new THREE.Mesh(
    track(new THREE.TubeGeometry(curve, 16, 0.022, 8, false)),
    track(
      new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 0.42,
        roughness: 0.25,
      })
    )
  );
  tube.raycast = () => {};
  parent.add(tube);

  const arrowPos = curve.getPoint(0.76);
  const tangent = curve.getTangent(0.76).normalize();
  const cone = new THREE.Mesh(
    track(new THREE.ConeGeometry(0.055, 0.15, 8)),
    track(
      new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 0.5,
      })
    )
  );
  cone.position.copy(arrowPos);
  cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tangent);
  cone.raycast = () => {};
  parent.add(cone);
  return curve;
}

export const stochasticInfoRenderer = {
  structureId: STOCHASTIC_INFO_PLUGIN_ID,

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
    const rotatingRings = [];
    let travelerBead = null;
    let travelerCurve = null;

    // ------------------------------------------------------------------------
    // 1. Ergodic 3-State Markov Simplex Δ²
    // ------------------------------------------------------------------------
    if (d.mode === 'simplex') {
      const corners = d.simplexCorners.map((c) => new THREE.Vector3(...c));

      // Translucent Δ² probability simplex triangle
      const triGeo = track(new THREE.BufferGeometry());
      triGeo.setAttribute(
        'position',
        new THREE.Float32BufferAttribute(
          [
            corners[0].x, corners[0].y, corners[0].z,
            corners[1].x, corners[1].y, corners[1].z,
            corners[2].x, corners[2].y, corners[2].z,
          ],
          3
        )
      );
      triGeo.computeVertexNormals();
      const triMesh = new THREE.Mesh(
        triGeo,
        track(
          new THREE.MeshStandardMaterial({
            color: 0x064e3b,
            emissive: 0x10b981,
            emissiveIntensity: 0.22,
            transparent: true,
            opacity: 0.34,
            side: THREE.DoubleSide,
            depthWrite: false,
          })
        )
      );
      triMesh.raycast = () => {};
      group.add(triMesh);

      // Simplex border + barycentric grid lines
      const borderPts = [corners[0], corners[1], corners[2], corners[0]];
      const borderLine = new THREE.Line(
        track(new THREE.BufferGeometry().setFromPoints(borderPts)),
        track(new THREE.LineBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.85 }))
      );
      borderLine.raycast = () => {};
      group.add(borderLine);

      for (let t = 0.25; t < 0.99; t += 0.25) {
        for (let e = 0; e < 3; e += 1) {
          const a = corners[e];
          const b = corners[(e + 1) % 3];
          const c = corners[(e + 2) % 3];
          const p1 = new THREE.Vector3().lerpVectors(a, b, t);
          const p2 = new THREE.Vector3().lerpVectors(a, c, t);
          const gl = new THREE.Line(
            track(new THREE.BufferGeometry().setFromPoints([p1, p2])),
            track(new THREE.LineBasicMaterial({ color: 0x10b981, transparent: true, opacity: 0.25 }))
          );
          gl.raycast = () => {};
          group.add(gl);
        }
      }

      // Corner state spheres + labels
      const cornerColors = [0xf59e0b, 0x38bdf8, 0xc084fc];
      const sphereGeo = track(new THREE.SphereGeometry(0.12, 18, 16));
      corners.forEach((pos, idx) => {
        const mat = track(
          new THREE.MeshStandardMaterial({
            color: cornerColors[idx],
            emissive: cornerColors[idx],
            emissiveIntensity: 0.45,
            roughness: 0.22,
          })
        );
        const m = new THREE.Mesh(sphereGeo, mat);
        m.position.copy(pos);
        m.userData = { isStructureBody: true, stateIndex: idx };
        group.add(m);
        if (interactive) hitTargets.push(m);
        pulseNodes.push({ mesh: m, mat, baseScale: 1, index: idx, baseEmissive: 0.45 });

        const sp = createSubBloomLabel(`${d.stateLabels[idx]} π=${d.stationary[idx].toFixed(2)}`, {
          color: '#dce6f2',
          scale: 0.145,
          track,
          width: 300,
        });
        if (sp) {
          sp.position.copy(pos).add(new THREE.Vector3(0, idx === 2 ? 0.26 : -0.26, 0));
          group.add(sp);
        }
      });

      // Power-iteration trajectory polyline + step nodes
      const trajPts = d.trajectory.map((pt) => new THREE.Vector3(...pt.pos).add(new THREE.Vector3(0, 0, 0.04)));
      if (trajPts.length >= 2) {
        const curve = new THREE.CatmullRomCurve3(trajPts);
        travelerCurve = curve;
        const tube = new THREE.Mesh(
          track(new THREE.TubeGeometry(curve, Math.max(16, trajPts.length * 4), 0.018, 8, false)),
          track(
            new THREE.MeshStandardMaterial({
              color: 0x38bdf8,
              emissive: 0x38bdf8,
              emissiveIntensity: 0.62,
              roughness: 0.2,
            })
          )
        );
        tube.raycast = () => {};
        group.add(tube);

        travelerBead = new THREE.Mesh(
          track(new THREE.SphereGeometry(0.055, 12, 10)),
          track(new THREE.MeshStandardMaterial({ color: 0xfde68a, emissive: 0xf59e0b, emissiveIntensity: 0.95 }))
        );
        travelerBead.position.copy(trajPts[0]);
        travelerBead.raycast = () => {};
        group.add(travelerBead);
      }

      const dotGeo = track(new THREE.SphereGeometry(0.036, 10, 8));
      trajPts.forEach((p, idx) => {
        const mat = track(
          new THREE.MeshStandardMaterial({
            color: idx === 0 ? 0xf43f5e : 0x7dd3fc,
            emissive: idx === 0 ? 0xf43f5e : 0x38bdf8,
            emissiveIntensity: 0.45,
          })
        );
        const dot = new THREE.Mesh(dotGeo, mat);
        dot.position.copy(p);
        dot.raycast = () => {};
        group.add(dot);
      });

      // Glowing stationary distribution π beacon
      const piPos = new THREE.Vector3(...d.stationaryPos).add(new THREE.Vector3(0, 0, 0.07));
      const piMat = track(
        new THREE.MeshStandardMaterial({
          color: 0x34d399,
          emissive: 0x10b981,
          emissiveIntensity: 0.95,
          roughness: 0.15,
        })
      );
      const piMesh = new THREE.Mesh(track(new THREE.OctahedronGeometry(0.11, 0)), piMat);
      piMesh.position.copy(piPos);
      piMesh.userData = { isStructureBody: true, isStationary: true };
      group.add(piMesh);
      if (interactive) hitTargets.push(piMesh);
      pulseNodes.push({ mesh: piMesh, mat: piMat, baseScale: 1, index: 99, baseEmissive: 0.95 });

      const halo = new THREE.Mesh(
        track(new THREE.TorusGeometry(0.19, 0.014, 8, 28)),
        track(new THREE.MeshBasicMaterial({ color: 0x6ee7b7, transparent: true, opacity: 0.8 }))
      );
      halo.position.copy(piPos);
      halo.raycast = () => {};
      group.add(halo);
      rotatingRings.push(halo);

      const piLbl = createSubBloomLabel(`π* (${d.stationary.map((v) => v.toFixed(2)).join(',')})`, {
        color: '#6ee7b7',
        scale: 0.145,
        track,
        width: 300,
      });
      if (piLbl) {
        piLbl.position.copy(piPos).add(new THREE.Vector3(0, 0.25, 0.04));
        group.add(piLbl);
      }
    }

    // ------------------------------------------------------------------------
    // 2. Absorbing Markov Chain (5-State Gambler's Ruin Ladder)
    // ------------------------------------------------------------------------
    else if (d.mode === 'absorbing') {
      const positions = d.states.map((s) => new THREE.Vector3(...s.pos));
      const sphereGeo = track(new THREE.SphereGeometry(0.15, 20, 16));
      const boxGeo = track(new THREE.BoxGeometry(0.28, 0.28, 0.28));

      d.states.forEach((s, idx) => {
        const hex = s.index === 0 ? 0xf43f5e : s.index === 4 ? 0x10b981 : 0x38bdf8;
        const mat = track(
          new THREE.MeshStandardMaterial({
            color: hex,
            emissive: hex,
            emissiveIntensity: s.isAbsorbing ? 0.65 : 0.42,
            roughness: 0.22,
          })
        );
        const mesh = new THREE.Mesh(s.isAbsorbing ? boxGeo : sphereGeo, mat);
        mesh.position.copy(positions[idx]);
        mesh.userData = { isStructureBody: true, stateIndex: idx };
        group.add(mesh);
        if (interactive) hitTargets.push(mesh);
        pulseNodes.push({ mesh, mat, baseScale: 1, index: idx, baseEmissive: s.isAbsorbing ? 0.65 : 0.42 });

        // Expected-steps vertical bar beneath transient states
        if (!s.isAbsorbing) {
          const barH = Math.max(0.12, s.expectedSteps * 0.18);
          const bar = new THREE.Mesh(
            track(new THREE.CylinderGeometry(0.055, 0.055, barH, 12)),
            track(
              new THREE.MeshStandardMaterial({
                color: 0x0ea5e9,
                emissive: 0x0284c7,
                emissiveIntensity: 0.3,
                transparent: true,
                opacity: 0.72,
              })
            )
          );
          bar.position.set(positions[idx].x, positions[idx].y - barH * 0.5 - 0.18, 0);
          bar.raycast = () => {};
          group.add(bar);
        }

        const sp = createSubBloomLabel(
          s.isAbsorbing ? s.label : `${s.label} E[t]=${s.expectedSteps.toFixed(1)}`,
          { color: s.index === 4 ? '#6ee7b7' : s.index === 0 ? '#fda4af' : '#dce6f2', scale: 0.145, track, width: 280 }
        );
        if (sp) {
          sp.position.copy(positions[idx]).add(new THREE.Vector3(0, 0.3, 0));
          group.add(sp);
        }

        if (!s.isAbsorbing) {
          const probLbl = createSubBloomLabel(`Win ${(s.probGoal * 100).toFixed(0)}%`, {
            color: '#a7f3d0',
            scale: 0.12,
            track,
            width: 220,
          });
          if (probLbl) {
            probLbl.position.copy(positions[idx]).add(new THREE.Vector3(0, -0.34, 0.18));
            group.add(probLbl);
          }
        }
      });

      // Forward (win p) & backward (lose q) transition arcs
      for (let s = 1; s <= 3; s += 1) {
        addDirectedArc(group, positions[s], positions[s + 1], { color: 0x10b981, curveAmt: 0.28, track });
        addDirectedArc(group, positions[s], positions[s - 1], { color: 0xf43f5e, curveAmt: -0.28, track });
      }
    }

    // ------------------------------------------------------------------------
    // 3. Bayesian Causal DAG with Severed Dashed Edge on do(Sprinkler)
    // ------------------------------------------------------------------------
    else if (d.mode === 'causal') {
      const positions = d.nodes.map((n) => new THREE.Vector3(...n.pos));

      for (const edge of d.edges) {
        const pA = positions[edge.from];
        const pB = positions[edge.to];
        addDirectedArc(group, pA, pB, {
          color: edge.severed ? 0xf43f5e : 0x38bdf8,
          curveAmt: 0.08,
          dashed: edge.severed,
          track,
        });

        // Crimson X marker across severed causal edge when do() is active
        if (edge.severed) {
          const mid = new THREE.Vector3().addVectors(pA, pB).multiplyScalar(0.5);
          const xGeo = track(new THREE.BoxGeometry(0.28, 0.045, 0.045));
          const xMat = track(
            new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0xf43f5e, emissiveIntensity: 0.9 })
          );
          const bar1 = new THREE.Mesh(xGeo, xMat);
          bar1.position.copy(mid);
          bar1.rotation.z = Math.PI / 4;
          bar1.raycast = () => {};
          const bar2 = new THREE.Mesh(xGeo, xMat);
          bar2.position.copy(mid);
          bar2.rotation.z = -Math.PI / 4;
          bar2.raycast = () => {};
          group.add(bar1, bar2);

          const cutLbl = createSubBloomLabel('SEVERED do(S)', { color: '#fda4af', scale: 0.13, track, width: 260 });
          if (cutLbl) {
            cutLbl.position.copy(mid).add(new THREE.Vector3(0.32, 0.16, 0.1));
            group.add(cutLbl);
          }
        }
      }

      const nodeGeo = track(new THREE.SphereGeometry(0.2, 20, 16));
      const ringGeo = track(new THREE.TorusGeometry(0.29, 0.018, 8, 28));
      d.nodes.forEach((n, idx) => {
        const hex = n.intervened ? 0xf59e0b : n.evidence ? 0xec4899 : 0x10b981;
        const mat = track(
          new THREE.MeshStandardMaterial({
            color: hex,
            emissive: hex,
            emissiveIntensity: 0.3 + n.prob * 0.65,
            roughness: 0.2,
          })
        );
        const mesh = new THREE.Mesh(nodeGeo, mat);
        mesh.position.copy(positions[idx]);
        mesh.scale.setScalar(0.8 + n.prob * 0.45);
        mesh.userData = { isStructureBody: true, nodeIndex: idx };
        group.add(mesh);
        if (interactive) hitTargets.push(mesh);
        pulseNodes.push({ mesh, mat, baseScale: 0.8 + n.prob * 0.45, index: idx, baseEmissive: 0.3 + n.prob * 0.65 });

        if (n.intervened || n.evidence) {
          const halo = new THREE.Mesh(
            ringGeo,
            track(new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: 0.82 }))
          );
          halo.position.copy(positions[idx]);
          halo.raycast = () => {};
          group.add(halo);
          rotatingRings.push(halo);
        }

        const lbl = createSubBloomLabel(`${n.label}: ${(n.prob * 100).toFixed(1)}%`, {
          color: n.intervened ? '#fde68a' : '#dce6f2',
          scale: 0.15,
          track,
          width: 320,
        });
        if (lbl) {
          lbl.position.copy(positions[idx]).add(new THREE.Vector3(0, 0.34, 0));
          group.add(lbl);
        }
      });

      const ateLbl = createSubBloomLabel(`Causal ATE = ${d.ate >= 0 ? '+' : ''}${d.ate.toFixed(3)}`, {
        color: '#6ee7b7',
        scale: 0.16,
        track,
        width: 340,
      });
      if (ateLbl) {
        ateLbl.position.set(0, -1.52, 0.1);
        group.add(ateLbl);
      }
    }

    // ------------------------------------------------------------------------
    // 4. Hamming [7,4] 3D Parity Syndrome Cube + Entropy / KL Curve
    // ------------------------------------------------------------------------
    else if (d.mode === 'hamming') {
      // 3D Syndrome Cube (8 corners = 3-bit syndromes 000..111, positions 1..7 on non-zero vertices!)
      const cubeScale = 0.68;
      const cubeCenter = new THREE.Vector3(-0.72, 0.18, 0);
      const wireBox = new THREE.LineSegments(
        track(new THREE.EdgesGeometry(track(new THREE.BoxGeometry(cubeScale * 2, cubeScale * 2, cubeScale * 2)))),
        track(new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.45 }))
      );
      wireBox.position.copy(cubeCenter);
      wireBox.raycast = () => {};
      group.add(wireBox);

      const bitGeo = track(new THREE.SphereGeometry(0.11, 16, 14));
      for (let pos1 = 0; pos1 <= 7; pos1 += 1) {
        const bx = (pos1 & 1 ? 1 : -1) * cubeScale;
        const by = (pos1 & 2 ? 1 : -1) * cubeScale;
        const bz = (pos1 & 4 ? 1 : -1) * cubeScale;
        const vPos = new THREE.Vector3(bx, by, bz).add(cubeCenter);

        const isCleanOrigin = pos1 === 0;
        const bitVal = isCleanOrigin ? 0 : d.received[pos1 - 1];
        const isFlipped = pos1 > 0 && pos1 === d.flipBit;
        const isSyndromeMatch = pos1 === d.syndromePos;
        const hex = isFlipped ? 0xf43f5e : isCleanOrigin ? 0x64748b : bitVal ? 0x10b981 : 0x38bdf8;
        const mat = track(
          new THREE.MeshStandardMaterial({
            color: hex,
            emissive: hex,
            emissiveIntensity: isSyndromeMatch ? 0.95 : 0.35,
            roughness: 0.22,
          })
        );
        const sphere = new THREE.Mesh(bitGeo, mat);
        sphere.position.copy(vPos);
        sphere.scale.setScalar(isSyndromeMatch ? 1.35 : isCleanOrigin ? 0.72 : 1.0);
        sphere.userData = { isStructureBody: true, bitPosition: pos1 };
        group.add(sphere);
        if (interactive) hitTargets.push(sphere);
        pulseNodes.push({
          mesh: sphere,
          mat,
          baseScale: isSyndromeMatch ? 1.35 : isCleanOrigin ? 0.72 : 1.0,
          index: pos1,
          baseEmissive: isSyndromeMatch ? 0.95 : 0.35,
        });

        if (isSyndromeMatch) {
          const ring = new THREE.Mesh(
            track(new THREE.TorusGeometry(0.2, 0.018, 8, 24)),
            track(new THREE.MeshBasicMaterial({ color: pos1 === 0 ? 0x34d399 : 0xf43f5e, transparent: true, opacity: 0.88 }))
          );
          ring.position.copy(vPos);
          ring.raycast = () => {};
          group.add(ring);
          rotatingRings.push(ring);
        }

        const txt = isCleanOrigin ? '000 OK' : `${d.bitRoles[pos1 - 1]}=${bitVal}`;
        const sp = createSubBloomLabel(txt, {
          color: isFlipped ? '#fda4af' : '#dce6f2',
          scale: 0.115,
          track,
          width: 192,
        });
        if (sp) {
          sp.position.copy(vPos).add(new THREE.Vector3(0, 0.2, 0));
          group.add(sp);
        }
      }

      // Shannon Binary Entropy H(p) & KL-Divergence 3D Ribbon on the right
      const curveOffset = new THREE.Vector3(0.45, -0.58, 0);
      const hPts = d.entropyCurve.map((pt) => new THREE.Vector3(pt.p * 1.4, pt.h * 0.95, 0.1).add(curveOffset));
      const klPts = d.entropyCurve.map(
        (pt) => new THREE.Vector3(pt.p * 1.4, Math.min(1.4, pt.kl * 0.52), -0.25).add(curveOffset)
      );

      const hTube = new THREE.Mesh(
        track(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(hPts), 28, 0.024, 8, false)),
        track(new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x10b981, emissiveIntensity: 0.55 }))
      );
      hTube.raycast = () => {};
      group.add(hTube);

      const klTube = new THREE.Mesh(
        track(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(klPts), 28, 0.02, 8, false)),
        track(new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 0.52 }))
      );
      klTube.raycast = () => {};
      group.add(klTube);

      const hLbl = createSubBloomLabel('H(p) & KL(P‖Q)', { color: '#6ee7b7', scale: 0.13, track, width: 256 });
      if (hLbl) {
        hLbl.position.set(1.15, 0.62, 0);
        group.add(hLbl);
      }
    }

    // ------------------------------------------------------------------------
    // 5. 2D / 3D Pólya Random Walk Lattice Ribbon
    // ------------------------------------------------------------------------
    else if (d.mode === 'polya') {
      const pts = d.renderPoints.map((p) => new THREE.Vector3(...p));

      // Subtle reference lattice grid
      const grid = new THREE.GridHelper(3.0, 10, 0x10b981, 0x1e293b);
      grid.position.y = d.walkDim === '2d' ? 0 : -1.2;
      if (d.walkDim === '2d') grid.rotation.x = Math.PI / 2;
      grid.raycast = () => {};
      track(grid.geometry);
      if (Array.isArray(grid.material)) grid.material.forEach(track);
      else track(grid.material);
      group.add(grid);

      // Colored gradient polyline / segments along walk
      const posArr = [];
      const colArr = [];
      const cA = new THREE.Color(0x38bdf8);
      const cB = new THREE.Color(0x10b981);
      const cC = new THREE.Color(0xf59e0b);
      const tmp = new THREE.Color();
      for (let i = 0; i < pts.length; i += 1) {
        posArr.push(pts[i].x, pts[i].y, pts[i].z);
        const t = i / Math.max(1, pts.length - 1);
        if (t < 0.5) tmp.lerpColors(cA, cB, t * 2);
        else tmp.lerpColors(cB, cC, (t - 0.5) * 2);
        colArr.push(tmp.r, tmp.g, tmp.b);
      }
      const walkGeo = track(new THREE.BufferGeometry());
      walkGeo.setAttribute('position', new THREE.Float32BufferAttribute(posArr, 3));
      walkGeo.setAttribute('color', new THREE.Float32BufferAttribute(colArr, 3));
      const walkLine = new THREE.Line(
        walkGeo,
        track(new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.92 }))
      );
      walkLine.raycast = () => {};
      group.add(walkLine);

      // Smooth curve for animated walker bead
      if (pts.length >= 2) {
        travelerCurve = new THREE.CatmullRomCurve3(pts);
        travelerBead = new THREE.Mesh(
          track(new THREE.SphereGeometry(0.068, 14, 12)),
          track(new THREE.MeshStandardMaterial({ color: 0xfde68a, emissive: 0xf59e0b, emissiveIntensity: 0.95 }))
        );
        travelerBead.position.copy(pts[0]);
        travelerBead.raycast = () => {};
        group.add(travelerBead);
      }

      // Origin beacon & terminal endpoint sphere
      const originMat = track(
        new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0xf43f5e, emissiveIntensity: 0.78 })
      );
      const originMesh = new THREE.Mesh(track(new THREE.OctahedronGeometry(0.11, 0)), originMat);
      originMesh.userData = { isStructureBody: true, isOrigin: true };
      group.add(originMesh);
      if (interactive) hitTargets.push(originMesh);
      pulseNodes.push({ mesh: originMesh, mat: originMat, baseScale: 1, index: 0, baseEmissive: 0.78 });

      const endMat = track(
        new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x10b981, emissiveIntensity: 0.75 })
      );
      const endMesh = new THREE.Mesh(track(new THREE.SphereGeometry(0.095, 16, 14)), endMat);
      endMesh.position.copy(pts[pts.length - 1]);
      endMesh.userData = { isStructureBody: true, isEndpoint: true };
      group.add(endMesh);
      if (interactive) hitTargets.push(endMesh);
      pulseNodes.push({ mesh: endMesh, mat: endMat, baseScale: 1, index: 1, baseEmissive: 0.75 });

      const originLbl = createSubBloomLabel(`Origin (0,0,0) · Ret=${d.returnsToOrigin}`, {
        color: '#fda4af',
        scale: 0.135,
        track,
        width: 320,
      });
      if (originLbl) {
        originLbl.position.set(0, 0.24, 0);
        group.add(originLbl);
      }
    }

    return {
      group,
      hitTargets,
      updateVisuals({ elapsedTime = 0, activeRow = -1, activeVertices = [], pulseEnergy = 0 } = {}) {
        const activeSet = new Set(activeVertices || []);
        for (const pn of pulseNodes) {
          const isHot = pn.index === activeRow || activeSet.has(pn.index);
          const s = pn.baseScale * (isHot ? 1.28 : 1 + Math.sin(elapsedTime * 2.2 + pn.index) * 0.04);
          pn.mesh.scale.setScalar(s);
          pn.mat.emissiveIntensity = isHot ? 1.12 : pn.baseEmissive + pulseEnergy * 0.28;
        }
        for (const ring of rotatingRings) {
          ring.rotation.z = elapsedTime * 0.9;
          ring.rotation.x = Math.sin(elapsedTime * 0.6) * 0.35;
        }
        if (travelerBead && travelerCurve) {
          const t = (elapsedTime * 0.18) % 1;
          travelerBead.position.copy(travelerCurve.getPointAt(t));
        }
      },
      dispose() {
        for (const r of disposables) r.dispose();
      },
    };
  },
};
