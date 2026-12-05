/**
 * Universal Cross-Structure Interop Layer (P8.1)
 * (Pure JS — zero DOM / WebGL dependencies)
 *
 * Provides canonical JSON envelope, CSV tabular, binary incidence matrix,
 * and 2-section adjacency matrix conversions shared across all P8 structure plugins.
 */

import {
  STRUCTURE_SUITE_SCHEMA,
  normalizeIncidenceGrid,
  normalizeStructureInstance,
  soundproofSpecToIncidenceMatrix,
} from './structureRegistry.js';

/**
 * Computes the weighted 2-section adjacency matrix A = MᵀM (with zeroed diagonal)
 * from a binary incidence matrix M (numEdges × numVertices).
 * A[u][v] counts how many hyperedges contain both vertex u and vertex v.
 */
export function incidenceToAdjacency(rawMatrix, { binary = false } = {}) {
  const m = normalizeIncidenceGrid(rawMatrix);
  const numE = m.length;
  const numV = numE > 0 ? m[0].length : 0;
  const adj = Array.from({ length: numV }, () => new Array(numV).fill(0));

  for (let i = 0; i < numE; i += 1) {
    const row = m[i];
    const verts = [];
    for (let j = 0; j < numV; j += 1) {
      if (row[j]) verts.push(j);
    }
    for (let a = 0; a < verts.length; a += 1) {
      for (let b = a + 1; b < verts.length; b += 1) {
        const u = verts[a];
        const v = verts[b];
        adj[u][v] = binary ? 1 : adj[u][v] + 1;
        adj[v][u] = binary ? 1 : adj[v][u] + 1;
      }
    }
  }
  return adj;
}

/**
 * Lifts an undirected adjacency matrix A (n × n) into a 2-uniform binary incidence matrix M
 * (one row per undirected edge {u, v} with A[u][v] > 0).
 */
export function adjacencyToIncidence(rawAdj) {
  if (!Array.isArray(rawAdj) || rawAdj.length === 0) return [];
  const n = rawAdj.length;
  const rows = [];

  for (let u = 0; u < n; u += 1) {
    const adjRow = Array.isArray(rawAdj[u]) ? rawAdj[u] : [];
    for (let v = u + 1; v < n; v += 1) {
      const wUV = Number(adjRow[v] || 0);
      const wVU = Number(rawAdj[v]?.[u] || 0);
      if (wUV > 0 || wVU > 0) {
        const incRow = new Array(n).fill(0);
        incRow[u] = 1;
        incRow[v] = 1;
        rows.push(incRow);
      }
    }
  }
  return rows;
}

