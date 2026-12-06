/**
 * Unified Pure-JS 3D Data Structures Registry & Canonical Soundproof IR (P8.1)
 * (Zero DOM / Three.js / Web Audio dependencies — 100% Node unit-testable)
 *
 * Architectural foundation for P8.1–P8.4:
 *   - Pluggable adapter contract separating pure-JS math/invariants/interop/audio IR
 *     from 3D Three.js visualizers (`src/scenes/structures/rendererRegistry.js`).
 *   - Generalized Canonical Soundproof IR (`normalizeSoundproofSpec` / `transposeSoundproofSpec`)
 *     supporting both discrete incidence matrices (M ↔ Mᵀ) and arbitrary weighted/ratio/harmonic
 *     structural audio mappings across future Numbers, Data Cubes, Polytopes, and Geo packs.
 *   - Cross-structure conversion graph supporting direct converters, BFS multi-hop routing,
 *     and canonical exchange fallbacks (incidence / adjacency / tabular).
 */

export const STRUCTURE_SUITE_SCHEMA = 'jordanbunger.info/structure-suite/v1';
export const SOUNDPROOF_IR_SCHEMA = 'jordanbunger.info/soundproof-ir/v1';

export const STRUCTURE_CATEGORIES = Object.freeze([
  {
    id: 'hypergraphs',
    phase: 'P8.1',
    label: 'Hypergraphs & Relations',
    shortLabel: 'Hypergraphs',
    accent: '#ff2a5f',
    symbol: '⬡',
    description: 'T₀ hypergraphs, dual incidence structures, extremal witnesses & combinatorial algebra.',
  },
  {
    id: 'numbers-orders',
    phase: 'P8.2',
    label: 'Numbers, Orders & Sequences',
    shortLabel: 'Numbers & Orders',
    accent: '#38bdf8',
    symbol: 'ℚ',
    description: 'ℤ, ℚ Stern–Brocot/Farey trees, ℝ continua, ℂ Riemann sphere, posets, strings & intervals.',
  },
  {
    id: 'data-cubes',
    phase: 'P8.3',
    label: '3D Data Cubes & Grammar of Graphics',
    shortLabel: 'Data Cubes',
    accent: '#34d399',
    symbol: '▦',
    description: '3-indexed tensors, slice/dice/pivot tables & native 3D Grammar-of-Graphics plotting.',
  },
  {
    id: 'graphs-geometry',
    phase: 'P8.4',
    label: 'Graphs, Trees, Polytopes & Geo',
    shortLabel: 'Polytopes & Geo',
    accent: '#c084fc',
    symbol: '◈',
    description: 'Trees/forests, weighted multigraphs, nD → 3D projected polytopes & geospatial manifolds.',
  },
  {
    id: 'algebra-topology',
    phase: 'P8.6',
    label: 'Algebra, Categories, Curves & Topology',
    shortLabel: 'Algebra & Topology',
    accent: '#f59e0b',
    symbol: '𝒢',
    description: 'Finite groups, rings, Galois fields, categories, elliptic curves, point lattices, simplicial filtrations & manifolds.',
  },
  {
    id: 'combinatorics-designs',
    phase: 'P8.6',
    label: 'Combinatorics, Logic & Optimization',
    shortLabel: 'Combinatorics & Logic',
    accent: '#f43f5e',
    symbol: '⊞',
    description: 'Matroids, Young tableaux, Latin squares, Steiner designs, Boolean/Heyting/FCA lattices, lambda calculus, game theory & LP polytopes.',
  },
  {
    id: 'analysis-compute',
    phase: 'P8.6',
    label: 'Analytic Fields, Automata, Turing & Neural',
    shortLabel: 'Analysis & Compute',
    accent: '#06b6d4',
    symbol: '∫',
    description: 'Complex domain coloring, Fourier spectra, ODE vector fields, DFA/NFA, Petri nets, quantum Bloch circuits, Turing machines & autodiff neural graphs.',
  },
  {
    id: 'stochastic-emergence',
    phase: 'P8.6',
    label: 'Probability, Information & Emergence',
    shortLabel: 'Stochastic & Fractals',
    accent: '#10b981',
    symbol: 'ℙ',
    description: 'Markov chains, Bayesian causal DAGs, Shannon entropy, Hamming codes, cellular automata, L-systems & 3D fractals.',
  },
]);

