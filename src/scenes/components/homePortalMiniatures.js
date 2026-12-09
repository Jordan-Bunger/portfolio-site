/**
 * Bespoke Procedural 3D Portal Miniatures for HomeCube & Droste Layers (P10.1)
 *
 * Replaces generic offscreen-textured cubes/polyhedra with instantly recognizable
 * 3D miniatures matching each destination scene:
 *  - About:      Mini 3D GeoJSON Globe (country arcs + journey pins + equatorial rim)
 *  - Contact:    Mini 3D Parabolic Satellite Dish (via contactBeaconBuilder.js)
 *  - Visitors:   Mini Live Constellation (glowing cluster nodes + animated pulse arcs)
 *  - Games:      Floating 3D D20 Polyhedral Die / Arcade Core (bevelled icosahedron + inner crystal + ring)
 *  - Structures: Mini 3D Structures Hub Graph (multi-ring 3D domain constellation + interop filaments)
 */

import * as THREE from 'three';
import { WORLD_GEOJSON, extractGeoJsonLineSegments } from '../../data/worldGeoJson.js';
import { ABOUT_JOURNEY_STOPS } from '../../data/aboutJourney.js';
import { latLonTo3D } from '../../math/structures/geographiesPlugin.js';

let cachedCountryPositions = null;
function getCachedCountryPositions(radius) {
  if (!cachedCountryPositions || cachedCountryPositions.radius !== radius) {
    cachedCountryPositions = {
      radius,
      positions: new Float32Array(
        extractGeoJsonLineSegments(WORLD_GEOJSON, { radius, layer: 'country' })
      ),
    };
  }
  return cachedCountryPositions.positions;
}

/**
 * 1. ABOUT PORTAL — Miniature 3D GeoJSON Globe with country contours & career pins.
 */
