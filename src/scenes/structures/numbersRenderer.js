/**
 * P8.2 3D Renderer: Algebraic Number Systems (0 · ℤ · ℚ · ℝ · ℂ)
 * + Infinite Zoomable Number Line Hub, Counting Block Stacks & Linked 2D Complex Plane
 */

import * as THREE from 'three';
import { NUMBERS_PLUGIN_ID } from '../../math/structures/numbersPlugin.js';

function createRingLine(radius, segments = 64, plane = 'xz') {
  const pts = [];
  for (let i = 0; i <= segments; i += 1) {
    const a = (i / segments) * Math.PI * 2;
    if (plane === 'xy') pts.push(new THREE.Vector3(Math.cos(a) * radius, Math.sin(a) * radius, 0));
    else if (plane === 'yz') pts.push(new THREE.Vector3(0, Math.cos(a) * radius, Math.sin(a) * radius));
    else pts.push(new THREE.Vector3(Math.cos(a) * radius, 0, Math.sin(a) * radius));
  }
  return new THREE.BufferGeometry().setFromPoints(pts);
}

function makeTextSprite(text, { color = '#e2e8f0', bg = 'rgba(8,14,30,0.72)', scale = 0.42 } = {}) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 80;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.roundRect(10, 12, 236, 56, 14);
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.font = 'bold 30px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(text).slice(0, 14), 128, 42);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(scale * 3.1, scale, 1);
  return { sprite, tex, mat };
}

/**
 * Helper: Builds a 3D Number Line Ruler with subset filtering, ticks, labels & pinned beacons.
 */
function buildNumberLineComponent({
  ruler,
  focus,
  pinned = [],
  subsetFilter = 'all',
  yOffset = 0,
  width3D = 4.8,
  track,
  hitTargets,
  interactive,
}) {
  const container = new THREE.Group();
  container.position.y = yOffset;
  const minVal = ruler?.minVal ?? -6;
  const maxVal = ruler?.maxVal ?? 6;
  const span = Math.max(1e-9, maxVal - minVal);
  const toX = (v) => ((v - minVal) / span - 0.5) * width3D;

  const lineContinuous = subsetFilter === 'all' || subsetFilter === 'reals' || subsetFilter === 'rationals';
  const lineColor =
    subsetFilter === 'reals'
      ? 0x34d399
      : subsetFilter === 'rationals'
      ? 0x38bdf8
      : lineContinuous
      ? 0x38bdf8
      : 0x334155;

  // Main luminous number line beam
  const beamGeo = track(new THREE.CylinderGeometry(lineContinuous ? 0.024 : 0.012, lineContinuous ? 0.024 : 0.012, width3D * 1.06, 10));
  beamGeo.rotateZ(Math.PI / 2);
  const beamMat = track(
    new THREE.MeshStandardMaterial({
      color: lineColor,
      emissive: lineColor,
      emissiveIntensity: lineContinuous ? 0.85 : 0.2,
      roughness: 0.25,
    })
  );
  const beam = new THREE.Mesh(beamGeo, beamMat);
  beam.userData = { isStructureBody: true };
  container.add(beam);
  if (interactive) hitTargets.push(beam);

  // Ticks along ruler
  const tickGeo = track(new THREE.BoxGeometry(0.032, 0.24, 0.032));
  const subTickGeo = track(new THREE.BoxGeometry(0.016, 0.11, 0.016));
  const ticks = ruler?.ticks || [];
  const tickNodes = [];

  ticks.forEach((tk, idx) => {
    const x = toX(tk.value);
    if (x < -width3D * 0.54 || x > width3D * 0.54) return;

    const highlighted =
      subsetFilter === 'all' ||
      subsetFilter === 'reals' ||
      subsetFilter === 'rationals' ||
      (subsetFilter === 'integers' && tk.isInteger) ||
      (subsetFilter === 'primes' && tk.isPrime) ||
      (subsetFilter === 'naturals' && tk.isNatural);

    const col = tk.isZero
      ? 0xffffff
      : tk.isPrime
      ? 0xfbbf24
      : highlighted
      ? 0x38bdf8
      : 0x334155;

    const mat = track(
      new THREE.MeshStandardMaterial({
        color: col,
        emissive: col,
        emissiveIntensity: highlighted ? (tk.isPrime || tk.isZero ? 1.15 : 0.65) : 0.1,
      })
    );
    const mesh = new THREE.Mesh(tk.isInteger ? tickGeo : subTickGeo, mat);
    mesh.position.set(x, 0, 0);
    mesh.userData = { isStructureBody: true };
    container.add(mesh);
    if (interactive) hitTargets.push(mesh);
    tickNodes.push({ index: idx, mesh, mat, baseIntensity: mat.emissiveIntensity });

    // Clean labels every 2nd tick (or zero/prime) so ruler stays readable
    if (idx % 2 === 0 || tk.isZero) {
      const sp = makeTextSprite(tk.label, {
        color: tk.isZero ? '#ffffff' : tk.isPrime ? '#fde68a' : '#94a3b8',
        scale: 0.24,
      });
      if (sp) {
        track(sp.tex);
        track(sp.mat);
        sp.sprite.position.set(x, -0.32, 0);
        container.add(sp.sprite);
      }
    }
  });

  // Pinned / Marked Number Beacons
  const pinGeo = track(new THREE.OctahedronGeometry(0.11, 0));
  for (const p of pinned || []) {
    if (p.re < minVal || p.re > maxVal) continue;
    const px = toX(p.re);
    const pMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xfbbf24,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.95,
      })
    );
    const pinMesh = new THREE.Mesh(pinGeo, pMat);
    pinMesh.position.set(px, 0.26, 0.12);
    container.add(pinMesh);
  }

  // Focused Number Primary Beacon
  let focusBeacon = null;
  if (focus) {
    const fx = THREE.MathUtils.clamp(toX(focus.re), -width3D * 0.5, width3D * 0.5);
    const fMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xff2a5f,
        emissive: 0xff2a5f,
        emissiveIntensity: 1.25,
        roughness: 0.18,
      })
    );
    focusBeacon = new THREE.Mesh(track(new THREE.OctahedronGeometry(0.17, 0)), fMat);
    focusBeacon.position.set(fx, 0.22, 0);
    focusBeacon.userData = { isStructureBody: true };
    container.add(focusBeacon);
    if (interactive) hitTargets.push(focusBeacon);

    const lbl = makeTextSprite(focus.label, { color: '#ff7096', scale: 0.34 });
    if (lbl) {
      track(lbl.tex);
      track(lbl.mat);
      lbl.sprite.position.set(fx, 0.54, 0);
      container.add(lbl.sprite);
    }
  }

  return { container, tickNodes, focusBeacon, toX };
}