const VALID_CATEGORY_IDS = new Set(STRUCTURE_CATEGORIES.map((c) => c.id));
const VALID_STATUSES = new Set(['live', 'beta', 'planned']);

/**
 * Normalizes any binary/numeric 2D matrix into a clean rectangular binary (0/1) array.
 */
export function normalizeIncidenceGrid(raw) {
  if (!Array.isArray(raw) || raw.length === 0) return [];
  const maxCols = raw.reduce((m, row) => Math.max(m, Array.isArray(row) ? row.length : 0), 0);
  if (maxCols === 0) return [];
  return raw.map((row) => {
    const out = new Array(maxCols).fill(0);
    if (Array.isArray(row)) {
      for (let j = 0; j < maxCols; j += 1) {
        out[j] = Number(row[j]) > 0 ? 1 : 0;
      }
    }
    return out;
  });
}

/**
 * Projects a Canonical Soundproof IR to a binary incidence matrix M (steps × channels).
 */
export function soundproofSpecToIncidenceMatrix(spec) {
  if (!spec) return [];
  if (Array.isArray(spec.incidenceMatrix) && spec.incidenceMatrix.length > 0) {
    return normalizeIncidenceGrid(spec.incidenceMatrix);
  }
  const steps = Array.isArray(spec.steps) ? spec.steps : [];
  if (steps.length === 0) return [];

  let numChannels = Array.isArray(spec.channels) ? spec.channels.length : 0;
  for (const step of steps) {
    for (const v of step.voices || []) {
      const ch = Number.isInteger(v?.channel) ? v.channel : Number(v?.pitchIndex);
      if (Number.isInteger(ch) && ch + 1 > numChannels) {
        numChannels = ch + 1;
      }
    }
  }
  if (numChannels <= 0) return [];

  return steps.map((step) => {
    const row = new Array(numChannels).fill(0);
    for (const v of step.voices || []) {
      const ch = Number.isInteger(v?.channel) ? v.channel : Number(v?.pitchIndex);
      const weight = v?.weight === undefined ? 1 : Number(v.weight);
      if (Number.isInteger(ch) && ch >= 0 && ch < numChannels && weight > 0) {
        row[ch] = 1;
      }
    }
    return row;
  });
}

/**
 * Validates and normalizes any plugin's Canonical Soundproof IR.
 * Accepts either explicit `steps` + `channels` or a shorthand `incidenceMatrix`.
 */
