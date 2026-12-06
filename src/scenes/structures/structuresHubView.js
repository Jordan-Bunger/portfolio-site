/**
 * P8.5 + P8.6 Wave 2 3D Structures Hub & Multi-Structure Portal Constellation
 *
 * Interactive 3D constellation of 25 live clickable portals organized across 4 balanced
 * mathematical & CS domain rings with bespoke miniature 3D emblems, sub-bloom floating labels,
 * and color-coded typed relation filaments (`functor`, `duality`, `projection`, `embedding`)
 * that illuminate dynamically on portal hover.
 */

import * as THREE from 'three';
import {
  RELATION_KINDS,
  STRUCTURE_RELATIONS,
} from '../../math/structureOperations.js';

const DOMAIN_RING_ASSIGNMENT = Object.freeze({
  // Ring 0 — Core Discrete & Relational (5)
  hypergraph: 0,
  'orders-sets': 0,
  'trees-forests': 0,
  'graphs-networks': 0,
  'sequences-text': 0,
  // Ring 1 — Numbers, Time, Data Cubes, Plots & Spatial CS (6)
  numbers: 1,
  temporal: 1,
  'data-cubes': 1,
  'grammar-of-graphics': 1,
  'spatial-probabilistic': 1,
  'polytopes-geometry': 1,
  // Ring 2 — Algebra, Categories, Geometry, Topology, Combinatorics & Logic (7)
  'algebra-groups': 2,
  'rings-categories': 2,
  'topology-manifolds': 2,
  'hyperbolic-geometry': 2,
  'combinatorics-matroids': 2,
  'logic-lattices': 2,
  'crypto-lattices': 2,
  // Ring 3 — Analysis, Automata, Turing/Neural, Stochastic, Emergence & Geo (7)
  'analysis-fields': 3,
  'automata-compute': 3,
  'turing-neural': 3,
  'stochastic-info': 3,
  'cellular-fractals': 3,
  'games-optimization': 3,
  geographies: 3,
});

function makeHubLabelSprite(text, { color = '#dce6f2', border = '#38bdf8', scale = 0.2, track }) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 300;
  canvas.height = 76;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 300, 76);
    ctx.font = '800 32px ui-monospace, SFMono-Regular, Menlo, Consolas, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 8;
    ctx.strokeStyle = 'rgba(4, 8, 18, 0.94)';
    ctx.strokeText(String(text).slice(0, 18), 150, 34, 280);
    ctx.fillStyle = color;
    ctx.fillText(String(text).slice(0, 18), 150, 34, 280);

    // Subtle colored underline accent
    ctx.fillStyle = border;
    ctx.fillRect(72, 60, 156, 4);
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
  const sp = new THREE.Sprite(mat);
  sp.scale.set(scale * 3.8, scale, 1);
  sp.raycast = () => {};
  return sp;
}

/**
 * Builds a distinctive miniature 3D iconic sculpture for each data-structure portal.
 */
