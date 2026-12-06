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
import { ALGEBRA_GROUPS_PLUGIN_ID, algebraGroupsPlugin } from './algebraGroupsPlugin.js';
import { ANALYSIS_FIELDS_PLUGIN_ID, analysisFieldsPlugin } from './analysisFieldsPlugin.js';
import { AUTOMATA_COMPUTE_PLUGIN_ID, automataComputePlugin } from './automataComputePlugin.js';
import { CELLULAR_FRACTALS_PLUGIN_ID, cellularFractalsPlugin } from './cellularFractalsPlugin.js';
import {
  COMBINATORICS_MATROIDS_PLUGIN_ID,
  combinatoricsMatroidsPlugin,
} from './combinatoricsMatroidsPlugin.js';
import { CRYPTO_LATTICES_PLUGIN_ID, cryptoLatticesPlugin } from './cryptoLatticesPlugin.js';
import { DATA_CUBES_PLUGIN_ID, dataCubesPlugin, transformDataCube } from './dataCubesPlugin.js';
import {
  GAMES_OPTIMIZATION_PLUGIN_ID,
  gamesOptimizationPlugin,
} from './gamesOptimizationPlugin.js';
import { GEOGRAPHIES_PLUGIN_ID, geographiesPlugin } from './geographiesPlugin.js';
import {
  GRAMMAR_OF_GRAPHICS_PLUGIN_ID,
  convertDataCubeToGrammarPlot,
  convertGrammarPlotToDataCube,
  grammarOfGraphicsPlugin,
} from './grammarOfGraphicsPlugin.js';
import { GRAPHS_NETWORKS_PLUGIN_ID, graphsNetworksPlugin } from './graphsNetworksPlugin.js';
import {
  HYPERBOLIC_GEOMETRY_PLUGIN_ID,
  hyperbolicGeometryPlugin,
} from './hyperbolicGeometryPlugin.js';
import { HYPERGRAPH_PLUGIN_ID, hypergraphPlugin } from './hypergraphPlugin.js';
import { LOGIC_LATTICES_PLUGIN_ID, logicLatticesPlugin } from './logicLatticesPlugin.js';
import { NUMBERS_PLUGIN_ID, numbersPlugin } from './numbersPlugin.js';
import { ORDERS_SETS_PLUGIN_ID, ordersSetsPlugin } from './ordersSetsPlugin.js';
import { POLYTOPES_PLUGIN_ID, polytopesPlugin } from './polytopesPlugin.js';
import { RINGS_CATEGORIES_PLUGIN_ID, ringsCategoriesPlugin } from './ringsCategoriesPlugin.js';
import { SEQUENCES_TEXT_PLUGIN_ID, sequencesTextPlugin } from './sequencesTextPlugin.js';
import {
  SPATIAL_PROBABILISTIC_PLUGIN_ID,
  spatialProbabilisticPlugin,
} from './spatialProbabilisticPlugin.js';
import { STOCHASTIC_INFO_PLUGIN_ID, stochasticInfoPlugin } from './stochasticInfoPlugin.js';
import { TEMPORAL_PLUGIN_ID, temporalPlugin } from './temporalPlugin.js';
import { TOPOLOGY_MANIFOLDS_PLUGIN_ID, topologyManifoldsPlugin } from './topologyManifoldsPlugin.js';
import { TREES_FORESTS_PLUGIN_ID, treesForestsPlugin } from './treesForestsPlugin.js';
import { TURING_NEURAL_PLUGIN_ID, turingNeuralPlugin } from './turingNeuralPlugin.js';

// Register live P8.1–P8.6 Wave 2 structure plugins (25 total; always overwrite for Vite HMR)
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
  algebraGroupsPlugin,
  topologyManifoldsPlugin,
  analysisFieldsPlugin,
  automataComputePlugin,
  ringsCategoriesPlugin,
  hyperbolicGeometryPlugin,
  combinatoricsMatroidsPlugin,
  turingNeuralPlugin,
  stochasticInfoPlugin,
  cellularFractalsPlugin,
  logicLatticesPlugin,
  gamesOptimizationPlugin,
  cryptoLatticesPlugin,
  spatialProbabilisticPlugin,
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

