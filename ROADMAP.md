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
| **Core Roadmap (P0 → P3)** | **1 hr/day deliverables** | Small, self-contained slices with clear acceptance checks (launch hygiene, production AI/SQL backend, living 3D docs, adaptive audio). |
| **Creative Engineering Backlog** | **2–3 hr/day deep dives** | Larger graphics, shader, geospatial, and game-feel explorations scheduled independently from core sprint work. |

```mermaid
flowchart LR
  PAST["PAST · Shipped\nStreaming Pipeline +\n3D Hypergraph Workbench +\nPPR & ⌘K Navigator"]
  P0["PRESENT · P0 Hygiene\nCopy, Cloud Scheduler 3D,\nLiving Docs, Mobile & UI Pass"]
  P1["P1 · Live AI + SQL\nCloud Run Gemini /chat +\nRead-Only BigQuery Text-to-SQL"]
  P2["P2 · 3D Site Atlas\nPast / Present / Future\nHypergraph Synced w/ ROADMAP"]
  P3["P3 · Ambient Soundtrack\nNAV_HYPEREDGES Harmony +\nSmart Ducking + 3D Controls"]
  P4["P4 · 3D Games Hub\n/games + 12-Stage\n3D Puzzle Constellation"]
  BACKLOG["Creative Backlog\nGeoJSON Globe · PDF/Blender/WGSL\nPlayable 3D Micro-Game"]

  PAST --> P0 --> P1 --> P2 --> P3 --> P4
  P0 -. "2-3 hr/day track" .-> BACKLOG
```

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

---

## 4. Creative Backlog (2–3 hr/day Deep-Dive Tier)

Scheduled independently from 1-hr core roadmap sprints:

- **3D GeoJSON Globe + Career Timeline in `AboutScene`**
  - Evolve [`src/scenes/AboutScene.js`](src/scenes/AboutScene.js)'s central wireframe sphere—already using geographic `(latDeg, lonDeg)` coordinates in [`src/data/aboutTopics.js`](src/data/aboutTopics.js)—into a stylized 3D GeoJSON globe with animated great-circle journey arcs (`Bellingham → Bozeman → Berlin → Pittsburgh`) and an interactive career timeline scrubber.
- **Creative Engineering Showcase**
  - Interactive 3D showcase nodes for nonlinear playable PDF engines (`ReportLab` / `PyMuPDF` / Acrobat JS), YAML-driven procedural Blender pipelines, and live WebGPU / WGSL shader experiments.
- **Playable 3D Micro-Game**
  - A compact, replayable 3D spatial micro-game built on the existing Three.js + Web Audio + Achievements stack (e.g., timed hypergraph portal-chaining or duality-matching arcade mode).

---

## Living Update Protocol

At the end of each focused sprint session:
1. Check off completed deliverables (`[ ]` → `[x]`) and note the local/merged commit hash.
2. Mirror status changes in [`public/docs/index.html`](public/docs/index.html) (until P2 unifies both onto a shared manifest).
3. Keep this file strictly public-facing—engineering milestones, architecture decisions, and verifiable deliverables only.
