/**
 * Research Interop Exporter (Pure-JS Serializers + Browser Copy/Download Helpers)
 *
 * Exports any hypergraph (or Boolean Query Sieve result set) to:
 *  - LaTeX / TikZ figure + incidence matrix
 *  - SageMath & HyperNetX Python script
 *  - hMETIS (.hgr) standard partitioner format (round-trip with hypergraphImport.js)
 *  - Structured JSON (with optional computed extremal invariants)
 *  - Canonical Formal Bitstring word over {0, 1, |}
 */

import { matrixToEdges, matrixToWord, normalizeBinaryMatrix } from './hypergraphs.js';
import { computeHypergraphLayout3D } from './hypergraphLayout3D.js';
import { getInvariantsForHypergraph } from './hypergraphInvariants.js';

const TIKZ_EDGE_COLORS = [
  'red!75!magenta',
  'cyan!80!blue',
  'amber!85!orange',
  'teal!75!green',
  'violet!75!blue',
  'orange!80!red',
  'blue!65!cyan',
  'magenta!75!purple',
];

function safeSlug(name) {
  return (
    String(name || 'hypergraph')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 42) || 'hypergraph'
  );
}

export function exportToBitstring(hg) {
  if (!hg) return '∅';
  return hg.word || matrixToWord(normalizeBinaryMatrix(hg.matrix || []));
}

export function exportToHMetis(hg) {
  const m = normalizeBinaryMatrix(hg?.matrix || []);
  const numE = m.length;
  const numV = numE > 0 ? m[0].length : 0;
  const lines = [`% Hypergraph: ${hg?.name || 'Untitled'} (${exportToBitstring(hg)})`, `${numE} ${numV}`];
  for (let i = 0; i < numE; i += 1) {
    const verts = [];
    for (let j = 0; j < numV; j += 1) {
      if (m[i][j]) verts.push(j + 1);
    }
    lines.push(verts.join(' '));
  }
  return `${lines.join('\n')}\n`;
}

export function exportToJSON(hgOrList, { includeInvariants = true, query = null } = {}) {
  const serializeOne = (hg) => {
    const m = normalizeBinaryMatrix(hg?.matrix || []);
    const numE = m.length;
    const numV = numE > 0 ? m[0].length : 0;
    const inv = includeInvariants ? getInvariantsForHypergraph(hg) : null;
    const edgesMap = {};
    const eLabels = hg.edgeLabels || Array.from({ length: numE }, (_, i) => `e${i + 1}`);
    const vLabels = hg.vertexLabels || Array.from({ length: numV }, (_, j) => `v${j + 1}`);
    for (let i = 0; i < numE; i += 1) {
      edgesMap[eLabels[i] || `e${i + 1}`] = [];
      for (let j = 0; j < numV; j += 1) {
        if (m[i][j]) edgesMap[eLabels[i] || `e${i + 1}`].push(vLabels[j] || `v${j + 1}`);
      }
    }

    return {
      id: hg.id || null,
      name: hg.name || 'Hypergraph',
      word: exportToBitstring(hg),
      numVertices: numV,
      numEdges: numE,
      edges: edgesMap,
      matrix: m,
      properties: hg.properties
        ? {
            cubeClass: hg.properties.cubeClass?.bits,
            isConnected: hg.properties.isConnected,
            isSelfDual: hg.properties.isSelfDual,
            isSperner: hg.properties.isSperner,
            isLinear: hg.properties.isLinear,
            isUniform: hg.properties.isUniform,
            uniformRank: hg.properties.uniformRank,
            isHelly: hg.properties.isHelly,
          }
        : undefined,
      invariants: inv
        ? {
            nu: inv.nu,
            tau: inv.tau,
            nuStar: inv.lp.nuStarLabel,
            tauStar: inv.lp.tauStarLabel,
            integralityGap: inv.integralityGapLabel,
            isKonig: inv.isKonig,
            weakChromatic: inv.weakColoring.value,
            hasPropertyB: inv.weakColoring.hasPropertyB,
            strongChromatic: inv.strongColoring.value,
            isConformal: inv.conformality.isConformal,
            isBalanced: inv.balancedness.isBalanced,
            isAlphaAcyclic: inv.gyo.isAlphaAcyclic,
            vcDimension: inv.vc.value,
            autOrder: inv.aut.order,
            nerveBetti: inv.nerve.betti,
            nerveEulerChar: inv.nerve.eulerChar,
          }
        : undefined,
    };
  };

  if (Array.isArray(hgOrList)) {
    return JSON.stringify(
      {
        schema: 'jordanbunger.info/hypergraph-workbench/v1',
        query,
        count: hgOrList.length,
        hypergraphs: hgOrList.map(serializeOne),
      },
      null,
      2
    );
  }
  return JSON.stringify(serializeOne(hgOrList), null, 2);
}

