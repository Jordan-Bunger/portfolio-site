/**
 * Pure-JS Compound Boolean Query Sieve Parser & Evaluator (Zero eval)
 *
 * Supports compound combinatorial queries over any pool of hypergraphs:
 *   - Logical ops: AND (&&), OR (||), NOT (!), parentheses (...)
 *   - Boolean atoms: Helly, Conformal, Sperner, Linear, Uniform, Connected,
 *                    SelfDual, Konig, Balanced, Acyclic / GYO, PropertyB, UnionClosed
 *   - Numeric fields & comparisons (=, ==, !=, <, <=, >, >=):
 *                    v / |V|, e / |E|, nu, tau, nustar, taustar, gap,
 *                    chi, strongchi, vc, aut / |Aut(H)|, b0, b1, b2, euler, rank
 *
 * Examples:
 *   Helly AND NOT Linear AND (tau > nu)
 *   |Aut(H)| >= 6
 *   NOT Helly AND Sperner AND (b1 > 0)
 */

import { getInvariantsForHypergraph } from './hypergraphInvariants.js';
import { computeUnionClosure } from './hypergraphOps.js';

export const PRESET_BOOLEAN_QUERIES = [
  {
    label: 'Helly & Non-Linear',
    query: 'Helly AND NOT Linear',
  },
  {
    label: 'Helly & Non-Linear & τ>ν',
    query: 'Helly AND NOT Linear AND (tau > nu)',
  },
  {
    label: '|Aut(H)| ≥ 6',
    query: '|Aut(H)| >= 6',
  },
  {
    label: 'Non-Kőnig (τ > ν)',
    query: 'tau > nu',
  },
  {
    label: 'Hollow Nerve (β₁ > 0)',
    query: 'NOT Helly AND (b1 > 0)',
  },
  {
    label: 'Acyclic & Conformal',
    query: 'Acyclic AND Conformal AND (e >= 2)',
  },
  {
    label: 'Property B & Sperner',
    query: 'PropertyB AND Sperner',
  },
];

const BOOL_FIELD_ALIASES = {
  helly: 'helly',
  conformal: 'conformal',
  sperner: 'sperner',
  antichain: 'sperner',
  linear: 'linear',
  uniform: 'uniform',
  connected: 'connected',
  selfdual: 'selfdual',
  konig: 'konig',
  koenig: 'konig',
  balanced: 'balanced',
  acyclic: 'acyclic',
  alphaacyclic: 'acyclic',
  gyo: 'acyclic',
  propertyb: 'propertyb',
  propb: 'propertyb',
  twocolorable: 'propertyb',
  bipartite: 'propertyb',
  unionclosed: 'unionclosed',
};

const NUM_FIELD_ALIASES = {
  v: 'v',
  vertices: 'v',
  e: 'e',
  edges: 'e',
  nu: 'nu',
  matching: 'nu',
  tau: 'tau',
  transversal: 'tau',
  nustar: 'nustar',
  taustar: 'taustar',
  gap: 'gap',
  chi: 'chi',
  weakchi: 'chi',
  strongchi: 'strongchi',
  chis: 'strongchi',
  vc: 'vc',
  vcdim: 'vc',
  aut: 'aut',
  auth: 'aut',
  b0: 'b0',
  beta0: 'b0',
  b1: 'b1',
  beta1: 'b1',
  b2: 'b2',
  beta2: 'b2',
  euler: 'euler',
  chitop: 'euler',
  rank: 'rank',
  maxedge: 'rank',
  minedge: 'minedge',
};