export function normalizeSoundproofSpec(raw = {}) {
  const input = raw && typeof raw === 'object' ? raw : {};
  const structureId = String(input.structureId || 'unknown');
  const instanceId = String(input.instanceId || 'default');
  const title = String(input.title || 'Canonical Soundproof');
  const axisTimeLabel = String(input.axisTimeLabel || 'Time Steps (Rows)');
  const axisPitchLabel = String(input.axisPitchLabel || 'Pitch Channels (Columns)');
  const dualityTheorem = String(
    input.dualityTheorem || '90° geometric transpose (M ↔ Mᵀ) exchanges rhythmic steps with pitch channels.'
  );
  const transposable = input.transposable !== false;

  let steps = Array.isArray(input.steps) ? input.steps : null;
  let channels = Array.isArray(input.channels) ? input.channels : null;
  const rawMatrix = Array.isArray(input.incidenceMatrix)
    ? normalizeIncidenceGrid(input.incidenceMatrix)
    : null;

  if (!steps && rawMatrix) {
    steps = rawMatrix.map((row, rowIdx) => {
      const voices = [];
      for (let colIdx = 0; colIdx < row.length; colIdx += 1) {
        if (row[colIdx]) {
          voices.push({
            channel: colIdx,
            pitchIndex: colIdx,
            weight: 1,
            label: channels?.[colIdx]?.label || `ch${colIdx + 1}`,
          });
        }
      }
      return {
        index: rowIdx,
        label: input.stepLabels?.[rowIdx] || `s${rowIdx + 1}`,
        durationMult: 1,
        voices,
      };
    });
  }

  const cleanSteps = (steps || []).map((step, idx) => {
    const rawVoices = Array.isArray(step?.voices) ? step.voices : [];
    const voices = rawVoices
      .map((v, vIdx) => {
        const channel = Number.isInteger(v?.channel)
          ? Math.max(0, v.channel)
          : Number.isInteger(v?.pitchIndex)
          ? Math.max(0, v.pitchIndex)
          : vIdx;
        const weight = Number.isFinite(Number(v?.weight))
          ? Math.max(0, Math.min(2, Number(v.weight)))
          : 1;
        const out = {
          channel,
          pitchIndex: Number.isInteger(v?.pitchIndex) ? v.pitchIndex : channel,
          weight,
          label: v?.label ? String(v.label) : undefined,
        };
        if (Number.isFinite(Number(v?.freqRatio)) && Number(v.freqRatio) > 0) {
          out.freqRatio = Number(v.freqRatio);
        }
        if (Number.isFinite(Number(v?.semitoneOffset))) {
          out.semitoneOffset = Number(v.semitoneOffset);
        }
        return out;
      })
      .filter((v) => v.weight > 0);

    const durRaw = Number(step?.durationMult);
    return {
      index: idx,
      label: String(step?.label || `s${idx + 1}`),
      durationMult: Number.isFinite(durRaw) && durRaw > 0 ? Math.max(0.25, Math.min(4, durRaw)) : 1,
      voices,
    };
  });

  // Infer channel count from explicit channels, rawMatrix, or voice indices
  let channelCount = Math.max(
    channels ? channels.length : 0,
    rawMatrix?.[0]?.length || 0
  );
  for (const s of cleanSteps) {
    for (const v of s.voices) {
      if (v.channel + 1 > channelCount) channelCount = v.channel + 1;
    }
  }

  const cleanChannels = Array.from({ length: channelCount }, (_, idx) => {
    const src = channels?.[idx];
    const ch = {
      index: idx,
      label: String(src?.label || input.channelLabels?.[idx] || `c${idx + 1}`),
      pitchIndex: Number.isInteger(src?.pitchIndex) ? src.pitchIndex : idx,
    };
    if (Number.isFinite(Number(src?.freqRatio)) && Number(src.freqRatio) > 0) {
      ch.freqRatio = Number(src.freqRatio);
    }
    if (Number.isFinite(Number(src?.semitoneOffset))) {
      ch.semitoneOffset = Number(src.semitoneOffset);
    }
    return ch;
  });

  const incidenceMatrix =
    rawMatrix ||
    soundproofSpecToIncidenceMatrix({
      steps: cleanSteps,
      channels: cleanChannels,
    });

  return {
    schema: SOUNDPROOF_IR_SCHEMA,
    structureId,
    instanceId,
    title,
    subtitle: input.subtitle ? String(input.subtitle) : '',
    axisTimeLabel,
    axisPitchLabel,
    dualityTheorem,
    transposable,
    channels: cleanChannels,
    steps: cleanSteps,
    incidenceMatrix,
    dualSpec: input.dualSpec ? normalizeSoundproofSpec({ ...input.dualSpec, dualSpec: null }) : null,
    meta: input.meta && typeof input.meta === 'object' ? { ...input.meta } : {},
  };
}

/**
 * Computes the canonical dual Soundproof IR (exchanging time steps & pitch channels,
 * or returning the structure's explicit custom `dualSpec` when provided).
 */
export function transposeSoundproofSpec(spec) {
  const norm = normalizeSoundproofSpec(spec);
  if (norm.dualSpec) {
    return {
      ...norm.dualSpec,
      dualSpec: { ...norm, dualSpec: null },
    };
  }

  const numSteps = norm.steps.length;
  const numChannels = norm.channels.length;
  const transposedChannels = norm.steps.map((s, idx) => ({
    index: idx,
    label: s.label,
    pitchIndex: idx,
  }));

  // Map (oldStep, oldChannel) -> (newStep = oldChannel, newChannel = oldStep)
  const voicesByNewStep = Array.from({ length: numChannels }, () => []);
  norm.steps.forEach((step, oldStepIdx) => {
    for (const v of step.voices) {
      if (v.channel >= 0 && v.channel < numChannels) {
        voicesByNewStep[v.channel].push({
          channel: oldStepIdx,
          pitchIndex: oldStepIdx,
          weight: v.weight,
          label: step.label,
        });
      }
    }
  });

  const transposedSteps = norm.channels.map((ch, newStepIdx) => ({
    index: newStepIdx,
    label: ch.label,
    durationMult: 1,
    voices: voicesByNewStep[newStepIdx],
  }));

  const m = norm.incidenceMatrix;
  const mT =
    m.length === 0 || (m[0]?.length || 0) === 0
      ? []
      : Array.from({ length: m[0].length }, (_, col) =>
          Array.from({ length: m.length }, (_, row) => m[row][col])
        );

  return normalizeSoundproofSpec({
    structureId: norm.structureId,
    instanceId: `${norm.instanceId}-dual`,
    title: `${norm.title} (Dual)`,
    subtitle: norm.subtitle,
    axisTimeLabel: norm.axisPitchLabel,
    axisPitchLabel: norm.axisTimeLabel,
    dualityTheorem: norm.dualityTheorem,
    transposable: norm.transposable,
    channels: transposedChannels,
    steps: transposedSteps,
    incidenceMatrix: mT,
    meta: { ...norm.meta, isTransposed: true },
  });
}

