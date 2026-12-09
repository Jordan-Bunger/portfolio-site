/**
 * Portfolio Achievement & Progression Service
 *
 * Tracks 50 meaningful achievements across Exploration, Combinatorics, Data & AI,
 * Acoustics, Spacetime, and Mastery. Persisted in localStorage with live pub/sub
 * events for unlock toasts, the [K] Codex popover, and the 3D Hall of Achievements.
 */

import { audioEngine } from './audioEngine.js';
import { getPuzzleProgressSnapshot } from '../data/puzzleLadder.js';

const STORAGE_KEY = 'portfolio_achievements_v1';

export const MAIN_PORTAL_SCENES = new Set([
  'About',
  'Contact',
  'Visitors',
  'Structures',
  'DataAIHub',
  'Games',
]);
export const ALL_SCENES = new Set([
  'Home',
  'About',
  'Contact',
  'Visitors',
  'Structures',
  'DataAIHub',
  'DataAIGroup',
  'DataAITopic',
  'Games',
  'PuzzleHub',
  'Hypergraphs',
  'SoundProof',
  'HypergraphOps',
  'RelationCube',
  'PropertyGallery',
  'Conjectures',
  'VisualProofs',
  'Favorites',
  'SiteAtlas',
  'History',
  'AchievementsHall',
]);

