/**
 * Unified 3D Site Atlas & Living Docs Manifest (Pure JS, zero DOM/WebGL deps)
 *
 * Single structured data source mirroring ROADMAP.md milestones, live scenes,
 * canonical 1:1 deep-link URLs, and temporal status ('shipped' | 'active' | 'planned' | 'backlog'),
 * grouped into semantic architecture hyperedges wrapped by PCA 3D ellipsoids.
 */

import { fitPCAEllipsoid } from '../math/hypergraphLayout3D.js';

export const REPO_BLOB_BASE = 'https://github.com/Jordan-Bunger/portfolio-site/blob/main';

export const ATLAS_STATUS_META = Object.freeze({
  shipped: {
    id: 'shipped',
    label: 'Shipped',
    badge: 'SHIPPED',
    temporalBand: 'past',
    accent: '#34d399',
  },
  active: {
    id: 'active',
    label: 'Active Sprint',
    badge: 'ACTIVE SPRINT',
    temporalBand: 'present',
    accent: '#fbbf24',
  },
  planned: {
    id: 'planned',
    label: 'Planned',
    badge: 'PLANNED',
    temporalBand: 'future',
    accent: '#c084fc',
  },
  backlog: {
    id: 'backlog',
    label: 'Backlog',
    badge: 'CREATIVE BACKLOG',
    temporalBand: 'future',
    accent: '#94a3b8',
  },
});

export const ATLAS_FILTER_MODES = Object.freeze([
  { id: 'all', label: 'All' },
  { id: 'shipped', label: 'Shipped' },
  { id: 'active', label: 'Active' },
  { id: 'future', label: 'Future' },
]);

export const ATLAS_TEMPORAL_BANDS = Object.freeze([
  { id: 'past', label: 'PAST · SHIPPED', x: -2.05, accent: '#34d399' },
  { id: 'present', label: 'PRESENT · ACTIVE', x: 0.48, accent: '#fbbf24' },
  { id: 'future', label: 'FUTURE · ROADMAP', x: 2.42, accent: '#c084fc' },
]);

