/**
 * Flagship 3D Structure Renderer Adapter: T₀ Hypergraphs (P8.1)
 *
 * Bridges the pure-JS `hypergraph` plugin to `HypergraphMeshBuilder.js`
 * with full support for Euler 2-spheres, Force-Hull 3D, Bipartite Levi graphs,
 * witness overlays, and real-time audio step pulses.
 */

import { buildHypergraphModel } from '../components/HypergraphMeshBuilder.js';
import { HYPERGRAPH_PLUGIN_ID } from '../../math/structures/hypergraphPlugin.js';

export const hypergraphRenderer = {
  structureId: HYPERGRAPH_PLUGIN_ID,

  buildModel(instance, { params = {}, scale = 1.0, interactive = true } = {}) {
    const hg = instance?.data;
    const requestedLayout = params?.layoutMode || 'auto';
    const effectiveLayout =
      requestedLayout !== 'auto'
        ? requestedLayout
        : hg?.source === 'database'
        ? 'force-hull-3d'
        : 'auto';

    const model = buildHypergraphModel(hg, {
      layoutMode: effectiveLayout,
      scale,
      interactive,
    });

    // Tag all hit targets uniformly so StructuresScene raycasting works for any plugin
    for (const target of model.hitTargets || []) {
      target.userData = { ...(target.userData || {}), isStructureBody: true };
    }

    return {
      group: model.group,
      hitTargets: model.hitTargets || [],
      innerModel: model,
      updateVisuals(frameState = {}) {
        model.updateVisuals({
          elapsedTime: frameState.elapsedTime || 0,
          dt: frameState.dt ?? frameState.delta ?? 0.016,
          activeRow: frameState.activeRow ?? -1,
          activeVertices: frameState.activeVertices || [],
          hoveredRow: frameState.hoveredRow ?? -1,
          hoveredCol: frameState.hoveredCol ?? -1,
          pulseEnergy: frameState.pulseEnergy || 0,
          camera: frameState.camera || null,
          witness: frameState.witnessOverlay || frameState.witness || null,
        });
      },
      dispose() {
        model.dispose();
      },
    };
  },
};
