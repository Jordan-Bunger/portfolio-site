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
    label: 'Hiring Manager (Full Highlights)',
    shortLabel: 'Hiring Tour',
    accent: '#38bdf8',
    description: 'Fast narrative arc across About GeoJSON Globe, Data & AI Encyclopedia, 9V·6E Architecture, Structures, and Achievements Hall.',
    stops: [
      {
        query: '?scene=about',
        caption: '1/5 · Interactive 3D GeoJSON career globe, Data & AI engineering stack, and creative systems.',
      },
      {
        query: '/data-ai/sql-query-internals/joins-execution-plans',
        caption: '2/5 · 3D Data & AI Encyclopedia (84 executable DuckDB/Pyodide labs across 14 groups).',
      },
      {
        query: '?scene=visitors&arch=1',
        caption: '3/5 · Live 9V·6E 3D Systems Architecture: Confluent Kafka → Cloud Run → Firestore, BigQuery & Gemini.',
      },
      {
        query: '/structures',
        caption: '4/5 · Unified 25-Hub 3D Data Structures Constellation with Canonical Soundproofs & Cross-Structure Ops.',
      },
      {
        query: '/achievements',
        caption: '5/5 · Circular 3D Hall of Achievements with 1-click teleport to every interactive milestone.',
      },
    ],
  },
  {
    id: 'data-engineer',
    label: 'Data & Systems Engineer',
    shortLabel: 'Systems Tour',
    accent: '#22d3ee',
    description: 'Full-site clickstream architecture, Data & AI SQL/Streaming labs, GYO join acyclicity & 3D Data Cubes.',
    stops: [
      {
        query: '?scene=visitors&arch=1',
        caption: '1/5 · Full-Site 9V·6E Kafka → Cloud Run → Firestore & BigQuery architecture + sqlglot AST guardrails.',
      },
      {
        query: '/data-ai/streaming-pipelines',
        caption: '2/5 · Streaming & Event Pipelines: Kafka partitions, watermarks, windows, exactly-once & CDC Outbox.',
      },
      {
        query: '/structures?type=data-cubes',
        caption: '3/5 · Physical 3-indexed OLAP Data Cubes with live Pivot, Slice, Dice & Roll-Up.',
      },
      {
        query: '?scene=proofs&proof=gyo-acyclicity&step=1',
        caption: '4/5 · Animated Graham–Yu–Özsoyoğlu (GYO) reduction proving relational DB join acyclicity.',
      },
      {
        query: '?scene=about',
        caption: '5/5 · End-to-end Data & AI systems engineering career and production stack.',
      },
    ],
  },
  {
    id: 'mathematician',
    label: 'Mathematician (Extremal & Proofs)',
    shortLabel: 'Math Tour',
    accent: '#fbbf24',
    description: '25-hub Structures Suite, Berge–Gilmore duality, Fano F₇ integrality gap, Ryser tightness & twin decks.',
    stops: [
      {
        query: '/structures?type=topology',
        caption: '1/5 · Vietoris–Rips simplicial filtrations, live ε Betti numbers & non-orientable manifolds.',
      },
      {
        query: '?scene=proofs&proof=berge-gilmore&step=1',
        caption: '2/5 · Berge–Gilmore Duality: H is Helly ⇔ H* is Conformal (with 2-section clique chords).',
      },
      {
        query: '?scene=proofs&proof=lp-duality-sandwich&step=3',
        caption: '3/5 · LP Duality Sandwich on Fano F₇: ν=1 < ν*=τ*=7/3 < τ=3 (3× integrality gap).',
      },
      {
        query: '?scene=conjectures&conjecture=ryser&preset=bench-pasch',
        caption: '4/5 · Pasch Configuration: exact Ryser-tight 3-partite 3-uniform extremal equality.',
      },
      {
        query: '?scene=conjectures&conjecture=reconstruction&twin=1',
        caption: '5/5 · Verified non-reconstructible twin-deck pair: K₄⁽³⁾ vs K₄⁽³⁾ ∪ {V}.',
      },
    ],
  },
  {
    id: 'creative-tech',
    label: 'Creative Tech (Audio, Games & Shaders)',
    shortLabel: 'Creative Tour',
    accent: '#c084fc',
    description: 'Acoustic Loom time–pitch duality, 3D Games Hub, 4D Polytopes, Relation Cube & 8 render aesthetics.',
    stops: [
      {
        query: '?scene=soundproof',
        caption: '1/5 · 3D Acoustic Loom: rotate 90° to geometrically hear matrix transposition M ↔ Mᵀ + 3D DJ Deck.',
      },
      {
        query: '/games',
        caption: '2/5 · 3D Games Hub & 12-Stage Hypergraph Reconstruction Puzzle Constellation.',
      },
      {
        query: '/structures?type=polytopes',
        caption: '3/5 · Rotating 4D–6D Polytopes: Tesseract {4,3,3}, self-dual 24-Cell & Platonic solids.',
      },
      {
        query: '?scene=cube',
        caption: '4/5 · 3D (D/O/S) Relation Cube hypergraph housing all 8 combinatorial classes.',
      },
      {
        query: '?scene=contact',
        caption: '5/5 · Articulated 3D Parabolic Satellite Dish with live cursor gimbal & RF shockwave pulses.',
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
export function compileNaturalLanguagePrompt(rawText, activeContext = null) {
  const input = String(rawText || '').trim();
  if (!input) return [];

  const lower = input.toLowerCase();
  const plans = [];

  // 0a. Active-Context Explanation ("explain what I'm looking at", "explain this scene", "what is this")
  if (
    /\b(explain\s+(?:what|this|the\s+current|my\s+current|here)|what\s+am\s+i\s+looking\s+at|what\s+is\s+this(?:\s+scene)?|describe\s+this|tell\s+me\s+about\s+this|current\s+scene|where\s+am\s+i)\b/.test(
      lower
    )
  ) {
    plans.push({
      title: `Explain Active Scene (${activeContext?.sceneName || 'Current View'})`,
      subtitle: 'Contextual breakdown of what is currently rendered in 3D',
      confidence: 0.99,
      toolCalls: [{ name: 'explain_context', args: {} }],
    });
  }

  // 0b. Interactive 3D Tutor & Quiz Mode ("quiz me", "tutor mode", "test my knowledge")
  if (/\b(quiz\s*me|start\s*quiz|tutor|test\s*my\s*knowledge|3d\s*quiz|challenge\s*me)\b/.test(lower)) {
    const domain = /\b(hypergraphs?|helly|k[oö]nig|fano|combinator\w*)\b/.test(lower)
      ? 'hypergraphs'
      : /\b(data|ai|sql|rag|transformer|attention|ml|llm|kafka|streaming)\b/.test(lower)
      ? 'data-ai'
      : /\b(system|pipeline|architecture|portfolio)\b/.test(lower)
      ? 'systems'
      : 'auto';
    plans.push({
      title: 'Start Interactive 3D Tutor Quiz',
      subtitle: '3-question contextual quiz that highlights live 3D witnesses & execution views',
      confidence: 0.98,
      toolCalls: [{ name: 'start_tutor_quiz', args: { domain } }],
    });
  }

  // 0c. Site-Wide Aesthetic Switcher (`set_aesthetic`)
  const aestheticMatchers = [
    ['risograph', /\b(risograph|e-?ink|newsprint)\b/],
    ['atelier-light', /\b(atelier|drafting\s*light|light\s*mode|vellum)\b/],
    ['blueprint', /\b(blueprint|cyanotype)\b/],
    ['synthwave', /\b(synthwave|outrun|vaporwave)\b/],
    ['neon-mesh', /\b(neon\s*mesh|wireframe|tron)\b/],
    ['monochrome-noir', /\b(noir|monochrome|black\s*and\s*white|b&w)\b/],
    ['bioluminescent', /\b(bioluminescent|abyss|deep\s*sea)\b/],
    ['midnight', /\b(midnight\s*glass|dark\s*mode|default\s*theme|midnight\s*theme)\b/],
  ];
  if (/\b(theme|aesthetic|mode|style|switch|change|look|render|visual)\b/.test(lower) || aestheticMatchers.some(([, re]) => re.test(lower))) {
    for (const [aestheticId, re] of aestheticMatchers) {
      if (re.test(lower)) {
        plans.push({
          title: `Switch Aesthetic → ${aestheticId}`,
          subtitle: 'Transforms lighting, shaders, bloom, and HUD palette site-wide',
          confidence: 0.97,
          toolCalls: [{ name: 'set_aesthetic', args: { aestheticId } }],
        });
        break;
      }
    }
  }

  // 0d. Locale / Language Switcher (`set_locale`)
  const localeMatchers = [
    ['ja', /\b(japanese|日本語|nihongo)\b/],
    ['de', /\b(german|deutsch)\b/],
    ['es', /\b(spanish|español|espanol)\b/],
    ['fr', /\b(french|français|francais)\b/],
    ['pt-BR', /\b(portuguese|português|brazilian)\b/],
    ['zh-Hans', /\b(chinese|mandarin|中文|简体)\b/],
    ['ko', /\b(korean|한국어)\b/],
    ['en', /\b(english)\b/],
  ];
  if (/\b(language|locale|translate|speak|switch\s*to)\b/.test(lower)) {
    for (const [locale, re] of localeMatchers) {
      if (re.test(lower)) {
        plans.push({
          title: `Switch Language → ${locale}`,
          subtitle: 'Updates global chrome, 3D portal labels & spoken guide locale',
          confidence: 0.97,
          toolCalls: [{ name: 'set_locale', args: { locale } }],
        });
        break;
      }
    }
  }

  // 0e. Spacetime Physics & Camera Controls (`set_spacetime`)
  if (/\b(freeze\s*time|pause\s*time|reverse\s*time|slow\s*motion|auto[-\s]?orbit|free\s*fly|reset\s*camera)\b/.test(lower)) {
    const args = {};
    if (/\b(freeze|pause)\s*time\b/.test(lower)) args.timeScale = 0;
    else if (/\breverse\s*time\b/.test(lower)) args.timeScale = -1;
    else if (/\bslow\s*motion\b/.test(lower)) args.timeScale = 0.25;
    if (/\bauto[-\s]?orbit\b/.test(lower)) args.mode = 'auto-orbit';
    else if (/\bfree\s*fly\b/.test(lower)) args.mode = 'fly';
    if (/\breset\s*camera\b/.test(lower)) args.resetCamera = true;
    plans.push({
      title: 'Adjust 3D Spacetime Controls',
      subtitle: 'Applies time dilation, camera navigation mode, or camera reset',
      confidence: 0.96,
      toolCalls: [{ name: 'set_spacetime', args }],
    });
  }

  // 0f. Hall of Achievements (`open_achievements`)
  if (/\b(achievement|achievements|troph(?:y|ies)|hall\s*of\s*achievements|badges|milestones)\b/.test(lower)) {
    plans.push({
      title: 'Open 3D Hall of Achievements (/achievements)',
      subtitle: 'Circular 3D trophy rotunda with 1-click teleport to every unlock scene',
      confidence: 0.97,
      toolCalls: [{ name: 'open_achievements', args: {} }],
    });
  }

  // 0g. About 3D GeoJSON Globe Stop Jumps (`jump_about_stop`)
  const stopMatchers = [
    ['seattle', /\bseattle\b/],
    ['bay-area', /\b(bay\s*area|san\s*francisco|silicon\s*valley)\b/],
    ['pittsburgh', /\bpittsburgh\b/],
    ['berlin', /\bberlin\b/],
    ['bozeman', /\b(bozeman|montana)\b/],
    ['bellingham', /\bbellingham\b/],
  ];
  for (const [stopId, re] of stopMatchers) {
    if (re.test(lower)) {
      plans.push({
        title: `Fly About Globe → ${stopId}`,
        subtitle: 'Rotates the 3D GeoJSON career globe directly to this milestone pin',
        confidence: 0.96,
        toolCalls: [{ name: 'jump_about_stop', args: { stopId } }],
      });
      break;
    }
  }

  // 0h. Direct Structure Hub Shortcut (`open_structure`)
  const structMatchers = [
    ['polytopes', /\b(tesseract|polytope|24-?cell|4d\s*cube|platonic)\b/],
    ['hyperbolic-geometry', /\b(hyperbolic|poincar[eé]|minkowski|horocycle)\b/],
    ['topology', /\b(vietoris|betti|klein\s*bottle|m[oö]bius|manifold)\b/],
    ['automata', /\b(automata|dfa|nfa|petri\s*net|bloch\s*sphere|qubit)\b/],
    ['data-cubes', /\b(data\s*cube|olap|voxel|tensor\s*cube)\b/],
    ['ggplot', /\b(ggplot|grammar\s*of\s*graphics|3d\s*plot)\b/],
    ['graphs', /\b(dijkstra|kruskal|petersen|small[-\s]?world|graphs?\s*hub)\b/],
    ['turing-neural', /\b(busy\s*beaver|turing\s*machine)\b/],
    ['combinatorics-matroids', /\b(matroid|young\s*tableau|steiner\s*bibd)\b/],
  ];
  for (const [structureId, re] of structMatchers) {
    if (re.test(lower)) {
      plans.push({
        title: `Open Structure Lab → ${structureId}`,
        subtitle: 'Opens the bespoke 3D audiovisualization inside /structures',
        confidence: 0.98,
        toolCalls: [{ name: 'open_structure', args: { structureId } }],
      });
      break;
    }
  }

  // 0i. Explicit "open <topic> lab" Data & AI typed tool shortcut (`open_data_ai_topic`)
  // Only triggers on explicit open/launch commands without overriding the full 84-topic matcher
  if (/\b(open|launch)\b/.test(lower) && !/\bbroadcast\b/.test(lower)) {
    const daiMatchers = [
      ['sql-query-internals', 'joins-execution-plans', /\b(sql\s*join|execution\s*plan)\b/],
      ['transformers-attention', 'scaled-dot-product-attention', /\b(scaled\s*dot|multi-?head\s*attention|self-?attention)\b/],
      ['transformers-attention', 'flash-attention-sram', /\b(flash\s*attention|sram\s*tiling)\b/],
      ['retrieval-rag', 'hybrid-rag-pipeline', /\b(hybrid\s*rag|reciprocal\s*rank)\b/],
      ['llm-inference-serving', 'paged-attention', /\b(paged\s*attention)\b/],
      ['streaming-pipelines', 'event-time-watermarks', /\b(watermark|event\s*time)\b/],
      ['agents-tool-use', 'react-loops', /\b(react\s*loop)\b/],
    ];
    for (const [groupId, topicId, re] of daiMatchers) {
      if (re.test(lower)) {
        plans.push({
          title: `Open Data & AI Lab → ${topicId}`,
          subtitle: `Launches /data-ai/${groupId}/${topicId} interactive 3D simulator`,
          confidence: 0.99,
          toolCalls: [
            {
              name: 'open_data_ai_topic',
              args: { groupId, topicId, canonicalQuery: `/data-ai/${groupId}/${topicId}` },
            },
          ],
        });
        break;
      }
    }
  }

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
  } else if (/\b(reverse[\s-]?mode\s*backprop|activation\s*checkpoint|gradient\s*checkpoint|vector[\s-]?jacobian|\bvjp\b|backprop\s*autodiff)\b/i.test(lower)) {
    plans.push({
      title: 'Open Autodiff & Reverse-Mode Backprop (3D)',
      subtitle: 'Computational DAG, reverse-mode VJP & O(√L) activation checkpointing (/data-ai/deep-learning/backprop-autodiff)',
      confidence: 0.97,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/data-ai/deep-learning/backprop-autodiff' } }],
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
  } else if (/\b(broadcast\s*(?:hash|join|vs)|f\.broadcast|autoBroadcastJoinThreshold)\b/i.test(lower)) {
    plans.push({
      title: 'Open Broadcast vs. Sort-Merge Joins (3D)',
      subtitle: 'Driver broadcast hash fan-out, OOM guard & Sort-Merge shuffle ring (/data-ai/distributed-compute/broadcast-vs-sort-merge)',
      confidence: 0.97,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/data-ai/distributed-compute/broadcast-vs-sort-merge' } }],
    });
  } else if (/\b(hash\s*join|sort[\s-]?merge|nested\s*loop|execution\s*plan|work_mem|sql\s*joins?)\b/.test(lower)) {
    plans.push({
      title: 'Open SQL Joins & Execution Plans (3D)',
      subtitle: 'Interactive 3D Hash/Sort-Merge/Nested-Loop trace & query plan (/data-ai/sql-query-internals/joins-execution-plans)',
      confidence: 0.97,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/data-ai/sql-query-internals/joins-execution-plans' } }],
    });
  } else if (/\b(window\s*functions?|rows\s*vs\s*range|sliding\s*frame|partition\s*by)\b/.test(lower)) {
    plans.push({
      title: 'Open Window Functions & Frames (3D)',
      subtitle: 'Partitioned 3D lanes & ROWS vs RANGE peer-tie frame lab (/data-ai/sql-query-internals/window-functions-frames)',
      confidence: 0.97,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/data-ai/sql-query-internals/window-functions-frames' } }],
    });
  } else if (/\b(recursive\s*ctes?|with\s*recursive|subquery\s*unnest|decorrelat)/i.test(lower)) {
    plans.push({
      title: 'Open Recursive CTEs & Unnesting (3D)',
      subtitle: '3D BFS working-table expansion, cycle guards & semi-join unnesting (/data-ai/sql-query-internals/recursive-ctes-unnesting)',
      confidence: 0.97,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/data-ai/sql-query-internals/recursive-ctes-unnesting' } }],
    });
  } else if (/\b(b[\s+]?tree|lsm[\s-]?tree|sstable|parquet\s*column|columnar\s*index)/i.test(lower)) {
    plans.push({
      title: 'Open B-Tree, LSM & Columnar Indexes (3D)',
      subtitle: 'Morphing 3D storage layouts & read/write/analytical amplification (/data-ai/sql-query-internals/btree-lsm-columnar-indexes)',
      confidence: 0.97,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/data-ai/sql-query-internals/btree-lsm-columnar-indexes' } }],
    });
  } else if (/\b(zone\s*maps?|partition\s*prun|z[\s-]?order|predicate\s*pushdown|micro[\s-]?partition)/i.test(lower)) {
    plans.push({
      title: 'Open Partitioning, Clustering & Pushdown (3D)',
      subtitle: '24-block 3D lakehouse zone-map pruning & Z-Order vault (/data-ai/sql-query-internals/partitioning-clustering-pushdown)',
      confidence: 0.97,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/data-ai/sql-query-internals/partitioning-clustering-pushdown' } }],
    });
  } else if (/\b(cardinality\s*estimat|q[\s-]?error|cost[\s-]?based\s*optimizer|join[\s-]?order\s*dp)/i.test(lower)) {
    plans.push({
      title: 'Open Cost Models & Cardinality Estimation (3D)',
      subtitle: 'Histograms, HyperLogLog NDV, Q-Error & Join-Order DP (/data-ai/sql-query-internals/query-cost-cardinality)',
      confidence: 0.97,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/data-ai/sql-query-internals/query-cost-cardinality' } }],
    });
  } else if (/\b(star\s*vs\.?\s*snowflake|snowflake\s*schema|star\s*schema(?!\s*cube)|surrogate\s*keys?)/i.test(lower)) {
    plans.push({
      title: 'Open Star vs. Snowflake Schemas (3D)',
      subtitle: 'Radial Star vs 3NF Snowflake chains & surrogate key hash probes (/data-ai/data-modeling-warehousing/star-vs-snowflake-schemas)',
      confidence: 0.97,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/data-ai/data-modeling-warehousing/star-vs-snowflake-schemas' } }],
    });
  } else if (/\b(slowly\s*changing\s*dimension|scd\s*[1-6]|type\s*2\s*scd|mini[\s-]?dimension|valid_from)/i.test(lower)) {
    plans.push({
      title: 'Open Slowly Changing Dimensions (3D)',
      subtitle: 'SCD Types 1–6 temporal timeline, PIT joins & Type 4 mini-dimensions (/data-ai/data-modeling-warehousing/slowly-changing-dimensions)',
      confidence: 0.97,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/data-ai/data-modeling-warehousing/slowly-changing-dimensions' } }],
    });
  } else if (/\b(fact\s*granularit|conformed\s*dim|drill[\s-]?across|chasm\s*trap|fan[\s-]?out\s*trap|semi[\s-]?additive)/i.test(lower)) {
    plans.push({
      title: 'Open Fact Granularity & Conformed Dims (3D)',
      subtitle: 'Transaction/Periodic/Accumulating facts, fan-out traps & drill-across (/data-ai/data-modeling-warehousing/fact-granularity-conformed)',
      confidence: 0.97,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/data-ai/data-modeling-warehousing/fact-granularity-conformed' } }],
    });
  } else if (/\b(medallion\s*lakehouse|bronze\s*silver\s*gold|dead[\s-]?letter\s*quarantine|small[\s-]?file\s*compaction)/i.test(lower)) {
    plans.push({
      title: 'Open Medallion Lakehouse Architecture (3D)',
      subtitle: 'Bronze → Silver → Gold tiers, Dead-Letter Quarantine & OPTIMIZE compaction (/data-ai/data-modeling-warehousing/medallion-lakehouse)',
      confidence: 0.97,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/data-ai/data-modeling-warehousing/medallion-lakehouse' } }],
    });
  } else if (/\b(paged\s*attention|pagedattention|block\s*tables?|vllm\s*paging|copy[\s-]?on[\s-]?write\s*prefix)\b/i.test(lower)) {
    plans.push({
      title: 'Open PagedAttention & Block Tables (3D)',
      subtitle: 'Virtual 16-tok KV pages, 3.5% frag waste & CoW prefix sharing (/data-ai/llm-inference-serving/paged-attention)',
      confidence: 0.97,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/data-ai/llm-inference-serving/paged-attention' } }],
    });
  } else if (/\b(iceberg|delta\s*lake|copy[\s-]?on[\s-]?write|merge[\s-]?on[\s-]?read|delete\s*vectors?|table\s*snapshots?|time\s*travel)/i.test(lower)) {
    plans.push({
      title: 'Open Iceberg & Delta Table Snapshots (3D)',
      subtitle: 'Immutable manifest trees, CoW vs MoR delete vectors & OCC time travel (/data-ai/data-modeling-warehousing/iceberg-delta-snapshots)',
      confidence: 0.97,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/data-ai/data-modeling-warehousing/iceberg-delta-snapshots' } }],
    });
  } else if (/\b(eval\s*harness\w*|golden\s*regression|slice\s*metrics?|simpson'?s?\s*paradox\s*eval|ci\s*release\s*gate)\b/i.test(lower)) {
    plans.push({
      title: 'Open Offline & Online Eval Harnesses (3D)',
      subtitle: 'Golden regression suites, per-slice floors, deterministic checks & blocking CI gates (/data-ai/production-mlops/eval-harnesses)',
      confidence: 0.97,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/data-ai/production-mlops/eval-harnesses' } }],
    });
  } else if (/\b(llm[\s-]?as[\s-]?a[\s-]?judge|cohen[\s'’]*s?\s*(?:kappa|κ)|position\s*bias|verbosity\s*bias|rubric\s*calibrat)\b/i.test(lower)) {
    plans.push({
      title: 'Open LLM-as-a-Judge & Rubric Calibration (3D)',
      subtitle: 'Anchored rubrics, A/B position swapping, CoT-first & Cohen κ calibration (/data-ai/production-mlops/llm-as-a-judge)',
      confidence: 0.97,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/data-ai/production-mlops/llm-as-a-judge' } }],
    });
  } else if (/\b(feature\s*stores?|asof\s*(?:left\s*)?join|point[\s-]?in[\s-]?time\s*join|train[\s/-]?serve\s*skew)\b/i.test(lower)) {
    plans.push({
      title: 'Open Feature Stores & Point-in-Time Joins (3D)',
      subtitle: 'Zero-leakage ASOF PIT joins, online/offline Redis parity & TTL guards (/data-ai/production-mlops/feature-stores-pit-joins)',
      confidence: 0.97,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/data-ai/production-mlops/feature-stores-pit-joins' } }],
    });
  } else if (/\b(drift\s*detect\w*|concept\s*drift|embedding\s*drift|population\s*stability\s*index|\bpsi\b\s*threshold|ks[\s-]?test\s*drift)\b/i.test(lower)) {
    plans.push({
      title: 'Open Data, Concept & Embedding Drift (3D)',
      subtitle: 'Tabular PSI, embedding centroid cosine shift & closed-loop retraining (/data-ai/production-mlops/drift-detection)',
      confidence: 0.97,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/data-ai/production-mlops/drift-detection' } }],
    });
  } else if (/\b(shadow\s*(?:mode|canary|rollout)|canary\s*rollout|\bcuped\b|variance\s*reduction\s*a\/b|auto[\s-]?rollback)\b/i.test(lower)) {
    plans.push({
      title: 'Open Shadow, Canary & A/B Rollouts (3D)',
      subtitle: 'Dark-traffic shadowing, 5% canary ramps, CUPED variance reduction & 45s rollback (/data-ai/production-mlops/shadow-canary-rollouts)',
      confidence: 0.97,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/data-ai/production-mlops/shadow-canary-rollouts' } }],
    });
  } else if (/\b(token\s*budgets?|denial[\s-]?of[\s-]?wallet|\bdow\b\s*guard|cost\s*caps?|finops\s*guard|per[\s-]?ip\s*rate\s*limit)\b/i.test(lower)) {
    plans.push({
      title: 'Open Token Budgets, Caching & Cost Caps (3D)',
      subtitle: 'Per-IP/global DoW caps, context/output token budgets & graceful fallback (/data-ai/production-mlops/token-budgets-cost-guardrails)',
      confidence: 0.97,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/data-ai/production-mlops/token-budgets-cost-guardrails' } }],
    });
  } else if (/\b(data\s*vault|hubs?\s*(?:and|,)?\s*links?\s*(?:and|,)?\s*satellites?|pit\s*table|bridge\s*table)/i.test(lower)) {
    plans.push({
      title: 'Open Data Vault & Normalization Tradeoffs (3D)',
      subtitle: 'Hub–Link–Satellite constellation & PIT/Bridge Star Information Marts (/data-ai/data-modeling-warehousing/data-vault-tradeoffs)',
      confidence: 0.97,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/data-ai/data-modeling-warehousing/data-vault-tradeoffs' } }],
    });
  } else if (/\b(mapreduce|map[\s-]?reduce|combiner|reducebykey|map[\s-]?side\s*pre)/i.test(lower)) {
    plans.push({
      title: 'Open MapReduce & Combiner Mechanics (3D)',
      subtitle: 'Parallel map splits, local combiner funnels & bipartite shuffle web (/data-ai/distributed-compute/mapreduce-combiner-mechanics)',
      confidence: 0.97,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/data-ai/distributed-compute/mapreduce-combiner-mechanics' } }],
    });
  } else if (/\b(spark\s*dag|catalyst\s*optim|whole[\s-]?stage\s*codegen|logical\s*(?:to|->)?\s*physical\s*dag|lineage\s*replay)/i.test(lower)) {
    plans.push({
      title: 'Open Spark Logical → Physical DAGs (3D)',
      subtitle: 'Catalyst pushdown, Whole-Stage CodeGen JIT capsule & lineage replay (/data-ai/distributed-compute/spark-logical-physical-dags)',
      confidence: 0.97,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/data-ai/distributed-compute/spark-logical-physical-dags' } }],
    });
  } else if (/\b(narrow\s*vs\.?\s*wide|wide\s*shuffle|coalesce\s*vs\.?\s*repartition|shuffle\s*partitions?)/i.test(lower)) {
    plans.push({
      title: 'Open Narrow vs. Wide Shuffle Stages (3D)',
      subtitle: '1:1 Narrow pipelines vs all-to-all Wide shuffle lattice & 128 MB sizing (/data-ai/distributed-compute/narrow-vs-wide-shuffles)',
      confidence: 0.97,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/data-ai/distributed-compute/narrow-vs-wide-shuffles' } }],
    });
  } else if (/\b(data\s*skew|key\s*salting|salting\s*strateg|straggler\s*task|aqe\s*skew)/i.test(lower)) {
    plans.push({
      title: 'Open Data Skew & Salting Strategies (3D)',
      subtitle: '8-lane 3D executor skyline, hot-key salting & AQE skew split (/data-ai/distributed-compute/data-skew-salting)',
      confidence: 0.97,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/data-ai/distributed-compute/data-skew-salting' } }],
    });
  } else if (/\b(spill[\s-]?to[\s-]?disk|unified\s*memory|\baqe\b|adaptive\s*query\s*execution|external\s*sorter)/i.test(lower)) {
    plans.push({
      title: 'Open Spill-to-Disk, Memory & AQE (3D)',
      subtitle: 'JVM Unified Memory Tank, NVMe spill platter & AQE runtime planner (/data-ai/distributed-compute/spill-memory-aqe)',
      confidence: 0.97,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/data-ai/distributed-compute/spill-memory-aqe' } }],
    });
  } else if (/\b(kafka\s*(?:topics?|partitions?|offsets?)|acks=all|commit\s*log\s*offsets?)/i.test(lower)) {
    plans.push({
      title: 'Open Kafka Topics, Partitions & Offsets (3D)',
      subtitle: 'Append-only commit logs, key-hash ordering & acks=all ISR replication (/data-ai/streaming-pipelines/kafka-partitions-offsets)',
      confidence: 0.97,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/data-ai/streaming-pipelines/kafka-partitions-offsets' } }],
    });
  } else if (/\b(consumer\s*groups?|cooperative\s*sticky|rebalanc|consumer\s*lag)/i.test(lower)) {
    plans.push({
      title: 'Open Consumer Groups & Rebalancing (3D)',
      subtitle: 'Partition ownership, idle pod ceiling & Cooperative Sticky handoffs (/data-ai/streaming-pipelines/consumer-groups-rebalancing)',
      confidence: 0.97,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/data-ai/streaming-pipelines/consumer-groups-rebalancing' } }],
    });
  } else if (/\b(event[\s-]?time|watermarks?|out[\s-]?of[\s-]?orderness|withidleness)/i.test(lower)) {
    plans.push({
      title: 'Open Event Time & Watermarks (3D)',
      subtitle: 'Advancing 3D watermark glass wall, completeness vs latency & idle guards (/data-ai/streaming-pipelines/event-time-watermarks)',
      confidence: 0.97,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/data-ai/streaming-pipelines/event-time-watermarks' } }],
    });
  } else if (/\b(tumbling\s*window|sliding\s*window|session\s*window|allowed\s*lateness|late\s*data|side\s*output)/i.test(lower)) {
    plans.push({
      title: 'Open Windows & Late Data Handling (3D)',
      subtitle: 'Tumbling/Sliding/Session windows, grace halo & Side-Output routing (/data-ai/streaming-pipelines/windows-late-data)',
      confidence: 0.97,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/data-ai/streaming-pipelines/windows-late-data' } }],
    });
  } else if (/\b(exactly[\s-]?once|idempotent\s*producer|read_committed|2pc\s*transact|\beos\b)/i.test(lower)) {
    plans.push({
      title: 'Open Exactly-Once & Idempotent Producers (3D)',
      subtitle: 'PID+Seq dedupe shield, 2PC transactions, read_committed & UPSERT sinks (/data-ai/streaming-pipelines/exactly-once-idempotence)',
      confidence: 0.97,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/data-ai/streaming-pipelines/exactly-once-idempotence' } }],
    });
  } else if (/\b(change\s*data\s*capture|debezium|transactional\s*outbox|outbox\s*pattern|wal\s*cdc|dual[\s-]?write)/i.test(lower)) {
    plans.push({
      title: 'Open Change Data Capture & Outbox (3D)',
      subtitle: 'ACID Outbox + WAL Debezium tape eliminating dual-write split-brain (/data-ai/streaming-pipelines/cdc-outbox-pattern)',
      confidence: 0.97,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/data-ai/streaming-pipelines/cdc-outbox-pattern' } }],
    });
  } else if (/\b(dag\s*schedul|dynamic\s*task|deferrable\s*sensor|airflow\s*dag|poke\s*sensor)/i.test(lower)) {
    plans.push({
      title: 'Open DAG Scheduling & Dynamic Tasks (3D)',
      subtitle: 'Topological fan-out/fan-in, Deferrable Async sensors & backoff retries (/data-ai/orchestration-quality/dag-scheduling-dynamic-tasks)',
      confidence: 0.97,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/data-ai/orchestration-quality/dag-scheduling-dynamic-tasks' } }],
    });
  } else if (/\b(write[\s-]?audit[\s-]?publish|\bwap\b|atomic\s*swaps?|idempotent\s*pipeline|partition\s*overwrite)/i.test(lower)) {
    plans.push({
      title: 'Open Idempotency & Atomic Swaps (3D)',
      subtitle: 'Write-Audit-Publish (WAP) staging branch, audit gate & 0s atomic swap (/data-ai/orchestration-quality/idempotency-atomic-swaps)',
      confidence: 0.97,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/data-ai/orchestration-quality/idempotency-atomic-swaps' } }],
    });
  } else if (/\b(backfills?|partition\s*reruns?|max_active_runs|logical\s*date)/i.test(lower)) {
    plans.push({
      title: 'Open Backfills & Partition Reruns (3D)',
      subtitle: '3D partition calendar, {{ ds }} determinism & isolated backfill pools (/data-ai/orchestration-quality/backfills-partition-reruns)',
      confidence: 0.97,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/data-ai/orchestration-quality/backfills-partition-reruns' } }],
    });
  } else if (/\b(data\s*contracts?|schema\s*evolution|schema\s*registry|full_transitive|backward\s*compat)/i.test(lower)) {
    plans.push({
      title: 'Open Data Contracts & Schema Evolution (3D)',
      subtitle: 'Avro/Protobuf compatibility lattice & shift-left CI contract gates (/data-ai/orchestration-quality/data-contracts-schemas)',
      confidence: 0.97,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/data-ai/orchestration-quality/data-contracts-schemas' } }],
    });
  } else if (/\b(column[\s-]?level\s*lineage|sql\s*ast\s*lineage|blast[\s-]?radius|expand[\s-]?contract|openlineage)/i.test(lower)) {
    plans.push({
      title: 'Open Column-Level Lineage & Impact (3D)',
      subtitle: '4-layer SQL AST column provenance graph & Expand-Contract rollouts (/data-ai/orchestration-quality/column-lineage-impact)',
      confidence: 0.97,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/data-ai/orchestration-quality/column-lineage-impact' } }],
    });
  } else if (/\b(freshness\s*sla|circuit\s*breakers?|data\s*observability|lkg\s*snapshot|last[\s-]?known[\s-]?good)/i.test(lower)) {
    plans.push({
      title: 'Open Freshness SLAs & Circuit Breakers (3D)',
      subtitle: 'Telemetry gauges, physical circuit breaker & LKG snapshot ML bypass (/data-ai/orchestration-quality/freshness-slas-breakers)',
      confidence: 0.97,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/data-ai/orchestration-quality/freshness-slas-breakers' } }],
    });
  } else if (/\b(linear\s*regression|logistic\s*regression|sigmoid\s*log[\s-]?odds|ols\s*projection|huber\s*loss)/i.test(lower)) {
    plans.push({
      title: 'Open Linear & Logistic Regression (3D)',
      subtitle: 'OLS projection vs Sigmoid log-odds hyperplane, feature scaling & τ tuning (/data-ai/classical-ml/linear-logistic-geometry)',
      confidence: 0.97,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/data-ai/classical-ml/linear-logistic-geometry' } }],
    });
  } else if (/\b(decision\s*trees?|gini\s*impurity|information\s*gain|ccp_alpha|cost[\s-]?complexity\s*prun)/i.test(lower)) {
    plans.push({
      title: 'Open Decision Trees & Impurity Splits (3D)',
      subtitle: 'Axis-aligned spatial cuts, Gini vs Entropy splits & ccp_alpha pruning (/data-ai/classical-ml/decision-trees-splitting)',
      confidence: 0.97,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/data-ai/classical-ml/decision-trees-splitting' } }],
    });
  } else if (/\b(random\s*forests?|bagging|out[\s-]?of[\s-]?bag|oob\s*(?:score|error)|feature\s*subsampl)/i.test(lower)) {
    plans.push({
      title: 'Open Bagging & Random Forests (3D)',
      subtitle: 'Bootstrap canopy, sqrt(p) decorrelation & 36.8% Out-Of-Bag validation (/data-ai/classical-ml/bagging-random-forests)',
      confidence: 0.97,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/data-ai/classical-ml/bagging-random-forests' } }],
    });
  } else if (/\b(gradient\s*boost|gbdt|xgboost|lightgbm|histogram\s*split|newton\s*leaf)/i.test(lower)) {
    plans.push({
      title: 'Open Gradient Boosted Trees (GBDT) (3D)',
      subtitle: 'Sequential residual waves, 256-bin histogram splits & early stopping (/data-ai/classical-ml/gradient-boosted-trees)',
      confidence: 0.97,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/data-ai/classical-ml/gradient-boosted-trees' } }],
    });
  } else if (/\b(bias[\s-]?variance|l1\s*lasso|l2\s*ridge|lasso\s*diamond|ridge\s*shrinkage|regularization)/i.test(lower)) {
    plans.push({
      title: 'Open Bias–Variance & L1/L2 Regularization (3D)',
      subtitle: 'L1 Octahedron sparsity vs L2 Ridge sphere & Bias² + Variance decomposition (/data-ai/classical-ml/bias-variance-regularization)',
      confidence: 0.97,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/data-ai/classical-ml/bias-variance-regularization' } }],
    });
  } else if (/\b(umap|hdbscan|k[\s-]?means|pca\s*(?:umap|cluster|svd)|manifold\s*embed|silhouette\s*score)/i.test(lower)) {
    plans.push({
      title: 'Open PCA, UMAP & Clustering (3D)',
      subtitle: 'Linear PCA SVD vs UMAP manifold unfolding & k-Means vs HDBSCAN noise guard (/data-ai/classical-ml/pca-umap-clustering)',
      confidence: 0.97,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/data-ai/classical-ml/pca-umap-clustering' } }],
    });
  } else if (/\b(gradient\s*descent|lr\s*schedule|cosine\s*anneal|linear\s*warmup|learning\s*rate\s*schedule)/i.test(lower)) {
    plans.push({
      title: 'Open Gradient Descent & LR Schedules (3D)',
      subtitle: '2/L stability bowl, linear warmup & cosine annealing decay (/data-ai/optimization-evaluation/gradient-descent-schedules)',
      confidence: 0.97,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/data-ai/optimization-evaluation/gradient-descent-schedules' } }],
    });
  } else if (/\b(qlora|\bnf4\b|normalfloat|double\s*quantization|paged\s*adamw|70b\s*vram)\b/i.test(lower)) {
    plans.push({
      title: 'Open QLoRA, NF4 & Memory-Efficient Tuning (3D)',
      subtitle: '4-bit Gaussian NF4 quantiles, Double Quant & 70B on 48 GB GPU (/data-ai/post-training-adaptation/qlora-nf4)',
      confidence: 0.97,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/data-ai/post-training-adaptation/qlora-nf4' } }],
    });
  } else if (/\b(adamw|rmsprop|decoupled\s*weight\s*decay|heavy[\s-]?ball\s*momentum|momentum\s*adam)/i.test(lower)) {
    plans.push({
      title: 'Open Momentum, RMSProp & AdamW (3D)',
      subtitle: '100:1 anisotropic ravine race, √v̂ scaling & decoupled weight decay (/data-ai/optimization-evaluation/momentum-rmsprop-adam)',
      confidence: 0.97,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/data-ai/optimization-evaluation/momentum-rmsprop-adam' } }],
    });
  } else if (/\b(loss\s*landscapes?|flat\s*minima|sharp\s*minima|gradient\s*clipping|saddle\s*points?|hessian\s*condition)/i.test(lower)) {
    plans.push({
      title: 'Open Loss Landscapes & Conditioning (3D)',
      subtitle: 'Sharp vs flat minima terrain, Hessian κ & global norm clipping (/data-ai/optimization-evaluation/loss-landscapes-conditioning)',
      confidence: 0.97,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/data-ai/optimization-evaluation/loss-landscapes-conditioning' } }],
    });
  } else if (/\b(roc[\s/-]*pr|pr[\s-]?auc|roc[\s-]?auc|precision[\s-]?recall\s*curve|operating\s*point|cost\s*matrix)/i.test(lower)) {
    plans.push({
      title: 'Open ROC / PR Curves & Thresholds (3D)',
      subtitle: '1% rare-event ROC illusion vs PR-AUC & Bayes cost threshold τ (/data-ai/optimization-evaluation/roc-pr-threshold-tradeoffs)',
      confidence: 0.97,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/data-ai/optimization-evaluation/roc-pr-threshold-tradeoffs' } }],
    });
  } else if (/\b(calibration|brier\s*score|\bece\b|temperature\s*scaling|reliability\s*diagram|isotonic\s*regression|platt\s*scaling)/i.test(lower)) {
    plans.push({
      title: 'Open Probability Calibration & ECE (3D)',
      subtitle: '3D reliability staircase, Temperature Scaling z/T & Brier score (/data-ai/optimization-evaluation/calibration-brier-ece)',
      confidence: 0.97,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/data-ai/optimization-evaluation/calibration-brier-ece' } }],
    });
  } else if (/\b(cross[\s-]?validation|data\s*leakage|timeseriessplit|groupkfold|target\s*leakage|preprocessing\s*leak)/i.test(lower)) {
    plans.push({
      title: 'Open Cross-Validation & Data Leakage (3D)',
      subtitle: 'Causal TimeSeriesSplit folds, fold-scoped pipelines & PIT audit (/data-ai/optimization-evaluation/cross-validation-leakage)',
      confidence: 0.97,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/data-ai/optimization-evaluation/cross-validation-leakage' } }],
    });
  } else if (/\b(swiglu|gelu|kaiming|xavier\s*init|he\s*init|vanishing\s*gradient|dying\s*relu|activation\s*function)/i.test(lower)) {
    plans.push({
      title: 'Open Activations, Gradients & Init (3D)',
      subtitle: 'Sigmoid 0.25^L vanishing vs GELU/SwiGLU & He/Kaiming unit variance (/data-ai/deep-learning/activations-gradients-init)',
      confidence: 0.97,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/data-ai/deep-learning/activations-gradients-init' } }],
    });
  } else if (/\b(batchnorm|layernorm|rmsnorm|pre[\s-]?ln|post[\s-]?ln|batch\s*norm|layer\s*norm)/i.test(lower)) {
    plans.push({
      title: 'Open BatchNorm, LayerNorm & RMSNorm (3D)',
      subtitle: '3D [B×T×D] tensor slicing, micro-batch failure & Pre-LN RMSNorm speed (/data-ai/deep-learning/norm-batch-layer-rms)',
      confidence: 0.97,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/data-ai/deep-learning/norm-batch-layer-rms' } }],
    });
  } else if (/\b(residual\s*connection|skip\s*highway|skip\s*connection|resnet\s*skip|deepnet\s*scal)/i.test(lower)) {
    plans.push({
      title: 'Open Residual Connections & Skip Highways (3D)',
      subtitle: 'Identity gradient superhighway (I + ∂F/∂x) & 1/√(2L) scaling (/data-ai/deep-learning/residual-skip-highways)',
      confidence: 0.97,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/data-ai/deep-learning/residual-skip-highways' } }],
    });
  } else if (/\b(receptive\s*field|depthwise\s*separable|dilated\s*conv|2d\s*conv|translation\s*equivarian)/i.test(lower)) {
    plans.push({
      title: 'Open Convolutions & Receptive Fields (3D)',
      subtitle: 'Dilated receptive-field pyramid & 8× leaner Depthwise Separable convs (/data-ai/deep-learning/convolutions-receptive-fields)',
      confidence: 0.97,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/data-ai/deep-learning/convolutions-receptive-fields' } }],
    });
  } else if (/\b(mamba|state[\s-]?space\s*model|selective\s*ssm|parallel\s*associative\s*scan|\blstm\b|\bbptt\b)/i.test(lower)) {
    plans.push({
      title: 'Open RNNs, LSTMs & State-Space Models (3D)',
      subtitle: 'Serial BPTT vs Mamba O(log T) parallel scan & O(1) recurrent state (/data-ai/deep-learning/recurrent-ssm-sequences)',
      confidence: 0.97,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/data-ai/deep-learning/recurrent-ssm-sequences' } }],
    });
  } else if (/\b(bpe\s*token|byte[\s-]?level\s*bpe|unigram\s*token|tiktoken|subword\s*merge|tokenization|vocab\s*fertility)\b/i.test(lower)) {
    plans.push({
      title: 'Open BPE & Unigram Tokenization (3D)',
      subtitle: 'UTF-8 byte fallback, 128K BPE merge pyramid & single-digit splitting (/data-ai/transformers-attention/bpe-unigram-tokenization)',
      confidence: 0.97,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/data-ai/transformers-attention/bpe-unigram-tokenization' } }],
    });
  } else if (/\b(\brope\b|rotary\s*position|\balibi\b|\byarn\b\s*(?:scaling|ntk|rope)|positional\s*encoding|ntk[\s-]?by[\s-]?parts)\b/i.test(lower)) {
    plans.push({
      title: 'Open Sinusoidal, RoPE & ALiBi Encodings (3D)',
      subtitle: 'Complex-plane RoPE phasor clocks, ALiBi decay & 128K YaRN scaling (/data-ai/transformers-attention/positional-rope-alibi)',
      confidence: 0.97,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/data-ai/transformers-attention/positional-rope-alibi' } }],
    });
  } else if (/\b(grouped[\s-]?query|\bgqa\b|\bmqa\b|multi[\s-]?query\s*attention|causal\s*masking)\b/i.test(lower)) {
    plans.push({
      title: 'Open Causal Masking, MQA & GQA (3D)',
      subtitle: 'Triangular causal mask & 32:8/4 GQA KV-head sharing on 80 GB H100 (/data-ai/transformers-attention/causal-masking-gqa-mqa)',
      confidence: 0.97,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/data-ai/transformers-attention/causal-masking-gqa-mqa' } }],
    });
  } else if (/\b(prefill\s*vs\.?\s*decode|\bttft\b|\btpot\b|disaggregated\s*prefill|prefix\s*kv\s*cache)\b/i.test(lower)) {
    plans.push({
      title: 'Open Prefill vs. Decode Regimes (3D)',
      subtitle: 'Compute-bound TTFT prefill vs HBM-bound TPOT decode roofline (/data-ai/llm-inference-serving/prefill-vs-decode)',
      confidence: 0.97,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/data-ai/llm-inference-serving/prefill-vs-decode' } }],
    });
  } else if (/\b(\bawq\b|\bgptq\b|smoothquant|fp8\s*w8a8|int4\s*quant|marlin\s*kernel|activation\s*outlier)\b/i.test(lower)) {
    plans.push({
      title: 'Open Quantization (FP8 / INT8 / INT4 / AWQ) (3D)',
      subtitle: '1% salient channel scaling, group-128 AWQ & single-H100 70B serving (/data-ai/llm-inference-serving/quantization-fp8-int4)',
      confidence: 0.97,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/data-ai/llm-inference-serving/quantization-fp8-int4' } }],
    });
  } else if (/\b(continuous\s*batch|in[\s-]?flight\s*batch|chunked\s*prefill|iteration[\s-]?level\s*schedul|sarathi)\b/i.test(lower)) {
    plans.push({
      title: 'Open Continuous / In-Flight Batching (3D)',
      subtitle: 'Iteration-level slot eviction & 512-tok chunked prefill (/data-ai/llm-inference-serving/continuous-batching)',
      confidence: 0.97,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/data-ai/llm-inference-serving/continuous-batching' } }],
    });
  } else if (/\b(speculative\s*decod|draft\s*model|eagle\s*draft|modified\s*rejection\s*sampling|lossless\s*speedup)\b/i.test(lower)) {
    plans.push({
      title: 'Open Speculative Decoding & Verification (3D)',
      subtitle: 'Fast draft γ proposals verified in 1 parallel target pass (/data-ai/llm-inference-serving/speculative-decoding)',
      confidence: 0.97,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/data-ai/llm-inference-serving/speculative-decoding' } }],
    });
  } else if (/\b(latency\s*vs\.?\s*throughput|model\s*cascade|semantic\s*(?:prompt\s*)?cache|pareto\s*frontier\s*serving|kv[\s-]?queue\s*autoscale)\b/i.test(lower)) {
    plans.push({
      title: 'Open Latency vs. Throughput & Routing (3D)',
      subtitle: 'Semantic cache, 8B→70B cascade & KV-queue SLA autoscaling (/data-ai/llm-inference-serving/latency-throughput-routing)',
      confidence: 0.97,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/data-ai/llm-inference-serving/latency-throughput-routing' } }],
    });
  } else if (/\b(kv[\s-]?cache|memory\s*bandwidth|roofline\s*(?:model|decode)|arithmetic\s*intensity|fp8\s*kv)\b/i.test(lower)) {
    plans.push({
      title: 'Open KV-Cache & Memory Bandwidth (3D)',
      subtitle: '3D H100 Roofline ramp, HBM bandwidth wall & FP8 KV-cache batching (/data-ai/transformers-attention/kv-cache-memory-bottlenecks)',
      confidence: 0.97,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/data-ai/transformers-attention/kv-cache-memory-bottlenecks' } }],
    });
  } else if (/\b(flash\s*attention|flashattention|sram\s*tiling|online\s*(?:safe[\s-]?)?softmax|io[\s-]?aware\s*attention)\b/i.test(lower)) {
    plans.push({
      title: 'Open FlashAttention Tiling & SRAM (3D)',
      subtitle: 'HBM ↔ SM SRAM block tiling, online softmax & 128× less memory (/data-ai/transformers-attention/flash-attention-sram)',
      confidence: 0.97,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/data-ai/transformers-attention/flash-attention-sram' } }],
    });
  } else if (/\b(scaled\s*dot[\s-]?product|multi[\s-]?head\s*attention|transformer\s*attention|qkv)\b/.test(lower)) {
    plans.push({
      title: 'Open Scaled Dot-Product Attention (3D)',
      subtitle: 'Live Q/K/V 3D Neural Attention Lattice & softmax entropy (/data-ai/transformers-attention/scaled-dot-product-attention)',
      confidence: 0.97,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/data-ai/transformers-attention/scaled-dot-product-attention' } }],
    });
  } else if (/\b(chunking\s*strateg|parent[\s-]?document\s*chunk|contextual\s*retrieval|recursive\s*chunk|sliding\s*overlap)\b/i.test(lower)) {
    plans.push({
      title: 'Open Chunking Strategies & Overlap (3D)',
      subtitle: 'Parent-Document Small-to-Big chunking, overlap bridges & contextual headers (/data-ai/retrieval-rag/chunking-strategies)',
      confidence: 0.97,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/data-ai/retrieval-rag/chunking-strategies' } }],
    });
  } else if (/\b(bm25|splade|bi[\s-]?encoder|dense\s*vs\.?\s*sparse|learned\s*sparse)\b/i.test(lower)) {
    plans.push({
      title: 'Open Dense Bi-Encoders vs. BM25/SPLADE (3D)',
      subtitle: 'L2 Dense hypersphere vs BM25/SPLADE exact SKU & IDF matching (/data-ai/retrieval-rag/dense-vs-sparse-retrieval)',
      confidence: 0.97,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/data-ai/retrieval-rag/dense-vs-sparse-retrieval' } }],
    });
  } else if (/\b(\bhnsw\b|ivf[\s-]?pq|vector\s*index|efsearch|scalar\s*quantiz|\bsq8\b|voronoi\s*index)\b/i.test(lower)) {
    plans.push({
      title: 'Open HNSW & IVF-PQ Vector Indexes (3D)',
      subtitle: 'Multi-layer HNSW skip-list walks, IVF-PQ & 50M SQ8 RAM budgets (/data-ai/retrieval-rag/hnsw-ivf-vector-indexes)',
      confidence: 0.97,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/data-ai/retrieval-rag/hnsw-ivf-vector-indexes' } }],
    });
  } else if (/\b(cross[\s-]?encoder|rerank(?:ing|er)?|lost[\s-]?in[\s-]?the[\s-]?middle|edges[\s-]?first|contextual\s*compression)\b/i.test(lower)) {
    plans.push({
      title: 'Open Cross-Encoder Reranking & Compression (3D)',
      subtitle: 'Stage-2 [Q; D] joint attention prism & Edges-First prompt ordering (/data-ai/retrieval-rag/cross-encoder-reranking)',
      confidence: 0.97,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/data-ai/retrieval-rag/cross-encoder-reranking' } }],
    });
  } else if (/\b(groundedness|rag\s*(?:triad|failure)|faithfulness|abstention\s*gate|nli\s*entailment|inline\s*citation)\b/i.test(lower)) {
    plans.push({
      title: 'Open Groundedness & RAG Failure Modes (3D)',
      subtitle: 'RAG Triad audit, abstention gates, recency conflicts & NLI claim check (/data-ai/retrieval-rag/groundedness-rag-failures)',
      confidence: 0.97,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/data-ai/retrieval-rag/groundedness-rag-failures' } }],
    });
  } else if (/\b(react\s*loop|thought\s*action\s*observation|agent\s*loop\s*budget|runaway\s*agent)\b/i.test(lower)) {
    plans.push({
      title: 'Open ReAct Reasoning & Action Loops (3D)',
      subtitle: 'Thought → Action → Observation ring, step budgets & trimmed payloads (/data-ai/agents-tool-use/react-loops)',
      confidence: 0.97,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/data-ai/agents-tool-use/react-loops' } }],
    });
  } else if (/\b(structured\s*outputs?|constrained\s*decod|logits?\s*masking|json\s*schema\s*fsm|function\s*calling|xgrammar)\b/i.test(lower)) {
    plans.push({
      title: 'Open Structured Outputs & Function Calling (3D)',
      subtitle: 'FSM/CFG logits masking, strict JSON Schema & deterministic tool calling (/data-ai/agents-tool-use/structured-outputs-tools)',
      confidence: 0.97,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/data-ai/agents-tool-use/structured-outputs-tools' } }],
    });
  } else if (/\b(episodic\s*memory|agent\s*memory|working\s*memory\s*compact|forgetting\s*curve|semantic\s*profile\s*memory)\b/i.test(lower)) {
    plans.push({
      title: 'Open Short-Term & Episodic Memory (3D)',
      subtitle: 'Compacted working memory, episodic vector decay & semantic KV profiles (/data-ai/agents-tool-use/agent-memory-architectures)',
      confidence: 0.97,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/data-ai/agents-tool-use/agent-memory-architectures' } }],
    });
  } else if (/\b(sqlglot|ast\s*guardrail|prompt\s*injection|least[\s-]?privilege\s*(?:iam|agent)|zero[\s-]?trust\s*agent|policy\s*guardrail)\b/i.test(lower)) {
    plans.push({
      title: 'Open AST, Policy & Permission Guardrails (3D)',
      subtitle: 'sqlglot read-only AST gate, injection isolation & least-privilege IAM (/data-ai/agents-tool-use/ast-policy-guardrails)',
      confidence: 0.97,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/data-ai/agents-tool-use/ast-policy-guardrails' } }],
    });
  } else if (/\b(plan[\s-]?and[\s-]?execute|verifier[\s-]?guided\s*reflection|self[\s-]?correction|sycophancy\s*trap|external\s*oracle)\b/i.test(lower)) {
    plans.push({
      title: 'Open Planning, Reflection & Self-Correction (3D)',
      subtitle: 'Plan DAG, external test oracle vs self-critique & bounded retries (/data-ai/agents-tool-use/planning-reflection)',
      confidence: 0.97,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/data-ai/agents-tool-use/planning-reflection' } }],
    });
  } else if (/\b(multi[\s-]?agent|supervisor\s*swarm|agent\s*handoff|scoped\s*state\s*contract|peer\s*ping[\s-]?pong)\b/i.test(lower)) {
    plans.push({
      title: 'Open Multi-Agent Routing & Handoffs (3D)',
      subtitle: 'Supervisor + scoped specialists, typed handoffs & failure containment (/data-ai/agents-tool-use/multi-agent-orchestration)',
      confidence: 0.97,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/data-ai/agents-tool-use/multi-agent-orchestration' } }],
    });
  } else if (/\b(supervised\s*fine[\s-]?tuning|\bsft\b|chat\s*template|sequence\s*packing|catastrophic\s*forgetting|prompt\s*loss\s*mask)\b/i.test(lower)) {
    plans.push({
      title: 'Open Supervised Fine-Tuning (SFT) (3D)',
      subtitle: 'Assistant-only -100 loss mask, block-diag packing & forgetting control (/data-ai/post-training-adaptation/sft-instruction-formatting)',
      confidence: 0.97,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/data-ai/post-training-adaptation/sft-instruction-formatting' } }],
    });
  } else if (/\b(\blora\b|low[\s-]?rank\s*adapter|alpha\s*scaling|zero[\s-]?latency\s*merg)\b/i.test(lower)) {
    plans.push({
      title: 'Open LoRA Low-Rank Adapter Geometry (3D)',
      subtitle: 'Frozen W₀ + (α/r)BA bottleneck, all-linear targeting & weight merge (/data-ai/post-training-adaptation/lora-geometry)',
      confidence: 0.97,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/data-ai/post-training-adaptation/lora-geometry' } }],
    });
  } else if (/\b(rlhf|reward\s*model|bradley[\s-]?terry|reward\s*hacking|kl\s*tether|ppo\s*clip)\b/i.test(lower)) {
    plans.push({
      title: 'Open RLHF & Reward Model Dynamics (3D)',
      subtitle: 'Bradley–Terry RM, PPO ε-clipping & KL tether vs Goodhart hacking (/data-ai/post-training-adaptation/rlhf-reward-models)',
      confidence: 0.97,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/data-ai/post-training-adaptation/rlhf-reward-models' } }],
    });
  } else if (/\b(\bdpo\b|\bgrpo\b|direct\s*preference|group[\s-]?relative|critic[\s-]?free\s*alignment)\b/i.test(lower)) {
    plans.push({
      title: 'Open DPO & GRPO Alignment (3D)',
      subtitle: 'Critic-free closed-form DPO & GRPO verifiable group advantages (/data-ai/post-training-adaptation/dpo-grpo-alignment)',
      confidence: 0.97,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/data-ai/post-training-adaptation/dpo-grpo-alignment' } }],
    });
  } else if (/\b(synthetic\s*data|distillation|model\s*collapse|rejection\s*sampling|decontamination|13[\s-]?gram)\b/i.test(lower)) {
    plans.push({
      title: 'Open Synthetic Data & Distillation (3D)',
      subtitle: 'Teacher logits, verifier filtering, MinHash dedupe & 13-gram decontam (/data-ai/post-training-adaptation/synthetic-distillation)',
      confidence: 0.97,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/data-ai/post-training-adaptation/synthetic-distillation' } }],
    });
  } else if (/\b(hybrid\s*rag|reciprocal\s*rank\s*fusion|\brrf\b|\brag\b\s*pipeline)\b/.test(lower)) {
    plans.push({
      title: 'Open Hybrid Retrieval & RAG Pipeline (3D)',
      subtitle: 'Dense HNSW + Sparse BM25 RRF fusion & Cross-Encoder reranking (/data-ai/retrieval-rag/hybrid-rag-pipeline)',
      confidence: 0.97,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/data-ai/retrieval-rag/hybrid-rag-pipeline' } }],
    });
  } else if (/\b(data\s*(?:&|and)\s*ai|ai\s*encyclopedia|data\s*engineering\s*encyclopedia|^\/?data-ai$)\b/.test(lower)) {
    plans.push({
      title: 'Open 3D Data & AI Encyclopedia',
      subtitle: '14 domain groups · 84 topics · Basic → Intermediate → Advanced (/data-ai)',
      confidence: 0.96,
      toolCalls: [{ name: 'navigate', args: { canonicalQuery: '/data-ai' } }],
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
