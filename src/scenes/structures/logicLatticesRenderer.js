/**
 * P8.6 Wave 2 3D Renderer: Logic, Lattices & Lambda Calculus
 * Renders:
 *   1. Boolean Algebra Hypercubes B_n (2^n nodes, Hasse cover tubes, atom halos)
 *   2. Birkhoff M₃ / N₅ / D₁₂ Lattices with glowing crimson violating-triple witness ring
 *   3. Intuitionistic Heyting Algebras with glowing ¬¬p ≠ p double-negation witness arc
 *   4. FCA Formal Concept Lattices with Extent | Intent concept labels
 *   5. 3D λ-Calculus / SKI AST Trees with pulsing active β/SKI redex highlight
 *
 * All 3D canvas text sprites are calibrated strictly below the 0.85 UnrealBloomPass threshold.
 */

import * as THREE from 'three';
import { LOGIC_LATTICES_PLUGIN_ID } from '../../math/structures/logicLatticesPlugin.js';

function createSubBloomLabel(text, { color = '#dce6f2', scale = 0.145, track, width = 280, height = 72 }) {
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

function addCoverEdge(parent, pA, pB, { color = 0x38bdf8, radius = 0.018, opacity = 0.78, track }) {
  const curve = new THREE.LineCurve3(pA, pB);
  const tube = new THREE.Mesh(
    track(new THREE.TubeGeometry(curve, 6, radius, 8, false)),
    track(
      new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 0.34,
        roughness: 0.28,
        transparent: opacity < 1,
        opacity,
      })
    )
  );
  tube.raycast = () => {};
  parent.add(tube);
}