export function buildMiniGeoJsonGlobe({ scale = 1.0, detail = 'full' } = {}) {
  const isLow = detail === 'low';
  const group = new THREE.Group();
  group.scale.setScalar(scale);

  const radius = 0.56;

  // Translucent sapphire-indigo globe core
  const oceanGeo = new THREE.SphereGeometry(radius * 0.985, isLow ? 16 : 28, isLow ? 12 : 20);
  const oceanMat = new THREE.MeshPhysicalMaterial({
    color: 0x0b1530,
    emissive: 0x260920,
    emissiveIntensity: 0.42,
    roughness: 0.34,
    metalness: 0.16,
    transparent: true,
    opacity: 0.88,
  });
  const ocean = new THREE.Mesh(oceanGeo, oceanMat);
  ocean.raycast = () => {};
  group.add(ocean);

  // Subtle lat/lon graticule wireframe
  const gratPts = [];
  const latSteps = isLow ? 4 : 6;
  const lonSteps = isLow ? 6 : 10;
  for (let i = 1; i < latSteps; i += 1) {
    const lat = -90 + (i / latSteps) * 180;
    for (let j = 0; j < 24; j += 1) {
      const a0 = (j / 24) * 360 - 180;
      const a1 = ((j + 1) / 24) * 360 - 180;
      const p0 = latLonTo3D(lat, a0, { radius: radius * 1.002, projection: 'globe' });
      const p1 = latLonTo3D(lat, a1, { radius: radius * 1.002, projection: 'globe' });
      gratPts.push(new THREE.Vector3(p0[0], p0[1], p0[2]), new THREE.Vector3(p1[0], p1[1], p1[2]));
    }
  }
  for (let i = 0; i < lonSteps; i += 1) {
    const lon = (i / lonSteps) * 360 - 180;
    for (let j = 0; j < 18; j += 1) {
      const l0 = -90 + (j / 18) * 180;
      const l1 = -90 + ((j + 1) / 18) * 180;
      const p0 = latLonTo3D(l0, lon, { radius: radius * 1.002, projection: 'globe' });
      const p1 = latLonTo3D(l1, lon, { radius: radius * 1.002, projection: 'globe' });
      gratPts.push(new THREE.Vector3(p0[0], p0[1], p0[2]), new THREE.Vector3(p1[0], p1[1], p1[2]));
    }
  }
  const gratMat = new THREE.LineBasicMaterial({
    color: 0x3b4d78,
    transparent: true,
    opacity: 0.32,
  });
  const graticule = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(gratPts), gratMat);
  graticule.raycast = () => {};
  group.add(graticule);

  // Embedded GeoJSON world country contours mapped onto the miniature sphere
  const countryGeo = new THREE.BufferGeometry();
  countryGeo.setAttribute(
    'position',
    new THREE.BufferAttribute(getCachedCountryPositions(radius * 1.012), 3)
  );
  const countryBaseColor = new THREE.Color(0xec4899);
  const countryHoverColor = new THREE.Color(0xf9a8d4).multiplyScalar(1.35);
  const countryMat = new THREE.LineBasicMaterial({
    color: countryBaseColor.clone(),
    transparent: true,
    opacity: 0.86,
    toneMapped: false,
  });
  const countries = new THREE.LineSegments(countryGeo, countryMat);
  countries.raycast = () => {};
  group.add(countries);

  // Glowing journey pins + lofted geodesic arc connecting Jordan's career stops
  const pinGeo = new THREE.SphereGeometry(0.032, 10, 8);
  const pinMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, toneMapped: false });
  const arcPts = [];
  const stopVecs = [];
  const journeyGroup = new THREE.Group();
  for (const stop of ABOUT_JOURNEY_STOPS) {
    const lat = Number(stop.latDeg ?? stop.lat);
    const lon = Number(stop.lonDeg ?? stop.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    const p = latLonTo3D(lat, lon, { radius: radius * 1.03, projection: 'globe' });
    const v = new THREE.Vector3(p[0], p[1], p[2]);
    stopVecs.push(v);
    if (!isLow) {
      const pin = new THREE.Mesh(pinGeo, pinMat);
      pin.position.copy(v);
      pin.raycast = () => {};
      journeyGroup.add(pin);
    }
  }
  if (!isLow && stopVecs.length >= 2) {
    for (let i = 0; i < stopVecs.length - 1; i += 1) {
      const start = stopVecs[i];
      const end = stopVecs[i + 1];
      const mid = start.clone().add(end).multiplyScalar(0.5).normalize().multiplyScalar(radius * 1.2);
      const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
      const sampled = curve.getPoints(10);
      for (let k = 0; k < sampled.length - 1; k += 1) {
        arcPts.push(sampled[k], sampled[k + 1]);
      }
    }
    const arcMat = new THREE.LineBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.72,
      toneMapped: false,
    });
    const arcs = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(arcPts), arcMat);
    arcs.raycast = () => {};
    journeyGroup.add(arcs);
  }
  group.add(journeyGroup);

  // Tilted orbital ring framing the globe
  const ringBaseColor = new THREE.Color(0xec4899);
  const ringMat = new THREE.MeshBasicMaterial({
    color: ringBaseColor.clone(),
    transparent: true,
    opacity: 0.56,
    toneMapped: false,
  });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(radius * 1.24, 0.011, 8, isLow ? 32 : 56), ringMat);
  ring.rotation.set(Math.PI * 0.42, 0.28, 0);
  ring.raycast = () => {};
  group.add(ring);

  // Tilted axial lean like Earth (23.4°)
  group.rotation.z = 0.24;

  const animate = (t, hoverBlend = 0) => {
    ocean.rotation.y = t * 0.28;
    graticule.rotation.y = t * 0.28;
    countries.rotation.y = t * 0.28;
    journeyGroup.rotation.y = t * 0.28;
    ring.rotation.z = -t * 0.22;
    countryMat.color.copy(countryBaseColor).lerp(countryHoverColor, hoverBlend);
    ringMat.opacity = 0.52 + hoverBlend * 0.42;
    oceanMat.emissiveIntensity = 0.42 + hoverBlend * 0.45;
  };

  return { group, animate, countryMat, ringMat, oceanMat };
}

/**
 * 2. VISITORS PORTAL — Mini Live Constellation with glowing scene nodes & traveling pulse arcs.
 */
