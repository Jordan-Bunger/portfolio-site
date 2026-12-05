/**
 * Pluggable 3D Structure Renderer Registry (P8.1)
 *
 * Cleanly separates Three.js 3D mesh builders from the pure-JS `structureRegistry`
 * so `npm run test:math` stays 100% WebGL-free while P8.2–P8.4 worktrees can drop
 * in bespoke 3D visualizers with 1 line in `src/scenes/structures/index.js`.
 *
 * Renderer Adapter Contract:
 *   {
 *     structureId: string,
 *     buildModel(instance, { params, scale, interactive, witnessOverlay }): {
 *       group: THREE.Group,
 *       hitTargets: THREE.Object3D[],
 *       updateVisuals({ elapsedTime, delta, pulseEnergy, activeRow, activeVertices, hoveredRow, hoveredCol, witnessOverlay }): void,
 *       dispose(): void,
 *     }
 *   }
 */

import * as THREE from 'three';
import { soundproofSpecToIncidenceMatrix } from '../../math/structureRegistry.js';

const RENDERERS = new Map();

export function registerStructureRenderer(structureId, adapter) {
  if (!structureId || typeof adapter?.buildModel !== 'function') {
    throw new Error(`Invalid 3D structure renderer for '${structureId || 'unknown'}'.`);
  }
  RENDERERS.set(structureId, { structureId, ...adapter });
  return RENDERERS.get(structureId);
}

export function getStructureRenderer(structureId) {
  return RENDERERS.get(structureId) || null;
}

export function hasStructureRenderer(structureId) {
  return RENDERERS.has(structureId);
}

export function listStructureRenderers() {
  return [...RENDERERS.keys()];
}

/**
 * Procedural fallback 3D visualizer for any pure-JS plugin that has not yet
 * registered a custom Three.js renderer: renders its canonical Soundproof
 * incidence lattice as luminous floating 3D crystal voxels + harmonic rails.
 */
export function buildFallbackStructureModel(instance, { soundproofSpec = null, scale = 1, interactive = true } = {}) {
  const group = new THREE.Group();
  group.scale.setScalar(scale);
  const disposables = [];
  const hitTargets = [];
  const voxelItems = [];

  const track = (r) => {
    if (r && typeof r.dispose === 'function') disposables.push(r);
    return r;
  };

  const matrix = soundproofSpec ? soundproofSpecToIncidenceMatrix(soundproofSpec) : [];
  const rows = Math.min(matrix.length, 12);
  const cols = Math.min(matrix[0]?.length || 0, 12);

  if (rows === 0 || cols === 0) {
    const geo = track(new THREE.OctahedronGeometry(0.92, 0));
    const mat = track(
      new THREE.MeshPhysicalMaterial({
        color: 0x38bdf8,
        emissive: 0x0c4a6e,
        emissiveIntensity: 0.45,
        roughness: 0.25,
        metalness: 0.15,
        transparent: true,
        opacity: 0.78,
      })
    );
    const mesh = new THREE.Mesh(geo, mat);
    mesh.userData = { isStructureBody: true };
    group.add(mesh);
    if (interactive) hitTargets.push(mesh);

    const edges = new THREE.LineSegments(
      track(new THREE.EdgesGeometry(geo)),
      track(new THREE.LineBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.85 }))
    );
    edges.scale.setScalar(1.02);
    edges.raycast = () => {};
    mesh.add(edges);

    return {
      group,
      hitTargets,
      updateVisuals({ elapsedTime = 0, pulseEnergy = 0 } = {}) {
        mesh.rotation.y = elapsedTime * 0.45;
        mesh.rotation.x = Math.sin(elapsedTime * 0.6) * 0.22;
        const s = scale * (1 + pulseEnergy * 0.08);
        group.scale.setScalar(s);
      },
      dispose() {
        for (const r of disposables) r.dispose();
      },
    };
  }

  const boxGeo = track(new THREE.BoxGeometry(0.32, 0.32, 0.32));
  const spacing = 0.54;
  const offX = ((cols - 1) * spacing) / 2;
  const offY = ((rows - 1) * spacing) / 2;

  for (let i = 0; i < rows; i += 1) {
    for (let j = 0; j < cols; j += 1) {
      const on = Boolean(matrix[i][j]);
      if (!on) continue;
      const hue = ((i / Math.max(1, rows)) * 0.65 + 0.52) % 1;
      const color = new THREE.Color().setHSL(hue, 0.78, 0.6);
      const mat = track(
        new THREE.MeshStandardMaterial({
          color,
          emissive: color.clone(),
          emissiveIntensity: 0.42,
          roughness: 0.22,
          metalness: 0.24,
        })
      );
      const mesh = new THREE.Mesh(boxGeo, mat);
      mesh.position.set(j * spacing - offX, offY - i * spacing, 0);
      mesh.userData = { isStructureBody: true, rowIndex: i, colIndex: j };
      group.add(mesh);
      if (interactive) hitTargets.push(mesh);
      voxelItems.push({ rowIndex: i, colIndex: j, mesh, mat, baseColor: color });
    }
  }

  return {
    group,
    hitTargets,
    updateVisuals({ elapsedTime = 0, activeRow = -1, activeVertices = [], pulseEnergy = 0 } = {}) {
      group.rotation.y = Math.sin(elapsedTime * 0.4) * 0.24;
      group.rotation.x = Math.cos(elapsedTime * 0.3) * 0.1;
      const activeSet = new Set(activeVertices || []);
      for (const item of voxelItems) {
        const isStep = item.rowIndex === activeRow;
        const isVert = isStep && activeSet.has(item.colIndex);
        const targetScale = isVert ? 1.32 : isStep ? 1.12 : 1.0;
        item.mesh.scale.lerp(new THREE.Vector3(targetScale, targetScale, targetScale), 0.16);
        item.mat.emissiveIntensity = isVert ? 1.45 : isStep ? 0.85 : 0.4 + pulseEnergy * 0.35;
      }
    },
    dispose() {
      for (const r of disposables) r.dispose();
    },
  };
}
