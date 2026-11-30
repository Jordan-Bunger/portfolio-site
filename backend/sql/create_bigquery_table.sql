-- BigQuery Cold-Path DDL for Visitors Clickstream Analytics
-- GCP Project: hyperspace-393119
-- Free-tier friendly: daily time-unit partitioning + clustering minimizes bytes scanned.

CREATE SCHEMA IF NOT EXISTS `hyperspace-393119.portfolio_analytics`
OPTIONS (
  location = 'US',
  description = 'Zero-PII clickstream analytics for jordanbunger.info 3D portfolio'
);

CREATE TABLE IF NOT EXISTS `hyperspace-393119.portfolio_analytics.clickstream_events` (
  event_id STRING NOT NULL OPTIONS (description = 'Deterministic Kafka partition-offset key (e.g. 0-42)'),
  session_id STRING NOT NULL OPTIONS (description = 'Anonymized per-browser UUIDv4 (zero PII)'),
  from_scene STRING OPTIONS (description = 'Origin 3D scene name or NULL on initial entry'),
  to_scene STRING NOT NULL OPTIONS (description = 'Destination or hovered 3D scene name (Home, About, Contact, Visitors)'),
  event_type STRING NOT NULL OPTIONS (description = 'Interaction type: scene_enter or mesh_hover'),
  timestamp TIMESTAMP NOT NULL OPTIONS (description = 'ISO-8601 UTC event timestamp'),
  is_synthetic BOOL NOT NULL OPTIONS (description = 'True for demo/load-generator traffic'),
  kafka_partition INT64 NOT NULL OPTIONS (description = 'Confluent Cloud Kafka partition (0, 1, or 2)'),
  kafka_offset INT64 NOT NULL OPTIONS (description = 'Confluent Cloud Kafka offset within partition')
)
PARTITION BY DATE(timestamp)
CLUSTER BY to_scene, is_synthetic
OPTIONS (
  description = 'Raw portfolio clickstream events ingested from Confluent Cloud topic portfolio-clickstream',
  partition_expiration_days = 365
);

-- Example analytical query: Real vs synthetic scene visits over the past 7 days
-- SELECT
--   DATE(timestamp) AS event_date,
--   to_scene,
--   is_synthetic,
--   COUNT(*) AS total_events,
--   COUNT(DISTINCT session_id) AS unique_sessions
-- FROM `hyperspace-393119.portfolio_analytics.clickstream_events`
-- WHERE DATE(timestamp) >= DATE_SUB(CURRENT_DATE(), INTERVAL 7 DAY)
-- GROUP BY event_date, to_scene, is_synthetic
-- ORDER BY event_date DESC, total_events DESC;
