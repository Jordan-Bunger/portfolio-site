/**
 * Pure-JS Helpers for P9.5+ Opt-In In-Browser DuckDB-WASM & Pyodide Sandboxes
 * (Zero DOM / Zero CDN imports — 100% Node unit-testable)
 */

export const SANDBOX_MAX_CODE_CHARS = 16000;
export const SANDBOX_DEFAULT_TIMEOUT_MS = 15000;

export const SANDBOX_RUNTIMES = Object.freeze({
  duckdb: Object.freeze({
    id: 'duckdb',
    label: 'DuckDB-WASM',
    langLabel: 'SQL',
    version: '1.29.0',
    approxSizeMb: '~32 MB',
    cdnModuleUrl: 'https://cdn.jsdelivr.net/npm/@duckdb/duckdb-wasm@1.29.0/+esm',
  }),
  pyodide: Object.freeze({
    id: 'pyodide',
    label: 'Pyodide (Python 3.12)',
    langLabel: 'Python',
    version: '0.27.4',
    approxSizeMb: '~12 MB',
    cdnModuleUrl: 'https://cdn.jsdelivr.net/pyodide/v0.27.4/full/pyodide.mjs',
    indexURL: 'https://cdn.jsdelivr.net/pyodide/v0.27.4/full/',
  }),
});

export function getSandboxRuntimeMeta(runtime) {
  return SANDBOX_RUNTIMES[String(runtime || '').toLowerCase()] || null;
}

/**
 * Validates and normalizes a topic's sandbox descriptor + optional user edits.
 */
export function prepareSandboxSession(sandboxSpec, { customCode = null, customSeed = null } = {}) {
  if (!sandboxSpec || typeof sandboxSpec !== 'object') {
    return { valid: false, error: 'No sandbox specification declared for this topic.' };
  }
  const runtime = String(sandboxSpec.runtime || '').toLowerCase();
  const meta = getSandboxRuntimeMeta(runtime);
  if (!meta) {
    return { valid: false, error: `Unsupported sandbox runtime '${runtime}'.` };
  }
  const seedData = String(customSeed !== null && customSeed !== undefined ? customSeed : sandboxSpec.seedData || '').trim();
  const runnableCode = String(
    customCode !== null && customCode !== undefined ? customCode : sandboxSpec.runnableCode || ''
  ).trim();
  const expectedCheck = String(sandboxSpec.expectedCheck ?? '').trim();

  if (!runnableCode) {
    return { valid: false, error: 'Runnable code cannot be empty.' };
  }
  if (seedData.length + runnableCode.length > SANDBOX_MAX_CODE_CHARS) {
    return { valid: false, error: `Sandbox payload exceeds ${SANDBOX_MAX_CODE_CHARS} character safety limit.` };
  }

  return {
    valid: true,
    runtime,
    meta,
    seedData,
    runnableCode,
    expectedCheck,
  };
}

/**
 * Splits a SQL script into individual statements while respecting single-quoted strings.
 */
export function splitSqlStatements(sqlText = '') {
  const statements = [];
  let current = '';
  let inSingle = false;
  let inDouble = false;

  for (let i = 0; i < sqlText.length; i++) {
    const ch = sqlText[i];
    const next = sqlText[i + 1];

    // Skip -- line comments outside quotes
    if (!inSingle && !inDouble && ch === '-' && next === '-') {
      while (i < sqlText.length && sqlText[i] !== '\n') i++;
      continue;
    }

    if (ch === "'" && !inDouble) {
      if (inSingle && next === "'") {
        current += "''";
        i++;
        continue;
      }
      inSingle = !inSingle;
      current += ch;
      continue;
    }

    if (ch === '"' && !inSingle) {
      inDouble = !inDouble;
      current += ch;
      continue;
    }

    if (ch === ';' && !inSingle && !inDouble) {
      const trimmed = current.trim();
      if (trimmed) statements.push(trimmed);
      current = '';
      continue;
    }

    current += ch;
  }

  const tail = current.trim();
  if (tail) statements.push(tail);
  return statements;
}

/**
 * Builds an isolated per-run DuckDB schema plan so repeated executions or switching
 * between SQL topics with overlapping table names (`orders`, `edges`) never collide.
 */
export function buildIsolatedDuckDBPlan(seedData, runnableCode, runId = 1) {
  const safeId = Math.max(1, Math.floor(Number(runId) || 1));
  const schemaName = `sandbox_run_${safeId}`;
  const setupSql = `CREATE SCHEMA IF NOT EXISTS ${schemaName}; USE ${schemaName};`;
  const cleanupSql = `USE main; DROP SCHEMA IF EXISTS ${schemaName} CASCADE;`;
  const seedStatements = splitSqlStatements(seedData);
  const queryStatements = splitSqlStatements(runnableCode);

  return {
    schemaName,
    setupSql,
    cleanupSql,
    seedStatements,
    queryStatements,
  };
}

