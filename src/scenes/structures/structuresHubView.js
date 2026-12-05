/**
 * P8.5 3D Structures Hub & Multi-Structure Portal Constellation
 *
 * Replaces the single default Overlapping Pair hypergraph landing on `/structures`
 * with an interactive 3D constellation of live clickable portals linking directly
 * to all registered data-structure hubs (Hypergraphs, Numbers 0–ℂ, Sets & Posets,
 * Lists & Code, Time & Intervals, 3D Data Cubes, 3D ggplot, Trees, Graphs, 4D Polytopes, Geographies).
 */

import * as THREE from 'three';

function makeHubLabelSprite(text, { color = '#e2e8f0', border = '#38bdf8', scale = 0.22, track }) {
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
 * Builds a distinctive miniature 3D iconic sculpture for each data-structure portal!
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
    const sGeo = track(new THREE.SphereGeometry(0.18, 16, 14));
    const s1 = new THREE.Mesh(
      sGeo,
      track(new THREE.MeshStandardMaterial({ color: 0xff2a5f, emissive: 0xff2a5f, emissiveIntensity: 0.4, transparent: true, opacity: 0.72 }))
    );
    s1.position.x = -0.1;
    const s2 = new THREE.Mesh(
      sGeo,
      track(new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x38bdf8, emissiveIntensity: 0.4, transparent: true, opacity: 0.72 }))
    );
    s2.position.x = 0.1;
    g.add(s1, s2);
  } else if (structureId === 'numbers') {
    // Number line bar + Riemann sphere
    const bar = new THREE.Mesh(track(new THREE.BoxGeometry(0.52, 0.035, 0.035)), baseMat);
    const orb = new THREE.Mesh(track(new THREE.SphereGeometry(0.14, 16, 14)), baseMat);
    orb.position.y = 0.06;
    const ring = new THREE.Mesh(track(new THREE.TorusGeometry(0.22, 0.015, 8, 32)), baseMat);
    ring.rotation.x = Math.PI / 2.4;
    g.add(bar, orb, ring);
  } else if (structureId === 'orders-sets') {
    // 3D Hasse diamond cube
    const box = track(new THREE.BoxGeometry(0.32, 0.32, 0.32));
    const edges = new THREE.LineSegments(track(new THREE.EdgesGeometry(box)), wireMat);
    edges.rotation.set(0.6, 0.7, 0.4);
    const core = new THREE.Mesh(track(new THREE.OctahedronGeometry(0.14, 0)), baseMat);
    g.add(edges, core);
  } else if (structureId === 'sequences-text') {
    // Rising 3D stack / sequence bars
    for (let i = -1; i <= 1; i += 1) {
      const h = 0.16 + (i + 1) * 0.09;
      const b = new THREE.Mesh(track(new THREE.BoxGeometry(0.1, h, 0.08)), baseMat);
      b.position.set(i * 0.15, h * 0.5 - 0.16, 0);
      g.add(b);
    }
  } else if (structureId === 'temporal') {
    // Horological clock ring + hands
    const bezel = new THREE.Mesh(track(new THREE.TorusGeometry(0.24, 0.025, 10, 32)), baseMat);
    const h1 = new THREE.Mesh(track(new THREE.BoxGeometry(0.028, 0.16, 0.025)), baseMat);
    h1.position.set(0, 0.06, 0.02);
    const h2 = new THREE.Mesh(track(new THREE.BoxGeometry(0.12, 0.024, 0.025)), baseMat);
    h2.position.set(0.05, 0, 0.03);
    g.add(bezel, h1, h2);
  } else if (structureId === 'data-cubes') {
    // 2×2×2 mini 3D Data Cube voxels
    const vGeo = track(new THREE.BoxGeometry(0.12, 0.12, 0.12));
    for (const x of [-0.1, 0.1]) {
      for (const y of [-0.1, 0.1]) {
        for (const z of [-0.1, 0.1]) {
          const m = new THREE.Mesh(vGeo, baseMat);
          m.position.set(x, y, z);
          g.add(m);
        }
      }
    }
  } else if (structureId === 'grammar-of-graphics') {
    // Mini 3D coordinate axes + scatter dots
    const pts = [[-0.18, -0.16, 0.18], [0.22, -0.16, 0.18], [-0.18, -0.16, 0.18], [-0.18, 0.22, 0.18], [-0.18, -0.16, 0.18], [-0.18, -0.16, -0.2]];
    const axGeo = track(new THREE.BufferGeometry().setFromPoints(pts.map((p) => new THREE.Vector3(...p))));
    g.add(new THREE.LineSegments(axGeo, wireMat));
    const dotGeo = track(new THREE.SphereGeometry(0.045, 10, 8));
    for (const [px, py, pz] of [[-0.06, -0.04, 0.04], [0.06, 0.05, -0.02], [0.14, 0.14, -0.1], [-0.02, 0.12, 0.08]]) {
      const d = new THREE.Mesh(dotGeo, baseMat);
      d.position.set(px, py, pz);
      g.add(d);
    }
  } else if (structureId === 'trees-forests') {
    // Mini branching tree
    const trunk = new THREE.Mesh(track(new THREE.CylinderGeometry(0.025, 0.04, 0.22, 8)), baseMat);
    trunk.position.y = -0.1;
    const crown = new THREE.Mesh(track(new THREE.ConeGeometry(0.22, 0.34, 6)), baseMat);
    crown.position.y = 0.09;
    g.add(trunk, crown);
  } else if (structureId === 'graphs-networks') {
    // Octahedron wireframe graph + glowing vertices
    const oct = track(new THREE.OctahedronGeometry(0.26, 0));
    g.add(new THREE.LineSegments(track(new THREE.EdgesGeometry(oct)), wireMat));
    const vGeo = track(new THREE.SphereGeometry(0.052, 10, 8));
    for (const [vx, vy, vz] of [[0.26, 0, 0], [-0.26, 0, 0], [0, 0.26, 0], [0, -0.26, 0], [0, 0, 0.26], [0, 0, -0.26]]) {
      const v = new THREE.Mesh(vGeo, baseMat);
      v.position.set(vx, vy, vz);
      g.add(v);
    }
  } else if (structureId === 'polytopes-geometry') {
    // Nested 4D Tesseract wireframe (outer + inner cube)
    const outer = new THREE.LineSegments(track(new THREE.EdgesGeometry(track(new THREE.BoxGeometry(0.4, 0.4, 0.4)))), wireMat);
    const inner = new THREE.LineSegments(track(new THREE.EdgesGeometry(track(new THREE.BoxGeometry(0.2, 0.2, 0.2)))), wireMat);
    inner.rotation.set(0.4, 0.5, 0.2);
    g.add(outer, inner);
  } else if (structureId === 'geographies') {
    // Wireframe globe + meridian ring
    const sph = new THREE.Mesh(
      track(new THREE.SphereGeometry(0.23, 14, 12)),
      track(new THREE.MeshBasicMaterial({ color: accentColor, wireframe: true, transparent: true, opacity: 0.78 }))
    );
    const eq = new THREE.Mesh(track(new THREE.TorusGeometry(0.26, 0.012, 8, 32)), baseMat);
    eq.rotation.x = Math.PI / 2;
    g.add(sph, eq);
  } else {
    g.add(new THREE.Mesh(track(new THREE.IcosahedronGeometry(0.22, 0)), baseMat));
  }

  return g;
}

