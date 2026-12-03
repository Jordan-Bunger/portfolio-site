/**
 * Multi-Format Hypergraph Database Importer, Sanitizer & Preset Library
 *
 * Supported formats:
 * 1. JSON Hypergraph (HyperNetX / XGI / TypeDB-style { edges }, { hyperedges }, or Property Graph { nodes, relationships })
 * 2. hMETIS / PaToH (.hgr): `<numEdges> <numVertices> [fmt]` + 1-indexed vertex lines
 * 3. Edge-List / Incidence CSV/TSV/TXT (auto-detects 2-column `edge_id,vertex_id` tables vs one-edge-per-line)
 * 4. Binary Incidence Matrix CSV or Formal Word (`110|011`)
 * 5. RDF N-Triples / N-Quads (.nt / .nq) lifted into k-ary hyperedges
 */

import {
  createHypergraphRecord,
  normalizeBinaryMatrix,
  reduceMatrixT0,
} from './hypergraphs.js';

export const HYPERGRAPH_DB_PRESETS = [
  {
    id: 'db-typedb-knowledge',
    name: 'TypeDB Knowledge Hypergraph',
    format: 'JSON (TypeDB / HyperNetX)',
    description: 'Entities linked by n-ary engineering & research relations (ownership, deployment, authorship).',
    rawText: JSON.stringify(
      {
        name: 'TypeDB Knowledge Hypergraph',
        edges: {
          'deploy-pipeline': ['Kafka', 'FastAPI', 'CloudRun', 'Firestore', 'BigQuery'],
          'realtime-hotpath': ['ThreeJS', 'FastAPI', 'Kafka', 'Firestore'],
          'analytics-coldpath': ['Kafka', 'PythonWorker', 'BigQuery'],
          'frontend-render': ['ThreeJS', 'GSAP', 'WebAudio', 'Vite'],
          'hypergraph-engine': ['ThreeJS', 'WebAudio', 'Combinatorics', 'Topology'],
          'ci-cd': ['GitHubActions', 'Vite', 'FirebaseHosting', 'CloudRun'],
        },
      },
      null,
      2
    ),
  },
  {
    id: 'db-citation-coauthor',
    name: 'Co-Authorship Citation Graph',
    format: 'hMETIS (.hgr)',
    description: '9 researchers collaborating across 7 multi-author publications (hMETIS standard format).',
    rawText: [
      '7 9',
      '1 2 3',
      '2 3 4 5',
      '1 4 6',
      '5 6 7',
      '3 7 8',
      '6 8 9',
      '1 2 9',
    ].join('\n'),
  },
  {
    id: 'db-microservice-mesh',
    name: 'Microservice Event Mesh',
    format: 'CSV Edge-List',
    description: '10 services coupled across 6 multi-party distributed transactions & Pub/Sub topics.',
    rawText: [
      'auth-gateway, session-store, rate-limiter, audit-log',
      'checkout-api, inventory-svc, payment-svc, ledger-db, audit-log',
      'search-indexer, catalog-db, vector-store, embed-worker',
      'telemetry-ingest, kafka-broker, stream-worker, clickhouse-olap',
      'kafka-broker, stream-worker, firestore-hot, realtime-ui',
      'auth-gateway, checkout-api, realtime-ui',
    ].join('\n'),
  },
  {
    id: 'db-rdf-quads',
    name: 'Semantic RDF N-Quads',
    format: 'RDF N-Quads (.nq)',
    description: 'Subject-Predicate-Object-Context quads lifted into 4-ary semantic hyperedges.',
    rawText: [
      '<Hypergraph> <models> <ManyToMany> <Combinatorics> .',
      '<DualMatrix> <inverts> <TimeAndPitch> <AcousticLoom> .',
      '<AcousticLoom> <visualizes> <DualMatrix> <Topology> .',
      '<ThreeJS> <renders> <AcousticLoom> <Portfolio> .',
      '<Hypergraph> <generalizes> <Graph> <Combinatorics> .',
      '<Portfolio> <hosts> <Hypergraph> <Topology> .',
    ].join('\n'),
  },
];

