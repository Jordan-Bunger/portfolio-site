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
<<<<<<< Updated upstream
  P0["PRESENT · P0 Hygiene\nCopy, Cloud Scheduler 3D,\nLiving Docs, Mobile & UI Pass"]
  P1["P1 · Live AI + SQL\nCloud Run Gemini /chat +\nRead-Only BigQuery Text-to-SQL"]
  P2["P2 · 3D Site Atlas\nPast / Present / Future\nHypergraph Synced w/ ROADMAP"]
  P3["P3 · Ambient Soundtrack\nNAV_HYPEREDGES Harmony +\nSmart Ducking + 3D Controls"]
  P4["P4 · 3D Games Hub\n/games + 12-Stage\n3D Puzzle Constellation"]
  BACKLOG["Creative Backlog\nGeoJSON Globe · PDF/Blender/WGSL\nPlayable 3D Micro-Game"]

  PAST --> P0 --> P1 --> P2 --> P3 --> P4
  P0 -. "2-3 hr/day track" .-> BACKLOG
=======
  P0P3["P0–P3 · Local Complete\nHygiene · Live AI/SQL (P1.5 deploy) ·\n3D Site Atlas (P2.4 arch) · Ambient Audio"]
  P4["P4 · ACTIVE NEXT\n/games Hub + 3D Puzzle Hub +\nUnannounced Prototype (Private)"]
  P5["P5 · UX & Reach\nHypergraph Breadcrumbs +\nWCAG a11y & Reduced Motion"]
  P6["P6 · Global & Embodied\nSite i18n (6+ Locales) +\n3D Holographic Live Agent"]
  P7["P7 · Interactive Audio\n3D Synth / DJ Deck +\nCopyright-Safe AI Steering"]
  P8["P8 · Data Structures Suite\nMulti-Structure 3D AudioViz +\n3D Tables & Grammar of Graphics"]
  BACKLOG["Creative Backlog\nGeoJSON Globe + Timeline ·\nWebGPURenderer/TSL · PDF/Blender"]

  PAST --> P0P3 --> P4 --> P5 --> P6 --> P7 --> P8
  P4 -. "2-3 hr/day track" .-> BACKLOG
>>>>>>> Stashed changes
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
- [ ] **P1.5 — Production Cloud Run Deploy & GitHub Variable Cutover** *(30 min)*
  - Provision `portfolio-agent-sa` (`roles/bigquery.jobUser`, `roles/bigquery.dataViewer`, `roles/secretmanager.secretAccessor`), store `gemini-api-key` in Secret Manager, deploy `backend/agent/` to Cloud Run (`--min-instances=0`, `15/minute` per-IP + `250/day` global cap, `thinkingBudget: 0`), and set `VITE_AGENT_API_URL` in GitHub Actions Repository Variables (workflows already pre-wired).

### P2 — Interactive 3D Site Atlas, Full-Site Architecture & Living Docs
Turn `ROADMAP.md`, `/docs/`, and the site's growing systems topology into a navigable 3D hypergraph directly inside the portfolio.

- [x] **P2.1 — Unified Roadmap & Site Atlas Manifest** *(completed locally)*
  - Extracted the structured Past / Present / Future milestones, live scenes, canonical 1:1 deep-link URLs, and 5 semantic architecture hyperedges into [`src/data/siteAtlas.js`](src/data/siteAtlas.js) (`shipped` / `active` / `planned` / `backlog` status taxonomy + PCA ellipsoid envelope computation).
- [x] **P2.2 — `SiteAtlasScene` Temporal 3D Hypergraph** *(completed locally)*
  - Built [`src/scenes/SiteAtlasScene.js`](src/scenes/SiteAtlasScene.js) registered in [`src/SceneManager.js`](src/SceneManager.js) (accessible via the top-right `?` Atlas button, `?` shortcut, `⌘K`, and `?scene=atlas`), rendering Shipped solid luminous polyhedra, Active Sprint pulsing beacons, and Future translucent wireframe ghost nodes inside overlapping PCA 3D hyperedge envelopes across all 8 aesthetics and Spacetime controls.
- [x] **P2.3 — Live Deep-Link Jumps & Doc Sync** *(completed locally)*
  - Built [`src/ui/SiteAtlasHUD.js`](src/ui/SiteAtlasHUD.js) with `All · Shipped · Active · Future` filter pills, `"New here? Start 2-min Tour"` CTA, crisp 2-line `"What it does / How to interact"` doc cards, collapsible `ROADMAP.md` checklists, 1-click **"Teleport Live →"** jumps via [`deepLinkRouter.js`](src/services/deepLinkRouter.js), and 1:1 URL sync (`?scene=atlas&filter=&node=`).
