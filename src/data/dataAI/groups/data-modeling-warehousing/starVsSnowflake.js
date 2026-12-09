/**
 * Wave 1 · Group 2 · Topic 1: Star vs. Snowflake Schemas
 * (`data-modeling-warehousing/star-vs-snowflake-schemas`)
 * Pure-JS deterministic simulator comparing dimensional denormalization,
 * surrogate keys, multi-hop snowflake normalization, and OLAP query ergonomics.
 */

const SCHEMA_MODES = ['Star Schema', 'Snowflake (3NF)', 'Hybrid Outrigger'];

export function simulateStarVsSnowflake(rawParams = {}, tier = 'basic') {
  const schemaType = Math.max(0, Math.min(2, Math.round(Number(rawParams.schemaType ?? 0))));
  const snowflakeDepth = Math.max(1, Math.min(3, Math.round(Number(rawParams.snowflakeDepth ?? 2))));
  const factMillions = Math.max(10, Math.min(200, Math.round(Number(rawParams.factMillions ?? 50))));
  const useSurrogateKeys = Math.max(0, Math.min(1, Math.round(Number(rawParams.useSurrogateKeys ?? 1))));
  const dimScale = Math.max(1, Math.min(5, Math.round(Number(rawParams.dimScale ?? 2))));

  const activeDepth = schemaType === 0 ? 1 : schemaType === 1 ? snowflakeDepth : Math.min(2, snowflakeDepth);
  const baseDims = 4; // dim_date, dim_customer, dim_product, dim_store
  const extraTables =
    schemaType === 0
      ? 0
      : schemaType === 1
        ? (activeDepth - 1) * 3 + 1
        : Math.max(1, activeDepth - 1);
  const joinHops = baseDims + extraTables;

  const keyPenalty = useSurrogateKeys ? 1.0 : 1.48; // composite natural strings inflate fact width & hash probes
  const factStorageMb = Number((factMillions * (useSurrogateKeys ? 48 : 74) * 0.08).toFixed(1));
  const dimStorageMb = Number(
    (dimScale * 42 * (schemaType === 0 ? 1.38 : schemaType === 1 ? 0.72 : 1.05)).toFixed(1)
  );
  const totalStorageMb = Number((factStorageMb + dimStorageMb).toFixed(1));
  const redundantPct = schemaType === 0 ? 28 : schemaType === 1 ? 4 : 14;

  // OLAP query latency rises sharply with snowflake join chains and wide natural keys
  const baseScanMs = factMillions * 0.65 * keyPenalty;
  const joinOverheadMs =
    schemaType === 0
      ? baseDims * 4.2 * keyPenalty
      : schemaType === 1
        ? (baseDims * 4.2 + extraTables * 16.5 * (1 + dimScale * 0.14)) * keyPenalty
        : (baseDims * 4.2 + extraTables * 9.5) * keyPenalty;
  const queryMs = Math.round(baseScanMs + joinOverheadMs);

  const biUsability = Math.max(
    35,
    Math.min(100, Math.round(100 - (joinHops - 4) * 9 - (useSurrogateKeys ? 0 : 12)))
  );

  const branches = [
    { id: 'dim_date', label: 'dim_date', subLevels: schemaType === 1 ? activeDepth : 1, color: '#38bdf8' },
    { id: 'dim_customer', label: 'dim_customer', subLevels: schemaType === 1 ? activeDepth : schemaType === 2 ? Math.min(2, activeDepth) : 1, color: '#a78bfa' },
    { id: 'dim_product', label: 'dim_product', subLevels: schemaType === 1 ? activeDepth : schemaType === 2 ? activeDepth : 1, color: '#34d399' },
    { id: 'dim_store', label: 'dim_store', subLevels: schemaType === 1 ? Math.max(1, activeDepth - 1) : 1, color: '#fbbf24' },
  ];

  const steps = [
    {
      index: 0,
      id: 'resolve-filters',
      label: 'Filter Dimension Attributes',
      codeLine: 1,
      archNodeId: 'dim-filter',
      soundEvent: 'scan',
      activeChannels: [0],
      intensity: 0.62,
      durationMult: 0.9,
      visualPhase: 'filter',
      detail: `Apply BI predicates (category, region, fiscal_qtr) across ${baseDims} primary dimensions.`,
    },
    {
      index: 1,
      id: 'traverse-chains',
      label: schemaType === 0 ? 'Single-Hop Star Lookup' : `Traverse ${activeDepth}-Hop Snowflake Chains`,
      codeLine: 2,
      archNodeId: 'dim-chains',
      soundEvent: extraTables > 2 ? 'spill' : 'index',
      activeChannels: extraTables > 2 ? [0, 1, 4] : [0, 1],
      intensity: extraTables > 2 ? 0.86 : 0.7,
      durationMult: 1.0,
      visualPhase: 'chains',
      detail:
        schemaType === 0
          ? 'All hierarchy attributes live denormalized inside each dimension—0 extra normalized joins.'
          : `Resolved ${extraTables} normalized sub-dimension join(s) (${joinHops} total joins).`,
    },
    {
      index: 2,
      id: 'build-bitmaps',
      label: useSurrogateKeys ? 'Build INT64 Surrogate Hash Keys' : 'Hash Wide Natural Composite Keys',
      codeLine: 3,
      archNodeId: 'key-bridge',
      soundEvent: useSurrogateKeys ? 'transform' : 'spill',
      activeChannels: [1, 2],
      intensity: useSurrogateKeys ? 0.74 : 0.88,
      durationMult: 0.95,
      visualPhase: 'keys',
      detail: useSurrogateKeys
        ? 'Compact 8-byte surrogate keys maximize L2 cache residency and enable star-join bloom filters.'
        : 'Wide composite string natural keys bloat fact rows (+54%) and slow hash probes.',
    },
    {
      index: 3,
      id: 'probe-fact',
      label: `Probe fact_sales (${factMillions}M Rows)`,
      codeLine: 4,
      archNodeId: 'fact-core',
      soundEvent: 'join',
      activeChannels: [1, 2, 3],
      intensity: 0.86,
      durationMult: 1.1,
      visualPhase: 'probe',
      detail: `Scanned ${factMillions}M fact rows (${factStorageMb} MB compressed) against dimension hash tables.`,
    },
    {
      index: 4,
      id: 'aggregate-olap',
      label: 'Group & Emit BI Roll-Up',
      codeLine: 5,
      archNodeId: 'bi-serve',
      soundEvent: 'emit',
      activeChannels: [2, 3, 4],
      intensity: 0.82,
      durationMult: 1.0,
      visualPhase: 'emit',
      detail: `Returned OLAP slice in ${queryMs} ms (BI Usability ${biUsability}/100, Storage ${totalStorageMb} MB).`,
    },
  ];

  return {
    schemaType,
    schemaName: SCHEMA_MODES[schemaType],
    snowflakeDepth: activeDepth,
    factMillions,
    useSurrogateKeys,
    dimScale,
    joinHops,
    extraTables,
    factStorageMb,
    dimStorageMb,
    totalStorageMb,
    redundantPct,
    queryMs,
    biUsability,
    branches,
    audioChannels: ['Dim Filter', 'Chain Hops', 'Key Hash', 'Fact Probe', 'BI Roll-Up'],
    metrics: [
      { id: 'schema', label: 'Topology', value: SCHEMA_MODES[schemaType] },
      { id: 'joins', label: 'Join Hops', value: String(joinHops) },
      { id: 'latency', label: 'Query ms', value: `${queryMs} ms` },
      { id: 'storage', label: 'Total MB', value: `${totalStorageMb} MB` },
      { id: 'usability', label: 'BI Score', value: `${biUsability}/100` },
    ],
    steps,
  };
}