export const ACHIEVEMENT_CATALOG = [
  // Exploration
  {
    id: 'first-portal',
    category: 'Exploration',
    tier: 'common',
    icon: '◈',
    title: 'Portal Walker',
    desc: 'Step through your first 3D portal from the Home pyramid.',
    target: 1,
  },
  {
    id: 'grand-tour',
    category: 'Exploration',
    tier: 'rare',
    icon: '△',
    title: 'Grand Portal Tour',
    desc: 'Visit all 6 primary Home portals: About, Contact, Visitors, Structures, Data & AI & Games.',
    target: 6,
  },
  {
    id: 'deep-explorer',
    category: 'Exploration',
    tier: 'epic',
    icon: '✦',
    title: 'Hypergraph Voyager',
    desc: 'Explore at least 12 interactive 3D scenes across the portfolio.',
    target: 12,
  },
  {
    id: 'time-traveler',
    category: 'Exploration',
    tier: 'common',
    icon: '⇄',
    title: 'Chrono-Navigator',
    desc: 'Traverse your session via the persistent 3D Back/Forward dock or History timeline.',
    target: 1,
  },
  {
    id: 'pipeline-xray',
    category: 'Exploration',
    tier: 'rare',
    icon: '⬡',
    title: '3D Systems Architect',
    desc: 'Inspect the Full-Site 3D Systems Architecture (9V · 6E) uniting Kafka, BigQuery & Cloud Run Gemini.',
    target: 1,
  },
  {
    id: 'hypergraph-ppr-jumper',
    category: 'Exploration',
    tier: 'common',
    icon: '↗',
    title: 'Hypergraph Random Walker',
    desc: 'Follow a 3D Personalized Hypergraph PageRank navigational trail signpost.',
    target: 1,
  },
  {
    id: 'agentic-navigator',
    category: 'Exploration',
    tier: 'rare',
    icon: '⌘',
    title: 'Agentic Pilot',
    desc: 'Pilot the 3D portfolio via the ⌘K Natural-Language Navigator, Persona Tour, or Counterexample Hunter.',
    target: 1,
  },
  {
    id: 'strange-loop',
    category: 'Exploration',
    tier: 'epic',
    icon: '∞',
    title: 'Strange Loop (Droste ∞)',
    desc: 'Dive recursively into jordanbunger.info nested inside its own PROJECTS hyperedge.',
    target: 1,
  },
  {
    id: 'structures-explorer',
    category: 'Exploration',
    tier: 'common',
    icon: '⬡',
    title: 'Structure Cartographer',
    desc: 'Enter the Unified 3D Data Structures Suite (/structures) from the Home apex portal.',
    target: 1,
  },
  {
    id: 'games-hub-visitor',
    category: 'Exploration',
    tier: 'common',
    icon: '◈',
    title: 'Arcade Cartographer',
    desc: 'Enter the 3D Games Hub hypergraph (/games) from the PROJECTS cluster.',
    target: 1,
  },
  {
    id: 'polyglot-explorer',
    category: 'Exploration',
    tier: 'common',
    icon: '🌐',
    title: 'Polyglot Navigator',
    desc: 'Explore the 3D portfolio in another language via the 8-locale switcher.',
    target: 1,
  },
  {
    id: 'spoken-guide',
    category: 'Acoustics',
    tier: 'common',
    icon: '♫',
    title: 'Guided Audio Voyager',
    desc: 'Launch a multilingual Web Speech guided audio tour with automatic ambient ducking.',
    target: 1,
  },
  {
    id: 'holographic-agent',
    category: 'Exploration',
    tier: 'rare',
    icon: '◈',
    title: 'Holographic Envoy',
    desc: 'Summon and converse with the 3D Holographic Live Agent avatar.',
    target: 1,
  },
  {
    id: 'geodesic-chronicler',
    category: 'Exploration',
    tier: 'rare',
    icon: '🌍',
    title: 'Geodesic Chronicler',
    desc: 'Trace at least 3 career stops along the interactive 3D GeoJSON Globe & Timeline.',
    target: 3,
  },
  {
    id: 'constellation-voyager',
    category: 'Exploration',
    tier: 'rare',
    icon: '✦',
    title: 'Constellation Voyager',
    desc: 'Explore at least 5 distinct live 3D structure hubs inside the 25-hub Structures Constellation.',
    target: 5,
  },
  {
    id: 'hall-curator',
    category: 'Exploration',
    tier: 'common',
    icon: '🏛',
    title: 'Hall Curator',
    desc: 'Step inside the Circular 3D Hall of Achievements (/achievements).',
    target: 1,
  },

  // Combinatorics
  {
    id: 'dual-vision',
    category: 'Combinatorics',
    tier: 'common',
    icon: '⊤',
    title: 'Dual Vision (M ↔ Mᵀ)',
    desc: 'Open Side-by-Side T₀ Dual Comparison in the Hypergraph Encyclopedia.',
    target: 1,
  },
  {
    id: 'non-helly-hunter',
    category: 'Combinatorics',
    tier: 'rare',
    icon: '◬',
    title: 'Non-Helly Counterexample',
    desc: 'Inspect a non-Helly hypergraph whose pairwise overlaps leave a hollow triple core.',
    target: 1,
  },
  {
    id: 'venn-master',
    category: 'Combinatorics',
    tier: 'rare',
    icon: '◎',
    title: 'Complete 3-Venn',
    desc: 'Discover the 7-vertex Complete 3-Venn hypergraph covering every non-empty region.',
    target: 1,
  },
  {
    id: 'puzzle-initiate',
    category: 'Combinatorics',
    tier: 'common',
    icon: '▦',
    title: 'Matrix Reconstructor',
    desc: 'Solve your first Hypergraph Puzzle reconstruction stage.',
    target: 1,
  },
  {
    id: 'puzzle-strict',
    category: 'Combinatorics',
    tier: 'epic',
    icon: '❖',
    title: 'Canonical Purist',
    desc: 'Solve a non-empty Puzzle stage under Strict Canonical matching mode.',
    target: 1,
  },
  {
    id: 'puzzle-constellation-master',
    category: 'Combinatorics',
    tier: 'epic',
    icon: '✦',
    title: 'Constellation Architect',
    desc: 'Solve at least 4 stages in the 3D Hypergraph Puzzle Constellation.',
    target: 4,
  },
  {
    id: 'db-alchemist',
    category: 'Combinatorics',
    tier: 'rare',
    icon: '⬢',
    title: 'Hypergraph DB Alchemist',
    desc: 'Ingest and audiovisualize a Hypergraph Database in ℝ³.',
    target: 1,
  },
  {
    id: 'algebra-combiner',
    category: 'Combinatorics',
    tier: 'rare',
    icon: '⊕',
    title: 'Combinatorial Alchemist',
    desc: 'Combine hypergraphs in the Operations Engine.',
    target: 1,
  },
  {
    id: 'witness-illuminator',
    category: 'Combinatorics',
    tier: 'common',
    icon: '✦',
    title: 'Witness Illuminator',
    desc: 'Illuminate a live 3D extremal invariant witness (ν, τ, χ, Aut, or Nerve).',
    target: 1,
  },
  {
    id: 'conjecture-hunter',
    category: 'Combinatorics',
    tier: 'rare',
    icon: '∑',
    title: 'Conjecture Hunter',
    desc: 'Enter the Open Problems & Conjectures Lab to test Frankl, Ryser, or Reconstruction.',
    target: 1,
  },
  {
    id: 'visual-prover',
    category: 'Combinatorics',
    tier: 'rare',
    icon: '∎',
    title: 'Q.E.D. in 3D',
    desc: 'Step through an animated 3D theorem walkthrough in the Visual-Proof Atlas.',
    target: 1,
  },
  {
    id: 'boolean-sieve',
    category: 'Combinatorics',
    tier: 'rare',
    icon: '⊻',
    title: 'Boolean Sieve Architect',
    desc: 'Run a compound Boolean Query Sieve to spawn a custom 3D Property Grid.',
    target: 1,
  },
  {
    id: 'research-exporter',
    category: 'Combinatorics',
    tier: 'common',
    icon: '↗',
    title: 'Research Interop',
    desc: 'Export a hypergraph or query set (TikZ, Sage/HyperNetX, .hgr, JSON, or Deep-Link).',
    target: 1,
  },
  {
    id: 'functorial-alchemist',
    category: 'Combinatorics',
    tier: 'rare',
    icon: 'ℱ',
    title: 'Functorial Alchemist',
    desc: 'Run a Cross-Structure Operation (Dual, Quotient, Nerve, Product) or traverse a typed Relation edge.',
    target: 1,
  },
  {
    id: 'quantum-entangler',
    category: 'Combinatorics',
    tier: 'epic',
    icon: '⚙',
    title: 'Quantum Entangler',
    desc: 'Prepare a maximally entangled 2-Qubit Bell state (S(ρ_A) = 1.000 bits) in Automata & Qubits.',
    target: 1,
  },
  {
    id: 'hyperbolic-voyager',
    category: 'Combinatorics',
    tier: 'rare',
    icon: 'ℍ',
    title: 'Hyperbolic Voyager',
    desc: 'Explore negative-curvature Poincaré disk tilings or the Minkowski hyperboloid ℍ².',
    target: 1,
  },
  {
    id: 'matroid-architect',
    category: 'Combinatorics',
    tier: 'rare',
    icon: '⊞',
    title: 'Matroid Architect',
    desc: 'Inspect a Matroid Base Polytope, RSK Young Tableau, MOLS Latin Square, or Steiner BIBD.',
    target: 1,
  },
  {
    id: 'busy-beaver-halted',
    category: 'Combinatorics',
    tier: 'epic',
    icon: '⊤',
    title: 'Busy Beaver Halted',
    desc: 'Run a Turing Machine to halt or step reverse-mode backpropagation in Turing & Neural Graphs.',
    target: 1,
  },
  {
    id: 'entropy-coder',
    category: 'Combinatorics',
    tier: 'rare',
    icon: 'ℙ',
    title: 'Entropy & Syndrome Coder',
    desc: 'Inspect a Markov stationary simplex, Bayesian causal intervention, or Hamming [7,4] code.',
    target: 1,
  },
  {
    id: 'equilibrium-seeker',
    category: 'Combinatorics',
    tier: 'rare',
    icon: '⚖',
    title: 'Equilibrium Seeker',
    desc: 'Verify Nash Equilibrium, Minimax pruning, or LP Strong Duality in Games & Optimization.',
    target: 1,
  },
  {
    id: 'universal-polymath',
    category: 'Mastery',
    tier: 'epic',
    icon: '✦',
    title: 'Universal Polymath',
    desc: 'Visit at least 10 distinct 3D hubs across the 25-structure Constellation.',
    target: 10,
  },

  // Acoustics & Quasicrystals
  {
    id: 'sonic-duality',
    category: 'Acoustics',
    tier: 'rare',
    icon: '⟳',
    title: 'Time–Pitch Inversion',
    desc: 'Rotate the 3D Acoustic Loom 90° to hear geometric duality (M ↔ Mᵀ).',
    target: 1,
  },
  {
    id: 'scale-explorer',
    category: 'Acoustics',
    tier: 'common',
    icon: '♪',
    title: 'Harmonic Modulator',
    desc: 'Switch the canonical synthesizer to an alternate scale mode (Lydian, Dorian, Harmonic, or Dissonant).',
    target: 1,
  },
  {
    id: 'quasicrystal-keeper',
    category: 'Acoustics',
    tier: 'common',
    icon: '★',
    title: 'Quasicrystal Keeper',
    desc: 'Ignite the 3D Quasicrystal toggle to bookmark a hypergraph.',
    target: 1,
  },
  {
    id: 'synth-deck-dj',
    category: 'Acoustics',
    tier: 'rare',
    icon: '🎛',
    title: '3D Synth Tactician',
    desc: 'Perform live with the 3D Interactive Synth / DJ Deck (Rhythmic grooves or 3D FX pads).',
    target: 1,
  },
  {
    id: 'ai-sound-alchemist',
    category: 'Acoustics',
    tier: 'rare',
    icon: '✦',
    title: 'DSP Prompt Alchemist',
    desc: 'Steer live procedural Web Audio synthesis with a copyright-safe natural-language mood prompt.',
    target: 1,
  },

  // Data & AI Encyclopedia (P9)
  {
    id: 'data-ai-explorer',
    category: 'Data & AI',
    tier: 'common',
    icon: '✦',
    title: 'Neural Lattice Initiate',
    desc: 'Enter the 3D Data & AI Encyclopedia and inspect an interactive step-through topic lab.',
    target: 1,
  },
  {
    id: 'data-ai-master',
    category: 'Data & AI',
    tier: 'rare',
    icon: '◈',
    title: 'Pipeline Architect',
    desc: 'Solve a Predict-the-Output or Fix-the-Pipeline micro-challenge inside the Data & AI Encyclopedia.',
    target: 1,
  },
  {
    id: 'data-ai-loom',
    category: 'Data & AI',
    tier: 'rare',
    icon: '♪',
    title: 'Algorithmic Polyphony',
    desc: 'Project a Data & AI execution trace directly into the 3D Sound Proof Acoustic Loom.',
    target: 1,
  },
  {
    id: 'data-ai-sandbox',
    category: 'Data & AI',
    tier: 'rare',
    icon: '⚡',
    title: 'In-Browser Alchemist',
    desc: 'Execute live SQL or Python directly in the browser via the opt-in DuckDB-WASM or Pyodide sandbox.',
    target: 1,
  },
  {
    id: 'socratic-scholar',
    category: 'Data & AI',
    tier: 'rare',
    icon: '🎓',
    title: 'Socratic Scholar',
    desc: 'Complete an interactive 3D-reactive Agent Tutor quiz in Data & AI or Hypergraphs.',
    target: 1,
  },

  // Spacetime & Aesthetics
  {
    id: 'spacetime-pilot',
    category: 'Spacetime',
    tier: 'rare',
    icon: '✧',
    title: 'Spacetime Pilot',
    desc: 'Manipulate physical time (Freeze/Reverse) and engage Free Fly or Auto-Orbit.',
    target: 2,
  },
  {
    id: 'chameleon',
    category: 'Spacetime',
    tier: 'epic',
    icon: '◐',
    title: 'Aesthetic Chameleon',
    desc: 'Experience at least 5 of the 8 bespoke 3D render aesthetics.',
    target: 5,
  },
  {
    id: 'type-hub-explorer',
    category: 'Combinatorics',
    tier: 'common',
    icon: '◈',
    title: 'Type Hub Cartographer',
    desc: 'Inspect presets, ops, and relations inside at least 3 per-type 3D Structure Hubs (/structures/<type>).',
    target: 3,
  },
  {
    id: 'silicate-initiate',
    category: 'Exploration',
    tier: 'rare',
    icon: '✧',
    title: 'Silicate Initiate',
    desc: 'Complete all 15 one-at-a-time control drills inside the standalone Level 0 Calibration Chamber in Silicate // Underfluid.',
    target: 1,
  },
  {
    id: 'arcade-tactician',
    category: 'Combinatorics',
    tier: 'rare',
    icon: '⚡',
    title: 'Arcade Tactician',
    desc: 'Solve challenges across the Math & CS Arcade (DFA Builder, Game of Life, or Nash Equilibrium Duel).',
    target: 3,
  },
  {
    id: 'daily-gauntlet-runner',
    category: 'Mastery',
    tier: 'epic',
    icon: '🔥',
    title: 'Daily Gauntlet Runner',
    desc: 'Clear the 3-stage UTC Daily Timed Gauntlet (DFA → Cellular → Nash).',
    target: 1,
  },
  {
    id: 'global-cartographer',
    category: 'Exploration',
    tier: 'common',
    icon: '🌎',
    title: 'Global Cartographer',
    desc: 'Explore a visited international destination pin on the expanded About 3D GeoJSON Globe.',
    target: 1,
  },
  {
    id: 'completionist',
    category: 'Mastery',
    tier: 'mythic',
    icon: '♛',
    title: 'Axiom of Completeness',
    desc: 'Unlock 12 or more achievements across the portfolio.',
    target: 12,
  },
];

