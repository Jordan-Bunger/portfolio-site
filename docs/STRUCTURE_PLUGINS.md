# P8 Data Structure Plugin Authoring Contract

This guide documents the pluggable **Unified 3D Data Structures Registry** (`P8.1`) so parallel worktrees (`P8.2` Numbers/Orders/Sequences/Text, `P8.3` 3D Data Cubes & Grammar of Graphics, `P8.4` Trees/Graphs/Polytopes/Geographies) can drop in new structure families with **minimal shared-file edits** and **zero regressions**.

---

## Architecture: Strict Pure-JS / Three.js Split

To keep `npm run test:math` 100% WebGL- and DOM-free, every structure pack is split into two thin layers:

1. **Pure-JS Math, Soundproof IR & Interop Plugin** (`src/math/structures/<pack>Plugin.js`)
   - **Zero** imports from `three`, `window`, or `document`.
   - Registered in **1 line** in [`src/math/structures/index.js`](../src/math/structures/index.js).
2. **Three.js 3D Renderer Adapter** (`src/scenes/structures/<pack>Renderer.js`)
   - Builds and animates the Three.js `THREE.Group` for instances of that plugin.
   - Registered in **1 line** in [`src/scenes/structures/index.js`](../src/scenes/structures/index.js).
   - *(Optional during early prototyping: if omitted, `StructuresScene` automatically renders a procedural 3D voxel lattice from the plugin's Canonical Soundproof IR via `buildFallbackStructureModel`.)*

---

## 1. Pure-JS Plugin Contract (`validateStructurePlugin`)

Register your plugin via `structureRegistry.register(myPlugin)` in [`src/math/structures/index.js`](../src/math/structures/index.js).

```js
export const myStructurePlugin = {
  // Required metadata
  id: 'rational-tree',                // lowercase kebab-case slug (2-40 chars)
  name: 'Stern–Brocot & Farey Trees', // display title
  shortName: 'Rationals ℚ',           // compact switcher pill label
  category: 'numbers-orders',         // 'hypergraphs' | 'numbers-orders' | 'data-cubes' | 'graphs-geometry'
  version: '1.0.0',
  status: 'live',                     // 'live' | 'beta' | 'planned'
  accent: '#38bdf8',                  // CSS accent color
  symbol: 'ℚ',                        // 1-2 char mathematical glyph
  summary: 'Parametric mediant trees and just-intonation rational intervals in 3D.',

  // Curated presets (>= 1 required for live plugins)
  presets: [
    { id: 'farey-f5', name: 'Farey Sequence F₅', description: 'All reduced fractions with denominator ≤ 5.' },
  ],

  // Optional declarative controls rendered automatically by StructuresHUD
  paramSchema: [
    {
      id: 'depth',
      label: 'Tree Depth',
      type: 'select',
      defaultValue: '4',
      options: [{ value: '3', label: 'Depth 3' }, { value: '4', label: 'Depth 4' }],
    },
  ],

  // Required factory & preset hooks
  createDefault(params) {
    return {
      id: 'farey-f5',
      structureId: 'rational-tree',
      presetId: 'farey-f5',
      name: 'Farey Sequence F₅',
      source: 'preset',
      data: { /* your domain model */ },
      meta: {},
    };
  },

  getPreset(presetId, params) {
    // Return instance for presetId, or null to fall back to createDefault()
  },

  // Required invariant inspector hook
  computeInvariants(instance) {
    return {
      summary: '11 fractions · max denominator 5',
      items: [
        {
          key: 'cardinality',
          label: 'Count |Fₙ|',
          value: '11',
          badge: 'Coprime',
          tone: 'good', // 'neutral' | 'good' | 'warn' | 'info' | 'accent'
          detail: 'Euler totient sum 1 + Σ φ(k).',
          witnessKey: null, // optional clickable 3D witness highlight key
        },
      ],
    };
  },

  // Required Canonical Soundproof IR hook
  toSoundproofSpec(instance, audioParams) {
    return {
      structureId: 'rational-tree',
      instanceId: instance.id,
      title: instance.name,
      axisTimeLabel: 'Mediant Depth Steps',
      axisPitchLabel: 'Exact Just Ratios (p/q)',
      dualityTheorem: 'Reciprocal inversion p/q ↔ q/p mirrors pitch above/below root.',
      transposable: true,
      channels: [
        { index: 0, label: '1/1', freqRatio: 1 },
        { index: 1, label: '5/4', freqRatio: 5 / 4 },
        { index: 2, label: '3/2', freqRatio: 3 / 2 },
      ],
      steps: [
        { index: 0, label: 'd=1', durationMult: 1, voices: [{ channel: 0, weight: 1 }, { channel: 2, weight: 0.9 }] },
        { index: 1, label: 'd=2', durationMult: 1, voices: [{ channel: 1, weight: 1 }] },
      ],
    };
  },

  // Optional Universal Interop hooks (enables Suite JSON v1, CSV, Adjacency & cross-structure conversion!)
  toCanonicalExchange(instance) {
    return {
      name: instance.name,
      structureId: 'rational-tree',
      incidenceMatrix: [[1, 0, 1], [0, 1, 0]],
      rowLabels: ['d=1', 'd=2'],
      colLabels: ['1/1', '5/4', '3/2'],
      tableRows: [{ fraction: '1/1', ratio: 1.0 }, { fraction: '5/4', ratio: 1.25 }],
      payload: instance.data,
    };
  },

  fromCanonicalExchange(exchange, opts) {
    // Reconstruct a valid instance from incidenceMatrix / adjacencyMatrix / tableRows / payload
  },

  // Optional native export & import formats
  exportFormats: [
    { id: 'suite-json', label: 'Suite JSON (v1)', ext: 'json', mime: 'application/json' },
    { id: 'csv', label: 'CSV Table', ext: 'csv', mime: 'text/csv' },
  ],
  serialize(instance, format) { /* return string */ },
  deserialize(rawText, { filename }) { /* return { format, instance } */ },
};
```

---

## 2. Canonical Soundproof IR & Audio Integration

Every registered plugin automatically inherits:
- **Web Audio Synthesis** via [`src/audio/hypergraphAudio.js`](../src/audio/hypergraphAudio.js) (`startSoundproof`, `auditionSoundproofDuality`), supporting scale-indexed pitches, exact `freqRatio` just-intonation intervals, explicit `semitoneOffset`, per-voice `weight`, and per-step `durationMult`.
- **P3 Ambient Soundtrack Auto-Ducking (`-11 dB`) & Harmonic Lock** plus global Master Mute kill-switch.
- **3D Acoustic Loom Visualization** inside [`src/scenes/SoundProofScene.js`](../src/scenes/SoundProofScene.js) (`setSoundproofSpec`), complete with 90° geometric transpose (`transposeSoundproofSpec` or custom `dualSpec`) and live return portal back to `/structures`.

---

## 3. Cross-Structure Interop & Converters

In addition to automatic `toCanonicalExchange` ↔ `fromCanonicalExchange` fallback conversion, packs can register lossless or specialized pairwise converters in [`src/math/structures/index.js`](../src/math/structures/index.js):

```js
structureRegistry.registerConverter('weighted-graph', 'hypergraph', {
  label: 'Lift Graph → 2-Uniform Hypergraph',
  lossy: false,
  convert(graphInstance) { /* return hypergraph instance */ },
});
```

`structureRegistry.convert(instance, targetId)` automatically resolves direct edges, multi-hop BFS chains, or canonical exchange fallbacks, and `StructuresHUD` automatically surfaces live conversion buttons on the **Interop** tab.

---

## 4. 3D Renderer Adapter Contract

Create `src/scenes/structures/<pack>Renderer.js` and register it in [`src/scenes/structures/index.js`](../src/scenes/structures/index.js):

```js
export const myStructureRenderer = {
  structureId: 'rational-tree',
  buildModel(instance, { params, scale = 1, interactive = true, witnessOverlay = null }) {
    const group = new THREE.Group();
    const hitTargets = []; // meshes clickable to toggle canonical sound
    return {
      group,
      hitTargets,
      updateVisuals({ elapsedTime, dt, activeRow, activeVertices, pulseEnergy, camera, witnessOverlay }) {
        // Animate 3D meshes in exact lockstep with audio steps!
      },
      dispose() {
        // Dispose all geometries and materials allocated by buildModel()
      },
    };
  },
};
```

---

## 5. Deep-Link URLs

All registered plugins work out of the box with zero edits to [`src/services/deepLinkRouter.js`](../src/services/deepLinkRouter.js):
- Canonical landing: `/structures`
- Specific plugin & preset: `/structures?type=<pluginId>&preset=<presetId>&tab=soundproof`
- All existing Hypergraph Workbench links (`?scene=hypergraphs&id=...`, `?scene=soundproof`, `?gallery=...`, `?scene=conjectures`, `?scene=proofs`) remain 100% backward compatible.
