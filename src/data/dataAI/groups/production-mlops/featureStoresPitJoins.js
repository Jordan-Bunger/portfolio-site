/**
 * Wave 3 — Production AI & MLOps: Feature Stores & Point-in-Time Joins (`feature-stores-pit-joins`)
 */

export function simulateFeatureStoresPit(rawParams = {}, tier = 'basic') {
  const joinType = Math.max(0, Math.min(1, Math.round(Number(rawParams.joinType ?? 1))));
  const onlineOfflineSync = Math.max(0, Math.min(1, Math.round(Number(rawParams.onlineOfflineSync ?? 1))));
  const ttlGuard = Math.max(0, Math.min(1, Math.round(Number(rawParams.ttlGuard ?? 1))));

  const futureLeakPct = joinType ? 0 : 41;
  const skewDropPct = onlineOfflineSync ? 0.4 : 14.8;
  const onlineP99Ms = onlineOfflineSync ? 6.5 : 88.0;
  const offlineAuc = joinType ? 0.89 : 0.98;
  const prodAuc = Number(
    (0.89 - (joinType ? 0 : 0.16) - (onlineOfflineSync ? 0 : 0.11) - (ttlGuard ? 0 : 0.06)).toFixed(2)
  );

  const statusLabel = !joinType
    ? 'FUTURE LEAKAGE!'
    : !onlineOfflineSync
    ? 'TRAIN/SERVE SKEW!'
    : !ttlGuard
    ? 'STALE FEATURES!'
    : joinType === 1 && onlineOfflineSync === 1 && ttlGuard === 1 && prodAuc >= 0.88
    ? 'PIT PARITY OPTIMAL'
    : 'FEATURE TUNING';

  const steps = [
    {
      index: 0,
      id: 'source',
      label: 'Ingest Timestamped Entity Events & Label History (event_ts)',
      codeLine: 1,
      archNodeId: 'source',
      soundEvent: 'scan',
      activeChannels: [0],
      intensity: 0.74,
      durationMult: 0.9,
      visualPhase: 'source',
      detail: 'Features mutate continuously over time; every historical training label must see ONLY feature values known BEFORE label_ts.',
    },
    {
      index: 1,
      id: 'asof',
      label: joinType
        ? 'Execute Point-in-Time ASOF JOIN (feature_ts <= label_ts · 0% Leak!)'
        : `Latest-Value JOIN (41% Future Leakage · Fake Offline AUC ${offlineAuc}!)`,
      codeLine: 2,
      archNodeId: 'asof',
      soundEvent: joinType ? 'index' : 'spill',
      activeChannels: [0, 1],
      intensity: joinType ? 0.82 : 0.96,
      durationMult: 0.95,
      visualPhase: 'asof',
      detail: joinType
        ? 'ASOF JOIN matches the latest feature snapshot strictly at or before each label timestamp — zero time-travel leakage!'
        : 'Joining current mutable tables leaks post-event user behavior into training, creating fake 0.98 offline AUC that crashes in prod!',
    },
    {
      index: 2,
      id: 'reg',
      label: onlineOfflineSync
        ? 'Compile Single Feature Definition → Both Offline Warehouse & Online Redis'
        : `Separate Python Train & Java Serve Codepaths (${skewDropPct}% Skew Drop!)`,
      codeLine: 3,
      archNodeId: 'reg',
      soundEvent: onlineOfflineSync ? 'transform' : 'spill',
      activeChannels: [1, 2],
      intensity: 0.85,
      durationMult: 1.0,
      visualPhase: 'reg',
      detail: onlineOfflineSync
        ? 'A unified Feature Store materializes identical transformations to offline Parquet/BigQuery and online Redis/DynamoDB.'
        : 'Re-implementing SQL/Python feature logic in serving code introduces silent null-handling and timezone bugs!',
    },
    {
      index: 3,
      id: 'online',
      label: ttlGuard
        ? `Serve Online Features in ${onlineP99Ms} ms P99 with 24h Freshness TTL`
        : 'Infinite TTL Cache (Stale 14-Day Features Degrade Live Predictions!)',
      codeLine: 4,
      archNodeId: 'online',
      soundEvent: ttlGuard && onlineOfflineSync ? 'attention' : 'spill',
      activeChannels: [2, 3],
      intensity: 0.86,
      durationMult: 1.0,
      visualPhase: 'online',
      detail: ttlGuard
        ? 'Bounding lookback TTL prevents stale zombie values from contaminating live inferences.'
        : 'Unbounded TTL serves weeks-old user aggregates as if they happened seconds ago!',
    },
    {
      index: 4,
      id: 'eval',
      label: `Parity Check: Offline ${offlineAuc} vs Prod ${prodAuc} · ${statusLabel}`,
      codeLine: 5,
      archNodeId: 'eval',
      soundEvent: statusLabel === 'PIT PARITY OPTIMAL' ? 'emit' : 'spill',
      activeChannels: [3, 4],
      intensity: 0.9,
      durationMult: 1.1,
      visualPhase: 'eval',
      detail: `Future Leak = ${futureLeakPct}% · Skew Drop = ${skewDropPct}% · Online P99 = ${onlineP99Ms} ms · Prod AUC = ${prodAuc}.`,
    },
  ];

  return {
    joinType,
    onlineOfflineSync,
    ttlGuard,
    futureLeakPct,
    skewDropPct,
    onlineP99Ms,
    offlineAuc,
    prodAuc,
    statusLabel,
    audioChannels: ['Event Log', 'ASOF PIT', 'Registry', 'Online KV', 'Parity Gate'],
    metrics: [
      { id: 'prod', label: 'Prod AUC', value: `${prodAuc}` },
      { id: 'leak', label: 'Future Leak', value: `${futureLeakPct}%` },
      { id: 'skew', label: 'Skew Drop', value: `${skewDropPct}%` },
      { id: 'lat', label: 'Online P99', value: `${onlineP99Ms} ms` },
      { id: 'status', label: 'Status', value: statusLabel },
    ],
    steps,
  };
}

