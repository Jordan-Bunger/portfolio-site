/**
 * Wave 1 · Group 2 · Topic 2: Slowly Changing Dimensions (SCD 1–6)
 * (`data-modeling-warehousing/slowly-changing-dimensions`)
 * Pure-JS deterministic simulator for Type 1 overwrite, Type 2 effective-dated spans,
 * Type 3 previous-value columns, Type 4 mini-dimensions, and Type 6 hybrids.
 */

const SCD_MODES = [
  'Type 1 (Overwrite)',
  'Type 2 (Valid-Time Rows)',
  'Type 3 (Prev Column)',
  'Type 4 (Mini-Dimension)',
  'Type 6 (Hybrid 1+2+3)',
];

const TIMELINE_EVENTS = [
  { t: 1, tier: 'Basic', region: 'NY', orderAmt: 100 },
  { t: 2, tier: 'Pro', region: 'NY', orderAmt: 240 },
  { t: 3, tier: 'Pro', region: 'SF', orderAmt: 310 },
  { t: 4, tier: 'Enterprise', region: 'SF', orderAmt: 620 },
];

export function simulateScd(rawParams = {}, tier = 'basic') {
  const scdType = Math.max(0, Math.min(4, Math.round(Number(rawParams.scdType ?? 1))));
  const historyChanges = Math.max(2, Math.min(4, Math.round(Number(rawParams.historyChanges ?? 3))));
  const pitJoinEnabled = Math.max(0, Math.min(1, Math.round(Number(rawParams.pitJoinEnabled ?? 1))));
  const rapidAttrChurn = Math.max(1, Math.min(4, Math.round(Number(rawParams.rapidAttrChurn ?? 2))));

  const events = TIMELINE_EVENTS.slice(0, historyChanges);
  const latest = events[events.length - 1];

  // Construct version spans for 3D visualization
  let versions = [];
  if (scdType === 0) {
    // Type 1: single overwritten row destroys history
    versions = [
      {
        sk: 1,
        validFrom: 1,
        validTo: historyChanges + 1,
        tier: latest.tier,
        region: latest.region,
        currentTier: latest.tier,
        isCurrent: true,
        overwritten: true,
      },
    ];
  } else if (scdType === 1) {
    // Type 2: full non-overlapping [valid_from, valid_to) intervals
    versions = events.map((ev, i) => ({
      sk: i + 1,
      validFrom: ev.t,
      validTo: i === events.length - 1 ? 9999 : events[i + 1].t,
      tier: ev.tier,
      region: ev.region,
      currentTier: ev.tier,
      isCurrent: i === events.length - 1,
      overwritten: false,
    }));
  } else if (scdType === 2) {
    // Type 3: 1 row holding current + 1 previous state only
    const prev = events[Math.max(0, events.length - 2)];
    versions = [
      {
        sk: 1,
        validFrom: 1,
        validTo: 9999,
        tier: latest.tier,
        prevTier: prev.tier,
        region: latest.region,
        currentTier: latest.tier,
        isCurrent: true,
        overwritten: historyChanges > 2,
      },
    ];
  } else if (scdType === 3) {
    // Type 4: base dim + rapidly changing mini-dimension
    versions = events.map((ev, i) => ({
      sk: 100 + i + 1,
      validFrom: ev.t,
      validTo: i === events.length - 1 ? 9999 : events[i + 1].t,
      tier: ev.tier,
      region: ev.region,
      currentTier: ev.tier,
      isCurrent: i === events.length - 1,
      miniDim: true,
    }));
  } else {
    // Type 6: Type 2 historical rows + Type 1 live current_tier synced on all rows
    versions = events.map((ev, i) => ({
      sk: i + 1,
      validFrom: ev.t,
      validTo: i === events.length - 1 ? 9999 : events[i + 1].t,
      tier: ev.tier,
      region: ev.region,
      currentTier: latest.tier,
      isCurrent: i === events.length - 1,
      hybridCurrentSynced: true,
    }));
  }

  const supportsFullPit = scdType === 1 || scdType === 3 || scdType === 4;
  const pitAccurate = supportsFullPit && pitJoinEnabled === 1;
  const supportsAsIsCurrentView = scdType === 0 || scdType === 4;
  const historyPreservedPct =
    scdType === 0 ? 0 : scdType === 2 ? Math.round((2 / historyChanges) * 100) : 100;

  // Fact join check: if joining only on natural key with is_current=true, historical facts leak future tiers!
  const pitAccuracyPct = pitAccurate
    ? 100
    : scdType === 2 && pitJoinEnabled === 1
      ? Math.round((Math.min(2, historyChanges) / historyChanges) * 100)
      : Math.round((1 / historyChanges) * 100);
  const leakedFacts = events.length - Math.max(1, Math.round((pitAccuracyPct / 100) * events.length));

  const storageOverheadX = Number(
    (
      scdType === 0
        ? 1.0
        : scdType === 1
          ? 1 + (historyChanges - 1) * 0.45 * rapidAttrChurn * 0.55
          : scdType === 2
            ? 1.15
            : scdType === 3
              ? 1.28 // mini-dimension prevents wide base-table row explosion!
              : 1.2 + (historyChanges - 1) * 0.52 * rapidAttrChurn * 0.55
    ).toFixed(2)
  );

  const steps = [
    {
      index: 0,
      id: 'detect-cdc',
      label: `Detect ${historyChanges} Dimension Changes`,
      codeLine: 1,
      archNodeId: 'cdc-diff',
      soundEvent: 'scan',
      activeChannels: [0],
      intensity: 0.64,
      durationMult: 0.9,
      visualPhase: 'detect',
      detail: `Captured ${historyChanges} attribute transitions (Basic → ${latest.tier}) via hash diff.`,
    },
    {
      index: 1,
      id: 'apply-scd',
      label: `Apply ${SCD_MODES[scdType]}`,
      codeLine: 2,
      archNodeId: 'scd-merge',
      soundEvent: scdType === 0 ? 'spill' : 'transform',
      activeChannels: scdType === 0 ? [0, 1, 4] : [0, 1],
      intensity: 0.8,
      durationMult: 1.0,
      visualPhase: 'version',
      detail:
        scdType === 0
          ? 'Overwrote existing row in place — historical tier states permanently lost.'
          : scdType === 3
            ? `Split rapidly changing tier attributes into compact mini-dimension (${storageOverheadX}x storage).`
            : `Maintained ${versions.length} dimension state(s) (${historyPreservedPct}% history preserved).`,
    },
    {
      index: 2,
      id: 'close-windows',
      label: 'Seal [valid_from, valid_to) Intervals',
      codeLine: 3,
      archNodeId: 'dim-table',
      soundEvent: 'index',
      activeChannels: [1, 2],
      intensity: 0.76,
      durationMult: 0.95,
      visualPhase: 'windows',
      detail:
        scdType === 4
          ? 'Closed prior effective spans AND propagated latest current_tier across all historical rows (Type 6).'
          : supportsFullPit
            ? 'Guaranteed half-open non-overlapping [valid_from, valid_to) windows with single is_current=TRUE.'
            : 'Single-row schema has no temporal validity windows for point-in-time joins.',
    },
    {
      index: 3,
      id: 'pit-join',
      label: pitJoinEnabled ? 'Execute Point-in-Time Fact Join' : 'Join Latest Row Only (Time Leakage!)',
      codeLine: 4,
      archNodeId: 'pit-join',
      soundEvent: leakedFacts > 0 ? 'spill' : 'join',
      activeChannels: leakedFacts > 0 ? [1, 2, 4] : [1, 2, 3],
      intensity: leakedFacts > 0 ? 0.9 : 0.82,
      durationMult: 1.1,
      visualPhase: 'join',
      detail:
        leakedFacts > 0
          ? `WARNING: ${leakedFacts} historical order(s) misattributed to future tier "${latest.tier}" (PIT Accuracy ${pitAccuracyPct}%).`
          : 'All historical facts matched their exact as-of dimension surrogate key (100% PIT accuracy).',
    },
    {
      index: 4,
      id: 'emit-audit',
      label: 'Emit Historical & As-Is Views',
      codeLine: 5,
      archNodeId: 'bi-view',
      soundEvent: 'emit',
      activeChannels: [2, 3, 4],
      intensity: 0.84,
      durationMult: 1.0,
      visualPhase: 'emit',
      detail: `Storage ${storageOverheadX}x · PIT Accuracy ${pitAccuracyPct}% · As-Is Current View: ${supportsAsIsCurrentView ? 'Native' : 'Requires Join'}.`,
    },
  ];

  return {
    scdType,
    scdName: SCD_MODES[scdType],
    historyChanges,
    pitJoinEnabled,
    rapidAttrChurn,
    events,
    versions,
    dimRows: versions.length,
    historyPreservedPct,
    pitAccuracyPct,
    leakedFacts,
    storageOverheadX,
    supportsAsIsCurrentView,
    audioChannels: ['CDC Diff', 'SCD Merge', 'Time Spans', 'PIT Join', 'Audit Emit'],
    metrics: [
      { id: 'scd', label: 'Strategy', value: SCD_MODES[scdType].split(' ')[0] + ' ' + SCD_MODES[scdType].split(' ')[1] },
      { id: 'rows', label: 'Dim Rows', value: String(versions.length) },
      { id: 'pit', label: 'PIT Acc', value: `${pitAccuracyPct}%` },
      { id: 'leak', label: 'Leaked', value: String(leakedFacts) },
      { id: 'overhead', label: 'Storage', value: `${storageOverheadX}x` },
    ],
    steps,
  };
}