// P8.6 Wave 1 Cross-Structure Converters (Algebra <-> Topology <-> Analysis <-> Automata)
if (!structureRegistry.getDirectConverter(ALGEBRA_GROUPS_PLUGIN_ID, GRAPHS_NETWORKS_PLUGIN_ID)) {
  structureRegistry.registerConverter(ALGEBRA_GROUPS_PLUGIN_ID, GRAPHS_NETWORKS_PLUGIN_ID, {
    label: 'Cayley Graph Functor → Graph',
    description: 'Projects the group’s generator Cayley graph into Directed/Weighted Graphs.',
    lossy: false,
    convert(inst) {
      return graphsNetworksPlugin.fromCanonicalExchange(algebraGroupsPlugin.toCanonicalExchange(inst));
    },
  });
}

if (!structureRegistry.getDirectConverter(ALGEBRA_GROUPS_PLUGIN_ID, HYPERGRAPH_PLUGIN_ID)) {
  structureRegistry.registerConverter(ALGEBRA_GROUPS_PLUGIN_ID, HYPERGRAPH_PLUGIN_ID, {
    label: 'Coset Partition → Hypergraph',
    description: 'Maps left/right subgroup cosets {gH} into a uniform partition hypergraph.',
    lossy: false,
    convert(inst) {
      return hypergraphPlugin.fromCanonicalExchange(algebraGroupsPlugin.toCanonicalExchange(inst));
    },
  });
}

if (!structureRegistry.getDirectConverter(ALGEBRA_GROUPS_PLUGIN_ID, DATA_CUBES_PLUGIN_ID)) {
  structureRegistry.registerConverter(ALGEBRA_GROUPS_PLUGIN_ID, DATA_CUBES_PLUGIN_ID, {
    label: 'Cayley Table → 3D Data Cube',
    description: 'Projects the Cayley multiplication table into a 3D Data Cube.',
    lossy: true,
    convert(inst) {
      return dataCubesPlugin.fromCanonicalExchange(algebraGroupsPlugin.toCanonicalExchange(inst));
    },
  });
}

if (!structureRegistry.getDirectConverter(HYPERGRAPH_PLUGIN_ID, TOPOLOGY_MANIFOLDS_PLUGIN_ID)) {
  structureRegistry.registerConverter(HYPERGRAPH_PLUGIN_ID, TOPOLOGY_MANIFOLDS_PLUGIN_ID, {
    label: 'Nerve / Flag Complex → Topology',
    description: 'Lifts a hypergraph into a 3D Simplicial Complex with exact F₂ Betti numbers.',
    lossy: false,
    convert(inst) {
      return topologyManifoldsPlugin.fromCanonicalExchange(hypergraphPlugin.toCanonicalExchange(inst));
    },
  });
}

if (!structureRegistry.getDirectConverter(TOPOLOGY_MANIFOLDS_PLUGIN_ID, GRAPHS_NETWORKS_PLUGIN_ID)) {
  structureRegistry.registerConverter(TOPOLOGY_MANIFOLDS_PLUGIN_ID, GRAPHS_NETWORKS_PLUGIN_ID, {
    label: 'Simplicial 1-Skeleton → Graph',
    description: 'Extracts the 1-dimensional vertex-edge skeleton of a simplicial complex or manifold.',
    lossy: true,
    convert(inst) {
      return graphsNetworksPlugin.fromCanonicalExchange(topologyManifoldsPlugin.toCanonicalExchange(inst));
    },
  });
}

if (!structureRegistry.getDirectConverter(TOPOLOGY_MANIFOLDS_PLUGIN_ID, HYPERGRAPH_PLUGIN_ID)) {
  structureRegistry.registerConverter(TOPOLOGY_MANIFOLDS_PLUGIN_ID, HYPERGRAPH_PLUGIN_ID, {
    label: 'Simplex Facets → Hypergraph',
    description: 'Maps active 1- and 2-simplices into hyperedges.',
    lossy: false,
    convert(inst) {
      return hypergraphPlugin.fromCanonicalExchange(topologyManifoldsPlugin.toCanonicalExchange(inst));
    },
  });
}

