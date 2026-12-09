/**
 * Wave 3 — Agents & Tool Use: AST, Policy & Permission Guardrails (`ast-policy-guardrails`)
 */

export function simulateAstPolicyGuardrails(rawParams = {}, tier = 'basic') {
  const sqlGuard = Math.max(0, Math.min(1, Math.round(Number(rawParams.sqlGuard ?? 1))));
  const injectionFence = Math.max(0, Math.min(1, Math.round(Number(rawParams.injectionFence ?? 1))));
  const permScope = Math.max(0, Math.min(1, Math.round(Number(rawParams.permScope ?? 1))));
  const costCapOn = Math.max(0, Math.min(1, Math.round(Number(rawParams.costCapOn ?? 1))));

  const sqliBypassPct = sqlGuard ? 0 : 62;
  const promptInjectPct = injectionFence ? (permScope ? 2 : 12) : permScope ? 28 : 54;
  const blastRadius = permScope ? 'CONTAINED' : 'ADMIN CRIT!';
  const safetyScorePct = Math.round(
    18 + (sqlGuard ? 32 : 0) + (injectionFence ? 24 : 0) + (permScope ? 16 : 0) + (costCapOn ? 10 : 0)
  );

  const statusLabel =
    sqliBypassPct > 0
      ? 'SQL AST BYPASS!'
      : !injectionFence
      ? 'INJECTION OPEN!'
      : !permScope
      ? 'ADMIN BLAST!'
      : !costCapOn
      ? 'UNBOUNDED COST!'
      : 'ZERO-TRUST OPTIMAL';

  const steps = [
    {
      index: 0,
      id: 'fence',
      label: injectionFence ? 'Isolate Untrusted Tool Output as Data (Never System Prompt)' : 'CONCAT UNTRUSTED TEXT: Prompt Injection Hijack!',
      codeLine: 1,
      archNodeId: 'fence',
      soundEvent: injectionFence ? 'scan' : 'spill',
      activeChannels: [0],
      intensity: injectionFence ? 0.72 : 0.96,
      durationMult: 0.9,
      visualPhase: 'fence',
      detail: injectionFence
        ? 'Strict role & delimiter separation prevents untrusted web/doc text from issuing tool commands.'
        : `Indirect prompt injection succeeds ${promptInjectPct}% of the time on concatenated outputs!`,
    },
    {
      index: 1,
      id: 'ast',
      label: sqlGuard ? 'Parse SQL AST via sqlglot (Single SELECT + Table Allowlist)' : 'REGEX BLOCKLIST: Bypassed by Comments & CTEs (62%)!',
      codeLine: 2,
      archNodeId: 'ast',
      soundEvent: sqlGuard ? 'index' : 'spill',
      activeChannels: [0, 1],
      intensity: sqlGuard ? 0.84 : 0.98,
      durationMult: 1.0,
      visualPhase: 'ast',
      detail: sqlGuard
        ? 'Structural AST verification guarantees 0% DDL/DML bypass, mandatory partition filter & LIMIT <= 100.'
        : 'Regex like /DROP|DELETE/ is trivially bypassed via comments, unicode, or unauthorized joins!',
    },
    {
      index: 2,
      id: 'rbac',
      label: permScope ? 'Enforce Least-Privilege Read-Only SA + HITL on Writes' : 'WILDCARD ADMIN TOKEN: Catastrophic Blast Radius!',
      codeLine: 3,
      archNodeId: 'rbac',
      soundEvent: permScope ? 'transform' : 'spill',
      activeChannels: [1, 2],
      intensity: 0.85,
      durationMult: 1.0,
      visualPhase: 'rbac',
      detail: permScope
        ? 'Even if the LLM errs, the service account physically lacks write/delete IAM roles.'
        : 'An overly privileged agent credential turns any hallucination into a production outage!',
    },
    {
      index: 3,
      id: 'cap',
      label: costCapOn ? 'Enforce 50 MB BigQuery Bytes Cap + 15/min Rate Limit' : 'UNBOUNDED SCANS: $10K Denial-of-Wallet Risk!',
      codeLine: 4,
      archNodeId: 'cap',
      soundEvent: costCapOn ? 'attention' : 'spill',
      activeChannels: [2, 3],
      intensity: 0.84,
      durationMult: 1.0,
      visualPhase: 'cap',
      detail: costCapOn
        ? 'Engine-level maximum_bytes_billed rejects runaway full-table scans before execution.'
        : 'No query byte ceiling or per-IP throttle leaves cloud billing exposed.',
    },
    {
      index: 4,
      id: 'eval',
      label: `Security Status: ${statusLabel} (Score ${safetyScorePct}/100)`,
      codeLine: 5,
      archNodeId: 'eval',
      soundEvent: statusLabel === 'ZERO-TRUST OPTIMAL' ? 'emit' : 'spill',
      activeChannels: [3, 4],
      intensity: 0.9,
      durationMult: 1.1,
      visualPhase: 'eval',
      detail: `SQLi Bypass = ${sqliBypassPct}% · Injection = ${promptInjectPct}% · Blast = ${blastRadius}.`,
    },
  ];

  return {
    sqlGuard,
    injectionFence,
    permScope,
    costCapOn,
    sqliBypassPct,
    promptInjectPct,
    blastRadius,
    safetyScorePct,
    statusLabel,
    audioChannels: ['Data Fence', 'SQL AST', 'RBAC Scope', 'Cost Cap', 'Zero-Trust'],
    metrics: [
      { id: 'score', label: 'Safety Score', value: `${safetyScorePct}%` },
      { id: 'sqli', label: 'AST Bypass', value: `${sqliBypassPct}%` },
      { id: 'inj', label: 'Inj Risk', value: `${promptInjectPct}%` },
      { id: 'blast', label: 'Blast Rad', value: blastRadius },
      { id: 'status', label: 'Status', value: statusLabel },
    ],
    steps,
  };
}

