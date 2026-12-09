/**
 * Wave 1 · Group 5: Orchestration & Data Quality (`orchestration-quality`)
 * All 6 topics live with pure-JS deterministic simulators, 3-tier code & challenges,
 * 3D Architecture Blueprints, and P9.5+ Pyodide/DuckDB sandbox descriptors.
 */

import { DAG_SCHEDULING_TOPIC } from './dagScheduling.js';
import { IDEMPOTENCY_WAP_TOPIC } from './idempotencyAtomicSwaps.js';
import { BACKFILLS_TOPIC } from './backfillsPartitionReruns.js';
import { DATA_CONTRACTS_TOPIC } from './dataContractsSchemas.js';
import { COLUMN_LINEAGE_TOPIC } from './columnLineageImpact.js';
import { FRESHNESS_BREAKERS_TOPIC } from './freshnessSlasBreakers.js';

export const GROUP_TOPICS = {
  'dag-scheduling-dynamic-tasks': DAG_SCHEDULING_TOPIC,
  'idempotency-atomic-swaps': IDEMPOTENCY_WAP_TOPIC,
  'backfills-partition-reruns': BACKFILLS_TOPIC,
  'data-contracts-schemas': DATA_CONTRACTS_TOPIC,
  'column-lineage-impact': COLUMN_LINEAGE_TOPIC,
  'freshness-slas-breakers': FRESHNESS_BREAKERS_TOPIC,
};

export default GROUP_TOPICS;
