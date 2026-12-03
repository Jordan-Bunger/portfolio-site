/**
 * Reusable 3D Hypergraph Mesh Builder
 *
 * Renders any hypergraph (0..3 edge exact Euler, 4..7 edge anchored duals, or
 * large Force-Hull / Spectral / Bipartite Levi databases) into a clean,
 * memory-managed THREE.Group with real-time step/hover animation hooks.
 */

import * as THREE from 'three';
import { computeHypergraphLayout3D, getEdgeColorHex } from '../../math/hypergraphLayout3D.js';

const SHARED_SPHERE_GEO = new THREE.SphereGeometry(1, 32, 24);
const SHARED_VERTEX_GEO = new THREE.SphereGeometry(0.145, 20, 16);
const SHARED_HALO_GEO = new THREE.RingGeometry(0.19, 0.23, 32);
const SHARED_LEVI_HUB_GEO = new THREE.OctahedronGeometry(0.19, 0);

function createUnitRimGeometry() {
  const segs = 64;
  const pts = [];
  for (let i = 0; i < segs; i += 1) {
    const a0 = (i / segs) * Math.PI * 2;
    const a1 = ((i + 1) / segs) * Math.PI * 2;
    // XY equator
    pts.push(new THREE.Vector3(Math.cos(a0), Math.sin(a0), 0));
    pts.push(new THREE.Vector3(Math.cos(a1), Math.sin(a1), 0));
    // XZ meridian
    pts.push(new THREE.Vector3(Math.cos(a0), 0, Math.sin(a0)));
    pts.push(new THREE.Vector3(Math.cos(a1), 0, Math.sin(a1)));
  }
  return new THREE.BufferGeometry().setFromPoints(pts);
}

const SHARED_RIM_GEO = createUnitRimGeometry();

const BASE_VERTEX_COLOR = new THREE.Color(0x9ca3af);
const ACTIVE_VERTEX_EMISSIVE = new THREE.Color(0x7dd3fc);
const HOVER_VERTEX_EMISSIVE = new THREE.Color(0xfbbf24);

function applyBasisOrientation(obj, shape) {
  if (shape.basis) {
    const b = shape.basis;
    const mat4 = new THREE.Matrix4().set(
      b[0][0], b[1][0], b[2][0], 0,
      b[0][1], b[1][1], b[2][1], 0,
      b[0][2], b[1][2], b[2][2], 0,
      0, 0, 0, 1
    );
    obj.quaternion.setFromRotationMatrix(mat4);
  } else if (shape.rotZ) {
    obj.rotation.set(0, 0, shape.rotZ);
  }
}

/**
 * Builds an animated 3D Three.js representation of a hypergraph (exact Euler or R^3 DB layout).
 */