/**
 * Validates a pure-JS Data Structure Plugin against the P8.1 adapter contract.
 * Returns `{ ok: boolean, errors: string[] }`.
 */
export function validateStructurePlugin(plugin) {
  const errors = [];
  if (!plugin || typeof plugin !== 'object') {
    return { ok: false, errors: ['Plugin must be a non-null object.'] };
  }

  if (typeof plugin.id !== 'string' || !/^[a-z0-9][a-z0-9-]{1,39}$/.test(plugin.id)) {
    errors.push('plugin.id must be a lowercase kebab-case slug (2-40 chars).');
  }
  if (typeof plugin.name !== 'string' || !plugin.name.trim()) {
    errors.push('plugin.name must be a non-empty string.');
  }
  if (!VALID_CATEGORY_IDS.has(plugin.category)) {
    errors.push(`plugin.category '${plugin.category}' must be one of: ${[...VALID_CATEGORY_IDS].join(', ')}.`);
  }
  const status = plugin.status || 'live';
  if (!VALID_STATUSES.has(status)) {
    errors.push(`plugin.status '${status}' must be one of: live, beta, planned.`);
  }
  if (typeof plugin.accent !== 'string' || !plugin.accent.trim()) {
    errors.push('plugin.accent must be a CSS color string.');
  }
  if (typeof plugin.summary !== 'string' || !plugin.summary.trim()) {
    errors.push('plugin.summary must be a non-empty string.');
  }

  if (!Array.isArray(plugin.presets) || (status === 'live' && plugin.presets.length === 0)) {
    errors.push('Live plugins must provide at least one preset in plugin.presets.');
  } else {
    const seenPresetIds = new Set();
    for (const preset of plugin.presets) {
      if (!preset?.id || typeof preset.id !== 'string') {
        errors.push('Every preset must have a string id.');
      } else if (seenPresetIds.has(preset.id)) {
        errors.push(`Duplicate preset id '${preset.id}' in plugin '${plugin.id}'.`);
      } else {
        seenPresetIds.add(preset.id);
      }
      if (!preset?.name || typeof preset.name !== 'string') {
        errors.push(`Preset '${preset?.id || '?'}' must have a string name.`);
      }
    }
  }

  const requiredFns = ['createDefault', 'getPreset', 'computeInvariants', 'toSoundproofSpec'];
  for (const fnName of requiredFns) {
    if (typeof plugin[fnName] !== 'function') {
      errors.push(`plugin.${fnName}() must be a function.`);
    }
  }

  if (plugin.toCanonicalExchange && typeof plugin.toCanonicalExchange !== 'function') {
    errors.push('plugin.toCanonicalExchange must be a function when provided.');
  }
  if (plugin.fromCanonicalExchange && typeof plugin.fromCanonicalExchange !== 'function') {
    errors.push('plugin.fromCanonicalExchange must be a function when provided.');
  }

  return { ok: errors.length === 0, errors };
}

/**
 * Normalizes a structure instance record returned by a plugin so every consumer
 * (HUD, URL router, Soundproof IR, Interop) can rely on stable top-level keys.
 */