function cleanToken(tok) {
  return String(tok ?? '')
    .trim()
    .replace(/^["'<]+|["'>]+$/g, '');
}

function buildMatrixFromNamedEdges(namedEdges) {
  const vertexIndex = new Map();
  const vertexLabels = [];
  const edgeLabels = [];
  const rawRows = [];

  for (let i = 0; i < namedEdges.length; i += 1) {
    const item = namedEdges[i];
    const verts = [...new Set((item.vertices || []).map(cleanToken).filter(Boolean))];
    if (verts.length === 0) continue;
    edgeLabels.push(cleanToken(item.label) || `e${edgeLabels.length + 1}`);
    const idxs = [];
    for (const v of verts) {
      if (!vertexIndex.has(v)) {
        vertexIndex.set(v, vertexLabels.length);
        vertexLabels.push(v);
      }
      idxs.push(vertexIndex.get(v));
    }
    rawRows.push(idxs);
  }

  const numCols = vertexLabels.length;
  const matrix = rawRows.map((idxs) => {
    const row = new Array(numCols).fill(0);
    for (const idx of idxs) row[idx] = 1;
    return row;
  });

  return { matrix, vertexLabels, edgeLabels };
}

function tryParseFormalWord(text) {
  const compact = text.trim().replace(/\s+/g, '');
  if (!compact) return null;
  if (compact === '∅' || compact.toLowerCase() === 'empty') {
    return {
      format: 'Formal Word',
      matrix: [],
      vertexLabels: [],
      edgeLabels: [],
    };
  }
  if (/^[01|]+$/.test(compact)) {
    const parts = compact.split('|').filter(Boolean);
    if (parts.length > 0) {
      const matrix = normalizeBinaryMatrix(
        parts.map((p) => p.split('').map((ch) => (ch === '1' ? 1 : 0)))
      );
      const numV = matrix[0]?.length || 0;
      return {
        format: 'Formal Word',
        matrix,
        vertexLabels: Array.from({ length: numV }, (_, i) => String(i + 1)),
        edgeLabels: Array.from({ length: matrix.length }, (_, i) => `e${i + 1}`),
      };
    }
  }
  return null;
}

function tryParseJSON(text) {
  const trimmed = text.trim();
  if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) return null;
  const parsed = JSON.parse(trimmed);

  // Format A: Array of hyperedges [[v1, v2], ...] or binary matrix [[1,1,0],[0,1,1]]
  if (Array.isArray(parsed)) {
    if (
      parsed.length > 0 &&
      parsed.every(
        (row) => Array.isArray(row) && row.every((cell) => cell === 0 || cell === 1 || typeof cell === 'boolean')
      )
    ) {
      const matrix = normalizeBinaryMatrix(parsed);
      return {
        format: 'JSON Binary Matrix',
        name: null,
        matrix,
        vertexLabels: Array.from({ length: matrix[0]?.length || 0 }, (_, i) => String(i + 1)),
        edgeLabels: Array.from({ length: matrix.length }, (_, i) => `e${i + 1}`),
      };
    }
    const namedEdges = parsed.map((row, idx) =>
      Array.isArray(row)
        ? { label: `e${idx + 1}`, vertices: row }
        : {
            label: row?.id || row?.name || row?.label || `e${idx + 1}`,
            vertices: row?.vertices || row?.nodes || row?.members || [],
          }
    );
    return {
      format: 'JSON Hyperedge List',
      name: null,
      ...buildMatrixFromNamedEdges(namedEdges),
    };
  }

  // Format B: Object with `edges` map (HyperNetX / XGI / TypeDB) or `hyperedges`
  const name = typeof parsed.name === 'string' ? parsed.name : null;

  if (parsed.edges && !Array.isArray(parsed.edges) && typeof parsed.edges === 'object') {
    const namedEdges = Object.entries(parsed.edges).map(([label, verts]) => ({
      label,
      vertices: Array.isArray(verts) ? verts : Object.keys(verts || {}),
    }));
    return {
      format: 'JSON (HyperNetX / XGI)',
      name,
      ...buildMatrixFromNamedEdges(namedEdges),
    };
  }

  const edgeArray = parsed.hyperedges || (Array.isArray(parsed.edges) ? parsed.edges : null);
  if (Array.isArray(edgeArray)) {
    const namedEdges = edgeArray.map((item, idx) => {
      if (Array.isArray(item)) {
        return { label: `e${idx + 1}`, vertices: item };
      }
      if (item && typeof item === 'object') {
        const verts =
          item.vertices ||
          item.nodes ||
          item.members ||
          item.elements ||
          (item.source !== undefined && item.target !== undefined
            ? [item.source, item.target]
            : []);
        return {
          label: item.id || item.name || item.label || item.type || `e${idx + 1}`,
          vertices: verts,
        };
      }
      return { label: `e${idx + 1}`, vertices: [] };
    });
    return {
      format: 'JSON Hypergraph',
      name,
      ...buildMatrixFromNamedEdges(namedEdges),
    };
  }

  // Format C: Property Graph JSON { nodes: [...], relationships/links: [...] }
  const rels = parsed.relationships || parsed.links;
  if (Array.isArray(rels)) {
    const nodeNameById = new Map();
    if (Array.isArray(parsed.nodes)) {
      for (const n of parsed.nodes) {
        const id = n?.id ?? n?.name;
        if (id !== undefined) {
          nodeNameById.set(String(id), String(n.label || n.name || id));
        }
      }
    }
    const namedEdges = rels.map((r, idx) => {
      const verts = [];
      if (r.startNode !== undefined) verts.push(nodeNameById.get(String(r.startNode)) || String(r.startNode));
      if (r.endNode !== undefined) verts.push(nodeNameById.get(String(r.endNode)) || String(r.endNode));
      if (r.source !== undefined) verts.push(nodeNameById.get(String(r.source)) || String(r.source));
      if (r.target !== undefined) verts.push(nodeNameById.get(String(r.target)) || String(r.target));
      if (Array.isArray(r.participants)) {
        for (const p of r.participants) verts.push(nodeNameById.get(String(p)) || String(p));
      }
      return {
        label: r.type || r.label || r.id || `rel_${idx + 1}`,
        vertices: verts,
      };
    });
    return {
      format: 'Property Graph JSON',
      name,
      ...buildMatrixFromNamedEdges(namedEdges),
    };
  }

  return null;
}

function tryParseRDF(text) {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'));
  if (lines.length === 0) return null;

  const looksLikeRDF = lines.every((l) => l.endsWith('.') && l.includes('<') && l.includes('>'));
  if (!looksLikeRDF) return null;

  const namedEdges = lines.map((line, idx) => {
    const body = line.replace(/\.\s*$/, '');
    const tokens = body.match(/<[^>]+>|"[^"]+"|\S+/g) || [];
    const cleaned = tokens.map(cleanToken).filter(Boolean);
    const label = cleaned[1] ? `${cleaned[1]}_${idx + 1}` : `quad_${idx + 1}`;
    // Lift subject, object, (and optional graph context) as vertices, with predicate as relation label
    const verts =
      cleaned.length >= 4
        ? [cleaned[0], cleaned[2], cleaned[3]]
        : cleaned.length === 3
        ? [cleaned[0], cleaned[2]]
        : cleaned;
    return { label, vertices: verts };
  });

  return {
    format: 'RDF N-Triples / N-Quads',
    name: null,
    ...buildMatrixFromNamedEdges(namedEdges),
  };
}

function tryParseHMetis(text, filename = '') {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('%') && !l.startsWith('#'));
  if (lines.length < 2) return null;

  const headerParts = lines[0].split(/\s+/).map(Number);
  const isHgrExt = filename.toLowerCase().endsWith('.hgr');
  if (
    headerParts.length >= 2 &&
    headerParts.length <= 3 &&
    headerParts.every((n) => Number.isInteger(n) && n >= 0)
  ) {
    const [numEdges, numVertices, fmt = 0] = headerParts;
    const hasEdgeWeights = fmt === 1 || fmt === 11;
    const edgeLines = lines.slice(1, 1 + numEdges);
    const allNumeric = edgeLines.every((l) =>
      l.split(/\s+/).every((tok) => /^\d+$/.test(tok))
    );

    if (allNumeric && (isHgrExt || edgeLines.length === numEdges)) {
      const matrix = edgeLines.map((line) => {
        const nums = line.split(/\s+/).map(Number);
        const verts = hasEdgeWeights ? nums.slice(1) : nums;
        const row = new Array(numVertices).fill(0);
        for (const v of verts) {
          if (v >= 1 && v <= numVertices) row[v - 1] = 1;
        }
        return row;
      });
      return {
        format: 'hMETIS (.hgr)',
        name: null,
        matrix,
        vertexLabels: Array.from({ length: numVertices }, (_, i) => `v${i + 1}`),
        edgeLabels: Array.from({ length: matrix.length }, (_, i) => `e${i + 1}`),
      };
    }
  }
  return null;
}

