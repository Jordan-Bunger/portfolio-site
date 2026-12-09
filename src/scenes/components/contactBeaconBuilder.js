/**
 * Shared Articulated 3D Parabolic Satellite Dish / Orbital Signal Beacon Builder
 *
 * Powers both:
 *  - ContactScene (P10.2 hero centerpiece with gimbal tracking, RF transmission
 *    beam & expanding radio shockwaves)
 *  - HomeCube's Contact portal & Droste layers (P10.1 bespoke miniature)
 */

import * as THREE from 'three';

function createParabolicDishGeometry(radius = 1.0, depth = 0.36, radialSegs = 28, ringSegs = 12) {
  const points = [];
  for (let i = 0; i <= ringSegs; i += 1) {
    const t = i / ringSegs;
    const r = Math.max(0.02, t * radius);
    const y = depth * t * t;
    points.push(new THREE.Vector2(r, y));
  }
  const geo = new THREE.LatheGeometry(points, radialSegs);
  // Orient dish opening along +Z so local +Z is the transmission / feed-horn axis
  geo.rotateX(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function createDishRibsGeometry(radius = 1.0, depth = 0.36, ribCount = 8, segs = 10) {
  const pts = [];
  for (let r = 0; r < ribCount; r += 1) {
    const angle = (r / ribCount) * Math.PI * 2;
    const ca = Math.cos(angle);
    const sa = Math.sin(angle);
    for (let i = 0; i < segs; i += 1) {
      const t0 = i / segs;
      const t1 = (i + 1) / segs;
      const r0 = t0 * radius;
      const r1 = t1 * radius;
      const z0 = depth * t0 * t0;
      const z1 = depth * t1 * t1;
      pts.push(new THREE.Vector3(ca * r0, sa * r0, z0 + 0.008));
      pts.push(new THREE.Vector3(ca * r1, sa * r1, z1 + 0.008));
    }
  }
  // Concentric calibration rings across the parabolic surface
  const ringFractions = [0.42, 0.72, 0.99];
  const circleSegs = 36;
  for (const frac of ringFractions) {
    const rr = radius * frac;
    const zz = depth * frac * frac + 0.008;
    for (let i = 0; i < circleSegs; i += 1) {
      const a0 = (i / circleSegs) * Math.PI * 2;
      const a1 = ((i + 1) / circleSegs) * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.cos(a0) * rr, Math.sin(a0) * rr, zz));
      pts.push(new THREE.Vector3(Math.cos(a1) * rr, Math.sin(a1) * rr, zz));
    }
  }
  return new THREE.BufferGeometry().setFromPoints(pts);
}

/**
 * Builds an articulated 3D Parabolic Satellite Dish + Emitter Mast + Orbital Azimuth Rings.
 *
 * @param {object} [options]
 * @param {'hero'|'mini'} [options.variant='hero']
 * @param {number} [options.scale=1.0]
 * @param {number} [options.primaryHex=0x6366f1]
 * @param {number} [options.accentHex=0x38bdf8]
 * @param {number} [options.emissiveHex=0x28248c]
 */