function buildPortalEmblem(structureId, accentColor, track) {
  const g = new THREE.Group();
  const baseMat = track(
    new THREE.MeshStandardMaterial({
      color: accentColor,
      emissive: accentColor,
      emissiveIntensity: 0.42,
      roughness: 0.25,
      metalness: 0.25,
    })
  );
  const wireMat = track(
    new THREE.LineBasicMaterial({
      color: accentColor,
      transparent: true,
      opacity: 0.9,
    })
  );

  if (structureId === 'hypergraph') {
    const sGeo = track(new THREE.SphereGeometry(0.17, 16, 14));
    const s1 = new THREE.Mesh(
      sGeo,
      track(new THREE.MeshStandardMaterial({ color: 0xff2a5f, emissive: 0xff2a5f, emissiveIntensity: 0.4, transparent: true, opacity: 0.72 }))
    );
    s1.position.x = -0.095;
    const s2 = new THREE.Mesh(
      sGeo,
      track(new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x38bdf8, emissiveIntensity: 0.4, transparent: true, opacity: 0.72 }))
    );
    s2.position.x = 0.095;
    g.add(s1, s2);
  } else if (structureId === 'numbers') {
    const bar = new THREE.Mesh(track(new THREE.BoxGeometry(0.48, 0.032, 0.032)), baseMat);
    const orb = new THREE.Mesh(track(new THREE.SphereGeometry(0.13, 16, 14)), baseMat);
    orb.position.y = 0.05;
    const ring = new THREE.Mesh(track(new THREE.TorusGeometry(0.2, 0.014, 8, 32)), baseMat);
    ring.rotation.x = Math.PI / 2.4;
    g.add(bar, orb, ring);
  } else if (structureId === 'orders-sets') {
    const box = track(new THREE.BoxGeometry(0.3, 0.3, 0.3));
    const edges = new THREE.LineSegments(track(new THREE.EdgesGeometry(box)), wireMat);
    edges.rotation.set(0.6, 0.7, 0.4);
    const core = new THREE.Mesh(track(new THREE.OctahedronGeometry(0.13, 0)), baseMat);
    g.add(edges, core);
  } else if (structureId === 'sequences-text') {
    for (let i = -1; i <= 1; i += 1) {
      const h = 0.15 + (i + 1) * 0.085;
      const b = new THREE.Mesh(track(new THREE.BoxGeometry(0.095, h, 0.075)), baseMat);
      b.position.set(i * 0.14, h * 0.5 - 0.15, 0);
      g.add(b);
    }
  } else if (structureId === 'temporal') {
    const bezel = new THREE.Mesh(track(new THREE.TorusGeometry(0.22, 0.024, 10, 32)), baseMat);
    const h1 = new THREE.Mesh(track(new THREE.BoxGeometry(0.026, 0.15, 0.024)), baseMat);
    h1.position.set(0, 0.055, 0.02);
    const h2 = new THREE.Mesh(track(new THREE.BoxGeometry(0.11, 0.022, 0.024)), baseMat);
    h2.position.set(0.045, 0, 0.03);
    g.add(bezel, h1, h2);
  } else if (structureId === 'data-cubes') {
    const vGeo = track(new THREE.BoxGeometry(0.11, 0.11, 0.11));
    for (const x of [-0.095, 0.095]) {
      for (const y of [-0.095, 0.095]) {
        for (const z of [-0.095, 0.095]) {
          const m = new THREE.Mesh(vGeo, baseMat);
          m.position.set(x, y, z);
          g.add(m);
        }
      }
    }
  } else if (structureId === 'grammar-of-graphics') {
    const pts = [[-0.17, -0.15, 0.17], [0.2, -0.15, 0.17], [-0.17, -0.15, 0.17], [-0.17, 0.2, 0.17], [-0.17, -0.15, 0.17], [-0.17, -0.15, -0.19]];
    const axGeo = track(new THREE.BufferGeometry().setFromPoints(pts.map((p) => new THREE.Vector3(...p))));
    g.add(new THREE.LineSegments(axGeo, wireMat));
    const dotGeo = track(new THREE.SphereGeometry(0.042, 10, 8));
    for (const [px, py, pz] of [[-0.06, -0.04, 0.04], [0.06, 0.05, -0.02], [0.13, 0.13, -0.09], [-0.02, 0.11, 0.08]]) {
      const d = new THREE.Mesh(dotGeo, baseMat);
      d.position.set(px, py, pz);
      g.add(d);
    }
  } else if (structureId === 'trees-forests') {
    const trunk = new THREE.Mesh(track(new THREE.CylinderGeometry(0.024, 0.038, 0.2, 8)), baseMat);
    trunk.position.y = -0.09;
    const crown = new THREE.Mesh(track(new THREE.ConeGeometry(0.2, 0.32, 6)), baseMat);
    crown.position.y = 0.085;
    g.add(trunk, crown);
  } else if (structureId === 'graphs-networks') {
    const oct = track(new THREE.OctahedronGeometry(0.24, 0));
    g.add(new THREE.LineSegments(track(new THREE.EdgesGeometry(oct)), wireMat));
    const vGeo = track(new THREE.SphereGeometry(0.048, 10, 8));
    for (const [vx, vy, vz] of [[0.24, 0, 0], [-0.24, 0, 0], [0, 0.24, 0], [0, -0.24, 0], [0, 0, 0.24], [0, 0, -0.24]]) {
      const v = new THREE.Mesh(vGeo, baseMat);
      v.position.set(vx, vy, vz);
      g.add(v);
    }
  } else if (structureId === 'polytopes-geometry') {
    const outer = new THREE.LineSegments(track(new THREE.EdgesGeometry(track(new THREE.BoxGeometry(0.36, 0.36, 0.36)))), wireMat);
    const inner = new THREE.LineSegments(track(new THREE.EdgesGeometry(track(new THREE.BoxGeometry(0.18, 0.18, 0.18)))), wireMat);
    inner.rotation.set(0.4, 0.5, 0.2);
    g.add(outer, inner);
  } else if (structureId === 'geographies') {
    const sph = new THREE.Mesh(
      track(new THREE.SphereGeometry(0.21, 14, 12)),
      track(new THREE.MeshBasicMaterial({ color: accentColor, wireframe: true, transparent: true, opacity: 0.78 }))
    );
    const eq = new THREE.Mesh(track(new THREE.TorusGeometry(0.24, 0.012, 8, 32)), baseMat);
    eq.rotation.x = Math.PI / 2;
    g.add(sph, eq);
  } else if (structureId === 'algebra-groups') {
    // Cayley symmetry frame + dual orthogonal generator cycles
    const cage = new THREE.LineSegments(track(new THREE.EdgesGeometry(track(new THREE.TetrahedronGeometry(0.27, 0)))), wireMat);
    const genA = new THREE.Mesh(track(new THREE.TorusGeometry(0.21, 0.016, 8, 28)), baseMat);
    const genB = new THREE.Mesh(
      track(new THREE.TorusGeometry(0.21, 0.014, 8, 28)),
      track(new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x38bdf8, emissiveIntensity: 0.45 }))
    );
    genB.rotation.y = Math.PI / 2;
    g.add(cage, genA, genB);
  } else if (structureId === 'topology-manifolds') {
    // Glowing Trefoil (2,3) Torus Knot sculpture
    const knot = new THREE.Mesh(track(new THREE.TorusKnotGeometry(0.155, 0.038, 48, 8, 2, 3)), baseMat);
    g.add(knot);
  } else if (structureId === 'analysis-fields') {
    // Harmonic wave orbital rings + complex phase core
    const core = new THREE.Mesh(track(new THREE.SphereGeometry(0.11, 14, 12)), baseMat);
    const w1 = new THREE.Mesh(track(new THREE.TorusGeometry(0.23, 0.015, 8, 32)), baseMat);
    w1.rotation.set(0.65, 0.4, 0);
    const w2 = new THREE.Mesh(
      track(new THREE.TorusGeometry(0.23, 0.015, 8, 32)),
      track(new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 0.4 }))
    );
    w2.rotation.set(-0.65, 0.4, 0.6);
    g.add(core, w1, w2);
  } else if (structureId === 'automata-compute') {
    // Miniature Bloch sphere + golden statevector + meridian ring
    const bloch = new THREE.Mesh(
      track(new THREE.SphereGeometry(0.2, 12, 10)),
      track(new THREE.MeshBasicMaterial({ color: accentColor, wireframe: true, transparent: true, opacity: 0.55 }))
    );
    const eq = new THREE.Mesh(track(new THREE.TorusGeometry(0.21, 0.012, 8, 28)), baseMat);
    eq.rotation.x = Math.PI / 2;
    const arrow = new THREE.Mesh(
      track(new THREE.ConeGeometry(0.055, 0.22, 8)),
      track(new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xf59e0b, emissiveIntensity: 0.7 }))
    );
    arrow.position.set(0.05, 0.07, 0);
    arrow.rotation.z = -0.55;
    g.add(bloch, eq, arrow);
  } else if (structureId === 'rings-categories') {
    // Commutative square frame + luminous Frobenius ring halo
    const sq = new THREE.LineSegments(track(new THREE.EdgesGeometry(track(new THREE.BoxGeometry(0.28, 0.28, 0.1)))), wireMat);
    const halo = new THREE.Mesh(track(new THREE.TorusGeometry(0.22, 0.018, 8, 28)), baseMat);
    halo.rotation.x = Math.PI / 3;
    const node = new THREE.Mesh(track(new THREE.OctahedronGeometry(0.09, 0)), baseMat);
    g.add(sq, halo, node);
  } else if (structureId === 'hyperbolic-geometry') {
    // Poincaré disk rim + orthogonal geodesic arcs
    const rim = new THREE.Mesh(track(new THREE.TorusGeometry(0.22, 0.016, 8, 32)), baseMat);
    const arc1 = new THREE.Mesh(track(new THREE.TorusGeometry(0.16, 0.012, 8, 24, Math.PI)), baseMat);
    arc1.position.set(0, -0.14, 0.02);
    const arc2 = new THREE.Mesh(track(new THREE.TorusGeometry(0.16, 0.012, 8, 24, Math.PI)), baseMat);
    arc2.position.set(0, 0.14, -0.02);
    arc2.rotation.z = Math.PI;
    g.add(rim, arc1, arc2);
  } else if (structureId === 'combinatorics-matroids') {
    // Stacked 3D Young diagram staircase cubes
    const cGeo = track(new THREE.BoxGeometry(0.11, 0.11, 0.11));
    for (const [cx, cy, cz] of [[-0.1, -0.09, 0], [0.02, -0.09, 0], [0.14, -0.09, 0], [-0.1, 0.03, 0], [0.02, 0.03, 0], [-0.1, 0.15, 0]]) {
      const m = new THREE.Mesh(cGeo, baseMat);
      m.position.set(cx, cy, cz);
      g.add(m);
    }
  } else if (structureId === 'turing-neural') {
    // Tape ring + 3-layer synaptic diamond nodes
    const tape = new THREE.Mesh(track(new THREE.TorusGeometry(0.22, 0.016, 8, 28)), baseMat);
    tape.rotation.x = Math.PI / 2.2;
    const nGeo = track(new THREE.SphereGeometry(0.055, 10, 8));
    for (const [nx, ny, nz] of [[-0.14, 0.06, 0], [0, 0.14, 0], [0.14, 0.06, 0], [0, -0.08, 0]]) {
      const n = new THREE.Mesh(nGeo, baseMat);
      n.position.set(nx, ny, nz);
      g.add(n);
    }
    g.add(tape);
  } else if (structureId === 'stochastic-info') {
    // Probability simplex Δ² triangle + golden stationary beacon
    const triPts = [[0, 0.22, 0], [-0.21, -0.14, 0.06], [0.21, -0.14, -0.06], [0, 0.22, 0]].map((p) => new THREE.Vector3(...p));
    g.add(new THREE.Line(track(new THREE.BufferGeometry().setFromPoints(triPts)), wireMat));
    const piDot = new THREE.Mesh(
      track(new THREE.SphereGeometry(0.08, 12, 10)),
      track(new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xf59e0b, emissiveIntensity: 0.65 }))
    );
    g.add(piDot);
  } else if (structureId === 'cellular-fractals') {
    // Miniature Sierpiński / Menger corner crystal
    const fGeo = track(new THREE.TetrahedronGeometry(0.11, 0));
    for (const [fx, fy, fz] of [[0, 0.14, 0], [-0.12, -0.08, 0.08], [0.12, -0.08, 0.08], [0, -0.08, -0.12]]) {
      const t = new THREE.Mesh(fGeo, baseMat);
      t.position.set(fx, fy, fz);
      g.add(t);
    }
  } else if (structureId === 'logic-lattices') {
    // Diamond M3 / Boolean lattice frame
    const diam = track(new THREE.OctahedronGeometry(0.22, 0));
    g.add(new THREE.LineSegments(track(new THREE.EdgesGeometry(diam)), wireMat));
    const core = new THREE.Mesh(track(new THREE.SphereGeometry(0.065, 10, 8)), baseMat);
    g.add(core);
  } else if (structureId === 'games-optimization') {
    // LP Polytope + golden optimal hyperplane ring
    const poly = track(new THREE.DodecahedronGeometry(0.18, 0));
    g.add(new THREE.LineSegments(track(new THREE.EdgesGeometry(poly)), wireMat));
    const plane = new THREE.Mesh(track(new THREE.TorusGeometry(0.23, 0.015, 8, 28)), baseMat);
    plane.rotation.set(0.9, 0.4, 0);
    g.add(plane);
  } else if (structureId === 'crypto-lattices') {
    // Elliptic ribbon + 5-fold Penrose star crystal
    const star = new THREE.Mesh(track(new THREE.TorusKnotGeometry(0.14, 0.028, 36, 6, 2, 5)), baseMat);
    g.add(star);
  } else if (structureId === 'spatial-probabilistic') {
    // Nested Octree bounding cube + glowing range-query core
    const outer = new THREE.LineSegments(track(new THREE.EdgesGeometry(track(new THREE.BoxGeometry(0.34, 0.34, 0.34)))), wireMat);
    const inner = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.15, 0.15, 0.15)),
      track(new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x10b981, emissiveIntensity: 0.55, transparent: true, opacity: 0.72 }))
    );
    inner.position.set(0.05, 0.05, 0.05);
    g.add(outer, inner);
  } else {
    g.add(new THREE.Mesh(track(new THREE.IcosahedronGeometry(0.2, 0)), baseMat));
  }

  return g;
}

