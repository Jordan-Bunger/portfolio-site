/**
 * Wave 1 · Group 2 · Topic 3: Fact Granularity & Conformed Dimensions
 * (`data-modeling-warehousing/fact-granularity-conformed`)
 * Pure-JS deterministic simulator for Transaction, Periodic Snapshot, and
 * Accumulating Snapshot facts, chasm/fan-out traps, and semi-additive balances.
 */

const FACT_TYPES = ['Transaction', 'Periodic Snapshot', 'Accumulating Snapshot'];

export function simulateFactGranularity(rawParams = {}, tier = 'basic') {
  const factType = Math.max(0, Math.min(2, Math.round(Number(rawParams.factType ?? 0))));
  const grainMatch = Math.max(0, Math.min(1, Math.round(Number(rawParams.grainMatch ?? 1))));
  const linesPerOrder = Math.max(1, Math.min(6, Math.round(Number(rawParams.linesPerOrder ?? 4))));
  const semiAdditiveSafe = Math.max(0, Math.min(1, Math.round(Number(rawParams.semiAdditiveSafe ?? 1))));
  const snapshotDays = Math.max(3, Math.min(12, Math.round(Number(rawParams.snapshotDays ?? 5))));

  const trueHeaderRevenue = 1000; // $1,000 true shipping/header total across 5 orders
  const trueBalance = 500; // $500 actual account balance per day

  // Chasm / Fan-out trap: joining header-grain fact directly to line-grain fact multiplies header measures!
  const fanOutFactor = grainMatch === 0 ? linesPerOrder : 1;
  const reportedRevenue = trueHeaderRevenue * fanOutFactor;
  const revenueInflationPct = Math.round(((reportedRevenue - trueHeaderRevenue) / trueHeaderRevenue) * 100);

  // Semi-additive trap on Periodic Snapshot: summing account balances across days inflates by snapshotDays!
  const balanceErrorFactor = factType === 1 && semiAdditiveSafe === 0 ? snapshotDays : 1;
  const reportedBalance = trueBalance * balanceErrorFactor;
  const balanceErrorPct = Math.round(((reportedBalance - trueBalance) / trueBalance) * 100);

  const totalMetricErrorPct = Math.max(revenueInflationPct, balanceErrorPct);
  const drillAcrossValid = grainMatch === 1 && (factType !== 1 || semiAdditiveSafe === 1);

  const factRows =
    factType === 0
      ? 5 * linesPerOrder
      : factType === 1
        ? 5 * snapshotDays
        : 5; // Accumulating snapshot: 1 mutable row per order lifecycle

  const steps = [
    {
      index: 0,
      id: 'declare-grain',
      label: `Declare ${FACT_TYPES[factType]} Grain`,
      codeLine: 1,
      archNodeId: 'grain-spec',
      soundEvent: 'scan',
      activeChannels: [0],
      intensity: 0.64,
      durationMult: 0.9,
      visualPhase: 'grain',
      detail:
        factType === 0
          ? `1 row per order line item (${linesPerOrder} lines/order → ${factRows} rows).`
          : factType === 1
            ? `1 row per account per day (${snapshotDays} days → ${factRows} rows; balance is semi-additive!).`
            : `1 row per order lifecycle updated in-place across Ordered → Paid → Shipped → Delivered.`,
    },
    {
      index: 1,
      id: 'align-conformed',
      label: grainMatch ? 'Aggregate Each Fact to Conformed Dim' : 'Direct Join Across Mismatched Grains!',
      codeLine: 2,
      archNodeId: 'conformed-dim',
      soundEvent: grainMatch ? 'transform' : 'spill',
      activeChannels: grainMatch ? [0, 1] : [0, 1, 4],
      intensity: grainMatch ? 0.76 : 0.92,
      durationMult: 1.0,
      visualPhase: 'join',
      detail: grainMatch
        ? 'Pre-aggregated both facts independently to shared dim_date & dim_customer keys (1:1 drill-across).'
        : `FAN-OUT TRAP: Direct header↔line join multiplied header shipping by ${fanOutFactor}× (+${revenueInflationPct}%).`,
    },
    {
      index: 2,
      id: 'eval-additivity',
      label: semiAdditiveSafe ? 'Apply Additivity Rules (SUM / LAST_VALUE)' : 'Naive SUM() Over All Dimensions!',
      codeLine: 3,
      archNodeId: 'additivity',
      soundEvent: balanceErrorPct > 0 ? 'spill' : 'index',
      activeChannels: balanceErrorPct > 0 ? [1, 2, 4] : [1, 2],
      intensity: balanceErrorPct > 0 ? 0.9 : 0.78,
      durationMult: 1.0,
      visualPhase: 'additivity',
      detail:
        balanceErrorPct > 0
          ? `SEMI-ADDITIVE BUG: Summing daily balances across ${snapshotDays} days inflated balance to $${reportedBalance} (+${balanceErrorPct}%).`
          : 'Additive flows summed cleanly; semi-additive balances aggregated with period-end / AVG semantics.',
    },
    {
      index: 3,
      id: 'drill-across',
      label: 'Full Outer Drill-Across Bus Matrix',
      codeLine: 4,
      archNodeId: 'bus-matrix',
      soundEvent: drillAcrossValid ? 'join' : 'spill',
      activeChannels: [1, 2, 3],
      intensity: 0.84,
      durationMult: 1.05,
      visualPhase: 'drill',
      detail: drillAcrossValid
        ? 'Conformed dimensions unified multi-fact metrics with 0% fan-out inflation.'
        : `Integrity violation detected: peak metric distortion +${totalMetricErrorPct}%.`,
    },
    {
      index: 4,
      id: 'emit-kpi',
      label: 'Publish Certified BI Metrics',
      codeLine: 5,
      archNodeId: 'kpi-layer',
      soundEvent: 'emit',
      activeChannels: [2, 3, 4],
      intensity: 0.82,
      durationMult: 1.0,
      visualPhase: 'emit',
      detail: `Header Rev $${reportedRevenue} (True $${trueHeaderRevenue}) · Balance $${reportedBalance} (True $${trueBalance}).`,
    },
  ];

  return {
    factType,
    factTypeName: FACT_TYPES[factType],
    grainMatch,
    linesPerOrder,
    semiAdditiveSafe,
    snapshotDays,
    factRows,
    fanOutFactor,
    trueHeaderRevenue,
    reportedRevenue,
    revenueInflationPct,
    trueBalance,
    reportedBalance,
    balanceErrorPct,
    totalMetricErrorPct,
    drillAcrossValid,
    audioChannels: ['Grain Spec', 'Conformed Dim', 'Additivity', 'Drill-Across', 'BI Metrics'],
    metrics: [
      { id: 'type', label: 'Fact Type', value: FACT_TYPES[factType].split(' ')[0] },
      { id: 'fanout', label: 'Fan-Out', value: `${fanOutFactor}x` },
      { id: 'revErr', label: 'Rev Error', value: `+${revenueInflationPct}%` },
      { id: 'balErr', label: 'Bal Error', value: `+${balanceErrorPct}%` },
      { id: 'status', label: 'Drill-Across', value: drillAcrossValid ? 'SAFE' : 'DISTORTED' },
    ],
    steps,
  };
}

