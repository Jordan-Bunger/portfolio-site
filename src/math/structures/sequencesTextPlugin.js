/**
 * P8.2 Structure Plugin: Ordered Lists (24+ Sequences + Manual Entry), Arbitrary LIFO Stacks,
 * Live Per-Keystroke Strings & Multi-Language 3D Syntax-Highlighted Code / Arboreal Script DAG
 * (Pure JS — zero DOM / Three.js / Web Audio dependencies)
 */

import { normalizeSoundproofSpec } from '../structureRegistry.js';

export const SEQUENCES_TEXT_PLUGIN_ID = 'sequences-text';

const KEYWORDS_BY_LANG = {
  javascript: new Set([
    'const', 'let', 'var', 'function', 'return', 'if', 'else', 'for', 'while',
    'export', 'import', 'from', 'class', 'new', 'async', 'await', 'true', 'false', 'null', 'switch', 'case',
  ]),
  python: new Set([
    'def', 'return', 'if', 'elif', 'else', 'for', 'in', 'while', 'import', 'from', 'as',
    'class', 'with', 'async', 'await', 'yield', 'True', 'False', 'None', 'and', 'or', 'not', 'try', 'except',
  ]),
  sql: new Set([
    'SELECT', 'FROM', 'WHERE', 'WITH', 'AS', 'GROUP', 'BY', 'ORDER', 'LIMIT', 'JOIN', 'LEFT',
    'INNER', 'ON', 'OVER', 'PARTITION', 'AND', 'OR', 'NOT', 'CASE', 'WHEN', 'THEN', 'END', 'COUNT', 'SUM', 'AVG', 'LAG', 'LEAD',
  ]),
};

/**
 * Multi-language zero-dependency syntax tokenizer (JavaScript, Python, SQL) + lexical depth analyzer.
 */
