/**
 * Wave 1 · Group 2 · Topic 6: Data Vault & Normalization Tradeoffs
 * (`data-modeling-warehousing/data-vault-tradeoffs`)
 * Pure-JS deterministic simulator comparing Raw Data Vault 2.0 (Hubs, Links, Satellites),
 * Business Vault + PIT/Bridge Information Marts, and direct Dimensional Star ingestion.
 */

const VAULT_PATTERNS = ['Raw Vault Only', 'Vault + PIT/Bridge Marts', 'Direct Star Mart'];

export function simulateDataVault(rawParams = {}, tier = 'basic') {
  const vaultPattern = Math.max(0, Math.min(2, Math.round(Number(rawParams.vaultPattern ?? 1))));
  const sourceSystems = Math.max(2, Math.min(8, Math.round(Number(rawParams.sourceSystems ?? 4))));
  const schemaDriftFreq = Math.max(1, Math.min(5, Math.round(Number(rawParams.schemaDriftFreq ?? 3))));
  const auditRequired = Math.max(0, Math.min(1, Math.round(Number(rawParams.auditRequired ?? 1))));

  const hubs = 3; // H_Customer, H_Order, H_Product
  const links = 2; // L_Customer_Order, L_Order_Product
  const satellites = vaultPattern === 2 ? 0 : sourceSystems * 2;

  // Data Vault shines on parallel insert-only ingestion & auditability; Raw Vault alone hurts BI joins
  const ingestParallelism =
    vaultPattern === 2 ? Math.min(3, sourceSystems) : sourceSystems * 2;
  const queryJoins =
    vaultPattern === 0
      ? hubs + links + satellites
      : vaultPattern === 1
        ? 4 // PIT + Bridge pre-joins into Star Information Mart!
        : 3;

  const biLatencyMs =
    vaultPattern === 0
      ? Math.round(65 + queryJoins * 28)
      : vaultPattern === 1
        ? Math.round(42 + sourceSystems * 3.5)
        : Math.round(35 + sourceSystems * 3);

  // Refactoring effort when an upstream source changes schema
  const schemaRefactorHours =
    vaultPattern === 2
      ? Math.round(schemaDriftFreq * sourceSystems * 3.2)
      : Math.round(schemaDriftFreq * 1.6); // Simply add a new Satellite!

  const auditCompliancePct =
    vaultPattern === 2 ? (auditRequired ? 62 : 85) : 100;

  const totalScore = Math.max(
    20,
    Math.min(
      100,
      Math.round(
        (auditRequired ? auditCompliancePct * 0.35 : 30) +
          Math.max(0, 35 - (biLatencyMs - 40) * 0.14) +
          Math.max(0, 30 - schemaRefactorHours * 0.45)
      )
    )
  );

  const steps = [
    {
      index: 0,
      id: 'load-hubs',
      label: `Load ${hubs} Immutable Business-Key Hubs`,
      codeLine: 1,
      archNodeId: 'hubs',
      soundEvent: 'scan',
      activeChannels: [0],
      intensity: 0.65,
      durationMult: 0.9,
      visualPhase: 'hubs',
      detail: `Hashed natural business keys from ${sourceSystems} source system(s) in parallel without cross-source locks.`,
    },
    {
      index: 1,
      id: 'load-links',
      label: `Bind ${links} Many-to-Many Links`,
      codeLine: 2,
      archNodeId: 'links',
      soundEvent: 'index',
      activeChannels: [0, 1],
      intensity: 0.74,
      durationMult: 0.95,
      visualPhase: 'links',
      detail: 'Captured M:N entity relationships as grain-agnostic Links resilient to cardinality changes.',
    },
    {
      index: 2,
      id: 'append-sats',
      label: vaultPattern === 2 ? 'Direct Star Upsert (Tight Coupling)' : `Append ${satellites} Insert-Only Satellites`,
      codeLine: 3,
      archNodeId: 'satellites',
      soundEvent: vaultPattern === 2 && schemaDriftFreq >= 3 ? 'spill' : 'transform',
      activeChannels: [1, 2],
      intensity: 0.8,
      durationMult: 1.0,
      visualPhase: 'satellites',
      detail:
        vaultPattern === 2
          ? `Direct Star requires ${schemaRefactorHours}h of schema refactoring under drift (Audit ${auditCompliancePct}%).`
          : `Isolated ${sourceSystems} sources into ${satellites} insert-only Satellites (${schemaRefactorHours}h drift cost, 100% audit).`,
    },
    {
      index: 3,
      id: 'pit-bridge',
      label:
        vaultPattern === 1
          ? 'Materialize PIT & Bridge Tables'
          : vaultPattern === 0
            ? `Direct BI Query Across ${queryJoins} Raw Joins!`
            : 'Query Direct Star Mart',
      codeLine: 4,
      archNodeId: 'pit-bridge',
      soundEvent: vaultPattern === 0 ? 'spill' : 'join',
      activeChannels: vaultPattern === 0 ? [1, 2, 4] : [1, 2, 3],
      intensity: vaultPattern === 0 ? 0.92 : 0.82,
      durationMult: 1.1,
      visualPhase: 'pit',
      detail:
        vaultPattern === 0
          ? `ANTI-PATTERN: BI hitting Raw Vault directly executes ${queryJoins} joins (${biLatencyMs} ms)!`
          : vaultPattern === 1
            ? `Point-in-Time (PIT) & Bridge tables collapse ${hubs + links + satellites} vault joins into 4 fast Star joins (${biLatencyMs} ms).`
            : `Fast ${biLatencyMs} ms BI queries, but lacks immutable multi-source raw audit trail.`,
    },
    {
      index: 4,
      id: 'emit-mart',
      label: 'Serve Governed Information Mart',
      codeLine: 5,
      archNodeId: 'info-mart',
      soundEvent: 'emit',
      activeChannels: [2, 3, 4],
      intensity: 0.84,
      durationMult: 1.0,
      visualPhase: 'emit',
      detail: `Architecture Fit ${totalScore}/100 · Audit ${auditCompliancePct}% · BI Latency ${biLatencyMs} ms.`,
    },
  ];

  return {
    vaultPattern,
    patternName: VAULT_PATTERNS[vaultPattern],
    sourceSystems,
    schemaDriftFreq,
    auditRequired,
    hubs,
    links,
    satellites,
    ingestParallelism,
    queryJoins,
    biLatencyMs,
    schemaRefactorHours,
    auditCompliancePct,
    totalScore,
    audioChannels: ['Hub Keys', 'Link Bind', 'Satellites', 'PIT/Bridge', 'Info Mart'],
    metrics: [
      { id: 'pattern', label: 'Pattern', value: vaultPattern === 0 ? 'Raw Vault' : vaultPattern === 1 ? 'Vault+PIT' : 'Star Only' },
      { id: 'joins', label: 'BI Joins', value: String(queryJoins) },
      { id: 'latency', label: 'BI Latency', value: `${biLatencyMs} ms` },
      { id: 'refactor', label: 'Drift Cost', value: `${schemaRefactorHours}h` },
      { id: 'audit', label: 'Auditability', value: `${auditCompliancePct}%` },
    ],
    steps,
  };
}