export function buildHypergraphModel(
  hypergraph,
  { layoutMode = 'auto', scale = 1, interactive = true, vertexScale = 1 } = {}
) {
  const matrix = hypergraph?.matrix || [];
  const layout = computeHypergraphLayout3D(matrix, layoutMode);
  const group = new THREE.Group();
  group.scale.setScalar(scale);

  const edgeItems = [];
  const vertexItems = [];
  const hitTargets = [];
  const disposables = [];

  const track = (res) => {
    if (res && typeof res.dispose === 'function') disposables.push(res);
    return res;
  };

  // Empty hypergraph (∅): serene dashed containment halo
  if (layout.edgeShapes.length === 0 && layout.vertexPositions.length === 0) {
    const ringPts = [];
    for (let i = 0; i <= 72; i += 1) {
      const a = (i / 72) * Math.PI * 2;
      ringPts.push(new THREE.Vector3(Math.cos(a) * 1.28, Math.sin(a) * 1.28, 0));
    }
    const ringGeo = track(new THREE.BufferGeometry().setFromPoints(ringPts));
    const ringMat = track(
      new THREE.LineDashedMaterial({
        color: 0x64748b,
        dashSize: 0.16,
        gapSize: 0.12,
        transparent: true,
        opacity: 0.62,
      })
    );
    const nullRing = new THREE.Line(ringGeo, ringMat);
    nullRing.computeLineDistances();
    group.add(nullRing);

    const innerGeo = track(new THREE.TorusGeometry(0.45, 0.012, 10, 48));
    const innerMat = track(
      new THREE.MeshBasicMaterial({
        color: 0x475569,
        transparent: true,
        opacity: 0.42,
      })
    );
    const innerTorus = new THREE.Mesh(innerGeo, innerMat);
    innerTorus.rotation.x = Math.PI * 0.35;
    group.add(innerTorus);

    if (interactive) {
      const hitGeo = track(new THREE.SphereGeometry(1.35, 12, 12));
      const hitMat = track(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }));
      const hit = new THREE.Mesh(hitGeo, hitMat);
      hit.userData = { isHypergraphBody: true };
      group.add(hit);
      hitTargets.push(hit);
    }

    return {
      group,
      layout,
      edgeItems,
      vertexItems,
      hitTargets,
      updateVisuals({ elapsedTime = 0, pulseEnergy = 0 } = {}) {
        nullRing.rotation.z = elapsedTime * 0.18;
        innerTorus.rotation.y = elapsedTime * 0.42;
        const s = scale * (1 + Math.sin(elapsedTime * 1.6) * 0.025 + pulseEnergy * 0.08);
        group.scale.setScalar(s);
      },
      dispose() {
        for (const r of disposables) r.dispose();
      },
    };
  }

  // Bipartite Levi Manifold mode: hubs + incidence filaments
  if (layout.mode === 'levi-3d') {
    const filamentGroups = [];
    layout.edgeShapes.forEach((shape, edgeIdx) => {
      const colorHex = shape.colorHex ?? getEdgeColorHex(edgeIdx);
      const baseColor = new THREE.Color(colorHex);

      const hubMat = track(
        new THREE.MeshStandardMaterial({
          color: baseColor.clone(),
          emissive: baseColor.clone(),
          emissiveIntensity: 0.65,
          roughness: 0.25,
          metalness: 0.2,
          transparent: true,
          opacity: 0.9,
        })
      );
      const hub = new THREE.Mesh(SHARED_LEVI_HUB_GEO, hubMat);
      hub.position.set(shape.center[0], shape.center[1], shape.center[2]);
      hub.userData = { isHypergraphBody: true, edgeIndex: edgeIdx };
      group.add(hub);
      if (interactive) hitTargets.push(hub);

      // Build incidence filaments for this hyperedge
      const pts = [];
      const row = matrix[edgeIdx] || [];
      for (let j = 0; j < row.length; j += 1) {
        if (!row[j] || !layout.vertexPositions[j]) continue;
        const vp = layout.vertexPositions[j];
        pts.push(
          new THREE.Vector3(shape.center[0], shape.center[1], shape.center[2]),
          new THREE.Vector3(vp[0], vp[1], vp[2])
        );
      }
      const lineGeo = track(new THREE.BufferGeometry().setFromPoints(pts));
      const lineMat = track(
        new THREE.LineBasicMaterial({
          color: baseColor.clone(),
          transparent: true,
          opacity: 0.32,
          depthWrite: false,
        })
      );
      const lines = new THREE.LineSegments(lineGeo, lineMat);
      lines.raycast = () => {};
      group.add(lines);

      filamentGroups.push(lines);
      edgeItems.push({
        edgeIndex: edgeIdx,
        holder: hub,
        filaments: lines,
        meshMat: hubMat,
        rimMat: lineMat,
        baseColor,
        baseRadii: [1, 1, 1],
        isLevi: true,
        energy: 0,
      });
    });
  } else {
    // Translucent 3D Euler 2-spheres / PCA ellipsoids
    const edgeCount = layout.edgeShapes.length;
    const baseOpacity = edgeCount <= 3 ? 0.26 : edgeCount <= 7 ? 0.18 : 0.12;

    layout.edgeShapes.forEach((shape, edgeIdx) => {
      const colorHex = shape.colorHex ?? getEdgeColorHex(edgeIdx);
      const baseColor = new THREE.Color(colorHex);

      const holder = new THREE.Group();
      holder.position.set(shape.center[0], shape.center[1], shape.center[2]);
      applyBasisOrientation(holder, shape);

      const shellMat = track(
        new THREE.MeshPhysicalMaterial({
          color: baseColor.clone(),
          emissive: baseColor.clone(),
          emissiveIntensity: 0.24,
          roughness: 0.18,
          metalness: 0.06,
          clearcoat: 0.68,
          clearcoatRoughness: 0.22,
          transparent: true,
          opacity: baseOpacity,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      );

      const shell = new THREE.Mesh(SHARED_SPHERE_GEO, shellMat);
      shell.scale.set(shape.radii[0], shape.radii[1], shape.radii[2]);
      shell.renderOrder = 2 + edgeIdx;
      shell.userData = { isHypergraphBody: true, edgeIndex: edgeIdx };
      holder.add(shell);
      if (interactive) hitTargets.push(shell);

      // Crisp fresnel-like equator & meridian rim outlines
      const rimMat = track(
        new THREE.LineBasicMaterial({
          color: baseColor.clone(),
          transparent: true,
          opacity: edgeCount <= 3 ? 0.62 : 0.4,
          depthWrite: false,
        })
      );
      const rim = new THREE.LineSegments(SHARED_RIM_GEO, rimMat);
      rim.scale.set(shape.radii[0] * 1.006, shape.radii[1] * 1.006, shape.radii[2] * 1.006);
      rim.raycast = () => {};
      holder.add(rim);

      group.add(holder);
      edgeItems.push({
        edgeIndex: edgeIdx,
        holder,
        shell,
        rim,
        meshMat: shellMat,
        rimMat,
        baseColor,
        baseOpacity,
        baseRadii: [...shape.radii],
        isLevi: false,
        energy: 0,
      });
    });
  }

  // Metallic/matte grey vertex spheres (#9ca3af) placed symmetrically in their exact regions
  const vCount = layout.vertexPositions.length;
  const adaptiveVertexScale = (vCount > 14 ? 0.68 : vCount > 7 ? 0.84 : 1.0) * vertexScale;

  layout.vertexPositions.forEach((pos, colIdx) => {
    const vGroup = new THREE.Group();
    vGroup.position.set(pos[0], pos[1], pos[2]);

    const mat = track(
      new THREE.MeshStandardMaterial({
        color: BASE_VERTEX_COLOR.clone(),
        emissive: new THREE.Color(0x1f2937),
        emissiveIntensity: 0.28,
        metalness: 0.58,
        roughness: 0.3,
      })
    );
    const sphere = new THREE.Mesh(SHARED_VERTEX_GEO, mat);
    sphere.scale.setScalar(adaptiveVertexScale);
    sphere.renderOrder = 10;
    sphere.userData = { isHypergraphBody: true, vertexIndex: colIdx };
    vGroup.add(sphere);
    if (interactive) hitTargets.push(sphere);

    // Subtle pulsing emissive halo ring that flares when vertex column fires
    const haloMat = track(
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(0.55, 1.35, 1.85),
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        toneMapped: false,
      })
    );
    const halo = new THREE.Mesh(SHARED_HALO_GEO, haloMat);
    halo.scale.setScalar(adaptiveVertexScale);
    halo.raycast = () => {};
    vGroup.add(halo);

    group.add(vGroup);
    vertexItems.push({
      vertexIndex: colIdx,
      group: vGroup,
      sphere,
      mat,
      halo,
      haloMat,
      baseScale: adaptiveVertexScale,
      energy: 0,
    });
  });

  const activeSet = new Set();
  const witnessVertSet = new Set();
  const witnessEdgeSet = new Set();
  const hiddenVertSet = new Set();
  const hiddenEdgeSet = new Set();
  const scratchColor = new THREE.Color();
  const scratchHighlight = new THREE.Color(0xfbbf24);

  return {
    group,
    layout,
    edgeItems,
    vertexItems,
    hitTargets,
    getVertexWorldPosition(colIdx, target = new THREE.Vector3()) {
      const item = vertexItems[colIdx];
      if (!item) return target.set(0, 0, 0);
      return item.group.getWorldPosition(target);
    },
    updateVisuals({
      elapsedTime = 0,
      dt = 0.016,
      activeRow = -1,
      activeVertices = [],
      hoveredRow = -1,
      hoveredCol = -1,
      pulseEnergy = 0,
      camera = null,
      witness = null,
    } = {}) {
      activeSet.clear();
      for (let i = 0; i < activeVertices.length; i += 1) activeSet.add(activeVertices[i]);

      witnessVertSet.clear();
      witnessEdgeSet.clear();
      hiddenVertSet.clear();
      hiddenEdgeSet.clear();

      const hasWitness = Boolean(witness);
      const witnessVertexColors = witness?.vertexColors || null;
      const witnessEdgeColors = witness?.edgeColors || null;
      const witnessEdgeWeights = witness?.edgeWeights || null;
      const dimOthers = Boolean(witness?.dimOthers);

      if (hasWitness) {
        scratchHighlight.setHex(witness.highlightColorHex ?? 0xfbbf24);
        if (Array.isArray(witness.vertexIndices)) {
          for (let i = 0; i < witness.vertexIndices.length; i += 1) {
            witnessVertSet.add(witness.vertexIndices[i]);
          }
        }
        if (Array.isArray(witness.edgeIndices)) {
          for (let i = 0; i < witness.edgeIndices.length; i += 1) {
            witnessEdgeSet.add(witness.edgeIndices[i]);
          }
        }
        if (witness.hiddenVertices) {
          for (const vIdx of witness.hiddenVertices) hiddenVertSet.add(vIdx);
        }
        if (witness.hiddenEdges) {
          for (const eIdx of witness.hiddenEdges) hiddenEdgeSet.add(eIdx);
        }
      }

      const absDt = Math.max(Math.abs(dt), 0.008);
      const decay = Math.min(1, absDt * 8.5);
      const hasRowFocus = hoveredRow >= 0;
      const hasWitnessEdgeFocus = hasWitness && dimOthers && witnessEdgeSet.size > 0;

      for (const item of edgeItems) {
        const isHidden = hiddenEdgeSet.has(item.edgeIndex);
        item.holder.visible = !isHidden;
        if (item.filaments) item.filaments.visible = !isHidden;
        if (isHidden) continue;

        const isStepActive = item.edgeIndex === activeRow;
        const isHovered = item.edgeIndex === hoveredRow;
        const isWitnessEdge = witnessEdgeSet.has(item.edgeIndex);
        const lpWeight = witnessEdgeWeights ? witnessEdgeWeights.get(item.edgeIndex) || 0 : 0;

        // Apply custom witness edge color (e.g. sunflower petals or Aut orbits) or restore canonical color
        if (witnessEdgeColors && witnessEdgeColors.has(item.edgeIndex)) {
          scratchColor.setHex(witnessEdgeColors.get(item.edgeIndex));
          item.meshMat.color.copy(scratchColor);
          if (item.meshMat.emissive) item.meshMat.emissive.copy(scratchColor);
          item.rimMat.color.copy(scratchColor);
        } else {
          item.meshMat.color.copy(item.baseColor);
          if (item.meshMat.emissive) item.meshMat.emissive.copy(item.baseColor);
          item.rimMat.color.copy(item.baseColor);
        }

        const witnessBoost = isWitnessEdge ? 0.92 : lpWeight > 0 ? Math.min(0.95, lpWeight * 1.1) : 0;
        const targetEnergy = isHovered ? 1.15 : Math.max(isStepActive ? 0.95 : 0, witnessBoost);
        item.energy += (targetEnergy - item.energy) * decay;

        const breath = Math.sin(elapsedTime * 1.45 + item.edgeIndex * 1.1) * 0.018;
        const boost = 1 + breath + item.energy * 0.065 + pulseEnergy * 0.08;

        if (item.isLevi) {
          item.holder.rotation.y = elapsedTime * 0.6 + item.edgeIndex;
          item.holder.scale.setScalar(boost);
          const dimFactor = hasWitnessEdgeFocus && !isWitnessEdge ? 0.16 : 1.0;
          item.meshMat.emissiveIntensity = (0.55 + item.energy * 1.2 + pulseEnergy * 0.8) * dimFactor;
          item.meshMat.opacity = 0.9 * dimFactor;
          item.rimMat.opacity = hasRowFocus
            ? isHovered
              ? 0.92
              : 0.1
            : (0.28 + item.energy * 0.58) * dimFactor;
        } else {
          item.shell.scale.set(
            item.baseRadii[0] * boost,
            item.baseRadii[1] * boost,
            item.baseRadii[2] * boost
          );
          item.rim.scale.set(
            item.baseRadii[0] * boost * 1.007,
            item.baseRadii[1] * boost * 1.007,
            item.baseRadii[2] * boost * 1.007
          );

          let dimFactor = 1.0;
          if (hasRowFocus && !isHovered) dimFactor *= 0.35;
          if (hasWitnessEdgeFocus && !isWitnessEdge) dimFactor *= 0.18;

          const extraOp = isWitnessEdge ? 0.16 : lpWeight > 0 ? lpWeight * 0.18 : 0;
          item.meshMat.opacity = Math.min(0.68, (item.baseOpacity + item.energy * 0.16 + extraOp) * dimFactor);
          item.meshMat.emissiveIntensity =
            (0.24 + item.energy * 0.72 + pulseEnergy * 0.65) * dimFactor;
          item.rimMat.opacity = Math.min(1.0, (0.58 + item.energy * 0.42) * dimFactor);
        }
      }

      const hasWitnessVertFocus = hasWitness && dimOthers && witnessVertSet.size > 0;

      for (const v of vertexItems) {
        const isHidden = hiddenVertSet.has(v.vertexIndex);
        v.group.visible = !isHidden;
        if (isHidden) continue;

        const isActive = activeSet.has(v.vertexIndex);
        const isHovered = v.vertexIndex === hoveredCol;
        const isWitnessV = witnessVertSet.has(v.vertexIndex);
        const hasPaintedColor = Boolean(witnessVertexColors && witnessVertexColors.has(v.vertexIndex));

        const targetE = isHovered ? 1.2 : isWitnessV ? 1.08 : isActive ? 1.0 : hasPaintedColor ? 0.32 : 0;
        v.energy += (targetE - v.energy) * Math.min(1, absDt * 11);

        const dimScale = hasWitnessVertFocus && !isWitnessV && !isHovered ? 0.78 : 1.0;
        const s = v.baseScale * dimScale * (1 + v.energy * 0.34 + pulseEnergy * 0.22);
        v.sphere.scale.setScalar(s);

        if (isHovered) {
          v.mat.color.copy(BASE_VERTEX_COLOR);
          v.mat.emissive.copy(HOVER_VERTEX_EMISSIVE);
          v.haloMat.color.setRGB(1.4, 1.1, 0.3);
        } else if (hasPaintedColor) {
          scratchColor.setHex(witnessVertexColors.get(v.vertexIndex));
          v.mat.color.copy(scratchColor);
          v.mat.emissive.copy(scratchColor);
          v.haloMat.color.copy(scratchColor);
        } else if (isWitnessV) {
          v.mat.color.copy(scratchHighlight);
          v.mat.emissive.copy(scratchHighlight);
          v.haloMat.color.copy(scratchHighlight);
        } else {
          v.mat.color.copy(BASE_VERTEX_COLOR);
          v.mat.emissive.copy(ACTIVE_VERTEX_EMISSIVE);
          v.haloMat.color.setRGB(0.55, 1.35, 1.85);
        }

        const baseEmissive = hasPaintedColor ? 0.45 : isWitnessV ? 0.65 : 0.12;
        v.mat.emissiveIntensity = baseEmissive + v.energy * 1.15 + pulseEnergy * 0.85;

        const haloPulse = isWitnessV ? 0.55 + Math.sin(elapsedTime * 3.8 + v.vertexIndex) * 0.22 : 0;
        v.haloMat.opacity = Math.min(0.95, Math.max(v.energy * 0.72, haloPulse));
        v.halo.scale.setScalar(v.baseScale * (1 + Math.max(v.energy, isWitnessV ? 0.75 : 0) * 0.68));
        if (camera) {
          v.halo.lookAt(camera.position);
        }
      }
    },
    dispose() {
      for (const r of disposables) r.dispose();
    },
  };
}