/**
 * Canonical 1:1 target scene & deep-link query for every achievement so clicking
 * any locked beacon or unlocked trophy in the 3D Hall of Achievements navigates
 * straight to the exact scene where it can be unlocked.
 */
export const ACHIEVEMENT_ROUTE_MAP = Object.freeze({
  'first-portal': { targetScene: 'Home', canonicalQuery: '' },
  'grand-tour': { targetScene: 'Home', canonicalQuery: '' },
  'deep-explorer': { targetScene: 'SiteAtlas', canonicalQuery: '?scene=atlas' },
  'time-traveler': { targetScene: 'History', canonicalQuery: '?scene=history' },
  'pipeline-xray': { targetScene: 'Visitors', canonicalQuery: '?scene=visitors&arch=1' },
  'hypergraph-ppr-jumper': { targetScene: 'Home', canonicalQuery: '' },
  'agentic-navigator': { targetScene: 'Home', canonicalQuery: '' },
  'strange-loop': { targetScene: 'Home', canonicalQuery: '' },
  'structures-explorer': { targetScene: 'Structures', canonicalQuery: '/structures' },
  'games-hub-visitor': { targetScene: 'Games', canonicalQuery: '/games' },
  'polyglot-explorer': { targetScene: 'Home', canonicalQuery: '' },
  'spoken-guide': { targetScene: 'Home', canonicalQuery: '' },
  'holographic-agent': { targetScene: 'Home', canonicalQuery: '' },
  'geodesic-chronicler': { targetScene: 'About', canonicalQuery: '?scene=about' },
  'constellation-voyager': { targetScene: 'Structures', canonicalQuery: '/structures' },
  'hall-curator': { targetScene: 'AchievementsHall', canonicalQuery: '/achievements' },
  'dual-vision': { targetScene: 'Hypergraphs', canonicalQuery: '?scene=hypergraphs&id=e2-overlapping&dual=1' },
  'non-helly-hunter': { targetScene: 'Hypergraphs', canonicalQuery: '?scene=hypergraphs&id=e3-03' },
  'venn-master': { targetScene: 'Hypergraphs', canonicalQuery: '?scene=hypergraphs&id=e3-29' },
  'puzzle-initiate': { targetScene: 'PuzzleHub', canonicalQuery: '/games/puzzles' },
  'puzzle-strict': { targetScene: 'PuzzleHub', canonicalQuery: '/games/puzzles' },
  'puzzle-constellation-master': { targetScene: 'PuzzleHub', canonicalQuery: '/games/puzzles' },
  'db-alchemist': { targetScene: 'Hypergraphs', canonicalQuery: '?scene=hypergraphs' },
  'algebra-combiner': { targetScene: 'HypergraphOps', canonicalQuery: '?scene=ops&op=direct-sum' },
  'witness-illuminator': { targetScene: 'Hypergraphs', canonicalQuery: '?scene=hypergraphs&id=e3-03&witness=tau' },
  'conjecture-hunter': { targetScene: 'Conjectures', canonicalQuery: '?scene=conjectures&conjecture=frankl&preset=bench-fano' },
  'visual-prover': { targetScene: 'VisualProofs', canonicalQuery: '?scene=proofs&proof=berge-gilmore&step=1' },
  'boolean-sieve': { targetScene: 'PropertyGallery', canonicalQuery: '?scene=gallery&query=Helly+AND+NOT+Linear' },
  'research-exporter': { targetScene: 'Hypergraphs', canonicalQuery: '?scene=hypergraphs&id=e3-03' },
  'functorial-alchemist': { targetScene: 'Structures', canonicalQuery: '/structures?type=graphs' },
  'quantum-entangler': { targetScene: 'Structures', canonicalQuery: '/structures?type=automata' },
  'hyperbolic-voyager': { targetScene: 'Structures', canonicalQuery: '/structures?type=hyperbolic-geometry' },
  'matroid-architect': { targetScene: 'Structures', canonicalQuery: '/structures?type=combinatorics-matroids' },
  'busy-beaver-halted': { targetScene: 'Structures', canonicalQuery: '/structures?type=turing-neural' },
  'entropy-coder': { targetScene: 'Structures', canonicalQuery: '/structures?type=stochastic-info' },
  'equilibrium-seeker': { targetScene: 'Structures', canonicalQuery: '/structures?type=games-optimization' },
  'universal-polymath': { targetScene: 'Structures', canonicalQuery: '/structures' },
  'sonic-duality': { targetScene: 'SoundProof', canonicalQuery: '?scene=soundproof' },
  'scale-explorer': { targetScene: 'Hypergraphs', canonicalQuery: '?scene=hypergraphs&id=e2-overlapping' },
  'quasicrystal-keeper': { targetScene: 'Favorites', canonicalQuery: '?scene=favorites' },
  'synth-deck-dj': { targetScene: 'SoundProof', canonicalQuery: '?scene=soundproof' },
  'ai-sound-alchemist': { targetScene: 'SoundProof', canonicalQuery: '?scene=soundproof' },
  'data-ai-explorer': { targetScene: 'DataAIHub', canonicalQuery: '/data-ai' },
  'data-ai-master': { targetScene: 'DataAITopic', canonicalQuery: '/data-ai/sql-query-internals/joins-execution-plans' },
  'data-ai-loom': { targetScene: 'DataAITopic', canonicalQuery: '/data-ai/transformers-attention/scaled-dot-product-attention' },
  'data-ai-sandbox': { targetScene: 'DataAITopic', canonicalQuery: '/data-ai/sql-query-internals/joins-execution-plans?tab=sandbox' },
  'socratic-scholar': { targetScene: 'DataAITopic', canonicalQuery: '/data-ai/transformers-attention/scaled-dot-product-attention' },
  'spacetime-pilot': { targetScene: 'Home', canonicalQuery: '' },
  chameleon: { targetScene: 'Home', canonicalQuery: '' },
  'type-hub-explorer': { targetScene: 'StructureTypeHub', canonicalQuery: '/structures/hypergraph' },
  'silicate-initiate': { targetScene: 'SilicateUnderfluid', canonicalQuery: '/games/silicate-underfluid' },
  'arcade-tactician': { targetScene: 'Arcade', canonicalQuery: '/games/dfa-builder' },
  'daily-gauntlet-runner': { targetScene: 'Arcade', canonicalQuery: '/games/daily-challenge' },
  'global-cartographer': { targetScene: 'About', canonicalQuery: '?scene=about' },
  completionist: { targetScene: 'AchievementsHall', canonicalQuery: '/achievements' },
});

