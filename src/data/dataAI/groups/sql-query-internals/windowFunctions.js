/**
 * Wave 1 Topic 2: Window Functions & Frames (`sql-query-internals/window-functions-frames`)
 * Pure-JS deterministic simulator for PARTITION BY, ORDER BY, ROWS vs RANGE sliding frames.
 */

const FRAME_MODES = ['ROWS', 'RANGE'];
const AGG_NAMES = ['SUM', 'AVG', 'RANK'];

const BASE_EVENTS = [
  { id: 'E1', part: 'US', ts: 1, amt: 10 },
  { id: 'E2', part: 'US', ts: 2, amt: 20 },
  { id: 'E3', part: 'US', ts: 2, amt: 15 }, // tied timestamp with E2!
  { id: 'E4', part: 'US', ts: 4, amt: 30 },
  { id: 'E5', part: 'US', ts: 5, amt: 25 },
  { id: 'E6', part: 'EU', ts: 1, amt: 12 },
  { id: 'E7', part: 'EU', ts: 3, amt: 18 },
  { id: 'E8', part: 'EU', ts: 3, amt: 22 }, // tied timestamp with E7!
  { id: 'E9', part: 'EU', ts: 5, amt: 40 },
  { id: 'E10', part: 'AP', ts: 1, amt: 14 },
  { id: 'E11', part: 'AP', ts: 2, amt: 26 },
  { id: 'E12', part: 'AP', ts: 4, amt: 35 },
];