export const logicLatticesRenderer = {
  structureId: LOGIC_LATTICES_PLUGIN_ID,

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
    const witnessRings = [];
    let witnessBead = null;
    let witnessCurve = null;

    // ------------------------------------------------------------------------
    // 1. Boolean Algebra Hypercube B_n
    // ------------------------------------------------------------------------
    if (d.mode === 'boolean') {
      const positions = d.elements.map((e) => new THREE.Vector3(...e.pos));
      for (const [u, v] of d.covers) {
        addCoverEdge(group, positions[u], positions[v], {
          color: d.n === 4 ? 0xc084fc : 0xe879f9,
          radius: d.n === 4 ? 0.013 : 0.02,
          opacity: d.n === 4 ? 0.65 : 0.85,
          track,
        });
      }

      const sphereGeo = track(new THREE.SphereGeometry(d.n === 4 ? 0.095 : 0.125, 18, 16));
      const haloGeo = track(new THREE.TorusGeometry(0.18, 0.015, 8, 24));
      d.elements.forEach((el, idx) => {
        const isExtremal = idx === 0 || idx === d.size - 1;
        const hex = isExtremal ? 0xf59e0b : el.isAtom ? 0x38bdf8 : 0xe879f9;
        const mat = track(
          new THREE.MeshStandardMaterial({
            color: hex,
            emissive: hex,
            emissiveIntensity: el.isAtom || isExtremal ? 0.58 : 0.34,
            roughness: 0.22,
          })
        );
        const mesh = new THREE.Mesh(sphereGeo, mat);
        mesh.position.copy(positions[idx]);
        mesh.userData = { isStructureBody: true, elementIndex: idx };
        group.add(mesh);
        if (interactive) hitTargets.push(mesh);
        pulseNodes.push({ mesh, mat, baseScale: 1, index: idx, baseEmissive: el.isAtom || isExtremal ? 0.58 : 0.34 });

        if (el.isAtom) {
          const ring = new THREE.Mesh(
            haloGeo,
            track(new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.78 }))
          );
          ring.position.copy(positions[idx]);
          ring.raycast = () => {};
          group.add(ring);
          witnessRings.push(ring);
        }

        if (d.size <= 8 || isExtremal || el.isAtom) {
          const sp = createSubBloomLabel(el.label, {
            color: isExtremal ? '#fde68a' : el.isAtom ? '#7dd3fc' : '#f5d0fe',
            scale: d.size > 8 ? 0.12 : 0.145,
            track,
            width: 220,
          });
          if (sp) {
            sp.position.copy(positions[idx]).add(new THREE.Vector3(0, 0.22, 0));
            group.add(sp);
          }
        }
      });
    }

    // ------------------------------------------------------------------------
    // 2. Birkhoff Modular / Distributive Witnesses (M₃, N₅, D₁₂)
    // ------------------------------------------------------------------------
    else if (d.mode === 'birkhoff') {
      const positions = d.nodes.map((nd) => new THREE.Vector3(...nd.pos));
      for (const [u, v] of d.covers) {
        addCoverEdge(group, positions[u], positions[v], {
          color: 0xc084fc,
          radius: 0.022,
          opacity: 0.85,
          track,
        });
      }

      const sphereGeo = track(new THREE.SphereGeometry(0.145, 20, 16));
      const violPts = [];

      d.nodes.forEach((nd, idx) => {
        const hex = nd.inViolation ? 0xf43f5e : idx === d.bottomIndex || idx === d.topIndex ? 0xf59e0b : 0x38bdf8;
        const mat = track(
          new THREE.MeshStandardMaterial({
            color: hex,
            emissive: hex,
            emissiveIntensity: nd.inViolation ? 0.88 : 0.42,
            roughness: 0.2,
          })
        );
        const mesh = new THREE.Mesh(sphereGeo, mat);
        mesh.position.copy(positions[idx]);
        mesh.userData = { isStructureBody: true, elementIndex: idx };
        group.add(mesh);
        if (interactive) hitTargets.push(mesh);
        pulseNodes.push({ mesh, mat, baseScale: 1, index: idx, baseEmissive: nd.inViolation ? 0.88 : 0.42 });

        if (nd.inViolation) {
          violPts.push(positions[idx]);
          const ring = new THREE.Mesh(
            track(new THREE.TorusGeometry(0.24, 0.018, 8, 28)),
            track(new THREE.MeshBasicMaterial({ color: 0xf43f5e, transparent: true, opacity: 0.85 }))
          );
          ring.position.copy(positions[idx]);
          ring.raycast = () => {};
          group.add(ring);
          witnessRings.push(ring);
        }

        const sp = createSubBloomLabel(nd.label, {
          color: nd.inViolation ? '#fda4af' : '#dce6f2',
          scale: 0.16,
          track,
          width: 180,
        });
        if (sp) {
          sp.position.copy(positions[idx]).add(new THREE.Vector3(0, 0.26, 0));
          group.add(sp);
        }
      });

      // Glowing crimson Birkhoff violating-triple triangle / loop ring
      if (violPts.length === 3) {
        const loopCurve = new THREE.CatmullRomCurve3(violPts, true);
        const ringTube = new THREE.Mesh(
          track(new THREE.TubeGeometry(loopCurve, 36, 0.024, 8, true)),
          track(
            new THREE.MeshStandardMaterial({
              color: 0xf43f5e,
              emissive: 0xf43f5e,
              emissiveIntensity: 0.92,
              transparent: true,
              opacity: 0.85,
            })
          )
        );
        ringTube.raycast = () => {};
        group.add(ringTube);

        witnessCurve = loopCurve;
        witnessBead = new THREE.Mesh(
          track(new THREE.SphereGeometry(0.055, 12, 10)),
          track(new THREE.MeshStandardMaterial({ color: 0xfde68a, emissive: 0xf43f5e, emissiveIntensity: 1.0 }))
        );
        witnessBead.raycast = () => {};
        group.add(witnessBead);
      }

      const statusLbl = createSubBloomLabel(
        d.isDistributive
          ? 'Distributive & Modular (No M₃/N₅)'
          : d.isModular
          ? 'M₃ Witness: Modular, ¬Distributive'
          : 'N₅ Witness: Non-Modular Lattice',
        { color: d.isDistributive ? '#6ee7b7' : '#fda4af', scale: 0.14, track, width: 380 }
      );
      if (statusLbl) {
        statusLbl.position.set(0, -1.55, 0);
        group.add(statusLbl);
      }
    }

    // ------------------------------------------------------------------------
    // 3. Intuitionistic Heyting Algebra with ¬¬p ≠ p Witness Arc
    // ------------------------------------------------------------------------
    else if (d.mode === 'heyting') {
      const positions = d.nodes.map((nd) => new THREE.Vector3(...nd.pos));
      for (const [u, v] of d.covers) {
        addCoverEdge(group, positions[u], positions[v], {
          color: 0xe879f9,
          radius: 0.022,
          opacity: 0.85,
          track,
        });
      }

      const sphereGeo = track(new THREE.SphereGeometry(0.15, 20, 16));
      d.nodes.forEach((nd, idx) => {
        const hex = nd.isLemWitness ? 0xf43f5e : idx === d.topIndex ? 0x10b981 : idx === d.bottomIndex ? 0x64748b : 0x38bdf8;
        const mat = track(
          new THREE.MeshStandardMaterial({
            color: hex,
            emissive: hex,
            emissiveIntensity: nd.isLemWitness ? 0.88 : 0.42,
            roughness: 0.22,
          })
        );
        const mesh = new THREE.Mesh(sphereGeo, mat);
        mesh.position.copy(positions[idx]);
        mesh.userData = { isStructureBody: true, elementIndex: idx };
        group.add(mesh);
        if (interactive) hitTargets.push(mesh);
        pulseNodes.push({ mesh, mat, baseScale: 1, index: idx, baseEmissive: nd.isLemWitness ? 0.88 : 0.42 });

        if (nd.isLemWitness) {
          const ring = new THREE.Mesh(
            track(new THREE.TorusGeometry(0.24, 0.018, 8, 28)),
            track(new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.85 }))
          );
          ring.position.copy(positions[idx]);
          ring.raycast = () => {};
          group.add(ring);
          witnessRings.push(ring);
        }

        const sp = createSubBloomLabel(nd.label, {
          color: nd.isLemWitness ? '#fde68a' : '#dce6f2',
          scale: 0.15,
          track,
          width: 240,
        });
        if (sp) {
          sp.position.copy(positions[idx]).add(new THREE.Vector3(0.32, 0.04, 0));
          group.add(sp);
        }
      });

      // Curved golden-rose witness arc p -> ¬p -> ¬¬p showing ¬¬p ≠ p
      if (d.lemWitness) {
        const pPos = positions[d.lemWitness.index];
        const negPos = positions[d.lemWitness.negIndex];
        const dNegPos = positions[d.lemWitness.doubleNegIndex];
        const arcPts = [
          pPos,
          new THREE.Vector3(-0.78, (pPos.y + negPos.y) * 0.5, 0.35),
          negPos,
          new THREE.Vector3(0.86, (negPos.y + dNegPos.y) * 0.5, 0.35),
          dNegPos,
        ];
        const arcCurve = new THREE.CatmullRomCurve3(arcPts);
        witnessCurve = arcCurve;
        const arcTube = new THREE.Mesh(
          track(new THREE.TubeGeometry(arcCurve, 40, 0.022, 8, false)),
          track(
            new THREE.MeshStandardMaterial({
              color: 0xf59e0b,
              emissive: 0xf43f5e,
              emissiveIntensity: 0.85,
            })
          )
        );
        arcTube.raycast = () => {};
        group.add(arcTube);

        witnessBead = new THREE.Mesh(
          track(new THREE.SphereGeometry(0.058, 12, 10)),
          track(new THREE.MeshStandardMaterial({ color: 0xfde68a, emissive: 0xf59e0b, emissiveIntensity: 1.0 }))
        );
        witnessBead.raycast = () => {};
        group.add(witnessBead);

        const lbl = createSubBloomLabel(`¬¬(${d.lemWitness.label}) = ${d.lemWitness.doubleNegLabel} ≠ ${d.lemWitness.label}`, {
          color: '#fde68a',
          scale: 0.14,
          track,
          width: 380,
        });
        if (lbl) {
          lbl.position.set(0, -1.52, 0);
          group.add(lbl);
        }
      }
    }

    // ------------------------------------------------------------------------
    // 4. FCA Formal Concept Lattice
    // ------------------------------------------------------------------------
    else if (d.mode === 'fca') {
      const positions = d.concepts.map((c) => new THREE.Vector3(...c.pos));
      for (const [u, v] of d.covers) {
        addCoverEdge(group, positions[u], positions[v], {
          color: 0xe879f9,
          radius: 0.016,
          opacity: 0.78,
          track,
        });
      }

      const sphereGeo = track(new THREE.SphereGeometry(0.115, 18, 16));
      d.concepts.forEach((c, idx) => {
        const isExtremal = idx === d.bottomIndex || idx === d.topIndex;
        const frac = c.extent.length / Math.max(1, d.objLabels.length);
        const col = new THREE.Color().setHSL(0.82 - frac * 0.34, 0.8, 0.56);
        const mat = track(
          new THREE.MeshStandardMaterial({
            color: col,
            emissive: col,
            emissiveIntensity: isExtremal ? 0.62 : 0.38,
            roughness: 0.22,
          })
        );
        const mesh = new THREE.Mesh(sphereGeo, mat);
        mesh.position.copy(positions[idx]);
        mesh.userData = { isStructureBody: true, conceptIndex: idx };
        group.add(mesh);
        if (interactive) hitTargets.push(mesh);
        pulseNodes.push({ mesh, mat, baseScale: 1, index: idx, baseEmissive: isExtremal ? 0.62 : 0.38 });

        if (d.concepts.length <= 14 || isExtremal) {
          const sp = createSubBloomLabel(c.label, {
            color: isExtremal ? '#fde68a' : '#f5d0fe',
            scale: d.concepts.length > 10 ? 0.115 : 0.135,
            track,
            width: 300,
          });
          if (sp) {
            sp.position.copy(positions[idx]).add(new THREE.Vector3(0, 0.21, 0));
            group.add(sp);
          }
        }
      });
    }

    // ------------------------------------------------------------------------
    // 5. 3D λ-Calculus & SKI AST Tree with Active Redex Highlight
    // ------------------------------------------------------------------------
    else if (d.mode === 'lambda') {
      const active = d.active;
      const positions = active.nodes.map((nd) => new THREE.Vector3(...nd.pos));

      for (const [parentIdx, childIdx] of active.edges) {
        const pA = positions[parentIdx];
        const pB = positions[childIdx];
        const isHotEdge = active.nodes[parentIdx]?.isRedex || active.nodes[childIdx]?.isRedex;
        addCoverEdge(group, pA, pB, {
          color: isHotEdge ? 0xf43f5e : 0x38bdf8,
          radius: isHotEdge ? 0.024 : 0.016,
          opacity: 0.86,
          track,
        });
      }

      const absGeo = track(new THREE.OctahedronGeometry(0.125, 0));
      const appGeo = track(new THREE.SphereGeometry(0.115, 16, 14));
      const leafGeo = track(new THREE.BoxGeometry(0.18, 0.18, 0.18));

      active.nodes.forEach((nd, idx) => {
        const hex = nd.isRedex
          ? 0xf43f5e
          : nd.tag === 'abs'
          ? 0xe879f9
          : nd.tag === 'app'
          ? 0x38bdf8
          : nd.tag === 'comb'
          ? 0xf59e0b
          : 0x34d399;
        const geo = nd.tag === 'abs' ? absGeo : nd.tag === 'app' ? appGeo : leafGeo;
        const mat = track(
          new THREE.MeshStandardMaterial({
            color: hex,
            emissive: hex,
            emissiveIntensity: nd.isRedex ? 0.96 : 0.42,
            roughness: 0.22,
          })
        );
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.copy(positions[idx]);
        mesh.userData = { isStructureBody: true, astNodeId: idx };
        group.add(mesh);
        if (interactive) hitTargets.push(mesh);
        pulseNodes.push({ mesh, mat, baseScale: 1, index: idx, baseEmissive: nd.isRedex ? 0.96 : 0.42 });

        if (nd.isRedex) {
          const ring = new THREE.Mesh(
            track(new THREE.TorusGeometry(0.22, 0.018, 8, 28)),
            track(new THREE.MeshBasicMaterial({ color: 0xf43f5e, transparent: true, opacity: 0.88 }))
          );
          ring.position.copy(positions[idx]);
          ring.raycast = () => {};
          group.add(ring);
          witnessRings.push(ring);
        }

        const sp = createSubBloomLabel(nd.label, {
          color: nd.isRedex ? '#fda4af' : '#dce6f2',
          scale: 0.135,
          track,
          width: 180,
        });
        if (sp) {
          sp.position.copy(positions[idx]).add(new THREE.Vector3(0, 0.22, 0));
          group.add(sp);
        }
      });

      const exprLbl = createSubBloomLabel(
        `${active.isNormalForm ? 'NF: ' : `β${d.activeStep}: `}${active.expr}`,
        { color: active.isNormalForm ? '#6ee7b7' : '#f5d0fe', scale: 0.14, track, width: 420 }
      );
      if (exprLbl) {
        exprLbl.position.set(0, -1.48, 0);
        group.add(exprLbl);
      }
    }

    return {
      group,
      hitTargets,
      updateVisuals({ elapsedTime = 0, activeRow = -1, activeVertices = [], pulseEnergy = 0 } = {}) {
        const activeSet = new Set(activeVertices || []);
        for (const pn of pulseNodes) {
          const isHot = pn.index === activeRow || activeSet.has(pn.index);
          const s = pn.baseScale * (isHot ? 1.32 : 1 + Math.sin(elapsedTime * 2.2 + pn.index) * 0.04);
          pn.mesh.scale.setScalar(s);
          pn.mat.emissiveIntensity = isHot ? 1.12 : pn.baseEmissive + pulseEnergy * 0.3;
        }
        for (const ring of witnessRings) {
          ring.rotation.z = elapsedTime * 1.1;
          ring.rotation.x = Math.sin(elapsedTime * 0.8) * 0.4;
        }
        if (witnessBead && witnessCurve) {
          const t = (elapsedTime * 0.25) % 1;
          witnessBead.position.copy(witnessCurve.getPointAt(t));
        }
      },
      dispose() {
        for (const r of disposables) r.dispose();
      },
    };
  },
};
