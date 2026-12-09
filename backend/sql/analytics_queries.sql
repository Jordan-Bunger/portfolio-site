-- ============================================================================
-- Portfolio Clickstream Analytics Queries (BigQuery Standard SQL)
-- ============================================================================
-- Table:      `hyperspace-393119.portfolio_analytics.clickstream_events`
-- DDL:        backend/sql/create_bigquery_table.sql
-- Partition:  PARTITION BY DATE(timestamp) (365-day expiration)
-- Clustering: CLUSTER BY to_scene, is_synthetic
--
-- Columns verified against backend/sql/create_bigquery_table.sql and
-- backend/shared/schema.py (`ClickstreamEvent.to_bigquery_row`):
--   event_id        STRING    NOT NULL  -- Deterministic `{partition}-{offset}`
--   session_id      STRING    NOT NULL  -- Anonymized per-browser UUIDv4
--   from_scene      STRING              -- Origin scene or NULL on initial entry
--   to_scene        STRING    NOT NULL  -- Home | About | Contact | Visitors
--   event_type      STRING    NOT NULL  -- scene_enter | mesh_hover
--   timestamp       TIMESTAMP NOT NULL  -- ISO-8601 UTC event timestamp
--   is_synthetic    BOOL      NOT NULL  -- TRUE for synthetic load-gen traffic
--   kafka_partition INT64     NOT NULL  -- Confluent Cloud partition (0, 1, 2)
--   kafka_offset    INT64     NOT NULL  -- Kafka offset within partition
--
-- Cost Note:
--   Every query includes a `DATE(timestamp)` partition-pruning predicate to
--   minimize bytes scanned and stay comfortably inside BigQuery's free tier.
-- ============================================================================


-- ============================================================================
-- Query 1: Sessionization & Scene Dwell Time (Window Functions + CTEs)
-- ============================================================================
-- Uses LAG(timestamp) and TIMESTAMP_DIFF partitioned by session_id to measure
-- dwell time in each scene, splits browser sessions into logical sub-sessions
-- on 30-minute (1,800-second) inactivity gaps via running SUM(is_new_session),
-- and aggregates session duration, event counts, and entry/exit scenes.
-- ============================================================================
WITH filtered_events AS (
  SELECT
    event_id,
    session_id,
    from_scene,
    to_scene,
    event_type,
    timestamp,
    kafka_partition,
    kafka_offset
  FROM `hyperspace-393119.portfolio_analytics.clickstream_events`
  WHERE DATE(timestamp) >= DATE_SUB(CURRENT_DATE(), INTERVAL 30 DAY)
    AND event_type = 'scene_enter'
    AND is_synthetic = FALSE  -- Comment out to include synthetic demo traffic
),
lagged_events AS (
  SELECT
    event_id,
    session_id,
    to_scene,
    timestamp,
    kafka_offset,
    LAG(to_scene) OVER (
      PARTITION BY session_id
      ORDER BY timestamp ASC, kafka_offset ASC
    ) AS prev_scene,
    LAG(timestamp) OVER (
      PARTITION BY session_id
      ORDER BY timestamp ASC, kafka_offset ASC
    ) AS prev_timestamp
  FROM filtered_events
),
session_boundaries AS (
  SELECT
    event_id,
    session_id,
    prev_scene,
    to_scene,
    timestamp,
    kafka_offset,
    TIMESTAMP_DIFF(timestamp, prev_timestamp, SECOND) AS gap_seconds,
    CASE
      WHEN prev_timestamp IS NULL THEN 1
      WHEN TIMESTAMP_DIFF(timestamp, prev_timestamp, SECOND) > 1800 THEN 1
      ELSE 0
    END AS is_new_session
  FROM lagged_events
),
sessionized_events AS (
  SELECT
    session_id,
    CONCAT(
      session_id,
      '#',
      CAST(
        SUM(is_new_session) OVER (
          PARTITION BY session_id
          ORDER BY timestamp ASC, kafka_offset ASC
          ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
        ) AS STRING
      )
    ) AS logical_session_id,
    -- Only attribute dwell time to prev_scene within the same logical sub-session
    IF(is_new_session = 0, prev_scene, NULL) AS dwelled_scene,
    IF(is_new_session = 0, gap_seconds, NULL) AS scene_dwell_seconds,
    to_scene,
    timestamp,
    kafka_offset
  FROM session_boundaries
)
SELECT
  logical_session_id,
  session_id,
  MIN(timestamp) AS session_start_utc,
  MAX(timestamp) AS session_end_utc,
  TIMESTAMP_DIFF(MAX(timestamp), MIN(timestamp), SECOND) AS session_duration_sec,
  COUNT(*) AS event_count,
  COUNT(DISTINCT to_scene) AS distinct_scenes_visited,
  ARRAY_AGG(to_scene ORDER BY timestamp ASC, kafka_offset ASC LIMIT 1)[OFFSET(0)] AS entry_scene,
  ARRAY_AGG(to_scene ORDER BY timestamp DESC, kafka_offset DESC LIMIT 1)[OFFSET(0)] AS exit_scene,
  ROUND(AVG(scene_dwell_seconds), 1) AS avg_scene_dwell_sec,
  MAX(scene_dwell_seconds) AS max_scene_dwell_sec,
  ARRAY_AGG(
    dwelled_scene IGNORE NULLS
    ORDER BY scene_dwell_seconds DESC
    LIMIT 1
  )[SAFE_OFFSET(0)] AS longest_dwelled_scene