export function normalizeStructureInstance(raw, structureId = 'unknown') {
  if (!raw || typeof raw !== 'object') {
    throw new Error(`Invalid structure instance for '${structureId}'.`);
  }
  return {
    id: String(raw.id || `${structureId}-instance`),
    structureId: String(raw.structureId || structureId),
    presetId: raw.presetId ? String(raw.presetId) : null,
    name: String(raw.name || 'Untitled Structure'),
    source: String(raw.source || 'preset'),
    data: raw.data !== undefined ? raw.data : raw,
    meta: raw.meta && typeof raw.meta === 'object' ? { ...raw.meta } : {},
  };
}

/**
 * Pluggable Pure-JS Data Structure Registry & Cross-Structure Conversion Graph.
 */
export class StructureRegistry {
  constructor() {
    this._plugins = new Map();
    this._converters = new Map(); // key: `${fromId}->${toId}` -> { fromId, toId, label, description, lossy, convert }
    this._listeners = new Set();
  }

  subscribe(fn) {
    if (typeof fn !== 'function') return () => {};
    this._listeners.add(fn);
    return () => this._listeners.delete(fn);
  }

  _emit() {
    for (const fn of this._listeners) {
      try {
        fn(this);
      } catch {
        // Ignore subscriber errors
      }
    }
  }

  register(plugin) {
    const validation = validateStructurePlugin(plugin);
    if (!validation.ok) {
      throw new Error(
        `Invalid structure plugin '${plugin?.id || 'unknown'}': ${validation.errors.join(' ')}`
      );
    }

    const normalized = {
      version: '1.0.0',
      status: 'live',
      symbol: '◇',
      relatedScenes: [],
      exportFormats: [],
      importFormats: [],
      paramSchema: [],
      ...plugin,
    };

    this._plugins.set(normalized.id, normalized);
    this._emit();
    return normalized;
  }

  unregister(id) {
    const deleted = this._plugins.delete(id);
    if (deleted) {
      for (const [key, conv] of this._converters.entries()) {
        if (conv.fromId === id || conv.toId === id) {
          this._converters.delete(key);
        }
      }
      this._emit();
    }
    return deleted;
  }

  has(id) {
    return this._plugins.has(id);
  }

  get(id) {
    return this._plugins.get(id) || null;
  }

  list({ category = null, status = null } = {}) {
    let items = [...this._plugins.values()];
    if (category) items = items.filter((p) => p.category === category);
    if (status) items = items.filter((p) => p.status === status);
    return items;
  }

  getDefault() {
    return this.get('hypergraph') || this.list({ status: 'live' })[0] || this.list()[0] || null;
  }

  listCategories() {
    return STRUCTURE_CATEGORIES.map((cat) => ({
      ...cat,
      plugins: this.list({ category: cat.id }),
    }));
  }

  /**
   * Instantiates a preset (or default) for a registered structure plugin.
   */
  resolveInstance(structureId, presetId = null, params = null) {
    const plugin = this.get(structureId) || this.getDefault();
    if (!plugin) return null;
    const raw =
      (presetId ? plugin.getPreset(presetId, params) : null) ||
      plugin.createDefault(params);
    return normalizeStructureInstance(raw, plugin.id);
  }

  /**
   * Computes canonical Soundproof IR for any registered instance.
   */
  buildSoundproof(instance, audioParams = null) {
    if (!instance) return null;
    const plugin = this.get(instance.structureId);
    if (!plugin) return null;
    const raw = plugin.toSoundproofSpec(instance, audioParams || {});
    return normalizeSoundproofSpec({
      structureId: plugin.id,
      instanceId: instance.id,
      title: instance.name,
      ...raw,
    });
  }

  /**
   * Registers a directed converter edge `fromId -> toId` in the cross-structure interop graph.
   */
  registerConverter(fromId, toId, { label = '', description = '', lossy = false, convert } = {}) {
    if (!fromId || !toId || fromId === toId) {
      throw new Error('Converter requires two distinct structure IDs.');
    }
    if (typeof convert !== 'function') {
      throw new Error(`Converter ${fromId} -> ${toId} must provide a convert() function.`);
    }
    const key = `${fromId}->${toId}`;
    const entry = {
      fromId,
      toId,
      label: label || `${fromId} → ${toId}`,
      description: description || '',
      lossy: Boolean(lossy),
      convert,
    };
    this._converters.set(key, entry);
    this._emit();
    return entry;
  }

