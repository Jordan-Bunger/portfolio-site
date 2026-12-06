/**
 * P8.6 Wave 2 Pure-JS Plugin: Cellular Automata, L-Systems & Fractals
 * (Zero Three.js / DOM dependencies — 100% Node unit-testable)
 *
 * Implements:
 *   1. 1D Elementary CA Spacetime Tower (Wolfram Rules 30, 90, 110, 184, 54 + 3-block Shannon entropy)
 *   2. Conway's Game of Life 3D Spacetime Stack (B3/S23 on 13×13 toroidal grid)
 *   3. 3D IFS Fractals (Menger Sponge 20^d cubes, Sierpiński Tetrahedron 4^d + exact Hausdorff dimension)
 *   4. 3D Parametric L-Systems (Fern3D, Hilbert3D, Dragon with orthonormal 3D turtle stack)
 *   5. Julia & Mandelbrot 3D Smooth Escape-Time Heightfield (24×24 grid)
 */

import { normalizeSoundproofSpec } from '../structureRegistry.js';

export const CELLULAR_FRACTALS_PLUGIN_ID = 'cellular-fractals';

function clampNum(v, lo, hi, fallback) {
  const x = Number(v);
  if (!Number.isFinite(x)) return fallback;
  return Math.max(lo, Math.min(hi, x));
}

function clampInt(v, lo, hi, fallback) {
  return Math.round(clampNum(v, lo, hi, fallback));
}

// ============================================================================
// 1. 1D Elementary Cellular Automaton (Wolfram 8-Bit Rules)
// ============================================================================

const WOLFRAM_CLASS = {
  30: 'Class III (Chaotic)',
  90: 'Class II/III (Sierpiński Additive)',
  110: 'Class IV (Turing Complete)',
  184: 'Class II (Traffic / Particle Flow)',
  54: 'Class IV (Glider Collisions)',
};

/**
 * Simulates a 1D Wolfram Elementary Cellular Automaton with periodic wrap-around.
 * Returns exact binary rows, live density, and Shannon 3-block entropy H₃.
 */
export function simulateElementaryCA(ruleInput = 110, widthRaw = 24, generationsRaw = 14, initialRow = null) {
  const rule = clampInt(ruleInput, 0, 255, 110);
  const width = clampInt(widthRaw, 8, 64, 24);
  const generations = clampInt(generationsRaw, 2, 32, 14);

  let row;
  if (Array.isArray(initialRow) && initialRow.length === width) {
    row = initialRow.map((b) => (b ? 1 : 0));
  } else if (rule === 184) {
    // Balanced traffic seed for Rule 184 particle flow
    row = Array.from({ length: width }, (_, i) => ((i % 2 === 0 && i % 6 !== 4) || i % 7 === 1 ? 1 : 0));
  } else {
    row = new Array(width).fill(0);
    row[Math.floor(width / 2)] = 1;
  }

  const rows = [row];
  for (let g = 1; g < generations; g += 1) {
    const prev = rows[g - 1];
    const next = new Array(width);
    for (let i = 0; i < width; i += 1) {
      const left = prev[(i - 1 + width) % width];
      const mid = prev[i];
      const right = prev[(i + 1) % width];
      const pattern = (left << 2) | (mid << 1) | right;
      next[i] = (rule >> pattern) & 1;
    }
    rows.push(next);
  }

  // Live cell density & 3-block Shannon entropy
  let liveCells = 0;
  const blockCounts = new Array(8).fill(0);
  const totalCells = width * generations;
  for (let g = 0; g < generations; g += 1) {
    const r = rows[g];
    for (let i = 0; i < width; i += 1) {
      liveCells += r[i];
      const pat = (r[(i - 1 + width) % width] << 2) | (r[i] << 1) | r[(i + 1) % width];
      blockCounts[pat] += 1;
    }
  }
  let blockEntropy3 = 0;
  for (let k = 0; k < 8; k += 1) {
    if (blockCounts[k] > 0) {
      const p = blockCounts[k] / totalCells;
      blockEntropy3 -= p * Math.log2(p);
    }
  }

  const liveDensity = liveCells / Math.max(1, totalCells);
  const ruleBinary = rule.toString(2).padStart(8, '0');

  return {
    rule,
    ruleBinary,
    wolframClass: WOLFRAM_CLASS[rule] || 'Elementary CA',
    width,
    generations,
    rows,
    liveCells,
    liveDensity,
    blockEntropy3,
  };
}

// ============================================================================
// 2. Conway's Game of Life (B3/S23) 3D Spacetime Stack
// ============================================================================

const LIFE_SEEDS = {
  glider: [
    [-2, -1],
    [-1, 0],
    [0, -2],
    [0, -1],
    [0, 0],
  ],
  blinker: [
    [0, -1],
    [0, 0],
    [0, 1],
  ],
  beacon: [
    [-2, -2],
    [-2, -1],
    [-1, -2],
    [-1, -1],
    [0, 0],
    [0, 1],
    [1, 0],
    [1, 1],
  ],
  'r-pentomino': [
    [-1, 0],
    [-1, 1],
    [0, -1],
    [0, 0],
    [1, 0],
  ],
};

/**
 * Exact B3/S23 Conway's Game of Life evolution on a toroidal `size × size` grid
 * stacked along vertical time layers `t = 0..steps-1`.
 */