function parseDelimitedText(text) {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#') && !l.startsWith('//'));

  if (lines.length === 0) {
    throw new Error('Input is empty.');
  }

  const delimiter = lines[0].includes('\t')
    ? '\t'
    : lines[0].includes(',')
    ? ','
    : /\s+/;
  const rows = lines.map((line) =>
    line
      .split(delimiter)
      .map(cleanToken)
      .filter((t) => t.length > 0)
  );

  // Check if binary incidence matrix (all cells 0 or 1, uniform width >= 1)
  const isBinary =
    rows.length > 0 &&
    rows.every((r) => r.length > 0 && r.every((cell) => cell === '0' || cell === '1'));
  if (isBinary) {
    const matrix = normalizeBinaryMatrix(rows.map((r) => r.map((c) => Number(c))));
    return {
      format: 'Binary Incidence Matrix',
      name: null,
      matrix,
      vertexLabels: Array.from({ length: matrix[0]?.length || 0 }, (_, i) => String(i + 1)),
      edgeLabels: Array.from({ length: matrix.length }, (_, i) => `e${i + 1}`),
    };
  }

  // Check if 2-column incidence table (edge_id, vertex_id) with repeated edge IDs or header
  const allTwoCols = rows.length >= 2 && rows.every((r) => r.length === 2);
  if (allTwoCols) {
    const firstLower = rows[0].map((s) => s.toLowerCase());
    const hasHeader =
      firstLower[0].includes('edge') ||
      firstLower[0].includes('group') ||
      firstLower[1].includes('vert') ||
      firstLower[1].includes('node');
    const dataRows = hasHeader ? rows.slice(1) : rows;
    const edgeKeys = dataRows.map((r) => r[0]);
    const uniqueEdgeCount = new Set(edgeKeys).size;

    if (hasHeader || uniqueEdgeCount < dataRows.length) {
      const grouped = new Map();
      for (const [edgeId, vertId] of dataRows) {
        if (!grouped.has(edgeId)) grouped.set(edgeId, []);
        grouped.get(edgeId).push(vertId);
      }
      const namedEdges = [...grouped.entries()].map(([label, vertices]) => ({
        label,
        vertices,
      }));
      return {
        format: 'Incidence Table (edge, vertex)',
        name: null,
        ...buildMatrixFromNamedEdges(namedEdges),
      };
    }
  }

  // Default: One hyperedge per line (optional `edgeLabel: v1, v2, v3` syntax)
  const namedEdges = lines.map((line, idx) => {
    let label = `e${idx + 1}`;
    let rest = line;
    const colonIdx = line.indexOf(':');
    if (colonIdx > 0 && colonIdx < line.length - 1) {
      label = cleanToken(line.slice(0, colonIdx)) || label;
      rest = line.slice(colonIdx + 1);
    }
    const verts = rest
      .split(/[,\t;\s]+/)
      .map(cleanToken)
      .filter(Boolean);
    return { label, vertices: verts };
  });

  return {
    format: 'Edge-List Text / CSV',
    name: null,
    ...buildMatrixFromNamedEdges(namedEdges),
  };
}

