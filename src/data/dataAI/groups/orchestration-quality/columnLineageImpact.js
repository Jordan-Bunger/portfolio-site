/**
 * Wave 1 · Group 5 · Topic 5: Column-Level Lineage & Impact
 * (`orchestration-quality/column-lineage-impact`)
 * Pure-JS deterministic simulator for SQL AST column provenance graphs,
 * table-level false-alarm inflation vs exact column blast radius, and expand-contract safety.
 */

const TARGET_COLS = [
  { id: 'amount_usd', label: 'orders.amount_usd', trueDownstream: 5, tableDownstream: 7, mlCritical: true },
  { id: 'internal_note', label: 'orders.internal_note', trueDownstream: 1, tableDownstream: 7, mlCritical: false },
  { id: 'cust_tier', label: 'customers.tier', trueDownstream: 4, tableDownstream: 6, mlCritical: true },
];

export function simulateColumnLineage(rawParams = {}, tier = 'basic') {
  const targetColIdx = Math.max(0, Math.min(2, Math.round(Number(rawParams.targetColIdx ?? 0))));
  const astColumnLineage = Math.max(0, Math.min(1, Math.round(Number(rawParams.astColumnLineage ?? 1))));
  const expandContract = Math.max(0, Math.min(1, Math.round(Number(rawParams.expandContract ?? 1))));
  const hopDepth = Math.max(2, Math.min(4, Math.round(Number(rawParams.hopDepth ?? 4))));

  const col = TARGET_COLS[targetColIdx];
  const scale = hopDepth / 4;
  const trueImpacted = Math.max(1, Math.round(col.trueDownstream * scale));
  const flaggedModels = astColumnLineage === 1 ? trueImpacted : Math.max(trueImpacted, Math.round(col.tableDownstream * scale));
  const falseAlarms = Math.max(0, flaggedModels - trueImpacted);

  const brokenConsumers = expandContract === 1 ? 0 : trueImpacted;
  const precisionPct = Math.round((trueImpacted / Math.max(1, flaggedModels)) * 100);
  const migrationSafe = brokenConsumers === 0 && precisionPct === 100;

  const steps = [
    {
      index: 0,
      id: 'parse-sql-ast',
      label: astColumnLineage
        ? `Parse SQL AST → Column Edges (${col.label})`
        : 'Table-Level Lineage Only (Coarse Grain!)',
      codeLine: 1,
      archNodeId: 'ast-parser',
      soundEvent: astColumnLineage ? 'scan' : 'spill',
      activeChannels: [0],
      intensity: 0.68,
      durationMult: 0.9,
      visualPhase: 'parse',
      detail: astColumnLineage
        ? `SQLGlot AST resolved exact SELECT / JOIN / CTE column derivations from ${col.label}.`
        : 'Table-level lineage blindly flags every model touching the parent table regardless of column usage!',
    },
    {
      index: 1,
      id: 'traverse-graph',
      label: `Walk ${hopDepth}-Hop Provenance Graph`,
      codeLine: 2,
      archNodeId: 'lineage-graph',
      soundEvent: 'transform',
      activeChannels: [0, 1],
      intensity: 0.78,
      durationMult: 1.0,
      visualPhase: 'traverse',
      detail: `Traversed Raw → Staging → Gold → BI/ML across ${hopDepth} hops.`,
    },
    {
      index: 2,
      id: 'blast-radius',
      label: `Blast Radius: ${trueImpacted} True · ${falseAlarms} False Alarms`,
      codeLine: 3,
      archNodeId: 'blast-calc',
      soundEvent: falseAlarms > 0 ? 'spill' : 'index',
      activeChannels: falseAlarms > 0 ? [1, 2, 4] : [1, 2],
      intensity: falseAlarms > 0 ? 0.88 : 0.8,
      durationMult: 1.0,
      visualPhase: 'blast',
      detail:
        falseAlarms > 0
          ? `ALERT FATIGUE: Table-level lineage paged ${falseAlarms} unrelated team(s) (Precision ${precisionPct}%).`
          : `100% precision! Identified exact ${trueImpacted} downstream model(s) reading ${col.label}.`,
    },
    {
      index: 3,
      id: 'migration-plan',
      label: expandContract
        ? 'Expand-Contract Alias: 0 Broken Consumers!'
        : `Hard Rename Breaks ${brokenConsumers} Downstream Models!`,
      codeLine: 4,
      archNodeId: 'migrate',
      soundEvent: brokenConsumers > 0 ? 'spill' : 'join',
      activeChannels: brokenConsumers > 0 ? [1, 2, 4] : [2, 3],
      intensity: brokenConsumers > 0 ? 0.94 : 0.82,
      durationMult: 1.05,
      visualPhase: 'migrate',
      detail: expandContract
        ? 'Exposed both old & new column aliases during transition window so 0 dashboards/ML jobs break.'
        : `Hard column rename broke ${brokenConsumers} downstream SQL & ML consumers immediately!`,
    },
    {
      index: 4,
      id: 'emit-lineage',
      label: `Impact Precision ${precisionPct}% · Broken ${brokenConsumers}`,
      codeLine: 5,
      archNodeId: 'migrate',
      soundEvent: migrationSafe ? 'emit' : 'spill',
      activeChannels: [2, 3, 4],
      intensity: 0.84,
      durationMult: 1.0,
      visualPhase: 'emit',
      detail: `Precision ${precisionPct}% · False Alarms ${falseAlarms} · Safe Migration: ${migrationSafe ? 'YES' : 'NO'}.`,
    },
  ];

  return {
    targetColIdx,
    targetCol: col,
    astColumnLineage,
    expandContract,
    hopDepth,
    trueImpacted,
    flaggedModels,
    falseAlarms,
    brokenConsumers,
    precisionPct,
    migrationSafe,
    audioChannels: ['SQL AST', 'Graph Walk', 'Blast Calc', 'Alias Plan', 'Lineage OK'],
    metrics: [
      { id: 'true', label: 'True Impact', value: String(trueImpacted) },
      { id: 'false', label: 'False Alarms', value: String(falseAlarms) },
      { id: 'prec', label: 'Precision', value: `${precisionPct}%` },
      { id: 'broken', label: 'Broken Jobs', value: String(brokenConsumers) },
      { id: 'safe', label: 'Migration', value: migrationSafe ? 'SAFE' : 'RISKY' },
    ],
    steps,
  };
}