export function simulateGameOfLife(pattern = 'glider', sizeRaw = 13, stepsRaw = 10) {
  const seedKey = LIFE_SEEDS[pattern] ? pattern : 'glider';
  const size = clampInt(sizeRaw, 7, 25, 13);
  const steps = clampInt(stepsRaw, 2, 20, 10);
  const center = Math.floor(size / 2);

  let grid = Array.from({ length: size }, () => new Array(size).fill(0));
  for (const [dr, dc] of LIFE_SEEDS[seedKey]) {
    const r = (center + dr + size) % size;
    const c = (center + dc + size) % size;
    grid[r][c] = 1;
  }

  const layers = [];
  const liveVoxels = [];
  const populationHistory = [];

  for (let t = 0; t < steps; t += 1) {
    layers.push(grid.map((row) => [...row]));
    let pop = 0;
    for (let r = 0; r < size; r += 1) {
      for (let c = 0; c < size; c += 1) {
        if (grid[r][c]) {
          pop += 1;
          liveVoxels.push({ r, c, t });
        }
      }
    }
    populationHistory.push(pop);

    // Next B3/S23 generation
    const next = Array.from({ length: size }, () => new Array(size).fill(0));
    for (let r = 0; r < size; r += 1) {
      for (let c = 0; c < size; c += 1) {
        let neighbors = 0;
        for (let dr = -1; dr <= 1; dr += 1) {
          for (let dc = -1; dc <= 1; dc += 1) {
            if (dr === 0 && dc === 0) continue;
            neighbors += grid[(r + dr + size) % size][(c + dc + size) % size];
          }
        }
        const alive = grid[r][c] === 1;
        next[r][c] = (alive && (neighbors === 2 || neighbors === 3)) || (!alive && neighbors === 3) ? 1 : 0;
      }
    }
    grid = next;
  }

  return {
    pattern: seedKey,
    size,
    steps,
    layers,
    liveVoxels,
    populationHistory,
    totalVoxels: liveVoxels.length,
    initialPopulation: populationHistory[0] || 0,
    finalPopulation: populationHistory[populationHistory.length - 1] || 0,
  };
}

// ============================================================================
// 3. 3D IFS Fractals (Menger Sponge & Sierpiński Tetrahedron)
// ============================================================================

const TETRA_CORNERS = [
  [0, 1.0, 0],
  [Math.sqrt(8 / 9), -1 / 3, 0],
  [-Math.sqrt(2 / 9), -1 / 3, Math.sqrt(2 / 3)],
  [-Math.sqrt(2 / 9), -1 / 3, -Math.sqrt(2 / 3)],
];

/**
 * Generates exact IFS instance centers & scales for Menger Sponge (20^depth cubes)
 * or Sierpiński Tetrahedron (4^depth tetrahedra) along with exact Hausdorff dimension.
 */
export function buildFractalGeometryData(kindInput = 'menger', depthRaw = 2) {
  const kind = kindInput === 'sierpinski' ? 'sierpinski' : 'menger';

  if (kind === 'menger') {
    const depth = clampInt(depthRaw, 0, 2, 2);
    let centers = [[0, 0, 0]];
    let cellSize = 1.9;
    for (let d = 0; d < depth; d += 1) {
      const next = [];
      const step = cellSize / 3;
      for (const [cx, cy, cz] of centers) {
        for (let ix = -1; ix <= 1; ix += 1) {
          for (let iy = -1; iy <= 1; iy += 1) {
            for (let iz = -1; iz <= 1; iz += 1) {
              const zeros = (ix === 0 ? 1 : 0) + (iy === 0 ? 1 : 0) + (iz === 0 ? 1 : 0);
              if (zeros >= 2) continue; // Carve central cross tunnels
              next.push([cx + ix * step, cy + iy * step, cz + iz * step]);
            }
          }
        }
      }
      centers = next;
      cellSize = step;
    }

    const hausdorffDim = Math.log(20) / Math.log(3);
    const volumeFraction = Math.pow(20 / 27, depth);
    return {
      fractalKind: 'menger',
      depth,
      count: centers.length,
      expectedCount: Math.pow(20, depth),
      cellSize,
      centers,
      hausdorffDim,
      hausdorffFormula: 'log(20) / log(3)',
      volumeFraction,
    };
  }

  // Sierpiński Tetrahedron (Tetrix)
  const depth = clampInt(depthRaw, 0, 3, 2);
  let centers = [[0, 0, 0]];
  let radius = 1.35;
  for (let d = 0; d < depth; d += 1) {
    const next = [];
    const childRadius = radius * 0.5;
    for (const [cx, cy, cz] of centers) {
      for (const [vx, vy, vz] of TETRA_CORNERS) {
        next.push([cx + vx * childRadius, cy + vy * childRadius, cz + vz * childRadius]);
      }
    }
    centers = next;
    radius = childRadius;
  }

  const hausdorffDim = Math.log(4) / Math.log(2);
  const volumeFraction = Math.pow(0.5, depth);
  return {
    fractalKind: 'sierpinski',
    depth,
    count: centers.length,
    expectedCount: Math.pow(4, depth),
    cellSize: radius,
    centers,
    hausdorffDim,
    hausdorffFormula: 'log(4) / log(2) = 2.0',
    volumeFraction,
  };
}

// ============================================================================
// 4. 3D Parametric L-Systems with Orthonormal 3D Turtle Stack
// ============================================================================

function rotateVecAroundAxis(v, axis, rad) {
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  const [vx, vy, vz] = v;
  const [ax, ay, az] = axis;
  const dot = vx * ax + vy * ay + vz * az;
  const cx = ay * vz - az * vy;
  const cy = az * vx - ax * vz;
  const cz = ax * vy - ay * vx;
  return [
    vx * c + cx * s + ax * dot * (1 - c),
    vy * c + cy * s + ay * dot * (1 - c),
    vz * c + cz * s + az * dot * (1 - c),
  ];
}

const LSYSTEM_GRAMMARS = {
  fern3d: {
    name: '3D Fractal Fern Canopy',
    axiom: 'F',
    rules: { F: 'F[+F][-F][^F][&F]F' },
    maxDepth: 3,
    defaultAngle: 28,
  },
  hilbert3d: {
    name: '3D Hilbert Space-Filling Curve',
    axiom: 'A',
    rules: {
      A: 'B-F+CFC+F-D&F^D-F+&&CFC+F+B//',
      B: 'A&F^CFB^F^D^^-F-D^|F^B|FC^F^A//',
      C: '|D^|F^B-F+C^F^A&&FA&F^C+F+B^F^D//',
      D: '|CFB-F+B|FA&F^A&&FB-F+B|FC//',
    },
    maxDepth: 2,
    defaultAngle: 90,
  },
  dragon: {
    name: '3D Helical Dragon Fold',
    axiom: 'FX',
    rules: {
      X: 'X+YF^',
      Y: '&FX-Y',
    },
    maxDepth: 6,
    defaultAngle: 90,
  },
};