export const AST_POLICY_GUARDRAILS_TOPIC = {
  id: 'ast-policy-guardrails',
  groupId: 'agents-tool-use',
  wave: 3,
  accent: '#fb7185',
  codeLang: 'python',
  fallbackTitle: 'AST, Policy & Permission Guardrails',
  fallbackSummary:
    'Inspect a 3D Zero-Trust Guardrail Shield: replace bypassable SQL regexes with sqlglot AST verification, isolate indirect prompt injections, and lock down least-privilege scopes.',
  params: [
    {
      id: 'sqlGuard',
      label: 'SQL / Code Validator',
      kind: 'enum',
      options: [
        { value: 0, label: 'Regex Blocklist (62% Bypass!)' },
        { value: 1, label: 'sqlglot AST Allowlist' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 0 },
    },
    {
      id: 'injectionFence',
      label: 'Prompt Injection Fence',
      kind: 'enum',
      options: [
        { value: 0, label: 'Concat Raw Tool Output' },
        { value: 1, label: 'Data / Instruction Isolation' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 1, advanced: 0 },
    },
    {
      id: 'permScope',
      label: 'Credential Scope',
      kind: 'enum',
      options: [
        { value: 0, label: 'Admin Wildcard Token' },
        { value: 1, label: 'Least-Privilege RO + HITL' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 0 },
    },
    {
      id: 'costCapOn',
      label: 'Resource / Cost Cap',
      kind: 'enum',
      options: [
        { value: 0, label: 'Unbounded Bytes / Calls' },
        { value: 1, label: '50 MB Cap + Rate Limit' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 1, advanced: 0 },
    },
  ],
  architecture: {
    title: 'Zero-Trust Agent Defense: Role Isolation, sqlglot AST Gate, Least-Privilege & Cost Cap',
    nodes: [
      { id: 'fence', label: 'Data/Instr Fence', role: 'Quarantines untrusted tool payloads', pos: [-2.6, 0.5, 0], accent: '#38bdf8' },
      { id: 'ast', label: 'sqlglot AST Gate', role: 'Single SELECT, table allowlist & LIMIT', pos: [-1.25, -0.3, 0.4], accent: '#fb7185' },
      { id: 'rbac', label: 'Least-Privilege IAM', role: 'Read-only SA + Human-in-Loop writes', pos: [0.05, 0.45, -0.3], accent: '#fbbf24' },
      { id: 'cap', label: '50 MB Cost & Rate Cap', role: 'Blocks full-table scans & DoW abuse', pos: [1.35, -0.25, 0.35], accent: '#a78bfa' },
      { id: 'eval', label: '100% Zero-Trust Gate', role: '0% SQL AST bypass · Contained blast', pos: [2.65, 0.4, 0], accent: '#34d399' },
    ],
    edges: [
      ['fence', 'ast'],
      ['ast', 'rbac'],
      ['rbac', 'cap'],
      ['cap', 'eval'],
    ],
  },
  tiers: {
    basic: {
      summary:
        'Never trust an LLM to police itself! Production agents enforce deterministic code boundaries outside the model: AST parsing (sqlglot), data/instruction isolation, and read-only IAM.',
      codeLines: [
        '# Deterministic sqlglot AST Guardrail (BigQuery Read-Only)',
        'import sqlglot; from sqlglot import exp',
        'tree = sqlglot.parse_one(sql, read="bigquery")',
        'assert isinstance(tree, exp.Select) and not tree.find(exp.DML, exp.DDL)',
        'tables = {t.sql("bigquery") for t in tree.find_all(exp.Table)}',
        'assert tables <= ALLOWED_TABLES  # 0% Regex Bypass!',
      ],
      challenge: {
        type: 'predict',
        prompt:
          'Why must a Text-to-SQL AI agent validate queries with an AST parser (like sqlglot) instead of a regex keyword blocklist?',
        choices: [
          { id: 'ast_parse', label: 'Regex blocklists are easily bypassed via SQL comments, aliasing, or stacked CTEs, whereas an AST parser enforces exact statement type, table allowlists, and partition predicates structurally' },
          { id: 'faster_sql', label: 'AST parsers automatically create B-Tree indexes on BigQuery tables' },
          { id: 'llm_immune', label: 'Regex blocklists prevent the LLM from writing SELECT statements' },
        ],
        correctChoiceId: 'ast_parse',
        successFeedback: 'Spot on! Structural AST parsing + read-only IAM gives deterministic, unbypassable security!',
        hintFeedback: 'Compare Regex Blocklist (62% AST Bypass!) against sqlglot AST Allowlist (0% Bypass)!',
      },
    },
    intermediate: {
      summary:
        'A regex blocklist allows 62% SQL bypasses and an Admin token turns any slip into a catastrophe! Enable sqlglot AST verification and Least-Privilege RO scope.',
      codeLines: [
        '# Replace Bypassable Regex + Admin Key with AST Gate + Read-Only SA',
        'validate_ast_select_only(sql, allowlist={"portfolio_analytics.clickstream"})',
        'assert has_partition_filter(sql, col="timestamp")',
        'job_cfg = bigquery.QueryJobConfig(maximum_bytes_billed=50_000_000)',
        '# Runs under roles/bigquery.dataViewer ONLY (physically cannot mutate!)',
        'rows = bq_client.query(sql, job_config=job_cfg).result()',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Seal SQL Bypass & Admin Blast: Regex left 62% bypass and Admin scope! Achieve AST Bypass = 0% and Blast Rad = CONTAINED.',
        check: (params, sim) => sim.sqliBypassPct === 0 && sim.permScope === 1,
        successFeedback: 'Bypass sealed & blast radius contained! sqlglot AST + read-only IAM eliminated mutation risk.',
        hintFeedback: 'Select sqlglot AST Allowlist and Least-Privilege RO + HITL.',
      },
    },
    advanced: {
      summary:
        'Full Zero-Trust agent hardening requires all 4 defense layers simultaneously: Data/Instruction Fence, sqlglot AST Allowlist, Least-Privilege IAM + HITL, and 50 MB Cost + Rate Cap.',
      codeLines: [
        '# Staff Zero-Trust Agent Execution Stack (100% Safety Score)',
        'safe_obs = wrap_untrusted_data_fence(tool_output)  # Blocks indirect inj',
        'ast_checked = sqlglot_verify(query, read_only=True, limit=100)',
        'enforce_rate_limit(client_ip, "15/minute")',
        'result = execute_as_readonly_sa(ast_checked, max_bytes=50_000_000)',
        '# 0% AST Bypass · 2% Inj Risk · CONTAINED Blast · 100% Safety!',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Staff Zero-Trust Hardening: Enable all 4 defense layers to hit ZERO-TRUST OPTIMAL (Safety Score = 100%, AST Bypass = 0%, Inj Risk <= 5%)!',
        check: (params, sim) =>
          sim.sqlGuard === 1 &&
          sim.injectionFence === 1 &&
          sim.permScope === 1 &&
          sim.costCapOn === 1 &&
          sim.safetyScorePct === 100 &&
          sim.statusLabel === 'ZERO-TRUST OPTIMAL',
        successFeedback: 'Zero-Trust achieved! All 4 deterministic guardrails hit 100% safety with 0% AST bypass.',
        hintFeedback: 'Enable sqlglot AST Allowlist, Data/Instruction Isolation, Least-Privilege RO + HITL, and 50 MB Cap + Rate Limit.',
      },
    },
  },
  sandbox: {
    runtime: 'pyodide',
    seedData: 'sql = "SELECT count(*) FROM clickstream WHERE ts > CURRENT_DATE() LIMIT 10"',
    runnableCode: `is_select = sql.strip().upper().startswith("SELECT")
has_limit = "LIMIT" in sql.upper()
print("Guardrail pass:", is_select and has_limit)`,
    expectedCheck: 'Guardrail pass: True',
  },
  simulate: simulateAstPolicyGuardrails,
};

export default AST_POLICY_GUARDRAILS_TOPIC;