export const SCD_TOPIC = {
  id: 'slowly-changing-dimensions',
  groupId: 'data-modeling-warehousing',
  wave: 1,
  accent: '#38bdf8',
  codeLang: 'sql',
  fallbackTitle: 'Slowly Changing Dimensions (SCD 1–6)',
  fallbackSummary:
    'Visualize temporal dimension versioning across SCD Types 1, 2, 3, 4, and 6 in 3D, catch future-state time leakage, and inspect Type 4 mini-dimension storage savings.',
  params: [
    {
      id: 'scdType',
      label: 'SCD Strategy',
      kind: 'enum',
      options: [
        { value: 0, label: 'Type 1 (Overwrite)' },
        { value: 1, label: 'Type 2 (Valid-Time Rows)' },
        { value: 2, label: 'Type 3 (Prev Column)' },
        { value: 3, label: 'Type 4 (Mini-Dimension)' },
        { value: 4, label: 'Type 6 (Hybrid 1+2+3)' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 1 },
    },
    {
      id: 'pitJoinEnabled',
      label: 'Fact Join Mode',
      kind: 'enum',
      options: [
        { value: 0, label: 'Latest-Only Join (Bug!)' },
        { value: 1, label: 'Point-in-Time BETWEEN' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 1 },
    },
    {
      id: 'historyChanges',
      label: 'State Changes',
      kind: 'range',
      min: 2,
      max: 4,
      step: 1,
      default: 3,
      tierDefaults: { basic: 3, intermediate: 4, advanced: 4 },
    },
    {
      id: 'rapidAttrChurn',
      label: 'Rapid Attr Churn',
      kind: 'range',
      min: 1,
      max: 4,
      step: 1,
      default: 2,
      tierDefaults: { basic: 2, intermediate: 2, advanced: 4 },
    },
  ],
  architecture: {
    title: 'SCD Temporal Versioning & Point-in-Time Pipeline',
    nodes: [
      { id: 'cdc-diff', label: 'CDC Hash Differ', role: 'Detect tracked attribute changes', pos: [-2.6, 0.55, 0], accent: '#38bdf8' },
      { id: 'scd-merge', label: 'SCD Merge Engine', role: 'Expire old span + insert new SK', pos: [-1.3, 0.1, 0.45], accent: '#a78bfa' },
      { id: 'dim-table', label: 'Versioned Dimension', role: '[valid_from, valid_to) + mini-dim', pos: [0, -0.2, 0], accent: '#34d399' },
      { id: 'pit-join', label: 'As-Of Fact Join', role: 'Match order_ts inside active window', pos: [1.35, 0.15, -0.4], accent: '#fbbf24' },
      { id: 'bi-view', label: 'As-Was & As-Is Mart', role: 'Historical audit + current roll-up', pos: [2.6, 0.55, 0], accent: '#22d3ee' },
    ],
    edges: [
      ['cdc-diff', 'scd-merge'],
      ['scd-merge', 'dim-table'],
      ['dim-table', 'pit-join'],
      ['pit-join', 'bi-view'],
    ],
  },
  tiers: {
    basic: {
      summary:
        'SCD Type 1 overwrites history in place, whereas SCD Type 2 appends a new surrogate-keyed row with non-overlapping [valid_from, valid_to) timestamps so past orders retain their true historical state.',
      codeLines: [
        '-- SCD Type 2 point-in-time join (half-open interval)',
        'SELECT f.order_id, d.tier AS tier_at_order_time, f.amount',
        'FROM fact_orders f',
        'JOIN dim_customer_scd2 d',
        '  ON f.customer_id = d.customer_id',
        ' AND f.order_ts >= d.valid_from AND f.order_ts < d.valid_to;',
      ],
      challenge: {
        type: 'predict',
        prompt:
          'What happens to historical revenue-by-tier reports if a warehouse uses SCD Type 1 when a Basic customer upgrades to Enterprise?',
        choices: [
          { id: 'rewrite', label: 'All past Basic orders are retroactively rewritten as Enterprise, corrupting historical cohort analysis' },
          { id: 'preserve', label: 'Past orders automatically keep the Basic tier via SQL cache' },
          { id: 'error', label: 'The database rejects the UPDATE due to foreign key history locks' },
        ],
        correctChoiceId: 'rewrite',
        successFeedback: 'Spot on! Type 1 erases history, which is why financial, compliance, and ML feature pipelines rely on Type 2 or Type 4/6 point-in-time tables.',
        hintFeedback: 'Switch SCD Strategy to Type 1 and watch Leaked Facts and PIT Acc drop!',
      },
    },
    intermediate: {
      summary:
        'Even with a Type 2 table, joining only on is_current = TRUE causes future-state leakage. Always join on the half-open interval [valid_from, valid_to) or store the exact surrogate key on the fact row.',
      codeLines: [
        '-- Atomic MERGE closing prior SCD2 row and inserting new version',
        'MERGE INTO dim_customer_scd2 t USING stg_customer s',
        'ON t.customer_id = s.customer_id AND t.is_current = TRUE',
        'WHEN MATCHED AND t.attr_hash <> s.attr_hash THEN',
        '  UPDATE SET valid_to = s.eff_ts, is_current = FALSE;',
        '-- Followed by INSERT of the new [eff_ts, 9999-12-31) version row',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Fix the Leakage Bug: 3 historical facts are leaking into the latest Enterprise tier! Achieve 100% PIT Acc with 0 Leaked facts AND native As-Is Current View support (Type 6 Hybrid).',
        check: (params, sim) =>
          sim.pitAccuracyPct === 100 &&
          sim.leakedFacts === 0 &&
          sim.supportsAsIsCurrentView === true &&
          sim.historyChanges >= 4,
        successFeedback: 'Zero leakage + dual As-Was / As-Is reporting! Type 6 combines Type 2 historical rows with a live Type 1 current_tier column synced across versions.',
        hintFeedback: 'Select Type 6 (Hybrid 1+2+3) and set Fact Join Mode to Point-in-Time BETWEEN.',
      },
    },
    advanced: {
      summary:
        'When a few attributes (like credit band or engagement score) churn daily on a 50M-row customer table, pure Type 2 explodes row counts. SCD Type 4 splits rapidly changing attributes into a compact Mini-Dimension.',
      codeLines: [
        '-- SCD Type 4: split rapidly churning bands into dim_customer_mini',
        'SELECT f.order_id, c.legal_name, m.tier_band, m.risk_band',
        'FROM fact_orders f',
        'JOIN dim_customer_base c ON f.customer_sk = c.customer_sk',
        'JOIN dim_customer_mini m ON f.mini_sk = m.mini_sk;',
        '-- Prevents 50M-row base dimension from multiplying every week',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Staff Architecture Challenge: With State Changes = 4 and Rapid Attr Churn = 4, preserve 100% PIT Accuracy (0 Leaked) while keeping Storage Overhead <= 1.5x!',
        check: (params, sim) =>
          sim.historyChanges === 4 &&
          sim.rapidAttrChurn === 4 &&
          sim.pitAccuracyPct === 100 &&
          sim.leakedFacts === 0 &&
          sim.storageOverheadX <= 1.5,
        successFeedback: 'Brilliant! SCD Type 4 isolates high-churn attributes into a tiny Mini-Dimension, keeping storage at 1.28x instead of 3.9x+ while preserving 100% point-in-time accuracy.',
        hintFeedback: 'Switch SCD Strategy to Type 4 (Mini-Dimension) with Point-in-Time BETWEEN enabled.',
      },
    },
  },
  sandbox: {
    runtime: 'duckdb',
    seedData: `CREATE TABLE dim_cust_scd2(sk INT, cid INT, tier VARCHAR, valid_from INT, valid_to INT);
CREATE TABLE fact_orders(oid INT, cid INT, ts INT, amt INT);
INSERT INTO dim_cust_scd2 VALUES (1,42,'Basic',1,2),(2,42,'Pro',2,4),(3,42,'Enterprise',4,9999);
INSERT INTO fact_orders VALUES (101,42,1,100),(102,42,2,240),(103,42,3,310),(104,42,4,620);`,
    runnableCode: `SELECT o.oid, o.ts, d.tier AS pit_tier, o.amt
FROM fact_orders o JOIN dim_cust_scd2 d
  ON o.cid = d.cid AND o.ts >= d.valid_from AND o.ts < d.valid_to
ORDER BY o.ts;`,
    expectedCheck: 'pit_tier',
  },
  simulate: simulateScd,
};
