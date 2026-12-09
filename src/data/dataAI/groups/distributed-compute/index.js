/**
 * Wave 1 · Group 3: Distributed Compute (`distributed-compute`)
 * All 6 topics live with pure-JS deterministic simulators, 3-tier PySpark/Python code &
 * challenges, 3D Architecture Blueprints, and P9.5+ Pyodide sandbox descriptors.
 */

import { MAPREDUCE_COMBINER_TOPIC } from './mapreduceCombiner.js';
import { SPARK_DAGS_TOPIC } from './sparkDags.js';
import { NARROW_WIDE_SHUFFLES_TOPIC } from './narrowVsWideShuffles.js';
import { DATA_SKEW_SALTING_TOPIC } from './dataSkewSalting.js';
import { BROADCAST_VS_SMJ_TOPIC } from './broadcastVsSortMerge.js';
import { SPILL_MEMORY_AQE_TOPIC } from './spillMemoryAqe.js';

export const GROUP_TOPICS = {
  'mapreduce-combiner-mechanics': MAPREDUCE_COMBINER_TOPIC,
  'spark-logical-physical-dags': SPARK_DAGS_TOPIC,
  'narrow-vs-wide-shuffles': NARROW_WIDE_SHUFFLES_TOPIC,
  'data-skew-salting': DATA_SKEW_SALTING_TOPIC,
  'broadcast-vs-sort-merge': BROADCAST_VS_SMJ_TOPIC,
  'spill-memory-aqe': SPILL_MEMORY_AQE_TOPIC,
};

export default GROUP_TOPICS;