export const DATA_VAULT_TOPIC = {
  id: 'data-vault-tradeoffs',
  groupId: 'data-modeling-warehousing',
  wave: 1,
  accent: '#38bdf8',
  codeLang: 'sql',
  fallbackTitle: 'Data Vault & Normalization Tradeoffs',
  fallbackSummary:
    'Explore a 3D Hub–Link–Satellite Data Vault constellation, see why querying Raw Vault directly explodes BI joins, and add PIT/Bridge Information Marts for auditability + speed.',
  params: [
    {
      id: 'vaultPattern',
      label: 'Architecture Pattern',
      kind: 'enum',
      options: [
        { value: 0, label: 'Raw Vault Only (BI Direct)' },
        { value: 1, label: 'Vault + PIT/Bridge Marts' },
        { value: 2, label: 'Direct Star Mart' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 2 },
    },
    {
      id: 'sourceSystems',
      label: 'Source Systems',
      kind: 'range',
      min: 2,
      max: 8,
      step: 1,
      default: 4,
      tierDefaults: { basic: 4, intermediate: 5, advanced: 6 },
    },
    {
      id: 'schemaDriftFreq',
      label: 'Schema Drift Rate',
      kind: 'range',
      min: 1,
      max: 5,
      step: 1,
      default: 3,
      tierDefaults: { basic: 3, intermediate: 3, advanced: 5 },
    },
    {
      id: 'auditRequired',
      label: 'Regulatory Audit',
      kind: 'enum',
      options: [
        { value: 0, label: 'Optional' },
        { value: 1, label: 'Strict Immutable Audit' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 1, advanced: 1 },
    },
  ],
  architecture: {
    title: 'Data Vault 2.0 Ingestion & PIT Information Mart Pipeline',
    nodes: [
      { id: 'hubs', label: 'Hubs (Business Keys)', role: 'Immutable hash-keyed core entities', pos: [-2.5, 0.55, 0], accent: '#38bdf8' },
      { id: 'links', label: 'Links (M:N Relations)', role: 'Grain-agnostic entity associations', pos: [-1.2, -0.2, 0.5], accent: '#a78bfa' },
      { id: 'satellites', label: 'Satellites (Context)', role: 'Insert-only per-source temporal history', pos: [0, 0.35, -0.35], accent: '#34d399' },
      { id: 'pit-bridge', label: 'PIT & Bridge Tables', role: 'Pre-join satellite effective timestamps', pos: [1.35, -0.1, 0.35], accent: '#fbbf24' },
      { id: 'info-mart', label: 'Star Information Mart', role: 'Fast 4-join dimensional BI layer', pos: [2.6, 0.55, 0], accent: '#22d3ee' },
    ],
    edges: [
      ['hubs', 'links'],
      ['hubs', 'satellites'],
      ['links', 'pit-bridge'],
      ['satellites', 'pit-bridge'],
      ['pit-bridge', 'info-mart'],
    ],
  },
  tiers: {
    basic: {
      summary:
        'Data Vault 2.0 decomposes enterprise entities into three insert-only building blocks: Hubs (unique business keys), Links (many-to-many relationships), and Satellites (time-sliced descriptive attributes per source).',
      codeLines: [
        '-- Data Vault 2.0 core tables: Hub + Satellite (insert-only)',
        'CREATE TABLE hub_customer (hk_cust BINARY(16), customer_bk VARCHAR, load_ts TIMESTAMP, rec_src VARCHAR);',
        'CREATE TABLE sat_customer_crm (',
        '  hk_cust BINARY(16), load_ts TIMESTAMP, hash_diff BINARY(16),',
        '  tier VARCHAR, email VARCHAR, PRIMARY KEY (hk_cust, load_ts)',
        ');',
      ],
      challenge: {
        type: 'predict',
        prompt:
          'Why is exposing a Raw Data Vault directly to self-service BI tools considered an anti-pattern?',
        choices: [
          { id: 'joins', label: 'Reconstructing a single entity across Hubs, Links, and per-source Satellites requires dozens of temporal joins unless projected through PIT/Bridge Star Marts' },
          { id: 'nomath', label: 'Data Vault tables cannot store numeric measure columns' },
          { id: 'nosql', label: 'SQL engines cannot join Hubs to Satellites on hash keys' },
        ],
        correctChoiceId: 'joins',
        successFeedback: 'Exactly! Data Vault optimizes write agility and audit lineage; Information Marts (backed by PIT/Bridge tables) optimize analytical reads.',
        hintFeedback: 'Compare BI Joins and BI Latency between Raw Vault Only and Vault + PIT/Bridge Marts.',
      },
    },
    intermediate: {
      summary:
        'Point-in-Time (PIT) tables pre-align the active load_ts across multiple Satellites for each snapshot date, transforming expensive temporal range joins into simple equi-joins for downstream Star marts.',
      codeLines: [
        '-- PIT table aligns multiple Satellites into a single Star dimension view',
        'SELECT h.customer_bk, crm.tier, bill.credit_status',
        'FROM pit_customer p',
        'JOIN hub_customer h       ON p.hk_cust = h.hk_cust',
        'JOIN sat_customer_crm crm ON p.hk_cust = crm.hk_cust AND p.crm_load_ts = crm.load_ts',
        'JOIN sat_customer_bill bill ON p.hk_cust = bill.hk_cust AND p.bill_load_ts = bill.load_ts;',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Fix the BI Bottleneck: Querying Raw Vault directly across 5 Source Systems forces 15 joins and ~485 ms latency! Keep 100% Auditability while cutting BI Joins to 4 and Latency < 80 ms.',
        check: (params, sim) =>
          sim.sourceSystems >= 5 &&
          sim.auditCompliancePct === 100 &&
          sim.queryJoins <= 4 &&
          sim.biLatencyMs < 80,
        successFeedback: 'Best of both worlds! PIT & Bridge tables keep 100% immutable raw vault auditability while giving BI users crisp 4-join Star performance.',
        hintFeedback: 'Switch Architecture Pattern to Vault + PIT/Bridge Marts while keeping Source Systems >= 5.',
      },
    },
    advanced: {
      summary:
        'Choosing between Direct Star and Data Vault + PIT is an explicit engineering tradeoff: small teams with 1–2 stable sources thrive on Direct Star (dbt), whereas regulated enterprises with 6+ drifting sources recoup Data Vault\'s extra layer rapidly.',
      codeLines: [
        '-- Adding a 6th drifting source in Data Vault = 1 isolated Satellite (0 Hub/Star breakage)',
        'CREATE TABLE sat_customer_erp_v2 (',
        '  hk_cust BINARY(16), load_ts TIMESTAMP, hash_diff BINARY(16),',
        '  cost_center VARCHAR, tax_region VARCHAR',
        ');',
        '-- Existing CRM/Billing Satellites and downstream PIT views stay untouched',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Staff Architecture Tradeoff: Under 6+ Source Systems, Drift Rate = 5, and Strict Immutable Audit, cut Drift Cost below 12h while achieving 100% Auditability and BI Latency <= 75 ms.',
        check: (params, sim) =>
          sim.sourceSystems >= 6 &&
          sim.schemaDriftFreq === 5 &&
          sim.auditRequired === 1 &&
          sim.schemaRefactorHours < 12 &&
          sim.auditCompliancePct === 100 &&
          sim.biLatencyMs <= 75,
        successFeedback: 'Staff-level judgment! With 6+ drifting regulated sources, Data Vault + PIT/Bridge drops drift refactoring from 96h to 8h with 100% audit compliance and fast BI reads.',
        hintFeedback: 'Switch Architecture Pattern to Vault + PIT/Bridge Marts while keeping Sources >= 6, Drift = 5, and Strict Audit enabled.',
      },
    },
  },
  sandbox: {
    runtime: 'duckdb',
    seedData: `CREATE TABLE hub_cust(hk INT, bk VARCHAR);
CREATE TABLE sat_crm(hk INT, ts INT, tier VARCHAR);
CREATE TABLE pit_cust(hk INT, snap_d INT, crm_ts INT);
INSERT INTO hub_cust VALUES (1,'C-42');
INSERT INTO sat_crm VALUES (1,1,'Basic'),(1,2,'Enterprise');
INSERT INTO pit_cust VALUES (1,1,1),(1,2,2);`,
    runnableCode: `SELECT p.snap_d, h.bk, s.tier
FROM pit_cust p JOIN hub_cust h USING (hk)
JOIN sat_crm s ON p.hk = s.hk AND p.crm_ts = s.ts ORDER BY p.snap_d;`,
    expectedCheck: 'tier',
  },
  simulate: simulateDataVault,
};
