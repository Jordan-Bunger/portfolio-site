import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';

import { DATA_AI_GROUPS } from '../src/data/dataAI/manifest.js';
import { loadDataAIGroupModule } from '../src/data/dataAI/groups/loader.js';
import {
  SANDBOX_MAX_CODE_CHARS,
  buildIsolatedDuckDBPlan,
  buildIsolatedPyodideWrapper,
  evaluateSandboxOutput,
  normalizeTableRows,
  prepareSandboxSession,
  splitSqlStatements,
} from '../src/services/dataAISandboxHelpers.js';
import { getSandboxRuntimeStatus, isSandboxRuntimeReady } from '../src/services/dataAISandbox.js';
import { buildCanonicalUrl, parseCanonicalQueryString } from '../src/services/deepLinkRouter.js';
import { ACHIEVEMENT_CATALOG } from '../src/services/achievements.js';

function findLocalPython() {
  for (const bin of ['python', 'python3', 'py']) {
    try {
      execFileSync(bin, ['--version'], { stdio: 'ignore' });
      return bin;
    } catch {
      // try next
    }
  }
  return null;
}

test('P9.5 Sandbox helpers handle SQL splitting, schema isolation, BigInt normalization, and output verification', () => {
  // SQL statement splitter preserves semicolons inside single quotes & skips -- comments
  const sql = `
    -- comment with ; semicolon
    CREATE TABLE t(a INT, s VARCHAR);
    INSERT INTO t VALUES (1, 'hello; world'), (2, 'it''s fine');
    SELECT * FROM t;
  `;
  const stmts = splitSqlStatements(sql);
  assert.equal(stmts.length, 3);
  assert.ok(stmts[1].includes("'hello; world'"));

  const plan = buildIsolatedDuckDBPlan(stmts.slice(0, 2).join('; '), stmts[2], 7);
  assert.equal(plan.schemaName, 'sandbox_run_7');
  assert.match(plan.setupSql, /CREATE SCHEMA IF NOT EXISTS sandbox_run_7/);
  assert.match(plan.cleanupSql, /DROP SCHEMA IF EXISTS sandbox_run_7 CASCADE/);
  assert.equal(plan.seedStatements.length, 2);
  assert.equal(plan.queryStatements.length, 1);

  // Table normalization safely converts BigInt, null, floats, and caps row count
  const norm = normalizeTableRows(
    ['id', 'total', 'label'],
    [
      { id: 1n, total: 42.123456789, label: null },
      { id: 2n, total: 99, label: 'ok' },
    ],
    { maxRows: 1 }
  );
  assert.equal(norm.totalRows, 2);
  assert.equal(norm.truncated, true);
  assert.deepEqual(norm.rows[0], ['1', '42.123457', 'NULL']);

  // Output evaluation checks stdout, columns, cells, and rejects errors
  assert.equal(evaluateSandboxOutput({ stdout: 'RRF Ranking: ...', expectedCheck: 'rrf ranking' }).checkPassed, true);
  assert.equal(evaluateSandboxOutput({ columns: ['day_id', 'min_t'], rows: [['1', '0']], expectedCheck: 'min_t' }).checkPassed, true);
  assert.equal(evaluateSandboxOutput({ columns: ['col'], rows: [['ml.ltv']], expectedCheck: 'ml.ltv' }).checkPassed, true);
  assert.equal(evaluateSandboxOutput({ stdout: 'ok', error: 'SyntaxError', expectedCheck: 'ok' }).ok, false);

  // Payload safety limit enforced
  const oversized = prepareSandboxSession({
    runtime: 'pyodide',
    seedData: '',
    runnableCode: 'x = 1\n'.repeat(Math.ceil(SANDBOX_MAX_CODE_CHARS / 4)),
  });
  assert.equal(oversized.valid, false);
});

test('P9.5 All 84/84 Encyclopedia topics declare valid DuckDB (16) or Pyodide (68) sandboxes with isolated plans', async () => {
  let duckCount = 0;
  let pyCount = 0;

  for (const g of DATA_AI_GROUPS) {
    const mods = await loadDataAIGroupModule(g.id);
    for (const t of g.topics) {
      const topic = mods[t.id];
      const session = prepareSandboxSession(topic.sandbox);
      assert.equal(session.valid, true, `Invalid sandbox for ${g.id}/${t.id}: ${session.error}`);
      assert.ok(session.expectedCheck.length > 0, `Missing expectedCheck for ${g.id}/${t.id}`);

      if (session.runtime === 'duckdb') {
        duckCount++;
        const plan = buildIsolatedDuckDBPlan(session.seedData, session.runnableCode, duckCount);
        assert.ok(plan.seedStatements.length >= 1, `DuckDB topic ${g.id}/${t.id} needs seed statements`);
        assert.ok(plan.queryStatements.length >= 1, `DuckDB topic ${g.id}/${t.id} needs query statements`);
      } else {
        pyCount++;
        const wrapper = buildIsolatedPyodideWrapper(session.seedData, session.runnableCode);
        assert.ok(wrapper.includes('_sb_ns = {"__name__": "__main__"}'));
      }
    }
  }

  assert.equal(duckCount, 16);
  assert.equal(pyCount, 68);
  assert.equal(duckCount + pyCount, 84);
});