  getDirectConverter(fromId, toId) {
    return this._converters.get(`${fromId}->${toId}`) || null;
  }

  /**
   * Finds shortest conversion path (direct or multi-hop BFS) between two structure types.
   */
  findConversionPath(fromId, toId) {
    if (!fromId || !toId) return null;
    if (fromId === toId) return [];

    const direct = this.getDirectConverter(fromId, toId);
    if (direct) return [direct];

    const queue = [[fromId, []]];
    const visited = new Set([fromId]);

    while (queue.length > 0) {
      const [curr, path] = queue.shift();
      for (const conv of this._converters.values()) {
        if (conv.fromId !== curr || visited.has(conv.toId)) continue;
        const nextPath = [...path, conv];
        if (conv.toId === toId) return nextPath;
        visited.add(conv.toId);
        queue.push([conv.toId, nextPath]);
      }
    }
    return null;
  }

  canConvert(fromId, toId) {
    if (!fromId || !toId) return false;
    if (fromId === toId) return true;
    if (this.findConversionPath(fromId, toId)) return true;
    const src = this.get(fromId);
    const dst = this.get(toId);
    return Boolean(src?.toCanonicalExchange && dst?.fromCanonicalExchange);
  }

  /**
   * Lists all reachable target structure plugins for a given source structure ID.
   */
  listConversionTargets(fromId) {
    const targets = [];
    for (const plugin of this._plugins.values()) {
      if (plugin.id === fromId) continue;
      const path = this.findConversionPath(fromId, plugin.id);
      if (path) {
        targets.push({
          targetId: plugin.id,
          targetName: plugin.name,
          mode: path.length === 1 ? 'direct' : 'multi-hop',
          hops: path.map((c) => `${c.fromId}→${c.toId}`),
          lossy: path.some((c) => c.lossy),
          label: path.length === 1 ? path[0].label : `${fromId} → ${plugin.name}`,
        });
      } else if (this.get(fromId)?.toCanonicalExchange && plugin.fromCanonicalExchange) {
        targets.push({
          targetId: plugin.id,
          targetName: plugin.name,
          mode: 'canonical-exchange',
          hops: [`${fromId}→exchange→${plugin.id}`],
          lossy: true,
          label: `Canonical Exchange → ${plugin.name}`,
        });
      }
    }
    return targets;
  }

  /**
   * Converts an instance from its source structure plugin to `targetId` via:
   *   1. Identity (if same type)
   *   2. Direct or BFS multi-hop registered converter chain
   *   3. Universal Canonical Exchange fallback (`toCanonicalExchange` -> `fromCanonicalExchange`)
   */
  convert(instance, targetId, opts = {}) {
    if (!instance?.structureId) {
      throw new Error('Cannot convert an invalid structure instance.');
    }
    const fromId = instance.structureId;
    const targetPlugin = this.get(targetId);
    if (!targetPlugin) {
      throw new Error(`Target structure '${targetId}' is not registered.`);
    }
    if (fromId === targetId) {
      return {
        instance: normalizeStructureInstance(instance, targetId),
        mode: 'identity',
        hops: [],
        lossy: false,
      };
    }

    const path = this.findConversionPath(fromId, targetId);
    if (path && path.length > 0) {
      let current = instance;
      let lossy = false;
      const hops = [];
      for (const edge of path) {
        current = normalizeStructureInstance(edge.convert(current, opts), edge.toId);
        lossy = lossy || edge.lossy;
        hops.push(`${edge.fromId}→${edge.toId}`);
      }
      return {
        instance: current,
        mode: path.length === 1 ? 'direct' : 'multi-hop',
        hops,
        lossy,
      };
    }

    const sourcePlugin = this.get(fromId);
    if (sourcePlugin?.toCanonicalExchange && targetPlugin.fromCanonicalExchange) {
      const exchange = sourcePlugin.toCanonicalExchange(instance, opts);
      const converted = targetPlugin.fromCanonicalExchange(exchange, opts);
      return {
        instance: normalizeStructureInstance(converted, targetId),
        mode: 'canonical-exchange',
        hops: [`${fromId}→exchange→${targetId}`],
        lossy: true,
      };
    }

    throw new Error(`No conversion path registered from '${fromId}' to '${targetId}'.`);
  }
}

export const structureRegistry = new StructureRegistry();