/**
 * Deterministically rewrites an L-system string and interprets it via a 3D orthonormal turtle stack
 * producing normalized 3D branch segments.
 */
export function generateLSystem3D(grammarIdInput = 'fern3d', depthRaw = 3, angleDegRaw = 28) {
  const grammarId = LSYSTEM_GRAMMARS[grammarIdInput] ? grammarIdInput : 'fern3d';
  const spec = LSYSTEM_GRAMMARS[grammarId];

  // Clamp effective expansion depth per grammar so segment count stays smooth & crisp
  const requestedDepth = clampInt(depthRaw, 1, 5, 3);
  const effDepth =
    grammarId === 'hilbert3d'
      ? Math.min(2, Math.max(1, requestedDepth - 1))
      : grammarId === 'dragon'
      ? Math.min(6, requestedDepth + 2)
      : Math.min(3, requestedDepth);

  let str = spec.axiom;
  for (let d = 0; d < effDepth; d += 1) {
    let next = '';
    for (let i = 0; i < str.length; i += 1) {
      const ch = str[i];
      next += spec.rules[ch] || ch;
      if (next.length > 6000) break;
    }
    str = next;
  }

  const baseAngle = clampNum(angleDegRaw, 12, 120, 28);
  const effectiveAngleDeg =
    grammarId === 'hilbert3d'
      ? 90
      : grammarId === 'dragon'
      ? clampNum(60 + (baseAngle - 18) * 1.4, 60, 105, 90)
      : baseAngle;
  const rad = (effectiveAngleDeg * Math.PI) / 180;

  let pos = [0, 0, 0];
  let H = [0, 1, 0]; // Heading (+Y up)
  let L = [-1, 0, 0]; // Left
  let U = [0, 0, 1]; // Up/normal
  const stack = [];
  const rawSegments = [];
  const MAX_SEGS = 900;

  for (let i = 0; i < str.length && rawSegments.length < MAX_SEGS; i += 1) {
    const ch = str[i];
    if (ch === 'F') {
      const nextPos = [pos[0] + H[0], pos[1] + H[1], pos[2] + H[2]];
      rawSegments.push({ from: pos, to: nextPos, branchDepth: stack.length });
      pos = nextPos;
    } else if (ch === '+') {
      H = rotateVecAroundAxis(H, U, rad);
      L = rotateVecAroundAxis(L, U, rad);
    } else if (ch === '-') {
      H = rotateVecAroundAxis(H, U, -rad);
      L = rotateVecAroundAxis(L, U, -rad);
    } else if (ch === '^') {
      H = rotateVecAroundAxis(H, L, rad);
      U = rotateVecAroundAxis(U, L, rad);
    } else if (ch === '&') {
      H = rotateVecAroundAxis(H, L, -rad);
      U = rotateVecAroundAxis(U, L, -rad);
    } else if (ch === '\\') {
      L = rotateVecAroundAxis(L, H, rad);
      U = rotateVecAroundAxis(U, H, rad);
    } else if (ch === '/') {
      L = rotateVecAroundAxis(L, H, -rad);
      U = rotateVecAroundAxis(U, H, -rad);
    } else if (ch === '|') {
      H = [-H[0], -H[1], -H[2]];
      L = [-L[0], -L[1], -L[2]];
    } else if (ch === '[') {
      stack.push({ pos: [...pos], H: [...H], L: [...L], U: [...U] });
    } else if (ch === ']' && stack.length > 0) {
      const state = stack.pop();
      pos = state.pos;
      H = state.H;
      L = state.L;
      U = state.U;
    }
  }

  // Normalize into centered 2.4-unit bounding box
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const s of rawSegments) {
    for (const p of [s.from, s.to]) {
      if (p[0] < minX) minX = p[0];
      if (p[0] > maxX) maxX = p[0];
      if (p[1] < minY) minY = p[1];
      if (p[1] > maxY) maxY = p[1];
      if (p[2] < minZ) minZ = p[2];
      if (p[2] > maxZ) maxZ = p[2];
    }
  }
  const cx = Number.isFinite(minX) ? (minX + maxX) * 0.5 : 0;
  const cy = Number.isFinite(minY) ? (minY + maxY) * 0.5 : 0;
  const cz = Number.isFinite(minZ) ? (minZ + maxZ) * 0.5 : 0;
  const span = Math.max(1e-4, maxX - minX, maxY - minY, maxZ - minZ);
  const scale = 2.45 / span;

  const segments = rawSegments.map((s, idx) => ({
    index: idx,
    branchDepth: s.branchDepth,
    from: [(s.from[0] - cx) * scale, (s.from[1] - cy) * scale, (s.from[2] - cz) * scale],
    to: [(s.to[0] - cx) * scale, (s.to[1] - cy) * scale, (s.to[2] - cz) * scale],
  }));

  return {
    grammarId,
    grammarName: spec.name,
    depth: requestedDepth,
    effectiveDepth: effDepth,
    angleDeg: effectiveAngleDeg,
    stringLength: str.length,
    segmentCount: segments.length,
    segments,
  };
}

// ============================================================================
// 5. Julia / Mandelbrot 3D Smooth Escape-Time Heightfield (24×24)
// ============================================================================

const JULIA_PRESETS = {
  dendrite: { label: 'Dendrite Julia (c = 0 + 1i)', cRe: 0.0, cIm: 1.0 },
  rabbit: { label: 'Douady Rabbit (c = -0.12 + 0.74i)', cRe: -0.12, cIm: 0.74 },
  'san-marco': { label: 'San Marco Basilica (c = -0.75 + 0i)', cRe: -0.75, cIm: 0.0 },
  mandelbrot: { label: 'Mandelbrot Set M (z₀ = 0)', cRe: 0.0, cIm: 0.0 },
};