test('P9.5 All 68/68 Pyodide sandboxes execute cleanly through the isolated wrapper and pass expectedCheck', async (t) => {
  const pyBin = findLocalPython();
  if (!pyBin) {
    t.skip('Local Python binary not available in test environment');
    return;
  }

  // Execute all 68 isolated wrappers in a single Python process for speed (<0.3s)
  const items = [];
  for (const g of DATA_AI_GROUPS) {
    const mods = await loadDataAIGroupModule(g.id);
    for (const item of g.topics) {
      const sb = mods[item.id].sandbox;
      if (sb.runtime !== 'pyodide') continue;
      items.push({
        key: `${g.id}/${item.id}`,
        wrapper: buildIsolatedPyodideWrapper(sb.seedData, sb.runnableCode),
        expectedCheck: sb.expectedCheck,
      });
    }
  }

  const driver = [
    'import json, sys',
    'items = json.loads(sys.stdin.read())',
    'results = []',
    'for it in items:',
    '    lines = it["wrapper"].splitlines()',
    '    body = "\\n".join(lines[:-1])',
    '    expr = lines[-1]',
    '    ns = {}',
    '    exec(body, ns)',
    '    out = json.loads(eval(expr, ns))',
    '    results.append({"key": it["key"], "out": out})',
    'print(json.dumps(results))',
  ].join('\n');

  const rawBatch = execFileSync(pyBin, ['-c', driver], {
    input: JSON.stringify(items),
    encoding: 'utf8',
    timeout: 15000,
  }).trim();
  const batchResults = JSON.parse(rawBatch);

  assert.equal(batchResults.length, 68);
  for (let i = 0; i < batchResults.length; i++) {
    const { key, out } = batchResults[i];
    assert.equal(out.error, '', `Python sandbox error in ${key}: ${out.error}`);
    const ev = evaluateSandboxOutput({
      stdout: out.stdout,
      stderr: out.stderr,
      error: out.error,
      expectedCheck: items[i].expectedCheck,
    });
    assert.equal(
      ev.checkPassed,
      true,
      `expectedCheck '${items[i].expectedCheck}' failed for ${key} (stdout: ${out.stdout.trim()})`
    );
  }
});

test('P9.5 Opt-in runtimes stay idle until triggered, ?tab=sandbox deep-link round-trips, and achievement is registered', () => {
  // Zero upfront WASM boot
  const status = getSandboxRuntimeStatus();
  assert.equal(status.duckdb.status, 'idle');
  assert.equal(status.pyodide.status, 'idle');
  assert.equal(isSandboxRuntimeReady('duckdb'), false);
  assert.equal(isSandboxRuntimeReady('pyodide'), false);

  // Canonical deep-link preserves ?tab=sandbox
  const url = buildCanonicalUrl('DataAITopic', {
    groupId: 'production-mlops',
    topicId: 'feature-stores-pit-joins',
    tier: 'intermediate',
    viewMode: 'trace',
    stepIndex: 0,
    tab: 'sandbox',
  });
  assert.ok(url.includes('/data-ai/production-mlops/feature-stores-pit-joins'));
  assert.ok(url.includes('tab=sandbox'));
  const parsed = parseCanonicalQueryString('?tab=sandbox', '/data-ai/production-mlops/feature-stores-pit-joins');
  assert.equal(parsed.sceneName, 'DataAITopic');
  assert.equal(parsed.group, 'production-mlops');
  assert.equal(parsed.topic, 'feature-stores-pit-joins');
  assert.equal(parsed.tab, 'sandbox');

  // P9.5 achievement present in Codex
  const ach = ACHIEVEMENT_CATALOG.find((a) => a.id === 'data-ai-sandbox');
  assert.ok(ach, 'Missing data-ai-sandbox achievement');
  assert.equal(ach.category, 'Data & AI');
});