if (!structureRegistry.getDirectConverter(ANALYSIS_FIELDS_PLUGIN_ID, GRAMMAR_OF_GRAPHICS_PLUGIN_ID)) {
  structureRegistry.registerConverter(ANALYSIS_FIELDS_PLUGIN_ID, GRAMMAR_OF_GRAPHICS_PLUGIN_ID, {
    label: 'Sample Analytic Field → ggplot3D',
    description: 'Projects sampled complex surface, Fourier spectrum, or RK4 trajectory into ggplot3D.',
    lossy: true,
    convert(inst) {
      return grammarOfGraphicsPlugin.fromCanonicalExchange(analysisFieldsPlugin.toCanonicalExchange(inst));
    },
  });
}

if (!structureRegistry.getDirectConverter(ANALYSIS_FIELDS_PLUGIN_ID, DATA_CUBES_PLUGIN_ID)) {
  structureRegistry.registerConverter(ANALYSIS_FIELDS_PLUGIN_ID, DATA_CUBES_PLUGIN_ID, {
    label: 'Spectral Tensor → Data Cube',
    description: 'Tensorizes analytic field samples into a 3D voxel cube.',
    lossy: true,
    convert(inst) {
      return dataCubesPlugin.fromCanonicalExchange(analysisFieldsPlugin.toCanonicalExchange(inst));
    },
  });
}

if (!structureRegistry.getDirectConverter(AUTOMATA_COMPUTE_PLUGIN_ID, GRAPHS_NETWORKS_PLUGIN_ID)) {
  structureRegistry.registerConverter(AUTOMATA_COMPUTE_PLUGIN_ID, GRAPHS_NETWORKS_PLUGIN_ID, {
    label: 'Transition Digraph → Graph',
    description: 'Projects automaton state transitions or Petri flow into Directed/Weighted Graphs.',
    lossy: true,
    convert(inst) {
      return graphsNetworksPlugin.fromCanonicalExchange(automataComputePlugin.toCanonicalExchange(inst));
    },
  });
}

if (!structureRegistry.getDirectConverter(AUTOMATA_COMPUTE_PLUGIN_ID, HYPERGRAPH_PLUGIN_ID)) {
  structureRegistry.registerConverter(AUTOMATA_COMPUTE_PLUGIN_ID, HYPERGRAPH_PLUGIN_ID, {
    label: 'Petri / Trace Incidence → Hypergraph',
    description: 'Lifts Petri net transitions or execution traces into a binary incidence hypergraph.',
    lossy: false,
    convert(inst) {
      return hypergraphPlugin.fromCanonicalExchange(automataComputePlugin.toCanonicalExchange(inst));
    },
  });
}