export const FEATURE_STORES_PIT_TOPIC = {
  id: 'feature-stores-pit-joins',
  groupId: 'production-mlops',
  wave: 3,
  accent: '#fb923c',
  codeLang: 'sql',
  fallbackTitle: 'Feature Stores & Point-in-Time Joins',
  fallbackSummary:
    'Inspect a 3D temporal ASOF timeline: catch 41% future leakage from latest-value joins, eliminate offline/online train-serve skew via a unified Feature Store, and serve features in 6.5 ms.',
  params: [
    {
      id: 'joinType',
      label: 'Historical Training Join',
      kind: 'enum',
      options: [
        { value: 0, label: 'Latest-Value JOIN (41% Leak!)' },
        { value: 1, label: 'Point-in-Time ASOF JOIN' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 0 },
    },
    {
      id: 'onlineOfflineSync',
      label: 'Online / Offline Architecture',
      kind: 'enum',
      options: [
        { value: 0, label: 'Dual Codepaths (14.8% Skew!)' },
        { value: 1, label: 'Unified Feature Registry + Redis' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 0 },
    },
    {
      id: 'ttlGuard',
      label: 'Feature Freshness TTL',
      kind: 'enum',
      options: [
        { value: 0, label: 'Infinite TTL (Stale 14-Day!)' },
        { value: 1, label: '24h Window TTL + Freshness Guard' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 1, advanced: 0 },
    },
  ],
  architecture: {
    title: 'Dual-Store Feature Platform: ASOF Point-in-Time Offline + Unified Registry → 6.5ms Online KV',
    nodes: [
      { id: 'source', label: 'Event & CDC Streams', role: 'Timestamped clicks, orders & entity updates', pos: [-2.8, 0.35, 0], accent: '#38bdf8' },
      { id: 'asof', label: 'ASOF PIT Join (SQL)', role: 'Strict feature_ts <= label_ts · 0% leak', pos: [-1.4, -0.35, 0.2], accent: '#fbbf24' },
      { id: 'reg', label: 'Unified Registry', role: '1 feature spec drives offline & online stores', pos: [0, 0.45, -0.15], accent: '#a78bfa' },
      { id: 'online', label: 'Online KV (6.5ms)', role: '24h TTL Redis lookup for live inference', pos: [1.4, -0.35, 0.2], accent: '#fb923c' },
      { id: 'eval', label: '0.89 Train=Prod AUC', role: '0% future leak · 0.4% skew parity', pos: [2.8, 0.3, 0], accent: '#34d399' },
    ],
    edges: [
      ['source', 'asof'],
      ['asof', 'reg'],
      ['reg', 'online'],
      ['online', 'eval'],
    ],
  },
  tiers: {
    basic: {
      summary:
        'A Feature Store solves two fatal production ML bugs at once: Point-in-Time ASOF joins prevent future leakage in offline training sets, while a unified registry eliminates train/serve skew at online inference.',
      codeLines: [
        '-- DuckDB / BigQuery Point-in-Time ASOF JOIN with 24h TTL guard',
        'SELECT l.user_id, l.label_ts, l.converted, f.clicks_24h',
        'FROM training_labels l',
        'ASOF LEFT JOIN user_features f',
        '  ON l.user_id = f.user_id AND f.feature_ts <= l.label_ts',
        '  AND f.feature_ts >= l.label_ts - INTERVAL 24 HOUR;',
      ],
      challenge: {
        type: 'predict',
        prompt:
          'Why must offline training sets use a Point-in-Time (`ASOF`) join (`feature_ts <= label_ts`) rather than joining the current production user table?',
        choices: [
          {
            id: 'asof_pit',
            label: 'Joining current mutable tables leaks future post-event values into past labels, inflating offline AUC while crashing live production accuracy',
          },
          {
            id: 'latest_join',
            label: 'Latest-value joins are slower because they scan fewer rows than ASOF joins',
          },
          {
            id: 'drop_timestamps',
            label: 'Machine learning models cannot read SQL tables that contain timestamp columns',
          },
        ],
        correctChoiceId: 'asof_pit',
        successFeedback: 'Spot on! Strict ASOF time boundaries guarantee zero future leakage and true offline-to-online parity!',
        hintFeedback: 'Compare Latest-Value JOIN (41% Future Leak, Prod AUC 0.73!) vs Point-in-Time ASOF JOIN (0% Leak, 0.89)!',
      },
    },
    intermediate: {
      summary:
        'Latest-value joins + dual codepaths leak 41% future data and drop Prod AUC to 0.62! Switch to Point-in-Time ASOF JOIN + Unified Feature Registry for 0% leak and Prod AUC >= 0.85.',
      codeLines: [
        '-- Cure 41% Future Leakage & 14.8% Train/Serve Skew',
        'CREATE OR REPLACE VIEW training_pit AS',
        'SELECT l.*, f.spend_7d FROM labels l',
        'ASOF JOIN feature_registry.user_stats f',
        '  ON l.user_id = f.user_id AND f.event_ts <= l.label_ts;',
        '-- Same registry materializes online Redis keys in 6.5ms P99!',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Eliminate Leak & Skew: Prod AUC crashed to 0.62! Achieve Future Leak = 0%, Skew Drop <= 1.0%, and Prod AUC >= 0.85.',
        check: (params, sim) => sim.futureLeakPct === 0 && sim.skewDropPct <= 1.0 && sim.prodAuc >= 0.85,
        successFeedback: 'Offline/online parity restored! ASOF join + unified registry lifted Prod AUC to 0.89.',
        hintFeedback: 'Switch to Point-in-Time ASOF JOIN and Unified Feature Registry + Redis.',
      },
    },
    advanced: {
      summary:
        'Latest-value joins, dual codepaths, and infinite TTL collapse Prod AUC to 0.56 at 88 ms P99! Lock down ASOF PIT + Unified Registry + 24h TTL for PIT PARITY OPTIMAL.',
      codeLines: [
        '-- Staff Feature Platform: ASOF PIT + 24h Freshness TTL + Online KV',
        'SELECT l.entity_id, l.label_ts, f.fraud_score_24h',
        'FROM labels l ASOF LEFT JOIN feature_store.entity_hourly f',
        '  ON l.entity_id = f.entity_id',
        '  AND f.feature_ts BETWEEN l.label_ts - INTERVAL 24 HOUR AND l.label_ts;',
        '-- 0% Future Leak · 0.4% Skew · 6.5ms Online P99 · 0.89 Prod AUC!',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Staff Feature Parity: Fix 0.56 Prod AUC & 88 ms skew to PIT PARITY OPTIMAL (Future Leak = 0%, Online P99 <= 10 ms, Prod AUC >= 0.88)!',
        check: (params, sim) =>
          sim.statusLabel === 'PIT PARITY OPTIMAL' &&
          sim.futureLeakPct === 0 &&
          sim.onlineP99Ms <= 10 &&
          sim.prodAuc >= 0.88,
        successFeedback: 'Feature Store mastered! ASOF PIT + Unified Registry + 24h TTL hit 0.89 Prod AUC at 6.5 ms P99!',
        hintFeedback: 'Enable Point-in-Time ASOF JOIN, Unified Feature Registry + Redis, and 24h Window TTL.',
      },
    },
  },
  sandbox: {
    runtime: 'duckdb',
    seedData: `CREATE TABLE labels(uid INT, ts INT); INSERT INTO labels VALUES (1, 100);
CREATE TABLE feats(uid INT, ts INT, val INT); INSERT INTO feats VALUES (1, 90, 5), (1, 120, 999);`,
    runnableCode: `SELECT l.uid, l.ts AS label_ts, f.ts AS feat_ts, f.val
FROM labels l ASOF JOIN feats f ON l.uid = f.uid AND l.ts >= f.ts;`,
    expectedCheck: '90',
  },
  simulate: simulateFeatureStoresPit,
};
