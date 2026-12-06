# Jordan Bunger Portfolio (`jordanbunger.info`) — Public Engineering Roadmap

A living, public engineering roadmap tracking what is **already shipped**, what is **in flight right now**, and what is **coming next** across the Three.js 3D portfolio, live clickstream data pipeline, and 3D Hypergraph Researcher Workbench.

- **Live Site:** [https://jordanbunger.info](https://jordanbunger.info)
- **Interactive Doc Index:** [`/docs/`](https://jordanbunger.info/docs/) ([`public/docs/index.html`](public/docs/index.html))
- **System Overview & Runbooks:** [`README.md`](README.md) · [`backend/README.md`](backend/README.md) · [`backend/sql/analytics_queries.sql`](backend/sql/analytics_queries.sql)

---

## Delivery Cadence & Scope Model

Work is organized into two explicit execution tiers so daily progress stays consistent, verifiable, and sustainable:

| Tier | Target Cadence | Purpose |
| :--- | :--- | :--- |
| **Core Roadmap (P0 → P8)** | **1 hr/day deliverables** | Small, self-contained slices with clear acceptance checks (launch hygiene, production AI/SQL backend, living 3D docs, adaptive audio, Games Hub, a11y, i18n/holographic agent, 3D synth, and unified data-structures suite). |
| **Repeating Release Tasks** | **Every meaningful update** | Recurring site-wide hygiene checklist (social preview refresh, Achievements Codex updates, and cross-scene dependency audits). |
| **Creative Engineering Backlog** | **2–3 hr/day deep dives** | Larger graphics, shader, geospatial, and WebGPU explorations scheduled independently from core sprint work. |

```mermaid
flowchart LR
  PAST["PAST · Shipped\nStreaming Pipeline +\n3D Hypergraph Workbench +\nPPR & ⌘K Navigator"]
  P0P3["P0–P3 · Shipped\nHygiene · Live Cloud Run AI/SQL ·\n3D Site Atlas + 9V·6E Arch · Ambient Audio"]
  P4["P4 · Games Hub Shipped\n/games + 12-Stage 3D Puzzle Hub\n(P4.4 Private Prototype Active)"]
  P5["P5 · UX & Reach Shipped\nHypergraph Breadcrumbs +\nWCAG a11y & Reduced Motion"]
  P6["P6 · Global & Embodied Shipped\n8-Locale i18n · Spoken Tours +\n3D Holographic Live Agent"]
  P7["P7 · Interactive Audio Shipped\n3D Synth / DJ Deck +\nCopyright-Safe AI Steering"]
  P8["P8 · Data Structures Suite (Active)\nMulti-Structure 3D AudioViz +\n3D Tables & Grammar of Graphics"]
  BACKLOG["Creative Backlog\nGeoJSON Globe + Timeline ·\nWebGPURenderer/TSL · PDF/Blender"]

  PAST --> P0P3 --> P4 --> P5 --> P6 --> P7 --> P8
  P4 -. "2-3 hr/day track" .-> BACKLOG
```

---

## Repeating Release & Maintenance Tasks

Run through this checklist on **every meaningful site update** before merging/deploying to `main`:

- [ ] **Refresh Social Preview (`public/preview.png`)**
  - Capture a fresh screenshot of the Home scene whenever visual layout, portals, hyperedge envelopes, lighting, or shaders change so Open Graph / social cards stay current.
- [ ] **Audit & Update Achievements Codex (`src/services/achievements.js`)**
  - Whenever new scenes, interactive mechanics, or milestones ship, evaluate whether new achievements should be added or existing unlock thresholds rebalanced (and update `src/ui/AchievementsHUD.js` counts/categories accordingly).
- [ ] **Cross-Scene Dependency & Impact Audit**
  - Before closing a feature, check the formalized dependency map below to ensure changes in one scene propagate cleanly to every coupled system:

| Change Trigger | Dependent Systems & Files to Review |
| :--- | :--- |
| **New / renamed scene or route** | [`src/SceneManager.js`](src/SceneManager.js), [`src/scenes/HomeCube.js`](src/scenes/HomeCube.js) (`PROJECTS`/`PROFILE` hyperedges if top-level), [`src/services/deepLinkRouter.js`](src/services/deepLinkRouter.js), [`src/math/navigationHypergraph.js`](src/math/navigationHypergraph.js) (PPR & `NAV_HYPEREDGES`), [`src/math/ambientHarmony.js`](src/math/ambientHarmony.js), [`src/ui/GlobalNavDock.js`](src/ui/GlobalNavDock.js), [`src/services/navigatorTools.js`](src/services/navigatorTools.js) (`⌘K`), [`src/services/achievements.js`](src/services/achievements.js), [`src/data/siteAtlas.js`](src/data/siteAtlas.js), `ROADMAP.md`, and [`public/docs/index.html`](public/docs/index.html). |
| **New HUD / 3D visual elements** | [`src/services/aestheticEngine.js`](src/services/aestheticEngine.js) across all 8 aesthetics (especially `atelier-light` & `risograph` contrast), mobile `<=860px` bottom-sheet clearance, and reduced-motion/keyboard accessibility. |
| **New foreground audio or SFX** | [`src/services/audioEngine.js`](src/services/audioEngine.js) master mute bus and [`src/audio/ambientSoundtrack.js`](src/audio/ambientSoundtrack.js) auto-ducking & harmonic lock hooks. |
| **Backend / data pipeline updates** | [`src/scenes/VisitorsScene.js`](src/scenes/VisitorsScene.js), P2.4 Full-Site Architecture view, [`backend/agent/profile_context.json`](backend/agent/profile_context.json), and [`README.md`](README.md). |
| **Visual Home scene changes** | [`public/preview.png`](public/preview.png) and Droste recursive miniature layers in [`src/scenes/HomeCube.js`](src/scenes/HomeCube.js). |
| **New data structures, operations, or cross-structure relations** | [`src/math/structures/index.js`](src/math/structures/index.js), [`src/scenes/structures/index.js`](src/scenes/structures/index.js), [`src/scenes/structures/structuresHubView.js`](src/scenes/structures/structuresHubView.js) (3D Structures Hub portals & interop filaments), [`src/scenes/HomeCube.js`](src/scenes/HomeCube.js) (apex `STRUCTURES` portal constellation + Droste mirror), [`src/math/nlNavigator.js`](src/math/nlNavigator.js), and [`tests/`](tests/). |

---

## 1. Past — Already Shipped on `main` (Baseline `468bcb7`)

Every item below is implemented, integrated through [`src/SceneManager.js`](src/SceneManager.js), and verified in the local test suites (`npm run test:math` — 30/30 passing; `pytest backend/tests`).

### Streaming Data Pipeline & Cloud Guardrails
- **Per-IP Rate Limiting (`slowapi`):** Enforces `30/minute` on `POST /events` in [`backend/producer/main.py`](backend/producer/main.py) using Cloud Run's `X-Forwarded-For` header with strict Pydantic v2 zero-PII validation and CORS allowlists.
- **Scale-to-Zero Event Pipeline (`$0/month` idle):** FastAPI Producer (Cloud Run Service) → Confluent Cloud Kafka (`portfolio-clickstream`, 3 partitions keyed by `session_id`) → bounded Python Consumer (Cloud Run Job triggered by Cloud Scheduler) → dual sinks (Firestore hot path + partitioned/clustered BigQuery cold path).
- **Production BigQuery SQL Showcase:** 4 analytical Standard SQL queries (sessionization/dwell time, transition matrix & conversion funnel, 7-day rolling active sessions on a date spine, and Kafka partition skew/offset integrity) in [`backend/sql/analytics_queries.sql`](backend/sql/analytics_queries.sql).
- **Recruiter & Operator Docs:** Architecture-first [`README.md`](README.md), GCP/Cloud Run deployment guide in [`backend/README.md`](backend/README.md), and Open Graph social preview ([`public/preview.png`](public/preview.png)).

### 3D Portfolio Core & Global Experience Systems
- **Single-Router Render Pipeline:** [`src/SceneManager.js`](src/SceneManager.js) owns routing, raycasting, and the unified `EffectComposer` (`RenderPass` → `GlobalNavDock` → `SpatialNavPrompts` → `UnrealBloomPass` → `OutputPass`).
- **3D `PROJECTS`/`PROFILE` Home Hyperedges & Droste Self-Portal:** [`src/scenes/HomeCube.js`](src/scenes/HomeCube.js) wraps live WebGL render-target portals inside 3D hyperedge envelopes and adds an infinite Droste fractal self-portal with `preserve` vs. `reset` viewpoint loop toggle.
- **Live Visitors Constellation & 3D Hypergraph Architecture:** [`src/scenes/VisitorsScene.js`](src/scenes/VisitorsScene.js) + [`src/ui/VisitorsHUD.js`](src/ui/VisitorsHUD.js) render real-time navigation arcs (optimistic gold self-pulses + staggered replay) alongside an interactive embedded 3D hypergraph pipeline view (`7V · 5E`, including Cloud Scheduler).
- **Global Controls & Gamification:**
  - **Achievements Codex & Toast Queue:** [`src/services/achievements.js`](src/services/achievements.js) & [`src/ui/AchievementsHUD.js`](src/ui/AchievementsHUD.js) (`[K]`).
  - **8 Visual Aesthetics:** Live palette/bloom/material engine in [`src/services/aestheticEngine.js`](src/services/aestheticEngine.js) & [`src/ui/AestheticPicker.js`](src/ui/AestheticPicker.js) (`[V]`).
  - **Spacetime Controls:** Camera framing, orbit/time controls in [`src/services/spacetimeControls.js`](src/services/spacetimeControls.js) & [`src/ui/SpacetimeHUD.js`](src/ui/SpacetimeHUD.js) (`[T]`).
  - **Persistent 3D Navigation Dock, History & Vault:** [`src/ui/GlobalNavDock.js`](src/ui/GlobalNavDock.js), [`src/scenes/HistoryScene.js`](src/scenes/HistoryScene.js), and [`src/scenes/FavoritesScene.js`](src/scenes/FavoritesScene.js).

### Full 3D Hypergraph Researcher Workbench (13 Live Scenes)
- **T₀ Encyclopedia, Invariants & Live 3D Witnesses:** [`src/scenes/HypergraphScene.js`](src/scenes/HypergraphScene.js), [`src/math/hypergraphInvariants.js`](src/math/hypergraphInvariants.js), and [`src/scenes/components/HypergraphMeshBuilder.js`](src/scenes/components/HypergraphMeshBuilder.js) compute exact ν, τ, ν* = τ*, Kőnig gap, Property B, Helly, Conformality, Balancedness, GYO α-acyclicity, VC-dimension, `|Aut(H)|`, and Nerve Betti numbers with live 3D witness highlighting.
- **Conjectures Lab & Autonomous Counterexample Hunter:** [`src/scenes/ConjecturesScene.js`](src/scenes/ConjecturesScene.js), [`src/math/conjectures.js`](src/math/conjectures.js), and [`src/services/tourAgent.js`](src/services/tourAgent.js) test Frankl, Ryser, Property B, Erdős–Rado Sunflowers, and Reconstruction twin-decks (`K₄⁽³⁾`).
- **Visual Proofs Atlas:** [`src/scenes/VisualProofsScene.js`](src/scenes/VisualProofsScene.js) & [`src/math/visualProofs.js`](src/math/visualProofs.js) animate step-by-step 3D theorems (Berge–Gilmore duality, LP Sandwich & Kőnig Gap, GYO Database Acyclicity) with cross-linked glossary jumps.
- **Boolean Query Sieve, `n = 4` Slices & 3D Relation Grids:** [`src/scenes/PropertyGalleryScene.js`](src/scenes/PropertyGalleryScene.js), [`src/scenes/RelationCubeScene.js`](src/scenes/RelationCubeScene.js), [`src/scenes/HypergraphOpsScene.js`](src/scenes/HypergraphOpsScene.js), [`src/math/hypergraphQuery.js`](src/math/hypergraphQuery.js), and [`src/math/hypergraphSlices4.js`](src/math/hypergraphSlices4.js).
- **Acoustic Loom & Random / Lissajous Generative Audio:** [`src/scenes/SoundProofScene.js`](src/scenes/SoundProofScene.js) (`M ↔ Mᵀ` time–pitch duality), [`src/audio/hypergraphAudio.js`](src/audio/hypergraphAudio.js), and [`src/math/stochasticRhythm.js`](src/math/stochasticRhythm.js) (discrete `N` distributions + stochastic, curve, and Lissajous rhythmic spacing).
- **Research Interop & 1:1 Canonical URLs:** [`src/math/hypergraphExport.js`](src/math/hypergraphExport.js), [`src/math/hypergraphImport.js`](src/math/hypergraphImport.js), and [`src/services/deepLinkRouter.js`](src/services/deepLinkRouter.js).
- **Navigation Intelligence & ⌘K Navigator:** Zhou–Huang–Schölkopf Hypergraph PPR 3D signposts ([`src/math/navigationHypergraph.js`](src/math/navigationHypergraph.js), [`src/ui/SpatialNavPrompts.js`](src/ui/SpatialNavPrompts.js)) plus the ⌘K Local Symbolic / BYOK Gemini command palette ([`src/ui/CommandNavigatorHUD.js`](src/ui/CommandNavigatorHUD.js), [`src/services/navigatorTools.js`](src/services/navigatorTools.js)) with 7 deterministic tools and 4-stop Persona Tours.

---

## 2. Present — Active Sprint (P0 Launch Hygiene)

Target: **1 hr/day deliverables** to finalize Week 1 launch polish across copy, architecture clarity, touch devices, and first-visit visual calm.

- [x] **P0.1 — Location Wording Alignment** *(completed locally)*
  - Updated [`src/ui/ContactHUD.js`](src/ui/ContactHUD.js) to: `Remote · US Relocation (Priority: Seattle, Bay Area, Pittsburgh)`.
  - Updated [`src/data/aboutTopics.js`](src/data/aboutTopics.js) (`04 // COORDINATES`, rendered in `AboutHUD`) to: `Open to Remote or US Relocation (Priority: Seattle, Bay Area, Pittsburgh)`.
- [x] **P0.2 — Dedicated Cloud Scheduler Node in Visitors 3D Architecture** *(completed locally)*
  - Added `scheduler` (`03b · TRIGGER`, `Cloud Scheduler`, `Cron → Cloud Run Job`) as the 7th interactive 3D node in [`src/ui/VisitorsHUD.js`](src/ui/VisitorsHUD.js) and [`src/scenes/VisitorsScene.js`](src/scenes/VisitorsScene.js), wrapped in a 5th `Scheduled Trigger` emerald hyperedge with an animated trigger pulse spline into `consumer` (`7V · 5E`).
- [x] **P0.3 — Public Living `ROADMAP.md` & Interactive Doc Index** *(completed locally)*
  - Published this living [`ROADMAP.md`](ROADMAP.md), created [`public/docs/index.html`](public/docs/index.html) (`/docs/`), and linked both from [`README.md`](README.md).
- [x] **P0.4 — Mobile & Touch QA Pass** *(completed locally)*
  - Fixed touch-tap raycasting in [`src/SceneManager.js`](src/SceneManager.js), added touch drag thresholds + two-finger pinch-to-zoom + `pointercancel` cleanup in [`src/services/spacetimeControls.js`](src/services/spacetimeControls.js), and isolated glassmorphic HUD card touch scrolling (`touch-action: pan-y; overscroll-behavior: contain`) from canvas Orbit drags.
  - Made Home 3D portal labels, `FavoriteQuasicrystal`, and scene portal pills tappable and viewport-clamped across narrow screens (`390×844`), tightened `GlobalNavDock` mobile spacing, and standardized bottom-sheet clearance across all 13 scenes.
  - Added a dedicated touch-accessible `⌘K` Command Navigator button and responsive mobile `⋯` overflow menu to the top-right header strip.
- [x] **P0.5 — UI Progressive-Disclosure Pass** *(completed locally)*
  - Defaulted `SpatialNavPrompts` ("Next Trails") to collapsed across all viewports (symmetric bottom-right pill on desktop, floating popover on mobile/tablet) and collapsed `SpacetimeHUD`'s bottom-left quick bar to a 1-click desktop pill (hidden on mobile in favor of the top-right `[T]` drawer).
  - Defaulted `HypergraphHUD`'s Researcher Workbench, Sound/Curves, Random Mode, Extremal Invariants, and Combinatorial Properties drawers to 1-click disclosure rows with inline summary chips, and added consistent 1-tap collapse toggles (auto-collapsed on mobile `<=860px`) across all Workbench & Scene HUDs.
  - Hardened high-contrast styling and 3D canvas sprite ink overrides across all 8 aesthetics—especially **Drafting Light** (`atelier-light`) and **Risograph / E-Ink** (`risograph`).

---

## 3. Future — Prioritized Phases (1 hr/day Deliverables)

### P1 — Live Cloud Run Gemini `/chat` Backend + Read-Only BigQuery Text-to-SQL
Upgrade the existing frontend ⌘K navigator from BYOK-only Gemini to a **zero-key live portfolio assistant** backed by Cloud Run, while preserving instant Local Symbolic mode and BYOK fallback.

- [x] **P1.1 — Cloud Run FastAPI `/chat` Service Skeleton** *(completed locally)*
  - Added standalone [`backend/agent/`](backend/agent/) FastAPI service (`main.py`, `gemini_client.py`, `Dockerfile`, `requirements.txt`, `.env.example`) with Secret Manager `GEMINI_API_KEY`, `slowapi` `15/minute` per-IP rate limiting (`X-Forwarded-For`), strict CORS locked to `jordanbunger.info` + `localhost`, grounded [`profile_context.json`](backend/agent/profile_context.json), and bounded multi-turn/token budgets (`--min-instances=0`).
- [x] **P1.2 — Read-Only BigQuery Text-to-SQL Tool & Guardrails** *(completed locally)*
  - Implemented hybrid [`backend/agent/sql_guardrails.py`](backend/agent/sql_guardrails.py) & [`backend/agent/tools.py`](backend/agent/tools.py) exposing curated `query_bigquery_stats` presets and AST-validated `query_clickstream_sql` (`sqlglot` BigQuery dialect) targeting `hyperspace-393119.portfolio_analytics.clickstream_events` with single-SELECT/CTE-only enforcement, strict table allowlist, mandatory `timestamp` partition filter, `LIMIT <= 100`, and `50 MB` `maximum_bytes_billed` cap.
- [x] **P1.3 — Wire Zero-Key Live Mode into `navigatorTools.js` & `CommandNavigatorHUD.js`** *(completed locally)*
  - Added `live` ("Cloud Run Live Agent") as the default zero-API-key provider alongside `local` (Local Symbolic) and `gemini` (BYOK) in [`src/services/navigatorTools.js`](src/services/navigatorTools.js) and [`src/ui/CommandNavigatorHUD.js`](src/ui/CommandNavigatorHUD.js), sharing all 7 client 3D tool declarations plus server-side BigQuery/profile tools, client-side 6-message conversation window, 3 recruiter-ready starter prompts, and seamless offline fallback to Local Symbolic.
- [x] **P1.4 — `"Tool called: ..."` Transparency Pills & SQL Inspector** *(completed locally)*
  - Rendered explicit `"Tool called: <name>()"` transparency pills with latency/row/bytes badges and collapsible BigQuery SQL & arguments inspectors inside [`src/ui/CommandNavigatorHUD.js`](src/ui/CommandNavigatorHUD.js) and [`src/ui/HistoryHUD.js`](src/ui/HistoryHUD.js) (`HistoryScene` agent traces), verified with pytest ([`backend/tests/test_agent.py`](backend/tests/test_agent.py)) and `npm run test:math`.
- [x] **P1.5 — Production Cloud Run Deploy & GitHub Variable Cutover** *(shipped)*
  - Provisioned `portfolio-agent-sa` (`roles/bigquery.jobUser`, `roles/bigquery.dataViewer`, `roles/secretmanager.secretAccessor`), enabled Secret Manager with `gemini-api-key`, deployed `backend/agent/` to Cloud Run (`us-east1`, `--min-instances=0`, `15/minute` per-IP + `250/day` global cap, `thinkingBudget: 0`, CORS locked to `jordanbunger.info` + `localhost`), configured `VITE_AGENT_API_URL` in GitHub Actions Repository Variables, and verified live `/health`, read-only BigQuery summary, 3D navigation, and P6.2 `locale: "ja"` responses.

### P2 — Interactive 3D Site Atlas, Full-Site Architecture & Living Docs
Turn `ROADMAP.md`, `/docs/`, and the site's growing systems topology into a navigable 3D hypergraph directly inside the portfolio.

- [x] **P2.1 — Unified Roadmap & Site Atlas Manifest** *(completed locally)*
  - Extracted the structured Past / Present / Future milestones, live scenes, canonical 1:1 deep-link URLs, and 5 semantic architecture hyperedges into [`src/data/siteAtlas.js`](src/data/siteAtlas.js) (`shipped` / `active` / `planned` / `backlog` status taxonomy + PCA ellipsoid envelope computation).
- [x] **P2.2 — `SiteAtlasScene` Temporal 3D Hypergraph** *(completed locally)*
  - Built [`src/scenes/SiteAtlasScene.js`](src/scenes/SiteAtlasScene.js) registered in [`src/SceneManager.js`](src/SceneManager.js) (accessible via the top-right `?` Atlas button, `?` shortcut, `⌘K`, and `?scene=atlas`), rendering Shipped solid luminous polyhedra, Active Sprint pulsing beacons, and Future translucent wireframe ghost nodes inside overlapping PCA 3D hyperedge envelopes across all 8 aesthetics and Spacetime controls.
- [x] **P2.3 — Live Deep-Link Jumps & Doc Sync** *(completed locally)*
  - Built [`src/ui/SiteAtlasHUD.js`](src/ui/SiteAtlasHUD.js) with `All · Shipped · Active · Future` filter pills, `"New here? Start 2-min Tour"` CTA, crisp 2-line `"What it does / How to interact"` doc cards, collapsible `ROADMAP.md` checklists, 1-click **"Teleport Live →"** jumps via [`deepLinkRouter.js`](src/services/deepLinkRouter.js), and 1:1 URL sync (`?scene=atlas&filter=&node=`).
- [x] **P2.4 — Full-Site 3D Systems Architecture & Home Hypergraph Evolution** *(completed locally)*
  - Extended [`src/scenes/VisitorsScene.js`](src/scenes/VisitorsScene.js) and [`src/ui/VisitorsHUD.js`](src/ui/VisitorsHUD.js) from `7V · 5E` to **`9V · 6E`**, uniting the Kafka/Scheduler/Firestore/BigQuery clickstream pipeline with the **Cloud Run Gemini `/chat` Agent** and **`sqlglot` AST Guardrails** inside a 6th violet `AI Analyst & Guardrails` 3D hyperedge envelope with live pulse splines.
  - Added canonical `?scene=visitors&arch=1` deep-link round-tripping in [`src/services/deepLinkRouter.js`](src/services/deepLinkRouter.js) and a localized `⬡ 3D ARCH` entry point directly on [`HomeCube.js`](src/scenes/HomeCube.js)'s recursive Droste `jordanbunger.info` self-portal.

### P3 — Global Hypergraph-Aligned Ambient Soundtrack
Introduce an opt-in, harmonically cohesive global soundscape that reacts to your position in the navigation hypergraph without ever competing with foreground mathematical audio.

- [x] **P3.1 — Independent Procedural Ambient Engine** *(completed locally)*
  - Built [`src/audio/ambientSoundtrack.js`](src/audio/ambientSoundtrack.js) sharing [`audioEngine.js`](src/services/audioEngine.js)'s gesture-unlocked `AudioContext` (5-voice detuned analog pad, sub-harmonic drone, LFO-modulated warmth lowpass, algorithmic stereo shimmer delay, and sparse glassy motifs with zero external audio files), persisted via an independent **Music toggle pill** separate from global SFX Mute (turning Music On auto-unmutes global Mute in 1 click while global Mute remains the master kill-switch).
- [x] **P3.2 — Scene-Adaptive Harmony Mapped to `NAV_HYPEREDGES`** *(completed locally)*
  - Built pure-JS [`src/math/ambientHarmony.js`](src/math/ambientHarmony.js) deriving tonal centers, pad voicings, motif scales, and aesthetic timbre tints across all 8 aesthetics from inverse-cardinality [`NAV_HYPEREDGES`](src/math/navigationHypergraph.js) membership and active hypergraph properties, crossfading smoothly on every scene transition (verified in [`tests/ambientSoundtrack.test.js`](tests/ambientSoundtrack.test.js)).
- [x] **P3.3 — Smart Auto-Ducking Around Workbench Audio** *(completed locally)*
  - Subscribed [`ambientSoundtrack.js`](src/audio/ambientSoundtrack.js) to [`hypergraphAudio.js`](src/audio/hypergraphAudio.js) (`subscribeState` & `subscribeParams`) so the ambient bed automatically ducks ~72% (`-11 dB`), pauses generative motifs, and locks its sustaining chord voicing to the active `rootFreq` and `scaleType` whenever Encyclopedia, Random Mode, Lissajous, or Acoustic Loom plays.
- [x] **P3.4 — Interactive 3D Soundtrack Controls** *(completed locally)*
  - Built the toggleable global **3D Harmonic Resonator** ([`src/ui/HarmonicResonator3D.js`](src/ui/HarmonicResonator3D.js), `[M]` shortcut, dedicated `SceneManager` `RenderPass` with draggable 3D orbital rings for Volume / Warmth / Density & clickable crystal core), top-right Music toggle pill next to Mute across all 8 aesthetics, and a compact embedded 3D Ambient Companion Orb inside [`SoundProofScene.js`](src/scenes/SoundProofScene.js).

### P4 — 3D Games Hub & Hypergraph Puzzle Constellation
Promote playable interactive projects into a dedicated `/games` 3D hub inside the Home `PROJECTS` hyperedge, backed by clean SPA routing and a 12-stage 3D Hypergraph Puzzle Constellation.

- [x] **P4.1 — Clean `/games` Routing, Home `PROJECTS` Portal & Cross-Scene Wiring** *(completed locally)*
  - Extended [`src/services/deepLinkRouter.js`](src/services/deepLinkRouter.js) and [`vite.config.js`](vite.config.js) (`base: '/'`) to support clean SPA pathnames (`/games`, `/games/puzzles`) alongside canonical `?scene=...` deep links with automatic root-path normalization.
  - Added a live `Games` octahedron crystal portal inside [`src/scenes/HomeCube.js`](src/scenes/HomeCube.js)'s `PROJECTS` hyperedge envelope (mirrored inside the recursive Droste self-portal) and wired `Games` + `PuzzleHub` across [`SceneManager.js`](src/SceneManager.js), [`navigationHypergraph.js`](src/math/navigationHypergraph.js), [`ambientHarmony.js`](src/math/ambientHarmony.js), [`GlobalNavDock.js`](src/ui/GlobalNavDock.js), [`navigatorTools.js`](src/services/navigatorTools.js), [`siteAtlas.js`](src/data/siteAtlas.js), and [`achievements.js`](src/services/achievements.js).
- [x] **P4.2 — 3D Games Hub Hypergraph (`GamesScene` + `GamesHUD`)** *(completed locally)*
  - Built [`src/scenes/GamesScene.js`](src/scenes/GamesScene.js) and [`src/ui/GamesHUD.js`](src/ui/GamesHUD.js) rendering an ordered 3D playable-projects hypergraph featuring a continuously self-solving 3D hypergraph puzzle portal alongside a sealed `CLASSIFIED // PROTOTYPE 02` placeholder node across all 8 aesthetics and mobile touch viewports.
- [x] **P4.3 — 3D Hypergraph Puzzle Constellation (`PuzzleHubScene` + `puzzleLadder.js`)** *(completed locally)*
  - Extracted the shared 12-stage progressive ladder and `localStorage` persistence store into pure-JS [`src/data/puzzleLadder.js`](src/data/puzzleLadder.js) shared with [`HypergraphHUD.js`](src/ui/HypergraphHUD.js).
  - Built [`src/scenes/PuzzleHubScene.js`](src/scenes/PuzzleHubScene.js) and [`src/ui/PuzzleHubHUD.js`](src/ui/PuzzleHubHUD.js) grouping all 12 stages across 4 PCA 3D tier envelopes (Foundations, Binary Relations, 3-Edge Structures, Extremal & Venn Mastery) with solved/strict/recommended visual states, 1-click stage launch into [`HypergraphScene.js`](src/scenes/HypergraphScene.js), and direct return links.
- [ ] **P4.4 — Unannounced Prototype Vertical Slice *(Private Development Track)***
  - Early vertical slice for Project 02 developed privately on a separate/unlisted track until ready for public unveiling as a free playable browser level on `/games`.

### P5 — Spatial Hypergraph Breadcrumbs & Accessibility (a11y)
Make the 3D hypergraphical portfolio effortless to orient in, keyboard-navigable, and inclusive across assistive technologies and motion preferences.

- [x] **P5.1 — Hypergraphical Site-Hierarchy Breadcrumbs** *(completed locally)*
  - Built pure-JS [`src/math/siteHierarchy.js`](src/math/siteHierarchy.js) and aesthetic-aware [`src/ui/BreadcrumbHUD.js`](src/ui/BreadcrumbHUD.js) tucked beneath `#ui-subtitle` across all 8 aesthetics and mobile `<=860px` viewports, displaying semantic site taxonomy (`Home › Projects › Games › Puzzle Hub` + sub-state leaves) alongside interactive `NAV_HYPEREDGES` membership chips with 1-click peer jumps, wired to `i18n.js` and complementing `HistoryScene` + `GlobalNavDock`.
- [x] **P5.2 — WCAG Accessibility & Reduced-Motion 3D Pass** *(completed locally)*
  - Built [`src/services/a11yService.js`](src/services/a11yService.js), unified top-right [`src/ui/A11yMenu.js`](src/ui/A11yMenu.js), and [`src/ui/WebGLFallback.js`](src/ui/WebGLFallback.js) wiring `prefers-reduced-motion: reduce` + manual `Auto / Reduced / Full` override into `SceneManager`, `spacetimeControls`, `HomeCube` Droste loops, camera swoops, and bloom pulses.
  - Added skip-to-navigation link, semantic DOM/ARIA 3D portal jump mirror, polite `aria-live` scene transition announcements, keyboard focus trapping across `⌘K`, Achievements, Aesthetic Picker, Spacetime, Locale Picker, and A11y popovers, WCAG 2.1.4 single-key shortcut gating (`V/T/K/M/?/WASD`), and a clean HTML fallback when WebGL is unavailable.

### P6 — Site-Wide Internationalization (i18n), Spoken Accessibility & 3D Holographic Live Agent
Expand global reach with 8-locale internationalization, multilingual spoken accessibility tours, and an expressive, embodied 3D presence for the live portfolio assistant.

- [x] **P6.1 — Zero-Dependency i18n Core, 8 Locales & Reactive 3D Sprite Labels** *(completed locally)*
  - Build a zero-dependency locale engine ([`src/services/i18n.js`](src/services/i18n.js) + `src/data/locales/`) supporting **8 core locales upfront** — **English (`en`, default), German (`de`), Spanish (`es`), French (`fr`), Brazilian Portuguese (`pt-BR`), Japanese (`ja`), Simplified Chinese (`zh-Hans`), and Korean (`ko`)** — with system CJK font stacks (zero webfont bloat), `localStorage` + `?lang=` URL sync, `<html lang>` / `dir` attributes (structured for future RTL), and a compact top-right locale picker across all 8 aesthetics and mobile overflow.
  - Localize Global Chrome (`SceneManager.js` headers & top bar), `AboutHUD`, `ContactHUD`, `GamesHUD`, and **3D canvas portal/dock sprite labels** (`HomeCube.js`, `GlobalNavDock.js` re-rendered cleanly on locale switch without rebuilding geometry), while preserving canonical mathematical symbols & proper names (`ν`, `τ`, `Kőnig`, `Helly`, `T₀`, `BigQuery`, `Kafka`).
- [x] **P6.2 — Living Docs (`/docs/` + `SiteAtlasHUD`), Hypergraph Workbench HUDs & `⌘K` Navigator Localization** *(completed locally)*
  - Extended [`src/data/locales/`](src/data/locales/index.js) (`p5p6Chrome.js` + `proofsAndConjectures.js`, 100% 8-locale parity) to localize `SiteAtlasHUD`, `/docs/index.html` (synced via `?lang=` & `localStorage`), `CommandNavigatorHUD` (starter prompts, mode hints, tool transparency pills), core Workbench HUD headers, and full Visual Proofs step narrations + Conjectures theorem statements while preserving canonical math notation (`ν, τ, Kőnig, Helly, T₀`).
  - Added active-locale propagation from [`src/services/navigatorTools.js`](src/services/navigatorTools.js) to Cloud Run `/chat` ([`backend/agent/main.py`](backend/agent/main.py) & [`backend/agent/gemini_client.py`](backend/agent/gemini_client.py)) and BYOK Gemini system prompts.
- [x] **P6.3 — Multilingual Spoken Accessibility & Guided Audio Tours** *(completed locally)*
  - Built zero-asset Web Speech API narrator ([`src/services/speechNarrator.js`](src/services/speechNarrator.js)) with BCP-47 voice matching across all 8 locales, wired into [`audioEngine.js`](src/services/audioEngine.js) master mute kill-switch and [`ambientSoundtrack.js`](src/audio/ambientSoundtrack.js) automatic `-14 dB` speech ducking (`setSpeechDucking`).
  - Upgraded [`src/services/tourAgent.js`](src/services/tourAgent.js) with localized 8-locale spoken guided tour narration, Voice/Replay/Pause/Next controls, and graceful timer fallback when voices are unavailable.
- [x] **P6.4 — 3D Animated Holographic Live Agent Avatar** *(completed locally)*
  - Built a minimizable/maximizable procedural **3D Faceted Hypergraph Construct Bust** ([`src/ui/HolographicAgentAvatar.js`](src/ui/HolographicAgentAvatar.js), [`src/math/holographicAgentState.js`](src/math/holographicAgentState.js), [`src/styles/holographic-agent.css`](src/styles/holographic-agent.css)) rendered cleanly inside [`SceneManager.js`](src/SceneManager.js)'s unified `EffectComposer` pipeline via a dedicated transparent `RenderPass` with custom Fresnel scanline GLSL shading, crisp geometric wireframe cage, orbital halo rings, and high-contrast ink/jewel-acrylic palettes across all 8 aesthetics (especially `atelier-light` & `risograph`).
  - Synchronized `idle`, `listening`, `thinking`, and `speaking` states across [`CommandNavigatorHUD.js`](src/ui/CommandNavigatorHUD.js), [`navigatorTools.js`](src/services/navigatorTools.js), [`tourAgent.js`](src/services/tourAgent.js), and [`speechNarrator.js`](src/services/speechNarrator.js) (including live `onboundary` word-highlighted localized captions, audio-reactive cyber-visor waveform modulation, opt-in voice with `-14 dB` ambient ducking, `a11yService.isReducedMotion()` calming, 1-click minimize/maximize/mute controls with `<=860px` mobile clearance, and the `Holographic Envoy` achievement).

### P7 — 3D Interactive Synthesizer / DJ Deck & Copyright-Safe Prompt-Steered Music
Evolve the P3 ambient engine from passive background soundscape into a playable 3D instrument with natural-language modulation.

- [x] **P7.1 — 3D Interactive Synthesizer & DJ Deck Controls** *(completed locally)*
  - Upgraded [`HarmonicResonator3D.js`](src/ui/HarmonicResonator3D.js) and [`ambientSoundtrack.js`](src/audio/ambientSoundtrack.js) into a playable 3D Synth / DJ Deck supporting both **Ambient** and **Rhythmic** modes: sample-accurate lookahead 16-step Web Audio sequencer (kick, snare, hi-hat, sub-bass, scale-locked arpeggiator & chord stabs, sidechain pad pumping), 7 groove presets (including Bjorklund Euclidean `E(5,16)`), mode-aware 3D orbital rings (BPM `55–160`, Cutoff `180–5200 Hz`, Resonance `Q 0.5–8.5`), 16-step beat-synced 3D halo ring, 4 clickable perimeter 3D live FX pads (`Filter Sweep`, `Beat Stutter`, `Arp Burst`, `Beat Drop`), and a compact 3-tab drawer (`Deck · Mix · AI Steer`) with a 4-stem crossfader (`Sub / Pad / Groove / Shimmer`) across all 8 aesthetics, 8 locales, and mobile touch viewports—preserving master mute, `-11 dB` foreground harmonic lock, and `-14 dB` speech ducking.
- [x] **P7.2 — Copyright-Safe Natural-Language Audio Steering** *(completed locally)*
  - Defined a strict, clamped pure-JS & Pydantic DSP patch schema ([`src/math/soundtrackPatch.js`](src/math/soundtrackPatch.js), [`backend/agent/music_patch.py`](backend/agent/music_patch.py)) guaranteeing zero copyrighted audio waveforms—emitting validated synthesis & music-theory parameter patches only.
  - Wired dual-entry prompt steering inside the 3D Deck (`AI Steer` tab + 6 curated vibe presets) and as an 8th `steer_soundtrack` client tool in `⌘K` ([`src/services/navigatorTools.js`](src/services/navigatorTools.js), [`src/math/nlNavigator.js`](src/math/nlNavigator.js), [`backend/agent/tools.py`](backend/agent/tools.py), [`backend/agent/main.py`](backend/agent/main.py) `POST /music-patch`) backed by Gemini structured JSON output with instant offline deterministic fallback, `Follow Scene` vs `Patch Locked` co-control, and 2 new Acoustics achievements.

### P8 — Unified 3D Data Structures & Mathematical Audiovisualization Suite
Supersede and superset the `Hypergraphs` Home portal with a generalized, parametric 3D audiovisualization laboratory (working route candidate: `/structures` or `/science`) inclusive of the existing Hypergraph Researcher Workbench.

- [x] **P8.1 — Modular Structure Registry, Canonical Soundproofs & Cross-Structure Interop** *(completed locally)*
  - Built the pluggable pure-JS Data Structure Registry ([`src/math/structureRegistry.js`](src/math/structureRegistry.js)), generalized Canonical Soundproof IR (`normalizeSoundproofSpec` / `transposeSoundproofSpec`), universal cross-structure Interop layer ([`src/math/structureInterop.js`](src/math/structureInterop.js): Suite JSON v1, CSV, Incidence & 2-Section Adjacency matrices, direct/BFS multi-hop & canonical-exchange converters), and flagship T₀ Hypergraph plugin ([`src/math/structures/hypergraphPlugin.js`](src/math/structures/hypergraphPlugin.js)).
  - Built [`src/scenes/StructuresScene.js`](src/scenes/StructuresScene.js), progressive-disclosure [`src/ui/StructuresHUD.js`](src/ui/StructuresHUD.js) (`Inspect · Soundproof · Interop` across all 8 aesthetics & 8 locales), pluggable 3D renderer registry (`src/scenes/structures/`), and generalized [`hypergraphAudio.js`](src/audio/hypergraphAudio.js) + [`SoundProofScene.js`](src/scenes/SoundProofScene.js) Acoustic Loom to play and 90°-transpose any structure's Soundproof IR.
  - Evolved [`HomeCube.js`](src/scenes/HomeCube.js)'s apex portal into `STRUCTURES` (twin-sphere Venn + orbital polyhedral halo mirrored inside Droste layers) routed cleanly to `/structures` while preserving 100% backward compatibility for all `?scene=hypergraphs...` and Workbench links, documented the plugin contract in [`docs/STRUCTURE_PLUGINS.md`](docs/STRUCTURE_PLUGINS.md), and added contract/interop tests ([`tests/structureRegistry.test.js`](tests/structureRegistry.test.js)).
- [x] **P8.2 — Numbers, Orders, Sequences, Text & Temporal Structures** *(completed locally)*
  - Shipped 4 pluggable pure-JS + Three.js 3D audiovisualizer packs in `/structures` covering all 11 P8.2 families: [`numbersPlugin.js`](src/math/structures/numbersPlugin.js) + [`numbersRenderer.js`](src/scenes/structures/numbersRenderer.js) (`0` nullity, `ℤ` prime/modular helix, `ℚ` Stern–Brocot & Farey mediant tree with Just-Intonation `1+p/q` Soundproofs, `ℝ` Cantor middle-thirds continuum, and `ℂ` stereographic Riemann sphere `S²`); [`ordersSetsPlugin.js`](src/math/structures/ordersSetsPlugin.js) + [`ordersSetsRenderer.js`](src/scenes/structures/ordersSetsRenderer.js) (unordered sets & 3D Hasse poset diagrams with Dilworth width & Order-Dual `Pᵒᵖ` Soundproofs); [`sequencesTextPlugin.js`](src/math/structures/sequencesTextPlugin.js) + [`sequencesTextRenderer.js`](src/scenes/structures/sequencesTextRenderer.js) (ordered lists, LIFO call stacks, Unicode strings & 3D syntax-highlighted code ASTs); and [`temporalPlugin.js`](src/math/structures/temporalPlugin.js) + [`temporalRenderer.js`](src/scenes/structures/temporalRenderer.js) (Allen Interval Algebra schedules, distributed trace spans & cyclic polyrhythmic clocks).
  - Wired live direct & multi-hop cross-structure converters (`Poset ↔ Hypergraph`, `Temporal ↔ Hypergraph`, `Temporal → Hypergraph → Poset`), range slider controls in `StructuresHUD`, and verified with [`tests/p82Structures.test.js`](tests/p82Structures.test.js).
- [x] **P8.3 — 3D Rectangular & Tensor Data (`3-Indexed` Data Cubes) + Native 3D Grammar of Graphics** *(completed locally)*
  - Shipped [`dataCubesPlugin.js`](src/math/structures/dataCubesPlugin.js) + [`dataCubesRenderer.js`](src/scenes/structures/dataCubesRenderer.js): physical `3-indexed` (`X × Y × Z`) data cubes, multi-sheet spreadsheets, warehouse star-schema cubes, RGB color tensors, and parametric `12³ = 1,728`-voxel tensor fields via `InstancedMesh`, with interactive 6-way **Pivot**, **Slice** plane + translucent ghost context, **Dice** percentile range filter, **Group / Roll-Up** (`SUM/AVG/MAX/MIN/COUNT`), crisp sub-bloom 3D numeric value plaques, and live CSV/TSV/JSON upload.
  - Shipped [`grammarOfGraphicsPlugin.js`](src/math/structures/grammarOfGraphicsPlugin.js) + [`grammarOfGraphicsRenderer.js`](src/scenes/structures/grammarOfGraphicsRenderer.js): native Three.js `ggplot3D` plotting engine supporting declarative `aes(x, y, z, color, size, label)`, 7 `geom` layers (`scatter`, `line`, `surface`, `bar`, `text`, `scatter+line`, `scatter+text`), `stat_smooth` 3D OLS trend overlay, spatial `facet_wrap(~category)` small-multiples grids, 8 curated datasets (Iris, Lorenz Attractor, Maunga Whau Volcano Surface, Gapminder, Anscombe 3D Quartet, Exoplanets, Harmonic Wave, Custom CSV/JSON upload), live Cube ↔ Plot ↔ Hypergraph converters, and [`tests/p83Structures.test.js`](tests/p83Structures.test.js).
- [x] **P8.4 — Graphs, Trees/Forests, Higher-Dimensional Polytopes & Geographies** *(completed locally)*
  - Shipped 4 pluggable pure-JS + Three.js 3D audiovisualizers completing all 4 mathematical structure categories: [`treesForestsPlugin.js`](src/math/structures/treesForestsPlugin.js) + [`treesForestsRenderer.js`](src/scenes/structures/treesForestsRenderer.js) (Balanced BSTs, live editable Prefix Tries, Phylogenetic trees, Binary Heaps & Cayley Multi-Tree Forests up to 80 nodes with BFS/DFS Soundproofs); [`graphsNetworksPlugin.js`](src/math/structures/graphsNetworksPlugin.js) + [`graphsNetworksRenderer.js`](src/scenes/structures/graphsNetworksRenderer.js) (Dijkstra Shortest Path, Kruskal MST, PageRank sizing, Königsberg Multigraph Euler parity, Petersen, `K_n` & Watts–Strogatz Small-World networks with lossless Graph ↔ Hypergraph conversion); [`polytopesPlugin.js`](src/math/structures/polytopesPlugin.js) + [`polytopesRenderer.js`](src/scenes/structures/polytopesRenderer.js) (live rotating `4D/5D/6D → 3D` Tesseract `{4,3,3}`, self-dual 24-Cell `{3,4,3}`, 16-Cell, 5-Cell, all 5 Platonic solids & Star Polygrams `{n/k}`); and [`geographiesPlugin.js`](src/math/structures/geographiesPlugin.js) + [`geographiesRenderer.js`](src/scenes/structures/geographiesRenderer.js) (3D Earth globe & 2D Equirectangular map, continent contours, lat/lon graticule, Haversine great-circle arcs & spherical Delaunay grids).
- [x] **P8.5 — 3D Structures Hub & Multi-Structure Portal Constellation** *(completed locally)*
  - Built [`structuresHubView.js`](src/scenes/structures/structuresHubView.js) replacing the single default `Overlapping Pair` landing on `/structures` with an interactive **3D Structures Hub Constellation** linking via 11 live clickable 3D portals (each with a bespoke miniature 3D emblem, floating label, hover highlight, and interop filaments) to every structure hub (`Hypergraphs`, `Numbers 0–ℂ`, `Sets & Posets`, `Lists & Code`, `Time & Intervals`, `3D Data Cubes`, `3D ggplot`, `Trees`, `Graphs`, `4D Polytopes`, and `Geographies`) plus a 1-click `✦ 3D Hub` return pill in [`StructuresHUD.js`](src/ui/StructuresHUD.js).
  - Upgraded [`HomeCube.js`](src/scenes/HomeCube.js)'s apex `STRUCTURES` portal with dual multi-structure constellation rings carrying 6 miniature structure emblems and live preview rendering of the 3D Structures Hub, verified in [`tests/p84p85Structures.test.js`](tests/p84p85Structures.test.js).
- [x] **P8.6 Wave 1 — Algebraic, Topological, Analytic & Computational 3D Structures + Cross-Structure Operations & Relations** *(completed locally)*
  - Shipped 4 new pluggable pure-JS + Three.js 3D audiovisualizers expanding `/structures` from 11 → **15 live hubs** across 6 mathematical categories: [`algebraGroupsPlugin.js`](src/math/structures/algebraGroupsPlugin.js) + [`algebraGroupsRenderer.js`](src/scenes/structures/algebraGroupsRenderer.js) (Finite Groups `ℤₙ, Dₙ, S₃, S₄, A₄, Q₈`, 3D Cayley graphs & floating Cayley multiplication tables, subgroup/coset Lagrange partitioning & commutativity/order invariants); [`topologyManifoldsPlugin.js`](src/math/structures/topologyManifoldsPlugin.js) + [`topologyManifoldsRenderer.js`](src/scenes/structures/topologyManifoldsRenderer.js) (Vietoris–Rips & Čech simplicial filtrations with live `ε` slider & exact $\mathbb{F}_2$ Betti numbers `β₀, β₁, β₂`, plus Torus `T²`, Möbius Strip, Klein Bottle & `(p, q)` Torus Knots); [`analysisFieldsPlugin.js`](src/math/structures/analysisFieldsPlugin.js) + [`analysisFieldsRenderer.js`](src/scenes/structures/analysisFieldsRenderer.js) (3D Complex Function Domain Coloring `w = f(z)` for `zⁿ, 1/z, sin z, e^z`, 3D Fourier/Wavelet harmonic waterfalls & RK4 3D vector fields/ODE phase portraits); and [`automataComputePlugin.js`](src/math/structures/automataComputePlugin.js) + [`automataComputeRenderer.js`](src/scenes/structures/automataComputeRenderer.js) (interactive step-through DFA/NFA with live tape trace, Petri Nets with animated token firing & P-invariants, and Single/2-Qubit Bloch Spheres & Quantum Gate Circuits `H, X, Y, Z, T, CNOT` with exact entanglement entropy).
  - Built the pure-JS **Cross-Structure Operations & Relations Engine** ([`structureOperations.js`](src/math/structureOperations.js)) wired into [`StructuresHUD.js`](src/ui/StructuresHUD.js)'s `Ops` tab and [`StructuresScene.js`](src/scenes/StructuresScene.js) (unary Dual, Complement, Quotient, 1-Skeleton & Nerve Complex; binary Cartesian/Direct Product, Direct Sum & Relational Composition; and an explicit typed Relation Graph of `functor`, `duality`, `projection`, and `embedding` edges across all 15 hubs).
  - Upgraded the **3D Structures Hub Constellation** ([`structuresHubView.js`](src/scenes/structures/structuresHubView.js)) to 3 balanced domain rings (15 hubs) with hover-illuminated color-coded typed relation filaments, upgraded [`HomeCube.js`](src/scenes/HomeCube.js)'s apex `STRUCTURES` portal crest & Droste mirror to a 3-ring 10-emblem constellation, completed the Repeating Release Checklist (refreshed [`public/preview.png`](public/preview.png), expanded Achievements Codex to 38 with 3 P8.6 achievements, and verified 8-locale/8-aesthetic HUD parity), and verified with [`tests/p86MathOpsStructures.test.js`](tests/p86MathOpsStructures.test.js).
- [x] **P8.6 Wave 2 — Full Mathematical & Computer-Science 3D Structures Expansion (15 → 25 Live Hubs across 8 Categories)** *(completed locally)*
  - Shipped **10 new pluggable pure-JS + Three.js 3D audiovisualizers** (4 core Wave 2 packs + 6 bonus packs, 54 new curated presets): [`ringsCategoriesPlugin.js`](src/math/structures/ringsCategoriesPlugin.js) (Modular Rings $\mathbb{Z}/n\mathbb{Z}$, Galois Fields $\mathbb{F}_p / \mathbb{F}_{p^k}$ with Frobenius orbits, $\mathbb{R}^3$ SVD linear operators & Commutative/Natural-Transformation Categories); [`hyperbolicGeometryPlugin.js`](src/math/structures/hyperbolicGeometryPlugin.js) (Poincaré Disk `{7,3}`, `{5,4}`, `{4,5}` tilings with live isometric Möbius pans, Minkowski Hyperboloid $\mathbb{H}^2$, Ideal Farey `{∞,3}` Ford horocycles & Gauss–Bonnet curvature comparator); [`combinatoricsMatroidsPlugin.js`](src/math/structures/combinatoricsMatroidsPlugin.js) (Graphic $M(K_4)$ & Fano $F_7$ Matroids + 3D Base Polytopes/Hypersimplices, RSK Young Tableaux + Hook-Length formula, Graeco–Latin MOLS & Steiner $S(2,3,7)/S(2,3,9)$ BIBDs); [`turingNeuralPlugin.js`](src/math/structures/turingNeuralPlugin.js) (Step-through Busy Beaver `BB(3)`, Binary Incrementer & Palindrome Turing Machines + interactive XOR Backprop MLP, Self-Attention Head & Reverse-Mode Autodiff DAG); [`stochasticInfoPlugin.js`](src/math/structures/stochasticInfoPlugin.js) (Ergodic Markov Simplex $\Delta^2$, Absorbing Gambler's Ruin, Bayesian Causal `do(X)` DAGs, Shannon/KL & Hamming `[7,4]` Syndrome Cube, and 2D/3D Pólya Random Walks); [`cellularFractalsPlugin.js`](src/math/structures/cellularFractalsPlugin.js) (Wolfram 1D CA cylindrical spacetime towers, 3D Game of Life stacks, Menger/Sierpiński IFS fractals, 3D L-Systems & Julia/Mandelbrot escape-time terrain); [`logicLatticesPlugin.js`](src/math/structures/logicLatticesPlugin.js) (Boolean/Heyting algebras, $M_3/N_5$ Birkhoff witnesses, FCA Galois Concept Lattices & $\lambda$-Calculus/SKI $\beta$-reduction); [`gamesOptimizationPlugin.js`](src/math/structures/gamesOptimizationPlugin.js) (Nash Equilibria, RPS Replicator Dynamics on $\Delta^2$, Minimax/Alpha–Beta Trees & 3D LP Simplex Strong-Duality Polytopes); [`cryptoLatticesPlugin.js`](src/math/structures/cryptoLatticesPlugin.js) (Real & Finite-Field Elliptic Curves $E(\mathbb{F}_p)$ with Hasse bound, Gauss/LLL lattice reduction, Bravais cells & 5D→2D Penrose Quasicrystal cut-and-project); and [`spatialProbabilisticPlugin.js`](src/math/structures/spatialProbabilisticPlugin.js) (3D Spatial Octrees & k-d Trees with live range/NN queries, Skip Lists, Bloom Filters & HyperLogLog sketches).
  - Enriched [`structureOperations.js`](src/math/structureOperations.js) with native Wave 2 Dual/Quotient specializations (Matroid Dual $M^*$, Conjugate Partition $\lambda'$, Opposite Category $\mathcal{C}^{\text{op}}$, Hyperbolic `{p,q}↔{q,p}` Dual, Quotient Rings $\mathbb{Z}/n\mathbb{Z}/(d)$), added binary **Tensor / Kronecker Product ($A \otimes B$)**, wired 24 new direct converters & 31 typed relation edges covering all 25 hubs, upgraded [`structuresHubView.js`](src/scenes/structures/structuresHubView.js) to 4 balanced domain rings (`5+6+7+7 = 25`), added an 8-category filter bar to [`StructuresHUD.js`](src/ui/StructuresHUD.js), evolved [`HomeCube.js`](src/scenes/HomeCube.js)'s apex crest to 4 rings / 12 emblems, expanded the Achievements Codex to 44 entries, and verified with [`tests/p86Wave2Structures.test.js`](tests/p86Wave2Structures.test.js).
- [ ] **P8.6+ — Ongoing Mathematical, Geometric, Combinatorial & Computational Structures, Operations & Cross-Structure Relations** *(Continuous Living Track)*
  - Continually expand `/structures` beyond Wave 2 (e.g., Differential Geometry & Curvature Flows, Lie Algebras & Root Systems, Algebraic Geometry & Gröbner Bases, Distributed Consensus Protocols) while enriching cross-structure operations and keeping the 3D Structures Hub and `HomeCube` crest synchronized.

---

## 4. Creative Backlog (2–3 hr/day Deep-Dive Tier)

Scheduled independently from 1-hr core roadmap sprints:

- [x] **Interactive Rotating 3D GeoJSON Globe + Synchronized Timeline (`About` Scene)** *(completed locally)*
  - Evolved [`src/scenes/AboutScene.js`](src/scenes/AboutScene.js)'s central wireframe sphere into a stylized 3D GeoJSON Globe backed by lightweight embedded RFC 7946 country + US state/Canadian province outlines ([`src/data/worldGeoJson.js`](src/data/worldGeoJson.js)), smooth quaternion slerp-to-pin focus, and animated Haversine great-circle journey arcs ([`src/data/aboutJourney.js`](src/data/aboutJourney.js) reusing [`geographiesPlugin.js`](src/math/structures/geographiesPlugin.js)) across `Bellingham → Bozeman → Berlin → Pittsburgh → Seattle → Bay Area`.
  - Added 6 clickable 3D geographic pins with crisp sub-bloom floating `THREE.Sprite` labels (`< 0.80` luminance), bidirectionally synced with [`AboutHUD.js`](src/ui/AboutHUD.js) topics and a new synchronized horizontal Career / Life Timeline Scrubber (play/pause journey autoplay, milestone pills, exact great-circle leg distances, canonical `?scene=about&stop=<id>` deep-linking, `BreadcrumbHUD` leaf sync, and `Geodesic Chronicler` achievement) across all 8 aesthetics (including `atelier-light` & `risograph`), all 8 locales ([`aboutGlobe.js`](src/data/locales/aboutGlobe.js)), P5.2 reduced-motion & keyboard accessibility, mobile `<=860px` clearance, `HomeCube` live portal preview, and [`tests/aboutGlobe.test.js`](tests/aboutGlobe.test.js).
- **Three.js `WebGPURenderer` & TSL Evaluation**
  - Benchmark Three.js's incremental `WebGPURenderer` + Three Shading Language (TSL) backend (with automatic WebGL2 fallback) for selective GPU compute workloads (e.g., large-scale force-directed layouts, fluid/particle physics, or dense 3D data-cube instancing) rather than a ground-up native WebGPU rewrite.
- **Creative Engineering Showcase**
  - Interactive 3D showcase nodes for nonlinear playable PDF engines (`ReportLab` / `PyMuPDF` / Acrobat JS), YAML-driven procedural Blender pipelines, and live WebGPU / WGSL shader experiments.

---

## Living Update Protocol

At the end of each focused sprint session:
1. Run the **Repeating Release & Maintenance Tasks** checklist above (`public/preview.png`, Achievements Codex, and Cross-Scene Dependency Audit).
2. Check off completed deliverables (`[ ]` → `[x]`) and note the local/merged commit hash.
3. Mirror status changes in [`public/docs/index.html`](public/docs/index.html) (and [`src/data/siteAtlas.js`](src/data/siteAtlas.js) once unified).
4. Keep this file strictly public-facing—engineering milestones, architecture decisions, and verifiable deliverables only. Never commit private notes or unannounced project spoilers into tracked docs.