export function simulateWindowFunctions(rawParams = {}, tier = 'basic') {
  const numPartitions = Math.max(2, Math.min(3, Math.round(Number(rawParams.numPartitions ?? 2))));
  const frameMode = Math.max(0, Math.min(1, Math.round(Number(rawParams.frameMode ?? 0))));
  const preceding = Math.max(0, Math.min(4, Math.round(Number(rawParams.preceding ?? 1))));
  const following = Math.max(0, Math.min(2, Math.round(Number(rawParams.following ?? 0))));
  const aggFn = Math.max(0, Math.min(2, Math.round(Number(rawParams.aggFn ?? 0))));

  const activeParts = ['US', 'EU', 'AP'].slice(0, numPartitions);
  const rows = BASE_EVENTS.filter((e) => activeParts.includes(e.part));

  const partitions = activeParts.map((partName) => {
    const pRows = rows.filter((r) => r.part === partName);
    const evaluated = pRows.map((row, idx) => {
      let frameIndices = [];
      if (frameMode === 0) {
        // Physical ROWS offset
        const lo = Math.max(0, idx - preceding);
        const hi = Math.min(pRows.length - 1, idx + following);
        for (let k = lo; k <= hi; k += 1) frameIndices.push(k);
      } else {
        // Logical RANGE value window (includes all tied peers!)
        const minTs = row.ts - preceding;
        const maxTs = row.ts + following;
        pRows.forEach((cand, k) => {
          if (cand.ts >= minTs && cand.ts <= maxTs) frameIndices.push(k);
        });
      }

      const frameSum = frameIndices.reduce((s, k) => s + pRows[k].amt, 0);
      const frameAvg = Number((frameSum / Math.max(1, frameIndices.length)).toFixed(1));
      const rank = pRows.filter((cand) => cand.ts < row.ts).length + 1;
      const val = aggFn === 0 ? frameSum : aggFn === 1 ? frameAvg : rank;
      const peerExpanded = frameMode === 1 && frameIndices.length > Math.min(pRows.length, preceding + following + 1);

      return {
        ...row,
        idx,
        frameIndices,
        frameSize: frameIndices.length,
        frameSum,
        frameAvg,
        rank,
        val,
        peerExpanded,
      };
    });
    return { name: partName, rows: evaluated };
  });

  const allEval = partitions.flatMap((p) => p.rows);
  const maxFrameSize = Math.max(...allEval.map((r) => r.frameSize), 1);
  const peerExpansions = allEval.filter((r) => r.peerExpanded).length;
  const sortOps = Math.round(allEval.length * Math.log2(Math.max(2, allEval.length / numPartitions)) * 1.6);
  const focusRow = partitions[0]?.rows[2] || allEval[0]; // E3 (tied ts=2 in US)

  const steps = [
    {
      index: 0,
      id: 'scan-input',
      label: 'Scan Input Relation',
      codeLine: 1,
      archNodeId: 'scan',
      soundEvent: 'scan',
      activeChannels: [0],
      intensity: 0.62,
      durationMult: 0.9,
      visualPhase: 'scan',
      detail: `Read ${allEval.length} rows without collapsing cardinality (unlike GROUP BY).`,
    },
    {
      index: 1,
      id: 'hash-partition',
      label: `Partition Into ${numPartitions} Lanes`,
      codeLine: 2,
      archNodeId: 'partition',
      soundEvent: 'index',
      activeChannels: [0, 1],
      intensity: 0.72,
      durationMult: 0.95,
      visualPhase: 'partition',
      detail: `Split rows into isolated PARTITION BY (${activeParts.join(', ')}) streams.`,
    },
    {
      index: 2,
      id: 'sort-order',
      label: 'Sort Each Partition by ORDER BY ts',
      codeLine: 3,
      archNodeId: 'sort',
      soundEvent: 'transform',
      activeChannels: [1, 2],
      intensity: 0.78,
      durationMult: 1.0,
      visualPhase: 'sort',
      detail: `Ordered per-partition streams (${sortOps} sort comparisons); detected tied peer timestamps.`,
    },
    {
      index: 3,
      id: 'slide-frame',
      label: `Slide ${FRAME_MODES[frameMode]} (${preceding} PRECEDING .. ${following} FOLLOWING)`,
      codeLine: 4,
      archNodeId: 'frame',
      soundEvent: peerExpansions > 0 ? 'spill' : 'join',
      activeChannels: peerExpansions > 0 ? [1, 2, 4] : [1, 2, 3],
      intensity: 0.88,
      durationMult: 1.1,
      visualPhase: 'frame',
      detail:
        frameMode === 1
          ? `RANGE expanded ${peerExpansions} frame(s) to include tied peer timestamps (E2/E3).`
          : `ROWS strictly bounded physical offsets around each row (max frame ${maxFrameSize}).`,
    },
    {
      index: 4,
      id: 'eval-agg',
      label: `Evaluate ${AGG_NAMES[aggFn]}() per Row`,
      codeLine: 5,
      archNodeId: 'frame',
      soundEvent: 'attention',
      activeChannels: [2, 3],
      intensity: 0.84,
      durationMult: 1.0,
      visualPhase: 'eval',
      detail: `Computed ${AGG_NAMES[aggFn]}() at tied row ${focusRow.id} → ${focusRow.val} (frame size ${focusRow.frameSize}).`,
    },
    {
      index: 5,
      id: 'emit-window',
      label: 'Emit Preserved Row Stream',
      codeLine: 5,
      archNodeId: 'output',
      soundEvent: 'emit',
      activeChannels: [3, 4],
      intensity: 0.82,
      durationMult: 1.05,
      visualPhase: 'emit',
      detail: `Output ${allEval.length} enriched rows with 1:1 input cardinality preserved.`,
    },
  ];

  return {
    numPartitions,
    frameMode,
    frameModeName: FRAME_MODES[frameMode],
    preceding,
    following,
    aggFn,
    aggName: AGG_NAMES[aggFn],
    partitions,
    rowCount: allEval.length,
    maxFrameSize,
    peerExpansions,
    sortOps,
    focusRow,
    audioChannels: ['Input Scan', 'Partition', 'Sort Lane', 'Frame Slide', 'Window Emit'],
    metrics: [
      { id: 'mode', label: 'Frame Mode', value: FRAME_MODES[frameMode] },
      { id: 'rows', label: 'Out Rows', value: String(allEval.length) },
      { id: 'maxFrame', label: 'Max Frame', value: String(maxFrameSize) },
      { id: 'peers', label: 'Peer Ties', value: String(peerExpansions) },
      { id: 'focus', label: `E3 ${AGG_NAMES[aggFn]}`, value: String(focusRow.val) },
    ],
    steps,
  };
}