- [ ] **P2.4 — Full-Site 3D Systems Architecture & Home Hypergraph Evolution** *(1 hr)*
  - Extend the embedded 3D architecture view beyond the Visitors clickstream pipeline to model the full expanding platform (Frontend + `⌘K` Agent → Cloud Run Gemini `/chat` + `sqlglot` AST Guardrails → BigQuery Read-Only Analyst, alongside Kafka/Cloud Scheduler/Firestore), add a **"View Architecture"** entry point accessible from Home / the Droste `jordanbunger.info` self-portal, and establish a scalable hypergraph taxonomy for Home vs. `SiteAtlasScene` as new projects ship.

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

<<<<<<< Updated upstream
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
=======
### P4 — Games Hub (`/games`) & 3D Hypergraph Puzzle Constellation *(Active Next)*
Launch a dedicated playable-projects hub directly inside the Home `PROJECTS` hyperedge, uniting existing puzzle gameplay with a scalable 3D portal architecture for upcoming games.

- [ ] **P4.1 — `/games` Clean Path Routing & Home `PROJECTS` Portal**
  - Add clean pathname route support (`/games` ↔ `?scene=games`) in [`src/services/deepLinkRouter.js`](src/services/deepLinkRouter.js) (leveraging Firebase Hosting's SPA rewrite) and add a live `Games` portal inside [`src/scenes/HomeCube.js`](src/scenes/HomeCube.js)'s `PROJECTS` hyperedge envelope (including Droste miniature mirror, `NAV_HYPEREDGES`, `ambientHarmony.js`, `siteAtlas.js`, and achievements).
- [ ] **P4.2 — 3D Games Hub Hypergraph (`GamesScene`)**
  - Build a logically ordered 3D hypergraph hub of playable projects at `/games`, seeded with:
    - **Hypergraph Puzzle Portal:** Represented by a rotating, self-animating 3D solve of a canonical hypergraph puzzle inside the hub.
    - **Project 02 — Unannounced Prototype (Placeholder):** A sealed/redacted placeholder portal slot in the hub hypergraph (`Classified Prototype · TBD`) with zero public spoilers until reveal.
- [ ] **P4.3 — 3D Hypergraph Puzzle Hub Scene**
  - Extract/elevate the puzzle ladder (`PUZZLE_LADDER_IDS`) into a navigable 3D constellation hub arranged logically by complexity and combinatorial structure, visually distinguishing **solved** vs. **unsolved** stages (persisted locally) with 1-click launch into each puzzle.
- [ ] **P4.4 — Unannounced Prototype Vertical Slice *(Private Development Track)***
  - Early vertical slice for Project 02 developed privately on a separate/unlisted track until ready for public unveiling as a free playable browser level on `/games`.

### P5 — Spatial Hypergraph Breadcrumbs & Accessibility (a11y)
Make the 3D hypergraphical portfolio effortless to orient in, keyboard-navigable, and inclusive across assistive technologies and motion preferences.

- [ ] **P5.1 — Hypergraphical Site-Hierarchy Breadcrumbs**
  - Add a compact, unobtrusive hierarchy breadcrumb bar/widget reflecting semantic site taxonomy (e.g., `Home › Projects › Games › Puzzle Hub`) plus active hyperedge memberships—complementing linear session history (`HistoryScene`) and the 3D `GlobalNavDock`.
- [ ] **P5.2 — WCAG Accessibility & Reduced-Motion 3D Pass**
  - Wire `prefers-reduced-motion: reduce` into Three.js animation, camera swoop, bloom pulse, and Droste dive loops.
  - Add a semantic DOM/ARIA navigation mirror for 3D scene portals + `aria-live` scene transition announcements for screen-reader and keyboard-only visitors.
  - Enforce modal focus trapping (`⌘K`, Achievements, Aesthetic Picker), WCAG 2.1.4-safe single-key shortcut handling, colorblind-safe shape/label redundancy across all 8 aesthetics, and a clean HTML fallback when WebGL is unavailable.

### P6 — Site-Wide Internationalization (i18n) & 3D Holographic Live Agent
Expand global reach with multi-language UI support and give the live portfolio assistant an expressive, embodied 3D presence.

- [ ] **P6.1 — Multi-Language i18n Framework & Core Locales**
  - Externalize HUD labels, scene copy, tooltips, and agent system prompts into a clean locale registry starting with **English (default), German (`de`), Spanish (`es`), Japanese (`ja`), Chinese (`zh`), and Korean (`ko`)**, structured for easy expansion (e.g., `fr`, `pt-BR`, and future RTL support).
- [ ] **P6.2 — 3D Animated Holographic Agent Avatar & Multilingual Synthetic Speech**
  - Represent the live Cloud Run Gemini agent as a maximizable/minimizable 3D animated holographic stylized humanoid sprite rendered cleanly within the `SceneManager` composer pipeline.
  - Pair responses with synchronized synthetic voice output in the active locale (Web Speech API / multilingual TTS with audio-reactive visual modulation, live transcript/captions, and global mute/ducking integration).

### P7 — 3D Interactive Synthesizer / DJ Deck & Copyright-Safe Prompt-Steered Music
Evolve the P3 ambient engine from passive background soundscape into a playable 3D instrument with natural-language modulation.

- [ ] **P7.1 — 3D Interactive Synthesizer & DJ Deck Controls**
  - Upgrade `HarmonicResonator3D` into a tactile 3D synth / DJ deck supporting both ambient and rhythmic/non-ambient modes (BPM/tempo, filter cutoff/resonance, groove/arpeggiator patterns, stem/layer crossfader, and live modulation pads).
- [ ] **P7.2 — Copyright-Safe Natural-Language Audio Steering**
  - Accept plain-text style/mood prompts that call Gemini to emit **validated structured Web Audio DSP & music-theory parameter patches** (scale, mode, tempo, rhythmic motif, timbre, FX) rather than raw copyrighted audio waveforms—guaranteeing copyright safety, instant zero-buffer transitions, and seamless co-control with manual DJ deck hardware.

### P8 — Unified 3D Data Structures & Mathematical Audiovisualization Suite
Supersede and superset the `Hypergraphs` Home portal with a generalized, parametric 3D audiovisualization laboratory (working route candidate: `/structures` or `/science`) inclusive of the existing Hypergraph Researcher Workbench.

- [ ] **P8.1 — Modular Structure Registry, Canonical Soundproofs & Cross-Structure Interop**
  - Abstract the `HypergraphScene` + `hypergraphAudio` + `hypergraphImport`/`Export` architecture into a pluggable Data Structure Suite supporting canonical audio mappings, structure-specific Acoustic Loom / soundproof algorithms, curated presets, and unified import/export across types.
- [ ] **P8.2 — Numbers, Orders, Sequences, Text & Temporal Structures**
  - Parametric 3D audiovisualizers for `0`, `ℤ` (integers), `ℚ` (rationals / Stern–Brocot & Farey trees), `ℝ` (real intervals/continuum), `ℂ` (complex plane / Riemann sphere), unordered sets, posets (3D Hasse diagrams), ordered lists & stacks, characters/strings, syntax-highlighted code & documents, and dates/times/intervals.
- [ ] **P8.3 — 3D Rectangular & Tensor Data (`3-Indexed` Data Cubes) + Native 3D Grammar of Graphics**
  - Physical 3D matrices, spreadsheets, databases, and 3-indexed data frames extending along `x`, `y`, and `z` with interactive slice, dice, pivot, and group/ungroup controls plus CSV/JSON/tabular upload.
  - Native Three.js Grammar-of-Graphics plotting layer (`ggplot2`-inspired declarative aesthetic mappings: 2D/3D scatter, line, surface, bar/voxel, text, and facet layers).
- [ ] **P8.4 — Graphs, Trees/Forests, Higher-Dimensional Polytopes & Geographies**
  - Rooted/unrooted trees & forests, directed/weighted/multigraphs, 2D/3D polygons & polyhedra, `nD → 3D` projected polytopes (e.g., rotating 4D tesseract & 24-cell), and geospatial structures—unified alongside the existing T₀ Hypergraph Workbench.
>>>>>>> Stashed changes

---

## 4. Creative Backlog (2–3 hr/day Deep-Dive Tier)

Scheduled independently from 1-hr core roadmap sprints:

- **Interactive Rotating 3D GeoJSON Globe + Synchronized Timeline (`About` Scene)**
  - Evolve [`src/scenes/AboutScene.js`](src/scenes/AboutScene.js)'s central wireframe sphere—already parameterized with `(latDeg, lonDeg)` coordinates in [`src/data/aboutTopics.js`](src/data/aboutTopics.js)—with country and state/province GeoJSON outlines, clickable geographic pins (`Bellingham`, `Bozeman`, `Berlin`, `Pittsburgh`, etc.), animated great-circle journey arcs, and a synchronized horizontal career/life timeline scrubber.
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
