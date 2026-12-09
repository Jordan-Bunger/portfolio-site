/**
 * Pure-JS Per-Type 3D Structure Hub Layout & Descriptor Builder (P11.1)
 * (Zero DOM / Three.js dependencies — 100% Node unit-testable)
 *
 * Computes deterministic, non-overlapping 3D spatial layouts for any of the 25
 * registered structure plugins at `/structures/<type>`:
 *   - Center Live Specimen Stage: [0, 0, 0]
 *   - Inner Elliptical Ring: Stylized clickable preset portals (`/structures/<type>/<preset>`)
 *   - Upper Back Arc: Unary & Binary Structural Operations (`structureOperations.js`)
 *   - Outer Perimeter Ring: Typed Cross-Structure Relation portals (`functor`, `duality`, `projection`, `embedding`)
 *   - Lower-Left Acoustic Loom Portal: Direct SoundProofScene bridge
 *   - Hypergraph Special Crescent (`structureId === 'hypergraph'`): Direct 3D jump portals
 *     into the Hypergraph Researcher Workbench scenes.
 */

import {
  BINARY_OPERATIONS,
  RELATION_KINDS,
  UNARY_OPERATIONS,
  listRelationsForStructure,
} from './structureOperations.js';
import { HYPERGRAPH_PLUGIN_ID } from './structures/hypergraphPlugin.js';

export const HYPERGRAPH_WORKBENCH_PORTALS = Object.freeze([
  {
    id: 'wb-encyclopedia',
    label: 'T₀ Encyclopedia',
    shortLabel: 'T₀ Lab',
    symbol: '⬡',
    color: '#ff2a5f',
    hex: 0xff2a5f,
    canonicalQuery: '?scene=hypergraphs',
    description: 'Full 3D T₀ Encyclopedia, Dual H* split-view, invariants & CSV DB engine.',
  },
  {
    id: 'wb-gallery',
    label: 'Property Grid',
    shortLabel: 'Grid',
    symbol: '▦',
    color: '#38bdf8',
    hex: 0x38bdf8,
    canonicalQuery: '?scene=gallery',
    description: '3D Cartesian Property Grid, Boolean Query Sieve & n = 4 slices.',
  },
  {
    id: 'wb-conjectures',
    label: 'Conjectures Lab',
    shortLabel: 'Conjectures',
    symbol: '⚡',
    color: '#fbbf24',
    hex: 0xfbbf24,
    canonicalQuery: '?scene=conjectures',
    description: 'Live counterexample sieve for Frankl, Ryser, Property B & Reconstruction.',
  },
  {
    id: 'wb-proofs',
    label: 'Visual Proofs',
    shortLabel: 'Proofs',
    symbol: '⊢',
    color: '#c084fc',
    hex: 0xc084fc,
    canonicalQuery: '?scene=proofs',
    description: 'Step-by-step animated 3D theorems (Berge–Gilmore, LP Sandwich, GYO).',
  },
  {
    id: 'wb-cube',
    label: '(D/O/S) Cube',
    shortLabel: 'DOS Cube',
    symbol: '◈',
    color: '#00b4ff',
    hex: 0x00b4ff,
    canonicalQuery: '?scene=cube',
    description: '8 fundamental hypergraph classes arranged on a 3D relation cube.',
  },
  {
    id: 'wb-ops',
    label: 'Combinatorial Ops',
    shortLabel: 'HG Ops',
    symbol: '⊕',
    color: '#34d399',
    hex: 0x34d399,
    canonicalQuery: '?scene=ops',
    description: 'Direct Sum, Cartesian, Tensor & Composition hypergraph algebra.',
  },
]);

function round3(n) {
  return Math.round(n * 1000) / 1000;
}

/**
 * Builds the complete deterministic 3D Type Hub layout for a structure plugin.
 */
