/**
 * Wave 1 · Group 2 · Topic 5: Iceberg & Delta Table Snapshots
 * (`data-modeling-warehousing/iceberg-delta-snapshots`)
 * Pure-JS deterministic simulator for immutable metadata trees, snapshot time travel,
 * Copy-on-Write vs Merge-on-Read delete vectors, and optimistic concurrency control.
 */

const WRITE_MODES = ['Copy-on-Write (CoW)', 'Merge-on-Read (MoR)'];

export function simulateIcebergDelta(rawParams = {}, tier = 'basic') {
  const writeMode = Math.max(0, Math.min(1, Math.round(Number(rawParams.writeMode ?? 0))));
  const updatePct = Math.max(1, Math.min(40, Math.round(Number(rawParams.updatePct ?? 8))));
  const concurrentWriters = Math.max(1, Math.min(5, Math.round(Number(rawParams.concurrentWriters ?? 2))));
  const timeTravelSnap = Math.max(1, Math.min(4, Math.round(Number(rawParams.timeTravelSnap ?? 4))));
  const compactionLag = Math.max(0, Math.min(5, Math.round(Number(rawParams.compactionLag ?? 1))));

  const baseDataFiles = 8;
  const touchedFiles = Math.max(1, Math.ceil((baseDataFiles * updatePct) / 35));

  // CoW rewrites entire Parquet files even for 2% row edits; MoR writes tiny delete vectors
  const writeAmpX = Number(
    (writeMode === 0 ? Math.max(1.8, (100 / Math.max(2, updatePct)) * 0.42) : 1.05 + updatePct * 0.015).toFixed(2)
  );
  const deleteVectors = writeMode === 1 ? Math.max(1, compactionLag + 1) : 0;
  const readOverheadPct =
    writeMode === 0 ? 0 : Math.round(deleteVectors * (5.5 + updatePct * 0.25));

  // Optimistic Concurrency Control (OCC): concurrent writers colliding on file rewrites retry more under CoW
  const occRetries =
    concurrentWriters <= 1
      ? 0
      : writeMode === 0
        ? Math.round((concurrentWriters - 1) * (1 + touchedFiles * 0.35))
        : Math.max(0, concurrentWriters - 2);

  const snapshots = [1, 2, 3, 4].map((s) => ({
    id: `S${s}`,
    snapNum: s,
    rows: 1000 + (s - 1) * 250,
    filesActive: baseDataFiles + (s - 1),
    deleteFiles: writeMode === 1 && s >= 2 ? Math.min(deleteVectors, s - 1) : 0,
    isSelected: s === timeTravelSnap,
  }));
  const activeSnap = snapshots[timeTravelSnap - 1];

  const steps = [
    {
      index: 0,
      id: 'read-catalog',
      label: `Catalog Pointer → Snapshot ${activeSnap.id}`,
      codeLine: 1,
      archNodeId: 'catalog',
      soundEvent: 'scan',
      activeChannels: [0],
      intensity: 0.65,
      durationMult: 0.9,
      visualPhase: 'catalog',
      detail: `Atomic catalog swap resolves table root pointer to immutable metadata v${timeTravelSnap}.json.`,
    },
    {
      index: 1,
      id: 'walk-manifests',
      label: 'Walk Manifest List & Partition Manifests',
      codeLine: 2,
      archNodeId: 'manifests',
      soundEvent: 'index',
      activeChannels: [0, 1],
      intensity: 0.74,
      durationMult: 0.95,
      visualPhase: 'manifests',
      detail: `Pruned partition bounds via manifest statistics; resolved ${activeSnap.filesActive} immutable Parquet file(s).`,
    },
    {
      index: 2,
      id: 'apply-writes',
      label: writeMode === 0 ? `CoW: Rewrite ${touchedFiles} Full Data Files` : `MoR: Write ${deleteVectors} Delete Vector(s)`,
      codeLine: 3,
      archNodeId: 'storage',
      soundEvent: writeAmpX > 5 ? 'spill' : 'transform',
      activeChannels: writeAmpX > 5 ? [1, 2, 4] : [1, 2],
      intensity: writeAmpX > 5 ? 0.9 : 0.78,
      durationMult: 1.05,
      visualPhase: 'write',
      detail:
        writeMode === 0
          ? `Copy-on-Write rewrote ${touchedFiles} full Parquet block(s) for a ${updatePct}% update (${writeAmpX}x write amp).`
          : `Merge-on-Read appended compact positional delete vectors (${writeAmpX}x write amp; +${readOverheadPct}% read merge).`,
    },
    {
      index: 3,
      id: 'occ-commit',
      label: occRetries > 0 ? `OCC Commit (${occRetries} Conflict Retries)` : 'Atomic CAS Snapshot Commit',
      codeLine: 4,
      archNodeId: 'occ',
      soundEvent: occRetries > 2 ? 'spill' : 'join',
      activeChannels: occRetries > 2 ? [1, 2, 4] : [1, 2, 3],
      intensity: occRetries > 2 ? 0.88 : 0.8,
      durationMult: 1.0,
      visualPhase: 'commit',
      detail:
        occRetries > 0
          ? `${concurrentWriters} concurrent writers triggered ${occRetries} optimistic-concurrency retry(s).`
          : 'Single atomic Compare-And-Swap published new snapshot with Snapshot Isolation.',
    },
    {
      index: 4,
      id: 'time-travel',
      label: `Time Travel Read @ ${activeSnap.id} (${activeSnap.rows} Rows)`,
      codeLine: 5,
      archNodeId: 'reader',
      soundEvent: 'emit',
      activeChannels: [2, 3, 4],
      intensity: 0.84,
      durationMult: 1.0,
      visualPhase: 'travel',
      detail: `Queried exact historical snapshot ${activeSnap.id} (${activeSnap.rows} rows) without locking live writers.`,
    },
  ];

  return {
    writeMode,
    writeModeName: WRITE_MODES[writeMode],
    updatePct,
    concurrentWriters,
    timeTravelSnap,
    compactionLag,
    baseDataFiles,
    touchedFiles,
    deleteVectors,
    writeAmpX,
    readOverheadPct,
    occRetries,
    snapshots,
    activeSnap,
    audioChannels: ['Catalog CAS', 'Manifest Tree', 'Data/Delete Files', 'OCC Commit', 'Time Travel'],
    metrics: [
      { id: 'mode', label: 'Write Mode', value: writeMode === 0 ? 'CoW' : 'MoR' },
      { id: 'wamp', label: 'Write Amp', value: `${writeAmpX}x` },
      { id: 'rovh', label: 'Read Merge', value: `+${readOverheadPct}%` },
      { id: 'occ', label: 'OCC Retries', value: String(occRetries) },
      { id: 'snap', label: 'Snapshot', value: `${activeSnap.id} (${activeSnap.rows}r)` },
    ],
    steps,
  };
}