export const SITE_ATLAS_NODES = [
  // =========================================================================
  // PAST — SHIPPED SYSTEMS (Solid Luminous Polyhedra)
  // =========================================================================
  {
    id: 'home-droste',
    title: 'Home Hyperedges & Droste Self-Portal',
    shortLabel: 'Home ∞',
    status: 'shipped',
    temporalBand: 'past',
    phase: 'shipped',
    phaseLabel: 'Shipped · Core 3D',
    whatItDoes:
      'Wraps live WebGL render-target portals in 3D PROJECTS & PROFILE hyperedges with an infinite Droste self-portal.',
    howToInteract:
      'Hover any portal to hear its harmonic pitch, click to enter, or dive into the recursive jordanbunger.info orb.',
    deliverables: [
      'Single-router EffectComposer pipeline owned by SceneManager.js',
      'Live WebGLRenderTarget portals for About, Contact, Visitors & Hypergraphs',
      'Recursive Droste fractal portal with preserve/reset loop origin toggle',
    ],
    canonicalQuery: '',
    docUrl: `${REPO_BLOB_BASE}/ROADMAP.md#3d-portfolio-core--global-experience-systems`,
    docLabel: 'ROADMAP · Core 3D',
    sceneName: 'Home',
    shape: 'tetrahedron',
    accent: '#38bdf8',
    position: [-3.02, 1.55, 0.36],
    tags: ['home', 'droste', 'portal', 'hyperedge', 'threejs', 'webgl'],
  },
  {
    id: 'about-profile',
    title: 'About & Engineering Stack',
    shortLabel: 'About',
    status: 'shipped',
    temporalBand: 'past',
    phase: 'shipped',
    phaseLabel: 'Shipped · P0.1',
    whatItDoes:
      'Presents Jordan Bunger’s career arc, Data & AI engineering stack, and creative systems on an interactive 3D GeoJSON career globe with a synchronized timeline.',
    howToInteract:
      'Click any 3D geographic pin, press ← / →, or scrub the horizontal Career Timeline (Bellingham → Bozeman → Berlin → Pittsburgh → Seattle → Bay Area).',
    deliverables: [
      'Embedded RFC 7946 world country + US state/province 3D GeoJSON globe with Haversine great-circle journey arcs',
      'Synchronized horizontal Career Timeline Scrubber with autoplay, exact leg distances & ?scene=about&stop=<id> deep-links',
      'P0.1 aligned Remote · US Relocation (Priority: Seattle, Bay Area, Pittsburgh)',
    ],
    canonicalQuery: '?scene=about',
    docUrl: `${REPO_BLOB_BASE}/README.md`,
    docLabel: 'README.md',
    sceneName: 'About',
    shape: 'box',
    accent: '#ec4899',
    position: [-2.28, 2.08, -0.46],
    tags: ['about', 'career', 'stack', 'resume', 'coordinates'],
  },
  {
    id: 'contact-channels',
    title: 'Contact & Direct Channels',
    shortLabel: 'Contact',
    status: 'shipped',
    temporalBand: 'past',
    phase: 'shipped',
    phaseLabel: 'Shipped · P0.1',
    whatItDoes:
      'Provides a 3D icosahedral beacon with direct LinkedIn, GitHub, email, and availability telemetry.',
    howToInteract:
      'Orbit the luminous beacon or click any channel card to copy email or jump directly to GitHub and LinkedIn.',
    deliverables: [
      'Direct verified channels + 1-click email copy action',
      'Aligned Remote & US relocation availability across ContactHUD & AboutHUD',
    ],
    canonicalQuery: '?scene=contact',
    docUrl: `${REPO_BLOB_BASE}/ROADMAP.md#2-present--active-sprint-p0-launch-hygiene`,
    docLabel: 'ROADMAP · P0',
    sceneName: 'Contact',
    shape: 'icosahedron',
    accent: '#818cf8',
    position: [-1.22, 2.12, 0.28],
    tags: ['contact', 'email', 'linkedin', 'github', 'hire'],
  },
  {
    id: 'ppr-command-nav',
    title: '⌘K Navigator, Hypergraph PPR & Global Chrome',
    shortLabel: '⌘K · Chrome',
    status: 'shipped',
    temporalBand: 'past',
    phase: 'shipped',
    phaseLabel: 'Shipped · P0.4–P0.5 & P1.3–P1.4',
    whatItDoes:
      'Unites ⌘K Live/Symbolic/BYOK command piloting, Hypergraph PPR 3D signposts, 8 aesthetics, Spacetime controls, Achievements & History.',
    howToInteract:
      'Press ⌘K to pilot scenes or inspect SQL tool traces, press [V] for 8 aesthetics, [T] for Spacetime, or use the 3D bottom NavDock.',
    deliverables: [
      'Zhou–Huang–Schölkopf Hypergraph PPR 3D signposts blended with crowd telemetry',
      '8 live aesthetics (including Drafting Light & Risograph) + Spacetime time/camera controls',
      'P0.4 Mobile & Touch QA + P0.5 Progressive-Disclosure collapse pass',
      'P1.3–P1.4 Zero-key Live Agent mode, offline fallback & SQL transparency pills',
    ],
    canonicalQuery: '?scene=history',
    docUrl: `${REPO_BLOB_BASE}/ROADMAP.md#2-present--active-sprint-p0-launch-hygiene`,
    docLabel: 'ROADMAP · Chrome & ⌘K',
    sceneName: 'History',
    shape: 'octahedron',
    accent: '#a78bfa',
    position: [-1.62, 1.05, 0.72],
    tags: ['command', 'ppr', 'aesthetics', 'spacetime', 'history', 'achievements', 'mobile'],
  },
  {
    id: 'visitors-pipeline',
    title: 'Live Clickstream Pipeline & Full-Site 3D Arch (9V · 6E)',
    shortLabel: 'Visitors 9V·6E',
    status: 'shipped',
    temporalBand: 'past',
    phase: 'shipped',
    phaseLabel: 'Shipped · P0.2 & P2.4',
    whatItDoes:
      'Streams zero-PII navigation arcs live through FastAPI, Confluent Kafka, Cloud Scheduler, Cloud Run Job, Firestore & BigQuery alongside Cloud Run Gemini /chat + sqlglot AST Guardrails.',
    howToInteract:
      'Watch real-time gold/cyan navigation arcs or open ?scene=visitors&arch=1 (or click 3D ARCH on Home) to inspect all 9 system nodes and 6 hyperedges.',
    deliverables: [
      'Scale-to-zero $0/mo idle GCP + Confluent Cloud Kafka (3 partitions) pipeline',
      'Per-IP slowapi rate limiting (30/min via X-Forwarded-For) + zero-PII Pydantic v2',
      'P0.2 Dedicated Cloud Scheduler vertex + P2.4 Full-Site 9V·6E Gemini /chat + sqlglot AST hyperedge',
    ],
    canonicalQuery: '?scene=visitors&arch=1',
    docUrl: `${REPO_BLOB_BASE}/backend/README.md`,
    docLabel: 'Backend Runbook ↗',
    sceneName: 'Visitors',
    shape: 'dodecahedron',
    accent: '#22d3ee',
    position: [-1.96, 0.16, -0.58],
    tags: ['visitors', 'kafka', 'cloud run', 'scheduler', 'firestore', 'streaming', 'pipeline'],
  },
  {
    id: 'bigquery-sql',
    title: 'BigQuery Analytics SQL Showcase',
    shortLabel: 'BigQuery SQL',
    status: 'shipped',
    temporalBand: 'past',
    phase: 'shipped',
    phaseLabel: 'Shipped · Data Eng',
    whatItDoes:
      'Demonstrates production Standard SQL for 30-min sessionization, transition funnels, 7-day rolling active sessions, and Kafka offset skew checks.',
    howToInteract:
      'Open the SQL runbook directly or ask the ⌘K Live Agent to summarize live BigQuery clickstream metrics with read-only AST-guarded SQL.',
    deliverables: [
      '4 production Standard SQL queries with partition pruning & clustering',
      'sqlglot AST guardrail validator (SELECT/CTE-only, partition filter, 50 MB billed cap)',
    ],
    canonicalQuery: '?scene=visitors',
    docUrl: `${REPO_BLOB_BASE}/backend/sql/analytics_queries.sql`,
    docLabel: 'analytics_queries.sql ↗',
    sceneName: 'Visitors',
    shape: 'cylinder',
    accent: '#f97316',
    position: [-0.84, 0.42, -0.96],
    tags: ['bigquery', 'sql', 'analytics', 'sessionization', 'partition', 'sqlglot'],
  },
  {
    id: 'hypergraph-encyclopedia',
    title: 'T₀ Hypergraph Encyclopedia & 3D Witnesses',
    shortLabel: 'Encyclopedia',
    status: 'shipped',
    temporalBand: 'past',
    phase: 'shipped',
    phaseLabel: 'Shipped · Workbench',
    whatItDoes:
      'Computes exact combinatorial invariants (ν, τ, ν*=τ*, Kőnig, Helly, GYO, VC-dim, |Aut(H)|, Nerve β) with live 3D witness highlighting and DB upload.',
    howToInteract:
      'Click 3D spheres to audition canonical audio, toggle Dual H* comparison, illuminate invariant witnesses, or drop a CSV/JSON database.',
    deliverables: [
      '34 T₀ catalog hypergraphs + exact LP duality & automorphism orbit solvers',
      'Side-by-side Dual H* comparison, Hypergraph Puzzle mode & Research Interop export',
      '1:1 canonical URL deep-linking (?scene=hypergraphs&id=...&witness=...)',
    ],
    canonicalQuery: '?scene=hypergraphs&id=e3-03&witness=tau',
    docUrl: `${REPO_BLOB_BASE}/ROADMAP.md#full-3d-hypergraph-researcher-workbench-13-live-scenes`,
    docLabel: 'ROADMAP · Workbench',
    sceneName: 'Hypergraphs',
    shape: 'dodecahedron',
    accent: '#ff2a5f',
    position: [-2.96, -0.56, 0.28],
    tags: ['hypergraphs', 'encyclopedia', 'invariants', 'witness', 'helly', 'konig', 'dual'],
  },
  {
    id: 'conjectures-hunter',
    title: 'Conjectures Lab & Counterexample Hunter',
    shortLabel: 'Conjectures',
    status: 'shipped',
    temporalBand: 'past',
    phase: 'shipped',
    phaseLabel: 'Shipped · Workbench',
    whatItDoes:
      'Tests open combinatorial conjectures (Frankl, Ryser, Property B, Sunflowers, Reconstruction twin-decks) with an evolutionary Counterexample Hunter.',
    howToInteract:
      'Switch conjecture tabs, inspect Fano F₇ / Pasch / K₄⁽³⁾ twin-decks in 3D, or launch the autonomous Counterexample Hunter from ⌘K.',
    deliverables: [
      'Live union-closure gauge for Frankl (1979) vs Gilmer / 0.38234 / 0.50 bounds',
      'Side-by-side non-reconstructible K₄⁽³⁾ twin-deck verifier & evolutionary Hunter',
    ],
    canonicalQuery: '?scene=conjectures&conjecture=frankl&preset=bench-fano',
    docUrl: `${REPO_BLOB_BASE}/ROADMAP.md#full-3d-hypergraph-researcher-workbench-13-live-scenes`,
    docLabel: 'ROADMAP · Conjectures',
    sceneName: 'Conjectures',
    shape: 'icosahedron',
    accent: '#fbbf24',
    position: [-2.22, -1.56, 0.56],
    tags: ['conjectures', 'frankl', 'ryser', 'fano', 'reconstruction', 'hunter'],
  },
  {
    id: 'visual-proofs',
    title: 'Visual Proofs Atlas & Formal Glossary',
    shortLabel: 'Visual Proofs',
    status: 'shipped',
    temporalBand: 'past',
    phase: 'shipped',
    phaseLabel: 'Shipped · Workbench',
    whatItDoes:
      'Animates step-by-step 3D theorems (Berge–Gilmore duality, LP Sandwich & Kőnig Gap, GYO Database Acyclicity) with cross-linked glossary jumps.',
    howToInteract:
      'Step forward/back through 3D proof stages, toggle cyclic vs. acyclic GYO join reduction, or jump from glossary terms straight to live witnesses.',
    deliverables: [
      'Animated 3D walkthroughs for Berge–Gilmore, LP Sandwich (Fano F₇) & GYO Joins',
      'Cross-linked formal combinatorial glossary with direct deep-link jumps',
    ],
    canonicalQuery: '?scene=proofs&proof=berge-gilmore&step=1',
    docUrl: `${REPO_BLOB_BASE}/ROADMAP.md#full-3d-hypergraph-researcher-workbench-13-live-scenes`,
    docLabel: 'ROADMAP · Proofs',
    sceneName: 'VisualProofs',
    shape: 'octahedron',
    accent: '#c084fc',
    position: [-1.14, -1.36, 0.34],
    tags: ['proofs', 'berge', 'gilmore', 'lp', 'gyo', 'theorem', 'glossary'],
  },
  {
    id: 'sieve-cube-ops',
    title: 'Boolean Sieve, n=4 Slices, Cube & Ops',
    shortLabel: 'Sieve · Cube · Ops',
    status: 'shipped',
    temporalBand: 'past',
    phase: 'shipped',
    phaseLabel: 'Shipped · Workbench',
    whatItDoes:
      'Spawns custom 3D property lattices from zero-eval Boolean queries, bounded n=4 non-Kőnig slices, the 3D (D/O/S) Relation Cube, and algebra ops.',
    howToInteract:
      'Run queries like "NOT Helly AND |Aut(H)| >= 6", toggle 2-ary/3-ary Nerve overlays, or combine hypergraphs via Direct Sum, Tensor & Tr(H).',
    deliverables: [
      'Zero-eval Boolean Query Sieve + on-demand bounded n=4 T₀ non-Kőnig slices',
      '3D (D/O/S) Relation Cube, Combinatorial Operations & Quasicrystal Vault',
    ],
    canonicalQuery: '?scene=gallery&query=%7CAut%28H%29%7C+%3E%3D+6',
    docUrl: `${REPO_BLOB_BASE}/ROADMAP.md#full-3d-hypergraph-researcher-workbench-13-live-scenes`,
    docLabel: 'ROADMAP · Sieve & Ops',
    sceneName: 'PropertyGallery',
    shape: 'torus',
    accent: '#00b4ff',
    position: [-2.56, -1.24, -0.78],
    tags: ['sieve', 'boolean', 'cube', 'ops', 'n4', 'gallery', 'relation', 'transversal'],
  },
  {
    id: 'acoustic-loom',
    title: 'Acoustic Loom & Lissajous / Random Audio',
    shortLabel: 'Acoustic Loom',
    status: 'shipped',
    temporalBand: 'past',
    phase: 'shipped',
    phaseLabel: 'Shipped · Web Audio',
    whatItDoes:
      'Proves time–pitch transposition duality (M ↔ Mᵀ) geometrically in 3D and synthesizes stochastic, tempo-curve, and Lissajous hypergraph rhythms.',
    howToInteract:
      'Rotate the Acoustic Loom 90° to hear M transpose into Mᵀ, or open Encyclopedia Sound/Random drawers to sample Poisson/Zipf & Lissajous rhythms.',
    deliverables: [
      '90° geometric time–pitch duality proof in SoundProofScene.js',
      'Discrete N distributions (Poisson, Zipf, Binomial, Geometric) + Lissajous phase curves',
    ],
    canonicalQuery: '?scene=soundproof',
    docUrl: `${REPO_BLOB_BASE}/ROADMAP.md#full-3d-hypergraph-researcher-workbench-13-live-scenes`,
    docLabel: 'ROADMAP · Acoustics',
    sceneName: 'SoundProof',
    shape: 'cylinder',
    accent: '#34d399',
    position: [-0.82, -0.44, 0.92],
    tags: ['audio', 'soundproof', 'loom', 'lissajous', 'random', 'webaudio', 'duality'],
  },

  // =========================================================================
  // PRESENT — ACTIVE SPRINT (Pulsing Highlight Beacons)
  // =========================================================================
  {
    id: 'p1-cloud-run-cutover',
    title: 'P1.5: Live Cloud Run Gemini /chat & BigQuery Cutover',
    shortLabel: 'P1.5 Live AI Agent',
    status: 'shipped',
    temporalBand: 'past',
    phase: 'shipped',
    phaseLabel: 'Shipped · P1.1–P1.5',
    whatItDoes:
      'Runs the zero-key FastAPI Gemini + read-only BigQuery Text-to-SQL agent live on scale-to-zero Cloud Run (us-east1) wired into jordanbunger.info via VITE_AGENT_API_URL.',
    howToInteract:
      'Press ⌘K anywhere on the site to ask about live BigQuery clickstream metrics, pilot 3D scenes, inspect collapsible SQL traces, or chat in any of the 8 supported locales.',
    deliverables: [
      'P1.1–P1.4 Shipped: FastAPI /chat, sqlglot AST guardrails (50 MB cap), zero-key Live mode & SQL transparency pills',
      'P1.5 Shipped: portfolio-agent-sa IAM, Secret Manager gemini-api-key, Cloud Run deploy (--min-instances=0) & GitHub Actions VITE_AGENT_API_URL cutover',
    ],
    canonicalQuery: '?scene=visitors',
    docUrl: `${REPO_BLOB_BASE}/backend/agent/main.py`,
    docLabel: 'backend/agent/main.py ↗',
    sceneName: 'Visitors',
    shape: 'octahedron',
    accent: '#34d399',
    position: [0.34, 0.92, 0.18],
    tags: ['p1', 'gemini', 'cloud run', 'bigquery', 'agent', 'sql', 'shipped'],
  },
  {
    id: 'p2-full-architecture',
    title: 'P2.4: Full-Site 3D Systems Architecture (9V · 6E) & Home Entry',
    shortLabel: 'P2.4 Full 3D Arch',
    status: 'shipped',
    temporalBand: 'past',
    phase: 'shipped',
    phaseLabel: 'Shipped · P2.1–P2.4',
    whatItDoes:
      'Unites Kafka/BigQuery streaming with Cloud Run Gemini /chat + sqlglot AST Guardrails in a 9V · 6E 3D architecture view accessible directly from Home.',
    howToInteract:
      'Teleport directly to ?scene=visitors&arch=1 or click the ⬡ 3D ARCH pill on Home’s recursive Droste self-portal.',
    deliverables: [
      'P2.1–P2.3 Shipped: Unified siteAtlas.js manifest, SiteAtlasScene & 1-click Teleport Live',
      'P2.4 Shipped: 9V · 6E full-platform 3D systems topology + Home Droste 3D ARCH entry & ?scene=visitors&arch=1',
    ],
    canonicalQuery: '?scene=visitors&arch=1',
    docUrl: `${REPO_BLOB_BASE}/ROADMAP.md#p2--interactive-3d-site-atlas-full-site-architecture--living-docs`,
    docLabel: 'ROADMAP · P2 Plan',
    sceneName: 'Visitors',
    shape: 'dodecahedron',
    accent: '#22d3ee',
    position: [0.64, -0.36, -0.26],
    tags: ['p2', 'architecture', 'atlas', 'hypergraph', 'home', 'active'],
  },

  // =========================================================================
  // FUTURE — PLANNED & CREATIVE BACKLOG (Translucent Wireframe Ghost Nodes)
  // =========================================================================
  {
    id: 'p3-ambient-soundtrack',
    title: 'P3: Hypergraph-Aligned Ambient Soundtrack & 3D Resonator',
    shortLabel: 'Ambient 3D Synth',
    status: 'shipped',
    temporalBand: 'past',
    phase: 'shipped',
    phaseLabel: 'Shipped · P3.1–P3.4',
    whatItDoes:
      'Generates pure Web Audio ambient pads & motifs tuned to NAV_HYPEREDGES trails, auto-ducking & locking harmony around foreground math audio.',
    howToInteract:
      'Click the top-right Music pill or press [M] to open the draggable 3D Harmonic Resonator (Volume · Warmth · Density), or tap the companion orb in SoundProofScene.',
    deliverables: [
      'P3.1 Independent Web Audio ambient engine (src/audio/ambientSoundtrack.js) + top-right Music pill',
      'P3.2 NAV_HYPEREDGES harmony mapping & 8-aesthetic timbre tinting (src/math/ambientHarmony.js)',
      'P3.3 Smart -11 dB auto-ducking & scale-lock + P3.4 draggable 3D Harmonic Resonator & SoundProof orb',
    ],
    canonicalQuery: '?scene=soundproof',
    docUrl: `${REPO_BLOB_BASE}/ROADMAP.md#p3--global-hypergraph-aligned-ambient-soundtrack`,
    docLabel: 'ROADMAP · P3 Shipped',
    sceneName: 'SoundProof',
    shape: 'torus',
    accent: '#c084fc',
    position: [-0.22, -1.32, 1.38],
    tags: ['p3', 'soundtrack', 'ambient', 'audio', 'ducking', 'resonator', 'shipped'],
  },
  {
    id: 'p4-games-hub',
    title: 'P4: 3D Games Hub & Hypergraph Puzzle Constellation',
    shortLabel: 'Games Hub',
    status: 'shipped',
    temporalBand: 'past',
    phase: 'shipped',
    phaseLabel: 'Shipped · P4.1–P4.3',
    whatItDoes:
      'Introduces clean /games and /games/puzzles routing, a live Games portal inside Home PROJECTS, a self-solving 3D Games Hub hypergraph, and a 12-stage 3D Puzzle Constellation.',
    howToInteract:
      'Enter the Games crystal portal from Home (or /games), watch the live self-solving hypergraph portal, and click into /games/puzzles to launch any stage in 1 click.',
    deliverables: [
      'Clean SPA path routing (/games, /games/puzzles) + HomeCube PROJECTS portal & Droste mirror',
      '3D GamesScene hypergraph hub with continuous self-solving puzzle preview portal',
      '12-stage 4-tier 3D PuzzleHubScene constellation with persistent localStorage progress',
    ],
    canonicalQuery: '/games',
    docUrl: `${REPO_BLOB_BASE}/ROADMAP.md#p4--3d-games-hub--hypergraph-puzzle-constellation`,
    docLabel: 'ROADMAP · P4 Shipped',
    sceneName: 'Games',
    shape: 'octahedron',
    accent: '#34d399',
    position: [-0.42, 1.64, -0.82],
    tags: ['p4', 'games', 'puzzles', 'constellation', 'hub', 'playable', 'shipped'],
  },
  {
    id: 'p5-breadcrumbs-a11y',
    title: 'P5: Hypergraphical Breadcrumbs, WCAG a11y & Reduced Motion',
    shortLabel: 'P5 Breadcrumbs & a11y',
    status: 'shipped',
    temporalBand: 'past',
    phase: 'shipped',
    phaseLabel: 'Shipped · P5.1–P5.2',
    whatItDoes:
      'Adds aesthetic-aware site-hierarchy breadcrumbs with NAV_HYPEREDGES peer popovers, prefers-reduced-motion 3D support, modal focus traps, WCAG 2.1.4 shortcut gating & WebGL HTML fallback.',
    howToInteract:
      'Navigate any scene to use the top-left hierarchy breadcrumbs or open the top-right Accessibility popover for Reduced Motion, Spoken Tour & Keyboard Portal Mirror.',
    deliverables: [
      'P5.1 Hypergraphical site-hierarchy breadcrumbs (BreadcrumbHUD + siteHierarchy.js) across all 8 aesthetics',
      'P5.2 Reduced-motion 3D controls, aria-live announcements, focus traps, WCAG 2.1.4 toggle & WebGLFallback',
    ],
    canonicalQuery: '?scene=atlas',
    docUrl: `${REPO_BLOB_BASE}/ROADMAP.md#p5--spatial-hypergraph-breadcrumbs--accessibility-a11y`,
    docLabel: 'ROADMAP · P5 Shipped',
    sceneName: 'SiteAtlas',
    shape: 'octahedron',
    accent: '#34d399',
    position: [-0.15, 2.38, 1.42],
    tags: ['p5', 'breadcrumbs', 'wcag', 'a11y', 'reduced-motion', 'fallback', 'shipped'],
  },
  {
    id: 'p6-multilingual-i18n',
    title: 'P6: 8-Locale i18n, Spoken Audio Tours & 3D Holographic Live Agent',
    shortLabel: 'i18n & Holo Agent',
    status: 'shipped',
    temporalBand: 'past',
    phase: 'shipped',
    phaseLabel: 'Shipped · P6.1–P6.4',
    whatItDoes:
      'Delivers 8-locale i18n across chrome, 3D labels, /docs/, Workbench, Visual Proofs, and ⌘K/backend, plus Web Speech guided tours and a 3D Faceted Holographic Live Agent avatar with live word-highlighted captions.',
    howToInteract:
      'Click the bottom-right 3D Holographic Agent bust to maximize and converse, toggle Voice for -14 dB ducked multilingual TTS, or switch languages via the top-right locale pill.',
    deliverables: [
      'P6.1–P6.2 Shipped: 8-locale i18n core, ?lang= URL sync, reactive 3D labels, /docs/, Proofs/Conjectures & ⌘K/backend localization',
      'P6.3 Shipped: Multilingual Web Speech API narrator & guided audio tours with -14 dB ambient ducking',
      'P6.4 Shipped: 3D Faceted Holographic Live Agent avatar (HolographicAgentAvatar.js) rendered in EffectComposer with Fresnel scanlines, audio-reactive visor & live captions',
    ],
    canonicalQuery: '?scene=home',
    docUrl: `${REPO_BLOB_BASE}/ROADMAP.md#p6--site-wide-internationalization-i18n-spoken-accessibility--3d-holographic-live-agent`,
    docLabel: 'ROADMAP · P6 Shipped',
    sceneName: 'Home',
    shape: 'icosahedron',
    accent: '#38bdf8',
    position: [1.18, 1.32, 1.12],
    tags: ['p6', 'i18n', 'multilingual', 'locales', 'accessibility', 'speech', 'hologram', 'avatar', 'shipped'],
  },
  {
    id: 'p7-synth-dj-deck',
    title: 'P7: 3D Interactive Synth / DJ Deck & Copyright-Safe AI Audio Steering',
    shortLabel: 'P7 3D Synth Deck',
    status: 'shipped',
    temporalBand: 'past',
    phase: 'shipped',
    phaseLabel: 'Shipped · P7.1–P7.2',
    whatItDoes:
      'Upgrades HarmonicResonator3D and ambientSoundtrack into a playable 3D synth & DJ deck (Ambient + Rhythmic 16-step sequencer, 4 stems, 3D FX pads) steered by validated copyright-safe DSP patches.',
    howToInteract:
      'Press [M] to open the 3D Synth / DJ Deck, switch to Rhythmic mode, drag 3D rings or tap corner FX pads, or prompt a mood inside AI Steer or ⌘K.',
    deliverables: [
      'P7.1 Shipped: 16-step lookahead Web Audio sequencer, 4-stem crossfader (Sub/Pad/Groove/Shimmer), mode-aware 3D rings & 4 corner live FX pads across 8 aesthetics & 8 locales',
      'P7.2 Shipped: Pure-JS & Pydantic DSP patch guardrails, Cloud Run /music-patch JSON-schema steering, ⌘K steer_soundtrack tool & instant local mood fallback',
    ],
    canonicalQuery: '?scene=soundproof',
    docUrl: `${REPO_BLOB_BASE}/ROADMAP.md#p7--3d-interactive-synthesizer--dj-deck--copyright-safe-prompt-steered-music`,
    docLabel: 'ROADMAP · P7 Shipped',
    sceneName: 'SoundProof',
    shape: 'torus',
    accent: '#c084fc',
    position: [1.34, -0.78, 1.24],
    tags: ['p7', 'synth', 'dj', 'audio', 'webaudio', 'dsp', 'gemini', 'shipped'],
  },
  {
    id: 'p8-data-structures-suite',
    title: 'P8: Unified 3D Data Structures & Mathematical Audiovisualization Suite',
    shortLabel: 'P8 Data Structures',
    status: 'active',
    temporalBand: 'present',
    phase: 'p8',
    phaseLabel: 'Active Sprint · P8.1–P8.6 Wave 2 Built Locally',
    whatItDoes:
      'Unifies 25 live 3D mathematical & CS audiovisualizers across 8 categories—Hypergraphs, Numbers, Cubes/ggplot, Graphs/Polytopes, Groups/Rings/Categories, Hyperbolic Geometry, Matroids/Tableaux, Turing/Neural, Markov/Info, CA/Fractals, Logic/Lattices, Game Theory/LP, Elliptic Curves/Lattices & Octrees/Bloom—inside a 4-ring 3D Structures Hub.',
    howToInteract:
      'Land in the 4-ring 3D Structures Hub (/structures), filter by 8 categories or search with Boolean queries, audition Canonical Soundproofs, and run Cross-Structure Operations & Conversions in 1 click.',
    deliverables: [
      'P8.1–P8.5 Shipped Locally: Pluggable Registry, 11 Core Structures (Hypergraphs, Numbers 0–ℂ, Sets/Posets, Lists/ASTs, Temporal, 3D Data Cubes, ggplot3D, Trees, Graphs, 4D Polytopes, Geographies) & 3D Structures Hub',
      'P8.6 Wave 1 Shipped Locally: Algebraic Groups/Cayley Tables, Topological Complexes/Manifolds/Knots (live ε Betti numbers), Analytic Complex/Fourier/ODE Fields, Automata/Petri/Quantum Bloch Circuits & Cross-Structure Operations/Relations Engine',
      'P8.6 Wave 2 Shipped Locally: 10 New Hubs (15 → 25 Live Hubs across 8 Categories): Rings/Fields/Categories, Hyperbolic Tilings ℍ², Matroids/Young Tableaux/MOLS/Steiner, Turing & Neural Autodiff Graphs, Markov/Bayesian/Hamming, CA/Fractals, Logic/Lattices/λ-Calculus, Game Theory/LP Polytopes, Elliptic Curves/LLL/Penrose & Octrees/Skip Lists/Bloom + Kronecker Product (A ⊗ B)',
    ],
    canonicalQuery: '/structures',
    docUrl: `${REPO_BLOB_BASE}/docs/STRUCTURE_PLUGINS.md`,
    docLabel: 'Plugin Contract · P8.1',
    sceneName: 'Structures',
    shape: 'dodecahedron',
    accent: '#fbbf24',
    position: [1.15, -1.65, -0.82],
    tags: ['p8', 'data-structures', 'cubes', 'grammar-of-graphics', 'polytopes', 'active'],
  },
  {
    id: 'p9-data-ai-encyclopedia',
    title: 'P9: Interactive 3D Data & AI Encyclopedia (84/84 Live Labs + WASM Sandboxes)',
    shortLabel: 'P9 Data & AI',
    status: 'shipped',
    temporalBand: 'past',
    phase: 'p9',
    phaseLabel: 'Shipped · P9.1–P9.5 Complete',
    whatItDoes:
      'Delivers all 14 domain groups and 84 bespoke 3D Senior Data & AI Engineering labs (/data-ai → /data-ai/<group> → /data-ai/<group>/<topic>) with deterministic SQL/Python simulators, 3D Architecture Blueprints, opt-in DuckDB-WASM & Pyodide execution, SoundProof Loom bridge, and 8-locale parity.',
    howToInteract:
      'Enter the 3D Neural Attention Lattice portal on Home or open /data-ai to step through any of the 84 labs, run live code in the Run tab, or launch Quiz Me.',
    deliverables: [
      'All 14 Groups × 6 Topics (84/84 bespoke 3D renderers & deterministic simulators across Waves 1–3)',
      'Opt-in client-side DuckDB-WASM (16 SQL labs) & Pyodide (68 Python labs) with 0 initial WASM bundle bloat',
    ],
    canonicalQuery: '/data-ai',
    docUrl: `${REPO_BLOB_BASE}/ROADMAP.md#p9--interactive-gamified-audiovisual-3d-data--ai-encyclopedia-flagship--high-priority--next-up`,
    docLabel: 'ROADMAP · P9 Shipped',
    sceneName: 'DataAIHub',
    shape: 'icosahedron',
    accent: '#e879f9',
    position: [1.85, 0.42, 0.92],
    tags: ['p9', 'data-ai', 'sql', 'transformers', 'attention', 'rag', 'mlops', 'encyclopedia', 'shipped'],
  },
  {
    id: 'p10-platform-polish',
    title: 'P10: Hall of Achievements, Home/Contact 3D Overhaul, Full-Site Telemetry & Agent v2',
    shortLabel: 'P10 Achievements & Sync',
    status: 'active',
    temporalBand: 'present',
    phase: 'p10',
    phaseLabel: 'Active Sprint · P10.1–P10.7',
    whatItDoes:
      'Separates Home PROFILE/PROJECTS hyperedges with 6 bespoke 3D miniatures, upgrades Contact to a parabolic satellite dish, expands telemetry & PPR across all 21 scenes + sub_routes, launches the Circular 3D Hall of Achievements (/achievements), ships Portfolio Agent v2 + 3D Tutor Quiz, and upgrades HistoryScene to a labeled branching 3D DAG.',
    howToInteract:
      'Open /achievements to browse all 50 trophies in a circular 3D rotunda (double-click any plinth to teleport), test ⌘K "explain what I’m looking at" or "Quiz Me", or explore the 21-scene Visitors constellation.',
    deliverables: [
      'Left/Right disjoint HomeCube hyperedges + 6 bespoke procedural 3D miniatures & Contact articulated parabolic dish',
      'Full-site 21-scene + sub_route telemetry, Circular 3D Hall of Achievements (/achievements), Agent v2 + 3D Tutor Quiz, filterable A11y directory, CI drift guard & Branching 3D History DAG',
    ],
    canonicalQuery: '/achievements',
    docUrl: `${REPO_BLOB_BASE}/ROADMAP.md#p10--site-wide-visual-overhaul-full-site-telemetry-hall-of-achievements--platform-sync`,
    docLabel: 'ROADMAP · P10',
    sceneName: 'AchievementsHall',
    shape: 'dodecahedron',
    accent: '#fbbf24',
    position: [2.45, -1.55, 0.72],
    tags: ['p10', 'achievements', 'trophies', 'home', 'contact', 'telemetry', 'agent', 'history', 'active'],
  },
  {
    id: 'backlog-geojson-globe',
    title: '3D GeoJSON Globe & Career Timeline',
    shortLabel: 'GeoJSON Globe',
    status: 'shipped',
    temporalBand: 'past',
    phase: 'shipped',
    phaseLabel: 'Shipped · Creative Backlog',
    whatItDoes:
      'Upgrades AboutScene into a stylized 3D GeoJSON globe with embedded country & US state/province outlines, clickable geographic pins, animated great-circle journey arcs, and a synchronized horizontal Career Timeline Scrubber.',
    howToInteract:
      'Click any 3D geographic pin (Bellingham → Bozeman → Berlin → Pittsburgh → Seattle → Bay Area), scrub the horizontal timeline, or launch autoplay with ?scene=about&stop=<id> deep-linking.',
    deliverables: [
      'Lightweight embedded RFC 7946 country + US state/Canadian province 3D GeoJSON outlines & quaternion slerp-to-pin focus',
      'Animated Haversine great-circle arcs, sub-bloom 3D pin labels & synchronized Career Timeline Scrubber across 8 aesthetics & 8 locales',
    ],
    canonicalQuery: '?scene=about&stop=berlin',
    docUrl: `${REPO_BLOB_BASE}/ROADMAP.md#4-creative-backlog-23-hrday-deep-dive-tier`,
    docLabel: 'ROADMAP · Shipped Backlog',
    sceneName: 'About',
    shape: 'icosahedron',
    accent: '#fb7185',
    position: [2.26, 1.48, -0.36],
    tags: ['shipped', 'globe', 'geojson', 'about', 'timeline', 'creative'],
  },
  {
    id: 'backlog-creative-lab',
    title: 'Creative Showcase (PDF / Blender / WGSL) & 3D Micro-Game',
    shortLabel: 'Creative Lab & Game',
    status: 'backlog',
    temporalBand: 'future',
    phase: 'backlog',
    phaseLabel: 'Creative Backlog',
    whatItDoes:
      'Showcases nonlinear playable PDF engines, YAML-driven procedural Blender pipelines, WebGPU/WGSL shaders, and a replayable 3D hypergraph micro-game.',
    howToInteract:
      'Scheduled in the 2–3 hr/day deep-dive tier — inspect the roadmap spec for upcoming shader, PDF engine, and arcade milestones.',
    deliverables: [
      'Interactive showcase nodes for ReportLab/PyMuPDF/Acrobat JS playable PDFs & Blender YAML',
      'Live WebGPU / WGSL shader experiments + timed 3D portal-chaining micro-game',
    ],
    canonicalQuery: null,
    docUrl: `${REPO_BLOB_BASE}/ROADMAP.md#4-creative-backlog-23-hrday-deep-dive-tier`,
    docLabel: 'ROADMAP · Backlog',
    sceneName: null,
    shape: 'tetrahedron',
    accent: '#94a3b8',
    position: [3.04, 0.26, 0.34],
    tags: ['backlog', 'pdf', 'blender', 'wgsl', 'webgpu', 'game', 'creative'],
  },
];