export function exportToSageHyperNetX(hg) {
  const m = normalizeBinaryMatrix(hg?.matrix || []);
  const numE = m.length;
  const numV = numE > 0 ? m[0].length : 0;
  const edges = matrixToEdges(m);
  const inv = getInvariantsForHypergraph(hg);
  const word = exportToBitstring(hg);

  const hnxLines = edges
    .map((verts, idx) => `    "e${idx + 1}": [${verts.map((v) => `"v${v}"`).join(', ')}],`)
    .join('\n');
  const sageList = edges.map((verts) => `[${verts.join(', ')}]`).join(', ');

  return [
    `# Hypergraph: ${hg?.name || 'Hypergraph'} (${numV}V x ${numE}E)`,
    `# Canonical Word: ${word}`,
    `# Invariants: nu=${inv.nu}, tau=${inv.tau}, nu*=tau*=${inv.lp.nuStarLabel}, Konig=${inv.isKonig}, PropB=${inv.weakColoring.hasPropertyB}, |Aut|=${inv.aut.order ?? 'est'}, Betti=${JSON.stringify(inv.nerve.betti)}`,
    ``,
    `# --- HyperNetX (Python) ---`,
    `import hypernetx as hnx`,
    `scenes = {`,
    hnxLines || `    # empty hypergraph`,
    `}`,
    `H_hnx = hnx.Hypergraph(scenes)`,
    `print("HyperNetX:", H_hnx.shape)`,
    ``,
    `# --- SageMath ---`,
    `# from sage.combinat.designs.incidence_structures import IncidenceStructure`,
    `# V = list(range(1, ${numV + 1}))`,
    `# E = [${sageList}]`,
    `# H_sage = IncidenceStructure(V, E)`,
    `# print("Dual:", H_sage.dual())`,
    ``,
  ].join('\n');
}

export function exportToLatexTikZ(hg, { witness = null } = {}) {
  const m = normalizeBinaryMatrix(hg?.matrix || []);
  const numE = m.length;
  const numV = numE > 0 ? m[0].length : 0;
  const layout = computeHypergraphLayout3D(m, 'auto');
  const inv = getInvariantsForHypergraph(hg);
  const word = exportToBitstring(hg);

  const witnessVertSet = new Set(witness?.vertexIndices || []);
  const witnessEdgeSet = new Set(witness?.edgeIndices || []);

  const edgeLines = layout.edgeShapes.map((shape, idx) => {
    const col = TIKZ_EDGE_COLORS[idx % TIKZ_EDGE_COLORS.length];
    const cx = (shape.center[0] * 1.45).toFixed(2);
    const cy = (shape.center[1] * 1.45).toFixed(2);
    const rx = (shape.radii[0] * 1.45).toFixed(2);
    const ry = (shape.radii[1] * 1.45).toFixed(2);
    const deg = shape.rotZ ? ((shape.rotZ * 180) / Math.PI).toFixed(1) : '0';
    const lw = witnessEdgeSet.has(idx) ? 'very thick' : 'thick';
    const fillOp = witnessEdgeSet.has(idx) ? '0.26' : '0.13';
    return `  \\draw[draw=${col}, ${lw}, fill=${col}, fill opacity=${fillOp}, rotate around={${deg}:(${cx},${cy})}] (${cx},${cy}) ellipse (${rx}cm and ${ry}cm); % e_${idx + 1}`;
  });

  const vertLines = layout.vertexPositions.map((pos, idx) => {
    const vx = (pos[0] * 1.45).toFixed(2);
    const vy = (pos[1] * 1.45).toFixed(2);
    const style = witnessVertSet.has(idx)
      ? 'fill=orange!80!yellow, draw=black, double, thick'
      : 'fill=gray!30, draw=black, semithick';
    return `  \\node[circle, inner sep=2pt, font=\\scriptsize, ${style}] (v${idx + 1}) at (${vx},${vy}) {$v_{${idx + 1}}$};`;
  });

  const matrixRows = m.map((row) => `  ${row.join(' & ')}`).join(' \\\\\n');

  return [
    `% Requires: \\usepackage{tikz, amsmath}`,
    `% Hypergraph: ${hg?.name || 'Hypergraph'} (${numV}V x ${numE}E) | Word: ${word}`,
    `% Invariants: \\nu=${inv.nu}, \\tau=${inv.tau}, \\nu^*=\\tau^*=${inv.lp.nuStarLabel}, |\\mathrm{Aut}|=${inv.aut.order ?? 'est'}, \\beta=(${inv.nerve.betti.join(',')})`,
    `\\begin{figure}[htbp]`,
    `\\centering`,
    `\\begin{tikzpicture}[scale=1.0]`,
    ...(edgeLines.length > 0 ? edgeLines : ['  % Empty hypergraph']),
    ...vertLines,
    `\\end{tikzpicture}`,
    `\\caption{${hg?.name || 'Hypergraph'} (\\texttt{${word}}).}`,
    `\\end{figure}`,
    `% Incidence Matrix M:`,
    `% \\[ M = \\begin{pmatrix}`,
    ...(matrixRows ? [matrixRows.replace(/^/gm, '% ')] : ['%   \\emptyset']),
    `% \\end{pmatrix} \\]`,
    ``,
  ].join('\n');
}

export function getExportFilename(hg, ext) {
  return `${safeSlug(hg?.name || hg?.id || 'hypergraph')}.${ext}`;
}

export async function copyTextToClipboard(text) {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below
    }
  }
  if (typeof document !== 'undefined') {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
      document.body.removeChild(ta);
      return true;
    } catch {
      document.body.removeChild(ta);
      return false;
    }
  }
  return false;
}

export function downloadTextFile(filename, content, mimeType = 'text/plain;charset=utf-8') {
  if (typeof document === 'undefined' || typeof Blob === 'undefined') return false;
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}