export const STAR_VS_SNOWFLAKE_TOPIC = {
  id: 'star-vs-snowflake-schemas',
  groupId: 'data-modeling-warehousing',
  wave: 1,
  accent: '#38bdf8',
  codeLang: 'sql',
  fallbackTitle: 'Star vs. Snowflake Schemas',
  fallbackSummary:
    'Compare 1-hop radial Star schemas against multi-hop normalized Snowflake chains in 3D, and quantify how surrogate keys and denormalization transform OLAP latency.',
  params: [
    {
      id: 'schemaType',
      label: 'Schema Topology',
      kind: 'enum',
      options: [
        { value: 0, label: 'Star (Denormalized Dims)' },
        { value: 1, label: 'Snowflake (3NF Chains)' },
        { value: 2, label: 'Hybrid Outrigger' },
      ],
      default: 0,
      tierDefaults: { basic: 0, intermediate: 1, advanced: 1 },
    },
    {
      id: 'snowflakeDepth',
      label: 'Normalization Depth',
      kind: 'range',
      min: 1,
      max: 3,
      step: 1,
      default: 2,
      tierDefaults: { basic: 2, intermediate: 3, advanced: 3 },
    },
    {
      id: 'useSurrogateKeys',
      label: 'Key Strategy',
      kind: 'enum',
      options: [
        { value: 0, label: 'Natural Composite Keys' },
        { value: 1, label: 'INT64 Surrogate Keys' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 0 },
    },
    {
      id: 'factMillions',
      label: 'Fact Rows (M)',
      kind: 'range',
      min: 10,
      max: 200,
      step: 10,
      default: 50,
      tierDefaults: { basic: 50, intermediate: 80, advanced: 120 },
    },
    {
      id: 'dimScale',
      label: 'Dim Cardinality',
      kind: 'range',
      min: 1,
      max: 5,
      step: 1,
      default: 2,
      tierDefaults: { basic: 2, intermediate: 3, advanced: 4 },
    },
  ],
  architecture: {
    title: 'Dimensional Star vs. Snowflake Query Pipeline',
    nodes: [
      { id: 'dim-filter', label: 'Dimension Filters', role: 'Apply BI predicates on attributes', pos: [-2.6, 0.55, 0], accent: '#38bdf8' },
      { id: 'dim-chains', label: 'Hierarchy Traversal', role: '0 extra hops (Star) vs N-hop 3NF joins', pos: [-1.3, 0.1, 0.45], accent: '#a78bfa' },
      { id: 'key-bridge', label: 'Surrogate Key Hash', role: 'Compact INT64 bloom/hash probes', pos: [0, -0.2, 0], accent: '#34d399' },
      { id: 'fact-core', label: 'Central Fact Core', role: 'Columnar scan of fact_sales measures', pos: [1.35, 0.15, -0.4], accent: '#fbbf24' },
      { id: 'bi-serve', label: 'BI Semantic Roll-Up', role: 'Low-latency GROUP BY serving layer', pos: [2.6, 0.55, 0], accent: '#22d3ee' },
    ],
    edges: [
      ['dim-filter', 'dim-chains'],
      ['dim-chains', 'key-bridge'],
      ['key-bridge', 'fact-core'],
      ['fact-core', 'bi-serve'],
    ],
  },
  tiers: {
    basic: {
      summary:
        'A Star schema keeps descriptive hierarchies (category, brand, region) denormalized inside wide dimension tables so analytical queries join in a single hop around a central fact table.',
      codeLines: [
        '-- Star Schema: single-hop joins from central fact_sales',
        'SELECT d.fiscal_qtr, p.category, SUM(f.net_revenue) AS rev',
        'FROM fact_sales f',
        'JOIN dim_date d     ON f.date_sk = d.date_sk',
        'JOIN dim_product p  ON f.product_sk = p.product_sk',
        'GROUP BY 1, 2 ORDER BY rev DESC;',
      ],
      challenge: {
        type: 'predict',
        prompt:
          'Why do modern columnar data warehouses (BigQuery, Snowflake, DuckDB) strongly favor Star schemas over deep 3NF Snowflake schemas for BI marts?',
        choices: [
          { id: 'joins', label: 'Denormalized dimensions eliminate multi-hop join chains while columnar dictionary encoding compresses repeated dimension strings cheaply' },
          { id: 'nosql', label: 'Columnar warehouses cannot execute more than two JOIN clauses' },
          { id: 'smaller', label: 'Star schemas always eliminate all duplicate string values before compression' },
        ],
        correctChoiceId: 'joins',
        successFeedback: 'Exactly right! Dimension tables are tiny compared to facts, and dictionary/RLE compression makes Star denormalization practically free while slashing join latency.',
        hintFeedback: 'Compare Query ms and Join Hops between Star and Snowflake (Depth 3) in the HUD.',
      },
    },
    intermediate: {
      summary:
        'Integer surrogate keys decouple warehouse joins from mutable source-system business keys, shrink fact table footprints, and accelerate vectorized hash probes.',
      codeLines: [
        '-- Snowflake Schema requires extra normalized dimension hops',
        'SELECT c.category_name, SUM(f.net_revenue) AS rev',
        'FROM fact_sales f',
        'JOIN dim_product p     ON f.product_sk = p.product_sk',
        'JOIN dim_subcategory s ON p.subcat_sk = s.subcat_sk',
        'JOIN dim_category c    ON s.cat_sk = c.cat_sk GROUP BY 1;',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Fix the Warehouse Mart: Deep Snowflake chains + Natural Composite Keys pushed latency over 180 ms. Cut Join Hops to 4 and Query ms below 75 ms while keeping Fact Rows >= 80M!',
        check: (params, sim) => sim.factMillions >= 80 && sim.joinHops === 4 && sim.queryMs < 75,
        successFeedback: 'Mart optimized! Denormalizing into a Star topology with INT64 surrogate keys eliminates cascading dimension joins and cuts OLAP latency in half.',
        hintFeedback: 'Switch Schema Topology to Star (Denormalized Dims) and Key Strategy to INT64 Surrogate Keys.',
      },
    },
    advanced: {
      summary:
        'At 100M+ fact rows, every extra byte in a foreign key multiplies storage and memory bandwidth. Selective Hybrid Outriggers are reserved only for massive, shared sub-dimensions.',
      codeLines: [
        '-- Star-Join Bloom Pushdown with compact INT64 surrogate keys',
        'CREATE TABLE fact_sales (',
        '  date_sk INT, product_sk BIGINT, customer_sk BIGINT,',
        '  store_sk INT, qty INT, net_revenue DECIMAL(12,2)',
        ') CLUSTER BY (date_sk, product_sk);',
        '-- Surrogate keys enable fast vectorized join-filter pushdown',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Staff Modeling Challenge: At 120M+ Fact Rows and Dim Cardinality >= 4, achieve BI Score = 100, Join Hops = 4, and Query ms <= 105 ms.',
        check: (params, sim) =>
          sim.factMillions >= 120 &&
          sim.dimScale >= 4 &&
          sim.biUsability === 100 &&
          sim.joinHops === 4 &&
          sim.queryMs <= 105,
        successFeedback: 'Textbook Kimball design! Star topology + INT64 surrogate keys hits 100/100 BI usability and sub-105 ms scans even at 120M+ fact rows.',
        hintFeedback: 'Use Star Schema + INT64 Surrogate Keys while keeping Fact Rows >= 120 and Dim Cardinality >= 4.',
      },
    },
  },
  sandbox: {
    runtime: 'duckdb',
    seedData: `CREATE TABLE dim_product(product_sk INT, sku VARCHAR, category VARCHAR);
CREATE TABLE fact_sales(date_sk INT, product_sk INT, net_revenue DOUBLE);
INSERT INTO dim_product VALUES (1,'A1','Cloud'),(2,'B2','AI');
INSERT INTO fact_sales VALUES (202601,1,120.5),(202601,2,340.0),(202602,2,280.0);`,
    runnableCode: `SELECT p.category, COUNT(*) AS orders, ROUND(SUM(f.net_revenue), 2) AS total_rev
FROM fact_sales f JOIN dim_product p ON f.product_sk = p.product_sk
GROUP BY p.category ORDER BY total_rev DESC;`,
    expectedCheck: 'total_rev',
  },
  simulate: simulateStarVsSnowflake,
};