/**
 * Computes a 24×24 smooth escape-time heightfield for Julia sets or the Mandelbrot set.
 */
export function buildJuliaHeightfield(presetInput = 'rabbit', cReOverride = null, cImOverride = null) {
  const preset = JULIA_PRESETS[presetInput] ? presetInput : 'rabbit';
  const spec = JULIA_PRESETS[preset];
  const isMandelbrot = preset === 'mandelbrot';
  const cRe = cReOverride !== null && cReOverride !== undefined ? clampNum(cReOverride, -1.2, 0.6, spec.cRe) : spec.cRe;
  const cIm = cImOverride !== null && cImOverride !== undefined ? clampNum(cImOverride, -0.9, 0.9, spec.cIm) : spec.cIm;

  const gridSize = 24;
  const maxIter = 36;
  const heights = [];
  let boundedCount = 0;
  let sumSmooth = 0;

  for (let iy = 0; iy < gridSize; iy += 1) {
    const row = [];
    const v = iy / (gridSize - 1);
    for (let ix = 0; ix < gridSize; ix += 1) {
      const u = ix / (gridSize - 1);
      let zr;
      let zi;
      let cr;
      let ci;
      if (isMandelbrot) {
        zr = 0;
        zi = 0;
        cr = -2.0 + u * 2.75;
        ci = -1.35 + v * 2.7;
      } else {
        zr = -1.5 + u * 3.0;
        zi = -1.5 + v * 3.0;
        cr = cRe;
        ci = cIm;
      }

      let iter = 0;
      let r2 = zr * zr + zi * zi;
      while (iter < maxIter && r2 <= 16.0) {
        const nextR = zr * zr - zi * zi + cr;
        zi = 2 * zr * zi + ci;
        zr = nextR;
        r2 = zr * zr + zi * zi;
        iter += 1;
      }

      let smooth;
      if (iter >= maxIter) {
        smooth = 1.0;
        boundedCount += 1;
      } else {
        const logZn = Math.log(Math.max(1.0001, r2)) * 0.5;
        const nu = Math.log(Math.max(1.0001, logZn / Math.LN2)) / Math.LN2;
        smooth = Math.max(0, Math.min(1, (iter + 1 - nu) / maxIter));
      }
      sumSmooth += smooth;
      row.push(smooth);
    }
    heights.push(row);
  }

  const totalSamples = gridSize * gridSize;
  return {
    preset,
    label: spec.label,
    isMandelbrot,
    cRe,
    cIm,
    gridSize,
    maxIter,
    heights,
    boundedCount,
    boundedFraction: boundedCount / totalSamples,
    meanPotential: sumSmooth / totalSamples,
  };
}

// ============================================================================
// Preset Builder & Plugin Contract
// ============================================================================

function buildCellularFractalInstance(presetId, params = {}) {
  if (presetId === 'game-of-life-3d') {
    const pattern = params.pattern || 'glider';
    const steps = clampInt(params.steps ?? 10, 6, 14, 10);
    const model = simulateGameOfLife(pattern, 13, steps);
    return {
      id: `${CELLULAR_FRACTALS_PLUGIN_ID}-gol-${model.pattern}-${steps}`,
      structureId: CELLULAR_FRACTALS_PLUGIN_ID,
      presetId: 'game-of-life-3d',
      name: `Game of Life 3D Stack (${model.pattern} · ${steps} steps)`,
      source: 'preset',
      data: { mode: 'gol', ...model },
      meta: {},
    };
  }

  if (presetId === 'menger-sierpinski') {
    const fractalKind = params.fractalKind === 'sierpinski' ? 'sierpinski' : 'menger';
    const depth = clampInt(params.depth ?? 2, 1, fractalKind === 'sierpinski' ? 3 : 2, 2);
    const model = buildFractalGeometryData(fractalKind, depth);
    return {
      id: `${CELLULAR_FRACTALS_PLUGIN_ID}-ifs-${fractalKind}-d${depth}`,
      structureId: CELLULAR_FRACTALS_PLUGIN_ID,
      presetId: 'menger-sierpinski',
      name:
        fractalKind === 'menger'
          ? `Menger Sponge (Depth ${depth} · ${model.count} cubes)`
          : `Sierpiński Tetrahedron (Depth ${depth} · ${model.count} cells)`,
      source: 'preset',
      data: { mode: 'ifs', ...model },
      meta: {},
    };
  }

  if (presetId === 'lsystem-3d-tree') {
    const grammar = params.grammar || 'fern3d';
    const lsDepth = clampInt(params.lsDepth ?? 3, 2, 4, 3);
    const branchAngle = clampNum(params.branchAngle ?? 28, 18, 45, 28);
    const model = generateLSystem3D(grammar, lsDepth, branchAngle);
    return {
      id: `${CELLULAR_FRACTALS_PLUGIN_ID}-lsys-${model.grammarId}-d${lsDepth}`,
      structureId: CELLULAR_FRACTALS_PLUGIN_ID,
      presetId: 'lsystem-3d-tree',
      name: `${model.grammarName} (Depth ${lsDepth})`,
      source: 'preset',
      data: { mode: 'lsystem', ...model },
      meta: {},
    };
  }

  if (presetId === 'julia-terrain') {
    const juliaPreset = params.juliaPreset || 'rabbit';
    const spec = JULIA_PRESETS[juliaPreset] || JULIA_PRESETS.rabbit;
    // Use explicit cRe/cIm only when customized away from default or when preset is rabbit
    const useCustomC =
      juliaPreset === 'rabbit' ||
      (params.cRe !== undefined && Math.abs(Number(params.cRe) - -0.12) > 1e-4) ||
      (params.cIm !== undefined && Math.abs(Number(params.cIm) - 0.74) > 1e-4);
    const cRe = useCustomC && params.cRe !== undefined ? Number(params.cRe) : spec.cRe;
    const cIm = useCustomC && params.cIm !== undefined ? Number(params.cIm) : spec.cIm;
    const model = buildJuliaHeightfield(juliaPreset, cRe, cIm);
    return {
      id: `${CELLULAR_FRACTALS_PLUGIN_ID}-julia-${model.preset}`,
      structureId: CELLULAR_FRACTALS_PLUGIN_ID,
      presetId: 'julia-terrain',
      name: model.isMandelbrot
        ? 'Mandelbrot 3D Escape-Time Terrain'
        : `Julia Terrain c = ${model.cRe.toFixed(2)} ${model.cIm >= 0 ? '+' : '-'} ${Math.abs(model.cIm).toFixed(2)}i`,
      source: 'preset',
      data: { mode: 'julia', ...model },
      meta: {},
    };
  }

  // Default: eca-cylindrical
  const rule = clampInt(params.rule ?? 110, 0, 255, 110);
  const generations = clampInt(params.generations ?? 14, 8, 20, 14);
  const layout = params.layout === 'grid' ? 'grid' : 'cylinder';
  const model = simulateElementaryCA(rule, 24, generations);
  return {
    id: `${CELLULAR_FRACTALS_PLUGIN_ID}-eca-${rule}-g${generations}`,
    structureId: CELLULAR_FRACTALS_PLUGIN_ID,
    presetId: 'eca-cylindrical',
    name: `Wolfram Rule ${rule} Spacetime Tower (${layout})`,
    source: 'preset',
    data: { mode: 'eca', layout, ...model },
    meta: {},
  };
}

