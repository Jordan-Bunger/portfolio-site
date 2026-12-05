/**
 * Pure-JS Data Structure Plugin Bootstrap Barrel (P8.1 + P8.2)
 *
 * Parallel worktree guide (P8.3, P8.4):
 *   1. Add your pure-JS plugin file in `src/math/structures/<pack>Plugin.js`.
 *   2. Import and register it below (1 line) — zero edits to core routing or HUD needed!
 *   3. Register any optional pairwise cross-structure converters below.
 *   4. Add your Three.js 3D renderer adapter in `src/scenes/structures/index.js`.
 */

import { STRUCTURE_CATEGORIES, structureRegistry } from '../structureRegistry.js';
import { DATA_CUBES_PLUGIN_ID, dataCubesPlugin, transformDataCube } from './dataCubesPlugin.js';
import { GEOGRAPHIES_PLUGIN_ID, geographiesPlugin } from './geographiesPlugin.js';
import {
  GRAMMAR_OF_GRAPHICS_PLUGIN_ID,
  convertDataCubeToGrammarPlot,
  convertGrammarPlotToDataCube,
  grammarOfGraphicsPlugin,
} from './grammarOfGraphicsPlugin.js';
import { GRAPHS_NETWORKS_PLUGIN_ID, graphsNetworksPlugin } from './graphsNetworksPlugin.js';
import { HYPERGRAPH_PLUGIN_ID, hypergraphPlugin } from './hypergraphPlugin.js';
import { NUMBERS_PLUGIN_ID, numbersPlugin } from './numbersPlugin.js';
import { ORDERS_SETS_PLUGIN_ID, ordersSetsPlugin } from './ordersSetsPlugin.js';
import { POLYTOPES_PLUGIN_ID, polytopesPlugin } from './polytopesPlugin.js';
import { SEQUENCES_TEXT_PLUGIN_ID, sequencesTextPlugin } from './sequencesTextPlugin.js';
import { TEMPORAL_PLUGIN_ID, temporalPlugin } from './temporalPlugin.js';
import { TREES_FORESTS_PLUGIN_ID, treesForestsPlugin } from './treesForestsPlugin.js';

// Register live P8.1–P8.4 structure plugins (always overwrite so Vite HMR updates live)
for (const plugin of [
  hypergraphPlugin,
  numbersPlugin,
  ordersSetsPlugin,
  sequencesTextPlugin,
  temporalPlugin,
  dataCubesPlugin,
  grammarOfGraphicsPlugin,
  treesForestsPlugin,
  graphsNetworksPlugin,
  polytopesPlugin,
  geographiesPlugin,
]) {
  structureRegistry.register(plugin);
}

// Register canonical cross-structure converters
if (!structureRegistry.getDirectConverter(ORDERS_SETS_PLUGIN_ID, HYPERGRAPH_PLUGIN_ID)) {
  structureRegistry.registerConverter(ORDERS_SETS_PLUGIN_ID, HYPERGRAPH_PLUGIN_ID, {
    label: 'Hasse Covers → Hypergraph',
    description: 'Lifts each Hasse cover relation (u ≺ v) into a 2-ary hyperedge.',
    lossy: false,
    convert(inst) {
      return hypergraphPlugin.fromCanonicalExchange(ordersSetsPlugin.toCanonicalExchange(inst));
    },
  });
}

if (!structureRegistry.getDirectConverter(HYPERGRAPH_PLUGIN_ID, ORDERS_SETS_PLUGIN_ID)) {
  structureRegistry.registerConverter(HYPERGRAPH_PLUGIN_ID, ORDERS_SETS_PLUGIN_ID, {
    label: 'Inclusion Poset (E, ⊆)',
    description: 'Constructs the exact subset-inclusion Hasse poset over the hypergraph’s hyperedges.',
    lossy: false,
    convert(inst) {
      return ordersSetsPlugin.fromCanonicalExchange(hypergraphPlugin.toCanonicalExchange(inst));
    },
  });
}

if (!structureRegistry.getDirectConverter(TEMPORAL_PLUGIN_ID, HYPERGRAPH_PLUGIN_ID)) {
  structureRegistry.registerConverter(TEMPORAL_PLUGIN_ID, HYPERGRAPH_PLUGIN_ID, {
    label: 'Concurrency Cliques → Hypergraph',
    description: 'Maps each simultaneous sweep-line time slice into a k-ary concurrency hyperedge.',
    lossy: false,
    convert(inst) {
      return hypergraphPlugin.fromCanonicalExchange(temporalPlugin.toCanonicalExchange(inst));
    },
  });
}