export function tokenizeCodeSnippet(source = '', language = 'javascript') {
  const lang = KEYWORDS_BY_LANG[language] ? language : 'javascript';
  const kwSet = KEYWORDS_BY_LANG[lang];
  const text = String(source || '');
  const tokens = [];
  const regex =
    lang === 'python'
      ? /(#[^\n]*)|(["'][^"']*["'])|\b(\d+(?:\.\d+)?)\b|\b([A-Za-z_][A-Za-z0-9_]*)\b|([{}()[\];,.:+\-*/=<>!&|@]+)/g
      : lang === 'sql'
      ? /(--[^\n]*)|('[^']*')|\b(\d+(?:\.\d+)?)\b|\b([A-Za-z_][A-Za-z0-9_]*)\b|([{}()[\];,.:+\-*/=<>!&|]+)/g
      : /(\/\/[^\n]*)|(["'`][^"'`]*["'`])|\b(\d+(?:\.\d+)?)\b|\b([A-Za-z_$][A-Za-z0-9_$]*)\b|([{}()[\];,.:+\-*/=<>!&|]+)/g;

  let braceDepth = 0;
  let maxDepth = 0;
  let line = 1;
  let lastIndex = 0;

  let m;
  while ((m = regex.exec(text)) !== null) {
    const gap = text.slice(lastIndex, m.index);
    line += (gap.match(/\n/g) || []).length;
    lastIndex = regex.lastIndex;

    const raw = m[0];
    let kind = 'operator';
    if (m[1]) kind = 'comment';
    else if (m[2]) kind = 'string';
    else if (m[3]) kind = 'number';
    else if (m[4]) {
      const lookup = lang === 'sql' ? raw.toUpperCase() : raw;
      kind = kwSet.has(lookup) ? 'keyword' : 'identifier';
    }

    if (raw.includes('}') || raw.includes(')')) braceDepth = Math.max(0, braceDepth - 1);
    let depth = braceDepth;
    if (lang === 'python') {
      // Infer indentation nesting depth cleanly from current line's leading spaces
      const lineStart = text.lastIndexOf('\n', m.index) + 1;
      const indentMatch = text.slice(lineStart, m.index).match(/^(\s*)/);
      const indentDepth = indentMatch ? Math.floor(indentMatch[1].length / 2) : 0;
      depth = Math.max(depth, indentDepth);
      maxDepth = Math.max(maxDepth, depth);
    }
    if (raw.includes('{') || raw.includes('(')) {
      braceDepth += 1;
      maxDepth = Math.max(maxDepth, braceDepth);
    }

    tokens.push({ index: tokens.length, text: raw, kind, depth, line });
  }

  return { language: lang, tokens, maxDepth, lineCount: line };
}

export function computeShannonEntropy(items = []) {
  if (!items || items.length === 0) return 0;
  const counts = new Map();
  for (const x of items) counts.set(x, (counts.get(x) || 0) + 1);
  const n = items.length;
  let H = 0;
  for (const c of counts.values()) {
    const p = c / n;
    H -= p * Math.log2(p);
  }
  return Number(H.toFixed(3));
}

// --- 24 Curated Mathematical Sequences ---
function generatePrimes(count) {
  const out = [];
  let x = 2;
  while (out.length < count) {
    let ok = true;
    for (let d = 2; d * d <= x; d += 1) {
      if (x % d === 0) {
        ok = false;
        break;
      }
    }
    if (ok) out.push(x);
    x += 1;
  }
  return out;
}

function generateRecaman(count) {
  const out = [0];
  const seen = new Set([0]);
  for (let n = 1; n < count; n += 1) {
    const prev = out[n - 1];
    const back = prev - n;
    const next = back > 0 && !seen.has(back) ? back : prev + n;
    out.push(next);
    seen.add(next);
  }
  return out;
}

function generateCollatz(start = 27, maxLen = 64) {
  const out = [start];
  let x = start;
  while (x > 1 && out.length < maxLen) {
    x = x % 2 === 0 ? x / 2 : 3 * x + 1;
    out.push(x);
  }
  return out;
}

function generateVanEck(count) {
  const out = [0];
  const lastSeen = new Map();
  for (let i = 0; i < count - 1; i += 1) {
    const cur = out[i];
    const next = lastSeen.has(cur) ? i - lastSeen.get(cur) : 0;
    lastSeen.set(cur, i);
    out.push(next);
  }
  return out;
}

function generateSternDiatomic(count) {
  const a = [0, 1];
  for (let n = 2; n < count; n += 1) {
    a[n] = n % 2 === 0 ? a[n / 2] : a[(n - 1) / 2] + a[(n + 1) / 2];
  }
  return a.slice(0, count);
}

function generateHofstadterQ(count) {
  const q = [0, 1, 1];
  for (let n = 3; n <= count; n += 1) {
    q[n] = q[n - q[n - 1]] + q[n - q[n - 2]];
  }
  return q.slice(1, count + 1);
}

function generatePartitions(count) {
  const p = new Array(count).fill(0);
  p[0] = 1;
  for (let k = 1; k < count; k += 1) {
    for (let n = k; n < count; n += 1) p[n] += p[n - k];
  }
  return p;
}

export const CURATED_SEQUENCES = Object.freeze({
  fibonacci: { label: 'Fibonacci (F_n)', gen: (n) => { const a = [1, 1]; while (a.length < n) a.push(a[a.length - 1] + a[a.length - 2]); return a.slice(0, n); } },
  lucas: { label: 'Lucas Numbers (L_n)', gen: (n) => { const a = [2, 1]; while (a.length < n) a.push(a[a.length - 1] + a[a.length - 2]); return a.slice(0, n); } },
  tribonacci: { label: 'Tribonacci (T_n)', gen: (n) => { const a = [0, 1, 1]; while (a.length < n) a.push(a[a.length - 1] + a[a.length - 2] + a[a.length - 3]); return a.slice(0, n); } },
  pell: { label: 'Pell Numbers (P_n)', gen: (n) => { const a = [0, 1]; while (a.length < n) a.push(2 * a[a.length - 1] + a[a.length - 2]); return a.slice(0, n); } },
  padovan: { label: 'Padovan Spiral Sequence', gen: (n) => { const a = [1, 1, 1]; while (a.length < n) a.push(a[a.length - 2] + a[a.length - 3]); return a.slice(0, n); } },
  recaman: { label: 'Recamán’s Acoustic Spiral', gen: (n) => generateRecaman(n) },
  collatz27: { label: 'Collatz Hailstone (n = 27)', gen: (n) => generateCollatz(27, n) },
  collatz97: { label: 'Collatz Hailstone (n = 97)', gen: (n) => generateCollatz(97, n) },
  primes: { label: 'Prime Numbers (p_n)', gen: (n) => generatePrimes(n) },
  primeGaps: { label: 'Prime Gaps (p_{n+1} − p_n)', gen: (n) => { const p = generatePrimes(n + 1); return Array.from({ length: n }, (_, i) => p[i + 1] - p[i]); } },
  triangular: { label: 'Triangular Numbers n(n+1)/2', gen: (n) => Array.from({ length: n }, (_, i) => ((i + 1) * (i + 2)) / 2) },
  squares: { label: 'Perfect Squares (n²)', gen: (n) => Array.from({ length: n }, (_, i) => (i + 1) * (i + 1)) },
  cubes: { label: 'Perfect Cubes (n³)', gen: (n) => Array.from({ length: n }, (_, i) => Math.pow(i + 1, 3)) },
  pentagonal: { label: 'Pentagonal Numbers n(3n−1)/2', gen: (n) => Array.from({ length: n }, (_, i) => ((i + 1) * (3 * (i + 1) - 1)) / 2) },
  tetrahedral: { label: 'Tetrahedral Numbers C(n+2,3)', gen: (n) => Array.from({ length: n }, (_, i) => ((i + 1) * (i + 2) * (i + 3)) / 6) },
  powers2: { label: 'Powers of Two (2^n)', gen: (n) => Array.from({ length: Math.min(n, 30) }, (_, i) => Math.pow(2, i)) },
  catalan: { label: 'Catalan Numbers C_n', gen: (n) => { const a = [1]; for (let k = 0; k < Math.min(n - 1, 16); k += 1) a.push(Math.round((a[k] * 2 * (2 * k + 1)) / (k + 2))); return a; } },
  thueMorse: { label: 'Thue–Morse Fair Sequence', gen: (n) => Array.from({ length: n }, (_, i) => i.toString(2).split('1').length % 2 === 0 ? 1 : 0) },
  stern: { label: 'Stern’s Diatomic Sequence', gen: (n) => generateSternDiatomic(n) },
  vanEck: { label: 'Van Eck Memory Sequence', gen: (n) => generateVanEck(n) },
  hofstadterQ: { label: 'Hofstadter Q-Sequence', gen: (n) => generateHofstadterQ(n) },
  moserDeBruijn: { label: 'Moser–de Bruijn (Base 4)', gen: (n) => Array.from({ length: n }, (_, i) => parseInt(i.toString(2).split('').join('0'), 2) || 0) },
  partitions: { label: 'Integer Partition Numbers p(n)', gen: (n) => generatePartitions(Math.min(n, 32)) },
  sineWave: { label: 'Harmonic Sine Contour', gen: (n) => Array.from({ length: n }, (_, i) => Math.round(50 + 45 * Math.sin((i / Math.max(1, n - 1)) * Math.PI * 4))) },
});

const SAMPLE_JS = `export function soundproof(M) {
  const dual = transpose(M);
  if (M.length === 0) return [];
  return dual.map((row, i) => i + row.length);
}`;

const SAMPLE_PY = `async def consume_clickstream(batch: list[dict]):
    # Stream Kafka events to Firestore & BigQuery
    valid = [ev for ev in batch if ev.get("session_id")]
    if not valid:
        return {"written": 0}
    return {"written": len(valid), "status": "ok"}`;

const SAMPLE_SQL = `WITH sessions AS (
  SELECT session_id, scene_name,
    COUNT(*) OVER (PARTITION BY session_id) AS steps
  FROM portfolio_analytics.clickstream_events
  WHERE DATE(timestamp) >= CURRENT_DATE() - 7
)
SELECT scene_name, AVG(steps) AS avg_depth
FROM sessions GROUP BY scene_name ORDER BY avg_depth DESC LIMIT 10;`;

const MULTI_SCRIPT_DAG = {
  scripts: [
    { id: 'main.js', language: 'javascript', code: `import { SceneManager } from './SceneManager.js';\nexport function boot() { return new SceneManager(); }` },
    { id: 'SceneManager.js', language: 'javascript', code: `export class SceneManager {\n  setScene(s) { this.active = s; }\n}` },
    { id: 'structureRegistry.js', language: 'javascript', code: `export function register(plugin) {\n  return plugin.toSoundproofSpec();\n}` },
    { id: 'analytics.sql', language: 'sql', code: `SELECT scene_name, COUNT(*) FROM events GROUP BY 1 LIMIT 20;` },
  ],
  edges: [
    [0, 1],
    [1, 2],
    [0, 3],
    [2, 3],
  ],
};

const PRESETS = [
  { id: 'code-ast-doc', name: 'JavaScript · 3D Syntax-Highlighted AST (Upload / Edit)', description: 'Live editable & uploadable JS script tokenized into a 3D depth-layered AST.', tags: ['code', 'javascript', 'ast', 'syntax', 'upload'] },
  { id: 'code-python-pipeline', name: 'Python · Async Clickstream Pipeline AST', description: 'Python async data-engineering script syntax-highlighted by indentation depth.', tags: ['code', 'python', 'ast', 'pipeline'] },
  { id: 'code-sql-bigquery', name: 'SQL · BigQuery Window-Function CTE AST', description: 'Standard SQL analytical query rendered in 3D syntax classes.', tags: ['code', 'sql', 'bigquery', 'query'] },
  { id: 'code-multi-dag', name: 'Multi-Script Arboreal Hypergraph (DAG · 4 Files)', description: 'Separate JS & SQL scripts arranged as a 3D branching dependency DAG (foundation for 3D code editor).', tags: ['code', 'dag', 'hypergraph', 'multi-script', 'editor'] },
  { id: 'string-unicode', name: 'String & Character Resonance (Live Per-Keystroke)', description: 'Type any string and hear/see its 3D glyph helix, bigram arcs & Shannon entropy update live.', tags: ['string', 'characters', 'unicode', 'entropy', 'live'] },
  { id: 'lifo-stack', name: 'LIFO Call Stack Tower (Enter Any Depth 1–120)', description: 'Arbitrary-depth 3D call stack with Push ↔ Pop LIFO reversal Soundproofs.', tags: ['stack', 'lifo', 'frames', 'tower'] },
  { id: 'ordered-list', name: 'Ordered Sequences (24+ Curated + Manual Entry)', description: 'Explore 24 classic sequences (Fibonacci, Recamán, Collatz, Primes, Van Eck...) or enter your own.', tags: ['list', 'sequence', 'fibonacci', 'collatz', 'recaman', 'primes'] },
];

function buildStringInstance(str = 'HYPERGRAPH') {
  const clean = String(str ?? '').slice(0, 64) || ' ';
  const chars = [...clean];
  const alphabet = [...new Set(chars)];
  return {
    id: 'string-unicode',
    structureId: SEQUENCES_TEXT_PLUGIN_ID,
    presetId: 'string-unicode',
    name: `String "${clean.slice(0, 22)}${clean.length > 22 ? '…' : ''}"`,
    source: 'preset',
    data: {
      kind: 'string',
      text: clean,
      chars: chars.map((ch, idx) => ({
        index: idx,
        char: ch,
        codePoint: ch.codePointAt(0) || 65,
        alphaIndex: alphabet.indexOf(ch),
      })),
      alphabet,
      entropy: computeShannonEntropy(chars),
      isPalindrome: clean.trim().length > 0 && clean.toLowerCase() === [...clean.toLowerCase()].reverse().join(''),
    },
  };
}

function buildCodeInstance(source, language = 'javascript', title = 'Code AST', presetId = 'code-ast-doc') {
  const parsed = tokenizeCodeSnippet(source, language);
  return {
    id: presetId,
    structureId: SEQUENCES_TEXT_PLUGIN_ID,
    presetId,
    name: `${title} (${parsed.language.toUpperCase()})`,
    source: 'preset',
    data: {
      kind: 'code',
      language: parsed.language,
      source,
      tokens: parsed.tokens.slice(0, 120),
      maxDepth: parsed.maxDepth,
      lineCount: parsed.lineCount,
      entropy: computeShannonEntropy(parsed.tokens.map((t) => t.kind)),
    },
  };
}

function buildMultiDagInstance() {
  const scripts = MULTI_SCRIPT_DAG.scripts.map((s) => ({
    ...s,
    parsed: tokenizeCodeSnippet(s.code, s.language),
  }));
  const totalTokens = scripts.reduce((acc, s) => acc + s.parsed.tokens.length, 0);
  return {
    id: 'code-multi-dag',
    structureId: SEQUENCES_TEXT_PLUGIN_ID,
    presetId: 'code-multi-dag',
    name: `Multi-Script Code DAG (${scripts.length} Files · ${totalTokens} Tokens)`,
    source: 'preset',
    data: {
      kind: 'code-dag',
      scripts,
      edges: MULTI_SCRIPT_DAG.edges,
      totalTokens,
    },
  };
}

function buildStackInstance(rawDepth = 12) {
  const depth = Math.max(1, Math.min(120, Math.round(Number(rawDepth) || 12)));
  const palette = ['#38bdf8', '#818cf8', '#a78bfa', '#34d399', '#fbbf24', '#ff2a5f'];
  const frames = Array.from({ length: depth }, (_, i) => ({
    label: i === depth - 1 ? `frame_${i}() [TOP]` : i === 0 ? 'main() [BASE]' : `frame_${i}()`,
    depth: i,
    accent: palette[i % palette.length],
  }));
  return {
    id: `lifo-stack-${depth}`,
    structureId: SEQUENCES_TEXT_PLUGIN_ID,
    presetId: 'lifo-stack',
    name: `LIFO Stack (${depth} Frames)`,
    source: 'preset',
    data: { kind: 'stack', depth, frames },
  };
}

function buildOrderedListInstance(params = {}) {
  const manual = String(params?.customSequence || '').trim();
  if (manual) {
    const parsedNums = manual
      .split(/[\s,;]+/)
      .map(Number)
      .filter((x) => Number.isFinite(x))
      .slice(0, 120);
    if (parsedNums.length >= 2) {
      return {
        id: 'ordered-list-custom',
        structureId: SEQUENCES_TEXT_PLUGIN_ID,
        presetId: 'ordered-list',
        name: `Custom Sequence (${parsedNums.length} terms)`,
        source: 'preset',
        data: { kind: 'list', seqKey: 'custom', values: parsedNums },
      };
    }
  }

  const seqKey = CURATED_SEQUENCES[params?.sequenceKey] ? params.sequenceKey : 'recaman';
  const length = Math.max(4, Math.min(80, Math.round(Number(params?.sequenceLength) || 28)));
  const def = CURATED_SEQUENCES[seqKey];
  const values = def.gen(length);
  return {
    id: `ordered-list-${seqKey}-${values.length}`,
    structureId: SEQUENCES_TEXT_PLUGIN_ID,
    presetId: 'ordered-list',
    name: `${def.label} (${values.length} terms)`,
    source: 'preset',
    data: { kind: 'list', seqKey, values },
  };
}

export const sequencesTextPlugin = {
  id: SEQUENCES_TEXT_PLUGIN_ID,
  name: 'Lists, Stacks, Strings & Code',
  shortName: 'Lists · Code',
  category: 'numbers-orders',
  version: '2.0.0',
  status: 'live',
  accent: '#34d399',
  symbol: '≡',
  summary:
    'Multi-language 3D syntax-highlighted Code ASTs & Arboreal DAGs (JS/Python/SQL + upload), live per-keystroke Strings, arbitrary-depth LIFO Stacks (1–120), and 24+ curated/custom Ordered Sequences.',
  presets: PRESETS,
  paramSchema: [
    { id: 'customString', label: 'Live String Input', type: 'text', defaultValue: 'HYPERGRAPH' },
    { id: 'stackDepth', label: 'LIFO Stack Depth (1–120)', type: 'number', min: 1, max: 120, step: 1, defaultValue: 12 },
    { id: 'sequenceKey', label: 'Curated Sequence (24)', type: 'select', defaultValue: 'recaman', options: Object.entries(CURATED_SEQUENCES).map(([k, v]) => ({ value: k, label: v.label })) },
    { id: 'sequenceLength', label: 'Sequence Length (4–80)', type: 'range', min: 4, max: 80, step: 1, defaultValue: 28 },
    { id: 'customSequence', label: 'Manual Sequence (CSV/spaces)', type: 'text', defaultValue: '', placeholder: 'e.g. 1, 1, 2, 3, 5, 8, 13, 21' },
    { id: 'codeLanguage', label: 'Syntax Language', type: 'select', defaultValue: 'javascript', options: [{ value: 'javascript', label: 'JavaScript' }, { value: 'python', label: 'Python' }, { value: 'sql', label: 'SQL (BigQuery)' }] },
    { id: 'customCode', label: 'Live Code Editor', type: 'textarea', defaultValue: '' },
  ],
  exportFormats: [
    { id: 'suite-json', label: 'Suite JSON (v1)', ext: 'json', mime: 'application/json' },
    { id: 'csv', label: 'Sequence / Tokens CSV', ext: 'csv', mime: 'text/csv' },
  ],
  importFormats: ['JavaScript / Python / SQL Files', 'Any Plain Text / String', 'Suite JSON v1'],

  getParamSchema(instance) {
    const kind = instance?.data?.kind || 'code';
    if (kind === 'string') {
      return [
        { id: 'customString', label: 'Type Any String (Updates Live Per Keystroke)', type: 'text', defaultValue: 'HYPERGRAPH', placeholder: 'Type to sculpt & hear live…' },
        {
          id: 'stringQuick',
          type: 'actions',
          buttons: [
            { action: 'set-string', arg: 'HYPERGRAPH', label: 'HYPERGRAPH' },
            { action: 'set-string', arg: 'RACECAR', label: 'RACECAR (Pal.)' },
            { action: 'set-string', arg: 'ABRACADABRA', label: 'ABRACADABRA' },
          ],
        },
      ];
    }
    if (kind === 'stack') {
      return [
        { id: 'stackDepth', label: 'Stack Size (1 – 120 Frames)', type: 'number', min: 1, max: 120, step: 1, defaultValue: 12 },
        {
          id: 'stackQuick',
          type: 'actions',
          buttons: [
            { action: 'set-stack', arg: '6', label: '6' },
            { action: 'set-stack', arg: '24', label: '24' },
            { action: 'set-stack', arg: '51', label: '51' },
            { action: 'set-stack', arg: '100', label: '100' },
          ],
        },
      ];
    }
    if (kind === 'list') {
      return [
        this.paramSchema.find((p) => p.id === 'sequenceKey'),
        { id: 'sequenceLength', label: 'Terms (4 – 80)', type: 'range', min: 4, max: 80, step: 1, defaultValue: 28 },
        { id: 'customSequence', label: 'Or Enter Manual Sequence (overrides preset)', type: 'text', defaultValue: '', placeholder: 'e.g. 2, 3, 5, 7, 11, 13, 17, 19, 23' },
      ];
    }
    if (kind === 'code') {
      return [
        this.paramSchema.find((p) => p.id === 'codeLanguage'),
        { id: 'uploadCode', label: 'Upload Real Script (.js · .py · .sql)', type: 'code-upload', accept: '.js,.mjs,.ts,.py,.sql,.json,.txt' },
        { id: 'customCode', label: 'Live Syntax-Highlighted Code Source', type: 'textarea', defaultValue: instance?.data?.source || SAMPLE_JS },
      ];
    }
    return [];
  },

  handleAction(action, arg) {
    if (action === 'set-string') return { params: { customString: String(arg) }, playChime: 523.25 };
    if (action === 'set-stack') return { params: { stackDepth: Number(arg) || 12 }, playChime: 440 };
    if (action === 'upload-code' && arg?.content) {
      const fn = String(arg.filename || '').toLowerCase();
      const lang = fn.endsWith('.py') ? 'python' : fn.endsWith('.sql') ? 'sql' : 'javascript';
      return {
        params: { codeLanguage: lang, customCode: arg.content },
        instance: buildCodeInstance(arg.content, lang, arg.filename || 'Uploaded Script', 'code-ast-doc'),
        playChime: 659.25,
      };
    }
    return null;
  },

  createDefault(params) {
    return buildCodeInstance(params?.customCode || SAMPLE_JS, params?.codeLanguage || 'javascript', 'soundproof.js', 'code-ast-doc');
  },

  getPreset(presetId, params = {}) {
    if (presetId === 'code-ast-doc') {
      const src = params?.customCode?.trim() ? params.customCode : SAMPLE_JS;
      return buildCodeInstance(src, params?.codeLanguage || 'javascript', 'soundproof.js', 'code-ast-doc');
    }
    if (presetId === 'code-python-pipeline') {
      const src = params?.customCode?.trim() ? params.customCode : SAMPLE_PY;
      return buildCodeInstance(src, 'python', 'clickstream_consumer.py', 'code-python-pipeline');
    }
    if (presetId === 'code-sql-bigquery') {
      const src = params?.customCode?.trim() ? params.customCode : SAMPLE_SQL;
      return buildCodeInstance(src, 'sql', 'analytics_funnel.sql', 'code-sql-bigquery');
    }
    if (presetId === 'code-multi-dag') return buildMultiDagInstance();
    if (presetId === 'string-unicode') return buildStringInstance(params?.customString ?? 'HYPERGRAPH');
    if (presetId === 'lifo-stack') return buildStackInstance(params?.stackDepth ?? 12);
    if (presetId === 'ordered-list') return buildOrderedListInstance(params);
    return null;
  },

  computeInvariants(instance) {
    const d = instance?.data || {};
    if (d.kind === 'code-dag') {
      return {
        summary: `${d.scripts.length} scripts · ${d.edges.length} DAG deps · ${d.totalTokens} tokens`,
        items: [
          { key: 'files', label: 'Scripts in DAG', value: String(d.scripts.length), badge: 'Arboreal DAG', tone: 'good', detail: 'Multi-language script modules arranged spatially.' },
          { key: 'deps', label: 'Import Edges', value: String(d.edges.length), badge: 'Acyclic', tone: 'info', detail: 'Directed module dependency links.' },
          { key: 'tokens', label: 'Total AST Tokens', value: String(d.totalTokens), tone: 'accent', detail: 'Combined syntax tokens across all scripts.' },
          { key: 'langs', label: 'Languages', value: [...new Set(d.scripts.map((s) => s.language.toUpperCase()))].join(' · '), tone: 'neutral', detail: 'Polyglot repository graph.' },
        ],
      };
    }

    if (d.kind === 'code') {
      const kinds = new Set((d.tokens || []).map((t) => t.kind));
      return {
        summary: `${d.tokens.length} tokens · ${d.lineCount} lines · max depth ${d.maxDepth}`,
        items: [
          { key: 'tokens', label: 'Token Count', value: String(d.tokens.length), badge: `${d.lineCount} lines`, tone: 'info', detail: 'Lexed source code tokens.' },
          { key: 'depth', label: 'Max AST Depth', value: String(d.maxDepth), badge: (d.language || 'js').toUpperCase(), tone: 'accent', detail: 'Lexical nesting / indentation depth mapped to Z.' },
          { key: 'kinds', label: 'Syntax Classes', value: String(kinds.size), badge: [...kinds].slice(0, 3).join(', '), tone: 'good', detail: 'Distinct syntax categories mapped to colors & pitches.' },
          { key: 'entropy', label: 'Syntax Entropy H', value: `${d.entropy} bits`, tone: 'neutral', detail: 'Shannon entropy over token categories.' },
        ],
      };
    }

    if (d.kind === 'string') {
      return {
        summary: `len ${d.chars.length} · |Σ|=${d.alphabet.length} · H=${d.entropy} bits`,
        items: [
          { key: 'len', label: 'Length |w|', value: String(d.chars.length), badge: d.isPalindrome ? 'Palindrome' : 'Asymmetric', tone: d.isPalindrome ? 'good' : 'info', detail: 'Live character count.' },
          { key: 'sigma', label: 'Alphabet |Σ|', value: String(d.alphabet.length), badge: d.alphabet.slice(0, 8).join(''), tone: 'accent', detail: 'Distinct symbols mapped to pitch strings.' },
          { key: 'entropy', label: 'Shannon Entropy', value: `${d.entropy} bits/ch`, tone: 'good', detail: 'H = −Σ p log₂ p.' },
          { key: 'duality', label: 'Reversal Mirror', value: 'w ↔ wᴿ', tone: 'neutral', detail: 'Self-dual iff w is a palindrome.' },
        ],
      };
    }

    if (d.kind === 'stack') {
      return {
        summary: `LIFO Stack · depth ${d.frames.length}`,
        items: [
          { key: 'depth', label: 'Stack Depth', value: String(d.frames.length), badge: 'LIFO', tone: 'info', detail: 'Active call frames from base to top.' },
          { key: 'complexity', label: 'Push / Pop', value: 'O(1)', badge: 'Constant', tone: 'good', detail: 'Constant-time top frame access.' },
          { key: 'top', label: 'Top Frame', value: d.frames[d.frames.length - 1]?.label || '—', tone: 'accent', detail: 'Next frame popped on unwind.' },
          { key: 'duality', label: 'Order Duality', value: 'Push ↔ Pop', tone: 'neutral', detail: 'Dual Soundproof unwinds stack top-to-bottom.' },
        ],
      };
    }

    const vals = d.values || [];
    const maxV = Math.max(...vals, 1);
    const minV = Math.min(...vals, 0);
    return {
      summary: `Sequence len ${vals.length} · range [${minV}, ${maxV}]`,
      items: [
        { key: 'len', label: 'Terms n', value: String(vals.length), badge: d.seqKey || 'Ordered', tone: 'info', detail: 'Indexed sequence length.' },
        { key: 'range', label: 'Range [min, max]', value: `[${minV}, ${maxV}]`, tone: 'good', detail: 'Minimum and maximum term values.' },
        { key: 'sum', label: 'Partial Sum Σ', value: String(vals.reduce((a, b) => a + b, 0)), tone: 'accent', detail: 'Sum of visible terms.' },
        { key: 'duality', label: 'Time Duality', value: 'Forward ↔ Reverse', tone: 'neutral', detail: 'Index reversal mirrors melody contour.' },
      ],
    };
  },

  toSoundproofSpec(instance) {
    const d = instance?.data || {};
    const tokenKinds = ['keyword', 'identifier', 'operator', 'number', 'string', 'comment'];

    if (d.kind === 'code-dag') {
      const channels = d.scripts.map((s, idx) => ({ index: idx, label: s.id, pitchIndex: idx * 2 }));
      const steps = d.scripts.map((s, idx) => ({
        index: idx,
        label: s.id,
        durationMult: 1.0,
        voices: [
          { channel: idx, pitchIndex: idx * 2, weight: 0.95 },
          ...d.edges
            .filter(([u]) => u === idx)
            .map(([, v]) => ({ channel: v, pitchIndex: v * 2 + 1, weight: 0.55 })),
        ],
      }));
      return normalizeSoundproofSpec({
        structureId: SEQUENCES_TEXT_PLUGIN_ID,
        instanceId: instance.id,
        title: instance.name,
        axisTimeLabel: 'Topological Script Order',
        axisPitchLabel: 'Module Voices & Imports',
        dualityTheorem: 'Reversing DAG edges inverts caller → callee execution order into dependency-first build order.',
        transposable: true,
        channels,
        steps,
      });
    }

    if (d.kind === 'code') {
      const channels = tokenKinds.map((k, idx) => ({ index: idx, label: k, pitchIndex: idx }));
      const toks = (d.tokens || []).slice(0, 16);
      const steps = toks.map((tk, idx) => {
        const ch = Math.max(0, tokenKinds.indexOf(tk.kind));
        return {
          index: idx,
          label: tk.text.slice(0, 8),
          durationMult: tk.kind === 'keyword' ? 1.15 : 0.72,
          voices: [{ channel: ch, pitchIndex: ch + tk.depth, weight: 0.95 }],
        };
      });
      return normalizeSoundproofSpec({
        structureId: SEQUENCES_TEXT_PLUGIN_ID,
        instanceId: instance.id,
        title: instance.name,
        axisTimeLabel: 'Token Stream (Left → Right)',
        axisPitchLabel: 'Syntax Kind + AST Depth',
        dualityTheorem: 'Lexical syntax kind selects channel while AST nesting depth shifts pitch register.',
        transposable: true,
        channels,
        steps,
      });
    }

    if (d.kind === 'string') {
      const alpha = (d.alphabet || []).slice(0, 16);
      const channels = alpha.map((ch, idx) => ({ index: idx, label: ch, pitchIndex: idx }));
      const steps = (d.chars || []).slice(0, 16).map((item, idx) => ({
        index: idx,
        label: item.char,
        durationMult: 0.75,
        voices: [{ channel: item.alphaIndex % Math.max(1, alpha.length), pitchIndex: item.alphaIndex % 12, weight: 0.95 }],
      }));
      return normalizeSoundproofSpec({
        structureId: SEQUENCES_TEXT_PLUGIN_ID,
        instanceId: instance.id,
        title: instance.name,
        axisTimeLabel: 'Character Index i',
        axisPitchLabel: 'Alphabet Symbol Σ',
        dualityTheorem: 'String reversal w ↔ wᴿ mirrors rhythmic sequence; palindromes are acoustically self-dual.',
        transposable: true,
        channels: channels.length ? channels : [{ index: 0, label: '∅', pitchIndex: 0 }],
        steps: steps.length ? steps : [{ index: 0, label: '∅', voices: [{ channel: 0, weight: 0.5 }] }],
      });
    }

    if (d.kind === 'stack') {
      const frames = d.frames || [];
      const maxSteps = Math.min(frames.length, 16);
      const channels = Array.from({ length: maxSteps }, (_, idx) => ({ index: idx, label: `F${idx}`, pitchIndex: idx }));
      const steps = Array.from({ length: maxSteps }, (_, idx) => ({
        index: idx,
        label: `push ${idx}`,
        durationMult: 0.85,
        voices: [{ channel: idx, pitchIndex: idx, weight: 0.95 }],
      }));
      const dualSteps = [...steps].reverse().map((s, idx) => ({
        ...s,
        index: idx,
        label: `pop ${maxSteps - 1 - idx}`,
      }));
      return normalizeSoundproofSpec({
        structureId: SEQUENCES_TEXT_PLUGIN_ID,
        instanceId: instance.id,
        title: instance.name,
        axisTimeLabel: 'Stack Push Order (0 → TOP)',
        axisPitchLabel: 'Frame Depth Register',
        dualityTheorem: 'LIFO duality pairs ascending Push allocation with exact descending Pop stack unwinding.',
        transposable: true,
        channels,
        steps,
        dualSpec: {
          structureId: SEQUENCES_TEXT_PLUGIN_ID,
          instanceId: `${instance.id}-pop`,
          title: `${instance.name} (Pop Unwind)`,
          axisTimeLabel: 'Stack Pop Unwind (TOP → 0)',
          axisPitchLabel: 'Frame Depth Register',
          channels,
          steps: dualSteps,
        },
      });
    }

    const vals = (d.values || []).slice(0, 24);
    const minV = Math.min(...vals, 0);
    const maxV = Math.max(...vals, 1);
    const span = Math.max(1e-6, maxV - minV);
    const numCh = 10;
    const channels = Array.from({ length: numCh }, (_, i) => ({ index: i, label: `R${i + 1}`, pitchIndex: i }));
    const steps = vals.map((v, idx) => {
      const ch = Math.min(numCh - 1, Math.floor(((v - minV) / span) * (numCh - 0.01)));
      return { index: idx, label: `[${idx}]=${v}`, durationMult: 0.72, voices: [{ channel: ch, pitchIndex: ch, weight: 0.92 }] };
    });
    return normalizeSoundproofSpec({
      structureId: SEQUENCES_TEXT_PLUGIN_ID,
      instanceId: instance.id,
      title: instance.name,
      axisTimeLabel: 'Sequence Index i',
      axisPitchLabel: 'Normalized Value Register',
      dualityTheorem: 'Index reversal mirrors melody contour; transpose groups equal-register occurrences into chords.',
      transposable: true,
      channels,
      steps,
    });
  },

  toCanonicalExchange(instance) {
    const spec = this.toSoundproofSpec(instance);
    return {
      name: instance.name,
      structureId: SEQUENCES_TEXT_PLUGIN_ID,
      incidenceMatrix: spec.incidenceMatrix,
      rowLabels: spec.steps.map((s) => s.label),
      colLabels: spec.channels.map((c) => c.label),
      payload: instance.data,
    };
  },

  fromCanonicalExchange(exchange) {
    if (exchange?.payload?.kind) {
      return {
        id: `imp-seq-${exchange.payload.kind}`,
        structureId: SEQUENCES_TEXT_PLUGIN_ID,
        presetId: null,
        name: exchange.name || 'Imported Sequence',
        source: 'imported',
        data: exchange.payload,
      };
    }
    const labels = exchange?.colLabels || ['A', 'B', 'C'];
    return buildStringInstance(labels.join('').slice(0, 16) || 'STRUCT');
  },

  deserialize(rawText, { filename = '' } = {}) {
    const text = String(rawText || '').trim();
    if (!text) throw new Error('Empty text.');
    const fn = filename.toLowerCase();
    if (fn.endsWith('.py') || /\bdef\s+\w+\(/.test(text)) {
      return { format: 'Python Code AST', instance: buildCodeInstance(text, 'python', filename || 'script.py', 'code-python-pipeline') };
    }
    if (fn.endsWith('.sql') || /\bSELECT\b.+\bFROM\b/is.test(text)) {
      return { format: 'SQL Query AST', instance: buildCodeInstance(text, 'sql', filename || 'query.sql', 'code-sql-bigquery') };
    }
    if (text.includes('{') && (text.includes('function') || text.includes('const') || text.includes('return'))) {
      return { format: 'JavaScript Code AST', instance: buildCodeInstance(text, 'javascript', filename || 'script.js', 'code-ast-doc') };
    }
    if (text.length <= 64 && !text.includes('\n')) {
      return { format: 'Plain String', instance: buildStringInstance(text) };
    }
    return { format: 'Document / Code Tokens', instance: buildCodeInstance(text, 'javascript', filename || 'document.txt', 'code-ast-doc') };
  },
};