FROM sessionized_events
GROUP BY logical_session_id, session_id
ORDER BY session_start_utc DESC
LIMIT 100;


-- ============================================================================
-- Query 2: Navigation Transition Matrix & Portal Conversion Funnel
-- ============================================================================
-- Computes directed `from_scene -> to_scene` transition counts and each target
-- scene's share of outgoing navigation from its origin scene. Defaults to real
-- visitor traffic (`is_synthetic = FALSE`).
-- ============================================================================
WITH transitions AS (
  SELECT
    COALESCE(from_scene, 'Direct Entry') AS from_scene,
    to_scene,
    COUNT(*) AS transition_count,
    COUNT(DISTINCT session_id) AS unique_sessions
  FROM `hyperspace-393119.portfolio_analytics.clickstream_events`
  WHERE DATE(timestamp) >= DATE_SUB(CURRENT_DATE(), INTERVAL 30 DAY)
    AND event_type = 'scene_enter'
    AND is_synthetic = FALSE  -- Replace with `AND is_synthetic IN (FALSE, TRUE)` to include synthetic load for testing
  GROUP BY 1, 2
)
SELECT
  from_scene,
  to_scene,
  transition_count,
  unique_sessions,
  SUM(transition_count) OVER (PARTITION BY from_scene) AS total_outgoing_from_scene,
  ROUND(
    100.0 * SAFE_DIVIDE(
      transition_count,
      SUM(transition_count) OVER (PARTITION BY from_scene)
    ),
    2
  ) AS outgoing_share_pct,
  ROUND(
    100.0 * SAFE_DIVIDE(
      transition_count,
      SUM(transition_count) OVER ()
    ),
    2
  ) AS global_transition_share_pct,
  RANK() OVER (
    PARTITION BY from_scene
    ORDER BY transition_count DESC
  ) AS destination_rank
FROM transitions
ORDER BY from_scene ASC, transition_count DESC;


-- ============================================================================
-- Query 3: Rolling 7-Day Active Sessions & Real vs. Synthetic Mix
-- ============================================================================
-- Joins daily clickstream aggregates onto a gap-free 30-day calendar spine so
-- `ROWS BETWEEN 6 PRECEDING AND CURRENT ROW` always reflects a true 7-calendar-
-- day rolling window even on zero-traffic days.
-- ============================================================================
WITH date_spine AS (
  SELECT event_date
  FROM UNNEST(
    GENERATE_DATE_ARRAY(DATE_SUB(CURRENT_DATE(), INTERVAL 29 DAY), CURRENT_DATE())
  ) AS event_date
),
daily_metrics AS (
  SELECT
    DATE(timestamp) AS event_date,
    COUNT(*) AS total_events,
    COUNTIF(is_synthetic = FALSE) AS real_events,
    COUNTIF(is_synthetic = TRUE) AS synthetic_events,
    COUNT(DISTINCT session_id) AS total_unique_sessions,
    COUNT(DISTINCT IF(is_synthetic = FALSE, session_id, NULL)) AS real_unique_sessions,
    COUNT(DISTINCT IF(is_synthetic = TRUE, session_id, NULL)) AS synthetic_unique_sessions
  FROM `hyperspace-393119.portfolio_analytics.clickstream_events`
  WHERE DATE(timestamp) >= DATE_SUB(CURRENT_DATE(), INTERVAL 29 DAY)
  GROUP BY event_date
),
filled_daily AS (
  SELECT
    ds.event_date,
    COALESCE(dm.total_events, 0) AS total_events,
    COALESCE(dm.real_events, 0) AS real_events,
    COALESCE(dm.synthetic_events, 0) AS synthetic_events,
    COALESCE(dm.total_unique_sessions, 0) AS total_unique_sessions,
    COALESCE(dm.real_unique_sessions, 0) AS real_unique_sessions,
    COALESCE(dm.synthetic_unique_sessions, 0) AS synthetic_unique_sessions
  FROM date_spine AS ds
  LEFT JOIN daily_metrics AS dm
    USING (event_date)
)
SELECT
  event_date,
  total_unique_sessions,
  real_unique_sessions,
  synthetic_unique_sessions,
  total_events,
  real_events,
  synthetic_events,
  ROUND(100.0 * SAFE_DIVIDE(synthetic_events, total_events), 2) AS synthetic_event_pct,
  ROUND(
    AVG(real_unique_sessions) OVER (
      ORDER BY event_date ASC
      ROWS BETWEEN 6 PRECEDING AND CURRENT ROW
    ),
    2
  ) AS rolling_7d_avg_real_sessions,
  ROUND(
    AVG(total_unique_sessions) OVER (
      ORDER BY event_date ASC
      ROWS BETWEEN 6 PRECEDING AND CURRENT ROW
    ),
    2
  ) AS rolling_7d_avg_total_sessions,
  ROUND(
    AVG(total_events) OVER (
      ORDER BY event_date ASC
      ROWS BETWEEN 6 PRECEDING AND CURRENT ROW
    ),
    2
  ) AS rolling_7d_avg_total_events