export const SITE_ATLAS_HYPEREDGES = [
  {
    id: 'he-portfolio-core',
    name: '3D Portfolio Core & Chrome',
    shortName: 'Core 3D',
    colorHex: 0x38bdf8,
    accent: '#38bdf8',
    members: ['home-droste', 'about-profile', 'contact-channels', 'ppr-command-nav', 'p4-games-hub', 'p5-breadcrumbs-a11y', 'p6-multilingual-i18n', 'p10-platform-polish'],
  },
  {
    id: 'he-data-ai',
    name: 'Streaming Data & AI Platform',
    shortName: 'Data & AI',
    colorHex: 0x22d3ee,
    accent: '#22d3ee',
    members: [
      'visitors-pipeline',
      'bigquery-sql',
      'ppr-command-nav',
      'p1-cloud-run-cutover',
      'p2-full-architecture',
      'p9-data-ai-encyclopedia',
    ],
  },
  {
    id: 'he-workbench',
    name: 'Hypergraph Researcher Workbench',
    shortName: 'Workbench',
    colorHex: 0xff2a5f,
    accent: '#ff2a5f',
    members: [
      'hypergraph-encyclopedia',
      'conjectures-hunter',
      'visual-proofs',
      'sieve-cube-ops',
      'p8-data-structures-suite',
    ],
  },
  {
    id: 'he-audio',
    name: 'Generative & Adaptive Audio',
    shortName: 'Audio',
    colorHex: 0xc084fc,
    accent: '#c084fc',
    members: ['acoustic-loom', 'p3-ambient-soundtrack', 'p7-synth-dj-deck', 'p8-data-structures-suite', 'p9-data-ai-encyclopedia'],
  },
  {
    id: 'he-creative',
    name: 'Creative Engineering Frontier',
    shortName: 'Creative',
    colorHex: 0xfbbf24,
    accent: '#fbbf24',
    members: ['p2-full-architecture', 'p4-games-hub', 'backlog-geojson-globe', 'backlog-creative-lab'],
  },
];