function normalizeIdent(raw) {
  return raw.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function tokenize(input) {
  const src = String(input || '').trim();
  const tokens = [];
  let i = 0;

  while (i < src.length) {
    const ch = src[i];
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }

    // Pipe-wrapped cardinality tokens like |Aut(H)|, |Aut|, |V|, |E|
    if (ch === '|') {
      if (src[i + 1] === '|') {
        tokens.push({ type: 'OR', value: '||' });
        i += 2;
        continue;
      }
      const closeIdx = src.indexOf('|', i + 1);
      if (closeIdx !== -1) {
        const inner = src.slice(i + 1, closeIdx);
        tokens.push({ type: 'IDENT', value: inner, raw: `|${inner}|` });
        i = closeIdx + 1;
        continue;
      }
      throw new Error(`Unclosed '|' at position ${i + 1}`);
    }

    if (ch === '(') {
      tokens.push({ type: 'LPAREN', value: '(' });
      i += 1;
      continue;
    }
    if (ch === ')') {
      tokens.push({ type: 'RPAREN', value: ')' });
      i += 1;
      continue;
    }
    if (ch === '&' && src[i + 1] === '&') {
      tokens.push({ type: 'AND', value: '&&' });
      i += 2;
      continue;
    }
    if (ch === '!' && src[i + 1] === '=') {
      tokens.push({ type: 'COMP', value: '!=' });
      i += 2;
      continue;
    }
    if (ch === '!') {
      tokens.push({ type: 'NOT', value: '!' });
      i += 1;
      continue;
    }
    if (ch === '>' || ch === '<' || ch === '=') {
      const two = src.slice(i, i + 2);
      if (two === '>=' || two === '<=' || two === '==') {
        tokens.push({ type: 'COMP', value: two });
        i += 2;
      } else {
        tokens.push({ type: 'COMP', value: ch });
        i += 1;
      }
      continue;
    }
    if (ch === '≥') {
      tokens.push({ type: 'COMP', value: '>=' });
      i += 1;
      continue;
    }
    if (ch === '≤') {
      tokens.push({ type: 'COMP', value: '<=' });
      i += 1;
      continue;
    }
    if (ch === '≠') {
      tokens.push({ type: 'COMP', value: '!=' });
      i += 1;
      continue;
    }

    // Numeric literal
    if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(src[i + 1] || ''))) {
      let j = i;
      while (j < src.length && /[0-9.]/.test(src[j])) j += 1;
      const numStr = src.slice(i, j);
      const val = Number(numStr);
      if (!Number.isFinite(val)) throw new Error(`Invalid number '${numStr}'`);
      tokens.push({ type: 'NUMBER', value: val });
      i = j;
      continue;
    }

    // Identifier / Keyword (allow Greek ν, τ, χ, β as convenience!)
    if (/[A-Za-z_\u0370-\u03FF]/.test(ch)) {
      let j = i;
      while (j < src.length && /[A-Za-z0-9_\-\u0370-\u03FF*]/.test(src[j])) j += 1;
      const word = src.slice(i, j);
      const upper = word.toUpperCase();
      if (upper === 'AND') tokens.push({ type: 'AND', value: 'AND' });
      else if (upper === 'OR') tokens.push({ type: 'OR', value: 'OR' });
      else if (upper === 'NOT') tokens.push({ type: 'NOT', value: 'NOT' });
      else {
        const mapped = word
          .replace(/ν\*/g, 'nustar')
          .replace(/τ\*/g, 'taustar')
          .replace(/ν/g, 'nu')
          .replace(/τ/g, 'tau')
          .replace(/χ/g, 'chi')
          .replace(/β/g, 'b');
        tokens.push({ type: 'IDENT', value: mapped, raw: word });
      }
      i = j;
      continue;
    }

    throw new Error(`Unexpected character '${ch}' at position ${i + 1}`);
  }

  return tokens;
}

export function parseBooleanQuery(expr) {
  const trimmed = String(expr || '').trim();
  if (!trimmed) {
    return { ok: true, ast: { type: 'CONST', value: true }, error: null };
  }

  try {
    const tokens = tokenize(trimmed);
    let pos = 0;

    const peek = () => tokens[pos] || null;
    const consume = () => tokens[pos++];

    function parseOr() {
      let left = parseAnd();
      while (peek()?.type === 'OR') {
        consume();
        const right = parseAnd();
        left = { type: 'OR', left, right };
      }
      return left;
    }

    function parseAnd() {
      let left = parseNot();
      while (peek()?.type === 'AND') {
        consume();
        const right = parseNot();
        left = { type: 'AND', left, right };
      }
      return left;
    }

    function parseNot() {
      if (peek()?.type === 'NOT') {
        consume();
        return { type: 'NOT', arg: parseNot() };
      }
      return parsePrimary();
    }

    function parseTerm() {
      const tok = peek();
      if (!tok) throw new Error('Unexpected end of query');
      if (tok.type === 'NUMBER') {
        consume();
        return { type: 'NUM', value: tok.value };
      }
      if (tok.type === 'IDENT') {
        consume();
        const key = normalizeIdent(tok.value);
        if (NUM_FIELD_ALIASES[key]) {
          return { type: 'NUM_FIELD', field: NUM_FIELD_ALIASES[key] };
        }
        throw new Error(`Unknown numeric field '${tok.raw || tok.value}'`);
      }
      throw new Error(`Expected field or number, got '${tok.value}'`);
    }

    function parsePrimary() {
      const tok = peek();
      if (!tok) throw new Error('Unexpected end of query');

      if (tok.type === 'LPAREN') {
        consume();
        const inner = parseOr();
        if (peek()?.type !== 'RPAREN') {
          throw new Error("Missing closing ')'");
        }
        consume();
        return inner;
      }

      // Check lookahead: is this a comparison `term COMP term`?
      const next = tokens[pos + 1];
      if ((tok.type === 'IDENT' || tok.type === 'NUMBER') && next?.type === 'COMP') {
        const left = parseTerm();
        const op = consume().value;
        const right = parseTerm();
        return { type: 'COMP', op, left, right };
      }

      if (tok.type === 'IDENT') {
        consume();
        const key = normalizeIdent(tok.value);
        if (BOOL_FIELD_ALIASES[key]) {
          return { type: 'BOOL_FIELD', field: BOOL_FIELD_ALIASES[key] };
        }
        throw new Error(
          `Unknown predicate '${tok.raw || tok.value}'. Try Helly, Conformal, Sperner, Linear, Konig, Acyclic, PropertyB, or comparisons like tau > nu.`
        );
      }

      throw new Error(`Unexpected token '${tok.value}'`);
    }

    const ast = parseOr();
    if (pos < tokens.length) {
      throw new Error(`Unexpected trailing token '${tokens[pos].value}'`);
    }
    return { ok: true, ast, error: null };
  } catch (err) {
    return { ok: false, ast: null, error: err.message || 'Invalid query syntax' };
  }
}