export const FACT_GRANULARITY_TOPIC = {
  id: 'fact-granularity-conformed',
  groupId: 'data-modeling-warehousing',
  wave: 1,
  accent: '#38bdf8',
  codeLang: 'sql',
  fallbackTitle: 'Fact Granularity & Conformed Dims',
  fallbackSummary:
    'Inspect Transaction, Periodic Snapshot, and Accumulating Snapshot facts in 3D, expose M:N fan-out chasm traps, and fix semi-additive balance roll-ups with Conformed Dimensions.',
  params: [
    {
      id: 'factType',
      label: 'Fact Archetype',
      kind: 'enum',
      options: [
        { value: 0, label: 'Transaction Fact' },
        { value: 1, label: 'Periodic Snapshot' },
        { value: 2, label: 'Accumulating Snapshot' },
      ],
      default: 0,
      tierDefaults: { basic: 0, intermediate: 0, advanced: 1 },
    },
    {
      id: 'grainMatch',
      label: 'Multi-Fact Strategy',
      kind: 'enum',
      options: [
        { value: 0, label: 'Direct Join (Fan-Out!)' },
        { value: 1, label: 'Conformed Drill-Across' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 0 },
    },
    {
      id: 'semiAdditiveSafe',
      label: 'Balance Aggregation',
      kind: 'enum',
      options: [
        { value: 0, label: 'Naive SUM() Across Time' },
        { value: 1, label: 'Period-End / AVG Safe' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 1, advanced: 0 },
    },
    {
      id: 'linesPerOrder',
      label: 'Lines per Order',
      kind: 'range',
      min: 1,
      max: 6,
      step: 1,
      default: 4,
      tierDefaults: { basic: 4, intermediate: 5, advanced: 4 },
    },
    {
      id: 'snapshotDays',
      label: 'Snapshot Days',
      kind: 'range',
      min: 3,
      max: 12,
      step: 1,
      default: 5,
      tierDefaults: { basic: 5, intermediate: 5, advanced: 7 },
    },
  ],
  architecture: {
    title: 'Kimball Bus Matrix & Multi-Fact Drill-Across Pipeline',
    nodes: [
      { id: 'grain-spec', label: 'Fact Grain Contract', role: 'Transaction / Periodic / Accumulating', pos: [-2.6, 0.55, 0], accent: '#38bdf8' },
      { id: 'conformed-dim', label: 'Conformed Dimensions', role: 'Shared dim_date & dim_customer keys', pos: [-1.3, 0.1, 0.45], accent: '#a78bfa' },
      { id: 'additivity', label: 'Additivity Guard', role: 'Additive SUM vs Semi-Additive LAST', pos: [0, -0.2, 0], accent: '#34d399' },
      { id: 'bus-matrix', label: 'Drill-Across CTE Join', role: 'Pre-aggregate facts before joining', pos: [1.35, 0.15, -0.4], accent: '#fbbf24' },
      { id: 'kpi-layer', label: 'Semantic KPI Layer', role: 'Fan-out-free executive metrics', pos: [2.6, 0.55, 0], accent: '#22d3ee' },
    ],
    edges: [
      ['grain-spec', 'conformed-dim'],
      ['conformed-dim', 'additivity'],
      ['additivity', 'bus-matrix'],
      ['bus-matrix', 'kpi-layer'],
    ],
  },
  tiers: {
    basic: {
      summary:
        'Every fact table must declare one atomic grain before adding a single column. Joining an order-header fact directly to an order-line fact fans out header totals by the number of line items.',
      codeLines: [
        '-- SAFE Drill-Across: pre-aggregate each fact to conformed dim_date',
        'WITH hdr AS (SELECT date_sk, SUM(shipping_usd) AS ship FROM fact_order_hdr GROUP BY 1),',
        '     ln  AS (SELECT date_sk, SUM(line_usd) AS sales    FROM fact_order_line GROUP BY 1)',
        'SELECT COALESCE(hdr.date_sk, ln.date_sk) AS date_sk,',
        '       hdr.ship, ln.sales',
        'FROM hdr FULL OUTER JOIN ln ON hdr.date_sk = ln.date_sk;',
      ],
      challenge: {
        type: 'predict',
        prompt:
          'An order with $20 shipping has 5 line items. If you directly JOIN fact_order_header to fact_order_line and run SUM(shipping_usd), what happens?',
        choices: [
          { id: 'fanout', label: 'Shipping is counted 5× ($100 instead of $20) due to a 1:N grain fan-out trap' },
          { id: 'dedup', label: 'SQL automatically deduplicates header measures by primary key' },
          { id: 'null', label: 'SUM(shipping_usd) returns NULL across mixed grains' },
        ],
        correctChoiceId: 'fanout',
        successFeedback: 'Nailed it! Always pre-aggregate each fact independently to shared Conformed Dimensions before combining them.',
        hintFeedback: 'Switch Multi-Fact Strategy to Direct Join (Fan-Out!) with 5 Lines per Order and check Rev Error.',
      },
    },
    intermediate: {
      summary:
        'Conformed Dimensions act as the enterprise bus matrix: identical keys and attribute definitions across Sales, Inventory, and Billing let teams drill across processes safely.',
      codeLines: [
        '-- Accumulating Snapshot tracks multi-stage order milestones',
        'SELECT order_id,',
        '  DATE_DIFF(\'hour\', ordered_ts, paid_ts) AS pay_lag_h,',
        '  DATE_DIFF(\'hour\', paid_ts, shipped_ts) AS ship_lag_h,',
        '  DATE_DIFF(\'hour\', shipped_ts, delivered_ts) AS transit_h',
        'FROM fact_order_fulfillment_acc;',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Fix the Chasm Trap: A direct multi-fact join inflated revenue by +400% (5× Fan-Out)! Restore Drill-Across = SAFE with 0% Rev Error while keeping Lines per Order >= 5.',
        check: (params, sim) =>
          sim.linesPerOrder >= 5 && sim.fanOutFactor === 1 && sim.revenueInflationPct === 0 && sim.drillAcrossValid,
        successFeedback: 'Fan-out eliminated! Pre-aggregating to Conformed Dimensions brings Revenue Error back to 0%.',
        hintFeedback: 'Switch Multi-Fact Strategy to Conformed Drill-Across while keeping Lines per Order >= 5.',
      },
    },
    advanced: {
      summary:
        'Periodic Snapshot facts (daily bank balances, warehouse inventory) are semi-additive: you can SUM balances across accounts on one day, but NEVER across multiple days—use period-end or daily AVG instead.',
      codeLines: [
        '-- Semi-Additive Periodic Snapshot: sum across accounts, LAST across time',
        'WITH daily_totals AS (',
        '  SELECT snap_date, SUM(ending_balance) AS total_bal',
        '  FROM fact_account_daily_snap GROUP BY snap_date',
        ') SELECT AVG(total_bal) AS avg_daily_bal, MAX_BY(total_bal, snap_date) AS eop_bal',
        'FROM daily_totals;',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Staff Semantic-Layer Challenge: On a Periodic Snapshot across 7+ Snapshot Days, eliminate BOTH grain fan-out AND semi-additive balance inflation (Rev Error = +0%, Bal Error = +0%, Drill-Across = SAFE).',
        check: (params, sim) =>
          sim.factType === 1 &&
          sim.snapshotDays >= 7 &&
          sim.revenueInflationPct === 0 &&
          sim.balanceErrorPct === 0 &&
          sim.drillAcrossValid,
        successFeedback: 'Certified semantic layer! Both multi-fact fan-out and semi-additive time aggregation are safeguarded.',
        hintFeedback: 'Keep Fact Archetype = Periodic Snapshot & Snapshot Days >= 7, then enable Conformed Drill-Across and Period-End / AVG Safe.',
      },
    },
  },
  sandbox: {
    runtime: 'duckdb',
    seedData: `CREATE TABLE fact_hdr(oid INT, d INT, ship INT);
CREATE TABLE fact_ln(oid INT, d INT, sku VARCHAR, amt INT);
INSERT INTO fact_hdr VALUES (1,1,20),(2,1,15);
INSERT INTO fact_ln VALUES (1,1,'A',50),(1,1,'B',40),(1,1,'C',30),(2,1,'A',60);`,
    runnableCode: `WITH h AS (SELECT d, SUM(ship) AS true_ship FROM fact_hdr GROUP BY d),
     l AS (SELECT d, SUM(amt) AS true_sales FROM fact_ln GROUP BY d)
SELECT h.d, h.true_ship, l.true_sales FROM h JOIN l USING (d);`,
    expectedCheck: 'true_ship',
  },
  simulate: simulateFactGranularity,
};