export function buildMiniLiveConstellation({ scale = 1.0, detail = 'full' } = {}) {
  const isLow = detail === 'low';
  const group = new THREE.Group();
  group.scale.setScalar(scale);

  const nodeCoords = [
    [0, 0.05, 0.08],
    [-0.44, 0.34, -0.14],
    [0.44, 0.32, -0.1],
    [-0.38, -0.34, 0.16],
    [0.4, -0.32, 0.14],
    [0.02, 0.46, 0.22],
    [0.0, -0.44, -0.18],
  ];
  const nodeColors = [0x38bdf8, 0xec4899, 0x34d399, 0x818cf8, 0x22d3ee, 0xe879f9, 0xfbbf24];
  const links = [
    [0, 1],
    [0, 2],
    [0, 3],
    [0, 4],
    [0, 5],
    [1, 5],
    [2, 4],
    [3, 6],
    [4, 6],
  ];

  const nodeVecs = nodeCoords.map((c) => new THREE.Vector3(c[0], c[1], c[2]));
  const nodeGeo = new THREE.OctahedronGeometry(0.082, 0);
  const nodeMeshes = [];

  for (let i = 0; i < nodeVecs.length; i += 1) {
    const mat = new THREE.MeshStandardMaterial({
      color: nodeColors[i],
      emissive: nodeColors[i],
      emissiveIntensity: i === 0 ? 1.1 : 0.72,
      roughness: 0.25,
      metalness: 0.25,
    });
    const m = new THREE.Mesh(nodeGeo, mat);
    m.position.copy(nodeVecs[i]);
    if (i === 0) m.scale.setScalar(1.32);
    m.raycast = () => {};
    group.add(m);
    nodeMeshes.push(m);
  }

  // Curved constellation filament arcs + animated telemetry packets
  const arcPts = [];
  const curves = [];
  for (const [aIdx, bIdx] of links) {
    const a = nodeVecs[aIdx];
    const b = nodeVecs[bIdx];
    const mid = a.clone().add(b).multiplyScalar(0.5);
    mid.y += 0.12;
    const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
    curves.push(curve);
    const pts = curve.getPoints(isLow ? 6 : 12);
    for (let k = 0; k < pts.length - 1; k += 1) {
      arcPts.push(pts[k], pts[k + 1]);
    }
  }
  const lineBase = new THREE.Color(0x22d3ee);
  const lineHover = new THREE.Color(0x99f6e4).multiplyScalar(1.3);
  const lineMat = new THREE.LineBasicMaterial({
    color: lineBase.clone(),
    transparent: true,
    opacity: 0.62,
    toneMapped: false,
  });
  const lines = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(arcPts), lineMat);
  lines.raycast = () => {};
  group.add(lines);

  const packets = [];
  const packetCount = isLow ? 2 : 5;
  const packetGeo = new THREE.SphereGeometry(0.036, 8, 8);
  for (let i = 0; i < packetCount; i += 1) {
    const isGold = i === 0;
    const mat = new THREE.MeshBasicMaterial({
      color: isGold ? 0xfbbf24 : 0x22d3ee,
      toneMapped: false,
    });
    const mesh = new THREE.Mesh(packetGeo, mat);
    mesh.raycast = () => {};
    group.add(mesh);
    packets.push({ mesh, curveIdx: i % curves.length, speed: 0.42 + (i % 3) * 0.14, offset: i * 0.23 });
  }

  // Subtle bounding halo ring
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0x22d3ee,
    transparent: true,
    opacity: 0.48,
    toneMapped: false,
  });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.64, 0.011, 8, isLow ? 28 : 52), ringMat);
  ring.rotation.set(Math.PI * 0.38, -0.22, 0);
  ring.raycast = () => {};
  group.add(ring);

  const animate = (t, hoverBlend = 0) => {
    group.rotation.y = t * 0.28;
    group.rotation.x = Math.sin(t * 0.4) * 0.14;
    ring.rotation.z = -t * 0.34;
    for (let i = 0; i < nodeMeshes.length; i += 1) {
      nodeMeshes[i].rotation.y = t * (0.6 + i * 0.1);
    }
    for (const pkt of packets) {
      const u = (t * pkt.speed + pkt.offset) % 1;
      curves[pkt.curveIdx].getPoint(u, pkt.mesh.position);
    }
    lineMat.color.copy(lineBase).lerp(lineHover, hoverBlend);
    lineMat.opacity = 0.56 + hoverBlend * 0.38;
    ringMat.opacity = 0.46 + hoverBlend * 0.44;
  };

  return { group, animate, lineMat, ringMat };
}

/**
 * 3. GAMES PORTAL — Floating 3D D20 Polyhedral Die / Arcade Core.
 */
