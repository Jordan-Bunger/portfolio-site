/**
 * Wave 1 · Group 2: Data Modeling & Warehousing (`data-modeling-warehousing`)
 * All 6 topics live with pure-JS deterministic simulators, 3-tier code & challenges,
 * 3D Architecture Blueprints, and P9.5+ DuckDB sandbox descriptors.
 */

import { STAR_VS_SNOWFLAKE_TOPIC } from './starVsSnowflake.js';
import { SCD_TOPIC } from './slowlyChangingDimensions.js';
import { FACT_GRANULARITY_TOPIC } from './factGranularityConformed.js';
import { MEDALLION_LAKEHOUSE_TOPIC } from './medallionLakehouse.js';
import { ICEBERG_DELTA_TOPIC } from './icebergDeltaSnapshots.js';
import { DATA_VAULT_TOPIC } from './dataVaultTradeoffs.js';

export const GROUP_TOPICS = {
  'star-vs-snowflake-schemas': STAR_VS_SNOWFLAKE_TOPIC,
  'slowly-changing-dimensions': SCD_TOPIC,
  'fact-granularity-conformed': FACT_GRANULARITY_TOPIC,
  'medallion-lakehouse': MEDALLION_LAKEHOUSE_TOPIC,
  'iceberg-delta-snapshots': ICEBERG_DELTA_TOPIC,
  'data-vault-tradeoffs': DATA_VAULT_TOPIC,
};

export default GROUP_TOPICS;