/**
 * Helper: Builds a physical 3D Counting-Math Block Stack (±|n| unit cubes via InstancedMesh).
 * Positive integers stack upward (+Y); negative integers stack downward (-Y)!
 * Arranged in base-10 tens columns (or prime-factor columns) so 51 = 5×10 + 1 reads at a glance!
 */
function buildCountingBlockStack(value, { anchorX = 0, anchorY = 0.2, track, hitTargets, interactive }) {
  const n = Math.trunc(Number(value) || 0);
  const absN = Math.min(Math.abs(n), 400);
  if (absN === 0) return null;

  const sign = n < 0 ? -1 : 1;
  const maxPerCol = absN <= 12 ? absN : 10;
  const numCols = Math.ceil(absN / maxPerCol);
  const blockSize = absN <= 12 ? 0.16 : absN <= 60 ? 0.125 : 0.085;
  const gap = blockSize * 1.18;

  const boxGeo = track(new THREE.BoxGeometry(blockSize, blockSize, blockSize));
  const boxMat = track(
    new THREE.MeshStandardMaterial({
      color: sign > 0 ? 0x34d399 : 0xf43f5e,
      emissive: sign > 0 ? 0x065f46 : 0x881337,
      emissiveIntensity: 0.55,
      roughness: 0.22,
      metalness: 0.18,
    })
  );

  const instMesh = new THREE.InstancedMesh(boxGeo, boxMat, absN);
  const dummy = new THREE.Object3D();
  const colColor = new THREE.Color();

  for (let i = 0; i < absN; i += 1) {
    const col = Math.floor(i / maxPerCol);
    const row = i % maxPerCol;
    const x = anchorX + (col - (numCols - 1) * 0.5) * gap;
    const y = anchorY + sign * (row + 0.5) * gap;
    const z = -0.38;
    dummy.position.set(x, y, z);
    dummy.updateMatrix();
    instMesh.setMatrixAt(i, dummy.matrix);

    // Subtle color gradient along tens/units
    const hue = sign > 0 ? 0.44 + (col % 5) * 0.04 : 0.94 - (col % 5) * 0.04;
    colColor.setHSL((hue + 1) % 1, 0.82, 0.56 + (row / maxPerCol) * 0.14);
    instMesh.setColorAt(i, colColor);
  }
  instMesh.instanceMatrix.needsUpdate = true;
  if (instMesh.instanceColor) instMesh.instanceColor.needsUpdate = true;
  instMesh.userData = { isStructureBody: true };
  if (interactive) hitTargets.push(instMesh);
  return instMesh;
}

