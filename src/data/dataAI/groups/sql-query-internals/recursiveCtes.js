/**
 * Wave 1 Topic 3: Recursive CTEs & Subquery Unnesting (`sql-query-internals/recursive-ctes-unnesting`)
 * Pure-JS deterministic simulator for anchor/recursive working-table BFS, cycle guards, & semi-join unnesting.
 */

const GRAPH_EDGES = [
  { from: 'N0', to: 'N1' },
  { from: 'N0', to: 'N2' },
  { from: 'N1', to: 'N3' },
  { from: 'N1', to: 'N4' },
  { from: 'N2', to: 'N4' }, // diamond DAG convergence!
  { from: 'N2', to: 'N5' },
  { from: 'N3', to: 'N6' },
  { from: 'N4', to: 'N6' },
  { from: 'N5', to: 'N7' },
];

export function simulateRecursiveCtes(rawParams = {}, tier = 'basic') {
  const maxDepth = Math.max(1, Math.min(6, Math.round(Number(rawParams.maxDepth ?? 3))));
  const unionMode = Math.max(0, Math.min(1, Math.round(Number(rawParams.unionMode ?? 1)))); // 0=UNION ALL, 1=UNION (dedup)
  const hasCycle = Math.round(Number(rawParams.hasCycle ?? 0)) > 0;
  const unnestSubquery = Math.round(Number(rawParams.unnestSubquery ?? 1)) > 0;

  const edges = hasCycle ? [...GRAPH_EDGES, { from: 'N6', to: 'N1', isCycle: true }] : [...GRAPH_EDGES];

  // Iterative working-table BFS expansion
  const levels = [['N0']];
  const visited = new Set(['N0']);
  let totalRowsProduced = 1;
  let cycleDetected = false;

  for (let d = 1; d <= maxDepth; d += 1) {
    const prev = levels[d - 1];
    if (!prev || prev.length === 0) break;
    const next = [];
    for (const u of prev) {
      for (const e of edges) {
        if (e.from !== u) continue;
        if (e.isCycle) cycleDetected = true;
        if (unionMode === 1) {
          if (!visited.has(e.to)) {
            visited.add(e.to);
            next.push(e.to);
          }
        } else {
          next.push(e.to);
        }
      }
    }
    if (next.length === 0) break;
    levels.push(next);
    totalRowsProduced += next.length;
  }

  const infiniteLoopRisk = hasCycle && unionMode === 0;
  const uniqueNodesReached = visited.size || new Set(levels.flat()).size;
  const outerSize = 12;
  const innerSize = 18;
  const subqueryOps = unnestSubquery ? outerSize + innerSize : outerSize * innerSize;

  const steps = [
    {
      index: 0,
      id: 'anchor-term',
      label: 'Execute Anchor Member (Depth 0)',
      codeLine: 1,
      archNodeId: 'anchor',
      soundEvent: 'scan',
      activeChannels: [0],
      intensity: 0.66,
      durationMult: 0.9,
      visualPhase: 'anchor',
      detail: 'Seeded Working Table W₀ = { N0 } as the base root of the recursion.',
    },
    {
      index: 1,
      id: 'expand-bfs',
      label: `Expand Recursive Working Table (${levels.length - 1} hops)`,
      codeLine: 3,
      archNodeId: 'working',
      soundEvent: 'index',
      activeChannels: [0, 1, 2],
      intensity: 0.78,
      durationMult: 1.0,
      visualPhase: 'expand',
      detail: `Traversed ${levels.length - 1} level(s), reaching ${uniqueNodesReached} distinct nodes.`,
    },
    {
      index: 2,
      id: 'union-dedup',
      label: unionMode === 1 ? 'UNION Deduplicate Visited Set' : 'UNION ALL (No Deduplication)',
      codeLine: 2,
      archNodeId: 'dedup',
      soundEvent: infiniteLoopRisk ? 'spill' : 'transform',
      activeChannels: infiniteLoopRisk ? [1, 2, 4] : [1, 2],
      intensity: infiniteLoopRisk ? 0.96 : 0.74,
      durationMult: infiniteLoopRisk ? 1.3 : 0.95,
      visualPhase: 'dedup',
      detail: infiniteLoopRisk
        ? `CYCLE ALERT: N6→N1 loops forever under UNION ALL without a depth/path guard (${totalRowsProduced} duplicate rows)!`
        : `Produced ${totalRowsProduced} rows across ${uniqueNodesReached} unique nodes cleanly.`,
    },
    {
      index: 3,
      id: 'unnest-plan',
      label: unnestSubquery ? 'Decorrelate Subquery → Hash Semi-Join' : 'Correlated Nested Subquery Scan',
      codeLine: 4,
      archNodeId: 'unnest',
      soundEvent: unnestSubquery ? 'join' : 'spill',
      activeChannels: unnestSubquery ? [2, 3] : [0, 2, 4],
      intensity: 0.85,
      durationMult: 1.0,
      visualPhase: 'unnest',
      detail: unnestSubquery
        ? `Optimizer unnested EXISTS into O(N+M) Hash Semi-Join (${subqueryOps} ops).`
        : `Correlated subquery re-executed inner scan per outer row (${subqueryOps} ops)!`,
    },
    {
      index: 4,
      id: 'fixpoint-stop',
      label: 'Reach Fixpoint & Emit Lineage Result',
      codeLine: 5,
      archNodeId: 'output',
      soundEvent: 'emit',
      activeChannels: [3, 4],
      intensity: 0.82,
      durationMult: 1.05,
      visualPhase: 'emit',
      detail: `Fixpoint terminated cleanly at depth ${levels.length - 1}; emitted ${totalRowsProduced} rows.`,
    },
  ];

  return {
    maxDepth,
    unionMode,
    unionLabel: unionMode === 1 ? 'UNION' : 'UNION ALL',
    hasCycle,
    unnestSubquery,
    edges,
    levels,
    uniqueNodesReached,
    totalRowsProduced,
    cycleDetected,
    infiniteLoopRisk,
    subqueryOps,
    audioChannels: ['Anchor W₀', 'BFS Expand', 'Cycle/Dedup', 'Semi-Join', 'Emit'],
    metrics: [
      { id: 'union', label: 'Combine', value: unionMode === 1 ? 'UNION' : 'UNION ALL' },
      { id: 'rows', label: 'Total Rows', value: String(totalRowsProduced) },
      { id: 'unique', label: 'Unique Nodes', value: String(uniqueNodesReached) },
      { id: 'subq', label: 'Subquery Ops', value: String(subqueryOps) },
      { id: 'cycle', label: 'Cycle Guard', value: infiniteLoopRisk ? 'LOOP RISK!' : 'SAFE' },
    ],
    steps,
  };
}