/**
 * Builds a sleek 3D Holographic Combinatorial Placeholder for >3-edge operation results.
 */
export function buildHolographicPlaceholder({ numEdges = 4, numVertices = 4 } = {}) {
  const group = new THREE.Group();
  const disposables = [];
  const track = (r) => {
    disposables.push(r);
    return r;
  };

  const outerGeo = track(new THREE.IcosahedronGeometry(1.42, 1));
  const outerMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      wireframe: true,
      transparent: true,
      opacity: 0.28,
    })
  );
  const outerCage = new THREE.Mesh(outerGeo, outerMat);
  group.add(outerCage);

  const coreGeo = track(new THREE.OctahedronGeometry(0.72, 0));
  const coreMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xff2a5f,
      emissive: 0x3b0c27,
      emissiveIntensity: 0.65,
      transparent: true,
      opacity: 0.38,
      roughness: 0.2,
      clearcoat: 0.7,
    })
  );
  const core = new THREE.Mesh(coreGeo, coreMat);
  group.add(core);

  const coreEdges = new THREE.LineSegments(
    track(new THREE.EdgesGeometry(coreGeo)),
    track(
      new THREE.LineBasicMaterial({
        color: 0xff6b8f,
        transparent: true,
        opacity: 0.85,
        toneMapped: false,
      })
    )
  );
  core.add(coreEdges);

  const ringGeo = track(new THREE.TorusGeometry(1.66, 0.014, 8, 64));
  const ringMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x00b4ff,
      transparent: true,
      opacity: 0.45,
      toneMapped: false,
    })
  );
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.rotation.x = Math.PI * 0.38;
  group.add(ring);

  // Orbiting indicator dots symbolizing high-order dimensions
  const dotCount = Math.min(18, Math.max(4, numEdges + numVertices));
  const dotGeo = track(new THREE.SphereGeometry(0.055, 8, 8));
  const dotMat = track(new THREE.MeshBasicMaterial({ color: 0x9ca3af }));
  const dots = [];
  for (let i = 0; i < dotCount; i += 1) {
    const phi = Math.acos(1 - (2 * (i + 0.5)) / dotCount);
    const theta = Math.PI * (1 + Math.sqrt(5)) * i;
    const d = new THREE.Mesh(dotGeo, dotMat);
    d.position.set(
      1.1 * Math.sin(phi) * Math.cos(theta),
      1.1 * Math.cos(phi),
      1.1 * Math.sin(phi) * Math.sin(theta)
    );
    group.add(d);
    dots.push(d);
  }

  return {
    group,
    updateVisuals({ elapsedTime = 0 } = {}) {
      outerCage.rotation.y = elapsedTime * 0.22;
      outerCage.rotation.x = elapsedTime * 0.14;
      core.rotation.y = -elapsedTime * 0.48;
      core.rotation.z = elapsedTime * 0.32;
      ring.rotation.z = elapsedTime * 0.35;
    },
    dispose() {
      for (const r of disposables) r.dispose();
    },
  };
}