export const COLUMN_LINEAGE_TOPIC = {
  id: 'column-lineage-impact',
  groupId: 'orchestration-quality',
  wave: 1,
  accent: '#34d399',
  codeLang: 'sql',
  fallbackTitle: 'Column-Level Lineage & Impact',
  fallbackSummary:
    'Trace SQL AST column-level provenance across 4 3D warehouse layers, eliminate table-level false alarms, and execute zero-breakage Expand-Contract column migrations.',
  params: [
    {
      id: 'targetColIdx',
      label: 'Changed Column',
      kind: 'enum',
      options: [
        { value: 0, label: 'orders.amount_usd (Core KPI)' },
        { value: 1, label: 'orders.internal_note (Unused)' },
        { value: 2, label: 'customers.tier (ML Feature)' },
      ],
      default: 0,
      tierDefaults: { basic: 0, intermediate: 1, advanced: 0 },
    },
    {
      id: 'astColumnLineage',
      label: 'Lineage Resolution',
      kind: 'enum',
      options: [
        { value: 0, label: 'Table-Level Only (Noisy)' },
        { value: 1, label: 'Column-Level SQL AST' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 0 },
    },
    {
      id: 'expandContract',
      label: 'Migration Strategy',
      kind: 'enum',
      options: [
        { value: 0, label: 'Hard Rename (Breaks!)' },
        { value: 1, label: 'Expand-Contract Alias' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 1, advanced: 0 },
    },
    {
      id: 'hopDepth',
      label: 'Graph Hops',
      kind: 'range',
      min: 2,
      max: 4,
      step: 1,
      default: 4,
      tierDefaults: { basic: 4, intermediate: 4, advanced: 4 },
    },
  ],
  architecture: {
    title: 'SQL AST Column Provenance Graph & Blast-Radius Analyzer',
    nodes: [
      { id: 'ast-parser', label: 'SQL AST Parser', role: 'SQLGlot / OpenLineage column extraction', pos: [-2.6, 0.55, 0], accent: '#38bdf8' },
      { id: 'lineage-graph', label: 'Column DAG Store', role: 'Fine-grained col → col provenance edges', pos: [-1.1, 0.1, 0.45], accent: '#a78bfa' },
      { id: 'blast-calc', label: 'Blast-Radius Engine', role: 'Exact downstream BI & ML impact list', pos: [0.6, -0.2, 0], accent: '#fbbf24' },
      { id: 'migrate', label: 'Expand-Contract View', role: 'Dual-alias rollout with 0 broken jobs', pos: [2.5, 0.55, 0], accent: '#34d399' },
    ],
    edges: [
      ['ast-parser', 'lineage-graph'],
      ['lineage-graph', 'blast-calc'],
      ['blast-calc', 'migrate'],
    ],
  },
  tiers: {
    basic: {
      summary:
        'Table-level lineage only tells you "Table B reads Table A". Column-level AST lineage parses SQL expressions to trace exact column provenance from raw ingestion all the way to executive dashboards and ML features.',
      codeLines: [
        '-- SQL AST parses exact column derivations across CTEs and views',
        'CREATE OR REPLACE VIEW gold_revenue AS',
        'SELECT o.order_date,',
        '       SUM(o.amount_usd) AS gross_rev,  -- lineage: raw.amount_usd -> gross_rev',
        '       COUNT(*) AS order_cnt',
        'FROM silver_orders o GROUP BY 1;  -- internal_note NOT referenced!',
      ],
      challenge: {
        type: 'predict',
        prompt:
          'You plan to drop orders.internal_note, which is only read by 1 audit view out of 7 tables downstream of orders. Why does Column-Level AST Lineage dramatically outperform Table-Level Lineage here?',
        choices: [
          { id: 'precision', label: 'Column-level lineage pinpoints the exact 1 affected view instead of firing 6 false alarms across revenue dashboards and ML models' },
          { id: 'faster_sql', label: 'Column-level lineage speeds up ORDER BY queries' },
          { id: 'auto_fix', label: 'Column-level lineage automatically deletes unused columns' },
        ],
        correctChoiceId: 'precision',
        successFeedback: 'Spot on! High-precision blast-radius analysis eliminates alert fatigue and lets engineers deprecate unused columns confidently.',
        hintFeedback: 'Select orders.internal_note and toggle Table-Level vs Column-Level SQL AST to watch False Alarms drop from 6 to 0!',
      },
    },
    intermediate: {
      summary:
        'Noisy table-level impact bots cause teams to ignore lineage alerts altogether. Switching to SQLGlot/OpenLineage column-level AST parsing restores 100% impact precision.',
      codeLines: [
        '-- Query recursive column provenance graph (OpenLineage / dbt catalog)',
        'WITH RECURSIVE impact(col_fqn, depth) AS (',
        '  SELECT \'raw.orders.internal_note\', 0',
        '  UNION SELECT e.dst_col, i.depth + 1',
        '  FROM col_lineage_edges e JOIN impact i ON e.src_col = i.col_fqn',
        ') SELECT col_fqn, depth FROM impact ORDER BY depth;',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Eliminate Alert Fatigue: Dropping orders.internal_note triggered 6 False Alarms (14% Precision)! Switch to 100% Precision (0 False Alarms, Migration = SAFE).',
        check: (params, sim) =>
          sim.targetColIdx === 1 && sim.precisionPct === 100 && sim.falseAlarms === 0 && sim.migrationSafe,
        successFeedback: '100% surgical precision! Column-Level AST Lineage isolated the single affected model with 0 false alarms.',
        hintFeedback: 'Keep orders.internal_note selected and switch Lineage Resolution to Column-Level SQL AST.',
      },
    },
    advanced: {
      summary:
        'When refactoring a core column like orders.amount_usd (5 downstream BI & ML models), combine Column-Level AST Lineage with Expand-Contract aliasing so downstream teams migrate safely without breakage.',
      codeLines: [
        '-- Expand-Contract Migration: expose BOTH old & new column names safely!',
        'CREATE OR REPLACE VIEW silver_orders AS',
        'SELECT order_id,',
        '       net_amount_usd,',
        '       net_amount_usd AS amount_usd  -- deprecated alias until 0 readers!',
        'FROM silver_orders_v2;',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Staff Zero-Downtime Refactor: Renaming orders.amount_usd across 4 Hops currently triggers False Alarms AND breaks 5 models! Achieve 100% Precision, 0 Broken Jobs, and Migration = SAFE.',
        check: (params, sim) =>
          sim.targetColIdx === 0 &&
          sim.hopDepth === 4 &&
          sim.precisionPct === 100 &&
          sim.brokenConsumers === 0 &&
          sim.migrationSafe,
        successFeedback: 'Zero-breakage refactor! Column-Level AST Lineage + Expand-Contract aliasing achieves 100% precision and 0 broken downstream models.',
        hintFeedback: 'Keep orders.amount_usd & 4 Hops; select Column-Level SQL AST and Expand-Contract Alias.',
      },
    },
  },
  sandbox: {
    runtime: 'duckdb',
    seedData: `CREATE TABLE edges(src VARCHAR, dst VARCHAR);
INSERT INTO edges VALUES ('raw.amt','stg.amt'),('stg.amt','gold.rev'),('gold.rev','ml.ltv');`,
    runnableCode: `WITH RECURSIVE impact(col, hop) AS (
  SELECT 'raw.amt', 0
  UNION ALL SELECT e.dst, i.hop + 1 FROM edges e JOIN impact i ON e.src = i.col
) SELECT col, hop FROM impact ORDER BY hop;`,
    expectedCheck: 'ml.ltv',
  },
  simulate: simulateColumnLineage,
};