export function buildD20ArcadeCore({ scale = 1.0, detail = 'full' } = {}) {
  const isLow = detail === 'low';
  const group = new THREE.Group();
  group.scale.setScalar(scale);

  // Outer faceted D20 (Icosahedron) crystal shell
  const d20Geo = new THREE.IcosahedronGeometry(0.56, 0);
  const d20Mat = new THREE.MeshPhysicalMaterial({
    color: 0x059669,
    emissive: 0x064e3b,
    emissiveIntensity: 0.55,
    metalness: 0.28,
    roughness: 0.18,
    clearcoat: 0.8,
    transparent: true,
    opacity: 0.78,
    flatShading: true,
  });
  const d20Mesh = new THREE.Mesh(d20Geo, d20Mat);
  d20Mesh.raycast = () => {};
  group.add(d20Mesh);

  // Crisp glowing D20 edges
  const edgeBase = new THREE.Color(0x34d399);
  const edgeHover = new THREE.Color(0xa7f3d0).multiplyScalar(1.45);
  const edgeMat = new THREE.LineBasicMaterial({
    color: edgeBase.clone(),
    transparent: true,
    opacity: 0.92,
    toneMapped: false,
  });
  const d20Edges = new THREE.LineSegments(new THREE.EdgesGeometry(d20Geo), edgeMat);
  d20Edges.scale.setScalar(1.012);
  d20Edges.raycast = () => {};
  d20Mesh.add(d20Edges);

  // Glowing inner arcade energy octahedron core
  const innerGeo = new THREE.OctahedronGeometry(0.24, 0);
  const innerMat = new THREE.MeshBasicMaterial({
    color: 0x6ee7b7,
    wireframe: false,
    toneMapped: false,
  });
  const innerCore = new THREE.Mesh(innerGeo, innerMat);
  innerCore.raycast = () => {};
  group.add(innerCore);

  // Twin counter-rotating arcade reticle rings
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0x34d399,
    transparent: true,
    opacity: 0.55,
    toneMapped: false,
  });
  const outerRing = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.011, 8, isLow ? 28 : 48), ringMat);
  outerRing.rotation.set(Math.PI * 0.45, 0.3, 0);
  outerRing.raycast = () => {};
  group.add(outerRing);

  const innerRing = new THREE.Mesh(new THREE.TorusGeometry(0.64, 0.008, 8, isLow ? 24 : 44), ringMat);
  innerRing.rotation.set(-Math.PI * 0.35, -0.4, 0.25);
  innerRing.raycast = () => {};
  group.add(innerRing);

  const animate = (t, hoverBlend = 0) => {
    d20Mesh.rotation.y = t * 0.36;
    d20Mesh.rotation.x = t * 0.22;
    innerCore.rotation.y = -t * 0.85;
    innerCore.rotation.z = t * 0.55;
    outerRing.rotation.z = t * 0.42;
    innerRing.rotation.z = -t * 0.52;
    edgeMat.color.copy(edgeBase).lerp(edgeHover, hoverBlend);
    d20Mat.emissiveIntensity = 0.55 + hoverBlend * 0.72;
    ringMat.opacity = 0.52 + hoverBlend * 0.42;
  };

  return { group, animate, d20Mat, edgeMat, ringMat };
}

/**
 * 4. STRUCTURES PORTAL — Miniature 3D Structures Hub Constellation Graph.
 *
 * Mirrors the 4-domain-ring 25-hub constellation inside `/structures` with a
 * glowing twin-sphere Venn core, orbiting geometric hub emblems, and interop filaments.
 */