FROM filled_daily
ORDER BY event_date DESC;


-- ============================================================================
-- Query 4: Operational Pipeline Health (Kafka Partition Skew & Offset Integrity)
-- ============================================================================
-- Validates Confluent Cloud `session_id` key hashing across the 3 topic
-- partitions (0, 1, 2) by measuring event/session share skew against a uniform
-- distribution (~33.33% per partition), alongside offset continuity and
-- streaming-insert deduplication health (`event_id = '{partition}-{offset}'`).
-- ============================================================================
WITH partition_stats AS (
  SELECT
    kafka_partition,
    COUNT(*) AS total_events,
    COUNT(DISTINCT event_id) AS distinct_event_ids,
    COUNT(*) - COUNT(DISTINCT event_id) AS duplicate_rows,
    COUNT(DISTINCT session_id) AS unique_sessions,
    COUNTIF(is_synthetic = FALSE) AS real_events,
    COUNTIF(is_synthetic = TRUE) AS synthetic_events,
    MIN(kafka_offset) AS min_offset,
    MAX(kafka_offset) AS max_offset,
    (MAX(kafka_offset) - MIN(kafka_offset) + 1) - COUNT(DISTINCT kafka_offset) AS missing_offset_gaps,
    MIN(timestamp) AS first_event_utc,
    MAX(timestamp) AS latest_event_utc
  FROM `hyperspace-393119.portfolio_analytics.clickstream_events`
  WHERE DATE(timestamp) >= DATE_SUB(CURRENT_DATE(), INTERVAL 30 DAY)
  GROUP BY kafka_partition
)
SELECT
  kafka_partition,
  total_events,
  unique_sessions,
  ROUND(
    100.0 * SAFE_DIVIDE(total_events, SUM(total_events) OVER ()),
    2
  ) AS event_share_pct,
  ROUND(
    100.0 * SAFE_DIVIDE(unique_sessions, SUM(unique_sessions) OVER ()),
    2
  ) AS session_share_pct,
  ROUND(
    100.0 * SAFE_DIVIDE(total_events, SUM(total_events) OVER ())
      - SAFE_DIVIDE(100.0, COUNT(*) OVER ()),
    2
  ) AS skew_delta_from_uniform_pct,
  min_offset,
  max_offset,
  missing_offset_gaps,
  duplicate_rows,
  real_events,
  synthetic_events,
  first_event_utc,
  latest_event_utc
FROM partition_stats
ORDER BY kafka_partition ASC;


-- ============================================================================
-- Query 5: Full-Site Hyperedge Cluster & Sub-Route Roll-Up (P10.3)
-- ============================================================================
-- Groups all top-level scenes into the 4 portfolio hyperedge clusters
-- (Profile, Projects, Workbench, Platform) and rolls up granular `sub_route`
-- activity (e.g. Data & AI groups/topics and Structures hubs).
-- ============================================================================
WITH clustered_events AS (
  SELECT
    session_id,
    to_scene,
    COALESCE(sub_route, to_scene) AS effective_route,
    CASE
      WHEN to_scene IN ('Home', 'About', 'Contact') THEN 'Profile'
      WHEN to_scene IN ('Structures', 'DataAIHub', 'DataAIGroup', 'DataAITopic', 'Games', 'PuzzleHub', 'Visitors') THEN 'Projects'
      WHEN to_scene IN ('Hypergraphs', 'SoundProof', 'HypergraphOps', 'RelationCube', 'PropertyGallery', 'Conjectures', 'VisualProofs', 'Favorites') THEN 'Workbench'
      ELSE 'Platform'
    END AS scene_cluster
  FROM `hyperspace-393119.portfolio_analytics.clickstream_events`
  WHERE DATE(timestamp) >= DATE_SUB(CURRENT_DATE(), INTERVAL 30 DAY)
    AND event_type = 'scene_enter'
    AND is_synthetic = FALSE
)
SELECT
  scene_cluster,
  to_scene,
  effective_route,
  COUNT(*) AS total_visits,
  COUNT(DISTINCT session_id) AS unique_sessions,
  ROUND(
    100.0 * SAFE_DIVIDE(COUNT(*), SUM(COUNT(*)) OVER (PARTITION BY scene_cluster)),
    2
  ) AS cluster_share_pct
FROM clustered_events
GROUP BY scene_cluster, to_scene, effective_route
ORDER BY total_visits DESC
LIMIT 50;