export const numbersRenderer = {
  structureId: NUMBERS_PLUGIN_ID,

  buildModel(instance, { scale = 1.0, interactive = true } = {}) {
    const group = new THREE.Group();
    group.scale.setScalar(scale);
    const d = instance?.data || {};
    const disposables = [];
    const hitTargets = [];
    const stepNodes = [];

    const track = (r) => {
      if (r && typeof r.dispose === 'function') disposables.push(r);
      return r;
    };

    // 1. INFINITE NUMBER LINE HUB (default 0) + Counting Block Stack + Prime Orbitals
    if (d.kind === 'number-line-hub') {
      const nl = buildNumberLineComponent({
        ruler: d.ruler,
        focus: d.focus,
        pinned: d.pinned,
        subsetFilter: d.subsetFilter,
        yOffset: -0.45,
        width3D: 5.0,
        track,
        hitTargets,
        interactive,
      });
      group.add(nl.container);

      // Upward / downward counting block stack anchored at focused integer
      let blocksMesh = null;
      if (d.showBlocks && d.focus?.isInteger && d.focus.re !== 0) {
        const fx = THREE.MathUtils.clamp(nl.toX(d.focus.re), -2.2, 2.2);
        blocksMesh = buildCountingBlockStack(d.focus.re, {
          anchorX: fx,
          anchorY: -0.45 + (d.focus.re > 0 ? 0.35 : -0.35),
          track,
          hitTargets,
          interactive,
        });
        if (blocksMesh) group.add(blocksMesh);
      }

      // Prime factor orbital constellation above the focused integer (e.g. 51 = 3 × 17!)
      const factorOrbs = [];
      const factors = d.focus?.stats?.factors || [];
      if (factors.length > 0) {
        const orbitGroup = new THREE.Group();
        orbitGroup.position.set(0, 1.25, 0);
        factors.forEach((f, idx) => {
          const angle = (idx / factors.length) * Math.PI * 2;
          const r = factors.length === 1 ? 0 : 0.72;
          const col = new THREE.Color().setHSL((0.12 + idx * 0.26) % 1, 0.88, 0.6);
          const orbMat = track(
            new THREE.MeshStandardMaterial({
              color: col,
              emissive: col.clone(),
              emissiveIntensity: 0.75,
              roughness: 0.2,
            })
          );
          const orb = new THREE.Mesh(track(new THREE.DodecahedronGeometry(0.18 + Math.min(0.12, f.exp * 0.04), 0)), orbMat);
          orb.position.set(Math.cos(angle) * r, 0, Math.sin(angle) * r);
          orb.userData = { isStructureBody: true };
          orbitGroup.add(orb);
          if (interactive) hitTargets.push(orb);
          factorOrbs.push({ orb, orbMat, idx });

          const sp = makeTextSprite(f.exp > 1 ? `${f.prime}^${f.exp}` : String(f.prime), { color: '#fde68a', scale: 0.28 });
          if (sp) {
            track(sp.tex);
            track(sp.mat);
            sp.sprite.position.set(orb.position.x, 0.34, orb.position.z);
            orbitGroup.add(sp.sprite);
          }
        });
        group.add(orbitGroup);
      }

      return {
        group,
        hitTargets,
        updateVisuals({ elapsedTime = 0, activeRow = -1, pulseEnergy = 0 } = {}) {
          if (nl.focusBeacon) {
            nl.focusBeacon.rotation.y = elapsedTime * 1.1;
            const s = 1 + (activeRow >= 0 ? 0.22 : 0) + pulseEnergy * 0.16;
            nl.focusBeacon.scale.setScalar(s);
          }
          nl.tickNodes.forEach((tn) => {
            const lit = tn.index === activeRow;
            tn.mat.emissiveIntensity = lit ? 1.7 : tn.baseIntensity + pulseEnergy * 0.25;
          });
          factorOrbs.forEach((fo) => {
            fo.orb.rotation.y = elapsedTime * 0.8 + fo.idx;
            fo.orbMat.emissiveIntensity = activeRow >= 0 ? 1.4 : 0.75 + pulseEnergy * 0.3;
          });
        },
        dispose() {
          for (const r of disposables) r.dispose();
        },
      };
    }

    // 2. ZERO (0) — Additive Identity & Nullity + Anchored Number Line
    if (d.kind === 'zero') {
      const coreGeo = track(new THREE.OctahedronGeometry(0.32, 0));
      const coreMat = track(
        new THREE.MeshStandardMaterial({
          color: 0xe2e8f0,
          emissive: 0x38bdf8,
          emissiveIntensity: 0.9,
          roughness: 0.15,
          metalness: 0.65,
        })
      );
      const core = new THREE.Mesh(coreGeo, coreMat);
      core.userData = { isStructureBody: true };
      group.add(core);
      if (interactive) hitTargets.push(core);

      const shells = [];
      for (let i = 1; i <= 4; i += 1) {
        const r = i * 0.42;
        const ring = new THREE.Line(
          track(createRingLine(r, 64, i % 2 === 0 ? 'xy' : 'xz')),
          track(new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.62 - i * 0.11 }))
        );
        ring.rotation.x = i * 0.35;
        group.add(ring);
        shells.push(ring);
      }

      if (d.ruler) {
        const nl = buildNumberLineComponent({ ruler: d.ruler, focus: d.focus, yOffset: -1.65, width3D: 4.2, track, hitTargets, interactive });
        group.add(nl.container);
      }

      return {
        group,
        hitTargets,
        updateVisuals({ elapsedTime = 0, pulseEnergy = 0, activeRow = -1 } = {}) {
          core.rotation.y = elapsedTime * 0.7;
          core.rotation.x = elapsedTime * 0.35;
          core.scale.setScalar(1 + (activeRow >= 0 ? 0.18 : 0) + pulseEnergy * 0.16);
          shells.forEach((sh, idx) => {
            sh.rotation.z = elapsedTime * (0.24 - idx * 0.04) * (idx % 2 === 0 ? 1 : -1);
            sh.rotation.y = elapsedTime * 0.18;
          });
        },
        dispose() {
          for (const r of disposables) r.dispose();
        },
      };
    }

    // 3. INTEGERS (ℤ) — Prime Helix + Modular Ring + Linked Number Line & Counting Blocks!
    if (d.kind === 'integers') {
      const elements = d.elements || [];
      const mod = d.modulus || 6;
      const helixPts = [];
      const primeGeo = track(new THREE.OctahedronGeometry(0.16, 0));
      const compGeo = track(new THREE.SphereGeometry(0.115, 16, 12));
      const zeroGeo = track(new THREE.BoxGeometry(0.22, 0.22, 0.22));

      elements.forEach((el, idx) => {
        const angle = (el.value / mod) * Math.PI * 2;
        const radius = el.value === 0 ? 0 : 1.15;
        const y = 0.45 + (el.value / Math.max(1, d.span || 6)) * 1.25;
        const pos = new THREE.Vector3(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
        helixPts.push(pos);

        const hue = (el.residue / mod) * 0.78 + 0.08;
        const color = el.isPrime
          ? new THREE.Color(0xfbbf24)
          : el.value === 0
          ? new THREE.Color(0xffffff)
          : new THREE.Color().setHSL(hue % 1, 0.78, 0.58);

        const mat = track(
          new THREE.MeshStandardMaterial({
            color,
            emissive: color.clone(),
            emissiveIntensity: el.isPrime ? 0.85 : 0.35,
            roughness: 0.22,
            metalness: 0.35,
          })
        );
        const mesh = new THREE.Mesh(el.value === 0 ? zeroGeo : el.isPrime ? primeGeo : compGeo, mat);
        mesh.position.copy(pos);
        mesh.userData = { isStructureBody: true, value: el.value };
        group.add(mesh);
        if (interactive) hitTargets.push(mesh);
        stepNodes.push({ stepIndex: idx, channelIndex: el.residue, mesh, mat, baseScale: 1 });
      });

      if (helixPts.length >= 2) {
        const helixLine = new THREE.Line(
          track(new THREE.BufferGeometry().setFromPoints(new THREE.CatmullRomCurve3(helixPts).getPoints(96))),
          track(new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.45 }))
        );
        helixLine.raycast = () => {};
        group.add(helixLine);
      }

      // Connected Number Line + Counting Block Stack below the helix!
      if (d.ruler) {
        const nl = buildNumberLineComponent({
          ruler: d.ruler,
          focus: d.focus,
          subsetFilter: 'integers',
          yOffset: -1.45,
          width3D: 4.5,
          track,
          hitTargets,
          interactive,
        });
        group.add(nl.container);
        if (d.showBlocks && d.focus?.isInteger && d.focus.re !== 0) {
          const blocks = buildCountingBlockStack(d.focus.re, {
            anchorX: 2.05,
            anchorY: -0.25,
            track,
            hitTargets,
            interactive,
          });
          if (blocks) group.add(blocks);
        }
      }
    }

    // 4. REALS (ℝ) — Cantor Middle-Thirds + Continuum Wave + Linked Number Line Pin
    else if (d.kind === 'reals') {
      const levels = d.cantor?.levels || [];
      const spanX = 3.8;
      levels.forEach((segs, lvIdx) => {
        const y = 1.25 - lvIdx * 0.46;
        const color = new THREE.Color().setHSL(0.55 - lvIdx * 0.08, 0.82, 0.6);
        segs.forEach((seg, segIdx) => {
          const w = Math.max(0.05, (seg.end - seg.start) * spanX);
          const cx = ((seg.start + seg.end) * 0.5 - 0.5) * spanX;
          const barMat = track(
            new THREE.MeshStandardMaterial({
              color,
              emissive: color.clone(),
              emissiveIntensity: 0.45,
              roughness: 0.25,
              metalness: 0.2,
            })
          );
          const mesh = new THREE.Mesh(track(new THREE.BoxGeometry(w, 0.13, 0.22)), barMat);
          mesh.position.set(cx, y, 0);
          mesh.userData = { isStructureBody: true };
          group.add(mesh);
          if (interactive) hitTargets.push(mesh);
          if (lvIdx === levels.length - 1) {
            stepNodes.push({ stepIndex: segIdx, channelIndex: segIdx % 8, mesh, mat: barMat, baseScale: 1 });
          }
        });
      });

      const wavePts = [];
      for (let i = 0; i <= 80; i += 1) {
        const t = i / 80;
        wavePts.push(new THREE.Vector3((t - 0.5) * spanX, 1.65 + Math.sin(t * Math.PI * 4) * 0.2, Math.cos(t * Math.PI * 2) * 0.22));
      }
      const waveLine = new THREE.Line(
        track(new THREE.BufferGeometry().setFromPoints(wavePts)),
        track(new THREE.LineBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.85 }))
      );
      waveLine.raycast = () => {};
      group.add(waveLine);

      // Connected Real Number Line showing exact position of focus!
      if (d.ruler) {
        const nl = buildNumberLineComponent({
          ruler: d.ruler,
          focus: d.focus,
          subsetFilter: 'reals',
          yOffset: -1.45,
          width3D: 4.5,
          track,
          hitTargets,
          interactive,
        });
        group.add(nl.container);
      }
    }

    // 5. COMPLEX (ℂ) — Stereographic Riemann Sphere S² + Linked 2D Complex Plane (Re × Im)!
    else if (d.kind === 'complex') {
      const R = 1.15;
      const sphereY = 0.42;
      const planeY = -1.15;

      const sphereMat = track(
        new THREE.MeshPhysicalMaterial({
          color: 0x0ea5e9,
          emissive: 0x082f49,
          emissiveIntensity: 0.32,
          roughness: 0.16,
          metalness: 0.08,
          clearcoat: 0.8,
          transparent: true,
          opacity: 0.22,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      );
      const riemannSphere = new THREE.Mesh(track(new THREE.SphereGeometry(R, 36, 28)), sphereMat);
      riemannSphere.position.y = sphereY;
      riemannSphere.userData = { isStructureBody: true };
      group.add(riemannSphere);
      if (interactive) hitTargets.push(riemannSphere);

      const eq = new THREE.Line(track(createRingLine(R * 1.005, 72, 'xz')), track(new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.72 })));
      eq.position.y = sphereY;
      const m1 = new THREE.Line(track(createRingLine(R * 1.005, 72, 'xy')), track(new THREE.LineBasicMaterial({ color: 0x818cf8, transparent: true, opacity: 0.35 })));
      m1.position.y = sphereY;
      const m2 = new THREE.Line(track(createRingLine(R * 1.005, 72, 'yz')), track(new THREE.LineBasicMaterial({ color: 0x818cf8, transparent: true, opacity: 0.35 })));
      m2.position.y = sphereY;
      eq.raycast = m1.raycast = m2.raycast = () => {};
      group.add(eq, m1, m2);

      // 2D Complex Plane (Re × Im Grid) sitting directly underneath S²!
      const grid = new THREE.GridHelper(3.8, 10, 0x38bdf8, 0x1e3a5f);
      grid.position.y = planeY;
      grid.raycast = () => {};
      group.add(grid);

      // Unit circle |z| = 1 drawn on the 2D Complex Plane
      const planeUnit = new THREE.Line(
        track(createRingLine(R, 64, 'xz')),
        track(new THREE.LineBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.65 }))
      );
      planeUnit.position.y = planeY + 0.01;
      planeUnit.raycast = () => {};
      group.add(planeUnit);

      // North Pole (∞) & South Pole (0)
      const poleGeo = track(new THREE.OctahedronGeometry(0.1, 0));
      const north = new THREE.Mesh(poleGeo, track(new THREE.MeshBasicMaterial({ color: 0xfbbf24 })));
      north.position.set(0, sphereY + R, 0);
      const south = new THREE.Mesh(poleGeo, track(new THREE.MeshBasicMaterial({ color: 0xf8fafc })));
      south.position.set(0, sphereY - R, 0);
      group.add(north, south);

      // Roots of unity on S²
      const rootGeo = track(new THREE.SphereGeometry(0.1, 16, 12));
      const polyPts = [];
      (d.points || []).forEach((pt, idx) => {
        const pos = new THREE.Vector3(pt.sphere.x * R, sphereY + pt.sphere.y * R, pt.sphere.z * R);
        polyPts.push(pos);
        const col = new THREE.Color().setHSL(idx / Math.max(1, d.points.length), 0.85, 0.62);
        const mat = track(new THREE.MeshStandardMaterial({ color: col, emissive: col.clone(), emissiveIntensity: 0.65, roughness: 0.2 }));
        const mesh = new THREE.Mesh(rootGeo, mat);
        mesh.position.copy(pos);
        mesh.userData = { isStructureBody: true };
        group.add(mesh);
        if (interactive) hitTargets.push(mesh);
        stepNodes.push({ stepIndex: idx, channelIndex: idx, mesh, mat, baseScale: 1 });
      });
      if (polyPts.length >= 2) {
        polyPts.push(polyPts[0].clone());
        const poly = new THREE.Line(
          track(new THREE.BufferGeometry().setFromPoints(polyPts)),
          track(new THREE.LineBasicMaterial({ color: 0xff2a5f, transparent: true, opacity: 0.85 }))
        );
        poly.raycast = () => {};
        group.add(poly);
      }

      // Focused complex number z = a+bi plotted on BOTH the 2D Complex Plane AND Riemann Sphere S², linked by stereographic ray!
      if (d.focus && d.focusSphere) {
        const planePos = new THREE.Vector3(
          THREE.MathUtils.clamp(d.focus.re * R * 0.65, -1.85, 1.85),
          planeY + 0.04,
          THREE.MathUtils.clamp(d.focus.im * R * 0.65, -1.85, 1.85)
        );
        const spherePos = new THREE.Vector3(
          d.focusSphere.x * R,
          sphereY + d.focusSphere.y * R,
          d.focusSphere.z * R
        );
        const zMat = track(new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xf59e0b, emissiveIntensity: 1.35 }));
        const zPlaneDot = new THREE.Mesh(track(new THREE.OctahedronGeometry(0.12, 0)), zMat);
        zPlaneDot.position.copy(planePos);
        const zSphereDot = new THREE.Mesh(track(new THREE.OctahedronGeometry(0.12, 0)), zMat);
        zSphereDot.position.copy(spherePos);
        group.add(zPlaneDot, zSphereDot);

        const stereoRay = new THREE.Line(
          track(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, sphereY + R, 0), spherePos, planePos])),
          track(new THREE.LineBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.9 }))
        );
        stereoRay.raycast = () => {};
        group.add(stereoRay);
      }
    }

    // 6. RATIONALS (ℚ) — Stern–Brocot / Farey Mediant Tree + Connected Number Line!
    else {
      const farey = d.farey || [];
      const maxQ = Math.max(1, d.order || 5);
      const spanX = 4.2;
      const spanY = 2.1;

      const nodePositions = [];
      farey.forEach((f, idx) => {
        const x = (f.value - 0.5) * spanX;
        const y = 1.45 - ((f.q - 1) / Math.max(1, maxQ - 1)) * spanY;
        const z = Math.sin(f.value * Math.PI) * 0.42 * (1 - f.q / (maxQ + 2));
        const pos = new THREE.Vector3(x, y, z);
        nodePositions.push(pos);

        const r = Math.max(0.075, 0.32 / Math.pow(f.q, 0.85));
        const col = new THREE.Color().setHSL((0.54 + f.value * 0.34) % 1, 0.84, 0.6);
        const mat = track(
          new THREE.MeshPhysicalMaterial({
            color: col,
            emissive: col.clone(),
            emissiveIntensity: 0.45,
            roughness: 0.18,
            metalness: 0.12,
            clearcoat: 0.7,
            transparent: true,
            opacity: 0.82,
          })
        );
        const mesh = new THREE.Mesh(track(new THREE.SphereGeometry(r, 18, 14)), mat);
        mesh.position.copy(pos);
        mesh.userData = { isStructureBody: true, fraction: f.label };
        group.add(mesh);
        if (interactive) hitTargets.push(mesh);
        stepNodes.push({ stepIndex: idx, channelIndex: idx, mesh, mat, baseScale: 1 });
      });

      const archPts = [];
      for (let i = 0; i < nodePositions.length - 1; i += 1) {
        const a = nodePositions[i];
        const b = nodePositions[i + 1];
        const mid = a.clone().add(b).multiplyScalar(0.5);
        mid.y += 0.22;
        mid.z += 0.16;
        const pts = new THREE.QuadraticBezierCurve3(a, mid, b).getPoints(10);
        for (let k = 0; k < pts.length - 1; k += 1) archPts.push(pts[k], pts[k + 1]);
      }
      if (archPts.length >= 2) {
        const arches = new THREE.LineSegments(
          track(new THREE.BufferGeometry().setFromPoints(archPts)),
          track(new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.45 }))
        );
        arches.raycast = () => {};
        group.add(arches);
      }

      // Connected [0, 1] Number Line Ruler underneath the Farey tree!
      if (d.ruler) {
        const nl = buildNumberLineComponent({
          ruler: d.ruler,
          focus: d.focus,
          subsetFilter: 'rationals',
          yOffset: -1.45,
          width3D: spanX,
          track,
          hitTargets,
          interactive,
        });
        group.add(nl.container);
      }
    }

    const targetVec = new THREE.Vector3();
    return {
      group,
      hitTargets,
      updateVisuals({ elapsedTime = 0, activeRow = -1, activeVertices = [], pulseEnergy = 0 } = {}) {
        const activeVertSet = new Set(activeVertices || []);
        for (const item of stepNodes) {
          const isActive = item.stepIndex === activeRow || activeVertSet.has(item.channelIndex);
          const s = item.baseScale * (isActive ? 1.38 : 1.0 + Math.sin(elapsedTime * 1.8 + item.stepIndex) * 0.03);
          targetVec.set(s, s, s);
          item.mesh.scale.lerp(targetVec, 0.18);
          item.mat.emissiveIntensity = isActive ? 1.6 : 0.45 + pulseEnergy * 0.3;
        }
      },
      dispose() {
        for (const r of disposables) r.dispose();
      },
    };
  },
};