export const ICEBERG_DELTA_TOPIC = {
  id: 'iceberg-delta-snapshots',
  groupId: 'data-modeling-warehousing',
  wave: 1,
  accent: '#38bdf8',
  codeLang: 'sql',
  fallbackTitle: 'Iceberg & Delta Table Snapshots',
  fallbackSummary:
    'Inspect Apache Iceberg & Delta Lake immutable snapshot trees in 3D, compare Copy-on-Write vs Merge-on-Read delete vectors, test OCC contention, and scrub Snapshot Time Travel.',
  params: [
    {
      id: 'writeMode',
      label: 'Row-Level Strategy',
      kind: 'enum',
      options: [
        { value: 0, label: 'Copy-on-Write (CoW)' },
        { value: 1, label: 'Merge-on-Read (MoR)' },
      ],
      default: 0,
      tierDefaults: { basic: 0, intermediate: 0, advanced: 1 },
    },
    {
      id: 'updatePct',
      label: 'Rows Updated %',
      kind: 'range',
      min: 1,
      max: 40,
      step: 1,
      default: 8,
      tierDefaults: { basic: 8, intermediate: 4, advanced: 5 },
    },
    {
      id: 'concurrentWriters',
      label: 'Concurrent Writers',
      kind: 'range',
      min: 1,
      max: 5,
      step: 1,
      default: 2,
      tierDefaults: { basic: 2, intermediate: 4, advanced: 4 },
    },
    {
      id: 'compactionLag',
      label: 'Uncompacted Deltas',
      kind: 'range',
      min: 0,
      max: 5,
      step: 1,
      default: 1,
      tierDefaults: { basic: 1, intermediate: 1, advanced: 5 },
    },
    {
      id: 'timeTravelSnap',
      label: 'Time-Travel Snap',
      kind: 'range',
      min: 1,
      max: 4,
      step: 1,
      default: 4,
      tierDefaults: { basic: 4, intermediate: 4, advanced: 2 },
    },
  ],
  architecture: {
    title: 'Open Table Format Immutable Snapshot & ACID Commit Tree',
    nodes: [
      { id: 'catalog', label: 'Catalog Root Pointer', role: 'Atomic CAS to latest metadata.json', pos: [-2.6, 0.7, 0], accent: '#38bdf8' },
      { id: 'manifests', label: 'Manifest Tree', role: 'Partition bounds + file-level stats', pos: [-1.25, 0.25, 0.4], accent: '#a78bfa' },
      { id: 'storage', label: 'Parquet + Delete Vecs', role: 'Immutable data blocks & MoR deletes', pos: [0, -0.35, 0], accent: '#34d399' },
      { id: 'occ', label: 'OCC Conflict Validator', role: 'Check overlapping file commits', pos: [1.35, 0.2, -0.4], accent: '#fb7185' },
      { id: 'reader', label: 'Time-Travel Reader', role: 'Lock-free Snapshot Isolation scans', pos: [2.6, 0.65, 0], accent: '#fbbf24' },
    ],
    edges: [
      ['catalog', 'manifests'],
      ['manifests', 'storage'],
      ['storage', 'occ'],
      ['occ', 'catalog'],
      ['manifests', 'reader'],
    ],
  },
  tiers: {
    basic: {
      summary:
        'Iceberg and Delta bring ACID transactions and time travel to immutable object storage by writing new Parquet files first and atomically flipping a single catalog metadata pointer.',
      codeLines: [
        '-- Query an immutable historical Iceberg snapshot for audit/rollback',
        'SELECT snapshot_id, committed_at, summary',
        'FROM lakehouse.orders.snapshots;',
        'SELECT COUNT(*), SUM(amount_usd)',
        'FROM lakehouse.orders VERSION AS OF 2;',
        '-- Readers see consistent S2 even while S4 writers commit live',
      ],
      challenge: {
        type: 'predict',
        prompt:
          'How do Iceberg and Delta allow zero-lock readers to query Snapshot S2 while concurrent writers commit Snapshot S4 on S3/GCS?',
        choices: [
          { id: 'immutable', label: 'Parquet data files and manifest trees are immutable; each snapshot points to its exact file set until expire_snapshots() runs' },
          { id: 'lock', label: 'Object storage pauses all writers with POSIX row locks during reads' },
          { id: 'copy', label: 'The table duplicates 100% of every file into a new bucket on each commit' },
        ],
        correctChoiceId: 'immutable',
        successFeedback: 'Spot on! Structural sharing of immutable Parquet files across snapshots gives lock-free Snapshot Isolation and instant time travel.',
        hintFeedback: 'Scrub the Time-Travel Snap slider from S4 back to S2 and watch the shared Parquet blocks below the manifest tree.',
      },
    },
    intermediate: {
      summary:
        'Copy-on-Write (CoW) gives zero read overhead but suffers high write amplification on frequent small CDC updates. Merge-on-Read (MoR) appends tiny delete vectors for blazing-fast upserts.',
      codeLines: [
        '-- Configure Merge-on-Read for high-frequency CDC upsert tables',
        'ALTER TABLE lakehouse.orders SET TBLPROPERTIES (',
        '  \'write.update.mode\' = \'merge-on-read\',',
        '  \'write.delete.mode\' = \'merge-on-read\',',
        '  \'write.merge.mode\'  = \'merge-on-read\'',
        ');',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Fix the Write Amplification Crisis: 4% CDC upserts with 4 Concurrent Writers caused 10.5x Write Amp and 5+ OCC Retries! Drop Write Amp below 2.0x and OCC Retries <= 2.',
        check: (params, sim) =>
          sim.updatePct <= 6 &&
          sim.concurrentWriters >= 4 &&
          sim.writeAmpX < 2.0 &&
          sim.occRetries <= 2,
        successFeedback: 'CDC pipeline tamed! Switching to Merge-on-Read eliminates full-file rewrites, dropping Write Amp from 10.5x to ~1.1x and slashing OCC conflicts.',
        hintFeedback: 'Switch Row-Level Strategy to Merge-on-Read (MoR) while keeping Rows Updated <= 6% and Concurrent Writers >= 4.',
      },
    },
    advanced: {
      summary:
        'Merge-on-Read trades write cost for read-time delete reconciliation. If background compaction lags, accumulated delete vectors slow BI queries—schedule regular rewrite_data_files() maintenance.',
      codeLines: [
        '-- Compact accumulated MoR positional delete vectors back into clean Parquet',
        'CALL lakehouse.system.rewrite_data_files(',
        '  table => \'orders\',',
        '  options => map(\'delete-file-threshold\', \'2\', \'min-input-files\', \'3\')',
        ');',
        '-- Keeps MoR write speed while capping read-merge penalty < 10%',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Staff Table Maintenance: Keep Merge-on-Read active with 4+ Concurrent Writers and Time-Travel Snap = S2, but compact Uncompacted Deltas so Read Merge drops <= +8% while Write Amp stays <= 1.5x.',
        check: (params, sim) =>
          sim.writeMode === 1 &&
          sim.concurrentWriters >= 4 &&
          sim.timeTravelSnap === 2 &&
          sim.readOverheadPct <= 8 &&
          sim.writeAmpX <= 1.5,
        successFeedback: 'Balanced lakehouse maintenance! Keeping uncompacted deltas at 0 preserves fast MoR writes while holding read-merge overhead at just +7%.',
        hintFeedback: 'Keep Merge-on-Read, Concurrent Writers >= 4, Time-Travel Snap = 2, and reduce Uncompacted Deltas to 0.',
      },
    },
  },
  sandbox: {
    runtime: 'duckdb',
    seedData: `CREATE TABLE snap_log(snap_id INT, mode VARCHAR, rows_live INT, del_files INT);
INSERT INTO snap_log VALUES (1,'MoR',1000,0),(2,'MoR',1250,1),(3,'MoR',1500,2),(4,'MoR',1750,3);`,
    runnableCode: `SELECT snap_id, rows_live, del_files,
  ROUND(del_files * 6.5, 1) AS est_read_overhead_pct
FROM snap_log ORDER BY snap_id;`,
    expectedCheck: 'est_read_overhead_pct',
  },
  simulate: simulateIcebergDelta,
};