export const WINDOW_FUNCTIONS_TOPIC = {
  id: 'window-functions-frames',
  groupId: 'sql-query-internals',
  wave: 1,
  accent: '#22d3ee',
  codeLang: 'sql',
  fallbackTitle: 'Window Functions & Frames',
  fallbackSummary:
    'Watch partitioned 3D row lanes slide through ROWS vs RANGE frames, see tied peer timestamps expand RANGE windows, and compute running totals without collapsing rows.',
  params: [
    {
      id: 'frameMode',
      label: 'Frame Units',
      kind: 'enum',
      options: [
        { value: 0, label: 'ROWS (Physical Offset)' },
        { value: 1, label: 'RANGE (Logical Peer Value)' },
      ],
      default: 0,
      tierDefaults: { basic: 0, intermediate: 1, advanced: 1 },
    },
    {
      id: 'aggFn',
      label: 'Window Function',
      kind: 'enum',
      options: [
        { value: 0, label: 'SUM()' },
        { value: 1, label: 'AVG()' },
        { value: 2, label: 'RANK()' },
      ],
      default: 0,
      tierDefaults: { basic: 0, intermediate: 0, advanced: 1 },
    },
    {
      id: 'preceding',
      label: 'PRECEDING Bound',
      kind: 'range',
      min: 0,
      max: 4,
      step: 1,
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 2 },
    },
    {
      id: 'following',
      label: 'FOLLOWING Bound',
      kind: 'range',
      min: 0,
      max: 2,
      step: 1,
      default: 0,
      tierDefaults: { basic: 0, intermediate: 0, advanced: 1 },
    },
    {
      id: 'numPartitions',
      label: 'Partitions',
      kind: 'range',
      min: 2,
      max: 3,
      step: 1,
      default: 2,
      tierDefaults: { basic: 2, intermediate: 2, advanced: 3 },
    },
  ],
  architecture: {
    title: 'Window Operator Execution Pipeline',
    nodes: [
      { id: 'scan', label: 'Relation Scan', role: 'Stream all rows (no GROUP BY collapse)', pos: [-2.6, 0.65, 0], accent: '#38bdf8' },
      { id: 'partition', label: 'Hash Partitioner', role: 'Isolate PARTITION BY lanes', pos: [-1.3, 0.1, 0.45], accent: '#a78bfa' },
      { id: 'sort', label: 'Per-Lane Sort Buffer', role: 'Order by key + detect peer ties', pos: [0, -0.2, 0], accent: '#22d3ee' },
      { id: 'frame', label: 'Sliding Frame Engine', role: 'Incremental ROWS / RANGE bounds', pos: [1.35, 0.15, -0.4], accent: '#34d399' },
      { id: 'output', label: 'Enriched Row Stream', role: '1:1 cardinality + window columns', pos: [2.6, 0.65, 0], accent: '#fbbf24' },
    ],
    edges: [
      ['scan', 'partition'],
      ['partition', 'sort'],
      ['sort', 'frame'],
      ['frame', 'output'],
    ],
  },
  tiers: {
    basic: {
      summary:
        'Window functions compute aggregates across related rows while preserving every individual input row—unlike GROUP BY which collapses each group into one row.',
      codeLines: [
        '-- Running total per region without collapsing rows',
        'SELECT event_id, region, ts, amount,',
        '  SUM(amount) OVER (',
        '    PARTITION BY region ORDER BY ts',
        '    ROWS BETWEEN 1 PRECEDING AND CURRENT ROW',
        '  ) AS rolling_sum FROM events;',
      ],
      challenge: {
        type: 'predict',
        prompt:
          'When two rows share the exact same ORDER BY timestamp (ts = 2), how does the default RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW behave vs ROWS?',
        choices: [
          { id: 'peers', label: 'RANGE includes all tied peers at ts = 2 together in the frame; ROWS strictly stops at the current physical row' },
          { id: 'drops', label: 'RANGE drops duplicate timestamp rows from the output' },
          { id: 'identical', label: 'ROWS and RANGE always produce identical sums' },
        ],
        correctChoiceId: 'peers',
        successFeedback: 'Spot on! Always specify ROWS explicitly when you want deterministic physical row counts instead of logical peer-group jumps.',
        hintFeedback: 'Switch Frame Units between ROWS and RANGE with PRECEDING=0 and watch Peer Ties and E3 SUM change!',
      },
    },
    intermediate: {
      summary:
        'Combining PARTITION BY, ORDER BY, and explicit frame clauses powers rolling 7-day metrics, sessionization, and Top-N-per-group queries in a single sort pass.',
      codeLines: [
        '-- Compare logical RANGE peer expansion vs physical ROWS',
        'SELECT event_id, region, ts, amount,',
        '  SUM(amount) OVER w AS frame_sum,',
        '  RANK() OVER (PARTITION BY region ORDER BY ts) AS rnk',
        'FROM events',
        'WINDOW w AS (PARTITION BY region ORDER BY ts ROWS BETWEEN 1 PRECEDING AND CURRENT ROW);',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Fix the Pipeline: RANGE mode is causing unexpected Peer Tie expansions! Switch to physical ROWS with a strictly 2-row rolling window (Max Frame = 2) and 0 Peer Ties.',
        check: (params, sim) => sim.frameMode === 0 && sim.maxFrameSize === 2 && sim.peerExpansions === 0,
        successFeedback: 'Clean deterministic window! Physical ROWS with 1 PRECEDING and 0 FOLLOWING caps every rolling frame at 2 rows with zero peer-tie surprises.',
        hintFeedback: 'Select ROWS (Physical Offset), set PRECEDING = 1, and set FOLLOWING = 0.',
      },
    },
    advanced: {
      summary:
        'SQL engines reuse a single sort buffer when multiple window functions share compatible PARTITION BY / ORDER BY prefixes, and maintain O(1) sliding sums for invertible aggregates.',
      codeLines: [
        '-- Centered 3-row moving average across all 3 partitions',
        'SELECT event_id, region, ts,',
        '  AVG(amount) OVER (',
        '    PARTITION BY region ORDER BY ts',
        '    ROWS BETWEEN 1 PRECEDING AND 1 FOLLOWING',
        '  ) AS centered_avg FROM events;',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Senior Analytics Challenge: Configure a centered physical ROWS AVG() window across all 3 partitions (Out Rows = 12) where Max Frame = 3 and Peer Ties = 0.',
        check: (params, sim) =>
          sim.frameMode === 0 &&
          sim.aggFn === 1 &&
          sim.numPartitions === 3 &&
          sim.maxFrameSize === 3 &&
          sim.peerExpansions === 0 &&
          sim.preceding === 1 &&
          sim.following === 1,
        successFeedback: 'Exact centered 3-row moving average across all 3 partitions with zero peer-tie distortion!',
        hintFeedback: 'Set Frame Units = ROWS, Window Function = AVG(), PRECEDING = 1, FOLLOWING = 1, and Partitions = 3.',
      },
    },
  },
  sandbox: {
    runtime: 'duckdb',
    seedData: `CREATE TABLE events(id VARCHAR, region VARCHAR, ts INT, amt INT);
INSERT INTO events VALUES ('E1','US',1,10),('E2','US',2,20),('E3','US',2,15),('E4','US',4,30);`,
    runnableCode: `SELECT id, ts, amt,
  SUM(amt) OVER (PARTITION BY region ORDER BY ts ROWS BETWEEN 1 PRECEDING AND CURRENT ROW) AS rows_sum,
  SUM(amt) OVER (PARTITION BY region ORDER BY ts RANGE BETWEEN 1 PRECEDING AND CURRENT ROW) AS range_sum
FROM events ORDER BY ts, id;`,
    expectedCheck: 'rows_sum',
  },
  simulate: simulateWindowFunctions,
};
