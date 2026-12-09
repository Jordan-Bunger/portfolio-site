/**
 * P9.5+ Opt-In In-Browser Execution Sandbox Service (DuckDB-WASM + Pyodide)
 *
 * Strictly zero initial bundle bloat:
 *  - Neither DuckDB-WASM nor Pyodide is imported or fetched until the user
 *    explicitly opts in and triggers a live sandbox run.
 *  - Both runtimes load lazily from jsDelivr CDN via `import(/* @vite-ignore *\/ url)`
 *    and remain warm in browser memory for instant (<25 ms) subsequent runs.
 *  - Every run executes in an isolated schema (DuckDB) or fresh namespace dict (Pyodide).
 */

import {
  SANDBOX_DEFAULT_TIMEOUT_MS,
  buildIsolatedDuckDBPlan,
  buildIsolatedPyodideWrapper,
  evaluateSandboxOutput,
  getSandboxRuntimeMeta,
  normalizeTableRows,
  prepareSandboxSession,
} from './dataAISandboxHelpers.js';

const runtimeState = {
  duckdb: { status: 'idle', instance: null, promise: null, error: null },
  pyodide: { status: 'idle', instance: null, promise: null, error: null },
};

const listeners = new Set();
let runCounter = 0;

function notify() {
  const snap = getSandboxRuntimeStatus();
  for (const fn of listeners) {
    try {
      fn(snap);
    } catch {
      // ignore subscriber errors
    }
  }
}

export function subscribeSandboxStatus(fn) {
  if (typeof fn !== 'function') return () => {};
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function getSandboxRuntimeStatus() {
  return {
    duckdb: {
      status: runtimeState.duckdb.status,
      ready: runtimeState.duckdb.status === 'ready',
      error: runtimeState.duckdb.error,
    },
    pyodide: {
      status: runtimeState.pyodide.status,
      ready: runtimeState.pyodide.status === 'ready',
      error: runtimeState.pyodide.error,
    },
  };
}

export function isSandboxRuntimeReady(runtime) {
  const key = String(runtime || '').toLowerCase();
  return runtimeState[key]?.status === 'ready';
}

function withTimeout(promise, ms, label) {
  let timer = null;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`${label} timed out after ${Math.round(ms / 1000)}s.`));
    }, ms);
  });
  return Promise.race([promise, timeout]).finally(() => {
    if (timer) clearTimeout(timer);
  });
}

async function ensureDuckDBReady() {
  const st = runtimeState.duckdb;
  if (st.status === 'ready' && st.instance) return st.instance;
  if (st.promise) return st.promise;

  const meta = getSandboxRuntimeMeta('duckdb');
  st.status = 'loading';
  st.error = null;
  notify();

  st.promise = (async () => {
    try {
      const duckdb = await import(/* @vite-ignore */ meta.cdnModuleUrl);
      const bundles = duckdb.getJsDelivrBundles();
      const bundle = await duckdb.selectBundle(bundles);

      // Wrap remote worker script in a same-origin Blob to prevent CORS Worker errors
      const workerBlobUrl = URL.createObjectURL(
        new Blob([`importScripts(${JSON.stringify(bundle.mainWorker)});`], {
          type: 'text/javascript',
        })
      );
      const worker = new Worker(workerBlobUrl);
      const logger = new duckdb.ConsoleLogger(duckdb.LogLevel.WARNING);
      const db = new duckdb.AsyncDuckDB(logger, worker);
      await db.instantiate(bundle.mainModule, bundle.pthreadWorker);
      URL.revokeObjectURL(workerBlobUrl);

      st.instance = db;
      st.status = 'ready';
      st.error = null;
      notify();
      return db;
    } catch (err) {
      st.status = 'error';
      st.error = err?.message || String(err);
      st.promise = null;
      notify();
      throw err;
    }
  })();

  return st.promise;
}

async function ensurePyodideReady() {
  const st = runtimeState.pyodide;
  if (st.status === 'ready' && st.instance) return st.instance;
  if (st.promise) return st.promise;

  const meta = getSandboxRuntimeMeta('pyodide');
  st.status = 'loading';
  st.error = null;
  notify();

  st.promise = (async () => {
    try {
      const pyMod = await import(/* @vite-ignore */ meta.cdnModuleUrl);
      const loadPyodide = pyMod.loadPyodide || globalThis.loadPyodide;
      if (typeof loadPyodide !== 'function') {
        throw new Error('Pyodide loader failed to expose loadPyodide().');
      }
      const pyodide = await loadPyodide({ indexURL: meta.indexURL });
      st.instance = pyodide;
      st.status = 'ready';
      st.error = null;
      notify();
      return pyodide;
    } catch (err) {
      st.status = 'error';
      st.error = err?.message || String(err);
      st.promise = null;
      notify();
      throw err;
    }
  })();

  return st.promise;
}