export function buildStructureTypeHubLayout(structureId, registry) {
  if (!registry || typeof registry.get !== 'function') {
    throw new Error('buildStructureTypeHubLayout requires a valid structureRegistry.');
  }

  const plugin =
    registry.get(structureId) ||
    registry.get(HYPERGRAPH_PLUGIN_ID) ||
    registry.getDefault();

  if (!plugin) {
    throw new Error(`Unable to resolve structure plugin "${structureId}".`);
  }

  const presets = Array.isArray(plugin.presets) && plugin.presets.length > 0
    ? plugin.presets
    : [{ id: 'default', name: plugin.name, description: plugin.description || '' }];

  // 1. Inner elliptical ring of curated preset portals around the center live specimen
  const presetCount = presets.length;
  const rx = presetCount <= 4 ? 2.45 : presetCount <= 7 ? 2.75 : 3.05;
  const rz = presetCount <= 4 ? 1.85 : presetCount <= 7 ? 2.15 : 2.35;
  const presetNodes = presets.map((preset, idx) => {
    // Start in front-right so first presets face the camera cleanly
    const angle = (idx / Math.max(presetCount, 1)) * Math.PI * 2 - Math.PI * 0.25;
    const x = Math.cos(angle) * rx;
    const z = Math.sin(angle) * rz;
    const y = Math.sin(angle * 2) * 0.28 + 0.08;
    return {
      id: preset.id,
      index: idx,
      name: preset.name || preset.id,
      shortName: (preset.name || preset.id).slice(0, 18),
      description: preset.description || plugin.description || '',
      position: [round3(x), round3(y), round3(z)],
      canonicalUrl: `/structures/${encodeURIComponent(plugin.id)}/${encodeURIComponent(preset.id)}`,
      angle: round3(angle),
    };
  });

  // 2. Typed cross-structure relation portals along outer perimeter ring
  const relObj = listRelationsForStructure(plugin.id);
  const rawRelations = [
    ...(relObj?.outgoing || []).map((r) => ({ ...r, direction: 'outgoing' })),
    ...(relObj?.incoming || []).map((r) => ({ ...r, direction: 'incoming' })),
  ];
  const seenTargets = new Set();
  const dedupRelations = [];
  for (const rel of rawRelations) {
    const targetId = rel.direction === 'outgoing' ? rel.to : rel.from;
    if (!targetId || targetId === plugin.id || seenTargets.has(targetId)) continue;
    const targetPlugin = registry.get(targetId);
    if (!targetPlugin) continue;
    seenTargets.add(targetId);
    const kindMeta = RELATION_KINDS[rel.kind] || RELATION_KINDS.functor;
    dedupRelations.push({
      id: `rel-${rel.id}`,
      relationId: rel.id,
      kind: rel.kind,
      kindLabel: kindMeta.label,
      kindSymbol: kindMeta.symbol,
      color: kindMeta.color,
      hex: kindMeta.hex,
      direction: rel.direction,
      label: rel.label,
      description: rel.description || '',
      targetId,
      targetName: targetPlugin.shortName || targetPlugin.name,
      targetSymbol: targetPlugin.symbol || '◈',
      canonicalUrl: `/structures/${encodeURIComponent(targetId)}`,
    });
  }

  // Fallback to direct conversion targets if a structure has sparse explicit relations
  if (dedupRelations.length < 2 && typeof registry.listConversionTargets === 'function') {
    const convs = registry.listConversionTargets(plugin.id);
    for (const c of convs) {
      if (dedupRelations.length >= 4) break;
      if (!c?.targetId || c.targetId === plugin.id || seenTargets.has(c.targetId)) continue;
      const targetPlugin = registry.get(c.targetId);
      if (!targetPlugin) continue;
      seenTargets.add(c.targetId);
      const kindMeta = RELATION_KINDS.projection;
      dedupRelations.push({
        id: `conv-${plugin.id}-${c.targetId}`,
        relationId: `conv-${c.targetId}`,
        kind: 'projection',
        kindLabel: kindMeta.label,
        kindSymbol: kindMeta.symbol,
        color: kindMeta.color,
        hex: kindMeta.hex,
        direction: 'outgoing',
        label: c.label || `Convert → ${targetPlugin.shortName || targetPlugin.name}`,
        description: `Live interop conversion (${c.mode || 'direct'}).`,
        targetId: c.targetId,
        targetName: targetPlugin.shortName || targetPlugin.name,
        targetSymbol: targetPlugin.symbol || '◈',
        canonicalUrl: `/structures/${encodeURIComponent(c.targetId)}`,
      });
    }
  }

  const relCount = dedupRelations.length;
  const relationPortals = dedupRelations.map((rel, idx) => {
    const spread = Math.min(Math.PI * 1.15, Math.max(Math.PI * 0.5, relCount * 0.34));
    const tNorm = relCount <= 1 ? 0.5 : idx / (relCount - 1);
    // Distribute along right/back-right/back outer arc
    const angle = -spread * 0.5 + tNorm * spread;
    const radius = 4.15;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * (radius * 0.72) - 0.55;
    const y = -0.35 + Math.cos(tNorm * Math.PI) * 0.32;
    return {
      ...rel,
      position: [round3(x), round3(y), round3(z)],
    };
  });

  // 3. Unary & Binary Operation Beacons on upper-back halo arc
  const defaultBinaryPartner =
    dedupRelations[0]?.targetId ||
    (plugin.id === HYPERGRAPH_PLUGIN_ID ? 'graphs-networks' : HYPERGRAPH_PLUGIN_ID);
  const partnerPlugin = registry.get(defaultBinaryPartner);
  const partnerName = partnerPlugin?.shortName || partnerPlugin?.name || defaultBinaryPartner;

  const opsList = [
    ...UNARY_OPERATIONS.map((op) => ({
      id: `op-unary-${op.id}`,
      opType: 'unary',
      opId: op.id,
      symbol: op.symbol,
      label: op.label,
      shortLabel: op.shortLabel,
      formula: op.formula,
      description: op.description,
      partnerId: null,
      color: '#38bdf8',
      hex: 0x38bdf8,
    })),
    ...BINARY_OPERATIONS.slice(0, 3).map((op) => ({
      id: `op-binary-${op.id}`,
      opType: 'binary',
      opId: op.id,
      symbol: op.symbol,
      label: `${op.label} (× ${partnerName})`,
      shortLabel: `${op.shortLabel || op.symbol} ${partnerName.slice(0, 8)}`,
      formula: op.formula,
      description: op.description,
      partnerId: defaultBinaryPartner,
      color: '#f59e0b',
      hex: 0xf59e0b,
    })),
  ];

  const opCount = opsList.length;
  const operationPortals = opsList.map((op, idx) => {
    const tNorm = opCount <= 1 ? 0.5 : idx / (opCount - 1);
    const angle = Math.PI * 0.82 - tNorm * Math.PI * 0.64; // upper back arc
    const x = Math.cos(angle) * 3.85;
    const z = -Math.sin(angle) * 2.25 - 0.8;
    const y = 1.65 + Math.sin(tNorm * Math.PI) * 0.42;
    return {
      ...op,
      position: [round3(x), round3(y), round3(z)],
    };
  });

  // 4. Lower-left Soundproof Acoustic Loom Portal
  const soundproofPortal = {
    id: 'portal-soundproof',
    label: 'Soundproof Loom',
    shortLabel: 'Soundproof',
    symbol: '♫',
    color: '#00b4ff',
    hex: 0x00b4ff,
    position: [-3.65, -1.15, 0.72],
    canonicalUrl: '?scene=soundproof',
    description: 'Open this specimen inside the 3D Acoustic Loom (M ↔ Mᵀ time–pitch duality).',
  };

  // 5. Special Researcher Workbench Crescent for /structures/hypergraph
  const workbenchPortals =
    plugin.id === HYPERGRAPH_PLUGIN_ID
      ? HYPERGRAPH_WORKBENCH_PORTALS.map((wb, idx) => {
          const tNorm = idx / Math.max(HYPERGRAPH_WORKBENCH_PORTALS.length - 1, 1);
          const angle = Math.PI * 0.78 - tNorm * Math.PI * 0.56;
          const x = Math.cos(angle) * 3.25;
          const z = Math.sin(angle) * 1.45 + 1.15;
          const y = -1.78 - Math.sin(tNorm * Math.PI) * 0.22;
          return {
            ...wb,
            position: [round3(x), round3(y), round3(z)],
          };
        })
      : [];

  return {
    structureId: plugin.id,
    canonicalUrl: `/structures/${encodeURIComponent(plugin.id)}`,
    plugin: {
      id: plugin.id,
      name: plugin.name,
      shortName: plugin.shortName || plugin.name,
      category: plugin.category,
      accent: plugin.accent || '#38bdf8',
      symbol: plugin.symbol || '◈',
      description: plugin.description || '',
    },
    presetNodes,
    operationPortals,
    relationPortals,
    soundproofPortal,
    workbenchPortals,
  };
}

/**
 * Lists all registered per-type 3D Structure Hub routes (`/structures/<type>`).
 */
export function listAllStructureTypeHubRoutes(registry) {
  if (!registry || typeof registry.list !== 'function') return [];
  return registry.list({ status: 'live' }).map((plugin) => ({
    structureId: plugin.id,
    name: plugin.name,
    shortName: plugin.shortName || plugin.name,
    category: plugin.category,
    presetCount: Array.isArray(plugin.presets) ? plugin.presets.length : 0,
    canonicalUrl: `/structures/${encodeURIComponent(plugin.id)}`,
  }));
}