// Enrich every catalog entry in-place with canonical targetScene & canonicalQuery
for (const entry of ACHIEVEMENT_CATALOG) {
  const route = ACHIEVEMENT_ROUTE_MAP[entry.id] || { targetScene: 'Home', canonicalQuery: '' };
  entry.targetScene = route.targetScene;
  entry.canonicalQuery = route.canonicalQuery;
}

const CATALOG_BY_ID = new Map(ACHIEVEMENT_CATALOG.map((a) => [a.id, a]));

function defaultStore() {
  return {
    unlocked: {}, // id -> timestamp
    visitedScenes: [],
    visitedAesthetics: ['midnight'],
    visitedAboutStops: [],
    visitedStructureHubs: [],
    spacetimeFlags: { timeBent: false, modeSwitched: false },
  };
}

function loadStore() {
  try {
    const raw = window.localStorage?.getItem(STORAGE_KEY);
    if (!raw) return defaultStore();
    const parsed = JSON.parse(raw);
    return {
      unlocked: parsed?.unlocked && typeof parsed.unlocked === 'object' ? parsed.unlocked : {},
      visitedScenes: Array.isArray(parsed?.visitedScenes) ? parsed.visitedScenes : [],
      visitedAesthetics: Array.isArray(parsed?.visitedAesthetics) ? parsed.visitedAesthetics : ['midnight'],
      visitedAboutStops: Array.isArray(parsed?.visitedAboutStops) ? parsed.visitedAboutStops : [],
      visitedStructureHubs: Array.isArray(parsed?.visitedStructureHubs) ? parsed.visitedStructureHubs : [],
      spacetimeFlags: {
        timeBent: Boolean(parsed?.spacetimeFlags?.timeBent),
        modeSwitched: Boolean(parsed?.spacetimeFlags?.modeSwitched),
      },
    };
  } catch {
    return defaultStore();
  }
}