async function executeDuckDB(session) {
  const db = await ensureDuckDBReady();
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const runId = ++runCounter;
  const plan = buildIsolatedDuckDBPlan(session.seedData, session.runnableCode, runId);
  const conn = await db.connect();

  try {
    await conn.query(plan.setupSql);

    for (const stmt of plan.seedStatements) {
      await conn.query(stmt);
    }

    let lastArrow = null;
    for (const stmt of plan.queryStatements) {
      lastArrow = await conn.query(stmt);
    }

    const elapsedMs = Math.max(
      1,
      Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0)
    );

    const rawCols = lastArrow?.schema?.fields?.map((f) => f.name) || [];
    const rawRows = lastArrow ? lastArrow.toArray().map((r) => (typeof r?.toJSON === 'function' ? r.toJSON() : r)) : [];
    const table = normalizeTableRows(rawCols, rawRows, { maxRows: 40 });

    // For EXPLAIN output (single column or explain_key/explain_value), also expose readable stdout
    const isExplain =
      table.columns.some((c) => c.toLowerCase().includes('explain')) ||
      plan.queryStatements.some((q) => /^EXPLAIN\b/i.test(q));
    const stdout = isExplain
      ? table.rows.map((r) => r.join('\n')).join('\n')
      : table.totalRows > 0
      ? `${table.totalRows} row(s) returned in ${elapsedMs} ms`
      : `Query completed in ${elapsedMs} ms (0 rows)`;

    const evalRes = evaluateSandboxOutput({
      stdout,
      columns: table.columns,
      rows: table.rows,
      expectedCheck: session.expectedCheck,
    });

    return {
      ok: true,
      runtime: 'duckdb',
      elapsedMs,
      stdout,
      stderr: '',
      error: '',
      columns: isExplain ? [] : table.columns,
      rows: isExplain ? [] : table.rows,
      totalRows: table.totalRows,
      truncated: table.truncated,
      checkPassed: evalRes.checkPassed,
      matchedIn: evalRes.matchedIn,
      expectedCheck: session.expectedCheck,
    };
  } catch (err) {
    const elapsedMs = Math.max(
      1,
      Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0)
    );
    return {
      ok: false,
      runtime: 'duckdb',
      elapsedMs,
      stdout: '',
      stderr: '',
      error: err?.message || String(err),
      columns: [],
      rows: [],
      totalRows: 0,
      truncated: false,
      checkPassed: false,
      matchedIn: null,
      expectedCheck: session.expectedCheck,
    };
  } finally {
    try {
      await conn.query(plan.cleanupSql);
    } catch {
      // ignore cleanup error
    }
    try {
      await conn.close();
    } catch {
      // ignore close error
    }
  }
}

async function executePyodide(session) {
  const pyodide = await ensurePyodideReady();
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const wrapper = buildIsolatedPyodideWrapper(session.seedData, session.runnableCode);

  try {
    const rawJson = await pyodide.runPythonAsync(wrapper);
    const parsed = JSON.parse(String(rawJson || '{}'));
    const elapsedMs = Math.max(
      1,
      Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0)
    );
    const evalRes = evaluateSandboxOutput({
      stdout: parsed.stdout || '',
      stderr: parsed.stderr || '',
      error: parsed.error || '',
      expectedCheck: session.expectedCheck,
    });

    return {
      ok: evalRes.ok,
      runtime: 'pyodide',
      elapsedMs,
      stdout: parsed.stdout || '',
      stderr: parsed.stderr || '',
      error: parsed.error || '',
      columns: [],
      rows: [],
      totalRows: 0,
      truncated: false,
      checkPassed: evalRes.checkPassed,
      matchedIn: evalRes.matchedIn,
      expectedCheck: session.expectedCheck,
    };
  } catch (err) {
    const elapsedMs = Math.max(
      1,
      Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0)
    );
    return {
      ok: false,
      runtime: 'pyodide',
      elapsedMs,
      stdout: '',
      stderr: '',
      error: err?.message || String(err),
      columns: [],
      rows: [],
      totalRows: 0,
      truncated: false,
      checkPassed: false,
      matchedIn: null,
      expectedCheck: session.expectedCheck,
    };
  }
}

/**
 * Opt-in entry point invoked only when a user clicks Load & Run inside a Topic Lab.
 */
export async function runDataAISandbox(
  sandboxSpec,
  { customCode = null, customSeed = null, timeoutMs = SANDBOX_DEFAULT_TIMEOUT_MS } = {}
) {
  const session = prepareSandboxSession(sandboxSpec, { customCode, customSeed });
  if (!session.valid) {
    return {
      ok: false,
      runtime: sandboxSpec?.runtime || 'unknown',
      elapsedMs: 0,
      stdout: '',
      stderr: '',
      error: session.error,
      columns: [],
      rows: [],
      totalRows: 0,
      truncated: false,
      checkPassed: false,
      matchedIn: null,
      expectedCheck: sandboxSpec?.expectedCheck || '',
    };
  }

  try {
    if (session.runtime === 'duckdb') {
      // Allow generous time for initial ~32MB WASM boot, strict timeout on hot execution
      const effectiveTimeout = isSandboxRuntimeReady('duckdb') ? timeoutMs : Math.max(timeoutMs, 60000);
      return await withTimeout(executeDuckDB(session), effectiveTimeout, 'DuckDB-WASM execution');
    }
    const effectiveTimeout = isSandboxRuntimeReady('pyodide') ? timeoutMs : Math.max(timeoutMs, 60000);
    return await withTimeout(executePyodide(session), effectiveTimeout, 'Pyodide execution');
  } catch (err) {
    return {
      ok: false,
      runtime: session.runtime,
      elapsedMs: 0,
      stdout: '',
      stderr: '',
      error: err?.message || String(err),
      columns: [],
      rows: [],
      totalRows: 0,
      truncated: false,
      checkPassed: false,
      matchedIn: null,
      expectedCheck: session.expectedCheck,
    };
  }
}