const NODE_BY_ID = new Map(SITE_ATLAS_NODES.map((n) => [n.id, n]));
const HYPEREDGE_BY_ID = new Map(SITE_ATLAS_HYPEREDGES.map((he) => [he.id, he]));

export function normalizeAtlasFilter(filterId) {
  const clean = String(filterId || '').toLowerCase().trim();
  if (clean === 'shipped' || clean === 'active' || clean === 'future') return clean;
  return 'all';
}

export function nodeMatchesAtlasFilter(node, filterId = 'all') {
  if (!node) return false;
  const f = normalizeAtlasFilter(filterId);
  if (f === 'all') return true;
  if (f === 'shipped') return node.status === 'shipped';
  if (f === 'active') return node.status === 'active';
  if (f === 'future') return node.status === 'planned' || node.status === 'backlog';
  return true;
}

export function filterAtlasNodes(filterId = 'all') {
  return SITE_ATLAS_NODES.filter((node) => nodeMatchesAtlasFilter(node, filterId));
}

export function getAtlasNodeById(id) {
  if (!id) return null;
  return NODE_BY_ID.get(String(id)) || null;
}

export function getAtlasHyperedgeById(id) {
  if (!id) return null;
  return HYPEREDGE_BY_ID.get(String(id)) || null;
}

