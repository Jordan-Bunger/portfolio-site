/**
 * Wave 1 · Group 4: Streaming & Event Pipelines (`streaming-pipelines`)
 * All 6 topics live with pure-JS deterministic simulators, 3-tier code & challenges,
 * 3D Architecture Blueprints, and P9.5+ Pyodide/DuckDB sandbox descriptors.
 */

import { KAFKA_PARTITIONS_TOPIC } from './kafkaPartitionsOffsets.js';
import { CONSUMER_GROUPS_TOPIC } from './consumerGroupsRebalancing.js';
import { EVENT_TIME_WATERMARKS_TOPIC } from './eventTimeWatermarks.js';
import { WINDOWS_LATE_DATA_TOPIC } from './windowsLateData.js';
import { EXACTLY_ONCE_TOPIC } from './exactlyOnceIdempotence.js';
import { CDC_OUTBOX_TOPIC } from './cdcOutboxPattern.js';

export const GROUP_TOPICS = {
  'kafka-partitions-offsets': KAFKA_PARTITIONS_TOPIC,
  'consumer-groups-rebalancing': CONSUMER_GROUPS_TOPIC,
  'event-time-watermarks': EVENT_TIME_WATERMARKS_TOPIC,
  'windows-late-data': WINDOWS_LATE_DATA_TOPIC,
  'exactly-once-idempotence': EXACTLY_ONCE_TOPIC,
  'cdc-outbox-pattern': CDC_OUTBOX_TOPIC,
};

export default GROUP_TOPICS;