export const RECURSIVE_CTES_TOPIC = {
  id: 'recursive-ctes-unnesting',
  groupId: 'sql-query-internals',
  wave: 1,
  accent: '#22d3ee',
  codeLang: 'sql',
  fallbackTitle: 'Recursive CTEs & Unnesting',
  fallbackSummary:
    'Trace anchor-to-working-table BFS graph expansion in 3D, defend against cyclic UNION ALL infinite loops, and compare correlated subqueries vs decorrelated semi-joins.',
  params: [
    {
      id: 'maxDepth',
      label: 'Max Depth',
      kind: 'range',
      min: 1,
      max: 6,
      step: 1,
      default: 3,
      tierDefaults: { basic: 3, intermediate: 5, advanced: 6 },
    },
    {
      id: 'unionMode',
      label: 'Set Operator',
      kind: 'enum',
      options: [
        { value: 0, label: 'UNION ALL (Keep Dupes)' },
        { value: 1, label: 'UNION (Deduplicate)' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 0 },
    },
    {
      id: 'hasCycle',
      label: 'Inject Graph Cycle (N6→N1)',
      kind: 'enum',
      options: [
        { value: 0, label: 'Acyclic DAG' },
        { value: 1, label: 'Cyclic Graph' },
      ],
      default: 0,
      tierDefaults: { basic: 0, intermediate: 1, advanced: 1 },
    },
    {
      id: 'unnestSubquery',
      label: 'Subquery Unnesting',
      kind: 'enum',
      options: [
        { value: 0, label: 'Correlated O(N·M)' },
        { value: 1, label: 'Decorrelated Semi-Join' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 1, advanced: 0 },
    },
  ],
  architecture: {
    title: 'Recursive Fixpoint & Decorrelation Engine',
    nodes: [
      { id: 'anchor', label: 'Anchor Term Seed', role: 'Evaluate base relation W₀', pos: [-2.6, 0.65, 0], accent: '#38bdf8' },
      { id: 'working', label: 'Working Table Loop', role: 'Join W_k with edges → W_{k+1}', pos: [-1.15, -0.1, 0.55], accent: '#22d3ee' },
      { id: 'dedup', label: 'UNION / Cycle Guard', role: 'Visited-set hash & depth cap', pos: [0.15, 0.35, -0.4], accent: '#fb7185' },
      { id: 'unnest', label: 'Subquery Unnester', role: 'Rewrite EXISTS → Hash Semi-Join', pos: [1.45, -0.1, 0.35], accent: '#a78bfa' },
      { id: 'output', label: 'Fixpoint Output', role: 'Emit complete lineage closure', pos: [2.65, 0.65, 0], accent: '#34d399' },
    ],
    edges: [
      ['anchor', 'working'],
      ['working', 'dedup'],
      ['dedup', 'working'],
      ['dedup', 'unnest'],
      ['unnest', 'output'],
    ],
  },
  tiers: {
    basic: {
      summary:
        'A WITH RECURSIVE query seeds a Working Table from an anchor SELECT, then repeatedly joins it against an edge table until an iteration yields zero new rows.',
      codeLines: [
        '-- Traverse dependency graph from root node N0',
        'WITH RECURSIVE lineage(node, depth) AS (',
        '  SELECT \'N0\', 0                     -- Anchor member',
        '  UNION                              -- Deduplicate diamond paths',
        '  SELECT e.to_node, l.depth + 1 FROM lineage l JOIN edges e ON l.node = e.from_node',
        ') SELECT * FROM lineage WHERE depth <= 3;',
      ],
      challenge: {
        type: 'predict',
        prompt:
          'Why does a diamond DAG (N0→N1→N4 and N0→N2→N4) or a graph cycle explode row counts under UNION ALL?',
        choices: [
          { id: 'revisit', label: 'UNION ALL never deduplicates already-visited nodes, so every alternate path or cycle re-emits the same subtree' },
          { id: 'sort', label: 'UNION ALL forces a full table sort on every hop' },
          { id: 'null', label: 'UNION ALL drops the anchor row after depth 1' },
        ],
        correctChoiceId: 'revisit',
        successFeedback: 'Exactly! UNION (or PostgreSQL CYCLE / path-array checks) prevents duplicate path blowups and infinite cycles.',
        hintFeedback: 'Toggle Set Operator between UNION and UNION ALL with Cyclic Graph ON and watch Total Rows jump!',
      },
    },
    intermediate: {
      summary:
        'Production graph queries in SQL must defend against cyclic lineage data using UNION deduplication or explicit CYCLE / path-membership predicates plus a depth ceiling.',
      codeLines: [
        '-- Cycle-safe graph traversal with visited-set deduplication',
        'WITH RECURSIVE reach(node, depth) AS (',
        '  SELECT \'N0\', 0',
        '  UNION',
        '  SELECT e.to_node, r.depth + 1 FROM reach r JOIN edges e ON r.node = e.from_node WHERE r.depth < 6',
        ') SELECT node, MIN(depth) FROM reach GROUP BY node;',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Fix the Pipeline: A cycle (N6→N1) under UNION ALL triggered LOOP RISK! Keep Cyclic Graph ON at Max Depth >= 5, eliminate LOOP RISK, and reach all 8 unique nodes.',
        check: (params, sim) =>
          sim.hasCycle && sim.maxDepth >= 5 && !sim.infiniteLoopRisk && sim.uniqueNodesReached === 8,
        successFeedback: 'Cycle neutralized! Switching to UNION deduplication guarantees termination across cyclic graphs while reaching all 8 nodes.',
        hintFeedback: 'Keep Cyclic Graph ON and Max Depth >= 5, then switch Set Operator to UNION (Deduplicate).',
      },
    },
    advanced: {
      summary:
        'Modern optimizers (DuckDB, Postgres, Snowflake) decorrelate correlated EXISTS / scalar subqueries into Hash Semi-Joins, cutting O(N·M) nested loops down to O(N+M).',
      codeLines: [
        '-- Decorrelate correlated EXISTS into O(N+M) Hash Semi-Join',
        'WITH RECURSIVE reach AS (',
        '  SELECT \'N0\' AS id, 0 AS d UNION',
        '  SELECT e.to_id, r.d + 1 FROM reach r JOIN edges e ON r.id = e.from_id WHERE r.d < 6',
        ') SELECT r.id FROM reach r',
        'WHERE EXISTS (SELECT 1 FROM active_assets a WHERE a.id = r.id); -- Unnested!',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Senior Optimizer Challenge: With Cyclic Graph ON at Max Depth = 6, eliminate LOOP RISK AND bring Subquery Ops down to <= 35!',
        check: (params, sim) =>
          sim.hasCycle && sim.maxDepth === 6 && !sim.infiniteLoopRisk && sim.subqueryOps <= 35,
        successFeedback: 'Both hazards solved! UNION stopped the cycle and subquery decorrelation replaced 216 nested ops with a 30-op Hash Semi-Join.',
        hintFeedback: 'Switch Set Operator to UNION and switch Subquery Unnesting to Decorrelated Semi-Join.',
      },
    },
  },
  sandbox: {
    runtime: 'duckdb',
    seedData: `CREATE TABLE edges(f VARCHAR, t VARCHAR);
INSERT INTO edges VALUES ('N0','N1'),('N0','N2'),('N1','N3'),('N2','N3'),('N3','N1');`,
    runnableCode: `WITH RECURSIVE r(n) AS (
  SELECT 'N0' UNION SELECT e.t FROM r JOIN edges e ON r.n = e.f
) SELECT * FROM r ORDER BY n;`,
    expectedCheck: 'N3',
  },
  simulate: simulateRecursiveCtes,
};