/**
 * Builds the complete interactive 25-hub 3D Structures Hub Constellation across 4 domain rings.
 */
export function buildStructuresHubModel(plugins, { registry = null, scale = 1.0 } = {}) {
  const group = new THREE.Group();
  group.scale.setScalar(scale * 0.76);
  const disposables = [];
  const portalHitTargets = [];
  const portalEntries = [];
  const relationFilaments = [];

  const track = (r) => {
    if (r && typeof r.dispose === 'function') disposables.push(r);
    return r;
  };

  // Central crystalline hub nexus
  const coreGroup = new THREE.Group();
  const coreMesh = new THREE.Mesh(
    track(new THREE.IcosahedronGeometry(0.36, 0)),
    track(
      new THREE.MeshStandardMaterial({
        color: 0x0e1d36,
        emissive: 0x38bdf8,
        emissiveIntensity: 0.38,
        roughness: 0.24,
        metalness: 0.28,
        transparent: true,
        opacity: 0.72,
      })
    )
  );
  const coreWire = new THREE.LineSegments(
    track(new THREE.EdgesGeometry(coreMesh.geometry)),
    track(new THREE.LineBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.78 }))
  );
  coreWire.scale.setScalar(1.04);
  coreMesh.raycast = () => {};
  coreWire.raycast = () => {};
  coreGroup.add(coreMesh, coreWire);
  group.add(coreGroup);

  // 4 Domain Ring Guides (Discrete / Data & Numbers / Algebra, Geom & Combinatorics / Analysis, Compute & Emergence)
  const ringSpecs = [
    { rx: 1.18, ry: 0.84, zBias: 0.56, tiltX: Math.PI / 2.2, color: 0x38bdf8, opacity: 0.24, speed: 0.08 },
    { rx: 1.94, ry: 1.36, zBias: 0.18, tiltX: Math.PI / 2.4, color: 0x34d399, opacity: 0.2, speed: -0.055 },
    { rx: 2.74, ry: 1.9, zBias: -0.18, tiltX: Math.PI / 2.55, color: 0xf59e0b, opacity: 0.2, speed: 0.042 },
    { rx: 3.54, ry: 2.44, zBias: -0.54, tiltX: Math.PI / 2.7, color: 0xc084fc, opacity: 0.18, speed: -0.032 },
  ];
  const guideRings = ringSpecs.map((rs) => {
    const m = new THREE.Mesh(
      track(new THREE.TorusGeometry(rs.rx, 0.008, 8, 72)),
      track(new THREE.MeshBasicMaterial({ color: rs.color, transparent: true, opacity: rs.opacity }))
    );
    m.rotation.x = rs.tiltX;
    m.position.z = rs.zBias * 0.4;
    m.raycast = () => {};
    group.add(m);
    return { mesh: m, speed: rs.speed };
  });

  // Partition plugins cleanly into the 4 domain rings
  const ringBuckets = [[], [], [], []];
  for (const plugin of plugins) {
    const rIdx = DOMAIN_RING_ASSIGNMENT[plugin.id] ?? 3;
    ringBuckets[rIdx].push(plugin);
  }

  const posById = new Map();
  let globalIdx = 0;

  ringBuckets.forEach((bucket, rIdx) => {
    const spec = ringSpecs[rIdx];
    const count = Math.max(1, bucket.length);
    const angleOffset =
      rIdx === 0
        ? -Math.PI / 2
        : rIdx === 1
          ? -Math.PI / 2 + Math.PI / count
          : rIdx === 2
            ? -Math.PI / 2 + Math.PI / (count * 1.6)
            : -Math.PI / 2 + Math.PI / (count * 0.9);
    const ringNodeScale = rIdx <= 1 ? 0.94 : 0.86;

    bucket.forEach((plugin, localIdx) => {
      const angle = (localIdx / count) * Math.PI * 2 + angleOffset;
      const px = Math.cos(angle) * spec.rx;
      const py = Math.sin(angle) * spec.ry;
      const pz = Math.sin(angle * 2 + rIdx) * 0.26 + spec.zBias;

      posById.set(plugin.id, new THREE.Vector3(px, py, pz));

      const portalNode = new THREE.Group();
      portalNode.position.set(px, py, pz);
      portalNode.scale.setScalar(ringNodeScale);
      group.add(portalNode);

      const accentColor = new THREE.Color(plugin.accent || '#38bdf8');

      // Outer luminous portal ring frame
      const frameMat = track(
        new THREE.MeshBasicMaterial({
          color: accentColor,
          transparent: true,
          opacity: 0.72,
        })
      );
      const frameRing = new THREE.Mesh(track(new THREE.TorusGeometry(0.32, 0.015, 10, 36)), frameMat);
      frameRing.raycast = () => {};
      portalNode.add(frameRing);

      // Subtle dark portal backing disc
      const backDisc = new THREE.Mesh(
        track(new THREE.CircleGeometry(0.31, 28)),
        track(new THREE.MeshBasicMaterial({ color: 0x050b18, transparent: true, opacity: 0.54, side: THREE.DoubleSide, depthWrite: false }))
      );
      backDisc.position.z = -0.04;
      backDisc.raycast = () => {};
      portalNode.add(backDisc);

      // Miniature 3D icon emblem inside portal
      const emblem = buildPortalEmblem(plugin.id, accentColor, track);
      emblem.scale.setScalar(0.92);
      portalNode.add(emblem);

      // Floating crisp sub-bloom 3D portal name
      const labelSprite = makeHubLabelSprite(plugin.shortName || plugin.name, {
        color: '#dce6f2',
        border: plugin.accent || '#38bdf8',
        scale: 0.155,
        track,
      });
      if (labelSprite) {
        labelSprite.position.set(0, -0.44, 0.06);
        portalNode.add(labelSprite);
      }

      // Invisible generous hit sphere for smooth hover + clicking
      const hitSphere = new THREE.Mesh(
        track(new THREE.SphereGeometry(0.42, 12, 12)),
        track(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }))
      );
      hitSphere.userData = { isHubPortal: true, structureId: plugin.id };
      portalNode.add(hitSphere);
      portalHitTargets.push(hitSphere);

      // Radial spoke from central nexus to inner-ring hubs (subtle)
      const spoke = new THREE.Line(
        track(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(px, py, pz)])),
        track(new THREE.LineBasicMaterial({ color: accentColor, transparent: true, opacity: rIdx === 0 ? 0.18 : 0.09 }))
      );
      spoke.raycast = () => {};
      group.add(spoke);

      portalEntries.push({
        id: plugin.id,
        node: portalNode,
        emblem,
        frameRing,
        frameMat,
        basePos: new THREE.Vector3(px, py, pz),
        baseScale: ringNodeScale,
        hoverBlend: 0,
        phase: globalIdx * 0.55,
      });
      globalIdx += 1;
    });
  });

  // Color-coded Typed Relation Filaments across all 15 hubs (from STRUCTURE_RELATIONS + direct converters)
  const drawnPairs = new Set();
  for (const rel of STRUCTURE_RELATIONS) {
    const a = posById.get(rel.from);
    const b = posById.get(rel.to);
    if (!a || !b) continue;
    const pairKey = rel.from < rel.to ? `${rel.from}::${rel.to}` : `${rel.to}::${rel.from}`;
    if (drawnPairs.has(pairKey)) continue;
    drawnPairs.add(pairKey);

    const kindMeta = RELATION_KINDS[rel.kind] || RELATION_KINDS.functor;
    const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
    mid.z += 0.34;
    const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
    const lineMat = track(
      new THREE.LineBasicMaterial({
        color: kindMeta.hex,
        transparent: true,
        opacity: 0.24,
      })
    );
    const arcLine = new THREE.Line(track(new THREE.BufferGeometry().setFromPoints(curve.getPoints(18))), lineMat);
    arcLine.raycast = () => {};
    group.add(arcLine);
    relationFilaments.push({ from: rel.from, to: rel.to, mat: lineMat, baseOpacity: 0.24 });
  }

  // Also draw any extra direct converter edges registered dynamically on `registry`
  if (registry?.listConversionTargets) {
    for (const p of plugins) {
      const targets = registry.listConversionTargets(p.id);
      for (const conv of targets) {
        if (conv.mode !== 'direct') continue;
        const pairKey = p.id < conv.targetId ? `${p.id}::${conv.targetId}` : `${conv.targetId}::${p.id}`;
        if (drawnPairs.has(pairKey)) continue;
        const a = posById.get(p.id);
        const b = posById.get(conv.targetId);
        if (!a || !b) continue;
        drawnPairs.add(pairKey);
        const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
        mid.z += 0.28;
        const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
        const lineMat = track(new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.22 }));
        const arcLine = new THREE.Line(track(new THREE.BufferGeometry().setFromPoints(curve.getPoints(16))), lineMat);
        arcLine.raycast = () => {};
        group.add(arcLine);
        relationFilaments.push({ from: p.id, to: conv.targetId, mat: lineMat, baseOpacity: 0.22 });
      }
    }
  }

  return {
    group,
    portalHitTargets,
    updateVisuals({ elapsedTime = 0, dt = 0.016, hoveredId = null, reducedMotion = false } = {}) {
      if (!reducedMotion) {
        coreGroup.rotation.y = elapsedTime * 0.35;
        coreGroup.rotation.x = Math.sin(elapsedTime * 0.4) * 0.2;
        for (const gr of guideRings) {
          gr.mesh.rotation.z = elapsedTime * gr.speed;
        }
      }
      for (const p of portalEntries) {
        const isHov = hoveredId === p.id;
        p.hoverBlend += ((isHov ? 1 : 0) - p.hoverBlend) * Math.min(1, dt * 10);
        const s = (p.baseScale || 1) * (1.0 + p.hoverBlend * 0.28);
        p.node.scale.setScalar(s);
        p.frameMat.opacity = 0.65 + p.hoverBlend * 0.35;
        if (!reducedMotion) {
          p.emblem.rotation.y = elapsedTime * (0.65 + p.hoverBlend * 1.4) + p.phase;
          p.emblem.rotation.x = Math.sin(elapsedTime * 0.5 + p.phase) * 0.22;
          p.node.position.y = p.basePos.y + Math.sin(elapsedTime * 1.1 + p.phase) * 0.04;
        }
      }
      // Brighten typed relation filaments attached to the hovered portal!
      for (const f of relationFilaments) {
        const linked = hoveredId && (f.from === hoveredId || f.to === hoveredId);
        const targetOp = linked ? 0.92 : hoveredId ? 0.1 : f.baseOpacity;
        f.mat.opacity += (targetOp - f.mat.opacity) * Math.min(1, dt * 10);
      }
    },
    dispose() {
      for (const r of disposables) r.dispose();
    },
  };
}
