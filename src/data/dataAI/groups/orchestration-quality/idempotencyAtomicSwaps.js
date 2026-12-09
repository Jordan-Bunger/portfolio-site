/**
 * Wave 1 · Group 5 · Topic 2: Idempotency & Atomic Swaps
 * (`orchestration-quality/idempotency-atomic-swaps`)
 * Pure-JS deterministic simulator comparing Blind APPEND, TRUNCATE+INSERT,
 * and Write-Audit-Publish (WAP) Atomic Partition Swaps across reruns & bad batches.
 */

const WRITE_PATTERNS = [
  'Blind APPEND (Duplicates!)',
  'TRUNCATE + INSERT (Downtime!)',
  'Write-Audit-Publish (Atomic Swap)',
];

export function simulateIdempotencyWap(rawParams = {}, tier = 'basic') {
  const writePattern = Math.max(0, Math.min(2, Math.round(Number(rawParams.writePattern ?? 2))));
  const rerunCount = Math.max(1, Math.min(4, Math.round(Number(rawParams.rerunCount ?? 3))));
  const auditGate = Math.max(0, Math.min(1, Math.round(Number(rawParams.auditGate ?? 1))));
  const badBatch = Math.max(0, Math.min(1, Math.round(Number(rawParams.badBatch ?? 0))));

  // Blind APPEND multiplies partition rows on every rerun!
  const rowMultiplierX = writePattern === 0 ? rerunCount : 1;
  // TRUNCATE + INSERT exposes an empty-table window to live BI readers during reload!
  const emptyWindowSec = writePattern === 1 ? 45 : 0;
  // Without WAP staging + auditGate, a bad batch reaches Production!
  const corruptPublished = badBatch === 1 && !(writePattern === 2 && auditGate === 1);
  const blockedInStage = badBatch === 1 && writePattern === 2 && auditGate === 1;

  const replaySafe = rowMultiplierX === 1 && emptyWindowSec === 0 && !corruptPublished;

  const steps = [
    {
      index: 0,
      id: 'stage-write',
      label:
        writePattern === 2
          ? `Write Isolated WAP Staging Branch (Run #${rerunCount})`
          : writePattern === 1
            ? 'TRUNCATE Live Production Table (EMPTY!)'
            : `Blind INSERT INTO Prod (Run #${rerunCount} — Dupes!)`,
      codeLine: 1,
      archNodeId: 'stage',
      soundEvent: writePattern === 2 ? 'scan' : 'spill',
      activeChannels: writePattern === 2 ? [0] : [0, 4],
      intensity: writePattern === 2 ? 0.65 : 0.9,
      durationMult: 0.95,
      visualPhase: 'write',
      detail:
        writePattern === 2
          ? 'Wrote full partition onto an isolated Iceberg/staging branch invisible to live BI readers.'
          : writePattern === 1
            ? `DOWNTIME WINDOW: Live BI dashboards read 0 rows for ${emptyWindowSec}s while reloading!`
            : `IDEMPOTENCY BUG: Re-running ${rerunCount} times multiplied partition totals by ${rowMultiplierX}×!`,
    },
    {
      index: 1,
      id: 'audit-stage',
      label: auditGate
        ? blockedInStage
          ? 'AUDIT FAILED! Bad Batch Halted Before Publish'
          : 'Pre-Publish Audit: Row Count & Null Checks Pass'
        : 'Audit Skipped (Unverified Data Flows Live!)',
      codeLine: 2,
      archNodeId: 'audit',
      soundEvent: corruptPublished ? 'spill' : 'transform',
      activeChannels: corruptPublished ? [0, 1, 4] : [0, 1],
      intensity: corruptPublished ? 0.94 : 0.78,
      durationMult: 1.0,
      visualPhase: 'audit',
      detail: blockedInStage
        ? 'WAP Audit caught corrupt null/duplicate rows inside staging and aborted publish — Prod untouched!'
        : corruptPublished
          ? 'CONTAMINATION: Corrupt batch bypassed staging/audit and poisoned Production dashboards!'
          : 'Validated row counts, uniqueness, and primary-key constraints before swap.',
    },
    {
      index: 2,
      id: 'atomic-swap',
      label:
        writePattern === 2
          ? blockedInStage
            ? 'Swap Aborted — Production Stays Clean'
            : 'Atomic Fast-Forward / Partition Swap (0s Downtime)'
          : 'Non-Atomic Table Mutation',
      codeLine: 3,
      archNodeId: 'swap',
      soundEvent: writePattern === 2 ? 'index' : 'spill',
      activeChannels: [1, 2],
      intensity: 0.82,
      durationMult: 1.0,
      visualPhase: 'swap',
      detail:
        writePattern === 2
          ? 'Single metadata pointer flip atomically replaces the target date partition with 0s empty window.'
          : 'Live readers experience partial writes, empty tables, or duplicated rows.',
    },
    {
      index: 3,
      id: 'verify-replay',
      label: `Idempotency Check: ${rowMultiplierX}× Rows Across ${rerunCount} Runs`,
      codeLine: 4,
      archNodeId: 'prod',
      soundEvent: replaySafe ? 'join' : 'spill',
      activeChannels: replaySafe ? [2, 3] : [2, 4],
      intensity: 0.82,
      durationMult: 1.0,
      visualPhase: 'verify',
      detail: replaySafe
        ? `f(f(x)) = f(x) holds! Re-running ${rerunCount} times yields exact 1.0× deterministic output.`
        : `NON-IDEMPOTENT / UNSAFE: Rows=${rowMultiplierX}× · Empty=${emptyWindowSec}s · Corrupt=${corruptPublished}.`,
    },
    {
      index: 4,
      id: 'emit-wap',
      label: `Status: ${replaySafe ? 'REPLAY SAFE (WAP)' : 'UNSAFE PUBLISH'}`,
      codeLine: 5,
      archNodeId: 'prod',
      soundEvent: replaySafe ? 'emit' : 'spill',
      activeChannels: [2, 3, 4],
      intensity: 0.84,
      durationMult: 1.0,
      visualPhase: 'emit',
      detail: `Pattern: ${WRITE_PATTERNS[writePattern]} · Downtime ${emptyWindowSec}s · Prod Clean: ${!corruptPublished}.`,
    },
  ];

  return {
    writePattern,
    patternName: WRITE_PATTERNS[writePattern],
    rerunCount,
    auditGate,
    badBatch,
    rowMultiplierX,
    emptyWindowSec,
    corruptPublished,
    blockedInStage,
    replaySafe,
    audioChannels: ['Stage Write', 'Audit Gate', 'Atomic Swap', 'Replay Check', 'Prod Serve'],
    metrics: [
      { id: 'mult', label: 'Row Mult', value: `${rowMultiplierX}x` },
      { id: 'empty', label: 'Empty Win', value: `${emptyWindowSec}s` },
      { id: 'corrupt', label: 'Prod Clean', value: corruptPublished ? 'POISONED!' : 'CLEAN' },
      { id: 'runs', label: 'Reruns', value: String(rerunCount) },
      { id: 'status', label: 'Guarantee', value: replaySafe ? 'WAP SAFE' : 'UNSAFE' },
    ],
    steps,
  };
}