function saveStore(store) {
  try {
    window.localStorage?.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Ignore storage errors
  }
}

class AchievementsService {
  constructor() {
    this.store = loadStore();
    this.listeners = new Set();
    this.unlockListeners = new Set();
  }

  subscribe(fn) {
    if (typeof fn !== 'function') return () => {};
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  onUnlock(fn) {
    if (typeof fn !== 'function') return () => {};
    this.unlockListeners.add(fn);
    return () => this.unlockListeners.delete(fn);
  }

  _notifyAll() {
    const snap = this.getSnapshot();
    for (const fn of this.listeners) {
      try {
        fn(snap);
      } catch {
        // Ignore subscriber errors
      }
    }
  }

  _unlock(id) {
    if (!CATALOG_BY_ID.has(id) || this.store.unlocked[id]) return false;
    this.store.unlocked[id] = Date.now();
    saveStore(this.store);

    const def = CATALOG_BY_ID.get(id);
    audioEngine.playAchievementChime(def.tier);

    for (const fn of this.unlockListeners) {
      try {
        fn(def);
      } catch {
        // Ignore toast errors
      }
    }

    // Check mythic completionist threshold
    const unlockedCount = Object.keys(this.store.unlocked).filter((k) => k !== 'completionist').length;
    if (id !== 'completionist' && unlockedCount >= 12 && !this.store.unlocked.completionist) {
      setTimeout(() => this._unlock('completionist'), 550);
    }

    this._notifyAll();
    return true;
  }

  getProgress(id) {
    const def = CATALOG_BY_ID.get(id);
    if (!def) return { current: 0, target: 1 };
    if (this.store.unlocked[id]) return { current: def.target, target: def.target };

    switch (id) {
      case 'grand-tour': {
        const count = this.store.visitedScenes.filter((s) => MAIN_PORTAL_SCENES.has(s)).length;
        return { current: Math.min(count, 6), target: 6 };
      }
      case 'deep-explorer': {
        const count = this.store.visitedScenes.filter((s) => ALL_SCENES.has(s)).length;
        return { current: Math.min(count, 12), target: 12 };
      }
      case 'spacetime-pilot': {
        const count =
          (this.store.spacetimeFlags.timeBent ? 1 : 0) +
          (this.store.spacetimeFlags.modeSwitched ? 1 : 0);
        return { current: count, target: 2 };
      }
      case 'chameleon':
        return { current: Math.min(this.store.visitedAesthetics.length, 5), target: 5 };
      case 'geodesic-chronicler':
        return { current: Math.min(this.store.visitedAboutStops.length, 3), target: 3 };
      case 'constellation-voyager':
        return { current: Math.min((this.store.visitedStructureHubs || []).length, 5), target: 5 };
      case 'puzzle-constellation-master': {
        const solvedCount = getPuzzleProgressSnapshot().solvedCount;
        return { current: Math.min(solvedCount, 4), target: 4 };
      }
      case 'completionist': {
        const count = Object.keys(this.store.unlocked).filter((k) => k !== 'completionist').length;
        return { current: Math.min(count, 12), target: 12 };
      }
      default:
        return { current: 0, target: def.target };
    }
  }

  getSnapshot() {
    const items = ACHIEVEMENT_CATALOG.map((def) => {
      const unlockedAt = this.store.unlocked[def.id] || null;
      const progress = this.getProgress(def.id);
      return {
        ...def,
        unlocked: Boolean(unlockedAt),
        unlockedAt,
        progress,
      };
    });

    const unlockedCount = items.filter((i) => i.unlocked).length;
    const total = items.length;
    return {
      items,
      unlockedCount,
      total,
      percent: Math.round((unlockedCount / Math.max(total, 1)) * 100),
    };
  }

  // --- Domain Event Recorders ---

  recordSceneVisit(sceneName) {
    if (!sceneName) return;
    if (!this.store.visitedScenes.includes(sceneName)) {
      this.store.visitedScenes.push(sceneName);
      saveStore(this.store);
    }

    if (sceneName !== 'Home') {
      this._unlock('first-portal');
    }
    if (sceneName === 'Structures') {
      this._unlock('structures-explorer');
    }
    if (sceneName === 'Games') {
      this._unlock('games-hub-visitor');
    }
    if (sceneName === 'AchievementsHall') {
      this._unlock('hall-curator');
    }

    const mainCount = this.store.visitedScenes.filter((s) => MAIN_PORTAL_SCENES.has(s)).length;
    if (mainCount >= 6) this._unlock('grand-tour');

    const allCount = this.store.visitedScenes.filter((s) => ALL_SCENES.has(s)).length;
    if (allCount >= 12) this._unlock('deep-explorer');

    this._notifyAll();
  }

  recordHistoryNavigation() {
    this._unlock('time-traveler');
  }

  recordVisitors3DArchitecture() {
    this._unlock('pipeline-xray');
  }

  recordHypergraphPPRJump() {
    this._unlock('hypergraph-ppr-jumper');
  }

  recordAgenticNavigation() {
    this._unlock('agentic-navigator');
  }

  recordStrangeLoop() {
    this._unlock('strange-loop');
  }

  recordDualComparison() {
    this._unlock('dual-vision');
  }

  recordHypergraphInspect(hg) {
    if (!hg) return;
    if (hg.properties && hg.properties.isHelly === false) {
      this._unlock('non-helly-hunter');
    }
    if (hg.numEdges === 3 && hg.numVertices === 7) {
      this._unlock('venn-master');
    }
  }

  recordPuzzleSolved({ matchMode = 'isomorphic', numEdges = 0 } = {}) {
    this._unlock('puzzle-initiate');
    if (matchMode === 'strict' && numEdges > 0) {
      this._unlock('puzzle-strict');
    }
    const snap = getPuzzleProgressSnapshot();
    if (snap.solvedCount >= 4) {
      this._unlock('puzzle-constellation-master');
    }
    this._notifyAll();
  }

  recordDatabaseLoad() {
    this._unlock('db-alchemist');
  }

  recordHypergraphOperation() {
    this._unlock('algebra-combiner');
  }

  recordWitnessHighlight() {
    this._unlock('witness-illuminator');
  }

  recordConjectureLab() {
    this._unlock('conjecture-hunter');
  }

  recordVisualProof() {
    this._unlock('visual-prover');
  }

  recordBooleanSieve() {
    this._unlock('boolean-sieve');
  }

  recordResearchExport() {
    this._unlock('research-exporter');
  }

  recordAcousticLoomTranspose() {
    this._unlock('sonic-duality');
  }

  recordScaleChange(scaleType) {
    if (scaleType && scaleType !== 'pentatonic') {
      this._unlock('scale-explorer');
    }
  }

  recordBookmarkAdded() {
    this._unlock('quasicrystal-keeper');
  }

  recordLocaleSwitch(localeCode) {
    if (localeCode && localeCode !== 'en') {
      this._unlock('polyglot-explorer');
    }
  }

  recordSpokenTour() {
    this._unlock('spoken-guide');
  }

  recordHolographicAgent() {
    this._unlock('holographic-agent');
  }

  recordAboutStopVisited(stopId) {
    if (!stopId) return;
    if (!this.store.visitedAboutStops.includes(stopId)) {
      this.store.visitedAboutStops.push(stopId);
      saveStore(this.store);
      if (this.store.visitedAboutStops.length >= 3) {
        this._unlock('geodesic-chronicler');
      }
      this._notifyAll();
    }
  }

  recordAboutVisitedPlace(placeId) {
    if (!placeId) return;
    this._unlock('global-cartographer');
  }

  recordTypeHubVisited(structureId) {
    if (!structureId) return;
    if (!Array.isArray(this.store.visitedTypeHubs)) {
      this.store.visitedTypeHubs = [];
    }
    if (!this.store.visitedTypeHubs.includes(structureId)) {
      this.store.visitedTypeHubs.push(structureId);
      saveStore(this.store);
      if (this.store.visitedTypeHubs.length >= 3) {
        this._unlock('type-hub-explorer');
      }
      this._notifyAll();
    }
  }

  recordSilicateLevel0Complete() {
    this._unlock('silicate-initiate');
  }

  recordArcadeSolve(_mode, snap) {
    if ((snap?.counts?.totalSolved || 0) >= 3) {
      this._unlock('arcade-tactician');
    }
  }

  recordDailyGauntletComplete() {
    this._unlock('daily-gauntlet-runner');
  }

  recordStructureHubVisited(structureId) {
    if (!structureId) return;
    if (!Array.isArray(this.store.visitedStructureHubs)) {
      this.store.visitedStructureHubs = [];
    }
    if (!this.store.visitedStructureHubs.includes(structureId)) {
      this.store.visitedStructureHubs.push(structureId);
      saveStore(this.store);
      if (this.store.visitedStructureHubs.length >= 5) {
        this._unlock('constellation-voyager');
      }
      if (this.store.visitedStructureHubs.length >= 10) {
        this._unlock('universal-polymath');
      }
      this._notifyAll();
    }
  }

  recordWave2Milestone(structureId, instance) {
    if (!structureId) return;
    if (structureId === 'hyperbolic-geometry') {
      this._unlock('hyperbolic-voyager');
    } else if (structureId === 'combinatorics-matroids') {
      this._unlock('matroid-architect');
    } else if (structureId === 'turing-neural') {
      const d = instance?.data;
      if (d?.halted || Number(d?.trainSteps || 0) >= 1 || d?.mode === 'autodiff' || d?.mode === 'attention') {
        this._unlock('busy-beaver-halted');
      }
    } else if (structureId === 'stochastic-info') {
      this._unlock('entropy-coder');
    } else if (structureId === 'games-optimization') {
      this._unlock('equilibrium-seeker');
    }
  }

  recordStructureOperation() {
    this._unlock('functorial-alchemist');
  }

  recordQuantumEntanglement(entropyBits = 0) {
    if (Number(entropyBits) >= 0.99) {
      this._unlock('quantum-entangler');
    }
  }

  recordSynthDeckPlayed() {
    this._unlock('synth-deck-dj');
  }

  recordAiMusicSteered() {
    this._unlock('ai-sound-alchemist');
  }

  recordDataAIVisit(target = 'hub') {
    if (target && target !== 'hub') {
      this._unlock('data-ai-explorer');
    }
  }

  recordDataAIChallengeMastered(snap = null) {
    if (!snap || (snap.totalTierSolves || 0) >= 1) {
      this._unlock('data-ai-master');
    }
  }

  recordDataAILoom() {
    this._unlock('data-ai-loom');
  }

  recordDataAISandboxRun(res = null) {
    if (!res || res.ok) {
      this._unlock('data-ai-sandbox');
    }
  }

  recordAchievementsHallVisit() {
    this._unlock('hall-curator');
  }

  recordAgentTutorQuizCompleted() {
    this._unlock('socratic-scholar');
  }

  recordSpacetimeTimeBend() {
    if (!this.store.spacetimeFlags.timeBent) {
      this.store.spacetimeFlags.timeBent = true;
      saveStore(this.store);
      this._checkSpacetimePilot();
      this._notifyAll();
    }
  }

  recordSpacetimeModeSwitch(mode) {
    if (mode !== 'orbit' && !this.store.spacetimeFlags.modeSwitched) {
      this.store.spacetimeFlags.modeSwitched = true;
      saveStore(this.store);
      this._checkSpacetimePilot();
      this._notifyAll();
    }
  }

  _checkSpacetimePilot() {
    if (this.store.spacetimeFlags.timeBent && this.store.spacetimeFlags.modeSwitched) {
      this._unlock('spacetime-pilot');
    }
  }

  recordAestheticUsed(aestheticId) {
    if (!aestheticId) return;
    if (!this.store.visitedAesthetics.includes(aestheticId)) {
      this.store.visitedAesthetics.push(aestheticId);
      saveStore(this.store);
      if (this.store.visitedAesthetics.length >= 5) {
        this._unlock('chameleon');
      }
      this._notifyAll();
    }
  }

  resetAll() {
    this.store = defaultStore();
    saveStore(this.store);
    this._notifyAll();
  }
}

export const achievements = new AchievementsService();