/**
 * Builds the complete interactive 3D Structures Hub Constellation.
 */
export function buildStructuresHubModel(plugins, { registry = null, scale = 1.0 } = {}) {
  const group = new THREE.Group();
  group.scale.setScalar(scale);
  const disposables = [];
  const portalHitTargets = [];
  const portalEntries = [];

  const track = (r) => {
    if (r && typeof r.dispose === 'function') disposables.push(r);
    return r;
  };

  // Central crystalline hub nexus
  const coreGroup = new THREE.Group();
  const coreMesh = new THREE.Mesh(
    track(new THREE.IcosahedronGeometry(0.42, 0)),
    track(
      new THREE.MeshPhysicalMaterial({
        color: 0x0e1d36,
        emissive: 0x38bdf8,
        emissiveIntensity: 0.36,
        roughness: 0.18,
        metalness: 0.3,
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

  const ringA = new THREE.Mesh(
    track(new THREE.TorusGeometry(1.42, 0.008, 8, 72)),
    track(new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.25 }))
  );
  ringA.rotation.x = Math.PI / 2.25;
  ringA.raycast = () => {};
  group.add(ringA);

  const ringB = new THREE.Mesh(
    track(new THREE.TorusGeometry(2.38, 0.008, 8, 96)),
    track(new THREE.MeshBasicMaterial({ color: 0xc084fc, transparent: true, opacity: 0.2 }))
  );
  ringB.rotation.x = Math.PI / 2.55;
  ringB.raycast = () => {};
  group.add(ringB);
  group.add(coreGroup);

  // Arrange live structure portals across 2 balanced concentric 3D constellation rings
  const innerCount = Math.min(5, plugins.length);
  const outerCount = Math.max(0, plugins.length - innerCount);
  const posById = new Map();

  plugins.forEach((plugin, idx) => {
    const isInner = idx < innerCount;
    const localIdx = isInner ? idx : idx - innerCount;
    const count = isInner ? innerCount : Math.max(1, outerCount);
    const radius = isInner ? 1.45 : 2.42;
    const angle = (localIdx / count) * Math.PI * 2 + (isInner ? -Math.PI / 2 : -Math.PI / 2 + Math.PI / count);
    const px = Math.cos(angle) * radius;
    const py = Math.sin(angle) * (isInner ? 0.92 : 1.56);
    const pz = Math.sin(angle * 2) * 0.34 + (isInner ? 0.32 : -0.22);

    posById.set(plugin.id, new THREE.Vector3(px, py, pz));

    const portalNode = new THREE.Group();
    portalNode.position.set(px, py, pz);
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
    const frameRing = new THREE.Mesh(track(new THREE.TorusGeometry(0.36, 0.016, 10, 40)), frameMat);
    frameRing.raycast = () => {};
    portalNode.add(frameRing);

    // Subtle dark portal backing disc
    const backDisc = new THREE.Mesh(
      track(new THREE.CircleGeometry(0.35, 32)),
      track(new THREE.MeshBasicMaterial({ color: 0x050b18, transparent: true, opacity: 0.52, side: THREE.DoubleSide, depthWrite: false }))
    );
    backDisc.position.z = -0.04;
    backDisc.raycast = () => {};
    portalNode.add(backDisc);

    // Miniature 3D icon emblem inside portal
    const emblem = buildPortalEmblem(plugin.id, accentColor, track);
    portalNode.add(emblem);

    // Floating crisp 3D portal name
    const labelSprite = makeHubLabelSprite(plugin.shortName || plugin.name, {
      color: '#e2e8f0',
      border: plugin.accent || '#38bdf8',
      scale: 0.175,
      track,
    });
    if (labelSprite) {
      labelSprite.position.set(0, -0.5, 0.06);
      portalNode.add(labelSprite);
    }

    // Invisible generous hit sphere for smooth hover + clicking
    const hitSphere = new THREE.Mesh(
      track(new THREE.SphereGeometry(0.46, 12, 12)),
      track(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }))
    );
    hitSphere.userData = { isHubPortal: true, structureId: plugin.id };
    portalNode.add(hitSphere);
    portalHitTargets.push(hitSphere);

    // Radial spoke from central nexus to portal
    const spoke = new THREE.Line(
      track(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(px, py, pz)])),
      track(new THREE.LineBasicMaterial({ color: accentColor, transparent: true, opacity: 0.22 }))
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
      hoverBlend: 0,
      phase: idx * 0.65,
    });
  });

  // Glowing cross-structure converter filaments between directly convertible hubs!
  if (registry) {
    const drawnPairs = new Set();
    for (const p of plugins) {
      const targets = registry.listConversionsFrom ? registry.listConversionsFrom(p.id) : [];
      for (const conv of targets) {
        if (conv.mode !== 'direct') continue;
        const pairKey = p.id < conv.to ? `${p.id}::${conv.to}` : `${conv.to}::${p.id}`;
        if (drawnPairs.has(pairKey)) continue;
        const a = posById.get(p.id);
        const b = posById.get(conv.to);
        if (!a || !b) continue;
        drawnPairs.add(pairKey);
        const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
        mid.z += 0.28;
        const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
        const arcLine = new THREE.Line(
          track(new THREE.BufferGeometry().setFromPoints(curve.getPoints(18))),
          track(new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.28 }))
        );
        arcLine.raycast = () => {};
        group.add(arcLine);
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
        ringA.rotation.z = elapsedTime * 0.08;
        ringB.rotation.z = -elapsedTime * 0.05;
      }
      for (const p of portalEntries) {
        const isHov = hoveredId === p.id;
        p.hoverBlend += ((isHov ? 1 : 0) - p.hoverBlend) * Math.min(1, dt * 10);
        const s = 1.0 + p.hoverBlend * 0.24;
        p.node.scale.setScalar(s);
        p.frameMat.opacity = 0.65 + p.hoverBlend * 0.35;
        if (!reducedMotion) {
          p.emblem.rotation.y = elapsedTime * (0.65 + p.hoverBlend * 1.4) + p.phase;
          p.emblem.rotation.x = Math.sin(elapsedTime * 0.5 + p.phase) * 0.22;
          p.node.position.y = p.basePos.y + Math.sin(elapsedTime * 1.1 + p.phase) * 0.045;
        }
      }
    },
    dispose() {
      for (const r of disposables) r.dispose();
    },
  };
}