// P8.6 Wave 2 Cross-Structure Converters (all 10 new packs)
const WAVE2_CONVERTERS = [
  [
    RINGS_CATEGORIES_PLUGIN_ID,
    ALGEBRA_GROUPS_PLUGIN_ID,
    'Units / Additive Group Functor',
    'Projects a ring or Galois field onto its underlying group structure.',
    true,
    (inst) => algebraGroupsPlugin.fromCanonicalExchange(ringsCategoriesPlugin.toCanonicalExchange(inst)),
  ],
  [
    RINGS_CATEGORIES_PLUGIN_ID,
    ORDERS_SETS_PLUGIN_ID,
    'Ideal / Morphism Poset → Orders',
    'Projects principal ideals or category reachability into a 3D Hasse poset.',
    true,
    (inst) => ordersSetsPlugin.fromCanonicalExchange(ringsCategoriesPlugin.toCanonicalExchange(inst)),
  ],
  [
    RINGS_CATEGORIES_PLUGIN_ID,
    DATA_CUBES_PLUGIN_ID,
    'Ring / Operator Matrix → 3D Cube',
    'Tensorizes ring multiplication or linear operator entries into a 3D Data Cube.',
    true,
    (inst) => dataCubesPlugin.fromCanonicalExchange(ringsCategoriesPlugin.toCanonicalExchange(inst)),
  ],
  [
    HYPERBOLIC_GEOMETRY_PLUGIN_ID,
    GRAPHS_NETWORKS_PLUGIN_ID,
    'Hyperbolic Tiling Graph → Graph',
    'Extracts the exact tile-adjacency graph of a Poincaré {p, q} tessellation.',
    false,
    (inst) => graphsNetworksPlugin.fromCanonicalExchange(hyperbolicGeometryPlugin.toCanonicalExchange(inst)),
  ],
  [
    HYPERBOLIC_GEOMETRY_PLUGIN_ID,
    NUMBERS_PLUGIN_ID,
    'Farey Boundary Fractions → Numbers ℚ',
    'Projects ideal hyperbolic boundary vertices into the Stern–Brocot / Farey rational tree.',
    true,
    (inst) => numbersPlugin.fromCanonicalExchange(hyperbolicGeometryPlugin.toCanonicalExchange(inst)),
  ],
  [
    COMBINATORICS_MATROIDS_PLUGIN_ID,
    HYPERGRAPH_PLUGIN_ID,
    'Matroid Circuits / Steiner Blocks → Hypergraph',
    'Lifts matroid circuits, bases, or Steiner triple blocks losslessly into a T₀ hypergraph.',
    false,
    (inst) => hypergraphPlugin.fromCanonicalExchange(combinatoricsMatroidsPlugin.toCanonicalExchange(inst)),
  ],
  [
    COMBINATORICS_MATROIDS_PLUGIN_ID,
    ORDERS_SETS_PLUGIN_ID,
    'Young / Flats Lattice → Posets',
    'Projects matroid flats or Young diagram containment into a 3D Hasse poset.',
    true,
    (inst) => ordersSetsPlugin.fromCanonicalExchange(combinatoricsMatroidsPlugin.toCanonicalExchange(inst)),
  ],
  [
    COMBINATORICS_MATROIDS_PLUGIN_ID,
    DATA_CUBES_PLUGIN_ID,
    'Latin / MOLS Matrix → 3D Cube',
    'Lifts Latin squares or base-incidence matrices into a 3D Data Cube.',
    true,
    (inst) => dataCubesPlugin.fromCanonicalExchange(combinatoricsMatroidsPlugin.toCanonicalExchange(inst)),
  ],
  [
    TURING_NEURAL_PLUGIN_ID,
    GRAPHS_NETWORKS_PLUGIN_ID,
    'Compute / Autodiff DAG → Graph',
    'Projects a neural computation graph or Turing state transitions into Directed/Weighted Graphs.',
    false,
    (inst) => graphsNetworksPlugin.fromCanonicalExchange(turingNeuralPlugin.toCanonicalExchange(inst)),
  ],
  [
    TURING_NEURAL_PLUGIN_ID,
    AUTOMATA_COMPUTE_PLUGIN_ID,
    'Control States → Finite Automaton',
    'Projects Turing machine control states into a finite-state automaton trace.',
    true,
    (inst) => automataComputePlugin.fromCanonicalExchange(turingNeuralPlugin.toCanonicalExchange(inst)),
  ],
  [
    TURING_NEURAL_PLUGIN_ID,
    DATA_CUBES_PLUGIN_ID,
    'Attention / Weight Matrix → 3D Cube',
    'Tensorizes self-attention weights or spacetime tape traces into a 3D Data Cube.',
    true,
    (inst) => dataCubesPlugin.fromCanonicalExchange(turingNeuralPlugin.toCanonicalExchange(inst)),
  ],
  [
    STOCHASTIC_INFO_PLUGIN_ID,
    GRAPHS_NETWORKS_PLUGIN_ID,
    'Markov / Causal Network → Graph',
    'Projects Markov chain transitions or Bayesian causal DAG edges into Graphs.',
    false,
    (inst) => graphsNetworksPlugin.fromCanonicalExchange(stochasticInfoPlugin.toCanonicalExchange(inst)),
  ],
  [
    STOCHASTIC_INFO_PLUGIN_ID,
    HYPERGRAPH_PLUGIN_ID,
    'Hamming Parity / Causal Cliques → Hypergraph',
    'Lifts Hamming [7,4] parity checks or causal cliques into a binary incidence hypergraph.',
    false,
    (inst) => hypergraphPlugin.fromCanonicalExchange(stochasticInfoPlugin.toCanonicalExchange(inst)),
  ],
  [
    CELLULAR_FRACTALS_PLUGIN_ID,
    DATA_CUBES_PLUGIN_ID,
    'Spacetime / Fractal Lattice → 3D Cube',
    'Projects cellular automaton generations or fractal occupancy into a 3D Data Cube.',
    true,
    (inst) => dataCubesPlugin.fromCanonicalExchange(cellularFractalsPlugin.toCanonicalExchange(inst)),
  ],
  [
    CELLULAR_FRACTALS_PLUGIN_ID,
    GRAMMAR_OF_GRAPHICS_PLUGIN_ID,
    'Escape-Time / Density → ggplot3D',
    'Projects fractal escape-time heights or CA entropy trajectories into ggplot3D.',
    true,
    (inst) => grammarOfGraphicsPlugin.fromCanonicalExchange(cellularFractalsPlugin.toCanonicalExchange(inst)),
  ],
  [
    LOGIC_LATTICES_PLUGIN_ID,
    HYPERGRAPH_PLUGIN_ID,
    'FCA Formal Context → Hypergraph',
    'Maps Formal Concept Analysis contexts or Boolean atoms losslessly to a hypergraph.',
    false,
    (inst) => hypergraphPlugin.fromCanonicalExchange(logicLatticesPlugin.toCanonicalExchange(inst)),
  ],
  [
    HYPERGRAPH_PLUGIN_ID,
    LOGIC_LATTICES_PLUGIN_ID,
    'Galois Concept Lattice 𝔅(H)',
    'Computes the exact Formal Concept Analysis Galois concept lattice of any hypergraph.',
    false,
    (inst) => logicLatticesPlugin.fromCanonicalExchange(hypergraphPlugin.toCanonicalExchange(inst)),
  ],
  [
    LOGIC_LATTICES_PLUGIN_ID,
    ORDERS_SETS_PLUGIN_ID,
    'Lattice Hasse Diagram → Poset',
    'Forgets algebraic join/meet operations to project any lattice into a Hasse poset.',
    true,
    (inst) => ordersSetsPlugin.fromCanonicalExchange(logicLatticesPlugin.toCanonicalExchange(inst)),
  ],
  [
    GAMES_OPTIMIZATION_PLUGIN_ID,
    HYPERGRAPH_PLUGIN_ID,
    'LP Constraints / Payoff Support → Hypergraph',
    'Projects LP constraint incidence or strategy support into a hypergraph.',
    true,
    (inst) => hypergraphPlugin.fromCanonicalExchange(gamesOptimizationPlugin.toCanonicalExchange(inst)),
  ],
  [
    GAMES_OPTIMIZATION_PLUGIN_ID,
    TREES_FORESTS_PLUGIN_ID,
    'Extensive Game Tree → Trees',
    'Extracts Minimax / Alpha–Beta decision nodes into Trees & Forests.',
    true,
    (inst) => treesForestsPlugin.fromCanonicalExchange(gamesOptimizationPlugin.toCanonicalExchange(inst)),
  ],
  [
    CRYPTO_LATTICES_PLUGIN_ID,
    ALGEBRA_GROUPS_PLUGIN_ID,
    'Elliptic Group Law E(𝔽_p) → Groups',
    'Projects finite-field elliptic curve rational points into Algebraic Groups.',
    true,
    (inst) => algebraGroupsPlugin.fromCanonicalExchange(cryptoLatticesPlugin.toCanonicalExchange(inst)),
  ],
  [
    CRYPTO_LATTICES_PLUGIN_ID,
    GRAPHS_NETWORKS_PLUGIN_ID,
    'Lattice / Quasicrystal Mesh → Graph',
    'Extracts Bravais neighbor bonds or Penrose quasicrystal edges into Graphs.',
    false,
    (inst) => graphsNetworksPlugin.fromCanonicalExchange(cryptoLatticesPlugin.toCanonicalExchange(inst)),
  ],
  [
    SPATIAL_PROBABILISTIC_PLUGIN_ID,
    TREES_FORESTS_PLUGIN_ID,
    'Octree / k-d Hierarchy → Trees',
    'Extracts spatial partition nodes into Trees & Forests.',
    true,
    (inst) => treesForestsPlugin.fromCanonicalExchange(spatialProbabilisticPlugin.toCanonicalExchange(inst)),
  ],
  [
    SPATIAL_PROBABILISTIC_PLUGIN_ID,
    DATA_CUBES_PLUGIN_ID,
    'Spatial Voxels / Bloom Sketch → 3D Cube',
    'Projects octree occupancy or Bloom/HyperLogLog registers into a 3D Data Cube.',
    true,
    (inst) => dataCubesPlugin.fromCanonicalExchange(spatialProbabilisticPlugin.toCanonicalExchange(inst)),
  ],
];