/**
 * Builds an isolated Python wrapper script for Pyodide using JSON-encoded payloads
 * (zero triple-quote escaping hazards) and a fresh execution namespace dict.
 */
export function buildIsolatedPyodideWrapper(seedData, runnableCode) {
  const payload = JSON.stringify({
    seed: String(seedData || ''),
    code: String(runnableCode || ''),
  });

  return [
    'import io, json, sys, traceback',
    `_sb_payload = json.loads(${JSON.stringify(payload)})`,
    '_sb_out = io.StringIO()',
    '_sb_err = io.StringIO()',
    '_sb_ns = {"__name__": "__main__"}',
    '_sb_error = ""',
    '_orig_out, _orig_err = sys.stdout, sys.stderr',
    'sys.stdout, sys.stderr = _sb_out, _sb_err',
    'try:',
    '    if _sb_payload["seed"]:',
    '        exec(compile(_sb_payload["seed"], "<seed>", "exec"), _sb_ns)',
    '    if _sb_payload["code"]:',
    '        exec(compile(_sb_payload["code"], "<sandbox>", "exec"), _sb_ns)',
    'except Exception:',
    '    _sb_error = traceback.format_exc()',
    'finally:',
    '    sys.stdout, sys.stderr = _orig_out, _orig_err',
    'json.dumps({"stdout": _sb_out.getvalue(), "stderr": _sb_err.getvalue(), "error": _sb_error})',
  ].join('\n');
}

/**
 * Formats a single cell value (BigInt, Date, Float, Object, null) cleanly for display & matching.
 */
export function formatCellValue(val) {
  if (val === null || val === undefined) return 'NULL';
  if (typeof val === 'bigint') return val.toString();
  if (typeof val === 'number') {
    if (!Number.isFinite(val)) return String(val);
    if (Number.isInteger(val)) return String(val);
    return Number(val.toFixed(6)).toString();
  }
  if (val instanceof Date) return val.toISOString();
  if (typeof val === 'object') {
    try {
      return JSON.stringify(val, (_, v) => (typeof v === 'bigint' ? v.toString() : v));
    } catch {
      return String(val);
    }
  }
  return String(val);
}

/**
 * Normalizes Arrow/SQL result columns & row objects into display-safe arrays.
 */
export function normalizeTableRows(columns = [], rawRows = [], { maxRows = 40 } = {}) {
  const safeCols = (Array.isArray(columns) ? columns : []).map((c) => String(c));
  const list = Array.isArray(rawRows) ? rawRows : [];
  const totalRows = list.length;
  const sliced = list.slice(0, maxRows);

  const rows = sliced.map((r) => {
    if (Array.isArray(r)) {
      return safeCols.map((_, idx) => formatCellValue(r[idx]));
    }
    return safeCols.map((col) => formatCellValue(r?.[col]));
  });

  return {
    columns: safeCols,
    rows,
    totalRows,
    truncated: totalRows > maxRows,
  };
}

/**
 * Evaluates sandbox output against a topic's expectedCheck substring across stdout,
 * SQL column names, and stringified cell values.
 */
export function evaluateSandboxOutput({
  stdout = '',
  stderr = '',
  columns = [],
  rows = [],
  expectedCheck = '',
  error = '',
} = {}) {
  const errStr = String(error || '').trim();
  if (errStr) {
    return { ok: false, checkPassed: false, matchedIn: null };
  }

  const target = String(expectedCheck || '').trim().toLowerCase();
  if (!target) {
    return { ok: true, checkPassed: true, matchedIn: 'no-check' };
  }

  if (String(stdout || '').toLowerCase().includes(target)) {
    return { ok: true, checkPassed: true, matchedIn: 'stdout' };
  }

  for (const col of columns || []) {
    if (String(col || '').toLowerCase().includes(target)) {
      return { ok: true, checkPassed: true, matchedIn: 'column' };
    }
  }

  for (const row of rows || []) {
    const cells = Array.isArray(row) ? row : Object.values(row || {});
    for (const cell of cells) {
      if (formatCellValue(cell).toLowerCase().includes(target)) {
        return { ok: true, checkPassed: true, matchedIn: 'cell' };
      }
    }
  }

  if (String(stderr || '').toLowerCase().includes(target)) {
    return { ok: true, checkPassed: true, matchedIn: 'stderr' };
  }

  return { ok: true, checkPassed: false, matchedIn: null };
}