/**
 * Parses arbitrary hypergraph database text into BOTH Raw and T_0-Quotient records,
 * with full sanitization stats (twin classes, duplicate edge multiplicities, isolated vertices).
 */
export function parseHypergraphDatabase(rawText, { filename = '', nameOverride = '' } = {}) {
  if (typeof rawText !== 'string' || !rawText.trim()) {
    throw new Error('Please provide hypergraph data to parse.');
  }

  const parsed =
    tryParseFormalWord(rawText) ||
    tryParseJSON(rawText) ||
    tryParseRDF(rawText) ||
    tryParseHMetis(rawText, filename) ||
    parseDelimitedText(rawText);

  if (!parsed) {
    throw new Error('Unsupported hypergraph format.');
  }

  const rawMatrix = normalizeBinaryMatrix(parsed.matrix);
  const rawNumEdges = rawMatrix.length;
  const rawNumVertices = rawNumEdges > 0 ? rawMatrix[0].length : parsed.vertexLabels.length;

  // Hard sanity cap so browser rendering stays responsive on huge files
  const MAX_EDGES = 120;
  const MAX_VERTICES = 120;
  const truncated = rawNumEdges > MAX_EDGES || rawNumVertices > MAX_VERTICES;
  const cappedMatrix = rawMatrix
    .slice(0, MAX_EDGES)
    .map((row) => row.slice(0, MAX_VERTICES));
  const cappedVertexLabels = (parsed.vertexLabels || []).slice(0, MAX_VERTICES);
  const cappedEdgeLabels = (parsed.edgeLabels || []).slice(0, MAX_EDGES);

  const baseName =
    nameOverride ||
    parsed.name ||
    (filename ? filename.replace(/\.[^.]+$/, '') : `Imported ${parsed.format}`);

  // Compute T_0 quotient (strip empty, dedupe edges, collapse twin vertices)
  const t0 = reduceMatrixT0(cappedMatrix, {
    stripEmpty: true,
    dedupeEdges: true,
    collapseTwins: true,
  });

  const t0VertexLabels = t0.vertexGroups.map((grp) => {
    const names = grp.map((idx) => cappedVertexLabels[idx] || `v${idx + 1}`);
    return names.length === 1 ? names[0] : `${names[0]} (+${names.length - 1} twins)`;
  });
  const t0EdgeLabels = t0.edgeGroups.map((grp) => {
    const names = grp.map((idx) => cappedEdgeLabels[idx] || `e${idx + 1}`);
    return names.length === 1 ? names[0] : `${names[0]} (×${names.length})`;
  });

  const stats = {
    format: parsed.format,
    rawVertices: rawNumVertices,
    rawEdges: rawNumEdges,
    t0Vertices: t0.matrix[0]?.length || 0,
    t0Edges: t0.matrix.length,
    collapsedTwinClasses: t0.vertexGroups.filter((g) => g.length > 1).length,
    duplicateEdgeGroups: t0.edgeGroups.filter((g) => g.length > 1).length,
    truncated,
  };

  const slug = baseName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 28);

  const rawRecord = createHypergraphRecord({
    id: `db-raw-${slug || 'upload'}`,
    name: baseName,
    matrix: cappedMatrix,
    source: 'database',
    vertexLabels: cappedVertexLabels,
    edgeLabels: cappedEdgeLabels,
    canonicalize: false,
    meta: { ...stats, mode: 'raw' },
  });

  const t0Record = createHypergraphRecord({
    id: `db-t0-${slug || 'upload'}`,
    name: `${baseName} (T₀ Quotient)`,
    matrix: t0.matrix,
    source: 'database',
    vertexLabels: t0VertexLabels,
    edgeLabels: t0EdgeLabels,
    canonicalize: false,
    meta: { ...stats, mode: 't0' },
  });

  return {
    name: baseName,
    stats,
    rawRecord,
    t0Record,
  };
}