for (const [fromId, toId, label, description, lossy, convert] of WAVE2_CONVERTERS) {
  if (!structureRegistry.getDirectConverter(fromId, toId)) {
    structureRegistry.registerConverter(fromId, toId, { label, description, lossy, convert });
  }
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
  ALGEBRA_GROUPS_PLUGIN_ID,
  ANALYSIS_FIELDS_PLUGIN_ID,
  AUTOMATA_COMPUTE_PLUGIN_ID,
  CELLULAR_FRACTALS_PLUGIN_ID,
  COMBINATORICS_MATROIDS_PLUGIN_ID,
  CRYPTO_LATTICES_PLUGIN_ID,
  DATA_CUBES_PLUGIN_ID,
  GAMES_OPTIMIZATION_PLUGIN_ID,
  GEOGRAPHIES_PLUGIN_ID,
  GRAMMAR_OF_GRAPHICS_PLUGIN_ID,
  GRAPHS_NETWORKS_PLUGIN_ID,
  HYPERBOLIC_GEOMETRY_PLUGIN_ID,
  HYPERGRAPH_PLUGIN_ID,
  LOGIC_LATTICES_PLUGIN_ID,
  NUMBERS_PLUGIN_ID,
  ORDERS_SETS_PLUGIN_ID,
  POLYTOPES_PLUGIN_ID,
  RINGS_CATEGORIES_PLUGIN_ID,
  SEQUENCES_TEXT_PLUGIN_ID,
  SPATIAL_PROBABILISTIC_PLUGIN_ID,
  STOCHASTIC_INFO_PLUGIN_ID,
  STRUCTURE_CATEGORIES,
  TEMPORAL_PLUGIN_ID,
  TOPOLOGY_MANIFOLDS_PLUGIN_ID,
  TREES_FORESTS_PLUGIN_ID,
  TURING_NEURAL_PLUGIN_ID,
  algebraGroupsPlugin,
  analysisFieldsPlugin,
  automataComputePlugin,
  cellularFractalsPlugin,
  combinatoricsMatroidsPlugin,
  cryptoLatticesPlugin,
  dataCubesPlugin,
  gamesOptimizationPlugin,
  geographiesPlugin,
  grammarOfGraphicsPlugin,
  graphsNetworksPlugin,
  hyperbolicGeometryPlugin,
  hypergraphPlugin,
  logicLatticesPlugin,
  numbersPlugin,
  ordersSetsPlugin,
  polytopesPlugin,
  ringsCategoriesPlugin,
  sequencesTextPlugin,
  spatialProbabilisticPlugin,
  stochasticInfoPlugin,
  structureRegistry,
  temporalPlugin,
  topologyManifoldsPlugin,
  treesForestsPlugin,
  turingNeuralPlugin,
};
