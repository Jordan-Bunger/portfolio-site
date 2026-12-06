/**
 * Pure-JS Natural-Language → Canonical Tool / Deep-Link Compiler (LocalSymbolicAgent)
 *
 * Zero-API, sub-millisecond intent compiler powering the ⌘K Command Navigator.
 * Compiles free-text prompts into deterministic tool invocations from `navigatorTools.js`:
 *   - Boolean Sieve queries ("non-helly with high symmetry", "tau > nu and sperner")
 *   - Lissajous / Tempo Curve / Random Mode audio commands ("play 5:4 lissajous on fano")
 *   - Direct navigation to scenes, theorems, conjectures, benchmarks, and catalog words
 *   - Persona Guided Tours ("give me a recruiter tour", "data engineering tour")
 *   - Autonomous Counterexample Hunter ("hunt for a non-konig helly hypergraph")
 */

import { parseBooleanQuery } from './hypergraphQuery.js';
import { NAV_NODES } from './navigationHypergraph.js';
import { compileLocalSoundtrackPrompt } from './soundtrackPatch.js';

export const PERSONA_TOURS = [
  {
    id: 'hiring-manager',
    label: 'Hiring Manager (2-Min Highlights)',
    shortLabel: 'Hiring Tour',
    accent: '#38bdf8',
    description: 'Fast narrative arc across About, Live Kafka Clickstream, 3D Hypergraphs, and Visual Proofs.',
    stops: [
      {
        query: '?scene=about',
        caption: '1/4 · Career, Data & AI engineering stack, and creative systems philosophy.',
      },
      {
        query: '?scene=visitors',
        caption: '2/4 · Live Confluent Kafka → Cloud Run → Firestore & BigQuery real-time clickstream.',
      },
      {
        query: '?scene=hypergraphs&id=e3-03&witness=tau',
        caption: '3/4 · 3D Combinatorial Workbench with live exact hitting-set witness τ(H) & Web Audio.',
      },
      {
        query: '?scene=proofs&proof=berge-gilmore&step=1',
        caption: '4/4 · Animated 3D theorem proofs & 1:1 canonical URL deep-linking.',
      },
    ],
  },
  {
    id: 'data-engineer',
    label: 'Data & Systems Engineer',
    shortLabel: 'Systems Tour',
    accent: '#22d3ee',
    description: 'Streaming architecture, hypergraph database ingestion, GYO join-tree acyclicity & export.',
    stops: [
      {
        query: '?scene=visitors',
        caption: '1/4 · Partitioned Kafka clickstream telemetry with live Firestore hotpath & BigQuery OLAP.',
      },
      {
        query: '?scene=proofs&proof=gyo-acyclicity&step=1',
        caption: '2/4 · Animated Graham–Yu–Özsoyoğlu (GYO) reduction proving relational DB join acyclicity.',
      },
      {
        query: '?scene=gallery&slice=n4-non-konig',
        caption: '3/4 · On-demand 4-edge T₀ hypergraph slicing & generalized 3D relation overlays.',
      },
      {
        query: '?scene=about',
        caption: '4/4 · End-to-end systems engineering background and production stack.',
      },
    ],
  },
  {
    id: 'mathematician',
    label: 'Mathematician (Extremal & Proofs)',
    shortLabel: 'Math Tour',
    accent: '#fbbf24',
    description: 'Berge–Gilmore duality, Fano F₇ integrality gap, Ryser tightness & non-reconstructible twin decks.',
    stops: [
      {
        query: '?scene=proofs&proof=berge-gilmore&step=1',
        caption: '1/4 · Berge–Gilmore Duality: H is Helly ⇔ H* is Conformal (with 2-section clique chords).',
      },
      {
        query: '?scene=proofs&proof=lp-duality-sandwich&step=3',
        caption: '2/4 · LP Duality Sandwich on Fano F₇: ν=1 < ν*=τ*=7/3 < τ=3 (3× integrality gap).',
      },
      {
        query: '?scene=conjectures&conjecture=ryser&preset=bench-pasch',
        caption: '3/4 · Pasch Configuration: exact Ryser-tight 3-partite 3-uniform extremal equality.',
      },
      {
        query: '?scene=conjectures&conjecture=reconstruction&twin=1',
        caption: '4/4 · Verified non-reconstructible twin-deck pair: K₄⁽³⁾ vs K₄⁽³⁾ ∪ {V}.',
      },
    ],
  },
  {
    id: 'creative-tech',
    label: 'Creative Tech (Audio & Shaders)',
    shortLabel: 'Creative Tour',
    accent: '#c084fc',
    description: 'Acoustic Loom time–pitch duality, Lissajous rhythms, 3D Relation Cube & 8 render aesthetics.',
    stops: [
      {
        query: '?scene=soundproof',
        caption: '1/4 · 3D Acoustic Loom: rotate 90° to geometrically hear matrix transposition M ↔ Mᵀ.',
      },
      {
        query: '?scene=hypergraphs&id=e3-29&witness=aut',
        caption: '2/4 · Complete 3-Venn symmetry orbits + try Lissajous harmonic tempo curves!',
      },
      {
        query: '?scene=cube',
        caption: '3/4 · 3D (D/O/S) Relation Cube hypergraph housing all 8 combinatorial classes.',
      },
      {
        query: '?gallery=non-helly&overlay=tertiary',
        caption: '4/4 · 3D Property Grid with animated 3-ary Nerve Complex bundles & Pin-and-Diff.',
      },
    ],
  },
];