function getNumericValue(field, hg, inv) {
  switch (field) {
    case 'v':
      return hg.numVertices ?? 0;
    case 'e':
      return hg.numEdges ?? 0;
    case 'nu':
      return inv.nu;
    case 'tau':
      return inv.tau;
    case 'nustar':
      return inv.lp.nuStar;
    case 'taustar':
      return inv.lp.tauStar;
    case 'gap':
      return inv.integralityGap;
    case 'chi':
      return inv.weakColoring.value ?? 999;
    case 'strongchi':
      return inv.strongColoring.value;
    case 'vc':
      return inv.vc.value;
    case 'aut':
      return inv.aut.order ?? 1;
    case 'b0':
      return inv.nerve.betti[0];
    case 'b1':
      return inv.nerve.betti[1];
    case 'b2':
      return inv.nerve.betti[2];
    case 'euler':
      return inv.nerve.eulerChar;
    case 'rank': {
      const m = hg.matrix || [];
      return m.length > 0 ? Math.max(...m.map((r) => r.reduce((s, v) => s + v, 0))) : 0;
    }
    case 'minedge': {
      const m = hg.matrix || [];
      return m.length > 0 ? Math.min(...m.map((r) => r.reduce((s, v) => s + v, 0))) : 0;
    }
    default:
      return 0;
  }
}

function getBoolValue(field, hg, inv) {
  const p = hg.properties || {};
  switch (field) {
    case 'helly':
      return Boolean(inv.helly.isHelly);
    case 'conformal':
      return Boolean(inv.conformality.isConformal);
    case 'sperner':
      return Boolean(p.isSperner);
    case 'linear':
      return Boolean(p.isLinear);
    case 'uniform':
      return Boolean(p.isUniform);
    case 'connected':
      return Boolean(p.isConnected);
    case 'selfdual':
      return Boolean(p.isSelfDual);
    case 'konig':
      return Boolean(inv.isKonig);
    case 'balanced':
      return Boolean(inv.balancedness.isBalanced);
    case 'acyclic':
      return Boolean(inv.gyo.isAlphaAcyclic);
    case 'propertyb':
      return Boolean(inv.weakColoring.hasPropertyB);
    case 'unionclosed':
      return computeUnionClosure(hg.matrix || []).alreadyClosed;
    default:
      return false;
  }
}

export function evaluateQueryOnHypergraph(ast, hg) {
  if (!ast) return true;
  const inv = getInvariantsForHypergraph(hg);

  function evalNode(node) {
    switch (node.type) {
      case 'CONST':
        return Boolean(node.value);
      case 'AND':
        return evalNode(node.left) && evalNode(node.right);
      case 'OR':
        return evalNode(node.left) || evalNode(node.right);
      case 'NOT':
        return !evalNode(node.arg);
      case 'BOOL_FIELD':
        return getBoolValue(node.field, hg, inv);
      case 'COMP': {
        const l = node.left.type === 'NUM' ? node.left.value : getNumericValue(node.left.field, hg, inv);
        const r = node.right.type === 'NUM' ? node.right.value : getNumericValue(node.right.field, hg, inv);
        const eps = 1e-6;
        if (node.op === '=' || node.op === '==') return Math.abs(l - r) < eps;
        if (node.op === '!=') return Math.abs(l - r) >= eps;
        if (node.op === '<') return l < r - eps;
        if (node.op === '<=') return l <= r + eps;
        if (node.op === '>') return l > r + eps;
        if (node.op === '>=') return l >= r - eps;
        return false;
      }
      default:
        return false;
    }
  }

  return evalNode(ast);
}

export function filterHypergraphsByQuery(list, expr) {
  const parsed = parseBooleanQuery(expr);
  if (!parsed.ok) {
    return { ok: false, error: parsed.error, matches: [] };
  }
  const matches = (list || []).filter((hg) => evaluateQueryOnHypergraph(parsed.ast, hg));
  return { ok: true, error: null, matches };
}
