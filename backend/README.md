# Visitors Live Streaming Backend (`hyperspace-393119`)

Isolated Python backend connecting the Three.js `VisitorsScene` on `https://jordanbunger.info` to a zero-idle-cost real-time clickstream pipeline:

```text
Three.js Frontend (visitorStream.js)
  -> POST /events (keepalive)
  -> FastAPI Producer (Cloud Run Service, min-instances=0)
  -> Confluent Cloud Kafka (`portfolio-clickstream`, 3 partitions, keyed by session_id)
  -> Python confluent-kafka Consumer (`group.id: viz-aggregator`, manual commit)
      |-- Hot path:  Firestore (`visitors_telemetry/live` + capped/TTL `visitors_events`)
      |-- Cold path: BigQuery (`portfolio_analytics.clickstream_events`, partitioned by DATE(timestamp))
  -> Firestore `onSnapshot` -> Three.js `VisitorsScene`
```

All backend code lives under `backend/` so root `npm ci && npm run build` and Firebase Hosting GitHub Actions remain completely unaffected.

---

## 1. Local Development & Testing

### Prerequisites
- Python 3.12 (`py -3.12` on Windows, or `python3.12`)
- Confluent Cloud Basic cluster + topic `portfolio-clickstream` (3 partitions)
- GCP project `hyperspace-393119` (Firestore Native mode + BigQuery enabled)

### Setup Python Virtual Environment
```powershell
py -3.12 -m venv backend\.venv
.\backend\.venv\Scripts\Activate.ps1
pip install -r backend\producer\requirements.txt -r backend\consumer\requirements.txt pytest httpx
```

### Run Unit Tests
```powershell
pytest backend\tests -v
```

### Run Producer Locally
```powershell
copy backend\producer\.env.example backend\producer\.env
# Edit backend\producer\.env with your Confluent Cloud credentials (never commit .env)
uvicorn producer.main:app --app-dir backend --reload --port 8000
# Verify health:
curl http://localhost:8000/health
```

### Run Consumer Locally
Continuous mode (for live demos on your laptop):
```powershell
copy backend\consumer\.env.example backend\consumer\.env
# Authenticate ADC locally: gcloud auth application-default login
python backend\consumer\consumer.py
```

Bounded drain mode (matches Cloud Run Job behavior):
```powershell
python backend\consumer\consumer.py --max-runtime-seconds 55 --idle-exit-seconds 10
```

Dry-run mode (consumes Kafka without writing to Firestore/BigQuery):
```powershell
python backend\consumer\consumer.py --dry-run --max-runtime-seconds 30
```

### Run Synthetic Load Generator (Demo Traffic)
```powershell
# Send synthetic events through FastAPI producer:
python backend\scripts\synthetic_load.py --mode http --producer-url http://localhost:8000 --count 20

# Or produce directly to Confluent Cloud Kafka:
python backend\scripts\synthetic_load.py --mode kafka --duration 60
```

---

## 2. GCP Setup (`hyperspace-393119`, $0/mo Idle)

Set the active project and enable required APIs once:
```bash
gcloud config set project hyperspace-393119
gcloud services enable \
  run.googleapis.com \
  artifactregistry.googleapis.com \
  cloudbuild.googleapis.com \
  firestore.googleapis.com \
  bigquery.googleapis.com \
  secretmanager.googleapis.com
```

### Create Dedicated Service Account (Least Privilege)
```bash
gcloud iam service-accounts create visitors-pipeline-sa \
  --display-name="Visitors Clickstream Pipeline"

# Allow Firestore writes (hot path)
gcloud projects add-iam-policy-binding hyperspace-393119 \
  --member="serviceAccount:visitors-pipeline-sa@hyperspace-393119.iam.gserviceaccount.com" \
  --role="roles/datastore.user"

# Allow BigQuery inserts (cold path)
gcloud projects add-iam-policy-binding hyperspace-393119 \
  --member="serviceAccount:visitors-pipeline-sa@hyperspace-393119.iam.gserviceaccount.com" \
  --role="roles/bigquery.dataEditor"
```

### Store Confluent Cloud Secrets in Secret Manager
```bash
printf '%s' 'YOUR_CONFLUENT_API_KEY' | gcloud secrets create confluent-api-key --data-file=-
printf '%s' 'YOUR_CONFLUENT_API_SECRET' | gcloud secrets create confluent-api-secret --data-file=-

for SECRET in confluent-api-key confluent-api-secret; do
  gcloud secrets add-iam-policy-binding "$SECRET" \
    --member="serviceAccount:visitors-pipeline-sa@hyperspace-393119.iam.gserviceaccount.com" \
    --role="roles/secretmanager.secretAccessor"
done
```