export const HUNTER_GOALS = [
  {
    id: 'max-gap',
    label: 'Maximize Integrality Gap (τ / ν)',
    description: 'Searches combinations & mutations for hypergraphs with the widest non-Kőnig gap τ/ν.',
  },
  {
    id: 'helly-unbalanced',
    label: 'Hunt Helly + Non-Balanced',
    description: 'Searches for hypergraphs satisfying Helly yet containing an unbalanced odd incidence cycle.',
  },
  {
    id: 'non-konig-4e',
    label: 'Hunt Minimal Non-Kőnig (|E| = 4)',
    description: 'Finds compact 4-edge non-Kőnig hypergraphs with τ > ν and illuminates both witnesses.',
  },
  {
    id: 'non-2-colorable',
    label: 'Hunt Non-2-Colorable (No Property B)',
    description: 'Searches for hypergraphs with |e| ≥ 2 that defeat every 2-coloring attempt.',
  },
];

/**
 * Compiles a natural-language user prompt into an ordered list of ranked
 * deterministic tool call plans (`{ title, subtitle, toolCalls, confidence }`).
 */
export function compileNaturalLanguagePrompt(rawText) {
  const input = String(rawText || '').trim();
  if (!input) return [];

  const lower = input.toLowerCase();
  const plans = [];

  // 1. Direct formal word match (e.g. "110|011" or "open 110|011|101")
  const wordMatch = input.match(/\b([01]{2,}(?:\|[01]{2,})+)\b/);
  if (wordMatch) {
    const word = wordMatch[1];
    plans.push({
      title: `Inspect Formal Word ${word}`,
      subtitle: 'Opens exact hypergraph in 3D Encyclopedia with canonical URL sync',
      confidence: 0.98,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: `?scene=hypergraphs&word=${word}` } }],
    });
  }

  // 2. Guided Tour intents
  if (/\b(tour|walkthrough|guide me|show me around|recruiter|hiring|overview)\b/.test(lower)) {
    const persona =
      /\b(data|kafka|system|sql|db|backend|pipeline)\b/.test(lower)
        ? 'data-engineer'
        : /\b(math|theorem|proof|extremal|combinator|conjecture)\b/.test(lower)
        ? 'mathematician'
        : /\b(audio|music|shader|creative|lissajous|aesthetic)\b/.test(lower)
        ? 'creative-tech'
        : 'hiring-manager';
    const meta = PERSONA_TOURS.find((t) => t.id === persona);
    plans.push({
      title: `Start ${meta.label}`,
      subtitle: meta.description,
      confidence: 0.94,
      toolCalls: [{ name: 'start_guided_tour', args: { personaId: persona } }],
    });
  }

  // 2b. 3D Site Atlas & Living Docs intents
  if (/\b(atlas|roadmap|site\s*map|living\s*docs?|past.*present.*future|what does this site do|feature\s*map)\b/.test(lower)) {
    const filterParam = /\b(future|planned|backlog|upcoming|next)\b/.test(lower)
      ? '&filter=future'
      : /\b(active|sprint|present|in flight)\b/.test(lower)
      ? '&filter=active'
      : /\b(shipped|past|live)\b/.test(lower)
      ? '&filter=shipped'
      : '';
    plans.push({
      title: 'Open 3D Site Atlas & Living Docs',
      subtitle: 'Explore Past · Present · Future milestones in 3D and teleport live to any scene',
      confidence: 0.96,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: `?scene=atlas${filterParam}` } }],
    });
  }

  // 3. Autonomous Counterexample Hunter intents
  if (/\b(hunt|search for|find a counterexample|evolve|optimize|maximize)\b/.test(lower)) {
    const goalId =
      /\b(unbalanced|odd cycle|balanced)\b/.test(lower)
        ? 'helly-unbalanced'
        : /\b(2[-\s]?color\w*|two[-\s]?color\w*|property b|chromatic)\b/.test(lower)
        ? 'non-2-colorable'
        : /\b(4[-\s]?edge|4e|four)\b/.test(lower)
        ? 'non-konig-4e'
        : 'max-gap';
    const goal = HUNTER_GOALS.find((g) => g.id === goalId);
    plans.push({
      title: `Run Agent: ${goal.label}`,
      subtitle: goal.description,
      confidence: 0.92,
      toolCalls: [{ name: 'hunt_counterexample', args: { goalId } }],
    });
  }

  // 4. Audio / Lissajous / Random Mode intents
  const hasAudioIntent = /\b(play|lissajous|random mode|poisson|geometric|zipf|accelerando|ritardando|bouncing|rubato|sound|rhythm|music)\b/.test(
    lower
  );
  if (hasAudioIntent) {
    const calls = [];
    let descParts = [];

    // Optional target specimen (e.g., "on fano", "on triangle", "on venn")
    if (/\bfano\b/.test(lower)) {
      calls.push({
        name: 'navigate',
        args: { canonicalQuery: '?scene=conjectures&conjecture=frankl&preset=bench-fano' },
      });
    } else if (/\b(soundproof|loom)\b/.test(lower)) {
      calls.push({ name: 'navigate', args: { canonicalQuery: '?scene=soundproof' } });
    } else {
      calls.push({ name: 'navigate', args: { canonicalQuery: '?scene=hypergraphs' } });
    }

    const audioPatch = {};
    if (/\blissajous\b/.test(lower)) {
      audioPatch.spacingMode = 'lissajous';
      const ratio = lower.match(/\b([1-9])\s*[:/]\s*([1-9])\b/);
      if (ratio) {
        audioPatch.lissajousA = Number(ratio[1]);
        audioPatch.lissajousB = Number(ratio[2]);
      }
      descParts.push(`Lissajous ${audioPatch.lissajousA || 3}:${audioPatch.lissajousB || 2}`);
    } else if (/\baccelerando|speed up\b/.test(lower)) {
      audioPatch.spacingMode = 'accelerando';
      descParts.push('Accelerando curve');
    } else if (/\britardando|slow down\b/.test(lower)) {
      audioPatch.spacingMode = 'ritardando';
      descParts.push('Ritardando curve');
    } else if (/\bbouncing|bounce\b/.test(lower)) {
      audioPatch.spacingMode = 'bouncing-ball';
      descParts.push('Bouncing Ball curve');
    } else if (/\bexponential\b/.test(lower)) {
      audioPatch.spacingMode = 'exponential';
      descParts.push('Exponential spacing');
    } else if (/\blog.?normal|rubato\b/.test(lower)) {
      audioPatch.spacingMode = 'lognormal';
      descParts.push('Log-Normal rubato');
    } else if (/\bpareto\b/.test(lower)) {
      audioPatch.spacingMode = 'pareto';
      descParts.push('Pareto bursts');
    }

    if (Object.keys(audioPatch).length > 0) {
      calls.push({ name: 'configure_audio', args: { ...audioPatch, startPlaying: true } });
    }

    const distMatch = lower.match(/\b(poisson|geometric|uniform|binomial|zipf|fixed)\b/);
    if (/\brandom\b/.test(lower) || distMatch) {
      const distType = distMatch ? distMatch[1] : 'poisson';
      calls.push({
        name: 'configure_random_mode',
        args: { enabled: true, distType },
      });
      descParts.push(`Random Mode (N ~ ${distType})`);
    } else if (Object.keys(audioPatch).length === 0) {
      calls.push({ name: 'configure_audio', args: { startPlaying: true } });
      descParts.push('Start canonical audio');
    }

    plans.push({
      title: `Configure Sound: ${descParts.join(' + ')}`,
      subtitle: 'Live-steers Web Audio synthesizer & opens Encyclopedia controls',
      confidence: 0.91,
      toolCalls: calls,
    });
  }

  // 5. Explicit Boolean Query or Natural-Language → Boolean Sieve synthesis
  const directParse = parseBooleanQuery(input);
  if (
    directParse.ok &&
    /\b(AND|OR|NOT|tau|nu|Helly|Conformal|Sperner|Linear|Konig|Balanced|Acyclic|PropertyB|Aut)\b/i.test(input) &&
    input.length >= 4
  ) {
    plans.push({
      title: `Run Boolean Sieve: ${input}`,
      subtitle: 'Spawns custom 3D Property Grid with full 3D Relation Overlays',
      confidence: 0.95,
      toolCalls: [{ name: 'run_boolean_sieve', args: { query: input } }],
    });
  } else {
    // Synthesize Boolean query from natural-language descriptors
    const clauses = [];
    if (/\bnon[-\s]?helly\b/.test(lower)) clauses.push('NOT Helly');
    else if (/\bhelly\b/.test(lower)) clauses.push('Helly');
    if (/\bnon[-\s]?linear\b/.test(lower)) clauses.push('NOT Linear');
    else if (/\blinear\b/.test(lower)) clauses.push('Linear');
    if (/\bnon[-\s]?sperner\b/.test(lower)) clauses.push('NOT Sperner');
    else if (/\bsperner|antichain\b/.test(lower)) clauses.push('Sperner');
    if (/\bnon[-\s]?k[oö]nig\b/.test(lower)) clauses.push('tau > nu');
    else if (/\bk[oö]nig\b/.test(lower)) clauses.push('Konig');
    if (/\bunbalanced|non[-\s]?balanced\b/.test(lower)) clauses.push('NOT Balanced');
    else if (/\bbalanced\b/.test(lower)) clauses.push('Balanced');
    if (/\bacyclic|gyo|hypertree\b/.test(lower)) clauses.push('Acyclic');
    if (/\bself[-\s]?dual\b/.test(lower)) clauses.push('SelfDual');
    if (/\bhigh symmetry|symmetric|automorphism\b/.test(lower)) clauses.push('|Aut(H)| >= 6');
    if (/\bproperty b|2[-\s]?colorable\b/.test(lower)) clauses.push('PropertyB');
    if (/\bhollow|loop|betti\b/.test(lower)) clauses.push('b1 > 0');

    if (clauses.length >= 2 || (clauses.length === 1 && /\b(show|filter|sieve|grid|all|list)\b/.test(lower))) {
      const synthesized = clauses.join(' AND ');
      plans.push({
        title: `Boolean Sieve: ${synthesized}`,
        subtitle: 'Compiled from natural language → custom 3D Property Grid',
        confidence: 0.88,
        toolCalls: [{ name: 'run_boolean_sieve', args: { query: synthesized } }],
      });
    }
  }

  // 5b. Direct Structures Hub, P8.6 Wave 1 & Wave 2 Math/Compute, P8.3 Data Cubes/ggplot3D, P8.4 Trees/Graphs/Polytopes/Geo & Games intents
  if (/\b(galois|finite\s*field|gf\(?[0-9]|modular\s*ring|z\/n|frobenius|commutative\s*square|natural\s*transformation|category\s*theory|functors?|svd\s*ellipsoid|vector\s*space|linear\s*operator)\b/.test(lower)) {
    plans.push({
      title: 'Open Rings, Fields, Vector Spaces & Categories',
      subtitle: 'Modular rings ℤ/nℤ, Galois fields 𝔽_p/𝔽_{p^k}, ℝ³ SVD ellipsoids & commutative categories (/structures?type=rings-categories)',
      confidence: 0.96,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/structures?type=rings-categories' } }],
    });
  } else if (/\b(hyperbolic|poincar[eé]|non[\s-]?euclidean|hyperboloid|minkowski|horocycle|ford\s*circle|gauss[\s-]?bonnet|\{7,\s*3\}|\{5,\s*4\})\b/.test(lower)) {
    plans.push({
      title: 'Open Non-Euclidean & Hyperbolic Geometry',
      subtitle: 'Poincaré disk {p,q} tilings, Minkowski hyperboloid ℍ², Möbius pans & curvature comparator (/structures?type=hyperbolic-geometry)',
      confidence: 0.96,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/structures?type=hyperbolic-geometry' } }],
    });
  } else if (/\b(matroids?|young\s*tableaux?|hook[\s-]?length|robinson[\s-]?schensted|rsk|latin\s*squares?|mols|graeco[\s-]?latin|steiner\s*triple|bibd|block\s*designs?|hypersimplex)\b/.test(lower)) {
    plans.push({
      title: 'Open Matroids, Young Tableaux & Block Designs',
      subtitle: 'Graphic/Fano/Uniform matroids, RSK Young tableaux, MOLS Latin squares & Steiner BIBDs (/structures?type=combinatorics-matroids)',
      confidence: 0.96,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/structures?type=combinatorics-matroids' } }],
    });
  } else if (/\b(turing\s*machine|busy\s*beaver|bb\(3\)|binary\s*incrementer|palindrome\s*tm|backprop\w*|neural\s*(?:graph|network|mlp)|autodiff|self[\s-]?attention|attention\s*head|transformer\s*head)\b/.test(lower)) {
    plans.push({
      title: 'Open Turing Machines & Neural Computation Graphs',
      subtitle: 'Busy Beaver BB(3), step-through Turing tapes, XOR backprop, self-attention & reverse-mode autodiff (/structures?type=turing-neural)',
      confidence: 0.96,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/structures?type=turing-neural' } }],
    });
  } else if (/\b(markov\s*chain|stationary\s*(?:distribution|simplex)|absorbing\s*chain|gambler'?s?\s*ruin|bayesian|causal\s*dag|do[\s-]?calculus|shannon\s*entropy|kl[\s-]?divergence|hamming|syndrome\s*cube|p[oó]lya\s*walk|random\s*walk)\b/.test(lower)) {
    plans.push({
      title: 'Open Probability, Markov Chains & Information Theory',
      subtitle: 'Markov simplex Δ², Bayesian do-calculus, Shannon/KL entropy, Hamming [7,4] codes & Pólya walks (/structures?type=stochastic-info)',
      confidence: 0.96,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/structures?type=stochastic-info' } }],
    });
  } else if (/\b(cellular\s*automat\w*|wolfram|rule\s*(?:30|90|110|184)|game\s*of\s*life|conway|menger\s*sponge|sierpi[nń]ski|l[\s-]?systems?|fractals?|julia\s*set|mandelbrot|hausdorff)\b/.test(lower)) {
    plans.push({
      title: 'Open Cellular Automata, L-Systems & Fractals',
      subtitle: 'Wolfram 1D CA towers, 3D Game of Life stacks, Menger/Sierpiński fractals, L-systems & Julia terrain (/structures?type=cellular-fractals)',
      confidence: 0.96,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/structures?type=cellular-fractals' } }],
    });
  } else if (/\b(boolean\s*algebra|heyting|intuitionistic|birkhoff|modular\s*lattice|concept\s*lattice|formal\s*concept|fca|galois\s*lattice|lambda\s*calculus|ski\s*combinator|beta[\s-]?reduction|church\s*numeral)\b/.test(lower)) {
    plans.push({
      title: 'Open Logic, Lattices & Lambda Calculus',
      subtitle: 'Boolean/Heyting algebras, M₃/N₅ Birkhoff witnesses, FCA Galois lattices & λ-calculus β-reduction (/structures?type=logic-lattices)',
      confidence: 0.96,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/structures?type=logic-lattices' } }],
    });
  } else if (/\b(game\s*theory|nash\s*equilibri\w*|prisoner'?s?\s*dilemma|replicator\s*dynamics|minimax|alpha[\s-]?beta|simplex\s*(?:pivot|lp)|linear\s*program\w*|primal[\s-]?dual|strong\s*duality)\b/.test(lower)) {
    plans.push({
      title: 'Open Game Theory & LP Optimization Polytopes',
      subtitle: 'Nash equilibria, RPS replicator dynamics on Δ², Minimax/Alpha–Beta trees & 3D LP Simplex polytopes (/structures?type=games-optimization)',
      confidence: 0.96,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/structures?type=games-optimization' } }],
    });
  } else if (/\b(elliptic\s*curve|ecdlp|hasse\s*bound|lll\s*(?:lattice|reduction)|gauss\s*reduction|bravais|wigner[\s-]?seitz|voronoi\s*cell|brillouin|penrose|cut[\s-]?and[\s-]?project|point\s*lattice)\b/.test(lower)) {
    plans.push({
      title: 'Open Elliptic Curves & Euclidean Point Lattices',
      subtitle: 'Real & finite-field E(𝔽_p) chord-tangent addition, LLL lattice reduction, Bravais cells & Penrose quasicrystals (/structures?type=crypto-lattices)',
      confidence: 0.96,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/structures?type=crypto-lattices' } }],
    });
  } else if (/\b(octree|k[\s-]?d\s*tree|skip\s*list|bloom\s*filter|hyperloglog|count[\s-]?min|spatial\s*index|range\s*query|probabilistic\s*data\s*structure)\b/.test(lower)) {
    plans.push({
      title: 'Open Spatial & Probabilistic CS Data Structures',
      subtitle: '3D Octrees & k-d Trees with range queries, Skip Lists, Bloom Filters & HyperLogLog sketches (/structures?type=spatial-probabilistic)',
      confidence: 0.96,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/structures?type=spatial-probabilistic' } }],
    });
  } else if (/\b(cayley|quaternion|q_?8|dihedral|cyclic\s*group|finite\s*group|symmetric\s*group|cosets?|subgroups?|permutohedron|alternating\s*group)\b/.test(lower)) {
    plans.push({
      title: 'Open Algebraic Groups & 3D Cayley Graphs',
      subtitle: 'Finite groups (ℤₙ, Dₙ, S₃, S₄, A₄, Q₈), 3D Cayley tables & coset partitioning (/structures?type=algebra-groups)',
      confidence: 0.96,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/structures?type=algebra-groups' } }],
    });
  } else if (/\b(vietoris|rips|c[eě]ch|simplicial|klein\s*bottle|m[oö]bius|torus\s*knot|trefoil|manifolds?|persistent\s*homology)\b/.test(lower)) {
    plans.push({
      title: 'Open Topological Complexes & Manifolds',
      subtitle: 'Vietoris–Rips & Čech filtrations with live ε Betti numbers, Torus, Möbius, Klein & Knots (/structures?type=topology-manifolds)',
      confidence: 0.96,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/structures?type=topology-manifolds' } }],
    });
  } else if (/\b(domain\s*coloring|riemann\s*surface|fourier|wavelet|morlet|vector\s*field|r[oö]ssler|phase\s*portrait|complex\s*function)\b/.test(lower)) {
    plans.push({
      title: 'Open Analytic & Spectral 3D Fields',
      subtitle: 'Complex domain coloring w=f(z), 3D Fourier/Wavelet waterfalls & RK4 ODE vector fields (/structures?type=analysis-fields)',
      confidence: 0.96,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/structures?type=analysis-fields' } }],
    });
  } else if (/\b(automata|automaton|dfa|nfa|petri\s*net|bloch\s*sphere|quantum\s*(?:circuit|gate)|qubits?|bell\s*state|cnot|hadamard)\b/.test(lower)) {
    plans.push({
      title: 'Open Computational Automata & Quantum Bloch',
      subtitle: 'Interactive DFA/NFA step-through, Petri Net token firing & Bloch Sphere circuits (/structures?type=automata-compute)',
      confidence: 0.96,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/structures?type=automata-compute' } }],
    });
  } else if (/\b(tesseract|24[\s-]?cell|16[\s-]?cell|polytope|platonic|4d\s*cube|hypercube|dodecahedron)\b/.test(lower)) {
    plans.push({
      title: 'Open 4D Polytopes & Platonic Solids',
      subtitle: 'Interactive 4D→3D Tesseract, 24-Cell, 16-Cell & Platonic solids (/structures?type=polytopes-geometry)',
      confidence: 0.96,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/structures?type=polytopes-geometry' } }],
    });
  } else if (/\b(geograph|geodesic|3d\s*globe|world\s*cities|great[\s-]?circle|fiber\s*cables?|equirectangular)\b/.test(lower)) {
    plans.push({
      title: 'Open 3D Geographies & Geodesic Globe',
      subtitle: 'Interactive 3D Earth globe with great-circle routes & spherical meshes (/structures?type=geographies)',
      confidence: 0.96,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/structures?type=geographies' } }],
    });
  } else if (/\b(prefix\s*trie|binary\s*search\s*tree|avl\s*tree|cayley\s*forest|trees?\s*and\s*forests?|min[\s-]?heap)\b/.test(lower)) {
    plans.push({
      title: 'Open 3D Trees & Forests',
      subtitle: 'Balanced BSTs, live editable Prefix Tries, Heaps & Cayley Forests (/structures?type=trees-forests)',
      confidence: 0.96,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/structures?type=trees-forests' } }],
    });
  } else if (/\b(petersen|dijkstra|kruskal|konigsberg|multigraph|small[\s-]?world|weighted\s*graph)\b/.test(lower)) {
    plans.push({
      title: 'Open Directed, Weighted & Multigraphs',
      subtitle: 'Dijkstra Shortest Path, Kruskal MST, PageRank & Königsberg bridges (/structures?type=graphs-networks)',
      confidence: 0.96,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/structures?type=graphs-networks' } }],
    });
  } else if (/\b(ggplot|grammar\s*of\s*graphics|lorenz|volcano\s*surface|facet_wrap|3d\s*scatter|3d\s*plot)\b/.test(lower)) {
    plans.push({
      title: 'Open 3D Grammar of Graphics (ggplot3D)',
      subtitle: 'Declarative 3D scatter, path, surface, bar, text & facet_wrap plotting (/structures?type=grammar-of-graphics)',
      confidence: 0.96,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/structures?type=grammar-of-graphics' } }],
    });
  } else if (/\b(data\s*cubes?|olap|3d\s*spreadsheet|tensor\s*field|slice\s*and\s*dice|star\s*schema\s*cube)\b/.test(lower)) {
    plans.push({
      title: 'Open 3D Data Cubes & Tensors',
      subtitle: 'Physical 3-indexed X×Y×Z data cubes with Slice, Dice, Pivot & Roll-Up (/structures?type=data-cubes)',
      confidence: 0.96,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/structures?type=data-cubes' } }],
    });
  } else if (/\b(data\s*structures?|structures?\s*(?:suite|lab|registry|hub)|open\s*structures?|^\/?structures?$|^\/?science$)\b/.test(lower)) {
    plans.push({
      title: 'Open 3D Data Structures Suite',
      subtitle: 'Pluggable 3D audiovisualization laboratory, Canonical Soundproofs & interop (/structures)',
      confidence: 0.95,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/structures' } }],
    });
  } else if (/\b(puzzle\s*hub|puzzle\s*constellation|play\s*puzzles?|hypergraph\s*puzzles?)\b/.test(lower)) {
    plans.push({
      title: 'Open 3D Puzzle Constellation',
      subtitle: '12-stage 3D Hypergraph Reconstruction ladder across 4 complexity tiers',
      confidence: 0.94,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/games/puzzles' } }],
    });
  } else if (/\b(games?\s*hub|arcade|playable|open\s*games?|^games?$)\b/.test(lower)) {
    plans.push({
      title: 'Open 3D Games Hub',
      subtitle: 'Playable 3D hypergraph puzzles & interactive projects hub (/games)',
      confidence: 0.94,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/games' } }],
    });
  }

  // 5c. P7.2 Copyright-Safe Soundtrack / 3D Synth / DJ Deck steering intents
  const isDeckMusicIntent =
    /\b(soundtrack|dj\s*deck|synth\s*deck|synthwave|retrowave|cyberpunk|lo[\s-]?fi|deep\s*house|breakbeat|techno|acid|euclidean|halftime|chillhop|rainy\s*night|ambient\s*(?:music|pad|mode)|steer\s*(?:music|soundtrack|audio|synth)|make\s*(?:the\s*)?music|follow\s*scene)\b/.test(
      lower
    ) ||
    (/\b(music|beats?|groove|tempo|bpm)\b/.test(lower) &&
      !/\b(lissajous|poisson|zipf|binomial|geometric|random\s*mode|hypergraph)\b/.test(lower));

  if (isDeckMusicIntent) {
    const compiled = compileLocalSoundtrackPrompt(input);
    const p = compiled.patch;
    plans.push({
      title: `Steer 3D Synth Deck: ${p.label}`,
      subtitle: `${p.mode === 'rhythmic' ? `${p.bpm} BPM · ${p.groove}` : 'Ambient'} · ${p.rootNote} ${p.scale} (Copyright-Safe DSP Patch)`,
      confidence: 0.95,
      toolCalls: [{ name: 'steer_soundtrack', args: { ...p, openDeck: true } }],
    });
  }

  // 6. Fuzzy keyword match across all canonical NAV_NODES
  const words = lower.split(/[^a-z0-9]+/).filter((w) => w.length >= 2);
  for (const node of NAV_NODES) {
    const haystack = `${node.title} ${node.shortDesc} ${node.tags.join(' ')}`.toLowerCase();
    let hits = 0;
    for (const w of words) {
      if (haystack.includes(w)) hits += 1;
    }
    if (hits > 0) {
      const score = Math.min(0.9, 0.4 + (hits / Math.max(1, words.length)) * 0.48);
      plans.push({
        title: `Go to ${node.title}`,
        subtitle: node.shortDesc,
        confidence: Number(score.toFixed(2)),
        toolCalls: [{ name: 'navigate', args: { canonicalQuery: node.query } }],
      });
    }
  }

  // Deduplicate by title and sort by descending confidence
  const seen = new Set();
  const unique = [];
  plans.sort((a, b) => b.confidence - a.confidence);
  for (const p of plans) {
    if (seen.has(p.title)) continue;
    seen.add(p.title);
    unique.push(p);
    if (unique.length >= 6) break;
  }
  return unique;
}