if (!structureRegistry.getDirectConverter(HYPERGRAPH_PLUGIN_ID, TEMPORAL_PLUGIN_ID)) {
  structureRegistry.registerConverter(HYPERGRAPH_PLUGIN_ID, TEMPORAL_PLUGIN_ID, {
    label: 'Hyperedge Activity Spans',
    description: 'Projects each vertex’s first-to-last incidence window into an Allen interval schedule.',
    lossy: true,
    convert(inst) {
      return temporalPlugin.fromCanonicalExchange(hypergraphPlugin.toCanonicalExchange(inst));
    },
  });
}

// P8.3 Cross-Structure Converters (Data Cubes <-> Grammar of Graphics <-> Hypergraph)
if (!structureRegistry.getDirectConverter(DATA_CUBES_PLUGIN_ID, GRAMMAR_OF_GRAPHICS_PLUGIN_ID)) {
  structureRegistry.registerConverter(DATA_CUBES_PLUGIN_ID, GRAMMAR_OF_GRAPHICS_PLUGIN_ID, {
    label: 'Melt 3D Cube → ggplot3D',
    description: 'Melts active (X, Y, Z, value) cube cells into a tidy 3D Grammar of Graphics plot.',
    lossy: false,
    convert(inst) {
      return convertDataCubeToGrammarPlot(inst);
    },
  });
}

if (!structureRegistry.getDirectConverter(GRAMMAR_OF_GRAPHICS_PLUGIN_ID, DATA_CUBES_PLUGIN_ID)) {
  structureRegistry.registerConverter(GRAMMAR_OF_GRAPHICS_PLUGIN_ID, DATA_CUBES_PLUGIN_ID, {
    label: '3D Density Binning → Data Cube',
    description: 'Bins plotted 3D observations into a physical 5×5×5 voxel frequency Data Cube.',
    lossy: true,
    convert(inst) {
      return convertGrammarPlotToDataCube(inst, transformDataCube);
    },
  });
}

if (!structureRegistry.getDirectConverter(DATA_CUBES_PLUGIN_ID, HYPERGRAPH_PLUGIN_ID)) {
  structureRegistry.registerConverter(DATA_CUBES_PLUGIN_ID, HYPERGRAPH_PLUGIN_ID, {
    label: 'Mean-Threshold Support → Hypergraph',
    description: 'Extracts above-mean (X, Y) slices as binary incidence hyperedges.',
    lossy: true,
    convert(inst) {
      return hypergraphPlugin.fromCanonicalExchange(dataCubesPlugin.toCanonicalExchange(inst));
    },
  });
}

if (!structureRegistry.getDirectConverter(HYPERGRAPH_PLUGIN_ID, DATA_CUBES_PLUGIN_ID)) {
  structureRegistry.registerConverter(HYPERGRAPH_PLUGIN_ID, DATA_CUBES_PLUGIN_ID, {
    label: 'Incidence Matrix → 3D Tensor Cube',
    description: 'Stacks Incidence M, Row-Degree, and Col-Degree layers along Z in a 3D Data Cube.',
    lossy: false,
    convert(inst) {
      return dataCubesPlugin.fromCanonicalExchange(hypergraphPlugin.toCanonicalExchange(inst));
    },
  });
}

// P8.4 Cross-Structure Converters (Graphs <-> Hypergraphs <-> Trees <-> Polytopes)
if (!structureRegistry.getDirectConverter(GRAPHS_NETWORKS_PLUGIN_ID, HYPERGRAPH_PLUGIN_ID)) {
  structureRegistry.registerConverter(GRAPHS_NETWORKS_PLUGIN_ID, HYPERGRAPH_PLUGIN_ID, {
    label: 'Graph → 2-Uniform Hypergraph',
    description: 'Lifts each graph edge {u, v} losslessly into a 2-ary hyperedge.',
    lossy: false,
    convert(inst) {
      return hypergraphPlugin.fromCanonicalExchange(graphsNetworksPlugin.toCanonicalExchange(inst));
    },
  });
}

if (!structureRegistry.getDirectConverter(HYPERGRAPH_PLUGIN_ID, GRAPHS_NETWORKS_PLUGIN_ID)) {
  structureRegistry.registerConverter(HYPERGRAPH_PLUGIN_ID, GRAPHS_NETWORKS_PLUGIN_ID, {
    label: '2-Section Co-Occurrence Graph',
    description: 'Projects a hypergraph to its weighted 2-section primal graph (vertices sharing a hyperedge).',
    lossy: true,
    convert(inst) {
      return graphsNetworksPlugin.fromCanonicalExchange(hypergraphPlugin.toCanonicalExchange(inst));
    },
  });
}