### Create BigQuery Partitioned Table (Cold Path)
```bash
bq query --project_id=hyperspace-393119 --use_legacy_sql=false < backend/sql/create_bigquery_table.sql
```

### Enable Firestore TTL Policy on `visitors_events.expires_at`
```bash
gcloud firestore fields ttls update expires_at \
  --collection-group=visitors_events \
  --enable-ttl \
  --project=hyperspace-393119
```

---

## 3. Cloud Run Deployment (`hyperspace-393119`)

Create an Artifact Registry repository once:
```bash
gcloud artifacts repositories create visitors-backend \
  --repository-format=docker \
  --location=us-central1
```

### Build & Deploy FastAPI Producer (Cloud Run Service, `--min-instances=0`)
Because both containers share `backend/shared/schema.py`, build with `backend/` as the Docker context:
```bash
# Build & push image
docker build -f backend/producer/Dockerfile \
  -t us-central1-docker.pkg.dev/hyperspace-393119/visitors-backend/visitors-producer:latest \
  backend

docker push us-central1-docker.pkg.dev/hyperspace-393119/visitors-backend/visitors-producer:latest

# Deploy to Cloud Run (scales to 0 when idle)
gcloud run deploy visitors-producer \
  --project=hyperspace-393119 \
  --region=us-central1 \
  --image=us-central1-docker.pkg.dev/hyperspace-393119/visitors-backend/visitors-producer:latest \
  --service-account=visitors-pipeline-sa@hyperspace-393119.iam.gserviceaccount.com \
  --allow-unauthenticated \
  --min-instances=0 \
  --max-instances=2 \
  --cpu=1 \
  --memory=256Mi \
  --set-env-vars="KAFKA_BOOTSTRAP_SERVERS=pkc-xxxxx.us-central1.gcp.confluent.cloud:9092,KAFKA_TOPIC=portfolio-clickstream" \
  --set-secrets="KAFKA_API_KEY=confluent-api-key:latest,KAFKA_API_SECRET=confluent-api-secret:latest"
```

### Build & Deploy Python Consumer (Cloud Run Job — Zero 24/7 VM Cost)
```bash
docker build -f backend/consumer/Dockerfile \
  -t us-central1-docker.pkg.dev/hyperspace-393119/visitors-backend/visitors-consumer:latest \
  backend

docker push us-central1-docker.pkg.dev/hyperspace-393119/visitors-backend/visitors-consumer:latest

gcloud run jobs deploy visitors-consumer \
  --project=hyperspace-393119 \
  --region=us-central1 \
  --image=us-central1-docker.pkg.dev/hyperspace-393119/visitors-backend/visitors-consumer:latest \
  --service-account=visitors-pipeline-sa@hyperspace-393119.iam.gserviceaccount.com \
  --cpu=1 \
  --memory=512Mi \
  --max-retries=1 \
  --task-timeout=60s \
  --args="--max-runtime-seconds,55,--idle-exit-seconds,10" \
  --set-env-vars="GCP_PROJECT_ID=hyperspace-393119,KAFKA_BOOTSTRAP_SERVERS=pkc-xxxxx.us-central1.gcp.confluent.cloud:9092,KAFKA_TOPIC=portfolio-clickstream,KAFKA_GROUP_ID=viz-aggregator,FIRESTORE_MAX_EVENTS=50,FIRESTORE_EVENT_TTL_SECONDS=300" \
  --set-secrets="KAFKA_API_KEY=confluent-api-key:latest,KAFKA_API_SECRET=confluent-api-secret:latest"

# Execute on-demand for a live demo:
gcloud run jobs execute visitors-consumer --project=hyperspace-393119 --region=us-central1
```

