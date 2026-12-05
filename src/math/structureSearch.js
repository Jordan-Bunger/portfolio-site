/**
 * Pure-JS Plain-Text & Boolean Structure Search Engine (P8.2)
 *
 * Searches across all registered plugins and their presets using:
 *   - Plain-text substring & keyword matching
 *   - Boolean expressions with AND, OR, NOT (zero eval!)
 *   - Direct numeric/complex literal detection (e.g. "51", "-12", "3/4", "3+4i")
 *     offering a 1-click jump straight into the Infinite Number Line Hub!
 */

const NUMBER_LITERAL_RE =
  /^[+-]?(?:\d+(?:\.\d+)?|\d+\/\d+)(?:\s*[+-]\s*\d*(?:\.\d+)?i)?$|^[+-]?\d*(?:\.\d+)?i$/i;

export function looksLikeNumberQuery(raw) {
  const s = String(raw || '').trim();
  if (!s) return false;
  if (/^(pi|π|e|phi|φ|tau|τ|sqrt2|√2)$/i.test(s)) return true;
  return NUMBER_LITERAL_RE.test(s);
}

function tokenizeBooleanSearch(query) {
  const raw = String(query || '').trim();
  if (!raw) return [];
  const tokens = [];
  const re = /"([^"]+)"|\b(AND|OR|NOT)\b|\(|\)|([^\s()]+)/gi;
  let m;
  while ((m = re.exec(raw)) !== null) {
    if (m[1]) tokens.push({ type: 'TERM', value: m[1].toLowerCase() });
    else if (m[2]) tokens.push({ type: m[2].toUpperCase(), value: m[2].toUpperCase() });
    else if (m[0] === '(') tokens.push({ type: 'LPAREN', value: '(' });
    else if (m[0] === ')') tokens.push({ type: 'RPAREN', value: ')' });
    else if (m[3]) tokens.push({ type: 'TERM', value: m[3].toLowerCase() });
  }
  return tokens;
}

/**
 * Evaluates a Boolean or plain-text query against a haystack string (implicit AND between adjacent terms).
 */
export function matchesStructureSearch(haystack, query) {
  const tokens = tokenizeBooleanSearch(query);
  if (tokens.length === 0) return true;
  const text = String(haystack || '').toLowerCase();
  let pos = 0;

  const peek = () => tokens[pos] || null;
  const consume = () => tokens[pos++];

  function parseOr() {
    let left = parseAnd();
    while (peek()?.type === 'OR') {
      consume();
      const right = parseAnd();
      left = left || right;
    }
    return left;
  }

  function parseAnd() {
    let left = parseNot();
    while (peek() && peek().type !== 'OR' && peek().type !== 'RPAREN') {
      if (peek().type === 'AND') consume();
      const right = parseNot();
      left = left && right;
    }
    return left;
  }

  function parseNot() {
    if (peek()?.type === 'NOT') {
      consume();
      return !parseNot();
    }
    if (peek()?.type === 'LPAREN') {
      consume();
      const val = parseOr();
      if (peek()?.type === 'RPAREN') consume();
      return val;
    }
    const tok = consume();
    if (!tok) return true;
    return text.includes(tok.value);
  }

  return Boolean(parseOr());
}

/**
 * Searches all registered live plugins and their curated presets.
 * Returns ranked matches plus an optional quick-action for direct number inspection.
 */
export function searchRegisteredStructures(registry, rawQuery, { limit = 10 } = {}) {
  const query = String(rawQuery || '').trim();
  if (!query || !registry) return { results: [], numberShortcut: null };

  const numberShortcut =
    looksLikeNumberQuery(query) && registry.has('numbers')
      ? {
          kind: 'number-hub',
          structureId: 'numbers',
          presetId: 'number-line-hub',
          params: { focusValue: query },
          label: `Inspect ${query} on Infinite Number Line Hub`,
          badge: 'NUMBER HUB',
        }
      : null;

  const matches = [];
  for (const plugin of registry.list({ status: 'live' })) {
    for (const preset of plugin.presets || []) {
      const haystack = [
        plugin.id,
        plugin.name,
        plugin.shortName || '',
        plugin.category,
        plugin.summary,
        preset.id,
        preset.name,
        preset.description || '',
        ...(preset.tags || []),
      ].join(' ');

      if (matchesStructureSearch(haystack, query)) {
        const lowerQ = query.toLowerCase();
        const titleHit = preset.name.toLowerCase().includes(lowerQ) ? 2 : 0;
        const pluginHit = plugin.name.toLowerCase().includes(lowerQ) ? 1 : 0;
        matches.push({
          kind: 'preset',
          structureId: plugin.id,
          structureName: plugin.shortName || plugin.name,
          symbol: plugin.symbol || '◇',
          accent: plugin.accent,
          presetId: preset.id,
          label: preset.name,
          description: preset.description || '',
          score: titleHit + pluginHit,
        });
      }
    }
  }

  matches.sort((a, b) => b.score - a.score);
  return {
    results: matches.slice(0, limit),
    numberShortcut,
  };
}