if (!structureRegistry.getDirectConverter(TREES_FORESTS_PLUGIN_ID, HYPERGRAPH_PLUGIN_ID)) {
  structureRegistry.registerConverter(TREES_FORESTS_PLUGIN_ID, HYPERGRAPH_PLUGIN_ID, {
    label: 'Tree Branches → Hypergraph',
    description: 'Maps each parent-child tree branch into an acyclic 2-uniform hyperedge.',
    lossy: false,
    convert(inst) {
      return hypergraphPlugin.fromCanonicalExchange(treesForestsPlugin.toCanonicalExchange(inst));
    },
  });
}

if (!structureRegistry.getDirectConverter(HYPERGRAPH_PLUGIN_ID, TREES_FORESTS_PLUGIN_ID)) {
  structureRegistry.registerConverter(HYPERGRAPH_PLUGIN_ID, TREES_FORESTS_PLUGIN_ID, {
    label: 'Spanning Forest Extraction',
    description: 'Extracts a maximal acyclic spanning forest across the hypergraph’s 2-section.',
    lossy: true,
    convert(inst) {
      return treesForestsPlugin.fromCanonicalExchange(hypergraphPlugin.toCanonicalExchange(inst));
    },
  });
}

if (!structureRegistry.getDirectConverter(POLYTOPES_PLUGIN_ID, GRAPHS_NETWORKS_PLUGIN_ID)) {
  structureRegistry.registerConverter(POLYTOPES_PLUGIN_ID, GRAPHS_NETWORKS_PLUGIN_ID, {
    label: 'Polytope 1-Skeleton → Graph',
    description: 'Extracts the exact vertex-edge 1-skeleton graph of any 2D/3D/4D/nD polytope.',
    lossy: false,
    convert(inst) {
      return graphsNetworksPlugin.fromCanonicalExchange(polytopesPlugin.toCanonicalExchange(inst));
    },
  });
}

/**
 * Planned pack metadata for upcoming parallel P8.3–P8.4 sprints.
 * Once a worktree registers a live plugin in a category, the UI automatically
 * promotes it from a roadmap slot to an active selectable structure!
 */
export const ROADMAP_STRUCTURE_PACKS = Object.freeze([
  {
    id: 'p8-2-numbers-orders',
    category: 'numbers-orders',
    phase: 'P8.2',
    name: 'Numbers, Orders & Sequences',
    symbol: 'ℚ',
    accent: '#38bdf8',
    summary: 'ℤ, ℚ Stern–Brocot/Farey trees, ℝ continua, ℂ Riemann sphere, Hasse posets & strings.',
  },
  {
    id: 'p8-3-data-cubes',
    category: 'data-cubes',
    phase: 'P8.3',
    name: '3D Data Cubes & Grammar of Graphics',
    symbol: '▦',
    accent: '#34d399',
    summary: '3-indexed tensors, slice/dice/pivot tables & native Three.js Grammar of Graphics.',
  },
  {
    id: 'p8-4-graphs-polytopes',
    category: 'graphs-geometry',
    phase: 'P8.4',
    name: 'Graphs, Trees, Polytopes & Geo',
    symbol: '◈',
    accent: '#c084fc',
    summary: 'Trees/forests, weighted multigraphs, 4D→3D polytope projections & geospatial globes.',
  },
]);

export {
  DATA_CUBES_PLUGIN_ID,
  GEOGRAPHIES_PLUGIN_ID,
  GRAMMAR_OF_GRAPHICS_PLUGIN_ID,
  GRAPHS_NETWORKS_PLUGIN_ID,
  HYPERGRAPH_PLUGIN_ID,
  NUMBERS_PLUGIN_ID,
  ORDERS_SETS_PLUGIN_ID,
  POLYTOPES_PLUGIN_ID,
  SEQUENCES_TEXT_PLUGIN_ID,
  STRUCTURE_CATEGORIES,
  TEMPORAL_PLUGIN_ID,
  TREES_FORESTS_PLUGIN_ID,
  dataCubesPlugin,
  geographiesPlugin,
  grammarOfGraphicsPlugin,
  graphsNetworksPlugin,
  hypergraphPlugin,
  numbersPlugin,
  ordersSetsPlugin,
  polytopesPlugin,
  sequencesTextPlugin,
  structureRegistry,
  temporalPlugin,
  treesForestsPlugin,
};