export const IDEMPOTENCY_WAP_TOPIC = {
  id: 'idempotency-atomic-swaps',
  groupId: 'orchestration-quality',
  wave: 1,
  accent: '#34d399',
  codeLang: 'sql',
  fallbackTitle: 'Idempotency & Atomic Swaps',
  fallbackSummary:
    'Compare Blind APPEND duplication, TRUNCATE+INSERT empty-table downtime, and zero-downtime Write-Audit-Publish (WAP) Atomic Partition Swaps in 3D.',
  params: [
    {
      id: 'writePattern',
      label: 'Publish Pattern',
      kind: 'enum',
      options: [
        { value: 0, label: 'Blind APPEND (Dupes!)' },
        { value: 1, label: 'TRUNCATE + INSERT (Empty!)' },
        { value: 2, label: 'Write-Audit-Publish (Atomic)' },
      ],
      default: 2,
      tierDefaults: { basic: 2, intermediate: 0, advanced: 1 },
    },
    {
      id: 'auditGate',
      label: 'Pre-Publish Audit',
      kind: 'enum',
      options: [
        { value: 0, label: 'Skip Audit (Risky)' },
        { value: 1, label: 'Enforce Quality Gate' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 1, advanced: 0 },
    },
    {
      id: 'rerunCount',
      label: 'Pipeline Reruns',
      kind: 'range',
      min: 1,
      max: 4,
      step: 1,
      default: 3,
      tierDefaults: { basic: 3, intermediate: 3, advanced: 4 },
    },
    {
      id: 'badBatch',
      label: 'Inject Bad Batch',
      kind: 'enum',
      options: [
        { value: 0, label: 'Valid Data' },
        { value: 1, label: 'Corrupt Null Batch' },
      ],
      default: 0,
      tierDefaults: { basic: 0, intermediate: 0, advanced: 1 },
    },
  ],
  architecture: {
    title: 'Write-Audit-Publish (WAP) Branching & Atomic Swap Pipeline',
    nodes: [
      { id: 'stage', label: 'Isolated WAP Branch', role: 'Write target partition invisibly', pos: [-2.6, 0.55, 0], accent: '#38bdf8' },
      { id: 'audit', label: 'Pre-Publish Audit Gate', role: 'Verify nulls, PK uniqueness & row bounds', pos: [-1.1, 0.1, 0.45], accent: '#fbbf24' },
      { id: 'swap', label: 'Atomic Catalog Swap', role: 'Instant metadata fast-forward (0s gap)', pos: [0.6, -0.2, 0], accent: '#34d399' },
      { id: 'prod', label: 'Production Table', role: '1.0x idempotent, zero-downtime serving', pos: [2.5, 0.55, 0], accent: '#10b981' },
    ],
    edges: [
      ['stage', 'audit'],
      ['audit', 'swap'],
      ['swap', 'prod'],
    ],
  },
  tiers: {
    basic: {
      summary:
        'An idempotent pipeline satisfies f(f(x)) = f(x): re-running Tuesday’s job 3 times produces the exact same rows as running it once—never 3× duplicated revenue.',
      codeLines: [
        '-- Atomic Partition Overwrite (DuckDB / BigQuery / Spark / Iceberg)',
        'INSERT OVERWRITE TABLE gold_daily_sales',
        'PARTITION (dt = \'2026-04-01\')',
        'SELECT region, SUM(net_revenue) AS rev',
        'FROM silver_orders WHERE order_date = \'2026-04-01\'',
        'GROUP BY region;  -- Re-running 3x yields exact 1.0x rows!',
      ],
      challenge: {
        type: 'predict',
        prompt:
          'Why is running TRUNCATE TABLE gold_sales; INSERT INTO gold_sales SELECT ... risky for executive BI dashboards compared to an Atomic Partition Swap?',
        choices: [
          { id: 'empty', label: 'Any dashboard query arriving between TRUNCATE and INSERT sees 0 rows (or partial rows) and reports $0 revenue' },
          { id: 'dupes', label: 'TRUNCATE doubles every row in the table' },
          { id: 'slow', label: 'SQL cannot run INSERT after TRUNCATE' },
        ],
        correctChoiceId: 'empty',
        successFeedback: 'Spot on! Always build into a staging table/branch and atomically swap metadata pointers so readers never observe an empty or half-written table.',
        hintFeedback: 'Switch Publish Pattern to TRUNCATE + INSERT and watch Empty Win jump to 45s!',
      },
    },
    intermediate: {
      summary:
        'Blind APPEND pipelines silently inflate revenue 2× or 3× every time an on-call engineer hits "Clear & Retry" in Airflow. Switch to Atomic Partition Swaps so retries are always safe.',
      codeLines: [
        '-- Iceberg Write-Audit-Publish (WAP) using isolated branch',
        'ALTER TABLE lake.gold_sales CREATE BRANCH audit_20260401;',
        'INSERT OVERWRITE lake.gold_sales.branch_audit_20260401',
        'SELECT * FROM stg_sales WHERE dt = \'2026-04-01\';',
        '-- After audit checks pass, atomically fast-forward main:',
        'CALL lake.system.fast_forward(\'gold_sales\', \'main\', \'audit_20260401\');',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Fix Duplicate Retries: 3 reruns under Blind APPEND inflated revenue to 3×! Achieve Row Mult = 1x, Empty Win = 0s, and Guarantee = WAP SAFE across >= 3 Reruns.',
        check: (params, sim) =>
          sim.rerunCount >= 3 && sim.rowMultiplierX === 1 && sim.emptyWindowSec === 0 && sim.replaySafe,
        successFeedback: 'Idempotent perfection! Write-Audit-Publish guarantees exact 1× rows and 0s downtime across any number of reruns.',
        hintFeedback: 'Switch Publish Pattern to Write-Audit-Publish (Atomic) while keeping Pipeline Reruns >= 3.',
      },
    },
    advanced: {
      summary:
        'Write-Audit-Publish (WAP) combines idempotency with a pre-publish quality firewall: corrupt data is caught inside the invisible staging branch so bad numbers NEVER touch Production!',
      codeLines: [
        '-- WAP Audit Gate: assert zero nulls & expected row volume before swap',
        'SELECT CASE WHEN COUNT(*) = 0 OR SUM(CASE WHEN rev IS NULL THEN 1 ELSE 0 END) > 0',
        '            THEN ERROR(\'WAP_AUDIT_FAILED\') ELSE \'PASS\' END',
        'FROM lake.gold_sales.branch_audit_20260401;',
        '-- Only call fast_forward(\'main\') if audit returns PASS!',
        '-- Corrupt batch stays quarantined in branch; Prod remains 100% clean',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Staff WAP Defense: A Corrupt Null Batch arrived during 4 Reruns! Eliminate empty-table downtime (0s), keep Row Mult = 1x, and block the corrupt batch so Prod Clean = CLEAN (WAP SAFE).',
        check: (params, sim) =>
          sim.badBatch === 1 &&
          sim.rerunCount >= 4 &&
          sim.rowMultiplierX === 1 &&
          sim.emptyWindowSec === 0 &&
          !sim.corruptPublished &&
          sim.blockedInStage &&
          sim.replaySafe,
        successFeedback: 'Production shielded! WAP Staging + Pre-Publish Audit blocked the corrupt null batch before swap with 0s downtime.',
        hintFeedback: 'Keep Corrupt Null Batch & 4 Reruns, switch to Write-Audit-Publish (Atomic), and enable Enforce Quality Gate.',
      },
    },
  },
  sandbox: {
    runtime: 'duckdb',
    seedData: `CREATE TABLE stage_p(dt VARCHAR, rev DOUBLE);
INSERT INTO stage_p VALUES ('2026-04-01', 420.0), ('2026-04-01', 180.0);`,
    runnableCode: `SELECT dt, COUNT(*) AS rows, SUM(rev) AS total_rev,
  CASE WHEN SUM(CASE WHEN rev IS NULL THEN 1 ELSE 0 END) = 0 THEN 'SWAP_OK' ELSE 'BLOCK' END AS wap_gate
FROM stage_p GROUP BY dt;`,
    expectedCheck: 'wap_gate',
  },
  simulate: simulateIdempotencyWap,
};