export function buildContactParabolicBeacon({
  variant = 'hero',
  scale = 1.0,
  primaryHex = 0x4f6af6,
  accentHex = 0x38bdf8,
  emissiveHex = 0x242080,
} = {}) {
  const isMini = variant === 'mini';
  const root = new THREE.Group();
  root.scale.setScalar(scale);

  const disposables = [];
  const track = (res) => {
    if (res && typeof res.dispose === 'function') disposables.push(res);
    return res;
  };

  // Concentric orbital azimuth & elevation gimbal rings
  const outerAzimuthGroup = new THREE.Group();
  root.add(outerAzimuthGroup);

  const outerRingGeo = track(new THREE.TorusGeometry(isMini ? 0.64 : 1.54, isMini ? 0.014 : 0.022, 10, isMini ? 40 : 72));
  const outerRingMat = track(
    new THREE.MeshBasicMaterial({
      color: primaryHex,
      transparent: true,
      opacity: isMini ? 0.56 : 0.52,
      toneMapped: false,
    })
  );
  const outerRing = new THREE.Mesh(outerRingGeo, outerRingMat);
  outerRing.rotation.set(Math.PI * 0.42, 0.25, 0);
  outerRing.raycast = () => {};
  outerAzimuthGroup.add(outerRing);

  const innerRingGeo = track(new THREE.TorusGeometry(isMini ? 0.54 : 1.32, isMini ? 0.01 : 0.016, 10, isMini ? 36 : 64));
  const innerRingMat = track(
    new THREE.MeshBasicMaterial({
      color: accentHex,
      transparent: true,
      opacity: isMini ? 0.46 : 0.44,
      toneMapped: false,
    })
  );
  const innerRing = new THREE.Mesh(innerRingGeo, innerRingMat);
  innerRing.rotation.set(-Math.PI * 0.34, -0.42, 0.3);
  innerRing.raycast = () => {};
  outerAzimuthGroup.add(innerRing);

  // Gimbal mount containing the articulated parabolic dish & emitter mast
  const dishGimbal = new THREE.Group();
  dishGimbal.rotation.set(-0.22, 0.32, 0);
  root.add(dishGimbal);

  const dishRadius = isMini ? 0.44 : 1.06;
  const dishDepth = isMini ? 0.16 : 0.38;

  // Parabolic reflector dish
  const dishGeo = track(createParabolicDishGeometry(dishRadius, dishDepth, isMini ? 22 : 36, isMini ? 8 : 14));
  const dishMat = track(
    new THREE.MeshPhysicalMaterial({
      color: primaryHex,
      emissive: new THREE.Color(emissiveHex),
      emissiveIntensity: isMini ? 0.48 : 0.62,
      metalness: 0.55,
      roughness: 0.28,
      clearcoat: 0.52,
      clearcoatRoughness: 0.3,
      side: THREE.DoubleSide,
    })
  );
  const dishMesh = new THREE.Mesh(dishGeo, dishMat);
  dishMesh.position.z = -dishDepth * 0.35;
  dishMesh.raycast = () => {};
  dishGimbal.add(dishMesh);

  // Structural calibration ribs & concentric wireframe grid on reflector
  const ribsGeo = track(createDishRibsGeometry(dishRadius, dishDepth, isMini ? 6 : 10, isMini ? 6 : 10));
  const ribsMat = track(
    new THREE.LineBasicMaterial({
      color: accentHex,
      transparent: true,
      opacity: isMini ? 0.74 : 0.58,
      toneMapped: false,
    })
  );
  const dishRibs = new THREE.LineSegments(ribsGeo, ribsMat);
  dishRibs.position.copy(dishMesh.position);
  dishRibs.raycast = () => {};
  dishGimbal.add(dishRibs);

  // Outer rim torus hugging the dish lip
  const rimGeo = track(new THREE.TorusGeometry(dishRadius, isMini ? 0.016 : 0.028, 10, isMini ? 32 : 56));
  const rimMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xc7d2fe,
      emissive: new THREE.Color(primaryHex),
      emissiveIntensity: 0.55,
      metalness: 0.68,
      roughness: 0.25,
    })
  );
  const dishRim = new THREE.Mesh(rimGeo, rimMat);
  dishRim.position.z = dishMesh.position.z + dishDepth;
  dishRim.raycast = () => {};
  dishGimbal.add(dishRim);

  // Rear counterweight / transceiver housing
  const rearGeo = track(new THREE.CylinderGeometry(dishRadius * 0.26, dishRadius * 0.16, dishRadius * 0.32, 12));
  rearGeo.rotateX(Math.PI / 2);
  const rearMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      emissive: new THREE.Color(emissiveHex),
      emissiveIntensity: 0.4,
      metalness: 0.72,
      roughness: 0.32,
    })
  );
  const rearHousing = new THREE.Mesh(rearGeo, rearMat);
  rearHousing.position.z = dishMesh.position.z - dishRadius * 0.16;
  rearHousing.raycast = () => {};
  dishGimbal.add(rearHousing);

  // Tripod feed-horn struts & central emitter mast pointing along +Z
  const mastLength = dishRadius * 0.86;
  const mastGeo = track(new THREE.CylinderGeometry(dishRadius * 0.032, dishRadius * 0.055, mastLength, 10));
  mastGeo.rotateX(Math.PI / 2);
  const mastMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      emissive: new THREE.Color(accentHex),
      emissiveIntensity: 0.4,
      metalness: 0.75,
      roughness: 0.24,
    })
  );
  const emitterMast = new THREE.Mesh(mastGeo, mastMat);
  emitterMast.position.z = dishMesh.position.z + mastLength * 0.5;
  emitterMast.raycast = () => {};
  dishGimbal.add(emitterMast);

  const feedTipZ = dishMesh.position.z + mastLength;
  const strutPts = [];
  for (let i = 0; i < 3; i += 1) {
    const a = (i / 3) * Math.PI * 2 + Math.PI / 6;
    strutPts.push(
      new THREE.Vector3(Math.cos(a) * dishRadius * 0.78, Math.sin(a) * dishRadius * 0.78, dishMesh.position.z + dishDepth * 0.62)
    );
    strutPts.push(new THREE.Vector3(0, 0, feedTipZ - dishRadius * 0.04));
  }
  const strutGeo = track(new THREE.BufferGeometry().setFromPoints(strutPts));
  const strutLines = new THREE.LineSegments(strutGeo, ribsMat);
  strutLines.raycast = () => {};
  dishGimbal.add(strutLines);

  // Glowing transceiver tip core
  const emitterCoreGeo = track(new THREE.OctahedronGeometry(dishRadius * 0.11, 0));
  const emitterCoreMat = track(
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(accentHex),
      toneMapped: false,
    })
  );
  const emitterCore = new THREE.Mesh(emitterCoreGeo, emitterCoreMat);
  emitterCore.position.z = feedTipZ;
  emitterCore.raycast = () => {};
  dishGimbal.add(emitterCore);

  // Subtle repeating radio wave arcs propagating forward from the feed horn
  const signalArcs = [];
  const arcCount = isMini ? 3 : 4;
  for (let i = 0; i < arcCount; i += 1) {
    const arcGeo = track(new THREE.TorusGeometry(dishRadius * (0.2 + i * 0.16), isMini ? 0.008 : 0.012, 8, isMini ? 24 : 40));
    const arcMat = track(
      new THREE.MeshBasicMaterial({
        color: accentHex,
        transparent: true,
        opacity: 0.45,
        depthWrite: false,
        toneMapped: false,
      })
    );
    const arc = new THREE.Mesh(arcGeo, arcMat);
    arc.position.z = feedTipZ + (i + 1) * dishRadius * 0.22;
    arc.raycast = () => {};
    dishGimbal.add(arc);
    signalArcs.push({ mesh: arc, mat: arcMat, phase: i / arcCount });
  }

  // Directional RF transmission beam cone (illuminated brightly during signal pulses)
  const beamLength = isMini ? 0.85 : 2.9;
  const beamGeo = track(new THREE.ConeGeometry(dishRadius * 0.62, beamLength, 20, 1, true));
  beamGeo.rotateX(-Math.PI / 2);
  beamGeo.translate(0, 0, feedTipZ + beamLength * 0.5);
  const beamMat = track(
    new THREE.MeshBasicMaterial({
      color: accentHex,
      transparent: true,
      opacity: isMini ? 0.06 : 0.08,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    })
  );
  const transmissionBeam = new THREE.Mesh(beamGeo, beamMat);
  transmissionBeam.raycast = () => {};
  dishGimbal.add(transmissionBeam);

  // Subtle orbiting relay beacon dot on the outer azimuth ring
  const relayOrbGeo = track(new THREE.SphereGeometry(isMini ? 0.036 : 0.075, 12, 10));
  const relayOrbMat = track(new THREE.MeshBasicMaterial({ color: accentHex, toneMapped: false }));
  const relayOrb = new THREE.Mesh(relayOrbGeo, relayOrbMat);
  relayOrb.raycast = () => {};
  outerRing.add(relayOrb);

  const baseAccentColor = new THREE.Color(accentHex);
  const basePrimaryColor = new THREE.Color(primaryHex);
  const baseEmissiveColor = new THREE.Color(emissiveHex);

  const animate = (elapsedTime, { hoverBlend = 0, pulseEnergy = 0, reducedMotion = false } = {}) => {
    const t = reducedMotion ? 0.4 : elapsedTime;
    const ringRadius = isMini ? 0.64 : 1.54;

    outerRing.rotation.z = t * 0.24;
    innerRing.rotation.z = -t * 0.36;
    emitterCore.rotation.y = t * 1.4;
    emitterCore.rotation.x = t * 0.85;
    emitterCore.scale.setScalar(1 + hoverBlend * 0.24 + pulseEnergy * 0.55);

    const orbAngle = t * (0.75 + pulseEnergy * 1.4);
    relayOrb.position.set(Math.cos(orbAngle) * ringRadius, Math.sin(orbAngle) * ringRadius, 0);

    // Animate propagating forward radio rings along +Z from feed horn
    const cycleSpeed = 0.62 + hoverBlend * 0.35 + pulseEnergy * 0.9;
    for (const arc of signalArcs) {
      const p = (t * cycleSpeed + arc.phase) % 1;
      const dist = feedTipZ + p * dishRadius * (isMini ? 0.95 : 1.35);
      const s = 0.42 + p * 1.35;
      arc.mesh.position.z = dist;
      arc.mesh.scale.setScalar(s);
      const env = Math.sin(p * Math.PI);
      arc.mat.opacity = env * (0.28 + hoverBlend * 0.32 + pulseEnergy * 0.55);
    }

    // Directional transmission beam surge on pulse or hover
    beamMat.opacity = (isMini ? 0.04 : 0.05) + hoverBlend * 0.1 + pulseEnergy * 0.34;
    dishMat.emissiveIntensity = (isMini ? 0.44 : 0.58) + hoverBlend * 0.38 + pulseEnergy * 1.25;
    ribsMat.opacity = (isMini ? 0.68 : 0.52) + hoverBlend * 0.28 + pulseEnergy * 0.38;
    outerRingMat.opacity = (isMini ? 0.52 : 0.48) + hoverBlend * 0.32 + pulseEnergy * 0.35;
    innerRingMat.opacity = (isMini ? 0.44 : 0.42) + hoverBlend * 0.3 + pulseEnergy * 0.38;
  };

  const dispose = () => {
    for (const res of disposables) {
      try {
        res.dispose();
      } catch {
        // Ignore cleanup errors
      }
    }
    disposables.length = 0;
  };

  return {
    group: root,
    dishGimbal,
    outerAzimuthGroup,
    outerRing,
    innerRing,
    dishMesh,
    dishMat,
    ribsMat,
    outerRingMat,
    innerRingMat,
    beamMat,
    emitterCore,
    emitterCoreMat,
    transmissionBeam,
    feedTipZ,
    baseAccentColor,
    basePrimaryColor,
    baseEmissiveColor,
    animate,
    dispose,
  };
}
