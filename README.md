# Jordan Bunger — Interactive 3D Portfolio & Live Clickstream Pipeline

An interactive Three.js 3D portfolio featuring procedural 3D portal miniatures, an interactive Data & AI Encyclopedia, a 25-hub Data Structures suite, a 3D Hypergraph Researcher Workbench, procedural Web Audio harmonics, and a real-time, zero-PII clickstream data pipeline powered by Confluent Cloud Kafka, Google Cloud Run, Firestore, and BigQuery. Engineered to scale to zero at **$0/month idle** while streaming live visitor navigation across all 22 scenes back into a 3D constellation and persisting partitioned event history for warehouse analytics.

**Live Site:** [https://jordanbunger.info](https://jordanbunger.info) · **Public Roadmap:** [`ROADMAP.md`](ROADMAP.md) · **Interactive Doc Index:** [`/docs/`](https://jordanbunger.info/docs/) ([`public/docs/index.html`](public/docs/index.html))

![Jordan Bunger 3D Portfolio](public/preview.png)

---

## System Architecture

```mermaid
flowchart LR
  FE["Three.js + Vite (Firebase Hosting)"]
  API["FastAPI Producer (Cloud Run + slowapi rate limiting)"]
  KAFKA["Confluent Cloud Kafka (3 partitions, keyed by session_id)"]
  CONS["Python Consumer (Cloud Run Job, triggered by Cloud Scheduler)"]

  subgraph HotPath["Hot Path - Real-Time 3D Telemetry"]
    FS["Firestore (visitors_telemetry + TTL visitors_events)"]
  end

  subgraph ColdPath["Cold Path - Analytical Warehouse"]
    BQ["BigQuery (clickstream_events)"]
    SQL["Analytics SQL (backend/sql/analytics_queries.sql)"]
  end

  FE -->|"POST /events (keepalive)"| API
  API -->|"Keyed by session_id"| KAFKA
  KAFKA -->|"Micro-batch + manual offset commit"| CONS
  CONS -->|"Hot Path"| FS
  CONS -->|"Cold Path"| BQ
  FS -->|"onSnapshot → VisitorsScene (optimistic gold pulses & staggered replay)"| FE
  BQ -->|"Partitioned Standard SQL"| SQL
```

---

## Engineering Highlights

### Streaming & Data Engineering
- **Ordered Kafka Ingestion:** Events are produced to Confluent Cloud (`portfolio-clickstream`, 3 partitions) with `acks=all`, `enable.idempotence=True`, and an anonymized browser UUIDv4 `session_id` partition key to guarantee per-visitor ordering.
- **At-Least-Once Dual-Sink Consumer:** The Python `confluent-kafka` consumer (`group.id: viz-aggregator`) aggregates a rolling 60-second telemetry window and commits Kafka offsets **manually and synchronously** only after both sinks persist the micro-batch.
- **Hot Path (Firestore):** Updates `visitors_telemetry/live` and writes capped recent events (max 50 docs, 300s TTL on `expires_at`) to `visitors_events/{partition}-{offset}` for low-latency `onSnapshot` fan-out to the 3D frontend.
- **Cold Path (BigQuery):** Streams rows into `hyperspace-393119.portfolio_analytics.clickstream_events` (`PARTITION BY DATE(timestamp)`, `CLUSTER BY to_scene, is_synthetic`) using deterministic `{partition}-{offset}` insert IDs (`row_ids`) for streaming deduplication.

### Cloud & Cost Architecture
- **$0/Month Scale-to-Zero Compute:** The FastAPI producer runs as a Cloud Run Service (`--min-instances=0`), and the Kafka consumer runs as a bounded Cloud Run Job (`--max-runtime-seconds 55 --idle-exit-seconds 10`) triggered by Cloud Scheduler—eliminating 24/7 VM idle costs.
- **Keyless GCP Identity & Secret Management:** Uses GCP Application Default Credentials (ADC) backed by a least-privilege `visitors-pipeline-sa` service account (`roles/datastore.user`, `roles/bigquery.dataEditor`, `roles/secretmanager.secretAccessor`), with Confluent credentials injected at runtime from Secret Manager.
- **Automated CI/CD:** GitHub Actions automatically runs `npm run test:math` (including the `tests/siteAtlasSync.test.js` cross-system drift guard), builds Vite, and deploys to Firebase Hosting on push to `main` (`.github/workflows/firebase-hosting-merge.yml`) and creates isolated preview channels on pull requests (`.github/workflows/firebase-hosting-pull-request.yml`).

### Security & Guardrails
- **Per-IP Rate Limiting:** `slowapi` enforces `30/minute` on `POST /events`, resolving real client IPs from Cloud Run's `X-Forwarded-For` header.
- **Strict Input & Origin Validation:** Pydantic v2 (`extra="forbid"`) validates every payload against strict UUIDv4, all 22 allowed scene enums (plus optional zero-PII `sub_route` tokens like `data-ai:rag` or `structures:b-tree`), and event types (`scene_enter`, `mesh_hover`, gameplay events) with zero PII collected; CORS is locked to explicit production and localhost origins.
- **Read-Only Client Firestore Rules:** [`backend/firestore.rules`](backend/firestore.rules) grants public read-only access solely to `visitors_telemetry` and `visitors_events`, denies all client writes, and defaults to deny on all other collections.

### 3D Interactive Frontend
- **Single-Router Render Pipeline:** `src/SceneManager.js` acts as the single scene router and `EffectComposer` owner (`RenderPass` → `UnrealBloomPass` → `OutputPass`), decoupling scene modules from backend tooling.
- **Disjoint `PROFILE` / `PROJECTS` Hyperedges & Procedural 3D Portals:** `HomeCube.js` separates 6 pure procedural 3D portal miniatures into mathematically disjoint Left (`PROFILE`) and Right (`PROJECTS`) translucent hyperedge shells with recursive Droste fractal layers and GSAP camera transitions.
- **Interactive GeoJSON About Globe & Articulated Contact Satellite Dish:** `AboutScene.js` plots career stops on a live GeoJSON 3D globe with keyboard navigation (`←` / `→`), while `ContactScene.js` features a gimbal-tracking 3D parabolic satellite dish and emitter mast with RF beam and radio-pulse shockwaves alongside a Direct Signal HUD.
- **21-Scene Live Visitors Constellation, 3D Achievements Rotunda & History DAG:** `VisitorsScene.js` visualizes real-time navigation arcs across 4 spatial scene clusters with optimistic gold self-pulses, granular `sub_route` hot-trails, and a 3D pipeline view; `AchievementsHallScene.js` (`/achievements`) displays all 50 Codex trophies in a circular 3D rotunda; and `HistoryScene.js` renders a non-destructive branching 3D navigation DAG.
- **Context-Aware Portfolio Agent v2 & Web Audio Harmonics:** The `⌘K` Command Navigator (`CommandNavigatorHUD.js`) and Holographic Avatar support Local Symbolic, BYOK Gemini, and Cloud Run Gemini `/chat` (with read-only BigQuery SQL, 8 site-control tools, and an interactive 3D-reactive `Quiz Me` tutor mode), paired with adaptive Web Audio synthesis and a 3D Synth Deck.

---

## Repository Structure

```text
portfolio-site/
├── .github/workflows/          # Firebase Hosting CI/CD (live merge + PR previews)
├── public/
│   ├── preview.png             # Portfolio visual preview
│   └── docs/index.html         # Lightweight interactive docs & roadmap index (/docs/)
├── src/
│   ├── main.js                 # App bootstrap & multi-scene wiring
│   ├── SceneManager.js         # Single router, raycaster & EffectComposer owner
│   ├── audio/                  # Adaptive soundtrack, 3D synth deck & hypergraph Web Audio
│   ├── data/                   # About stops, Data & AI Encyclopedia, Site Atlas & A11y directory
│   ├── math/                   # T0 hypergraphs, structures, PPR, tutor quizzes & NL compiler
│   ├── scenes/                 # Home, About, Contact, Visitors, Achievements Hall, History DAG, Data & AI, Structures & Workbench
│   ├── services/               # visitorStream, firebaseClient, achievements, navigationHistory, audioEngine, navigatorTools, tourAgent
│   ├── styles/                 # Global + 8 aesthetics + per-scene HUD stylesheets
│   └── ui/                     # Scene HUDs, ⌘K CommandNavigatorHUD, GlobalNavDock, A11yMenu & SpatialNavPrompts
├── tests/                      # Node unit suite (`npm run test:math`) + automated Atlas/Agent/A11y drift guard
├── backend/
│   ├── agent/                  # Cloud Run Gemini `/chat` + read-only BigQuery SQL guardrails & profile context
│   ├── producer/               # FastAPI + slowapi Kafka producer & Dockerfile
│   ├── consumer/               # Kafka micro-batch consumer, aggregator, dual sinks & Dockerfile
│   ├── shared/                 # Shared Pydantic v2 zero-PII ClickstreamEvent schema
│   ├── sql/
│   │   ├── create_bigquery_table.sql  # Partitioned & clustered BigQuery DDL
│   │   └── analytics_queries.sql      # Production BigQuery Standard SQL showcase
│   ├── scripts/                # Synthetic clickstream load generator (HTTP or direct Kafka)
│   ├── tests/                  # Pytest unit suite (schema, aggregator, producer, consumer, rate limits)
│   ├── firestore.rules         # Read-only public telemetry rules (deny all client writes)
│   └── README.md               # Full GCP, Secret Manager & Cloud Run deployment runbook
├── ROADMAP.md                  # Public living roadmap (Past / Present / Future + Creative Backlog)
├── .env.example                # Frontend environment variable template
├── firebase.json               # Firebase Hosting configuration
└── package.json                # Vite, Three.js, GSAP & Firebase Web SDK
```

---

## Local Development

### Frontend (Three.js + Vite)
By default, leaving `VITE_USE_LIVE_STREAM` unset (or `false`) runs the frontend with a built-in local mock stream and zero backend dependencies:

```bash
npm ci
npm run dev
```

To connect the frontend to your local or Cloud Run backend, copy `.env.example` to `.env.local` and configure the Vite variables:

```bash
cp .env.example .env.local
```

### Backend (FastAPI Producer & Kafka Consumer)
Both services read configuration from their respective `.env.example` templates (never commit `.env` files):

```bash
# 1. Create Python 3.12 virtual environment and install dependencies
python3.12 -m venv backend/.venv
source backend/.venv/bin/activate   # Windows PowerShell: .\backend\.venv\Scripts\Activate.ps1
pip install -r backend/producer/requirements.txt -r backend/consumer/requirements.txt pytest httpx

# 2. Run unit tests
pytest backend/tests -v

# 3. Run the FastAPI producer locally (after copying backend/producer/.env.example -> .env)
uvicorn producer.main:app --app-dir backend --reload --port 8000

# 4. Run the Kafka consumer locally (after copying backend/consumer/.env.example -> .env)
python backend/consumer/consumer.py --dry-run --max-runtime-seconds 30
```

See [`backend/README.md`](backend/README.md) for synthetic load generation (`backend/scripts/synthetic_load.py`), Firestore TTL setup, and Cloud Run deployment commands.

---

## SQL Analytics Showcase

Production **BigQuery Standard SQL** queries targeting `hyperspace-393119.portfolio_analytics.clickstream_events` live in [`backend/sql/analytics_queries.sql`](backend/sql/analytics_queries.sql) (schema defined in [`backend/sql/create_bigquery_table.sql`](backend/sql/create_bigquery_table.sql)):

1. **Sessionization & Scene Dwell Time:** Uses `LAG(timestamp)` and `TIMESTAMP_DIFF` partitioned by `session_id` to compute per-scene dwell times, splits browser sessions on 30-minute inactivity gaps (`SUM(is_new_session) OVER (...)`), and aggregates session duration, event counts, and entry/exit scenes.
2. **Navigation Transition Matrix & Portal Conversion Funnel:** Calculates directed `from_scene → to_scene` transition volumes and outgoing traffic share (`SUM(...) OVER (PARTITION BY from_scene)`), filtering to real visitors (`is_synthetic = FALSE`) with an inline toggle for synthetic testing.
3. **Rolling 7-Day Active Sessions & Real vs. Synthetic Mix:** Joins daily unique session and event counts onto a gap-free `GENERATE_DATE_ARRAY` calendar spine to compute accurate 7-day rolling averages (`ROWS BETWEEN 6 PRECEDING AND CURRENT ROW`) alongside synthetic traffic share.
4. **Operational Pipeline Health (Kafka Partition Skew & Offset Integrity):** Measures event and session distribution across Kafka partitions `0`, `1`, and `2` against a uniform 33.33% baseline to validate `session_id` key hashing, while auditing offset continuity and BigQuery insert deduplication.