export const cellularFractalsPlugin = {
  id: CELLULAR_FRACTALS_PLUGIN_ID,
  name: 'Cellular Automata, L-Systems & Fractals',
  shortName: 'CA & Fractals',
  category: 'stochastic-emergence',
  phase: 'P8.6',
  version: '1.0.0',
  status: 'live',
  accent: '#14b8a6',
  symbol: '❖',
  summary:
    'Wolfram 1D CA towers, 3D Game of Life stacks, Menger/Sierpiński IFS fractals, 3D L-systems & Julia heightfields.',

  presets: [
    {
      id: 'eca-cylindrical',
      name: '1D Elementary CA Spacetime Tower',
      description: 'Wolfram Rules 30, 90, 110, 184 & 54 rolled into a 3D spacetime cylinder or planar sheet.',
    },
    {
      id: 'game-of-life-3d',
      name: 'Conway’s Game of Life Spacetime Stack',
      description: 'Exact B3/S23 evolution on a 13×13 toroidal grid extruded vertically across time.',
    },
    {
      id: 'menger-sierpinski',
      name: '3D IFS Fractals (Menger & Sierpiński)',
      description: 'Instanced Menger sponge (D = log 20 / log 3) and Sierpiński tetrahedron (D = 2.0).',
    },
    {
      id: 'lsystem-3d-tree',
      name: '3D Parametric L-System',
      description: 'Deterministic rewriting with 3D orthonormal turtle stack (Fern3D, Hilbert3D, Dragon).',
    },
    {
      id: 'julia-terrain',
      name: 'Julia / Mandelbrot 3D Terrain',
      description: '24×24 smooth escape-time complex dynamics potential surface.',
    },
  ],

  paramSchema: [
    {
      id: 'rule',
      label: 'Wolfram 1D CA Rule',
      type: 'select',
      defaultValue: '110',
      options: [
        { value: '30', label: 'Rule 30 (Chaotic)' },
        { value: '90', label: 'Rule 90 (Sierpiński XOR)' },
        { value: '110', label: 'Rule 110 (Turing Complete)' },
        { value: '184', label: 'Rule 184 (Traffic Flow)' },
        { value: '54', label: 'Rule 54 (Glider Collisions)' },
      ],
      half: true,
    },
    {
      id: 'layout',
      label: 'CA Geometry Layout',
      type: 'select',
      defaultValue: 'cylinder',
      options: [
        { value: 'cylinder', label: 'Cylindrical Tower' },
        { value: 'grid', label: 'Planar Spacetime Grid' },
      ],
      half: true,
    },
    {
      id: 'generations',
      label: 'CA Generations',
      type: 'range',
      min: 8,
      max: 20,
      step: 1,
      defaultValue: 14,
      half: true,
    },
    {
      id: 'pattern',
      label: 'Game of Life Seed',
      type: 'select',
      defaultValue: 'glider',
      options: [
        { value: 'glider', label: 'Glider (Spaceship)' },
        { value: 'blinker', label: 'Blinker (Period 2)' },
        { value: 'beacon', label: 'Beacon (Period 2)' },
        { value: 'r-pentomino', label: 'R-Pentomino (Methuselah)' },
      ],
      half: true,
    },
    {
      id: 'steps',
      label: 'Life Time Layers',
      type: 'range',
      min: 6,
      max: 14,
      step: 1,
      defaultValue: 10,
      half: true,
    },
    {
      id: 'fractalKind',
      label: '3D IFS Fractal',
      type: 'select',
      defaultValue: 'menger',
      options: [
        { value: 'menger', label: 'Menger Sponge (D ≈ 2.727)' },
        { value: 'sierpinski', label: 'Sierpiński Tetrix (D = 2.0)' },
      ],
      half: true,
    },
    {
      id: 'depth',
      label: 'IFS Subdivision Depth',
      type: 'range',
      min: 1,
      max: 2,
      step: 1,
      defaultValue: 2,
      half: true,
    },
    {
      id: 'grammar',
      label: 'L-System Grammar',
      type: 'select',
      defaultValue: 'fern3d',
      options: [
        { value: 'fern3d', label: '3D Fractal Fern' },
        { value: 'hilbert3d', label: '3D Hilbert Curve' },
        { value: 'dragon', label: '3D Helical Dragon' },
      ],
      half: true,
    },
    {
      id: 'lsDepth',
      label: 'L-System Rewrites',
      type: 'range',
      min: 2,
      max: 4,
      step: 1,
      defaultValue: 3,
      half: true,
    },
    {
      id: 'branchAngle',
      label: 'Turtle Branch Angle (°)',
      type: 'range',
      min: 18,
      max: 45,
      step: 1,
      defaultValue: 28,
      half: true,
    },
    {
      id: 'juliaPreset',
      label: 'Complex Dynamics Map',
      type: 'select',
      defaultValue: 'rabbit',
      options: [
        { value: 'dendrite', label: 'Dendrite (c = i)' },
        { value: 'rabbit', label: 'Douady Rabbit' },
        { value: 'san-marco', label: 'San Marco Basilica' },
        { value: 'mandelbrot', label: 'Mandelbrot Set' },
      ],
    },
    {
      id: 'cRe',
      label: 'Julia Re(c)',
      type: 'range',
      min: -1.2,
      max: 0.6,
      step: 0.05,
      defaultValue: -0.12,
      half: true,
    },
    {
      id: 'cIm',
      label: 'Julia Im(c)',
      type: 'range',
      min: -0.9,
      max: 0.9,
      step: 0.05,
      defaultValue: 0.74,
      half: true,
    },
  ],

  exportFormats: [
    { id: 'suite-json', label: 'Suite JSON (v1)', ext: 'json', mime: 'application/json;charset=utf-8' },
    { id: 'csv', label: 'Lattice / Heightfield CSV', ext: 'csv', mime: 'text/csv;charset=utf-8' },
  ],

  createDefault(params = {}) {
    return this.getPreset('eca-cylindrical', params);
  },

  getPreset(presetId, params = {}) {
    return buildCellularFractalInstance(presetId || 'eca-cylindrical', params || {});
  },

  computeInvariants(instance) {
    const d = instance?.data;
    if (!d) return { summary: 'No cellular/fractal data', items: [] };

    if (d.mode === 'eca') {
      return {
        summary: `Rule ${d.rule} (${d.ruleBinary}) · ρ=${(d.liveDensity * 100).toFixed(1)}% · H₃=${d.blockEntropy3.toFixed(2)} bits`,
        items: [
          {
            key: 'ruleCode',
            label: 'Wolfram Rule & Class',
            value: `Rule ${d.rule} (${d.ruleBinary})`,
            badge: d.wolframClass,
            tone: d.rule === 110 ? 'good' : 'info',
          },
          {
            key: 'density',
            label: 'Spacetime Live Density ρ',
            value: `${(d.liveDensity * 100).toFixed(2)}%`,
            badge: `${d.liveCells} / ${d.width * d.generations} cells`,
          },
          {
            key: 'entropy3',
            label: 'Shannon 3-Block Entropy H₃',
            value: `${d.blockEntropy3.toFixed(3)} bits`,
            badge: 'Max 3.000 bits',
            tone: d.blockEntropy3 > 2.0 ? 'accent' : 'neutral',
          },
          {
            key: 'dimensions',
            label: 'Ring × Time Lattice',
            value: `${d.width} × ${d.generations}`,
            badge: d.layout === 'cylinder' ? 'Periodic S¹ cylinder' : 'Planar spacetime',
          },
        ],
      };
    }

    if (d.mode === 'gol') {
      const minPop = Math.min(...d.populationHistory);
      const maxPop = Math.max(...d.populationHistory);
      return {
        summary: `B3/S23 ${d.pattern} · ${d.steps} layers · pop ${minPop}–${maxPop} · ${d.totalVoxels} voxels`,
        items: [
          {
            key: 'seed',
            label: 'Conway B3/S23 Seed',
            value: d.pattern,
            badge: `${d.size}×${d.size} toroidal lattice`,
            tone: 'good',
          },
          {
            key: 'population',
            label: 'Population Trajectory',
            value: `${d.initialPopulation} → ${d.finalPopulation}`,
            badge: `Range [${minPop}, ${maxPop}]`,
            tone: 'info',
          },
          {
            key: 'voxels',
            label: 'Total 3D Spacetime Voxels',
            value: String(d.totalVoxels),
            badge: `Across ${d.steps} time slices`,
          },
          {
            key: 'rule',
            label: 'Outer-Totalistic Rule',
            value: 'Birth 3 / Survive 2, 3',
            badge: 'Turing-universal 2D CA',
          },
        ],
      };
    }

    if (d.mode === 'ifs') {
      return {
        summary: `${d.fractalKind === 'menger' ? 'Menger' : 'Sierpiński'} d=${d.depth} · N=${d.count} · D_H=${d.hausdorffDim.toFixed(4)}`,
        items: [
          {
            key: 'hausdorff',
            label: 'Exact Hausdorff Dimension D_H',
            value: d.hausdorffDim.toFixed(4),
            badge: d.hausdorffFormula,
            tone: 'good',
          },
          {
            key: 'count',
            label: 'Self-Similar Cell Count',
            value: String(d.count),
            badge: d.fractalKind === 'menger' ? `20^${d.depth} cubes` : `4^${d.depth} tetrahedra`,
            tone: 'info',
          },
          {
            key: 'volume',
            label: 'Remaining Volume Fraction',
            value: `${(d.volumeFraction * 100).toFixed(2)}%`,
            badge: 'Lim_{d→∞} V = 0',
          },
          {
            key: 'scale',
            label: 'Leaf Cell Scale',
            value: d.cellSize.toFixed(4),
            badge: `Depth ${d.depth} IFS attractor`,
          },
        ],
      };
    }

    if (d.mode === 'lsystem') {
      return {
        summary: `${d.grammarId} · depth=${d.effectiveDepth} · ${d.segmentCount} segments · θ=${d.angleDeg.toFixed(0)}°`,
        items: [
          {
            key: 'grammar',
            label: '3D L-System Grammar',
            value: d.grammarName,
            badge: `Effective depth ${d.effectiveDepth}`,
            tone: 'good',
          },
          {
            key: 'segments',
            label: 'Rendered 3D Segments',
            value: String(d.segmentCount),
            badge: `Rewrite length ${d.stringLength} chars`,
            tone: 'info',
          },
          {
            key: 'angle',
            label: 'Orthonormal Turtle Angle θ',
            value: `${d.angleDeg.toFixed(1)}°`,
            badge: 'Rodrigues (H, L, U) frame',
          },
          {
            key: 'branching',
            label: 'Context-Free Rewriting',
            value: 'Parallel D0L-System',
            badge: 'Stack-balanced [ / ]',
          },
        ],
      };
    }

    return {
      summary: `${d.isMandelbrot ? 'Mandelbrot' : `Julia c=(${d.cRe.toFixed(2)},${d.cIm.toFixed(2)})`} · bounded=${(d.boundedFraction * 100).toFixed(1)}%`,
      items: [
        {
          key: 'param',
          label: 'Quadratic Map z² + c',
          value: d.isMandelbrot ? 'Parameter Plane c ∈ ℂ' : `c = ${d.cRe.toFixed(2)} + ${d.cIm.toFixed(2)}i`,
          badge: d.label,
          tone: 'good',
        },
        {
          key: 'bounded',
          label: 'Filled Set Fraction (|z| ≤ 4)',
          value: `${(d.boundedFraction * 100).toFixed(2)}%`,
          badge: `${d.boundedCount} / ${d.gridSize * d.gridSize} samples`,
          tone: 'info',
        },
        {
          key: 'potential',
          label: 'Mean Continuous Potential',
          value: d.meanPotential.toFixed(3),
          badge: `Smooth escape (${d.maxIter} iters)`,
        },
        {
          key: 'mesh',
          label: 'Heightfield Resolution',
          value: `${d.gridSize} × ${d.gridSize}`,
          badge: `${(d.gridSize - 1) * (d.gridSize - 1) * 2} triangles`,
        },
      ],
    };
  },

  toSoundproofSpec(instance) {
    const d = instance?.data;
    if (d?.mode === 'eca') {
      const chCount = Math.min(12, d.width);
      const stride = Math.max(1, Math.floor(d.width / chCount));
      const channels = Array.from({ length: chCount }, (_, i) => ({
        index: i,
        label: `x${i * stride}`,
        pitchIndex: i,
      }));
      const steps = d.rows.slice(0, 16).map((row, g) => {
        const voices = [];
        for (let c = 0; c < chCount; c += 1) {
          if (row[(c * stride) % d.width]) voices.push({ channel: c, weight: 0.95 });
        }
        if (voices.length === 0) voices.push({ channel: g % chCount, weight: 0.35 });
        return { index: g, label: `t=${g}`, durationMult: 0.9, voices };
      });
      return normalizeSoundproofSpec({
        structureId: CELLULAR_FRACTALS_PLUGIN_ID,
        instanceId: instance.id,
        title: `Rule ${d.rule} · Spacetime Soundproof`,
        axisTimeLabel: 'CA Generations t',
        axisPitchLabel: 'Spatial Ring Cells x',
        dualityTheorem: '90° transpose swaps temporal evolution slices with individual cell worldlines.',
        channels,
        steps,
      });
    }

    if (d?.mode === 'gol') {
      const chCount = Math.min(10, d.size);
      const channels = Array.from({ length: chCount }, (_, i) => ({ index: i, label: `r${i}`, pitchIndex: i }));
      const steps = d.layers.map((grid, t) => {
        const voices = [];
        for (let r = 0; r < chCount; r += 1) {
          const sum = grid[r].reduce((a, b) => a + b, 0);
          if (sum > 0) voices.push({ channel: r, weight: Math.min(1.4, 0.55 + sum * 0.2) });
        }
        if (voices.length === 0) voices.push({ channel: 0, weight: 0.3 });
        return { index: t, label: `t=${t}`, durationMult: 1, voices };
      });
      return normalizeSoundproofSpec({
        structureId: CELLULAR_FRACTALS_PLUGIN_ID,
        instanceId: instance.id,
        title: `Game of Life (${d.pattern}) · Soundproof`,
        axisTimeLabel: 'Time Layers t',
        axisPitchLabel: 'Grid Row Activity',
        dualityTheorem: '90° transpose swaps generation chords with spatial row persistence pulses.',
        channels,
        steps,
      });
    }

    if (d?.mode === 'ifs') {
      const bins = 8;
      const channels = Array.from({ length: bins }, (_, i) => ({ index: i, label: `z${i + 1}`, pitchIndex: i }));
      const steps = Array.from({ length: bins }, (_, sx) => {
        const voices = [];
        for (let sy = 0; sy < bins; sy += 1) {
          const hit = d.centers.some(
            ([x, y]) =>
              Math.floor(((x + 1.4) / 2.8) * bins) === sx && Math.floor(((y + 1.4) / 2.8) * bins) === sy
          );
          if (hit) voices.push({ channel: sy, weight: 0.9 });
        }
        if (voices.length === 0) voices.push({ channel: sx % bins, weight: 0.4 });
        return { index: sx, label: `x${sx + 1}`, durationMult: 1, voices };
      });
      return normalizeSoundproofSpec({
        structureId: CELLULAR_FRACTALS_PLUGIN_ID,
        instanceId: instance.id,
        title: `${instance.name} · Self-Similar Soundproof`,
        axisTimeLabel: 'X-Slice Strata',
        axisPitchLabel: 'Y-Elevation Harmonics',
        dualityTheorem: '90° transpose reflects fractal cross-sections across X ↔ Y self-similarity symmetry.',
        channels,
        steps,
      });
    }

    if (d?.mode === 'lsystem') {
      const chCount = 8;
      const channels = Array.from({ length: chCount }, (_, i) => ({ index: i, label: `h${i + 1}`, pitchIndex: i }));
      const stepCount = Math.min(14, Math.max(4, d.segments.length));
      const stride = Math.max(1, Math.floor(d.segments.length / stepCount));
      const steps = Array.from({ length: stepCount }, (_, s) => {
        const seg = d.segments[Math.min(d.segments.length - 1, s * stride)];
        const yBin = Math.max(0, Math.min(chCount - 1, Math.floor(((seg.to[1] + 1.4) / 2.8) * chCount)));
        const dBin = Math.min(chCount - 1, seg.branchDepth % chCount);
        return {
          index: s,
          label: `s${s + 1}`,
          durationMult: 0.9,
          voices:
            yBin === dBin
              ? [{ channel: yBin, weight: 1.05 }]
              : [
                  { channel: yBin, weight: 1.0 },
                  { channel: dBin, weight: 0.65 },
                ],
        };
      });
      return normalizeSoundproofSpec({
        structureId: CELLULAR_FRACTALS_PLUGIN_ID,
        instanceId: instance.id,
        title: `${d.grammarName} · Turtle Soundproof`,
        axisTimeLabel: 'Growth Segments',
        axisPitchLabel: 'Elevation & Branch Depth',
        dualityTheorem: '90° transpose swaps sequential turtle growth steps with recursive canopy strata.',
        channels,
        steps,
      });
    }

    // Julia heightfield
    const chCount = 8;
    const stepCount = 12;
    const channels = Array.from({ length: chCount }, (_, i) => ({ index: i, label: `Im${i + 1}`, pitchIndex: i }));
    const steps = Array.from({ length: stepCount }, (_, s) => {
      const ix = Math.floor((s / stepCount) * d.gridSize);
      const voices = [];
      for (let c = 0; c < chCount; c += 1) {
        const iy = Math.floor((c / chCount) * d.gridSize);
        const h = d.heights[iy][ix];
        if (h > 0.32) voices.push({ channel: c, weight: Math.min(1.4, 0.45 + h) });
      }
      if (voices.length === 0) voices.push({ channel: s % chCount, weight: 0.35 });
      return { index: s, label: `Re${s + 1}`, durationMult: 1, voices };
    });
    return normalizeSoundproofSpec({
      structureId: CELLULAR_FRACTALS_PLUGIN_ID,
      instanceId: instance.id,
      title: `${instance.name} · Potential Soundproof`,
      axisTimeLabel: 'Real Axis Re(z)',
      axisPitchLabel: 'Imaginary Axis Im(z)',
      dualityTheorem: '90° transpose rotates the complex plane by i (Re ↔ Im conjugate symmetry).',
      channels,
      steps,
    });
  },

  toCanonicalExchange(instance) {
    const d = instance?.data;
    if (d?.mode === 'eca') {
      return {
        name: instance.name,
        structureId: CELLULAR_FRACTALS_PLUGIN_ID,
        incidenceMatrix: d.rows,
        rowLabels: d.rows.map((_, g) => `t${g}`),
        colLabels: Array.from({ length: d.width }, (_, i) => `x${i}`),
        tableRows: d.rows.map((r, g) => ({ gen: g, live: r.reduce((a, b) => a + b, 0) })),
        payload: { presetId: 'eca-cylindrical', rule: d.rule, generations: d.generations, layout: d.layout },
      };
    }
    if (d?.mode === 'gol') {
      const mid = d.layers[Math.floor(d.layers.length / 2)] || d.layers[0];
      return {
        name: instance.name,
        structureId: CELLULAR_FRACTALS_PLUGIN_ID,
        incidenceMatrix: mid,
        rowLabels: mid.map((_, r) => `r${r}`),
        colLabels: mid[0].map((_, c) => `c${c}`),
        tableRows: d.populationHistory.map((pop, t) => ({ step: t, population: pop })),
        payload: { presetId: 'game-of-life-3d', pattern: d.pattern, steps: d.steps },
      };
    }
    if (d?.mode === 'julia') {
      const inc = d.heights.slice(0, 12).map((row) => row.slice(0, 12).map((h) => (h >= 0.45 ? 1 : 0)));
      return {
        name: instance.name,
        structureId: CELLULAR_FRACTALS_PLUGIN_ID,
        incidenceMatrix: inc,
        rowLabels: inc.map((_, r) => `y${r}`),
        colLabels: inc[0].map((_, c) => `x${c}`),
        tableRows: [{ preset: d.preset, cRe: d.cRe, cIm: d.cIm, boundedFraction: Number(d.boundedFraction.toFixed(4)) }],
        payload: { presetId: 'julia-terrain', juliaPreset: d.preset, cRe: d.cRe, cIm: d.cIm },
      };
    }
    const spec = this.toSoundproofSpec(instance);
    return {
      name: instance.name,
      structureId: CELLULAR_FRACTALS_PLUGIN_ID,
      incidenceMatrix: spec.incidenceMatrix,
      rowLabels: spec.steps.map((s) => s.label),
      colLabels: spec.channels.map((c) => c.label),
      tableRows: [],
      payload: { presetId: instance.presetId },
    };
  },

  fromCanonicalExchange(exchange) {
    if (exchange?.payload?.presetId) {
      return buildCellularFractalInstance(exchange.payload.presetId, exchange.payload);
    }
    const inc = Array.isArray(exchange?.incidenceMatrix) ? exchange.incidenceMatrix : [];
    const firstRow = Array.isArray(inc[0]) ? inc[0] : [];
    const width = Math.max(8, Math.min(24, firstRow.length || 16));
    const seed = Array.from({ length: width }, (_, i) => (Number(firstRow[i]) > 0 ? 1 : 0));
    if (!seed.some(Boolean)) seed[Math.floor(width / 2)] = 1;
    const model = simulateElementaryCA(110, width, 14, seed);
    return {
      id: `${CELLULAR_FRACTALS_PLUGIN_ID}-converted-eca`,
      structureId: CELLULAR_FRACTALS_PLUGIN_ID,
      presetId: 'eca-cylindrical',
      name: `${exchange?.name || 'Converted'} · Rule 110 Spacetime`,
      source: 'converted',
      data: { mode: 'eca', layout: 'cylinder', ...model },
      meta: {},
    };
  },
};