### Build & Deploy Gemini Portfolio Agent (Cloud Run Service, `--min-instances=0`)
Isolated read-only service (`backend/agent/`) with no Kafka dependency, dedicated least-privilege IAM, and `50 MB` `maximum_bytes_billed` BigQuery cap:
```bash
# Dedicated least-privilege service account (read-only BigQuery + Gemini Secret Manager)
gcloud iam service-accounts create portfolio-agent-sa \
  --display-name="Portfolio Gemini Agent (Read-Only BQ)"

gcloud projects add-iam-policy-binding hyperspace-393119 \
  --member="serviceAccount:portfolio-agent-sa@hyperspace-393119.iam.gserviceaccount.com" \
  --role="roles/bigquery.jobUser"

gcloud projects add-iam-policy-binding hyperspace-393119 \
  --member="serviceAccount:portfolio-agent-sa@hyperspace-393119.iam.gserviceaccount.com" \
  --role="roles/bigquery.dataViewer"

printf '%s' 'YOUR_GEMINI_API_KEY' | gcloud secrets create gemini-api-key --data-file=-
gcloud secrets add-iam-policy-binding gemini-api-key \
  --member="serviceAccount:portfolio-agent-sa@hyperspace-393119.iam.gserviceaccount.com" \
  --role="roles/secretmanager.secretAccessor"

# Build & push image (with `backend/` as Docker context)
docker build -f backend/agent/Dockerfile \
  -t us-central1-docker.pkg.dev/hyperspace-393119/visitors-backend/portfolio-agent:latest \
  backend

docker push us-central1-docker.pkg.dev/hyperspace-393119/visitors-backend/portfolio-agent:latest

# Deploy to Cloud Run (scales to 0 when idle)
gcloud run deploy portfolio-agent \
  --project=hyperspace-393119 \
  --region=us-central1 \
  --image=us-central1-docker.pkg.dev/hyperspace-393119/visitors-backend/portfolio-agent:latest \
  --service-account=portfolio-agent-sa@hyperspace-393119.iam.gserviceaccount.com \
  --allow-unauthenticated \
  --min-instances=0 \
  --max-instances=2 \
  --cpu=1 \
  --memory=512Mi \
  --set-env-vars="GCP_PROJECT_ID=hyperspace-393119,BQ_DATASET=portfolio_analytics,BQ_TABLE=clickstream_events,BQ_MAX_BYTES_BILLED=52428800,GEMINI_MODEL=gemini-flash-latest,GEMINI_THINKING_BUDGET=0,AGENT_RATE_LIMIT=15/minute,AGENT_DAILY_GLOBAL_LIMIT=250/day" \
  --set-secrets="GEMINI_API_KEY=gemini-api-key:latest"
```

---

## 4. Firestore Security Rules

Rules are saved in [backend/firestore.rules](firestore.rules):
```javascript
rules_version = '2';

service cloud.firestore {
  match /databases/{database}/documents {
    match /visitors_telemetry/{document=**} {
      allow read: if true;
      allow write: if false;
    }

    match /visitors_events/{eventId} {
      allow read: if true;
      allow write: if false;
    }

    match /{document=**} {
      allow read, write: if false;
    }
  }
}
```

Deploy via Firebase Console or by referencing `"firestore": { "rules": "backend/firestore.rules" }` in `firebase.json` and running:
```bash
firebase deploy --only firestore:rules --project hyperspace-393119
```

---

## 5. GitHub Actions Frontend Environment Variables

When you are ready to flip `https://jordanbunger.info` from Phase 1 mock fallback mode to the live pipeline, add these **Repository Variables** (Settings -> Secrets and variables -> Actions -> Variables; Firebase Web SDK keys are public client config, not admin secrets) and pass them into the build step of `.github/workflows/firebase-hosting-merge.yml`:

```yaml
      - run: npm ci && npm run build
        env:
          VITE_USE_LIVE_STREAM: ${{ vars.VITE_USE_LIVE_STREAM }}
          VITE_PRODUCER_API_URL: ${{ vars.VITE_PRODUCER_API_URL }}
          VITE_AGENT_API_URL: ${{ vars.VITE_AGENT_API_URL }}
          VITE_FIREBASE_API_KEY: ${{ vars.VITE_FIREBASE_API_KEY }}
          VITE_FIREBASE_AUTH_DOMAIN: ${{ vars.VITE_FIREBASE_AUTH_DOMAIN }}
          VITE_FIREBASE_PROJECT_ID: ${{ vars.VITE_FIREBASE_PROJECT_ID }}
          VITE_FIREBASE_STORAGE_BUCKET: ${{ vars.VITE_FIREBASE_STORAGE_BUCKET }}
          VITE_FIREBASE_MESSAGING_SENDER_ID: ${{ vars.VITE_FIREBASE_MESSAGING_SENDER_ID }}
          VITE_FIREBASE_APP_ID: ${{ vars.VITE_FIREBASE_APP_ID }}
```

When `VITE_USE_LIVE_STREAM` is unset or `false`, the Vite build automatically serves the Phase 1 local mock emitter with zero backend dependencies.