function escapeCsvCell(val) {
  const s = String(val ?? '');
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function parseCsvLine(line) {
  const cells = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      cells.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  cells.push(cur.trim());
  return cells;
}

/**
 * Extracts a Canonical Exchange payload from any registered structure instance:
 *   { name, structureId, incidenceMatrix, rowLabels, colLabels, adjacencyMatrix, tableRows, payload }
 */
export function extractCanonicalExchange(instance, plugin) {
  if (!instance) return null;
  if (plugin?.toCanonicalExchange) {
    const ex = plugin.toCanonicalExchange(instance);
    const inc = normalizeIncidenceGrid(ex.incidenceMatrix || []);
    const adj = Array.isArray(ex.adjacencyMatrix)
      ? ex.adjacencyMatrix
      : incidenceToAdjacency(inc);
    return {
      name: ex.name || instance.name,
      structureId: instance.structureId,
      incidenceMatrix: inc,
      rowLabels: ex.rowLabels || inc.map((_, i) => `r${i + 1}`),
      colLabels: ex.colLabels || (inc[0] || []).map((_, j) => `c${j + 1}`),
      adjacencyMatrix: adj,
      tableRows: Array.isArray(ex.tableRows) ? ex.tableRows : null,
      payload: ex.payload !== undefined ? ex.payload : null,
    };
  }

  // Fallback: derive incidence & adjacency from canonical Soundproof IR
  const sp = plugin?.toSoundproofSpec ? plugin.toSoundproofSpec(instance) : null;
  const inc = soundproofSpecToIncidenceMatrix(sp);
  return {
    name: instance.name,
    structureId: instance.structureId,
    incidenceMatrix: inc,
    rowLabels: sp?.steps?.map((s) => s.label) || inc.map((_, i) => `r${i + 1}`),
    colLabels: sp?.channels?.map((c) => c.label) || (inc[0] || []).map((_, j) => `c${j + 1}`),
    adjacencyMatrix: incidenceToAdjacency(inc),
    tableRows: null,
    payload: null,
  };
}

/**
 * Serializes any structure instance to the Universal Suite JSON Envelope (`v1`).
 */
export function exportStructureToEnvelopeJSON(instance, plugin, { includeInvariants = true } = {}) {
  const exchange = extractCanonicalExchange(instance, plugin);
  const invariants =
    includeInvariants && plugin?.computeInvariants
      ? plugin.computeInvariants(instance)
      : null;
  const soundproof = plugin?.toSoundproofSpec ? plugin.toSoundproofSpec(instance) : null;

  return JSON.stringify(
    {
      schema: STRUCTURE_SUITE_SCHEMA,
      structureId: instance.structureId,
      presetId: instance.presetId || null,
      id: instance.id,
      name: instance.name,
      exchange: {
        incidenceMatrix: exchange.incidenceMatrix,
        rowLabels: exchange.rowLabels,
        colLabels: exchange.colLabels,
        adjacencyMatrix: exchange.adjacencyMatrix,
        tableRows: exchange.tableRows,
      },
      invariants: invariants?.items || invariants || undefined,
      soundproof: soundproof
        ? {
            axisTimeLabel: soundproof.axisTimeLabel,
            axisPitchLabel: soundproof.axisPitchLabel,
            dualityTheorem: soundproof.dualityTheorem,
            stepCount: soundproof.steps?.length ?? exchange.incidenceMatrix.length,
            channelCount: soundproof.channels?.length ?? (exchange.incidenceMatrix[0]?.length || 0),
          }
        : undefined,
      payload: exchange.payload,
    },
    null,
    2
  );
}

/**
 * Serializes any structure instance to clean RFC-4180 CSV (table rows or incidence grid).
 */
export function exportStructureToCSV(instance, plugin) {
  const exchange = extractCanonicalExchange(instance, plugin);
  if (Array.isArray(exchange.tableRows) && exchange.tableRows.length > 0) {
    const keys = Object.keys(exchange.tableRows[0]);
    const header = keys.map(escapeCsvCell).join(',');
    const lines = exchange.tableRows.map((row) =>
      keys.map((k) => escapeCsvCell(row[k])).join(',')
    );
    return `${[header, ...lines].join('\n')}\n`;
  }

  const m = exchange.incidenceMatrix;
  const cols = exchange.colLabels;
  const rows = exchange.rowLabels;
  const header = ['relation', ...cols].map(escapeCsvCell).join(',');
  const body = m.map((r, i) => [rows[i] || `r${i + 1}`, ...r].map(escapeCsvCell).join(','));
  return `${[header, ...body].join('\n')}\n`;
}

/**
 * Serializes any structure instance to its 2-section Adjacency Matrix CSV.
 */
export function exportStructureToAdjacencyCSV(instance, plugin) {
  const exchange = extractCanonicalExchange(instance, plugin);
  const adj = exchange.adjacencyMatrix || [];
  const cols = exchange.colLabels;
  const header = ['node', ...cols].map(escapeCsvCell).join(',');
  const body = adj.map((r, i) => [cols[i] || `v${i + 1}`, ...r].map(escapeCsvCell).join(','));
  return `${[header, ...body].join('\n')}\n`;
}

/**
 * Serializes any structure instance to a compact binary Incidence Matrix word (`110|011`).
 */
export function exportStructureToIncidenceWord(instance, plugin) {
  const exchange = extractCanonicalExchange(instance, plugin);
  const m = exchange.incidenceMatrix || [];
  if (m.length === 0) return '∅';
  return m.map((row) => row.join('')).join('|');
}

/**
 * Attempts to parse an adjacency matrix CSV (square symmetric matrix with numeric entries & zero diagonal).
 */
export function tryParseAdjacencyCSV(rawText) {
  const lines = String(rawText || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'));
  if (lines.length < 2) return null;

  const parsed = lines.map(parseCsvLine);
  const firstRow = parsed[0];
  const hasHeader =
    firstRow.length >= 3 &&
    firstRow[0].toLowerCase() === 'node' &&
    parsed.length === firstRow.length;

  let labels = [];
  let matrixRows = [];

  if (hasHeader) {
    labels = firstRow.slice(1);
    const n = labels.length;
    for (let i = 1; i <= n; i += 1) {
      if (parsed[i].length !== n + 1) return null;
      const nums = parsed[i].slice(1).map(Number);
      if (nums.some((x) => !Number.isFinite(x) || x < 0)) return null;
      matrixRows.push(nums);
    }
  } else {
    const n = parsed.length;
    if (n < 2 || !parsed.every((r) => r.length === n)) return null;
    for (let i = 0; i < n; i += 1) {
      const nums = parsed[i].map(Number);
      if (nums.some((x) => !Number.isFinite(x) || x < 0)) return null;
      matrixRows.push(nums);
    }
    labels = Array.from({ length: n }, (_, i) => `v${i + 1}`);
  }

  // Must be symmetric with zero diagonal and at least one non-zero off-diagonal (or explicit 'node' header)
  const n = matrixRows.length;
  let hasOffDiag = false;
  for (let i = 0; i < n; i += 1) {
    if (matrixRows[i][i] !== 0) return null;
    for (let j = i + 1; j < n; j += 1) {
      if (matrixRows[i][j] !== matrixRows[j][i]) return null;
      if (matrixRows[i][j] > 0) hasOffDiag = true;
    }
  }
  if (!hasHeader && !hasOffDiag) return null;

  return {
    format: 'Adjacency Matrix CSV',
    colLabels: labels,
    adjacencyMatrix: matrixRows,
    incidenceMatrix: adjacencyToIncidence(matrixRows),
  };
}

/**
 * Attempts to parse a labeled incidence CSV (`relation,v1,v2,...` followed by 0/1 rows).
 */
export function tryParseLabeledIncidenceCSV(rawText) {
  const lines = String(rawText || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'));
  if (lines.length < 2) return null;

  const parsed = lines.map(parseCsvLine);
  const header = parsed[0];
  if (header.length < 2) return null;
  const h0 = header[0].toLowerCase();
  if (!['relation', 'edge', 'row', 'step', 'hyperedge'].includes(h0)) return null;

  const colLabels = header.slice(1);
  const rowLabels = [];
  const incidenceMatrix = [];
  for (let i = 1; i < parsed.length; i += 1) {
    if (parsed[i].length !== header.length) return null;
    const bits = parsed[i].slice(1).map((c) => (c === '1' || c === 'true' ? 1 : c === '0' || c === 'false' ? 0 : NaN));
    if (bits.some((b) => Number.isNaN(b))) return null;
    rowLabels.push(parsed[i][0] || `r${i}`);
    incidenceMatrix.push(bits);
  }

  return {
    format: 'Labeled Incidence CSV',
    rowLabels,
    colLabels,
    incidenceMatrix,
    adjacencyMatrix: incidenceToAdjacency(incidenceMatrix),
  };
}

/**
 * Universal Importer: parses Suite Envelope JSON, Adjacency CSV, Labeled Incidence CSV,
 * or delegates to the preferred/registered plugin's native `deserialize()` parser.
 */
export function parseUniversalStructureImport(
  rawText,
  { filename = '', preferredStructureId = null, registry = null } = {}
) {
  if (typeof rawText !== 'string' || !rawText.trim()) {
    throw new Error('Please provide data to import.');
  }
  const trimmed = rawText.trim();

  // 1. Universal Suite Envelope JSON (jordanbunger.info/structure-suite/v1)
  if (trimmed.startsWith('{')) {
    try {
      const obj = JSON.parse(trimmed);
      if (obj?.schema === STRUCTURE_SUITE_SCHEMA && obj.structureId) {
        const targetId =
          registry?.has(obj.structureId)
            ? obj.structureId
            : preferredStructureId || registry?.getDefault()?.id;
        const plugin = registry?.get(targetId);
        if (plugin?.fromCanonicalExchange && obj.exchange) {
          const inst = plugin.fromCanonicalExchange(
            {
              name: obj.name || 'Imported Structure',
              structureId: obj.structureId,
              ...obj.exchange,
              payload: obj.payload,
            },
            { filename }
          );
          return {
            format: 'Structure Suite JSON (v1)',
            instance: normalizeStructureInstance(inst, plugin.id),
            detectedStructureId: obj.structureId,
          };
        }
      }
    } catch {
      // Fall through to other parsers
    }
  }

  const targetPlugin =
    (preferredStructureId ? registry?.get(preferredStructureId) : null) ||
    registry?.getDefault() ||
    null;

  // 2. Adjacency Matrix CSV (with explicit `node,...` header)
  const adjCsv = tryParseAdjacencyCSV(trimmed);
  if (adjCsv && targetPlugin?.fromCanonicalExchange) {
    const inst = targetPlugin.fromCanonicalExchange(
      {
        name: filename ? filename.replace(/\.[^.]+$/, '') : 'Imported Adjacency Graph',
        incidenceMatrix: adjCsv.incidenceMatrix,
        adjacencyMatrix: adjCsv.adjacencyMatrix,
        colLabels: adjCsv.colLabels,
        rowLabels: adjCsv.incidenceMatrix.map((_, i) => `e${i + 1}`),
      },
      { filename }
    );
    return {
      format: adjCsv.format,
      instance: normalizeStructureInstance(inst, targetPlugin.id),
      detectedStructureId: targetPlugin.id,
    };
  }

  // 3. Labeled Incidence CSV (`relation,v1,v2,...`)
  const incCsv = tryParseLabeledIncidenceCSV(trimmed);
  if (incCsv && targetPlugin?.fromCanonicalExchange) {
    const inst = targetPlugin.fromCanonicalExchange(
      {
        name: filename ? filename.replace(/\.[^.]+$/, '') : 'Imported Incidence Table',
        incidenceMatrix: incCsv.incidenceMatrix,
        adjacencyMatrix: incCsv.adjacencyMatrix,
        rowLabels: incCsv.rowLabels,
        colLabels: incCsv.colLabels,
      },
      { filename }
    );
    return {
      format: incCsv.format,
      instance: normalizeStructureInstance(inst, targetPlugin.id),
      detectedStructureId: targetPlugin.id,
    };
  }

  // 4. Delegate to preferred plugin's native deserializer, then any other registered plugin
  const candidates = [];
  if (targetPlugin) candidates.push(targetPlugin);
  if (registry) {
    for (const p of registry.list({ status: 'live' })) {
      if (p !== targetPlugin) candidates.push(p);
    }
  }

  let lastErr = null;
  for (const plugin of candidates) {
    if (typeof plugin.deserialize !== 'function') continue;
    try {
      const res = plugin.deserialize(trimmed, { filename });
      if (res?.instance) {
        return {
          format: res.format || `${plugin.name} Native`,
          instance: normalizeStructureInstance(res.instance, plugin.id),
          detectedStructureId: plugin.id,
          meta: res.meta || null,
        };
      }
    } catch (err) {
      lastErr = err;
    }
  }

  throw lastErr || new Error('Unsupported structure import format.');
}