export function getAtlasHyperedgesForNode(nodeId) {
  return SITE_ATLAS_HYPEREDGES.filter((he) => he.members.includes(nodeId));
}

export function getAtlasStats() {
  const shipped = SITE_ATLAS_NODES.filter((n) => n.status === 'shipped').length;
  const active = SITE_ATLAS_NODES.filter((n) => n.status === 'active').length;
  const planned = SITE_ATLAS_NODES.filter((n) => n.status === 'planned').length;
  const backlog = SITE_ATLAS_NODES.filter((n) => n.status === 'backlog').length;
  return {
    all: SITE_ATLAS_NODES.length,
    shipped,
    active,
    planned,
    backlog,
    future: planned + backlog,
    hyperedges: SITE_ATLAS_HYPEREDGES.length,
  };
}

/**
 * Computes PCA-oriented 3D ellipsoid envelopes for every semantic hyperedge
 * using the portfolio's existing fitPCAEllipsoid primitive.
 */
export function computeAtlasHyperedgeEnvelopes(padding = 0.62) {
  return SITE_ATLAS_HYPEREDGES.map((he, idx) => {
    const pts = he.members
      .map((id) => NODE_BY_ID.get(id)?.position)
      .filter((p) => Array.isArray(p) && p.length === 3);
    const shape = fitPCAEllipsoid(pts, idx, padding);
    return {
      ...he,
      shape: {
        ...shape,
        colorHex: he.colorHex,
      },
    };
  });
}