export function buildMiniStructuresConstellation({ scale = 1.0, detail = 'full' } = {}) {
  const isLow = detail === 'low';
  const group = new THREE.Group();
  group.scale.setScalar(scale);

  // Compact twin-sphere Venn core
  const coreSphereGeo = new THREE.SphereGeometry(0.24, isLow ? 12 : 20, isLow ? 10 : 16);
  const leftMat = new THREE.MeshPhysicalMaterial({
    color: 0xff5a84,
    emissive: 0x3a0718,
    emissiveIntensity: 0.52,
    roughness: 0.22,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });
  const leftSphere = new THREE.Mesh(coreSphereGeo, leftMat);
  leftSphere.position.set(-0.13, 0, 0);
  leftSphere.raycast = () => {};
  group.add(leftSphere);

  const rightMat = new THREE.MeshPhysicalMaterial({
    color: 0x4cc9ff,
    emissive: 0x06253b,
    emissiveIntensity: 0.52,
    roughness: 0.22,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });
  const rightSphere = new THREE.Mesh(coreSphereGeo, rightMat);
  rightSphere.position.set(0.13, 0, 0);
  rightSphere.raycast = () => {};
  group.add(rightSphere);

  // Domain constellation rings + miniature structure nodes + interop filaments
  const constellationGroup = new THREE.Group();
  constellationGroup.rotation.set(Math.PI * 0.28, 0.22, 0);
  group.add(constellationGroup);

  const ringSpecs = [
    { r: 0.48, color: 0x38bdf8, opacity: 0.62, rot: [0, 0, 0] },
    { r: 0.66, color: 0xc084fc, opacity: 0.44, rot: [0.35, -0.32, 0.15] },
    { r: 0.82, color: 0xf59e0b, opacity: 0.34, rot: [-0.28, 0.42, -0.2] },
  ];
  const ringMats = [];
  for (const spec of ringSpecs) {
    const rMat = new THREE.MeshBasicMaterial({
      color: spec.color,
      transparent: true,
      opacity: spec.opacity,
      toneMapped: false,
    });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(spec.r, 0.009, 8, isLow ? 28 : 52), rMat);
    ring.rotation.set(...spec.rot);
    ring.raycast = () => {};
    constellationGroup.add(ring);
    ringMats.push({ mat: rMat, baseOpacity: spec.opacity });
  }

  const satGeos = [
    new THREE.BoxGeometry(0.088, 0.088, 0.088),
    new THREE.OctahedronGeometry(0.068, 0),
    new THREE.TetrahedronGeometry(0.072, 0),
    new THREE.DodecahedronGeometry(0.062, 0),
    new THREE.IcosahedronGeometry(0.064, 0),
    new THREE.ConeGeometry(0.056, 0.105, 5),
  ];
  const satColors = [0x34d399, 0xec4899, 0x38bdf8, 0xf59e0b, 0xc084fc, 0x22d3ee, 0xf43f5e, 0x10b981, 0x818cf8];
  const satCount = isLow ? 6 : 12;
  const nodePositions = [];

  for (let i = 0; i < satCount; i += 1) {
    const angle = (i / satCount) * Math.PI * 2;
    const tier = i % 3;
    const r = tier === 0 ? 0.48 : tier === 1 ? 0.66 : 0.82;
    const z = Math.sin(angle * 2 + tier) * 0.16;
    const pos = new THREE.Vector3(Math.cos(angle) * r, Math.sin(angle) * r, z);
    nodePositions.push(pos);

    const sMesh = new THREE.Mesh(
      satGeos[i % satGeos.length],
      new THREE.MeshBasicMaterial({
        color: satColors[i % satColors.length],
        toneMapped: false,
      })
    );
    sMesh.position.copy(pos);
    sMesh.raycast = () => {};
    constellationGroup.add(sMesh);
  }

  // Interop graph edges linking miniature structure nodes to the core & neighbors
  const edgePts = [];
  const origin = new THREE.Vector3(0, 0, 0);
  for (let i = 0; i < nodePositions.length; i += 1) {
    edgePts.push(origin, nodePositions[i]);
    edgePts.push(nodePositions[i], nodePositions[(i + 1) % nodePositions.length]);
    if (!isLow && i % 2 === 0) {
      edgePts.push(nodePositions[i], nodePositions[(i + 3) % nodePositions.length]);
    }
  }
  const edgeMat = new THREE.LineBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.36,
    toneMapped: false,
  });
  const edges = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(edgePts), edgeMat);
  edges.raycast = () => {};
  constellationGroup.add(edges);

  const animate = (t, hoverBlend = 0) => {
    constellationGroup.rotation.z = t * 0.28;
    constellationGroup.rotation.y = 0.22 + Math.sin(t * 0.45) * 0.18;
    leftMat.emissiveIntensity = 0.52 + hoverBlend * 0.72;
    rightMat.emissiveIntensity = 0.52 + hoverBlend * 0.72;
    edgeMat.opacity = 0.34 + hoverBlend * 0.44;
    for (const r of ringMats) {
      r.mat.opacity = r.baseOpacity + hoverBlend * 0.32;
    }
  };

  return { group, animate, edgeMat, leftMat, rightMat };
}
